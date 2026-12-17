'use strict';

const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { UserError, mapNetworkError } = require('./errors');
const { isAudioFile, classifyTrack, extensionOf } = require('./formats');
const { parseTrackStream, fallbackFromFilename } = require('./metadata');
const { createAdapter } = require('./adapters');
const { normalizeServerDraft } = require('./config-store');
const { normalizeRemotePath, joinRemotePath, parentRemotePath, baseName } = require('./adapters/base');

const MAX_METADATA_BYTES = 6 * 1024 * 1024;
const MAX_FULL_METADATA_BYTES = 96 * 1024 * 1024;
const MAX_FOLDER_ART_BYTES = 12 * 1024 * 1024;
const FULL_PARSE_EXTENSIONS = new Set(['m4a', 'm4b', 'mp4', 'wv', 'ape', 'tta', 'tak']);
const IMAGE_FILE_RE = /\.(?:jpe?g|png|webp)$/i;

function mimeFromImageName(name) {
  if (/\.png$/i.test(name)) return 'image/png';
  if (/\.webp$/i.test(name)) return 'image/webp';
  return 'image/jpeg';
}

// Many local albums ship their front cover as cover.jpg/folder.jpg instead of
// embedding a picture in every audio file. Pick that artwork (or a same-named
// image next to the track) before the online cover lookup has to do any work.
function pickFolderArt(imageItems, audioName) {
  if (!imageItems.length) return null;
  const byName = new Map(imageItems.map((item) => [item.name.toLowerCase(), item]));
  const base = String(audioName || '').replace(/\.[^.]+$/, '').toLowerCase();
  for (const ext of ['jpg', 'jpeg', 'png', 'webp']) {
    const sameName = byName.get(`${base}.${ext}`);
    if (sameName) return sameName;
  }
  const ranked = [/^cover\./i, /^folder\./i, /^front\./i, /^album\.?art(?:work)?\./i, /^artwork\./i];
  for (const pattern of ranked) {
    const hit = imageItems.find((item) => pattern.test(item.name));
    if (hit) return hit;
  }
  return null;
}

async function readStreamBuffer(stream, limit) {
  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of stream) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      chunks.push(buf);
      total += buf.length;
      if (total >= limit) break;
    }
  } finally {
    try { stream.destroy(); } catch { /* already closed */ }
  }
  const buffer = Buffer.concat(chunks);
  return buffer.subarray(0, limit);
}

function stableTrackId(serverId, key) {
  return 'tr_' + crypto.createHash('sha1').update(`${serverId}|${key}`).digest('hex').slice(0, 24);
}

async function mapLimit(items, limit, worker) {
  let next = 0;
  const runners = Array.from({ length: Math.min(Math.max(1, limit), items.length || 1) }, async () => {
    while (next < items.length) {
      const index = next++;
      await worker(items[index], index);
    }
  });
  await Promise.all(runners);
}

function collatorCompare(a, b) {
  return String(a || '').localeCompare(String(b || ''), 'zh-Hans-CN', { numeric: true, sensitivity: 'base' });
}

class Library extends EventEmitter {
  constructor(store) {
    super();
    this.store = store;
    this.adapters = new Map();
    this.scanning = new Map();
  }

  emitEvent(event) {
    this.emit('event', event);
  }

  async getAdapter(serverId) {
    if (this.adapters.has(serverId)) return this.adapters.get(serverId);
    const server = this.store.getServer(serverId, { withSecrets: true });
    if (!server) throw new UserError('找不到这个 NAS 连接，它可能已被移除。', 'SERVER_NOT_FOUND');
    const adapter = createAdapter(server, {
      onToken: (token) => {
        try { this.store.setServerSecret(serverId, 'token', token); } catch { /* ignore persistence race */ }
      },
    });
    this.adapters.set(serverId, adapter);
    return adapter;
  }

  async invalidateAdapter(serverId) {
    const adapter = this.adapters.get(serverId);
    this.adapters.delete(serverId);
    if (adapter) {
      try { await adapter.close(); } catch { /* ignore */ }
    }
  }

  async closeAll() {
    const all = [...this.adapters.values()];
    this.adapters.clear();
    await Promise.allSettled(all.map((adapter) => adapter.close()));
  }

