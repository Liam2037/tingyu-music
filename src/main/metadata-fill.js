'use strict';

const { UserError } = require('./errors');

const NETEASE_SEARCH = 'https://music.163.com/api/cloudsearch/pc';
const NETEASE_LYRIC = 'https://music.163.com/api/song/lyric';
const QQ_SEARCH = 'https://c.y.qq.com/soso/fcgi-bin/client_search_cp';
const QQ_LYRIC = 'https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg';
const LRCLIB_SEARCH = 'https://lrclib.net/api/search';
const ITUNES_SEARCH = 'https://itunes.apple.com/search';
const MAX_COVER_BYTES = 8 * 1024 * 1024;
const MAX_NETEASE_RESULTS = 50;

const NETEASE_HEADERS = Object.freeze({
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://music.163.com/',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.6',
});
const LRCLIB_HEADERS = Object.freeze({
  'User-Agent': 'TingyuMusic/1.1.5 (metadata lookup; https://liam2037.github.io/tingyu-downloads/)',
  Accept: 'application/json',
});
const ITUNES_HEADERS = Object.freeze({
  'User-Agent': 'TingyuMusic/1.1.5',
  Accept: 'application/json',
});
// QQ Music's public web search returns its own catalog of Chinese releases
// (including audiophile/cover albums that NetEase and iTunes do not index).
// It may wrap JSON in a JSONP-style callback, so responses are parsed loosely.
const QQ_HEADERS = Object.freeze({
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://y.qq.com/',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.6',
});
const QQ_COVER_BASE = 'https://y.gtimg.cn/music/photo_new/T002R500x500M000';

function normalizeText(value) {
  return String(value || '').normalize('NFKC').toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[·•・.。,，、'"“”‘’`^~!@#$%&*()_+\-=\[\]{};:<>\/\\|?！？：；]/g, '')
    .trim();
}

function titleVariants(title) {
  const text = String(title || '').trim();
  const stripped = text
    .replace(/\([^)]*\)|（[^）]*）|\[[^\]]*\]|【[^】]*】/g, ' ')
    .replace(/\s+-\s+(?:live|remix|acoustic|instrumental|伴奏|现场|纯音乐).*$/i, ' ')
    .trim();
  return [...new Set([normalizeText(text), normalizeText(stripped)].filter(Boolean))];
}

function bigramSet(text) {
  const set = new Set();
  if (text.length <= 1) { if (text) set.add(text); return set; }
  for (let i = 0; i < text.length - 1; i++) set.add(text.slice(i, i + 2));
  return set;
}

function diceSimilarity(a, b) {
  const left = bigramSet(a);
  const right = bigramSet(b);
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const gram of left) if (right.has(gram)) shared++;
  return (2 * shared) / (left.size + right.size);
}

function textSimilarity(a, b) {
  const left = normalizeText(a);
  const right = normalizeText(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const shorter = Math.min(left.length, right.length);
  const longer = Math.max(left.length, right.length);
  if (longer >= 4 && shorter >= 2 && (left.includes(right) || right.includes(left))) {
    return Math.min(0.94, 0.72 + 0.22 * (shorter / longer));
  }
  return diceSimilarity(left, right);
}

function splitArtists(value) {
  return String(value || '').split(/\s*(?:\/|,|，|、|;|&|\+| feat\.? | ft\.? | featuring )\s*/i)
    .map((part) => part.trim()).filter((part) => part && !/^(?:未知|unknown|various)/i.test(part));
}

function parseJsonLoose(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) throw new Error('音乐平台返回了空内容');
  try { return JSON.parse(trimmed); } catch { /* JSONP wrapper or trailing semicolon */ }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
  throw new Error('音乐平台返回格式无法解析');
}

