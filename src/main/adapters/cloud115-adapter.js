'use strict';

const { UserError } = require('../errors');
const { load115Sdk } = require('../vendor115');
const {
  normalizeRemotePath, joinRemotePath, parentRemotePath, ignoreEntry, rangeReadable,
} = require('./base');

const UA = 'Mozilla/5.0 AppleWebKit/600 Chrome/124.0 115pan-node/1.0';
const PAGE_SIZE = 500;
const DOWNLOAD_URL_TTL = 5 * 60 * 1000;

function numeric(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeMtime(value) {
  let n = numeric(value, 0);
  if (n > 0 && n < 1e12) n *= 1000;
  return n || null;
}

function pickDownloadUrl(data) {
  if (!data) return '';
  if (typeof data === 'string') return /^https?:\/\//i.test(data) ? data : '';
  if (typeof data.file_url === 'string') return data.file_url;
  if (typeof data.url === 'string') return data.url;
  if (typeof data.download_url === 'string') return data.download_url;
  if (data.url && typeof data.url.url === 'string') return data.url.url;
  if (data.data && typeof data.data === 'object') {
    const direct = pickDownloadUrl(data.data);
    if (direct) return direct;
    for (const value of Object.values(data.data)) {
      const hit = pickDownloadUrl(value);
      if (hit) return hit;
    }
  }
  return '';
}

class Cloud115Adapter {
  constructor(server) {
    this.server = server;
    this.protocol = '115';
    this.cookie = String(server.password || server.token || '');
    this.clientPromise = null;
    this.pathToId = new Map([['/', '0']]);
    this.listedPaths = new Set();
    this.pickByPath = new Map();
    this.urlCache = new Map();
  }

  async _client() {
    if (!this.cookie) throw new UserError('115 网盘还没有登录，请到「添加网盘音乐」重新登录。', '115_AUTH_REQUIRED');
    if (!this.clientPromise) {
      this.clientPromise = load115Sdk().then(({ P115Client }) => new P115Client(this.cookie));
    }
    return this.clientPromise;
  }

  _mapError(error) {
    if (error instanceof UserError) return error;
    const message = String(error?.message || error || '');
    if (/405|401|未登录|登录|login|cookie|sso/i.test(message)) {
      return new UserError('115 网盘登录已失效，请到「添加网盘音乐」重新扫码登录。', '115_AUTH_EXPIRED');
    }
    return new UserError(`115 网盘请求失败：${message.slice(0, 140) || '请稍后重试'}`, '115_REQUEST_FAILED');
  }

  async _fsFiles(cid, offset = 0) {
    const client = await this._client();
    let response;
    try {
      response = await client.fsFiles({
        cid: String(cid || '0'), limit: PAGE_SIZE, offset,
        show_dir: 1, cur: 1, asc: 1, o: 'file_name',
      }, 'https://webapi.115.com');
    } catch (error) {
      throw this._mapError(error);
    }
    if (response?.state === false || response?.state === 0) {
      throw this._mapError(new Error(response.message || response.msg || '115 网盘拒绝了这个请求'));
    }
    return response || {};
  }

  async _resolveCid(path) {
    const normalized = normalizeRemotePath(path);
    if (this.pathToId.has(normalized)) return this.pathToId.get(normalized);
    let current = '/';
    for (const segment of normalized.split('/').filter(Boolean)) {
      if (!this.listedPaths.has(current)) await this.list(current);
      const next = joinRemotePath(current, segment);
      if (!this.pathToId.has(next)) {
        throw new UserError('115 网盘里找不到这个文件夹，它可能已被移动或删除。', 'NOT_FOUND');
      }
      current = next;
    }
    return this.pathToId.get(current);
  }

  async list(remotePath = '/') {
    const currentPath = normalizeRemotePath(remotePath);
    const cid = await this._resolveCid(currentPath);
    const entries = [];
    let offset = 0;
    let total = Infinity;
    while (offset < total) {
      const response = await this._fsFiles(cid, offset);
      const page = Array.isArray(response.data) ? response.data : [];
      total = numeric(response.count ?? response.total ?? response.file_count, page.length);
      for (const item of page) {
        // The web API uses compact field names: n=name, fc=0 folder / 1 file,
        // fid=file id, cid=folder id (or parent id on a file), s=size, tu=mtime.
        const name = String(item.n ?? item.fn ?? item.name ?? item.file_name ?? '');
        if (!name) continue;
        const isDirectory = item.fc === 0 || item.fc === '0' || item.is_dir === true
          || item.is_directory === true || item.dir === true || item.isdir === 1;
        if (ignoreEntry(name, isDirectory)) continue;
        const path = joinRemotePath(currentPath, name);
        const fileId = String((isDirectory ? (item.cid ?? item.fid) : (item.fid ?? item.cid)) ?? item.file_id ?? item.id ?? '');
        const pickCode = String(item.pc ?? item.pick_code ?? item.pickcode ?? '');
        if (isDirectory && fileId) this.pathToId.set(path, fileId);
        if (!isDirectory && pickCode) this.pickByPath.set(path, pickCode);
        entries.push({
          name, path, isDirectory,
          size: isDirectory ? 0 : numeric(item.s ?? item.fs ?? item.file_size ?? item.size, 0),
          mtimeMs: normalizeMtime(item.tu ?? item.upt ?? item.user_utime ?? item.utime ?? item.updated_at),
          ...(isDirectory ? {} : { fileId, pickCode }),
        });
      }
      if (!page.length) break;
      offset += page.length;
      if (page.length < PAGE_SIZE) break;
    }
    this.listedPaths.add(currentPath);
    return entries;
  }

  async _getDownloadUrl(pickCode) {
    if (!pickCode) throw new UserError('115 网盘没有返回这个文件的提取码。', '115_NO_PICK_CODE');
    const client = await this._client();
    let url = '';
    // The app download endpoint works for large files and is what the SDK's
    // owner uses; it encrypts the pick code with 115's public key. Fall back to
    // the simpler web endpoint if the app endpoint has changed.
    try {
      const response = await client.downloadUrlApp({ pickcode: pickCode });
      url = pickDownloadUrl(response);
      if (!url && response?.data && typeof response.data === 'object') {
        for (const value of Object.values(response.data)) {
          url = pickDownloadUrl(value?.url || value);
          if (url) break;
        }
      }
    } catch { /* try the web endpoint below */ }
    if (!url) {
      try {
        const response = await client.downloadUrlWeb({ pickcode: pickCode });
        url = pickDownloadUrl(response);
      } catch (error) {
        throw this._mapError(error);
      }
    }
    if (!url) throw new UserError('115 网盘没有返回这个歌曲的下载地址，请重新登录后再试。', '115_DOWNLOAD_URL_FAILED');
    if (!/^https?:\/\//i.test(url)) throw new UserError('115 网盘返回了无法识别的下载地址。', '115_DOWNLOAD_URL_INVALID');
    return url;
  }

  async _downloadUrl(pickCode, force = false) {
    const cached = this.urlCache.get(pickCode);
    if (!force && cached && Date.now() - cached.at < DOWNLOAD_URL_TTL) return cached.url;
    const url = await this._getDownloadUrl(pickCode);
    this.urlCache.set(pickCode, { url, at: Date.now() });
    return url;
  }

  async createReadStream(key, { start = 0, end = Infinity } = {}) {
    let pickCode = String(key || '');
    if (pickCode.startsWith('/')) {
      const path = normalizeRemotePath(pickCode);
      if (!this.pickByPath.has(path)) {
        try { await this.list(parentRemotePath(path)); } catch { /* reported below */ }
      }
      pickCode = this.pickByPath.get(path) || '';
    }
    if (!pickCode) throw new UserError('115 网盘里找不到这首音乐，它可能已被移动或删除。', 'NOT_FOUND');
    let response = null;
    for (let attempt = 0; attempt < 2 && !response; attempt++) {
      let url;
      try { url = await this._downloadUrl(pickCode, attempt > 0); }
      catch (error) { throw this._mapError(error); }
      try {
        response = await fetch(url, {
          method: 'GET',
          redirect: 'follow',
          headers: {
            Cookie: this.cookie,
            'User-Agent': UA,
            Referer: 'https://115.com/',
            Accept: '*/*',
            'Accept-Encoding': 'identity',
            Range: `bytes=${start}-${Number.isFinite(end) ? end : ''}`,
          },
        });
      } catch (error) {
        throw new UserError(`无法从 115 网盘读取歌曲：${error?.message || '网络异常'}`, '115_STREAM_FAILED');
      }
      if ([401, 403, 404, 405, 410].includes(response.status) && attempt === 0) {
        try { await response.body?.cancel(); } catch { /* ignore */ }
        response = null;
        this.urlCache.delete(pickCode);
        continue;
      }
      if (![200, 206].includes(response.status)) {
        let detail = '';
        try { detail = (await response.text()).slice(0, 160); } catch { /* ignore */ }
        throw new UserError(`115 网盘没有返回音频文件（HTTP ${response.status}${detail ? `：${detail}` : ''}）。`, '115_STREAM_HTTP_ERROR');
      }
      const type = String(response.headers.get('content-type') || '').toLowerCase();
      if (type.includes('text/html') || type.includes('application/json')) {
        try { await response.body?.cancel(); } catch { /* ignore */ }
        throw new UserError('115 网盘没有返回音频文件，可能需要重新登录。', 'NOT_AUDIO_STREAM');
      }
      if (response.status === 206) {
        return rangeReadable(response.body, { start: 0, end: Number.isFinite(end) ? Math.max(0, end - start) : Infinity });
      }
      return rangeReadable(response.body, { start, end });
    }
    throw new UserError('115 网盘暂时无法读取这首音乐，请稍后再试。', '115_STREAM_FAILED');
  }

  async test() {
    await this.list('/');
    return { ok: true, message: '115 网盘可以读取' };
  }

  async close() {}
}

module.exports = { Cloud115Adapter };