  mergeDraftWithExisting(draft) {
    const existing = draft.id ? this.store.getServer(draft.id, { withSecrets: true }) : null;
    const normalized = normalizeServerDraft(draft, existing);
    if (draft.password !== undefined && draft.password !== null && draft.password !== '') normalized.password = String(draft.password);
    else normalized.password = existing?.password || '';
    if (draft.token) normalized.token = String(draft.token);
    else normalized.token = existing?.token || '';
    return normalized;
  }

  async testServer(draft) {
    const normalized = this.mergeDraftWithExisting(draft);
    if (normalized.protocol === 'smb' && !normalized.password) normalized.password = '';
    if (normalized.protocol === 'fnos' && !normalized.password) {
      throw new UserError('请输入飞牛 OS 登录密码。', 'MISSING_CREDENTIALS');
    }
    const adapter = createAdapter(normalized);
    try {
      const result = await adapter.test();
      return {
        ok: true,
        message: result.message || '连接成功',
        ...(result.username ? { username: result.username } : {}),
        ...(result.total !== undefined ? { total: result.total } : {}),
      };
    } catch (error) {
      throw mapNetworkError(error, { protocol: normalized.protocol, share: normalized.share });
    } finally {
      try { await adapter.close(); } catch { /* ignore */ }
    }
  }

  async browse(serverId, remotePath = '/') {
    const server = this.store.getServer(serverId);
    if (!server) throw new UserError('找不到这个 NAS 连接。', 'SERVER_NOT_FOUND');
    if (server.protocol === 'fnos') throw new UserError('飞牛音乐资料库无需选择文件夹，直接同步即可。', 'NOT_SUPPORTED');
    const adapter = await this.getAdapter(serverId);
    const current = normalizeRemotePath(remotePath);
    let items;
    try {
      items = await adapter.list(current);
    } catch (error) {
      throw mapNetworkError(error, { protocol: server.protocol, share: server.share });
    }
    const folders = items.filter((i) => i.isDirectory).sort((a, b) => collatorCompare(a.name, b.name));
    const files = items.filter((i) => !i.isDirectory && isAudioFile(i.name)).sort((a, b) => collatorCompare(a.name, b.name));
    return { path: current, parent: parentRemotePath(current), folders, files, name: current === '/' ? server.name : baseName(current) };
  }

  async scanServer(serverId) {
    const server = this.store.getServer(serverId, { withSecrets: true });
    if (!server) throw new UserError('找不到这个 NAS 连接。', 'SERVER_NOT_FOUND');
    if (this.scanning.has(serverId)) throw new UserError('这个资料库正在扫描中，请稍候。', 'SCAN_IN_PROGRESS');
    const promise = server.protocol === 'fnos' ? this._scanFnos(server) : this._scanTree(server, '/', true);
    this.scanning.set(serverId, promise);
    try {
      return await promise;
    } catch (error) {
      const mapped = mapNetworkError(error, { protocol: server.protocol, share: server.share });
      this.emitEvent({ type: 'scan', phase: 'error', serverId, message: mapped.message });
      throw mapped;
    } finally {
      this.scanning.delete(serverId);
    }
  }

  async scanFolder(serverId, remotePath = '/', { recursive = true } = {}) {
    const server = this.store.getServer(serverId, { withSecrets: true });
    if (!server) throw new UserError('找不到这个 NAS 连接。', 'SERVER_NOT_FOUND');
    if (server.protocol === 'fnos') return this.scanServer(serverId);
    if (this.scanning.has(serverId)) throw new UserError('这个资料库正在扫描中，请稍候。', 'SCAN_IN_PROGRESS');
    const promise = this._scanTree(server, normalizeRemotePath(remotePath), Boolean(recursive));
    this.scanning.set(serverId, promise);
    try {
      return await promise;
    } catch (error) {
      const mapped = mapNetworkError(error, { protocol: server.protocol, share: server.share });
      this.emitEvent({ type: 'scan', phase: 'error', serverId, message: mapped.message });
      throw mapped;
    } finally {
      this.scanning.delete(serverId);
    }
  }

