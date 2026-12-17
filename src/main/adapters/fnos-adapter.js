'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
const { UserError } = require('../errors');
const { classifyTrack, extensionOf } = require('../formats');
const { rangeReadable, responseError, wrapError } = require('./base');

const API_PREFIX = '/music/api/v1';

function sha256(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function userErrorFromFnos(code, message) {
  const msg = String(message || '').trim();
  const lower = msg.toLowerCase();
  if (Number(code) === 120001 || /password|account.*(not|wrong|incorrect)|用户.*密码|账号.*密码/.test(lower)) {
    return new UserError('飞牛 OS 用户名或密码不正确，请重新输入。', 'AUTH_FAILED');
  }
  if (Number(code) === 401 || /invalid token/i.test(msg)) {
    return new UserError('飞牛音乐登录已过期，请重新输入密码连接。', 'TOKEN_EXPIRED');
  }
  return new UserError(msg || `飞牛音乐服务返回错误（${code}）`, 'FNOS_API_ERROR');
}

function normalizeDuration(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

class FnOSAdapter {
  constructor(server, { onToken } = {}) {
    this.server = server;
    this.protocol = 'fnos';
    this.base = String(server.url || '').replace(/\/+$/, '');
    this.token = server.token || '';
    this.onToken = onToken || (() => {});
  }

  apiUrl(endpoint, query) {
    const url = new URL(this.base + API_PREFIX + endpoint);
    if (query) for (const [key, value] of Object.entries(query)) url.searchParams.set(key, String(value));
    return url.toString();
  }

  async login() {
    const password = this.server.password || '';
    const username = this.server.username || '';
    if (!username || !password) {
      throw new UserError('请输入飞牛 OS 的用户名和密码。', 'MISSING_CREDENTIALS');
    }
    const deviceId = this.server.deviceId || crypto.randomBytes(16).toString('hex');
    let response;
    try {
      response = await fetch(this.apiUrl('/user/password-login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'TingyuMusic/1.0' },
        body: JSON.stringify({ username, password: sha256(password), deviceId }),
        signal: AbortSignal.timeout(25000),
        redirect: 'manual',
      });
    } catch (error) {
      throw wrapError(error, { protocol: 'fnos' });
    }
    if (response.status >= 300 && response.status < 400) {
      throw new UserError('飞牛 OS 返回了重定向，请确认地址和端口正确，通常为 http://NAS地址:5666。', 'REDIRECT');
    }
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      // handled below
    }
    if (!payload) {
      if (response.status === 404) throw new UserError('此地址不是飞牛 OS 的地址，或飞牛音乐服务不可用。请使用 http://NAS地址:5666。', 'NOT_FNOS');
      throw new UserError(`飞牛 OS 登录接口返回异常（HTTP ${response.status}）。请使用 http://NAS地址:5666。`, 'FNOS_API_ERROR');
    }
    if (!response.ok || Number(payload.code) !== 0) throw userErrorFromFnos(payload.code, payload.msg);
    const token = payload.data?.userToken;
    if (!token) throw new UserError('飞牛 OS 登录成功，但没有返回访问令牌。请检查 fnOS 版本或音乐服务是否已启用。', 'FNOS_NO_TOKEN');
    this.token = token;
    this.server.token = token;
    this.onToken(token);
    this.username = payload.data?.user?.name || username;
    return token;
  }

  async requestJson(method, endpoint, { query, body, allowRelogin = true, timeout = 30000 } = {}) {
    if (!this.token) await this.login();
    let response;
    try {
      response = await fetch(this.apiUrl(endpoint, query), {
        method,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'TingyuMusic/1.0',
          Cookie: `music-token=${this.token}`,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeout),
      });
    } catch (error) {
      throw wrapError(error, { protocol: 'fnos' });
    }
    if (response.status === 401 && allowRelogin && this.server.password) {
      await response.body?.cancel();
      await this.login();
      return this.requestJson(method, endpoint, { query, body, allowRelogin: false, timeout });
    }
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      // handled below
    }
    if (payload && (Number(payload.code) === 401 || /invalid token/i.test(String(payload.msg || ''))) && allowRelogin && this.server.password) {
      await this.login();
      return this.requestJson(method, endpoint, { query, body, allowRelogin: false, timeout });
    }
    if (!payload) throw new UserError(`飞牛音乐返回了异常响应（HTTP ${response.status}）。`, 'FNOS_API_ERROR');
    if (!response.ok || Number(payload.code) !== 0) throw userErrorFromFnos(payload.code, payload.msg);
    return payload.data;
  }

  async test() {
    await this.login();
    const data = await this.requestJson('GET', '/track/list', { query: { page: 1, size: 1 }, allowRelogin: false });
    const total = Number(data?.total) || 0;
    return {
      ok: true,
      message: `飞牛音乐登录成功，资料库中有 ${total} 首音乐`,
      username: this.username || this.server.username,
      total,
    };
  }

  mapTrack(t) {
    const spec = t.audioSpec || {};
    const filename = spec.path ? path.basename(String(spec.path).replace(/\\/g, '/')) : '';
    const ext = extensionOf(filename);
    const formatRaw = spec.format || (ext === 'dsf' || ext === 'dff' ? ext : ext) || '';
    const codec = spec.codec || '';
    const flags = classifyTrack({
      format: formatRaw,
      codec,
      filename: filename || '.' + ext,
      bitDepth: spec.bitDepth,
      sampleRate: spec.sampleRate,
      container: ext,
      ...(formatRaw || codec ? {} : { lossless: undefined }),
    });
    const artists = Array.isArray(t.artists) ? t.artists.map((a) => String(a?.name || '').trim()).filter(Boolean) : [];
    const album = t.album && typeof t.album === 'object' ? t.album : {};
    const guid = String(t.guid || '');
    const trackId = 'fn_' + crypto.createHash('sha1').update(`${this.server.id}|${guid}`).digest('hex').slice(0, 24);
    const coverId = t.coverId || album.coverId || null;
    const mtime = Number(t.updatedAt) || null;
    return {
      id: trackId,
      serverId: this.server.id,
      guid,
      source: 'fnos',
      path: spec.path ? ('/' + String(spec.path).replace(/^\/+/, '').replace(/\\/g, '/')) : `/fnos/${encodeURIComponent(guid)}`,
      filename: filename || `${t.title || '未命名'}.${ext || 'audio'}`,
      title: String(t.title || filename || '未知标题').trim(),
      artist: artists.join(' / ') || '未知艺术家',
      album: String(album.name || '未知专辑').trim() || '未知专辑',
      albumGuid: album.guid || null,
      artistNames: artists,
      year: Number(t.year) || Number(album.releaseDate) || null,
      trackNo: Number(t.trackNo) || null,
      discNo: Number(t.discNo) || null,
      durationMs: normalizeDuration(t.duration || spec.duration),
      format: flags.format,
      container: flags.container,
      codec: codec || undefined,
      lossless: flags.lossless,
      hiRes: flags.hiRes,
      dsd: flags.dsd,
      bitDepth: Number(spec.bitDepth) || null,
      sampleRate: Number(spec.sampleRate) || null,
      channels: Number(spec.channel) || null,
      bitrate: Number(spec.bitrate) || null,
      size: Number(spec.size) || 0,
      mtime,
      addedAt: Date.now(),
      cover: false,
      coverId: coverId || null,
      hasLyrics: t.hasLyric === true,
      isCue: t.isCue === true,
      losslessSource: 'fnos',
    };
  }

  async fetchAllTracks(onProgress) {
    const tracks = [];
    const seen = new Set();
    const size = 300;
    let total = 0;
    for (let page = 1; page <= 1000; page++) {
      const data = await this.requestJson('GET', '/track/list', { query: { page, size } });
      const list = Array.isArray(data?.list) ? data.list : [];
      total = Number(data?.total) || total;
      let addedThisPage = 0;
      for (const item of list) {
        if (!item || !item.guid || seen.has(item.guid)) continue;
        seen.add(item.guid);
        tracks.push(this.mapTrack(item));
        addedThisPage++;
      }
      onProgress?.({ found: tracks.length, parsed: tracks.length, total, page });
      if (!list.length) break;
      if (total > 0 && tracks.length >= total) break;
      if (!total && list.length < size) break;
      if (addedThisPage === 0) break;
    }
    return tracks;
  }

  async getCover(coverId) {
    if (!coverId) return null;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!this.token) await this.login();
      let response;
      try {
        response = await fetch(this.apiUrl('/static/cover', { coverId, size: 800 }), {
          headers: { Cookie: `music-token=${this.token}`, Accept: 'image/*', 'User-Agent': 'TingyuMusic/1.0' },
          signal: AbortSignal.timeout(30000),
        });
      } catch (error) {
        throw wrapError(error, { protocol: 'fnos' });
      }
      if (response.status === 401 && attempt === 0 && this.server.password) {
        await response.body?.cancel();
        await this.login();
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel();
        return null;
      }
      const mime = String(response.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      if (!mime.startsWith('image/')) {
        await response.body?.cancel();
        return null;
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!buffer.length || buffer.length > 20 * 1024 * 1024) return null;
      return { buffer, mime };
    }
    return null;
  }

  /**
   * fnOS stores lyrics separately from the track list. The web UI calls
   * GET /lyric/list?trackGUID=<guid> and picks the entry named by `preferred`.
   * Each entry is usually a full LRC document (isLRC=true), sometimes plain
   * text. A missing lyric is a normal result, not an error.
   */
  async getLyrics(guid) {
    if (!guid) return null;
    const data = await this.requestJson('GET', '/lyric/list', {
      query: { trackGUID: guid },
      timeout: 20000,
    });
    const list = Array.isArray(data?.list) ? data.list : [];
    const preferred = data?.preferred;
    const chosen = list.find((item) => item && preferred && String(item.guid) === String(preferred))
      || list.find((item) => item && typeof item.content === 'string' && item.content.trim())
      || list[0];
    if (!chosen || typeof chosen.content !== 'string' || !chosen.content.trim()) return null;
    return {
      content: chosen.content,
      format: chosen.isLRC === false ? 'plain' : 'lrc',
      offset: Number(chosen.offset) || 0,
      source: 'fnos',
      provider: chosen.source ?? null,
    };
  }

  async openStream(guid, { start = 0, end = Infinity } = {}) {
    const rangeValue = `bytes=${start}-${Number.isFinite(end) ? end : ''}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!this.token) await this.login();
      let currentUrl = this.apiUrl('/track/stream', { guid });
      let cookie = `music-token=${this.token}`;
      let needRelogin = false;
      for (let hop = 0; hop < 6; hop++) {
        let response;
        try {
          response = await fetch(currentUrl, {
            method: 'GET',
            redirect: 'manual',
            headers: {
              Cookie: cookie,
              Range: rangeValue,
              'Accept-Encoding': 'identity',
              'User-Agent': 'TingyuMusic/1.0',
            },
          });
        } catch (error) {
          throw wrapError(error, { protocol: 'fnos' });
        }
        if (process.env.ARIA_DEBUG) console.error('[fnos-stream]', rangeValue, '->', response.status, response.headers.get('content-range') || '-', response.headers.get('content-length') || '-', new URL(currentUrl).pathname);
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get('location');
          if (!location) throw new UserError('飞牛音乐音频流重定向缺少地址。', 'FNOS_BAD_REDIRECT');
          const from = new URL(currentUrl);
          const next = new URL(location, currentUrl);
          if (next.origin !== from.origin) cookie = '';
          currentUrl = next.toString();
          await response.body?.cancel();
          continue;
        }
        const mime = String(response.headers.get('content-type') || '').toLowerCase();
        if (response.status === 401 || mime.includes('application/json')) {
          let payload = null;
          try {
            payload = await response.json();
          } catch {
            // ignore
          }
          if (payload && (Number(payload.code) === 401 || /invalid token|99999/i.test(`${payload.code} ${payload.msg}`)) && attempt === 0 && this.server.password) {
            needRelogin = true;
            break;
          }
          if (payload) throw userErrorFromFnos(payload.code, payload.msg);
          throw await responseError(response);
        }
        if (![200, 206].includes(response.status)) throw await responseError(response);
        if (mime.includes('text/html')) {
          await response.body?.cancel();
          throw new UserError('飞牛音乐返回了网页而不是音频流，请检查 fnOS 音乐服务状态。', 'NOT_AUDIO_STREAM');
        }
        if (response.status === 206) {
          return rangeReadable(response.body, { start: 0, end: Number.isFinite(end) ? Math.max(0, end - start) : Infinity });
        }
        return rangeReadable(response.body, { start, end });
      }
      if (needRelogin) {
        await this.login();
        continue;
      }
      if (attempt === 0 && !needRelogin) throw new UserError('飞牛音乐音频流重定向次数过多。', 'TOO_MANY_REDIRECTS');
    }
    throw new UserError('飞牛音乐音频流请求失败。', 'FNOS_STREAM_FAILED');
  }

  async close() {}
}

module.exports = { FnOSAdapter, sha256 };
