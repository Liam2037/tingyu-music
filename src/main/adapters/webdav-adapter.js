'use strict';

const { UserError } = require('../errors');
const {
  normalizeRemotePath, joinRemotePath, baseName, encodePathSegments,
  safeDecodeURIComponent, ignoreEntry, rangeReadable, responseError, wrapError,
} = require('./base');

const PROPFIND_BODY = '<?xml version="1.0" encoding="utf-8" ?><D:propfind xmlns:D="DAV:"><D:prop><D:resourcetype/><D:getcontentlength/><D:getlastmodified/></D:prop></D:propfind>';

function firstTag(xml, localName) {
  const re = new RegExp(`<(?:[\\w-]+:)?${localName}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${localName}>`, 'i');
  const match = xml.match(re);
  return match ? match[1] : null;
}

function decodeXml(value) {
  return String(value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

function parseMultiStatus(xml, requestPath, baseUrl) {
  const basePath = safeDecodeURIComponent(new URL(baseUrl).pathname).replace(/\/+$/, '/');
  const responses = xml.match(/<(?:[\w-]+:)?response\b[^>]*>[\s\S]*?<\/(?:[\w-]+:)?response>/gi) || [];
  const items = [];
  for (const responseXml of responses) {
    const hrefRaw = firstTag(responseXml, 'href');
    if (!hrefRaw) continue;
    const href = decodeXml(hrefRaw).trim();
    let absolute;
    try {
      absolute = new URL(href, baseUrl);
    } catch {
      continue;
    }
    if (absolute.origin !== new URL(baseUrl).origin) continue;
    let hrefPath = safeDecodeURIComponent(absolute.pathname);
    if (!hrefPath.startsWith(basePath)) {
      // Some gateways return paths outside the configured prefix. Use the full
      // path relative to the root only when it still clearly belongs to the request.
      if (hrefPath === basePath.replace(/\/$/, '')) hrefPath = basePath;
      else continue;
    }
    let relative = hrefPath.slice(basePath.length).replace(/^\/+|\/+$/g, '');
    const canonical = relative ? '/' + relative : '/';
    if (canonical === normalizeRemotePath(requestPath)) continue;
    const isDirectory = /<(?:[\w-]+:)?collection\b/i.test(responseXml);
    const name = baseName(canonical);
    if (ignoreEntry(name, isDirectory)) continue;
    const sizeText = firstTag(responseXml, 'getcontentlength');
    const modifiedText = firstTag(responseXml, 'getlastmodified');
    const modified = modifiedText ? Date.parse(decodeXml(modifiedText).trim()) : NaN;
    items.push({
      name,
      path: canonical,
      isDirectory,
      size: isDirectory ? 0 : Number(sizeText || 0) || 0,
      mtimeMs: Number.isFinite(modified) ? modified : null,
    });
  }
  return items;
}

class WebDAVAdapter {
  constructor(server) {
    this.server = server;
    this.protocol = 'webdav';
    this.base = server.url.endsWith('/') ? server.url : server.url + '/';
    this.auth = server.username ? 'Basic ' + Buffer.from(`${server.username}:${server.password || ''}`).toString('base64') : null;
  }

  urlFor(remotePath) {
    const relative = encodePathSegments(remotePath);
    const url = this.base + relative;
    return normalizeRemotePath(remotePath) !== '/' && !url.endsWith('/') ? url : url;
  }

  headers(extra = {}) {
  const headers = { 'User-Agent': 'TingyuMusic/1.0', 'Accept-Encoding': 'identity', ...extra };
    if (this.auth) headers.Authorization = this.auth;
    return headers;
  }

  async request(method, remotePath, { headers = {}, body, timeout = 30000 } = {}) {
    let url = this.urlFor(remotePath);
    for (let hop = 0; hop < 4; hop++) {
      try {
        const response = await fetch(url, {
          method,
          headers: this.headers(headers),
          body,
          redirect: 'manual',
          signal: AbortSignal.timeout(timeout),
        });
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get('location');
          if (!location) return response;
          url = new URL(location, url).toString();
          await response.body?.cancel();
          continue;
        }
        return response;
      } catch (error) {
        throw wrapError(error, { protocol: 'webdav' });
      }
    }
    throw new UserError('WebDAV 地址重定向次数过多，请检查地址是否正确。', 'TOO_MANY_REDIRECTS');
  }

  async test() {
    const response = await this.request('PROPFIND', '/', {
      headers: { Depth: '0', 'Content-Type': 'application/xml; charset=utf-8' },
      body: PROPFIND_BODY,
    });
    if (![200, 207].includes(response.status)) throw await responseError(response);
    await response.body?.cancel();
    return { ok: true, message: 'WebDAV 连接成功' };
  }

  async list(remotePath) {
    const path = normalizeRemotePath(remotePath);
    const urlPath = path === '/' ? '' : encodePathSegments(path) + '/';
    // Build a collection URL with a trailing slash (required by some servers).
    const originalUrlFor = this.urlFor.bind(this);
    let response;
    try {
      const base = this.base + urlPath;
      response = await fetch(base, {
        method: 'PROPFIND',
        headers: this.headers({ Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' }),
        body: PROPFIND_BODY,
        redirect: 'manual',
        signal: AbortSignal.timeout(30000),
      });
      let url = base;
      for (let hop = 0; hop < 4 && [301, 302, 307, 308].includes(response.status); hop++) {
        const location = response.headers.get('location');
        if (!location) break;
        url = new URL(location, url).toString();
        await response.body?.cancel();
        response = await fetch(url, {
          method: 'PROPFIND',
          headers: this.headers({ Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' }),
          body: PROPFIND_BODY,
          redirect: 'manual',
          signal: AbortSignal.timeout(30000),
        });
      }
      if (![200, 207].includes(response.status)) throw await responseError(response);
      const xml = await response.text();
      return parseMultiStatus(xml, path, this.base);
    } catch (error) {
      if (error instanceof UserError) throw error;
      throw wrapError(error, { protocol: 'webdav' });
    }
  }

  async createReadStream(remotePath, { start = 0, end = Infinity } = {}) {
    const url = this.urlFor(remotePath);
    const headers = this.headers({ Range: `bytes=${start}-${Number.isFinite(end) ? end : ''}` });
    let response;
    try {
      response = await fetch(url, { method: 'GET', headers, redirect: 'follow' });
    } catch (error) {
      throw wrapError(error, { protocol: 'webdav' });
    }
    if (![200, 206].includes(response.status)) throw await responseError(response);
    const type = String(response.headers.get('content-type') || '').toLowerCase();
    if (type.includes('text/html') || type.includes('application/json')) {
      await response.body?.cancel();
      throw new UserError('服务器没有返回音频文件，请检查 WebDAV 地址和账号权限。', 'NOT_AUDIO_STREAM');
    }
    if (response.status === 206) {
      return rangeReadable(response.body, { start: 0, end: Number.isFinite(end) ? Math.max(0, end - start) : Infinity });
    }
    return rangeReadable(response.body, { start, end });
  }

  async close() {}
}

module.exports = { WebDAVAdapter, parseMultiStatus };