  async _scanTree(server, rootPath, recursive) {
    const serverId = server.id;
    const adapter = await this.getAdapter(serverId);
    const progress = (extra) => this.emitEvent({ type: 'scan', serverId, ...extra });
    progress({ phase: 'discovering', found: 0, processed: 0, current: rootPath });
    const queue = [rootPath];
    const folderArtByFile = new Map();
    const files = [];
    let visited = 0;
    while (queue.length) {
      const directory = queue.shift();
      let items;
      try {
        items = await adapter.list(directory);
      } catch (error) {
        if (directory === rootPath) throw mapNetworkError(error, { protocol: server.protocol, share: server.share });
        // A single unreadable subfolder should not abort a whole library scan.
        continue;
      }
      visited++;
      const imageItems = items.filter((item) => !item.isDirectory && IMAGE_FILE_RE.test(item.name));
      for (const item of items) {
        if (item.isDirectory) {
          if (recursive) queue.push(item.path);
        } else if (isAudioFile(item.name)) {
          files.push(item);
          const folderArt = pickFolderArt(imageItems, item.name);
          if (folderArt) folderArtByFile.set(item.path, folderArt);
          if (files.length % 25 === 0) progress({ phase: 'discovering', found: files.length, processed: 0, folders: visited });
        }
      }
      progress({ phase: 'discovering', found: files.length, processed: 0, folders: visited, current: directory });
    }
    if (!files.length) {
      progress({ phase: 'done', found: 0, processed: 0, added: 0, updated: 0, removed: 0, total: 0 });
      return { added: 0, updated: 0, removed: 0, total: 0, found: 0 };
    }

    const previous = new Map(this.store.getTracks().filter((t) => t.serverId === serverId).map((t) => [t.id, t]));
    const newTracks = [];
    let processed = 0;
    let failedMeta = 0;
    const concurrency = server.protocol === 'local' ? 4 : 3;
    await mapLimit(files, concurrency, async (entry) => {
      const id = stableTrackId(serverId, entry.path);
      const prior = previous.get(id);
      let track = null;
      const unchanged = prior && prior.size === entry.size && prior.mtimeMs === entry.mtimeMs && prior.coverChecked === true && prior.metaParsed === true;
      if (unchanged) {
        track = { ...prior };
      } else {
        const fallback = fallbackFromFilename(entry.name);
        let stream = null;
        let parsed = null;
        try {
          stream = await adapter.createReadStream(entry.path, { start: 0, end: Math.min(MAX_METADATA_BYTES, Math.max(0, entry.size - 1)) });
          parsed = await parseTrackStream(stream, entry.name, entry.size);
          stream = null;
        } catch {
          if (stream) { try { stream.destroy(); } catch { /* ignore */ } }
          parsed = null;
        }
        // MP4/M4A stores its `moov` atom at the end in many ALAC files, and
        // WavPack/APE/TTA tag blocks often live at the tail too. For these
        // containers only, retry with the complete file (bounded at 96 MB) so
        // the first scan still learns codec, bit depth, sample rate and tags.
        if ((!parsed || parsed.ok === false) && FULL_PARSE_EXTENSIONS.has(extensionOf(entry.name)) && entry.size > 0 && entry.size <= MAX_FULL_METADATA_BYTES) {
          let fullStream = null;
          try {
            fullStream = await adapter.createReadStream(entry.path, { start: 0, end: Math.max(0, entry.size - 1) });
            const fullParsed = await parseTrackStream(fullStream, entry.name, entry.size);
            fullStream = null;
            if (fullParsed && fullParsed.ok) parsed = fullParsed;
          } catch {
            if (fullStream) { try { fullStream.destroy(); } catch { /* ignore */ } }
          }
        }
        if (!parsed) {
          failedMeta++;
          const flags = classifyTrack({ filename: entry.name });
          parsed = {
            ok: false,
            track: {
              title: fallback.title, artist: fallback.artist, album: fallback.album, albumArtist: fallback.artist,
              ...flags, durationMs: 0, cover: null,
            },
          };
        }
        track = {
          id,
          serverId,
          source: server.protocol,
          path: entry.path,
          filename: entry.name,
          size: Number(entry.size) || 0,
          mtimeMs: entry.mtimeMs || null,
          addedAt: prior?.addedAt || Date.now(),
          ...parsed.track,
          cover: false,
          coverChecked: true,
          metaParsed: parsed.ok === true,
        };
        if (prior?.lyricsSource) track.lyricsSource = prior.lyricsSource;
        if (entry.pickCode) track.pickCode = entry.pickCode;
        delete track.coverData;
        if (parsed.track.cover) {
          const ext = this.store.saveCover(id, parsed.track.cover.data, parsed.track.cover.mime);
          track.cover = true;
          track.coverExt = ext;
        } else if (prior?.cover && unchanged === false) {
          // Keep a previously cached cover if the file was not rewritten but
          // metadata parsing was skipped/failed this time.
          if (prior.size === entry.size && prior.mtimeMs === entry.mtimeMs && prior.cover) {
            track.cover = true;
            track.coverExt = prior.coverExt || 'jpg';
          } else {
            this.store.deleteCover(id);
          }
        }
      }
      newTracks.push(track);
      processed++;
      progress({ phase: 'reading', found: files.length, processed, current: entry.path, cover: track.cover });
    });
    // Read explicit folder artwork once per track that still has no embedded
    // cover. This works for local folders and SMB/WebDAV libraries alike.
    await mapLimit(newTracks.filter((track) => !track.cover && folderArtByFile.has(track.path)), 4, async (track) => {
      const art = folderArtByFile.get(track.path);
      if (!art || !art.size || art.size > MAX_FOLDER_ART_BYTES) return;
      let stream = null;
      try {
        stream = await adapter.createReadStream(art.path, { start: 0, end: art.size - 1 });
        const buffer = await readStreamBuffer(stream, MAX_FOLDER_ART_BYTES);
        stream = null;
        if (!buffer.length) return;
        const ext = this.store.saveCover(track.id, buffer, mimeFromImageName(art.name));
        track.cover = true;
        track.coverExt = ext;
        track.coverSource = 'folder';
      } catch {
        // Folder art is optional; an unreadable image must not abort the scan.
      } finally {
        if (stream && !stream.destroyed) { try { stream.destroy(); } catch { /* ignore */ } }
      }
    });
    const { removed } = this.store.replaceServerTracks(serverId, newTracks, {
      prune: true,
      scopePath: rootPath === '/' ? null : rootPath,
    });
    // Keep the return value of replaceServerTracks while adding counts for the UI.
    const added = newTracks.filter((t) => !previous.has(t.id)).length;
    const updated = newTracks.length - added;
    const result = { added, updated, removed, total: newTracks.length, found: files.length, failedMeta };
    progress({ phase: 'done', found: files.length, processed: newTracks.length, ...result });
    return result;
  }