function artistSimilarity(trackArtist, candidateArtist) {
  const left = splitArtists(trackArtist);
  const right = splitArtists(candidateArtist);
  if (!left.length || !right.length) return 0;
  let best = 0;
  for (const a of left) {
    for (const b of right) best = Math.max(best, textSimilarity(a, b));
  }
  return best;
}

function isUnknownArtist(value) {
  return splitArtists(value).length === 0;
}

function rankCandidate(track, candidate) {
  const variants = titleVariants(track.title);
  const candidateTitles = [candidate.title, ...titleVariants(candidate.title)];
  let titleScore = 0;
  for (const want of variants) for (const got of candidateTitles) titleScore = Math.max(titleScore, textSimilarity(want, got));
  const artistScore = artistSimilarity(track.artist, candidate.artist);
  const durationDelta = Number(track.durationMs) > 0 && Number(candidate.durationMs) > 0
    ? Math.abs(Number(track.durationMs) - Number(candidate.durationMs))
    : null;
  const score = titleScore * 120 + artistScore * 45 - (durationDelta == null ? 0 : Math.min(75, durationDelta / 1000 * 4));
  return { titleScore, artistScore, durationDelta, score };
}

function isConfidentMatch(track, rank) {
  const artistKnown = !isUnknownArtist(track.artist);
  const { titleScore: title, artistScore: artist, durationDelta: delta } = rank;
  // Same title and almost the same duration is a strong signal even when one
  // side uses traditional characters or a slightly different artist credit.
  if (title >= 0.995 && delta != null && delta <= 3000) return true;
  if (title >= 0.995 && !artistKnown) return true;
  if (title >= 0.995 && artist >= 0.62 && (delta == null || delta <= 8000)) return true;
  if (title >= 0.995 && artist >= 0.3 && delta != null && delta <= 5000) return true;
  if (title >= 0.86 && artist >= 0.55 && (delta == null || delta <= 5000)) return true;
  if (title >= 0.75 && artist >= 0.78 && (delta == null || delta <= 4000)) return true;
  return false;
}

