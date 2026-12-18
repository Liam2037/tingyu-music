'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { UserError } = require('./errors');

function nowIso() {
  return new Date().toISOString();
}

function normalizeBaseUrl(input) {
  let raw = String(input || '').trim();
  if (!raw) throw new UserError('请填写 NAS 地址。');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = 'http://' + raw;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new UserError('NAS 地址格式不正确，例如 http://192.168.1.3:5666');
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw new UserError('只支持 HTTP 或 HTTPS 地址。');
  return url;
}

function normalizeServerDraft(draft, existing) {
  if (!draft || typeof draft !== 'object') throw new UserError('连接信息不完整。');
  const protocol = String(draft.protocol || existing?.protocol || '').toLowerCase();
  if (!['fnos', 'smb', 'webdav', 'local', '115'].includes(protocol)) throw new UserError('不支持的连接类型。');
  const base = existing ? { ...existing } : { id: crypto.randomUUID(), createdAt: nowIso() };
  const out = { ...base, protocol };
  out.accessType = (draft.accessType ?? existing?.accessType ?? 'lan') === 'remote' ? 'remote' : 'lan';
  out.name = String(draft.name || existing?.name || '').trim();
  if (protocol === '115') {
    if (!draft.password && !existing?.secretPassword) throw new UserError('请先完成 115 网盘扫码登录。');
    if (!out.name) out.name = existing?.name || '115 网盘';
  } else if (protocol === 'fnos') {
    const url = normalizeBaseUrl(draft.url || existing?.url);
    if (url.pathname.replace(/\/+$/, '').match(/^\/music(\/.*)?$/)) url.pathname = '';
    out.url = url.origin;
    out.username = String(draft.username ?? existing?.username ?? '').trim();
    if (!out.username) throw new UserError('请填写飞牛 OS 的用户名。');
    if (!draft.password && !existing?.secretPassword) throw new UserError('请填写飞牛 OS 登录密码。');
    if (!out.name) out.name = `飞牛音乐 · ${url.hostname}`;
    out.deviceId = existing?.deviceId || crypto.randomBytes(16).toString('hex');
  } else if (protocol === 'smb') {
    out.host = String(draft.host ?? existing?.host ?? '').trim().replace(/^smb:\/\//i, '').replace(/\/+$/, '');
    if (!out.host) throw new UserError('请填写 NAS 的 IP 地址或主机名。');
    out.port = Number(draft.port || existing?.port || 445);
    if (!Number.isInteger(out.port) || out.port < 1 || out.port > 65535) throw new UserError('SMB 端口应在 1–65535 之间。');
    out.share = String(draft.share ?? existing?.share ?? '').trim().replace(/^[\\/]+|[\\/]+$/g, '');
    if (!out.share) throw new UserError('请填写共享文件夹名称，例如 music。');
    out.username = String(draft.username ?? existing?.username ?? '').trim();
    out.domain = String(draft.domain ?? existing?.domain ?? '').trim();
    if (!out.name) out.name = `${out.host} · ${out.share}`;
  } else if (protocol === 'webdav') {
    const url = normalizeBaseUrl(draft.url || existing?.url);
    url.hash = '';
    url.search = '';
    if (!url.pathname.endsWith('/')) url.pathname += '/';
    out.url = url.toString();
    out.username = String(draft.username ?? existing?.username ?? '').trim();
    if (!out.name) out.name = `WebDAV · ${url.hostname}`;
  } else {
    out.path = path.resolve(String(draft.path ?? existing?.path ?? ''));
    if (!draft.path && !existing?.path) throw new UserError('请选择一个本机音乐文件夹。');
    if (!out.name) out.name = path.basename(out.path) || '本机音乐';
  }
  out.updatedAt = nowIso();
  return out;
}

function publicServer(server) {
  if (!server) return null;
  const { secretPassword, secretToken, ...rest } = server;
  return { ...rest, hasPassword: Boolean(secretPassword) };
}

class ConfigStore {
  constructor(directory, secretBox) {
    this.directory = directory;
    this.file = path.join(directory, 'aria-library.json');
    this.coverDir = path.join(directory, 'covers');
    this.coverThumbDir = path.join(directory, 'cover-thumbs');
    this.lyricsDir = path.join(directory, 'lyrics');
    this.secretBox = secretBox;
    fs.mkdirSync(directory, { recursive: true });
    fs.mkdirSync(this.coverDir, { recursive: true });
    fs.mkdirSync(this.coverThumbDir, { recursive: true });
    fs.mkdirSync(this.lyricsDir, { recursive: true });
    this.data = this._read();
  }

  _defaults() {
    return { version: 1, servers: [], tracks: [], favorites: [] };
  }

  _read() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return {
        ...this._defaults(),
        ...parsed,
        servers: Array.isArray(parsed.servers) ? parsed.servers : [],
        tracks: Array.isArray(parsed.tracks) ? parsed.tracks : [],
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      };
    } catch {
      return this._defaults();
    }
  }

  save() {
    fs.mkdirSync(this.directory, { recursive: true });
    const temp = this.file + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(temp, this.file);
  }

  getState() {
    return {
      version: this.data.version,
      servers: this.data.servers.map(publicServer),
      tracks: this.data.tracks,
      favorites: this.data.favorites,
    };
  }

  getServer(id, { withSecrets = false } = {}) {
    const server = this.data.servers.find((item) => item.id === id);
    if (!server) return null;
    if (!withSecrets) return publicServer(server);
    const copy = { ...server };
    const password = this.secretBox.open(server.secretPassword);
    if (password) copy.password = password;
    const token = this.secretBox.open(server.secretToken);
    if (token) copy.token = token;
    return copy;
  }

  listServers({ withSecrets = false } = {}) {
    return this.data.servers.map((server) => this.getServer(server.id, { withSecrets }));
  }

  upsertServer(draft) {
    const existing = draft.id ? this.data.servers.find((item) => item.id === draft.id) : null;
    const normalized = normalizeServerDraft(draft, existing);
    if (draft.password !== undefined && draft.password !== null && draft.password !== '') {
      normalized.secretPassword = this.secretBox.seal(String(draft.password));
    } else if (existing?.secretPassword) {
      normalized.secretPassword = existing.secretPassword;
    }
    if (draft.token) normalized.secretToken = this.secretBox.seal(String(draft.token));
    else if (existing?.secretToken) normalized.secretToken = existing.secretToken;
    if (existing) {
      const index = this.data.servers.findIndex((item) => item.id === existing.id);
      this.data.servers[index] = normalized;
    } else {
      this.data.servers.push(normalized);
    }
    this.save();
    return publicServer(normalized);
  }

  setServerSecret(id, field, value) {
    const server = this.data.servers.find((item) => item.id === id);
    if (!server) return;
    if (field === 'password') server.secretPassword = this.secretBox.seal(value);
    else if (field === 'token') server.secretToken = this.secretBox.seal(value);
    this.save();
  }

  removeServer(id) {
    const server = this.data.servers.find((item) => item.id === id);
    if (!server) return;
    const removedTrackIds = this.data.tracks.filter((t) => t.serverId === id).map((t) => t.id);
    this.data.servers = this.data.servers.filter((item) => item.id !== id);
    this.data.tracks = this.data.tracks.filter((t) => t.serverId !== id);
    const removedSet = new Set(removedTrackIds);
    this.data.favorites = this.data.favorites.filter((fav) => !removedSet.has(fav));
    for (const trackId of removedTrackIds) { this.deleteCover(trackId); this.deleteLyrics(trackId); }
    this.save();
  }

  getTracks() {
    return this.data.tracks;
  }

  getTrack(id) {
    return this.data.tracks.find((track) => track.id === id) || null;
  }

  replaceServerTracks(serverId, newTracks, { prune = true, scopePath = null } = {}) {
    const oldTracks = this.data.tracks.filter((t) => t.serverId === serverId);
    const kept = prune
      ? oldTracks.filter((t) => !(scopePath == null ? true : (t.path || '/').startsWith(scopePath)))
      : oldTracks;
    const newIds = new Set(newTracks.map((t) => t.id));
    const otherTracks = this.data.tracks.filter((t) => t.serverId !== serverId);
    this.data.tracks = [...otherTracks, ...kept, ...newTracks];
    const removed = oldTracks.filter((t) => !newIds.has(t.id) && !kept.includes(t));
    const removedIds = new Set(removed.map((t) => t.id));
    if (removedIds.size) {
      this.data.favorites = this.data.favorites.filter((fav) => !removedIds.has(fav));
      for (const id of removedIds) { this.deleteCover(id); this.deleteLyrics(id); }
    }
    this.save();
    return { removed: removed.length };
  }

  updateTrack(trackId, patch) {
    const track = this.data.tracks.find((t) => t.id === trackId);
    if (!track) return;
    Object.assign(track, patch);
    this.save();
  }

  setFavorite(trackId, favorite) {
    const exists = this.data.tracks.some((t) => t.id === trackId);
    if (favorite && exists) {
      if (!this.data.favorites.includes(trackId)) this.data.favorites.push(trackId);
    } else if (!favorite) {
      this.data.favorites = this.data.favorites.filter((id) => id !== trackId);
    }
    this.save();
    return this.data.favorites.slice();
  }

  coverPath(track, ext = null) {
    const wanted = ext || track.coverExt || 'jpg';
    return path.join(this.coverDir, `${track.id}.${wanted}`);
  }

  saveCover(trackId, buffer, mime = 'image/jpeg') {
    const ext = /png/i.test(mime) ? 'png' : /webp/i.test(mime) ? 'webp' : 'jpg';
    const dest = path.join(this.coverDir, `${trackId}.${ext}`);
    fs.writeFileSync(dest, buffer);
    for (const other of ['jpg', 'png', 'webp']) {
      if (other !== ext) fs.rmSync(path.join(this.coverDir, `${trackId}.${other}`), { force: true });
    }
    this.clearCoverThumbs(trackId);
    return ext;
  }

  readCover(track) {
    if (!track?.cover) return null;
    for (const ext of [track.coverExt, 'jpg', 'png', 'webp'].filter(Boolean)) {
      const file = path.join(this.coverDir, `${track.id}.${ext}`);
      if (fs.existsSync(file)) return { file, ext };
    }
    return null;
  }

  deleteCover(trackId) {
    for (const ext of ['jpg', 'png', 'webp']) {
      fs.rmSync(path.join(this.coverDir, `${trackId}.${ext}`), { force: true });
    }
    this.clearCoverThumbs(trackId);
  }

  coverThumbPath(trackId, size = 320) {
    const safeSize = Math.max(128, Math.min(512, Math.round(Number(size) || 320)));
    return path.join(this.coverThumbDir, `${trackId}.${safeSize}.jpg`);
  }

  clearCoverThumbs(trackId) {
    // Sizes that the renderer may request. Old thumbnails must never outlive
    // the cover they were resized from (scan updates, folder art, metadata fill).
    for (const size of [256, 320, 384, 512]) {
      fs.rmSync(this.coverThumbPath(trackId, size), { force: true });
    }
  }

  saveLyrics(trackId, payload) {
    const content = String(payload?.content || '').trim();
    if (!content) return false;
    fs.mkdirSync(this.lyricsDir, { recursive: true });
    const record = {
      content,
      format: payload.format === 'plain' ? 'plain' : 'lrc',
      source: String(payload.source || 'online'),
      offset: Number(payload.offset) || 0,
    };
    const dest = path.join(this.lyricsDir, `${trackId}.json`);
    const temp = dest + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(record), 'utf8');
    fs.renameSync(temp, dest);
    return true;
  }

  readLyrics(trackId) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(this.lyricsDir, `${trackId}.json`), 'utf8'));
      if (!parsed || typeof parsed.content !== 'string' || !parsed.content.trim()) return null;
      return {
        content: parsed.content,
        format: parsed.format === 'plain' ? 'plain' : 'lrc',
        source: String(parsed.source || 'online'),
        offset: Number(parsed.offset) || 0,
      };
    } catch {
      return null;
    }
  }

  deleteLyrics(trackId) {
    fs.rmSync(path.join(this.lyricsDir, `${trackId}.json`), { force: true });
    fs.rmSync(path.join(this.lyricsDir, `${trackId}.json.tmp`), { force: true });
  }
}

module.exports = { ConfigStore, normalizeServerDraft, publicServer };