  async _scanFnos(server) {
    const serverId = server.id;
    const adapter = await this.getAdapter(serverId);
    const progress = (extra) => this.emitEvent({ type: 'scan', serverId, ...extra });
    progress({ phase: 'reading', found: 0, processed: 0, current: '正在读取飞牛音乐资料库…' });
    let tracks;
    try {
      tracks = await adapter.fetchAllTracks((p) => progress({ phase: 'reading', found: p.found, processed: p.parsed, total: p.total, page: p.page, current: '正在读取飞牛音乐资料库…' }));
    } catch (error) {
      throw mapNetworkError(error, { protocol: 'fnos' });
    }
    const previous = new Map(this.store.getTracks().filter((t) => t.serverId === serverId).map((t) => [t.id, t]));
    for (const track of tracks) {
      const prior = previous.get(track.id);
      track.addedAt = prior?.addedAt || track.addedAt || Date.now();
      track.cover = false;
      track.coverChecked = false;
      if (prior?.lyricsSource) track.lyricsSource = prior.lyricsSource;
    }
    const uniqueCovers = [...new Set(tracks.map((t) => t.coverId).filter(Boolean))];
    const covers = new Map();
    let coversDone = 0;
    await mapLimit(uniqueCovers, 4, async (coverId) => {
      try {
        const cover = await adapter.getCover(coverId);
        if (cover) covers.set(coverId, cover);
      } catch {
        // A missing cover should never invalidate the music library import.
      }
      coversDone++;
      if (coversDone % 8 === 0) progress({ phase: 'covers', found: tracks.length, processed: tracks.length, coversDone, coversTotal: uniqueCovers.length, current: '正在缓存专辑封面…' });
    });
    for (const track of tracks) {
      const prior = previous.get(track.id);
      if (track.coverId && covers.has(track.coverId)) {
        const cover = covers.get(track.coverId);
        const ext = this.store.saveCover(track.id, cover.buffer, cover.mime);
        track.cover = true;
        track.coverExt = ext;
      } else if (prior?.cover && prior.coverId === track.coverId && prior.coverExt) {
        track.cover = true;
        track.coverExt = prior.coverExt;
      }
      track.coverChecked = true;
    }
    const { removed } = this.store.replaceServerTracks(serverId, tracks, { prune: true });
    const added = tracks.filter((t) => !previous.has(t.id)).length;
    const updated = tracks.length - added;
    const result = { added, updated, removed, total: tracks.length, found: tracks.length };
    progress({ phase: 'done', ...result, processed: tracks.length });
    return result;
  }