function bestCandidate(track, candidates) {
  let best = null;
  let bestRank = null;
  for (const candidate of candidates) {
    if (!candidate || !candidate.title) continue;
    const rank = rankCandidate(track, candidate);
    if (!bestRank || rank.score > bestRank.score) { best = candidate; bestRank = rank; }
  }
  if (!best || !isConfidentMatch(track, bestRank)) return null;
  return { ...best, rank: bestRank };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class MetadataFill {
  constructor(store, library, options = {}) {
    this.store = store;
    this.library = library;
    this.fetchImpl = options.fetchImpl || ((url, init) => fetch(url, init));
    this.log = options.log || (() => {});
    this.running = false;
    this.controller = null;
  }

  isRunning() {
    return this.running;
  }

  cancel() {
    if (this.controller) this.controller.abort();
  }

  hasLyrics(track) {
    return Boolean(track?.lyricsSource) || (track?.source === 'fnos' && track?.hasLyrics === true);
  }

  inspect(serverId = null) {
    const servers = new Map(this.store.listServers().map((server) => [server.id, server]));
    const tracks = this.store.getTracks().filter((track) => !serverId || track.serverId === serverId);
    const candidates = [];
    let missingCover = 0;
    let missingLyrics = 0;
    let missingBoth = 0;
    for (const track of tracks) {
      const cover = !track.cover;
      const lyrics = !this.hasLyrics(track);
      if (cover) missingCover++;
      if (lyrics) missingLyrics++;
      if (!cover && !lyrics) continue;
      if (cover && lyrics) missingBoth++;
      candidates.push({
        id: track.id,
        title: track.title || track.filename || '未命名歌曲',
        artist: track.artist || '未知艺术家',
        album: track.album || '',
        durationMs: Number(track.durationMs) || 0,
        source: track.source || '',
        serverName: servers.get(track.serverId)?.name || '',
        missingCover: cover,
        missingLyrics: lyrics,
      });
    }
    candidates.sort((a, b) => Number(b.missingCover) - Number(a.missingCover)
      || String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hans-CN', { numeric: true, sensitivity: 'base' })
      || String(a.artist || '').localeCompare(String(b.artist || ''), 'zh-Hans-CN', { numeric: true, sensitivity: 'base' }));
    return { totalTracks: tracks.length, missingCover, missingLyrics, missingBoth, candidates };
  }

  async scan(ids, { onProgress } = {}) {
    if (this.running) throw new UserError('正在补全封面和歌词，请稍候。', 'METADATA_SCAN_IN_PROGRESS');
    const wanted = new Set((ids || []).map(String));
    const tracks = this.store.getTracks().filter((track) => wanted.has(track.id));
    this.running = true;
    this.controller = new AbortController();
    const { signal } = this.controller;
    const result = {
      total: tracks.length, processed: 0, coverAdded: 0, lyricsAdded: 0,
      lyricsExisting: 0, coverNotFound: 0, lyricsNotFound: 0, failed: 0, canceled: false,
    };
    const emit = (extra = {}) => {
      try { onProgress?.({ phase: 'scanning', ...result, ...extra }); } catch { /* progress is best-effort */ }
    };
    emit({ current: '' });
    try {
      let processed = 0;
      let sinceSave = 0;
      let next = 0;
      const runners = Array.from({ length: Math.min(3, tracks.length || 1) }, async () => {
        while (!signal.aborted) {
          const index = next++;
          if (index >= tracks.length) return;
          const track = tracks[index];
          const missingCover = !track.cover;
          const missingLyrics = !this.hasLyrics(track);
          const ctx = {};
          if (missingCover || missingLyrics) {
            try {
              if (missingCover) {
                const filled = await this._fillCover(track, ctx, signal);
                if (signal.aborted) return;
                if (filled) result.coverAdded++; else result.coverNotFound++;
              }
              if (missingLyrics) {
                if (signal.aborted) return;
                let existing = null;
                // fnOS exposes hasLyric in its own track list; a track without
                // that flag would need the online fallback anyway. Skip the
                // extra NAS round-trip for every fnOS track.
                if (track.source !== 'fnos') {
                  try { existing = await this.library.getLyrics(track.id); }
                  catch { existing = null; }
                }
                if (signal.aborted) return;
                if (existing?.content && String(existing.content).trim()) {
                  if (existing.source && track.lyricsSource !== existing.source) track.lyricsSource = existing.source;
                  result.lyricsExisting++;
                } else {
                  const found = await this._findOnlineLyrics(track, ctx, signal);
                  if (signal.aborted) return;
                  if (found) {
                    this.store.saveLyrics(track.id, found);
                    track.lyricsSource = found.source;
                    track.lyricsUpdatedAt = Date.now();
                    result.lyricsAdded++;
                  } else {
                    result.lyricsNotFound++;
                  }
                }
              }
            } catch (error) {
              if (signal.aborted) return;
              result.failed++;
              this.log(`metadata fill failed: ${track.id} ${error?.message || error}`);
            }
          }
          processed++;
          result.processed = processed;
          sinceSave++;
          if (sinceSave >= 8) { sinceSave = 0; try { this.store.save(); } catch { /* retry at the end */ } }
          emit({ current: track.title || track.filename || '' });
        }
      });
      await Promise.all(runners);
      this.store.save();
      result.canceled = signal.aborted;
      const after = this.inspect(null);
      result.remainingCover = after.missingCover;
      result.remainingLyrics = after.missingLyrics;
      try { onProgress?.({ phase: 'done', ...result }); } catch { /* progress is best-effort */ }
      return result;
    } finally {
      this.running = false;
      this.controller = null;
    }
  }

  async _request(url, headers, signal, timeoutMs = 12000) {
    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal?.aborted) throw Object.assign(new Error('已取消'), { name: 'AbortError' });
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const onAbort = () => controller.abort();
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      try {
        const response = await this.fetchImpl(url, { method: 'GET', headers, signal: controller.signal, redirect: 'follow' });
        if (response.status === 429 || response.status >= 500) {
          try { await response.body?.cancel?.(); } catch { /* ignore */ }
          throw new Error(`HTTP ${response.status}`);
        }
        return response;
      } catch (error) {
        lastError = error;
        if (signal?.aborted || error?.name === 'AbortError') throw error;
        if (attempt === 0) await sleep(650);
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
      }
    }
    throw lastError || new Error('网络请求失败');
  }

  async _json(url, headers, signal, timeoutMs = 12000) {
    const response = await this._request(url, headers, signal, timeoutMs);
    if (!response.ok) { try { await response.body?.cancel?.(); } catch { /* ignore */ } throw new Error(`HTTP ${response.status}`); }
    return response.json();
  }

  async _qqJson(url, signal, timeoutMs = 12000) {
    const response = await this._request(url, QQ_HEADERS, signal, timeoutMs);
    if (!response.ok) { try { await response.body?.cancel?.(); } catch { /* ignore */ } throw new Error(`HTTP ${response.status}`); }
    return parseJsonLoose(await response.text());
  }

  async _neteaseCandidates(track, ctx, signal) {
    if (!ctx.netease) {
      const query = [track.title, track.artist].filter((part) => part && !isUnknownArtist(part)).join(' ').trim().slice(0, 180);
      const url = `${NETEASE_SEARCH}?s=${encodeURIComponent(query)}&type=1&limit=${MAX_NETEASE_RESULTS}&offset=0`;
      ctx.netease = this._json(url, NETEASE_HEADERS, signal)
        .then((data) => (Array.isArray(data?.result?.songs) ? data.result.songs : []).map((song) => ({
          provider: 'netease',
          id: String(song.id || ''),
          title: String(song.name || ''),
          artist: (Array.isArray(song.ar) ? song.ar : Array.isArray(song.artists) ? song.artists : []).map((a) => a?.name).filter(Boolean).join(' / '),
          album: String(song.al?.name || song.album?.name || ''),
          durationMs: Number(song.dt || song.duration) || 0,
          coverUrl: String(song.al?.picUrl || song.album?.picUrl || '').replace(/^http:\/\//i, 'https://'),
        })).filter((item) => item.title))
        .catch((error) => { ctx.neteaseError = error; return []; });
    }
    return ctx.netease;
  }

  async _itunesCandidates(track, ctx, signal) {
    if (!ctx.itunes) {
      const query = [track.title, track.artist].filter((part) => part && !isUnknownArtist(part)).join(' ').trim().slice(0, 180);
      const url = `${ITUNES_SEARCH}?term=${encodeURIComponent(query)}&entity=song&limit=25&country=US`;
      ctx.itunes = this._json(url, ITUNES_HEADERS, signal, 15000)
        .then((data) => (Array.isArray(data?.results) ? data.results : []).map((song) => ({
          provider: 'itunes',
          id: String(song.trackId || ''),
          title: String(song.trackName || ''),
          artist: String(song.artistName || ''),
          album: String(song.collectionName || ''),
          durationMs: Number(song.trackTimeMillis) || 0,
          coverUrl: String(song.artworkUrl100 || song.artworkUrl60 || '')
            .replace(/\/\d+x\d+bb\./, '/600x600bb.')
            .replace(/^http:\/\//i, 'https://'),
        })).filter((item) => item.title))
        .catch((error) => { ctx.itunesError = error; return []; });
    }
    return ctx.itunes;
  }

  async _qqCandidates(track, ctx, signal) {
    if (!ctx.qq) {
      const query = [track.title, track.artist].filter((part) => part && !isUnknownArtist(part)).join(' ').trim().slice(0, 180);
      const url = `${QQ_SEARCH}?p=1&n=20&w=${encodeURIComponent(query)}&format=json`;
      ctx.qq = this._qqJson(url, signal, 12000)
        .then((data) => (Array.isArray(data?.data?.song?.list) ? data.data.song.list : []).map((song) => ({
          provider: 'qq',
          id: String(song.songmid || ''),
          title: String(song.songname || '').replace(/<[^>]*>/g, ''),
          artist: (Array.isArray(song.singer) ? song.singer : []).map((singer) => singer?.name).filter(Boolean).join(' / '),
          album: String(song.albumname || ''),
          durationMs: Number(song.interval) * 1000 || 0,
          coverUrl: song.albummid ? `${QQ_COVER_BASE}${encodeURIComponent(song.albummid)}.jpg` : '',
        })).filter((item) => item.title))
        .catch((error) => { ctx.qqError = error; return []; });
    }
    return ctx.qq;
  }

  async _fillCover(track, ctx, signal) {
    const netease = bestCandidate(track, await this._neteaseCandidates(track, ctx, signal));
    if (netease?.coverUrl && await this._downloadCover(track, netease.coverUrl, 'netease', signal)) return true;
    if (signal.aborted) return false;
    // QQ Music has much broader coverage for Chinese audiophile/cover albums
    // (for example 梅小琴《奔流》), which are often missing from NetEase/iTunes.
    const qq = bestCandidate(track, await this._qqCandidates(track, ctx, signal));
    if (qq?.coverUrl && await this._downloadCover(track, qq.coverUrl, 'qq', signal)) return true;
    if (signal.aborted) return false;
    const itunes = bestCandidate(track, await this._itunesCandidates(track, ctx, signal));
    if (itunes?.coverUrl && await this._downloadCover(track, itunes.coverUrl, 'itunes', signal)) return true;
    return false;
  }

  async _downloadCover(track, url, source, signal) {
    if (!/^https:\/\//i.test(url)) return false;
    let response;
    try { response = await this._request(url, source === 'qq' ? QQ_HEADERS : NETEASE_HEADERS, signal, 20000); }
    catch { return false; }
    if (!response.ok) { try { await response.body?.cancel?.(); } catch { /* ignore */ } return false; }
    const mime = String(response.headers.get('content-type') || '').toLowerCase();
    if (!mime.startsWith('image/')) { try { await response.body?.cancel?.(); } catch { /* ignore */ } return false; }
    let bytes;
    try { bytes = Buffer.from(await response.arrayBuffer()); }
    catch { return false; }
    if (bytes.length < 512 || bytes.length > MAX_COVER_BYTES) return false;
    try {
      const ext = this.store.saveCover(track.id, bytes, mime);
      track.cover = true;
      track.coverExt = ext;
      track.coverSource = source;
      return true;
    } catch { return false; }
  }

  async _fetchNeteaseLyric(id, signal) {
    if (!id) return null;
    const url = `${NETEASE_LYRIC}?id=${encodeURIComponent(id)}&lv=1&kv=1&tv=-1`;
    const data = await this._json(url, NETEASE_HEADERS, signal);
    if (data?.nolyric || data?.uncollected) return null;
    const content = String(data?.lrc?.lyric || '').trim();
    if (!content) return null;
    return { content, format: 'lrc', source: 'netease', offset: 0 };
  }

  async _fetchQqLyric(id, signal) {
    if (!id) return null;
    const url = `${QQ_LYRIC}?songmid=${encodeURIComponent(id)}&format=json&nobase64=1`;
    const data = await this._qqJson(url, signal);
    const content = String(data?.lyric || '').trim();
    if (!content) return null;
    // QQ sometimes puts a listener comment in `lyric` for tracks without a
    // real lyric. Only accept timed LRC from this unofficial source.
    if (!/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/.test(content)) return null;
    return { content, format: 'lrc', source: 'qq', offset: 0 };
  }

  _lrclibCandidates(track, data) {
    return (Array.isArray(data) ? data : []).filter((item) => item && !item.instrumental).map((item) => ({
      provider: 'lrclib',
      id: String(item.id || ''),
      title: String(item.trackName || item.name || ''),
      artist: String(item.artistName || ''),
      album: String(item.albumName || ''),
      durationMs: item.duration ? Math.round(Number(item.duration) * 1000) : 0,
      syncedLyrics: item.syncedLyrics || '',
      plainLyrics: item.plainLyrics || '',
    })).filter((item) => item.syncedLyrics || item.plainLyrics);
  }

  async _findLrclibLyrics(track, signal) {
    const query = [track.title, track.artist].filter((part) => part && !isUnknownArtist(part)).join(' ').trim().slice(0, 180);
    const url = `${LRCLIB_SEARCH}?q=${encodeURIComponent(query)}`;
    let data;
    try { data = await this._json(url, LRCLIB_HEADERS, signal, 15000); }
    catch { return null; }
    let chosen = bestCandidate(track, this._lrclibCandidates(track, data));
    if (!chosen) return null;
    const synced = String(chosen.syncedLyrics || '').trim();
    const plain = String(chosen.plainLyrics || '').trim();
    const content = synced || plain;
    if (!content) return null;
    return { content, format: synced ? 'lrc' : 'plain', source: 'lrclib', offset: 0 };
  }

  _lyricPicks(track, candidates) {
    const inspected = candidates.map((candidate, order) => ({ candidate, order, rank: rankCandidate(track, candidate) }));
    const strict = bestCandidate(track, candidates);
    // Prefer the closest artist/duration match. If its lyric is empty (common
    // for audiophile re-recordings), try at most two other exact-title
    // candidates from the same search — lyrics are generally shared by covers.
    const sameTitle = inspected.filter((item) => item.rank.titleScore >= 0.995)
      .sort((a, b) => {
        if (Boolean(bestCandidate(track, [a.candidate])) !== Boolean(bestCandidate(track, [b.candidate]))) {
          return Number(Boolean(bestCandidate(track, [b.candidate]))) - Number(Boolean(bestCandidate(track, [a.candidate])));
        }
        const ad = a.rank.durationDelta == null ? Number.MAX_SAFE_INTEGER : a.rank.durationDelta;
        const bd = b.rank.durationDelta == null ? Number.MAX_SAFE_INTEGER : b.rank.durationDelta;
        return ad - bd || a.order - b.order;
      });
    const picks = [];
    if (strict) picks.push(candidates.find((candidate) => candidate.id === strict.id) || strict);
    for (const item of sameTitle) {
      if (picks.length >= 3) break;
      if (!picks.some((picked) => picked?.id === item.candidate.id)) picks.push(item.candidate);
    }
    return picks.filter(Boolean);
  }

  async _findLyricsFromCandidates(track, candidates, fetchLyric, signal) {
    for (const candidate of this._lyricPicks(track, candidates)) {
      if (signal.aborted) return null;
      try {
        const payload = await fetchLyric(candidate.id);
        if (payload) return payload;
      } catch { if (signal.aborted) return null; }
    }
    return null;
  }

  async _findOnlineLyrics(track, ctx, signal) {
    const netease = await this._findLyricsFromCandidates(track, await this._neteaseCandidates(track, ctx, signal), (id) => this._fetchNeteaseLyric(id, signal), signal);
    if (netease) return netease;
    if (signal.aborted) return null;
    const qq = await this._findLyricsFromCandidates(track, await this._qqCandidates(track, ctx, signal), (id) => this._fetchQqLyric(id, signal), signal);
    if (qq) return qq;
    if (signal.aborted) return null;
    return this._findLrclibLyrics(track, signal);
  }
}

module.exports = {
  MetadataFill,
  normalizeText,
  textSimilarity,
  artistSimilarity,
  rankCandidate,
  isConfidentMatch,
  bestCandidate,
};