  async openTrackStream(trackId, { start = 0, end = Infinity } = {}) {
    const track = this.store.getTrack(trackId);
    if (!track) throw new UserError('找不到这首音乐，资料库可能已更新。', 'TRACK_NOT_FOUND');
    const adapter = await this.getAdapter(track.serverId);
    if (track.source === 'fnos') return adapter.openStream(track.guid, { start, end });
    if (track.source === '115') return adapter.createReadStream(track.pickCode || track.path, { start, end });
    return adapter.createReadStream(track.path, { start, end });
  }

  getTrackSize(trackId) {
    const track = this.store.getTrack(trackId);
    return Number(track?.size) || null;
  }

  async _readSidecarLyrics(track) {
    if (!track?.path) return null;
    const source = String(track.path);
    const dot = source.lastIndexOf('.');
    const slash = Math.max(source.lastIndexOf('/'), source.lastIndexOf('\\'));
    if (dot <= slash) return null;
    const base = source.slice(0, dot);
    try {
      const adapter = await this.getAdapter(track.serverId);
      for (const candidate of [`${base}.lrc`, `${base}.LRC`]) {
        let stream;
        try {
          stream = await adapter.createReadStream(candidate, { start: 0, end: 512 * 1024 - 1 });
          const chunks = [];
          let total = 0;
          for await (const chunk of stream) {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            chunks.push(buf);
            total += buf.length;
            if (total >= 512 * 1024) { try { stream.destroy(); } catch { /* ignore */ } break; }
          }
          const raw = Buffer.concat(chunks);
          if (!raw.length) continue;
          let text;
          if (raw.length >= 2 && raw[0] === 0xff && raw[1] === 0xfe) text = new TextDecoder('utf-16le').decode(raw.subarray(2));
          else {
            text = raw.toString('utf8');
            if (text.includes('\uFFFD')) { try { text = new TextDecoder('gb18030').decode(raw); } catch { /* keep utf8 */ } }
          }
          text = text.replace(/^\uFEFF/, '').trim();
          if (text) return { content: text, format: 'lrc', source: 'sidecar', offset: 0 };
        } catch { /* try the next candidate / no sidecar */ }
        finally { if (stream && !stream.destroyed) { try { stream.destroy(); } catch { /* ignore */ } } }
      }
    } catch { /* sidecar lyrics are optional */ }
    return null;
  }

  async getLyrics(trackId) {
    const track = this.store.getTrack(trackId);
    if (!track) throw new UserError('找不到这首音乐，资料库可能已更新。', 'TRACK_NOT_FOUND');
    let payload = null;
    let networkError = null;
    if (track.source === 'fnos') {
      try {
        const adapter = await this.getAdapter(track.serverId);
        if (typeof adapter.getLyrics === 'function') payload = await adapter.getLyrics(track.guid);
      } catch (error) {
        // A cached lyric filled by「扫描封面歌词」should still be readable
        // when the NAS is briefly unreachable. Only report the network error
        // if there is no cached lyric to fall back to.
        networkError = mapNetworkError(error, { protocol: 'fnos' });
      }
    } else {
      payload = await this._readSidecarLyrics(track);
    }
    if (!payload) payload = this.store.readLyrics(track.id);
    if (payload && payload.source && track.lyricsSource !== payload.source) {
      // Remember that this track is known to have lyrics so the gap scan does
      // not keep listing it as missing.
      track.lyricsSource = payload.source;
      this.store.save();
    }
    if (!payload && networkError) throw networkError;
    return payload;
  }
}

module.exports = { Library, stableTrackId, mapLimit, collatorCompare };
