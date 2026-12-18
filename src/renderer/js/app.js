(function () {
  'use strict';

  const H = window.AriaHost;
  const I = window.AriaIcons;
  const U = window.AriaUtils;
  const C = window.AriaCovers;
  const AudioCore = window.AriaAudioCore;
  const PosterWall = window.TingyuPosterWall;
  const { esc, fmtDuration, fmtLongDuration, fmtBytes, fmtCount, clamp } = U;
  const ICON = (name, size = 20, cls = '') => I.render(name, size, cls);
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const collator = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' });
  const compareText = (a, b) => collator.compare(String(a || ''), String(b || ''));
  const PROTOCOL_LABEL = { fnos: '飞牛音乐', smb: 'SMB 共享', webdav: 'WebDAV', local: '本机文件夹', '115': '115 网盘' };
  const PROTOCOL_ICON = { fnos: 'wave', smb: 'server', webdav: 'link', local: 'folder', '115': 'link' };
  const LIST_PAGE_SIZE = 100;
  const NP_QUEUE_LIMIT = 80;
  // 作者联系方式（显示在侧栏底部版本号上方，纯展示）。
  const QQ_GROUP_NUMBER = '777682935';
  const SOUND_STORAGE_KEY = 'aria.sound.v1';
  let homeViewCache = null;

  const S = {
    platform: H.platform,
    capabilities: {},
    version: '1.0.0',
    servers: [],
    tracks: [],
    favorites: [],
    customPosters: [],
    favoriteSet: new Set(),
    tracksById: new Map(),
    albums: [],
    albumMap: new Map(),
    artists: [],
    artistMap: new Map(),
    view: 'home',
    params: {},
    query: '',
    filter: 'all',
    sort: 'default',
    lists: {},
    scan: null,
    scanTimer: null,
    expanded: false,
    queueOpen: false,
    modal: null,
    popover: null,
    seekDraft: null,
    lastPlayerErrorToast: null,
    discoverTick: 0,
    sliderRetry: false,
    lastStatus: null,
    listLimit: LIST_PAGE_SIZE,
    lyricsOpen: true,
    lyrics: null,
    lyricsCache: new Map(),
    lyricActive: -1,
    prefetchTimer: null,
    prefetching: new Set(),
    update: null,
    updateReadyPromptedFor: '',
    sound: AudioCore.normalizeSoundSettings(readStoredSoundSettings()),
    loudness: {
      entries: {}, scanning: false, progress: null, error: null,
      totalTracks: 0, completeTracks: 0, totalAlbums: 0, completeAlbums: 0,
      targetLufs: AudioCore.LOUDNESS_TARGET_LUFS,
    },
    loudnessAutoScanTried: false,
  };

  let P = null;
  let started = false;
  let searchRenderScheduled = false;
  let progressTimer = null;

  function readStoredSoundSettings() {
    try { return JSON.parse(localStorage.getItem(SOUND_STORAGE_KEY) || 'null'); } catch { return null; }
  }

  /* ------------------------------------------------------------------ */
  /* Generic helpers                                                     */
  /* ------------------------------------------------------------------ */

  function serverById(id) { return S.servers.find((server) => server.id === id) || null; }
  function serverNameForTrack(track) { return serverById(track?.serverId)?.name || 'NAS'; }
  function albumTracksSorted(album) { return album.tracks.slice().sort(albumTrackOrder); }
  function albumTrackOrder(a, b) {
    return ((a.discNo || 1) - (b.discNo || 1)) || ((a.trackNo || 999) - (b.trackNo || 999)) || compareText(a.title, b.title);
  }
  function qualityRank(track) { return track?.dsd ? 4 : track?.hiRes ? 3 : track?.lossless ? 2 : 1; }
  function bestTrack(tracks) {
    let best = tracks[0];
    for (const track of tracks) if (qualityRank(track) > qualityRank(best)) best = track;
    return best;
  }
  function sumDuration(tracks) { return tracks.reduce((sum, track) => sum + (Number(track.durationMs) || 0) / 1000, 0); }
  function encodedAlbumKey(album) { return encodeURIComponent(album.key); }
  function albumFromParam(param) {
    try { return S.albumMap.get(decodeURIComponent(param || '')) || null; } catch { return null; }
  }
  function formatSpec(track) { return U.specText(track); }
  function qPill(track) {
    const q = U.qualityMeta(track);
    return `<span class="quality-pill ${q.tone}">${esc(q.label)}</span>`;
  }
  function inlineQuality(track) {
    const q = U.qualityMeta(track);
    return `<span class="row-inline-quality"><span class="quality-pill ${q.tone}">${esc(q.label)}</span><span>${esc(q.detail || '')}</span></span>`;
  }
  function trackCover(track, options = {}) {
    return C.coverMarkup({
      track,
      title: options.title || track.album || track.title,
      subtitle: options.subtitle || track.artist,
      seed: options.seed || track.id,
      className: options.className || '',
      minimal: Boolean(options.minimal),
    });
  }
  function albumCover(album, extraClass = '') {
    return C.coverMarkup({
      track: album.coverTrack || album.tracks[0],
      title: album.title, subtitle: album.artist, seed: album.key, className: extraClass,
    });
  }
  function artistCover(artist) {
    return C.coverMarkup({
      track: artist.coverTrack || artist.tracks[0],
      title: artist.name, subtitle: 'ARTIST', seed: `artist:${artist.name}`,
    });
  }
  function escapeAttr(value) { return esc(value); }
  function favoriteButton(track, { current = false } = {}) {
    const favorite = S.favoriteSet.has(track.id);
    return `<button class="icon-btn heart-btn ${favorite ? 'is-favorite' : ''}" data-action="favorite" data-id="${track.id}" ${current ? 'data-favorite-current' : ''} aria-label="${favorite ? '取消收藏' : '收藏'}" title="${favorite ? '取消收藏' : '收藏'}">${ICON('heart', 17)}</button>`;
  }

  /* ------------------------------------------------------------------ */
  /* Lyrics (LRC parser + synced display helpers)                        */
  /* ------------------------------------------------------------------ */

  function parseLyricsPayload(payload) {
    const empty = { lines: [], plain: '', source: null, synced: false };
    if (!payload) return empty;
    let content = typeof payload === 'string' ? payload : String(payload.content || '');
    if (!content.trim()) return empty;
    content = content.replace(/^\uFEFF/, '');
    let offsetMs = Number(payload.offset) || 0;
    const offsetTag = content.match(/\[offset:\s*([+-]?\d+)\]/i);
    if (offsetTag) offsetMs += Number(offsetTag[1]) || 0;
    const timed = [];
    const plainLines = [];
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.replace(/\s+$/, '');
      if (!line.trim()) continue;
      const times = [];
      let text = line.replace(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g, (_all, min, sec, frac) => {
        const fraction = frac ? Number(('0.' + frac)) : 0;
        times.push((Number(min) * 60 + Number(sec) + fraction) * 1000);
        return '';
      });
      text = text.replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '').trim();
      if (times.length) {
        for (const time of times) timed.push({ time: Math.max(0, time + offsetMs), text: text || '♪' });
        continue;
      }
      if (/^\[[a-zA-Z#]+:[^\]]*\]\s*$/.test(line.trim())) continue;
      if (text) plainLines.push(text);
    }
    timed.sort((a, b) => a.time - b.time);
    if (timed.length) return { lines: timed, plain: '', source: payload.source || null, synced: true };
    if (plainLines.length) return { lines: plainLines.map((text) => ({ time: null, text })), plain: plainLines.join('\n'), source: payload.source || null, synced: false };
    const stripped = content.replace(/^\[[^\]]+\]\s*$/gm, '').trim();
    return stripped ? { lines: stripped.split(/\r?\n/).map((text) => ({ time: null, text })), plain: stripped, source: payload.source || null, synced: false } : empty;
  }

  const LYRIC_SOURCE_LABELS = { fnos: '飞牛音乐歌词', sidecar: '同目录 LRC', netease: '网易云歌词', lrclib: 'LRCLIB 歌词' };
  function lyricSourceLabel(source) { return LYRIC_SOURCE_LABELS[source] || ''; }

  function prepareLyrics(track) {
    if (!track) { S.lyrics = null; S.lyricActive = -1; return; }
    const id = track.id;
    const cached = S.lyricsCache.get(id);
    if (cached) { S.lyrics = { trackId: id, loading: false, error: null, ...cached }; S.lyricActive = -1; return; }
    if (S.lyrics && S.lyrics.trackId === id && S.lyrics.loading) return;
    S.lyrics = { trackId: id, loading: true, error: null, lines: [], plain: '', source: null, synced: false };
    S.lyricActive = -1;
    H.invoke('lyric.get', { trackId: id }).then((payload) => {
      const parsed = parseLyricsPayload(payload);
      S.lyricsCache.set(id, parsed);
      if (S.lyrics && S.lyrics.trackId === id) {
        S.lyrics = { trackId: id, loading: false, error: null, ...parsed };
        if (S.expanded) renderNowPlaying();
      }
    }).catch((error) => {
      if (S.lyrics && S.lyrics.trackId === id) {
        S.lyrics = { trackId: id, loading: false, error: error.message || '歌词加载失败', lines: [], plain: '', source: null, synced: false };
        if (S.expanded) renderNowPlaying();
      }
    });
  }

  function lyricsPanelHtml(lyrics) {
    const head = `<div class="np-lyrics-head"><span class="np-pill">${ICON('list', 13)} 歌词</span><span class="np-lyrics-source">${lyrics.loading ? '正在获取…' : lyrics.error ? '加载失败' : lyricSourceLabel(lyrics.source)}${lyrics.synced ? ' · 同步滚动' : ''}</span></div>`;
    if (lyrics.loading) return `${head}<div class="np-lyrics-body"><div class="lyric-state"><span class="spinner"></span><span>正在加载歌词…</span></div></div>`;
    if (lyrics.error) return `${head}<div class="np-lyrics-body"><div class="lyric-state"><span>歌词加载失败：${esc(lyrics.error)}</span><button class="btn small" type="button" data-action="reload-lyrics">${ICON('refresh', 14)} 重试</button></div></div>`;
    const noLyricHint = '飞牛音乐、同目录 .lrc 和在线歌词库里暂时没有匹配到这首歌。可以到侧栏「扫描封面歌词」再试一次。';
    if (!lyrics.lines || !lyrics.lines.length) return `${head}<div class="np-lyrics-body"><div class="lyric-state"><span>这首歌暂时没有歌词。</span><span class="lyric-state-sub">${noLyricHint}</span></div></div>`;
    const body = lyrics.lines.map((line, index) => line.time != null
      ? `<button class="lyric-line" type="button" data-action="lyric-seek" data-time="${line.time}" data-lyric-index="${index}" title="点击跳到这一句">${esc(line.text)}</button>`
      : `<div class="lyric-line is-plain" data-lyric-index="${index}">${esc(line.text)}</div>`).join('');
    return `${head}<div class="np-lyrics-body" id="np-lyrics-body" tabindex="0">${body}</div>`;
  }

  function syncLyricsUI(positionOverride) {
    if (!S.expanded) return;
    const body = $('#np-lyrics-body');
    const lyrics = S.lyrics;
    if (!body || !lyrics || !lyrics.lines || !lyrics.lines.length || !lyrics.synced) return;
    const state = P?.state || {};
    let position = positionOverride !== undefined ? positionOverride : P?.estimatePosition?.() || 0;
    if (S.seekDraft !== null) position = S.seekDraft;
    const ms = Math.max(0, Number(position) * 1000);
    let active = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      const time = lyrics.lines[i].time;
      if (time == null) continue;
      if (time <= ms + 60) active = i; else break;
    }
    if (active === S.lyricActive) return;
    S.lyricActive = active;
    for (const node of $$('.lyric-line', body)) node.classList.toggle('is-active', Number(node.dataset.lyricIndex) === active);
    const current = body.querySelector(`.lyric-line[data-lyric-index="${active}"]`);
    if (current) {
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const top = current.offsetTop - body.clientHeight / 2 + current.offsetHeight / 2;
      try { body.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' }); } catch { body.scrollTop = Math.max(0, top); }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Now Playing stage: a pastel gradient derived from the current cover */
  /* ------------------------------------------------------------------ */
  const NP_PALETTE_CACHE = new Map();

  function parseHexRgb(hex) {
    const raw = String(hex || '#7a7a7a').replace('#', '');
    const full = raw.length === 3 ? raw.split('').map((ch) => ch + ch).join('') : raw.padEnd(6, '7').slice(0, 6);
    return [parseInt(full.slice(0, 2), 16) || 0, parseInt(full.slice(2, 4), 16) || 0, parseInt(full.slice(4, 6), 16) || 0];
  }

  function rgbToHsl(r, g, b) {
    const rr = r / 255, gg = g / 255, bb = b / 255;
    const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rr) h = (gg - bb) / d + (gg < bb ? 6 : 0);
      else if (max === gg) h = (bb - rr) / d + 2;
      else h = (rr - gg) / d + 4;
      h *= 60;
    }
    return { h, s, l };
  }

  function hueGap(a, b) {
    const d = Math.abs(a - b) % 360;
    return Math.min(d, 360 - d);
  }

  function hslCss(h, s, l, a = 1) {
    const hue = Math.round(((h % 360) + 360) % 360);
    return `hsla(${hue}, ${Math.round(U.clamp(s, 0, 1) * 100)}%, ${Math.round(U.clamp(l, 0, 1) * 100)}%, ${Math.round(U.clamp(a, 0, 1) * 100) / 100})`;
  }

  function buildNpPalette(colors, seed) {
    const list = (colors || []).filter((c) => c && Number.isFinite(c.h) && Number.isFinite(c.s) && Number.isFinite(c.l))
      .sort((a, b) => (b.weight || 0) - (a.weight || 0));
    if (!list.length) list.push({ h: U.hashString(String(seed || 'aria')) % 360, s: 0.5, l: 0.52, weight: 1 });
    const first = list[0];
    // Prefer neighbouring hues over a loud complementary colour so a cover
    // never turns the whole stage muddy (e.g. orange + teal = brown/olive).
    const pickNext = (picked) => {
      let best = null, bestScore = 0;
      for (const c of list) {
        if (picked.some((p) => hueGap(p.h, c.h) < 18)) continue;
        const gap = hueGap(c.h, first.h);
        const proximity = Math.cos((gap * Math.PI) / 180);
        const score = (c.weight || 0.1) * (0.62 + 0.38 * (proximity + 1) / 2);
        if (score > bestScore) { best = c; bestScore = score; }
      }
      return best;
    };
    const second = pickNext([first]) || {
      h: (first.h + (first.h < 180 ? 38 : 322)) % 360, s: Math.max(0.32, first.s * 0.86), l: first.l, weight: 0.4,
    };
    const third = pickNext([first, second]) || {
      h: (first.h + (first.h < 180 ? -42 : 42)) % 360, s: Math.max(0.30, first.s * 0.82), l: first.l, weight: 0.3,
    };
    const soft = (c, a) => hslCss(c.h, c.s * 0.98 + 0.10, c.l + 0.26, a);
    const base = (c, lift, maxL) => hslCss(c.h, c.s * 0.60, U.clamp(c.l * lift + 0.24, 0.38, maxL), 1);
    return {
      c1: soft(first, 0.95),
      c2: soft(second, 0.86),
      c3: soft(third, 0.76),
      base1: base(first, 0.46, 0.56),
      base2: base(second, 0.34, 0.46),
      glow1: hslCss(first.h, first.s + 0.12, Math.min(0.82, first.l + 0.28), 0.9),
      glow2: hslCss(third.h, third.s + 0.10, Math.min(0.80, third.l + 0.26), 0.75),
    };
  }

  function fallbackNpPalette(track) {
    const hexes = U.paletteFor(track?.id || track?.title || 'aria');
    const colors = hexes.map((hex, index) => {
      const [r, g, b] = parseHexRgb(hex);
      const hsl = rgbToHsl(r, g, b);
      return { ...hsl, weight: (3 - index) * 10 + hsl.s * 2 };
    });
    return buildNpPalette(colors, track?.id || 'aria');
  }

  function npPaletteVars(palette, coverUrl) {
    return `--np-c1:${palette.c1};--np-c2:${palette.c2};--np-c3:${palette.c3};--np-base1:${palette.base1};--np-base2:${palette.base2};--np-glow1:${palette.glow1};--np-glow2:${palette.glow2};${coverUrl ? `--np-cover:url("${coverUrl}");` : ''}`;
  }

  function extractNpPaletteFromUrl(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        try {
          const n = 40;
          const canvas = document.createElement('canvas');
          canvas.width = n; canvas.height = n;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, n, n);
          const data = ctx.getImageData(0, 0, n, n).data;
          const bins = new Map();
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 160) continue;
            const r = data[i], g = data[i + 1], b = data[i + 2];
            const hsl = rgbToHsl(r, g, b);
            if (hsl.l < 0.025 || hsl.l > 0.97) continue;
            const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
            let entry = bins.get(key);
            if (!entry) { entry = { r: 0, g: 0, b: 0, weight: 0, count: 0 }; bins.set(key, entry); }
            entry.r += r; entry.g += g; entry.b += b; entry.count++;
            entry.weight += 0.18 + hsl.s * 1.6 * (0.4 + Math.min(hsl.l, 1 - hsl.l));
          }
          const buckets = [...bins.values()].map((entry) => {
            const r = entry.r / entry.count, g = entry.g / entry.count, b = entry.b / entry.count;
            return { ...rgbToHsl(r, g, b), r, g, b, weight: entry.weight };
          }).sort((a, b) => b.weight - a.weight);
          const picked = [];
          for (const bucket of buckets) {
            if (picked.length >= 3) break;
            if (picked.every((p) => Math.hypot(p.r - bucket.r, p.g - bucket.g, p.b - bucket.b) > 52)) picked.push(bucket);
          }
          const coverUrl = canvas.toDataURL('image/jpeg', 0.68);
          resolve({ palette: picked.length ? buildNpPalette(picked, url.slice(0, 32)) : null, coverUrl });
        } catch { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function refreshNpPalette(track) {
    if (!track) return;
    const existing = NP_PALETTE_CACHE.get(track.id);
    if (existing && (existing.final || existing.loading)) return;
    const entry = { palette: fallbackNpPalette(track), coverUrl: null, loading: Boolean(track.cover), final: !track.cover };
    NP_PALETTE_CACHE.set(track.id, entry);
    if (!track.cover) return;
    (async () => {
      let palette = null, coverUrl = null;
      try {
        const url = await C.loadCover(track.id);
        if (url) {
          const extracted = await extractNpPaletteFromUrl(url);
          if (extracted) { palette = extracted.palette; coverUrl = extracted.coverUrl; }
        }
      } catch { /* fall back to the cover seed palette */ }
      entry.loading = false;
      entry.final = true;
      if (palette) entry.palette = palette;
      if (coverUrl) entry.coverUrl = coverUrl;
      NP_PALETTE_CACHE.set(track.id, entry);
      if (P?.getCurrentTrack?.()?.id !== track.id) return;
      const root = $('#now-playing');
      const backdrop = root?.querySelector('.np-backdrop');
      if (backdrop) {
        backdrop.setAttribute('style', npPaletteVars(entry.palette, entry.coverUrl));
        backdrop.classList.add('has-cover-palette');
      }
    })();
  }

  function rebuildDerived() {
    const albumMap = new Map();
    const artistMap = new Map();
    const albumArtistCounts = new Map();
    S.tracksById = new Map(S.tracks.map((track) => [track.id, track]));
    S.favoriteSet = new Set(S.favorites);
    for (const track of S.tracks) {
      const akey = U.albumKey(track);
      const trackAlbumArtist = U.albumArtistOf(track);
      let album = albumMap.get(akey);
      if (!album) {
        album = {
          key: akey, title: track.album || '未知专辑', artist: trackAlbumArtist,
          year: track.year || null, tracks: [], addedAt: 0, coverTrack: null,
          duration: 0, artists: new Set(),
        };
        albumMap.set(akey, album);
        albumArtistCounts.set(akey, new Map());
      }
      album.tracks.push(track);
      album.addedAt = Math.max(album.addedAt, Number(track.addedAt) || 0);
      if (!album.year && track.year) album.year = track.year;
      if (!album.coverTrack || (!album.coverTrack.cover && track.cover)) album.coverTrack = track;
      const counts = albumArtistCounts.get(akey);
      const rawAlbumArtist = String(track.albumArtist || '').replace(/\s+/g, ' ').trim();
      const trackArtist = String(track.artist || '').replace(/\s+/g, ' ').trim();
      const explicitAlbumArtist = rawAlbumArtist && !U.isUnknownArtistCredit(rawAlbumArtist) && rawAlbumArtist !== trackArtist
        ? rawAlbumArtist : '';
      if (explicitAlbumArtist) counts.set(explicitAlbumArtist, (counts.get(explicitAlbumArtist) || 0) + 1);
      const artistNames = U.trackArtistNames(track);
      if (!explicitAlbumArtist) {
        for (const artistName of artistNames) counts.set(artistName, (counts.get(artistName) || 0) + 1);
      }
      for (const artistName of artistNames) {
        let artist = artistMap.get(artistName);
        if (!artist) {
          artist = { name: artistName, tracks: [], albums: new Set(), addedAt: 0, coverTrack: null, duration: 0 };
          artistMap.set(artistName, artist);
        }
        artist.tracks.push(track);
        artist.albums.add(akey);
        artist.addedAt = Math.max(artist.addedAt, Number(track.addedAt) || 0);
        if (!artist.coverTrack || (!artist.coverTrack.cover && track.cover)) artist.coverTrack = track;
        album.artists.add(artistName);
      }
    }
    for (const album of albumMap.values()) {
      album.tracks.sort(albumTrackOrder);
      album.duration = sumDuration(album.tracks);
      // A fnOS album shares one album GUID across solo and duet tracks, so
      // show the artist credited most often on its tracks (or the explicit
      // album artist used by tagged local/SMB/WebDAV files).
      let bestArtist = album.artist;
      let bestCount = -1;
      for (const [name, count] of albumArtistCounts.get(album.key) || []) {
        if (count > bestCount) { bestArtist = name; bestCount = count; }
      }
      album.artist = bestArtist;
    }
    for (const artist of artistMap.values()) {
      artist.tracks.sort((a, b) => compareText(a.album, b.album) || albumTrackOrder(a, b));
      artist.duration = sumDuration(artist.tracks);
    }
    S.albumMap = albumMap;
    S.albums = [...albumMap.values()].sort((a, b) => (b.addedAt - a.addedAt) || compareText(a.title, b.title));
    S.artistMap = artistMap;
    S.artists = [...artistMap.values()].sort((a, b) => (b.tracks.length - a.tracks.length) || compareText(a.name, b.name));
  }

  function sortedTracksForView(tracks) {
    const list = tracks.slice();
    if (S.sort === 'artist') list.sort((a, b) => compareText(a.artist, b.artist) || compareText(a.album, b.album) || albumTrackOrder(a, b));
    else if (S.sort === 'added') list.sort((a, b) => (Number(b.addedAt) || 0) - (Number(a.addedAt) || 0) || compareText(a.title, b.title));
    else if (S.sort === 'duration') list.sort((a, b) => (Number(b.durationMs) || 0) - (Number(a.durationMs) || 0));
    else list.sort((a, b) => compareText(a.title, b.title));
    return list;
  }

  /* ------------------------------------------------------------------ */
  /* Reusable view fragments                                             */
  /* ------------------------------------------------------------------ */

  function qualityBadgeStack(track) {
    const q = U.qualityMeta(track);
    return `<div class="track-quality">${qPill(track)}<span class="quality-detail">${esc(q.detail || '')}</span></div>`;
  }

  function trackRow(track, index, listKey) {
    const current = P && P.state.currentTrackId === track.id;
    const playing = current && P.state.status === 'playing';
    return `<div class="track-row ${current ? 'is-current' : ''} ${playing ? 'is-playing' : ''}" data-track-row="${track.id}" data-action="play-row" data-id="${track.id}" data-list="${escapeAttr(listKey)}" role="button" tabindex="0" aria-label="播放 ${escapeAttr(track.title)} - ${escapeAttr(track.artist)}">
      <div class="track-index"><span class="num">${String(index + 1).padStart(2, '0')}</span><span class="row-play">${ICON('play', 15)}</span><span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span></div>
      <div class="track-main"><div class="track-cover">${trackCover(track, { className: 'tiny' })}</div><div class="track-info"><div class="track-title">${U.highlight(track.title, S.query)}</div><div class="track-artist">${U.highlight(track.artist, S.query)}${inlineQuality(track)}</div></div></div>
      <div class="track-album">${U.highlight(track.album || '未知专辑', S.query)}</div>
      ${qualityBadgeStack(track)}
      <div class="track-duration">${fmtDuration((track.durationMs || 0) / 1000)}</div>
      <div class="track-actions">${favoriteButton(track)}<button class="icon-btn more-btn" data-action="track-menu" data-id="${track.id}" aria-label="更多操作" title="更多操作">${ICON('more', 18)}</button></div>
    </div>`;
  }

  function trackTable(tracks, listKey, { note = '', columnNote = '' } = {}) {
    if (!tracks.length) return '';
    const head = `<div class="track-table-head"><div>#</div><div>标题 / 艺术家</div><div class="th-album">专辑</div><div>音质</div><div class="th-duration">时长</div><div></div></div>`;
    return `<div class="track-table">${head}${tracks.map((track, index) => trackRow(track, index, listKey)).join('')}</div>${columnNote ? `<div class="table-note">${esc(columnNote)}</div>` : ''}${note ? `<div class="table-note">${esc(note)}</div>` : ''}`;
  }

  function loadMoreRow(shown, total) {
    if (total <= shown) return '';
    return `<div class="load-more-row"><button class="btn secondary" type="button" data-action="show-more-tracks">显示更多歌曲（已显示 ${fmtCount(shown)} / ${fmtCount(total)}）</button><span class="load-more-hint">每次多显示 ${LIST_PAGE_SIZE} 首，保持滚动流畅</span></div>`;
  }

  // Large libraries are rendered in pages. Building thousands of track rows at
  // once blocks the renderer for seconds (and makes every scroll frame janky).
  function pagedTrackTable(tracks, listKey, options = {}) {
    if (!tracks.length) return '';
    const limit = Math.max(LIST_PAGE_SIZE, Number(S.listLimit) || LIST_PAGE_SIZE);
    const shown = tracks.slice(0, limit);
    return trackTable(shown, listKey, options) + loadMoreRow(shown.length, tracks.length);
  }

  function albumCard(album) {
    return `<div class="album-card" data-action="open-album" data-album="${escapeAttr(encodedAlbumKey(album))}" role="button" tabindex="0" aria-label="打开专辑 ${escapeAttr(album.title)}">
      <div class="album-art-wrap">${albumCover(album)}<button class="art-play" data-action="play-album" data-album="${escapeAttr(encodedAlbumKey(album))}" aria-label="播放专辑 ${escapeAttr(album.title)}" title="播放专辑">${ICON('play', 17)}</button></div>
      <div class="album-card-title">${esc(album.title)}</div>
      <div class="album-card-meta">${esc(album.artist)}${album.year ? ` · ${album.year}` : ''}</div>
      <div class="album-card-sub">${album.tracks.length} 首 · ${esc(U.qualityMeta(bestTrack(album.tracks)).label)}</div>
    </div>`;
  }

  function pageHead(titleHtml, subHtml, actionsHtml = '') {
    return `<div class="page-head"><div class="page-head-main"><h2 class="page-title">${titleHtml}</h2>${subHtml ? `<div class="page-sub">${subHtml}</div>` : ''}</div>${actionsHtml ? `<div class="page-actions">${actionsHtml}</div>` : ''}</div>`;
  }

  function playAllButton(listKey, label = '播放全部') {
    return `<button class="btn accent" data-action="play-list" data-list="${escapeAttr(listKey)}">${ICON('play', 16)} ${esc(label)}</button>`;
  }
  function shuffleButton(listKey, label = '随机播放') {
    return `<button class="btn" data-action="shuffle-list" data-list="${escapeAttr(listKey)}">${ICON('shuffle', 16)} ${esc(label)}</button>`;
  }

  function emptyState({ icon = 'music', title, desc = '', actions = '' }) {
    return `<div class="empty-state"><div class="empty-icon">${ICON(icon, 34)}</div><h3 class="empty-title">${esc(title)}</h3>${desc ? `<p class="empty-desc">${esc(desc)}</p>` : ''}${actions ? `<div class="empty-actions">${actions}</div>` : ''}</div>`;
  }

  /* ------------------------------------------------------------------ */
  /* Views                                                               */
  /* ------------------------------------------------------------------ */

  function welcomeHtml() {
    return `<section class="welcome">
      <div class="welcome-copy">
        <div class="welcome-eyebrow">${ICON('sparkles', 14)} 为无损音乐而生</div>
        <h1>你的 NAS，<br>本就该<em>好好听歌</em>。</h1>
        <p>直连飞牛音乐、SMB 共享或 WebDAV。把 FLAC、DSD、APE 原汁原味送进耳机，没有云端压缩，没有格式将就。</p>
        <div class="welcome-actions">
          <button class="btn accent" data-action="add-server">${ICON('plus', 17)} 连接我的 NAS</button>
          <button class="btn glass" data-action="quick-discover">${ICON('wifi', 17)} 搜索局域网设备</button>
          <button class="btn glass poster-add-btn" type="button" data-action="open-poster-wall" title="添加你自己的照片，作为首页开场海报">${ICON('image', 17)} 添加海报照片</button>
        </div>
        <div class="format-chips"><span class="format-chip">FLAC</span><span class="format-chip">DSD · DSF / DFF</span><span class="format-chip">APE</span><span class="format-chip">WavPack</span><span class="format-chip">ALAC</span><span class="format-chip">WAV · AIFF</span><span class="format-chip">+ 更多</span></div>
      </div>
      <div class="welcome-visual" aria-hidden="true">
        <div class="art-layer one"></div><div class="art-layer two"></div>
        <div class="welcome-icon"><img src="assets/icon.png" alt=""></div>
        <div class="float-badge one"><span class="fb-icon">${ICON('wave', 14)}</span><div>DSD 256<small>原声解码</small></div></div>
        <div class="float-badge two"><span class="fb-icon">${ICON('sparkles', 14)}</span><div>24bit · 192kHz<small>Hi-Res 无损</small></div></div>
        <div class="float-badge three"><span class="fb-icon">${ICON('wifi', 14)}</span><div>NAS 直连<small>无需上传云端</small></div></div>
      </div>
    </section>
    <div class="steps-grid">
      <div class="step-card" data-step="01"><span class="step-icon">${ICON('link', 18)}</span><div class="step-title">连上你的 NAS</div><div class="step-desc">优先选「飞牛音乐」，用飞牛 OS 账号直接同步现有资料库；也支持 SMB 与 WebDAV。</div></div>
      <div class="step-card" data-step="02"><span class="step-icon">${ICON('sparkles', 18)}</span><div class="step-title">自动整理音乐</div><div class="step-desc">读取标签、专辑封面、采样率与位深，把散落的文件整理成清晰的无损资料库。</div></div>
      <div class="step-card" data-step="03"><span class="step-icon">${ICON('headphones', 18)}</span><div class="step-title">原声播放</div><div class="step-desc">常见无损原生解码；DSD、APE、ALAC 等由内置解码器实时转换，不再「播放不了」。</div></div>
    </div>
    <div class="welcome-foot"><span>${ICON('check', 13)} 飞牛音乐直连</span><span>${ICON('check', 13)} SMB2 / SMB3</span><span>${ICON('check', 13)} WebDAV</span><span>${ICON('check', 13)} 凭据只保存在本机</span></div>`;
  }

  function connectedEmptyHtml() {
    const server = S.servers[0];
    const isFnos = server?.protocol === 'fnos';
    const chips = S.servers.map((item) => `<span class="server-chip"><span style="color:var(--accent)">${ICON(PROTOCOL_ICON[item.protocol], 14)}</span><strong>${esc(item.name)}</strong>${esc(PROTOCOL_LABEL[item.protocol])}</span>`).join('');
    return `<section class="connect-empty">
      <div class="connect-empty-icon">${ICON('server', 28)}</div>
      <h2>NAS 已连接，音乐还差一步。</h2>
      <p>${isFnos ? '飞牛音乐资料库已经可以直接访问。点一下同步，听屿会把歌曲、专辑和封面整理进来。' : '选择一个存放音乐的文件夹，听屿会扫描里面的 FLAC、APE、DSD、WAV、ALAC 等音频文件。不会改动 NAS 上的任何文件。'}</p>
      <div class="server-chiplist">${chips}</div>
      <div class="page-actions">
        <button class="btn accent" data-action="server-open" data-id="${server.id}">${ICON(isFnos ? 'refresh' : 'folderPlus', 17)} ${isFnos ? '同步飞牛音乐资料库' : '选择音乐文件夹'}</button>
        <button class="btn" data-action="add-server">${ICON('plus', 16)} 连接其他 NAS</button>
        <button class="btn glass poster-add-btn" type="button" data-action="open-poster-wall">${ICON('image', 16)} 添加海报照片</button>
      </div>
      <div class="welcome-formats"><span class="format-chip">FLAC</span><span class="format-chip">DSD</span><span class="format-chip">APE</span><span class="format-chip">WavPack</span><span class="format-chip">ALAC</span><span class="format-chip">AIFF</span><span class="format-chip">WAV</span><span class="format-chip">MP3 · AAC · OGG</span></div>
    </section>`;
  }

  /* ------------------------------------------------------------------ */
  /* Dynamic poster backdrop for the empty library                       */
  /* ------------------------------------------------------------------ */

  function defaultPosterCount() {
    return PosterWall?.DEFAULT_POSTERS?.length || 24;
  }

  function activeBackdropPosters() {
    if (!PosterWall) return [];
    return S.customPosters.length ? [...S.customPosters, ...PosterWall.defaults()] : PosterWall.defaults();
  }

  function renderBackdropPosterWall() {
    const root = $('#poster-backdrop');
    if (!root || !PosterWall) return;
    PosterWall.renderWall(root, activeBackdropPosters(), { columns: 10, perColumn: 5, duration: 88 });
  }

  function posterLibraryModalHtml() {
    const custom = Array.isArray(S.customPosters) ? S.customPosters : [];
    const customGrid = custom.length ? `<div class="poster-library-mine">
        <div class="poster-library-section-head"><span>我的照片 · ${custom.length} / ${PosterWall?.MAX_CUSTOM || 12}</span><button class="btn small ghost" type="button" data-action="poster-clear">恢复默认海报</button></div>
        <div class="poster-library-grid">${custom.map((photo) => `<div class="poster-library-item">
          <img src="${esc(photo.src)}" alt="${esc(photo.title || '我的海报')}" draggable="false">
          <span class="poster-library-item-name">${esc(photo.title || '我的海报')}</span>
          <button class="poster-library-remove" type="button" data-action="poster-remove" data-id="${esc(photo.id)}" aria-label="移除 ${esc(photo.title || '这张照片')}" title="移除这张照片">${ICON('x', 12)}</button>
        </div>`).join('')}</div>
      </div>` : '';
    return `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal poster-library-modal" role="dialog" aria-modal="true" aria-labelledby="poster-library-title">
      <div class="modal-head">
        <div class="modal-head-main">
          <div class="modal-eyebrow">POSTER WALL · 动态海报背景</div>
          <h2 class="modal-title" id="poster-library-title">把开场海报，换成你的照片</h2>
          <p class="modal-desc">首页还没加载音乐时，这些海报会在整个背景里缓缓流动。内置 ${defaultPosterCount()} 张 1980–90 年代华语经典唱片封面，也可以换成你的演出、旅行或喜欢的照片。</p>
        </div>
        <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="关闭" title="关闭">${ICON('x', 20)}</button>
      </div>
      <div class="poster-library-body">
        <div class="poster-library-preview">
          <div class="poster-library-mini" id="poster-library-mini" aria-hidden="true"></div>
          <div class="poster-library-preview-copy">
            <span class="poster-library-kicker">${custom.length ? '你的照片已加入海报墙' : '正在使用经典唱片封面'}</span>
            <strong>${custom.length ? `我的海报 · ${custom.length} 张` : `华语经典封面 · ${defaultPosterCount()} 张`}</strong>
            <p>${custom.length ? '这些照片只保存在这台电脑，会和内置经典封面一起在背景里竖向缓缓流动。移除全部照片后恢复完整的内置唱片墙。' : '不需要连接 NAS。邓丽君、罗大佑、王菲、张学友、崔健、Beyond……打开软件就能看到这些 80、90 年代的华语唱片封面在身后流动。'}</p>
            <div class="poster-library-facts"><span>${ICON('sparkles', 12)} 动态循环</span><span>${ICON('check', 12)} 只存本机</span><span>${ICON('image', 12)} 最多 ${PosterWall?.MAX_CUSTOM || 12} 张</span></div>
          </div>
        </div>
        <button class="poster-dropzone" id="poster-dropzone" type="button" data-action="choose-poster-files" aria-label="从电脑选择海报照片">
          <span class="poster-dropzone-icon">${ICON('plus', 22)}</span>
          <span class="poster-dropzone-copy"><strong>从电脑添加照片</strong><small>点击选择，或把 JPG / PNG / WebP 拖到这里 · 单张不超过 30 MB</small></span>
          ${ICON('image', 25)}
        </button>
        <input id="poster-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden>
        ${customGrid}
        ${custom.length ? '' : `<p class="poster-library-hint">${ICON('info', 14)} 还没有添加自己的照片；点上面的按钮挑选几张，保存后背景会立刻换成它们。</p>`}
      </div>
      <div class="modal-foot"><span class="foot-note">自己的照片只保存在这台电脑，不会上传云端、NAS 或改动原图；内置封面版权归原唱片公司及权利人所有，仅作展示。</span><button class="btn accent" type="button" data-action="close-modal">完成</button></div>
    </div></div>`;
  }

  function syncPosterLibraryPreview() {
    const host = $('#poster-library-mini');
    if (!host || !PosterWall) return;
    PosterWall.renderWall(host, activeBackdropPosters(), { columns: 3, perColumn: 4, compact: true, duration: 48 });
  }

  function openPosterLibrary() {
    closePopover();
    S.modal = { type: 'poster-library' };
    renderModal();
  }

  async function handlePosterFiles(fileList) {
    if (!PosterWall) return;
    if ($('#poster-dropzone')?.classList.contains('is-busy')) return;
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const maxCustom = PosterWall.MAX_CUSTOM || 12;
    if ((S.customPosters?.length || 0) >= maxCustom) {
      toast(`最多保存 ${maxCustom} 张海报照片，可以先移除几张再添加。`, 'info', 4200);
      return;
    }
    const zone = $('#poster-dropzone');
    if (zone) {
      zone.classList.add('is-busy');
      zone.disabled = true;
      const title = zone.querySelector('strong');
      if (title) title.textContent = '正在整理照片…';
    }
    try {
      const result = await PosterWall.addFiles(files, S.customPosters || []);
      if (result.added.length) {
        S.customPosters = await PosterWall.saveCustom(result.photos);
        renderBackdropPosterWall();
        if (S.modal?.type === 'poster-library') renderModal();
        const skipped = result.skipped.length ? `，另 ${result.skipped.length} 张未添加（${result.skipped[0].reason}）` : '';
        toast(`已添加 ${result.added.length} 张海报照片${skipped}`, result.skipped.length ? 'info' : 'success', 4800);
      } else if (result.skipped.length) {
        toast(`未添加照片：${result.skipped[0].reason || '文件无法读取'}`, 'error', 4800);
      }
    } catch (error) {
      toast(error?.message || '添加照片失败，请稍后再试。', 'error', 4800);
    } finally {
      const currentZone = $('#poster-dropzone');
      if (currentZone?.disabled) {
        currentZone.disabled = false;
        currentZone.classList.remove('is-busy');
        const title = currentZone.querySelector('strong');
        if (title) title.textContent = '从电脑添加照片';
      }
    }
  }

  async function removePosterPhoto(id) {
    if (!PosterWall || !id) return;
    const next = (S.customPosters || []).filter((photo) => photo.id !== id);
    try {
      S.customPosters = await PosterWall.saveCustom(next);
      renderBackdropPosterWall();
      if (S.modal?.type === 'poster-library') renderModal();
      toast(S.customPosters.length ? '已移除这张照片。' : '已移除全部自定义照片，恢复内置海报。', 'info', 2800);
    } catch (error) {
      toast(error?.message || '移除照片失败，请稍后再试。', 'error', 4200);
    }
  }

  async function clearPosterPhotos() {
    if (!PosterWall || !(S.customPosters || []).length) return;
    try {
      S.customPosters = await PosterWall.saveCustom([]);
      renderBackdropPosterWall();
      if (S.modal?.type === 'poster-library') renderModal();
      toast('已恢复内置动态海报。', 'success', 2800);
    } catch (error) {
      toast(error?.message || '恢复内置海报失败，请稍后再试。', 'error', 4200);
    }
  }

  // Kugou Wave-inspired album wall: six narrow columns of varied-height covers.
  // Columns drift slowly in opposite directions like little trains (CSS only);
  // every column is duplicated so the loops are seamless, and the boats keep
  // moving even while the pointer is over a cover.
  // Seconds it takes one cover to travel through a column. The total loop is
  // scaled with the real number of songs so the whole library — from the first
  // song to the last — keeps cycling instead of being capped at a 48-song pick.
  const WALL_TILE_SECONDS = [7.2, 7.8, 7.4, 8.0, 7.0, 7.6];

  function posterWallTracks() {
    const seen = new Set();
    const list = [];
    for (const track of S.tracks) {
      if (!track || !track.id || seen.has(track.id)) continue;
      seen.add(track.id);
      list.push(track);
    }
    return list;
  }

  // Stable, deterministic shuffle for the wall. The same library always gives
  // the same arrangement (no slots jumping around on re-render), while two
  // different libraries do not share one fixed order.
  function posterWallShuffle(items, tracks) {
    let h = 2166136261;
    for (const track of tracks) {
      const id = String(track.id || '');
      for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    }
    h = (h ^ (tracks.length * 2654435761)) >>> 0;
    let state = h || 0x9e3779b9;
    const random = () => {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  const WALL_COLUMN_COUNT = 22;
  const WALL_PAGE_SIZE = 22; // fixed DOM budget: 22 × 2 pages × 22 tiles = 968 tiles, whatever the library size
  let wallColumnQueues = [];

  function wallTileHtml(track, index, duplicate) {
    const currentId = P?.state?.currentTrackId || '';
    const isPlaying = P?.state?.status === 'playing';
    const current = Boolean(currentId && currentId === track.id);
    const cloneAttr = duplicate ? ' data-duplicate="1" tabindex="-1" aria-hidden="true"' : ` data-index="${index}"`;
    const iconName = current && isPlaying ? 'pause' : 'play';
    return `<button class="wall-tile${current ? ' is-current' : ''}" type="button" data-action="hero-play" data-id="${escapeAttr(track.id)}" data-track-index="${index}"${cloneAttr} title="${escapeAttr(track.title)} · ${escapeAttr(track.artist)} — 点击播放" aria-label="唱片墙：${escapeAttr(track.title)} - ${escapeAttr(track.artist)}，点击播放">${trackCover(track, { title: track.album || track.title, minimal: true, className: 'wall-tile-art' })}<span class="wall-tile-info"><span class="wall-tile-title">${esc(track.title)}</span><span class="wall-tile-artist">${esc(track.artist)}</span></span><span class="wall-tile-play" data-icon="${iconName}" aria-hidden="true">${ICON(iconName, 16)}</span></button>`;
  }

  function wallPageHtml(items, start, duplicate) {
    let html = '';
    for (let j = 0; j < WALL_PAGE_SIZE; j += 1) {
      const item = items[(start + j) % items.length];
      html += wallTileHtml(item.track, item.index, duplicate);
    }
    return html;
  }

  function markWallTilePrimary(tile) {
    tile.removeAttribute('data-duplicate');
    tile.removeAttribute('aria-hidden');
    tile.removeAttribute('tabindex');
    tile.dataset.index = tile.dataset.trackIndex || '';
  }

  function markWallTileDuplicate(tile) {
    tile.dataset.duplicate = '1';
    tile.tabIndex = -1;
    tile.setAttribute('aria-hidden', 'true');
    delete tile.dataset.index;
  }

  // The two pages are exchanged at the exact iteration seam. For an "up"
  // train, the old echo page is already at the top; it becomes the new first
  // page (same DOM nodes, same pixels) and a fresh page is built below. For a
  // "down" train the old first page is at the top at the seam; it becomes the
  // new echo page and a fresh page is inserted above. This is what lets a
  // 10,000-song library run forever with the same 616-tile DOM budget.
  function advanceWallPage(track) {
    if (!track || !track.classList.contains('wall-column-track')) return;
    const col = Number(track.dataset.col);
    const items = wallColumnQueues[col];
    if (!items || items.length < WALL_PAGE_SIZE) return;
    const nodes = [...track.children];
    if (nodes.length < WALL_PAGE_SIZE * 2) return;
    const first = nodes.slice(0, WALL_PAGE_SIZE);
    const second = nodes.slice(WALL_PAGE_SIZE, WALL_PAGE_SIZE * 2);
    const pageTemplate = document.createElement('template');
    const len = items.length;
    const start = Number(track.dataset.wallStart) || 0;
    const upward = track.parentElement?.classList.contains('up');
    let nextStart;
    let freshStart;
    if (upward) {
      nextStart = (start + WALL_PAGE_SIZE) % len;
      freshStart = (nextStart + WALL_PAGE_SIZE) % len;
    } else {
      nextStart = ((start - WALL_PAGE_SIZE) % len + len) % len;
      freshStart = nextStart;
    }
    // Pages are normally assembled and cover-loaded in idle time just before
    // their seam (see scheduleWallPrebuild). Consuming that staged page here
    // keeps the seam frame cheap; if it is not ready we fall back to building
    // synchronously, so the loop is still correct on a cold start.
    const prebuilt = track._wallPrebuilt;
    track._wallPrebuilt = null;
    let freshNodes = null;
    if (prebuilt) {
      if (prebuilt.target === freshStart) {
        let ready = true;
        for (const cover of prebuilt.stage.querySelectorAll('[data-cover-id]')) {
          if (!cover.classList.contains('has-cover')) { ready = false; break; }
        }
        if (ready) freshNodes = Array.from(prebuilt.stage.children);
      }
      prebuilt.stage.remove();
    }
    if (upward) {
      for (const tile of second) markWallTilePrimary(tile);
      track.dataset.wallStart = String(nextStart);
      if (freshNodes) {
        // Keep the already-visible page nodes untouched: remove the leaving
        // page and append the staged page, instead of reinserting all 44.
        for (const tile of first) tile.remove();
        track.append(...freshNodes);
      } else {
        pageTemplate.innerHTML = wallPageHtml(items, freshStart, true);
        track.replaceChildren(...second, ...Array.from(pageTemplate.content.children));
      }
    } else {
      for (const tile of first) markWallTileDuplicate(tile);
      track.dataset.wallStart = String(nextStart);
      if (freshNodes) {
        for (const tile of second) tile.remove();
        track.prepend(...freshNodes);
      } else {
        pageTemplate.innerHTML = wallPageHtml(items, freshStart, false);
        track.replaceChildren(...Array.from(pageTemplate.content.children), ...first);
      }
    }
    // Newly built tiles are plain markup until hydrated. Without this the
    // recycled pages would only show gradient fallbacks (no photo).
    if (!freshNodes) C.hydrate(track);
  }

  const WALL_PREBUILD_WINDOW_MS = 15000;
  function buildWallPrebuild(track) {
    if (!track?.isConnected || track._wallPrebuilt) return;
    const items = wallColumnQueues[Number(track.dataset.col)];
    if (!items || items.length < WALL_PAGE_SIZE) return;
    const wrap = track.closest('.album-wall-wrap');
    if (!wrap) return;
    const upward = track.parentElement?.classList.contains('up');
    const start = Number(track.dataset.wallStart) || 0;
    const len = items.length;
    // The next page to be built at the next seam.
    const target = upward ? (start + WALL_PAGE_SIZE * 2) % len : ((start - WALL_PAGE_SIZE) % len + len) % len;
    const stage = document.createElement('div');
    stage.className = 'wall-column wall-staging';
    stage.setAttribute('aria-hidden', 'true');
    stage.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:auto;min-height:0;flex:none;display:grid;grid-template-columns:repeat(22,minmax(0,1fr));opacity:0;pointer-events:none;z-index:0;overflow:hidden;';
    stage.innerHTML = wallPageHtml(items, target, upward);
    wrap.append(stage);
    C.hydrate(stage);
    track._wallPrebuilt = { target, stage };
    // Decode while the page is staged so moving it into the train cannot
    // trigger a decode/settle hitch on the seam frame.
    stage.addEventListener('load', () => {
      for (const img of stage.querySelectorAll('img')) img.decode?.().catch(() => {});
    }, true);
  }
  function scheduleWallPrebuild(track) {
    if (!track || track._wallPrebuilt || track._wallPrebuildQueued) return;
    track._wallPrebuildQueued = true;
    const run = () => {
      track._wallPrebuildQueued = false;
      if (!track.isConnected || track._wallPrebuilt) return;
      buildWallPrebuild(track);
    };
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 2000 });
    else window.setTimeout(run, 16);
  }

  // The poster wall is driven by this single rAF, not by a compositor CSS
  // animation. The compositor can advance an old CSS animation across its
  // iteration boundary before the main thread has committed the DOM page
  // swap, which flashed the new page at the old offset for 1–2 frames. Here
  // the phase, page swap and transform write all happen in one main-thread
  // frame, so they are committed together. A stalled frame only skips a few
  // pixels of travel; it can never show the wrong page.
  const WALL_REDUCED_MOTION = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  // Columns with the same duration would otherwise all exchange pages in the
  // same frame. Stagger their starting phase by a fraction of a second so the
  // (small) page-swap work is spread over several frames instead of one long
  // task. Within a 158s cycle this is only ~0.2s per column, invisible as a
  // starting offset but enough to keep every seam frame light.
  const WALL_PHASE_STAGGER = 0.0022;
  let wallMotionFrame = 0;
  function ensureWallMotionTicker() {
    if (wallMotionFrame) return;
    if (WALL_REDUCED_MOTION?.matches) return;
    wallMotionFrame = requestAnimationFrame(tickWallMotion);
  }
  function tickWallMotion() {
    wallMotionFrame = 0;
    const wrap = document.querySelector('.album-wall-wrap');
    if (!wrap || !wrap.isConnected) return;
    const now = performance.now();
    const paused = document.hidden || document.body.classList.contains('is-resizing');
    let moved = false;
    for (const track of wrap.querySelectorAll('.wall-column-track')) {
      let duration = track._wallMotionDuration;
      if (!(duration > 0)) {
        const seconds = parseFloat(track.style.getPropertyValue('--dur'));
        duration = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 60000;
        track._wallMotionDuration = duration;
        track._wallPhase = Math.floor((Number(track.dataset.col) || 0) / 6) * WALL_PHASE_STAGGER;
        track._wallLastTime = now;
      }
      let phase = track._wallPhase;
      const elapsed = Math.min(Math.max(0, now - track._wallLastTime), 100);
      track._wallLastTime = now;
      if (!paused && elapsed > 0) {
        phase += elapsed / duration;
        if (phase >= 1) {
          phase -= Math.floor(phase);
          advanceWallPage(track);
        }
        track._wallPhase = phase;
        moved = true;
      }
      if ((1 - phase) * duration <= WALL_PREBUILD_WINDOW_MS) scheduleWallPrebuild(track);
      if (moved || track._wallMotionApplied !== true) {
        const upward = track.parentElement?.classList.contains('up');
        const y = upward ? -phase * 50 : -(1 - phase) * 50;
        track.style.transform = `translate3d(0, ${y.toFixed(4)}%, 0)`;
        track._wallMotionApplied = true;
      }
    }
    wallMotionFrame = requestAnimationFrame(tickWallMotion);
  }

  function albumWallHtml(tracks) {
    if (!Array.isArray(tracks) || !tracks.length) return '';
    // A fixed camera width (342% of the stage) with 22 trains gives ~7 visible
    // columns at the default zoom, and the full 342% covers the window even at
    // the far 0.30× zoom (≈22 trains / ~330 covers visible). Libraries are shuffled once and split
    // evenly across these trains. Only the current page and its seamless echo
    // page live in the DOM; pages are exchanged forever as the trains loop.
    const colCount = WALL_COLUMN_COUNT;
    const minItems = WALL_PAGE_SIZE;
    const columns = Array.from({ length: colCount }, () => []);
    const pool = posterWallShuffle(tracks.map((track, index) => ({ track, index })), tracks);
    if (pool.length >= colCount * minItems) {
      // Large libraries (308+ songs): shuffle the whole library once, slice it
      // evenly into the trains, and never repeat a track inside a train.
      const base = Math.floor(pool.length / colCount);
      const remainder = pool.length % colCount;
      let cursor = 0;
      for (let col = 0; col < colCount; col += 1) {
        const size = base + (col < remainder ? 1 : 0);
        columns[col] = pool.slice(cursor, cursor + size);
        cursor += size;
      }
    } else {
      // Smaller libraries: each train gets a window into a differently rotated
      // point of the same shuffled deck. The starts are evenly spread so the
      // union covers every track; a train never repeats the exact same sequence
      // as its neighbour, and when it wraps everything still stays reachable.
      for (let col = 0; col < colCount; col++) {
        const sequence = [];
        const start = Math.floor((col * pool.length) / colCount);
        for (let j = 0; j < minItems; j += 1) {
          sequence.push(pool[(start + j) % pool.length]);
        }
        columns[col] = sequence;
      }
    }
    wallColumnQueues = columns.map((items) => items.slice());
    const columnsHtml = columns.map((items, col) => {
      // Match the reference wall: every neighbouring train goes the other way
      // (down, up, down, up, down, up) instead of only splitting the wall in half.
      const direction = col % 2 === 0 ? 'down' : 'up';
      const seconds = Math.max(36, Math.round(WALL_PAGE_SIZE * WALL_TILE_SECONDS[col % WALL_TILE_SECONDS.length]));
      const primary = wallPageHtml(items, 0, false);
      const echo = wallPageHtml(items, WALL_PAGE_SIZE % items.length, true);
      const initialY = direction === 'down' ? '-50%' : '0%';
      return `<div class="wall-column ${direction}"><div class="wall-column-track" data-col="${col}" data-wall-start="0" style="--dur:${seconds}s;transform:translate3d(0,${initialY},0)">${primary}${echo}</div></div>`;
    }).join('');
    return `<div class="album-wall-wrap"><section class="album-wall" id="album-wall" aria-label="唱片墙：全库 ${tracks.length} 首歌曲的无限漫游墙，可拖动、滚轮缩放">${columnsHtml}</section></div>`;
  }

  // Interactive Cover Roaming: wheel zooms the 3D stage, dragging (left or
  // right mouse button) slides the whole wall in screen space. The train
  // animations keep running underneath, so the wall never feels frozen.
  const WALL_BASE_WIDTH = 3.42;
  const WALL_BASE_HEIGHT = 3.42;
  const WALL_ZOOM_MIN = 0.30;
  const WALL_ZOOM_MAX = 1.65;
  const wallViewState = { zoom: 0.92, panX: 0, panY: 0 };
  let wallNav = null;
  let wallNavGlobalsBound = false;
  let wallTileClickTimer = 0;
  let wallTileClickEl = null;

  // A wall tile is both a play/pause button and (on double click) a shortcut
  // into the full-screen now-playing view with the album art and lyrics.
  // Delay the single-click action a quarter second so the second click of a
  // double click never toggles playback twice.
  function scheduleWallTileActivate(tile) {
    if (!tile) return;
    if (wallTileClickTimer) window.clearTimeout(wallTileClickTimer);
    wallTileClickEl = tile;
    wallTileClickTimer = window.setTimeout(() => {
      const target = wallTileClickEl;
      wallTileClickTimer = 0;
      wallTileClickEl = null;
      if (!target || !target.isConnected) return;
      Promise.resolve(handleAction('hero-play', target, null)).catch((error) => {
        console.error('[aria wall play]', error);
        toast(error?.message || '播放失败，请稍后重试。', 'error');
      });
    }, 250);
  }

  function openWallTileNowPlaying(tile) {
    const id = String(tile?.dataset?.id || '');
    const track = S.tracksById.get(id);
    if (!track) return;
    revealPlayerBarForPlay();
    const report = (error) => {
      console.error('[aria wall dblclick]', error);
      toast(error?.message || '播放失败，请稍后重试。', 'error');
    };
    let pendingPlayback = null;
    try {
      // Do not wait for the audio stream before showing the full-screen view:
      // playContext / _loadCurrent set currentTrackId synchronously, then the
      // overlay can slide in at once while the network/decoder catches up.
      if (P.state.currentTrackId === id && P.state.status !== 'ended') {
        if (P.state.status !== 'playing' && P.state.status !== 'loading') pendingPlayback = P.play();
      } else {
        pendingPlayback = P.playContext(S.tracks.map((item) => item.id), id, { autoplay: true });
      }
    } catch (error) { report(error); }
    if (P.getCurrentTrack()) openNowPlaying(false);
    if (pendingPlayback && typeof pendingPlayback.catch === 'function') pendingPlayback.catch(report);
  }

  // On first entry the wall DOM is ready before its visible cover images are
  // decoded. Hold the wall at opacity 0 for a fraction of a second until
  // those covers have their real photographs, then fade the whole stage in
  // once. This avoids the former per-poster pop-in/flicker at app launch.
  function primeWallCoverReveal(wrap) {
    if (!wrap || !wrap.isConnected) return;
    const bounds = wrap.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const visibleCover = (cover, box) => {
      const r = cover.getBoundingClientRect();
      return r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom;
    };
    const covers = [...wrap.querySelectorAll('.wall-tile .cover[data-cover-id]')];
    if (!covers.some((cover) => visibleCover(cover, bounds) && !cover.classList.contains('has-cover'))) return;
    document.body.classList.add('wall-covers-pending');
    const started = performance.now();
    const revealWhenReady = () => {
      if (!wrap.isConnected) { document.body.classList.remove('wall-covers-pending'); return; }
      const box = wrap.getBoundingClientRect();
      const pending = covers.some((cover) => !cover.classList.contains('has-cover') && visibleCover(cover, box));
      if (pending && performance.now() - started < 1500) { requestAnimationFrame(revealWhenReady); return; }
      document.body.classList.remove('wall-covers-pending');
    };
    requestAnimationFrame(revealWhenReady);
  }


  function clampWallView(wrap) {
    if (!wrap) return;
    const width = wallNav?.wrap === wrap ? wallNav.width : wrap.clientWidth;
    const height = wallNav?.wrap === wrap ? wallNav.height : wrap.clientHeight;
    // 0.44 of the available half-margin keeps a safety gap at both edges while
    // letting the default view pan far enough to bring every column into view.
    const maxX = Math.max(0, width * (WALL_BASE_WIDTH * wallViewState.zoom - 1) * 0.44);
    const maxY = Math.max(0, height * (WALL_BASE_HEIGHT * wallViewState.zoom - 1) * 0.44);
    wallViewState.panX = Math.max(-maxX, Math.min(maxX, wallViewState.panX));
    wallViewState.panY = Math.max(-maxY, Math.min(maxY, wallViewState.panY));
  }

  function applyWallView(wrap) {
    const wall = wrap?.querySelector('#album-wall');
    if (!wall) return;
    clampWallView(wrap);
    // Change the transform directly instead of inherited custom properties:
    // custom properties would invalidate style for all 1,000+ descendants on
    // every drag frame. A transform-only update stays on the compositor.
    wall.style.transform = `translate3d(${wallViewState.panX.toFixed(1)}px, ${wallViewState.panY.toFixed(1)}px, 0) scale(${wallViewState.zoom.toFixed(3)})`;
    wall.dataset.wallZoom = wallViewState.zoom.toFixed(3);
    wall.dataset.wallPanX = wallViewState.panX.toFixed(1);
    wall.dataset.wallPanY = wallViewState.panY.toFixed(1);
  }

  // Coalesce a burst of pointer/wheel events into one transform write per
  // animation frame. No layout reads here — the stage size is cached.
  function queueWallView(wrap) {
    const nav = wallNav;
    if (!nav || nav.wrap !== wrap) { applyWallView(wrap); return; }
    if (nav.raf) return;
    nav.raf = requestAnimationFrame(() => {
      nav.raf = 0;
      if (wallNav === nav) applyWallView(nav.wrap);
    });
  }

  function refreshWallMetrics() {
    const nav = wallNav;
    if (!nav || !nav.wrap?.isConnected) return;
    nav.width = nav.wrap.clientWidth;
    nav.height = nav.wrap.clientHeight;
    applyWallView(nav.wrap);
  }

  function finishWallDrag(event) {
    const nav = wallNav;
    if (!nav || !nav.drag) return;
    if (event && event.pointerId !== undefined && event.pointerId !== nav.drag.pointerId) return;
    const finished = nav.drag;
    nav.drag = null;
    nav.wrap.classList.remove('is-wall-dragging');
    try { nav.wrap.releasePointerCapture(finished.pointerId); } catch { /* pointer may already be released */ }
    if (finished.moved && finished.button === 0) {
      nav.suppressClick = true;
      window.setTimeout(() => { if (wallNav === nav) nav.suppressClick = false; }, 0);
    }
  }

  function bindWallNavigation() {
    const wrap = document.querySelector('.album-wall-wrap');
    if (!wrap) return;
    if (wallNav?.wrap === wrap) {
      wallNav.width = wrap.clientWidth;
      wallNav.height = wrap.clientHeight;
      applyWallView(wrap);
      ensureWallMotionTicker();
      return;
    }
    const nav = { wrap, drag: null, suppressClick: false, width: wrap.clientWidth, height: wrap.clientHeight, raf: 0 };
    wallNav = nav;
    applyWallView(wrap);
    wrap.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 && event.button !== 2) return;
      if (event.button === 0 && event.ctrlKey) return;
      nav.drag = { pointerId: event.pointerId, button: event.button, startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY, moved: false };
      if (event.button === 2) event.preventDefault();
    });
    wrap.addEventListener('click', (event) => {
      if (!nav.suppressClick) return;
      nav.suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
    wrap.addEventListener('dblclick', (event) => {
      const tile = event.target?.closest?.('.wall-tile');
      if (!tile || !wrap.contains(tile) || nav.drag) return;
      event.preventDefault();
      if (wallTileClickTimer) window.clearTimeout(wallTileClickTimer);
      wallTileClickTimer = 0;
      wallTileClickEl = null;
      openWallTileNowPlaying(tile);
    });
    wrap.addEventListener('contextmenu', (event) => event.preventDefault());
    wrap.addEventListener('dragstart', (event) => event.preventDefault());
    wrap.addEventListener('wheel', (event) => {
      if (!isWallHome()) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 32 : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      if (event.shiftKey) {
        wallViewState.panX -= (dy || dx) * 0.8;
      } else if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        wallViewState.panX -= dx * 0.75;
      } else if (dy) {
        wallViewState.zoom = Math.min(WALL_ZOOM_MAX, Math.max(WALL_ZOOM_MIN, wallViewState.zoom * Math.exp(-dy * 0.0010)));
      } else {
        return;
      }
      queueWallView(wrap);
    }, { passive: false });
    if (!wallNavGlobalsBound) {
      wallNavGlobalsBound = true;
      window.addEventListener('pointermove', (event) => {
        const active = wallNav;
        if (!active || !active.drag || event.pointerId !== active.drag.pointerId) return;
        const dragging = active.drag;
        if (!dragging.moved) {
          if (Math.hypot(event.clientX - dragging.startX, event.clientY - dragging.startY) < 5) return;
          dragging.moved = true;
          active.wrap.classList.add('is-wall-dragging');
          try { active.wrap.setPointerCapture(event.pointerId); } catch { /* optional */ }
        }
        wallViewState.panX += event.clientX - dragging.lastX;
        wallViewState.panY += event.clientY - dragging.lastY;
        dragging.lastX = event.clientX;
        dragging.lastY = event.clientY;
        queueWallView(active.wrap);
      });
      window.addEventListener('pointerup', finishWallDrag);
      window.addEventListener('pointercancel', finishWallDrag);
      window.addEventListener('resize', () => {
        const live = document.querySelector('.album-wall-wrap');
        if (!live) return;
        if (wallNav?.wrap === live) {
          wallNav.width = live.clientWidth;
          wallNav.height = live.clientHeight;
        }
        queueWallView(live);
      });
    }
    ensureWallMotionTicker();
  }

  function homeHtml() {
    if (!S.servers.length) return welcomeHtml();
    if (!S.tracks.length) return connectedEmptyHtml();
    const wallTracks = posterWallTracks();
    if (!wallTracks.length) return connectedEmptyHtml();
    return `<h1 class="sr-only">海报墙</h1>${albumWallHtml(wallTracks)}`;
  }

  function filteredLibraryTracks() {
    const filtered = S.tracks.filter((track) => {
      if (S.filter === 'lossless') return Boolean(track.lossless);
      if (S.filter === 'hires') return Boolean(track.hiRes && !track.dsd);
      if (S.filter === 'dsd') return Boolean(track.dsd);
      return true;
    });
    return sortedTracksForView(filtered);
  }

  function libraryHtml() {
    if (!S.servers.length) return welcomeHtml();
    if (!S.tracks.length) return connectedEmptyHtml();
    const list = filteredLibraryTracks();
    S.lists.main = list.map((track) => track.id);
    const totalDur = sumDuration(S.tracks);
    const lossless = S.tracks.filter((track) => track.lossless).length;
    const hiRes = S.tracks.filter((track) => track.hiRes).length;
    const head = pageHead('全部歌曲', `${fmtCount(S.tracks.length)} 首 · ${fmtCount(lossless)} 首无损 · ${fmtCount(hiRes)} 首 Hi-Res · 共 ${U.fmtLongDuration(totalDur)}`, `${playAllButton('main')}${shuffleButton('main')}`);
    const filters = [['all', '全部'], ['lossless', '无损'], ['hires', 'Hi-Res'], ['dsd', 'DSD']];
    const chips = filters.map(([key, label]) => `<button class="filter-chip ${S.filter === key ? 'is-active' : ''}" data-action="set-filter" data-filter="${key}">${label}</button>`).join('');
    const sortOptions = [['default', '默认排序'], ['title', '按标题'], ['artist', '按艺术家'], ['added', '最近添加'], ['duration', '按时长']];
    const toolbar = `<div class="toolbar"><div class="chips" role="tablist" aria-label="音质筛选">${chips}</div><div class="toolbar-right"><span class="select-wrap">${ICON('sliders', 14, 'select-arrow')}<select id="sort-select" aria-label="排序方式" style="padding-left:34px">${sortOptions.map(([value, label]) => `<option value="${value}" ${S.sort === value ? 'selected' : ''}>${label}</option>`).join('')}</select></span></div></div>`;
    const table = list.length ? pagedTrackTable(list, 'main') : emptyState({ icon: 'search', title: '这个筛选下暂时没有音乐', desc: '换一个音质筛选，或者重新同步你的 NAS 资料库。', actions: `<button class="btn accent" data-action="set-filter" data-filter="all">显示全部歌曲</button>` });
    return `${head}${toolbar}${table}`;
  }

  function albumsHtml() {
    if (!S.servers.length) return welcomeHtml();
    if (!S.tracks.length) return connectedEmptyHtml();
    const years = new Set(S.albums.map((album) => album.year).filter(Boolean));
    const head = pageHead('专辑', `${fmtCount(S.albums.length)} 张专辑${years.size ? ` · ${years.size} 个年份` : ''} · 按最近入库排序`, '');
    return head + `<div class="album-grid">${S.albums.map(albumCard).join('')}</div>`;
  }

  function albumDetailHtml(album) {
    if (!album) return emptyState({ icon: 'album', title: '找不到这张专辑', desc: '资料库可能已经更新。', actions: `<button class="btn accent" data-action="navigate" data-view="albums">返回专辑</button>` });
    const tracks = albumTracksSorted(album);
    S.lists.main = tracks.map((track) => track.id);
    const best = bestTrack(tracks);
    const q = U.qualityMeta(best);
    const artistExists = S.artistMap.has(album.artist);
    const artistHtml = artistExists ? `<button class="artist-link" data-action="open-artist" data-name="${escapeAttr(album.artist)}">${esc(album.artist)}</button>` : `<span>${esc(album.artist)}</span>`;
    const formats = [...new Set(tracks.map((track) => track.format).filter(Boolean))].slice(0, 3).map((format) => `<span class="hero-meta-chip" style="margin:0;color:var(--text-2);background:var(--hover);border-color:var(--line)">${esc(format)}</span>`).join('');
    return `<button class="back-link" data-action="navigate" data-view="albums">${ICON('chevronLeft', 15)} 专辑</button>
      <div class="detail-hero">
        <div class="detail-cover">${albumCover(album)}</div>
        <div class="detail-info">
          <div class="detail-kicker">专辑 · ${esc(q.label)}</div>
          <h2 class="detail-title">${esc(album.title)}</h2>
          <div class="detail-meta">${artistHtml}<span class="dot">•</span>${album.year ? `<span>${album.year}</span><span class="dot">•</span>` : ''}<span>${tracks.length} 首</span><span class="dot">•</span><span>${U.fmtLongDuration(album.duration)}</span><span class="dot">•</span><span>${esc(formatSpec(best))}</span></div>
          <div class="detail-actions">${playAllButton('main')}${shuffleButton('main')}<span class="server-chip" style="margin-left:4px;padding:7px 10px">${ICON('wifi', 13)} ${esc(serverNameForTrack(tracks[0]))}</span></div>
        </div>
      </div>
      <div class="section-head"><div class="section-head-left"><h3 class="section-title">曲目</h3><span class="section-sub">${tracks.length} 首 · 共 ${U.fmtLongDuration(album.duration)}</span></div></div>
      ${pagedTrackTable(tracks, 'main')}`;
  }

  function artistsHtml() {
    if (!S.servers.length) return welcomeHtml();
    if (!S.tracks.length) return connectedEmptyHtml();
    const head = pageHead('艺术家', `${fmtCount(S.artists.length)} 位艺术家 · ${fmtCount(S.albums.length)} 张专辑`, '');
    return head + `<div class="artist-grid">${S.artists.map((artist) => `<button class="artist-card" data-action="open-artist" data-name="${escapeAttr(artist.name)}" aria-label="查看艺术家 ${escapeAttr(artist.name)}"><div class="artist-avatar">${artistCover(artist)}</div><div class="artist-name">${esc(artist.name)}</div><div class="artist-meta">${artist.tracks.length} 首 · ${artist.albums.size} 张专辑</div></button>`).join('')}</div>`;
  }

  function artistDetailHtml(name) {
    const artist = S.artistMap.get(name);
    if (!artist) return emptyState({ icon: 'artists', title: '找不到这位艺术家', desc: '资料库可能已经更新。', actions: `<button class="btn accent" data-action="navigate" data-view="artists">返回艺术家</button>` });
    const tracks = artist.tracks.slice().sort((a, b) => compareText(a.album, b.album) || albumTrackOrder(a, b));
    S.lists.main = tracks.map((track) => track.id);
    const best = bestTrack(tracks);
    return `<button class="back-link" data-action="navigate" data-view="artists">${ICON('chevronLeft', 15)} 艺术家</button>
      <div class="artist-detail">
        <div class="artist-avatar-large">${artistCover(artist)}</div>
        <div class="detail-info"><div class="detail-kicker">艺术家</div><h2 class="detail-title">${esc(artist.name)}</h2><div class="detail-meta"><span>${artist.tracks.length} 首音乐</span><span class="dot">•</span><span>${artist.albums.size} 张专辑</span><span class="dot">•</span><span>${esc(U.qualityMeta(best).label)}</span><span class="dot">•</span><span>${U.fmtLongDuration(artist.duration)}</span></div><div class="detail-actions">${playAllButton('main')}${shuffleButton('main')}</div></div>
      </div>
      <div class="section-head"><div class="section-head-left"><h3 class="section-title">全部歌曲</h3><span class="section-sub">${tracks.length} 首</span></div></div>
      ${pagedTrackTable(tracks, 'main')}`;
  }

  function favoritesHtml() {
    if (!S.servers.length) return welcomeHtml();
    const favTracks = S.favorites.map((id) => S.tracksById.get(id)).filter(Boolean);
    S.lists.main = favTracks.map((track) => track.id);
    const hero = `<div class="favorites-hero"><div class="fav-art">${ICON('heart', 78)}</div><div class="detail-info"><div class="detail-kicker">播放列表</div><h2 class="detail-title">我喜欢的音乐</h2><div class="detail-meta"><span>${favTracks.length} 首</span><span class="dot">•</span><span>${U.fmtLongDuration(sumDuration(favTracks))}</span><span class="dot">•</span><span>只属于你的收藏</span></div><div class="detail-actions">${favTracks.length ? `${playAllButton('main')}${shuffleButton('main')}` : ''}</div></div></div>`;
    if (!favTracks.length) {
      return hero + emptyState({ icon: 'heart', title: '还没有喜欢的音乐', desc: '在歌曲旁点一下心形，把常听的歌留在这里。', actions: `<button class="btn accent" data-action="navigate" data-view="library">${ICON('music', 16)} 去听点音乐</button>` });
    }
    return hero + pagedTrackTable(favTracks, 'main');
  }

  function queueRow(track, index) {
    const current = P && P.currentIndex === index;
    const active = current && P.state.currentTrackId === track.id;
    return `<div class="queue-row ${active ? 'is-current' : ''}" data-action="jump-queue" data-id="${track.id}" role="button" tabindex="0" aria-label="播放 ${escapeAttr(track.title)}">
      <div class="queue-pos">${active ? `<span style="color:var(--accent)">${ICON('wave', 15)}</span>` : String(index + 1).padStart(2, '0')}</div>
      <div class="queue-row-main"><div class="queue-cover">${trackCover(track, { className: 'tiny' })}</div><div class="queue-info"><div class="queue-title">${esc(track.title)}</div><div class="queue-artist">${esc(track.artist)} · ${esc(track.album || '未知专辑')}</div></div></div>
      ${active ? `<span class="queue-pos queue-now" style="color:var(--accent-text)">播放中</span>` : `<button class="icon-btn queue-remove" data-action="remove-queue" data-id="${track.id}" aria-label="从队列移除" title="移出队列">${ICON('x', 16)}</button>`}
    </div>`;
  }

  function queueHtml() {
    if (!S.servers.length) return welcomeHtml();
    const current = P.getCurrentTrack();
    const queueTracks = P.queue.map((id) => S.tracksById.get(id)).filter(Boolean);
    const head = pageHead('播放队列', queueTracks.length ? `${queueTracks.length} 首 · ${P.shuffle ? '随机播放' : '顺序播放'} · ${P.repeat === 'one' ? '单曲循环' : P.repeat === 'all' ? '列表循环' : '播完停止'}` : '还没有加入任何歌曲', queueTracks.length ? `<button class="btn" data-action="toggle-shuffle">${ICON('shuffle', 16)} ${P.shuffle ? '关闭随机' : '随机播放'}</button><button class="btn" data-action="clear-upcoming">${ICON('trash', 16)} 清空接下来</button>` : '');
    if (!queueTracks.length) {
      return head + emptyState({ icon: 'queue', title: '队列还是空的', desc: '挑一张专辑，或者从全部歌曲里点一首开始播放。', actions: `<button class="btn accent" data-action="navigate" data-view="library">${ICON('music', 16)} 浏览全部歌曲</button>` });
    }
    const currentCard = current ? `<div class="queue-current-card"><div class="queue-current-cover">${trackCover(current, { className: 'tiny' })}</div><div class="queue-current-info"><div class="queue-current-kicker">${P.state.status === 'playing' ? '正在播放' : P.state.status === 'loading' ? '正在读取音频…' : P.state.status === 'ended' ? '播放完毕' : '暂停中'}</div><div class="queue-current-title">${esc(current.title)}</div><div class="queue-current-artist">${esc(current.artist)} · ${esc(current.album || '未知专辑')}</div></div><div class="queue-current-actions"><button class="btn accent small" data-action="toggle-play">${ICON(P.state.status === 'playing' ? 'pause' : 'play', 15)} ${P.state.status === 'playing' ? '暂停' : '播放'}</button><button class="btn small" data-action="expand-player">${ICON('headphones', 15)} 播放页</button></div></div>` : '';
    const queueLimit = Math.max(LIST_PAGE_SIZE, Number(S.listLimit) || LIST_PAGE_SIZE);
    const shownQueue = queueTracks.slice(0, queueLimit);
    return head + currentCard + `<div class="section-head"><div class="section-head-left"><h3 class="section-title">${P.currentIndex > 0 ? '当前及接下来' : '播放队列'}</h3><span class="section-sub">${queueTracks.length} 首</span></div></div>` + `<div class="queue-list">${shownQueue.map((track, index) => queueRow(track, index)).join('')}</div>` + loadMoreRow(shownQueue.length, queueTracks.length);
  }

  function searchHtml() {
    const q = S.query.trim();
    const needle = U.normalizeSearch(q);
    const tokens = needle.split(/\s+/).filter(Boolean);
    const matches = [];
    for (const track of S.tracks) {
      const title = U.normalizeSearch(track.title);
      const artist = U.normalizeSearch(track.artist);
      const album = U.normalizeSearch(track.album);
      const haystack = `${title} ${artist} ${album} ${U.normalizeSearch(track.filename || '')} ${U.normalizeSearch(track.path || '')}`;
      if (!tokens.every((token) => haystack.includes(token))) continue;
      let score = 0;
      for (const token of tokens) {
        if (title === token) score += 100;
        else if (title.startsWith(token)) score += 70;
        else if (title.includes(token)) score += 45;
        if (artist.startsWith(token)) score += 25; else if (artist.includes(token)) score += 15;
        if (album.includes(token)) score += 8;
        if (U.normalizeSearch(track.filename || '').includes(token)) score += 4;
      }
      matches.push({ track, score });
    }
    matches.sort((a, b) => b.score - a.score || compareText(a.track.title, b.track.title));
    const allIds = matches.map((item) => item.track.id);
    S.lists.main = allIds;
    const albums = S.albums.filter((album) => U.normalizeSearch(`${album.title} ${album.artist}`).includes(needle)).slice(0, 10);
    if (!matches.length && !albums.length) {
      return `<div class="page-head"><div class="page-head-main"><h2 class="page-title search-title">搜索 “${esc(q)}”</h2><div class="page-sub">没有找到匹配的音乐</div></div></div>` + emptyState({ icon: 'search', title: '没有找到相关音乐', desc: '试试歌曲名、艺术家或专辑名的一部分；搜索会同时匹配文件名。', actions: `<button class="btn accent" data-action="clear-search">清除搜索</button>` });
    }
    const searchLimit = Math.max(LIST_PAGE_SIZE, Number(S.listLimit) || LIST_PAGE_SIZE);
    const shown = matches.slice(0, searchLimit).map((item) => item.track);
    let html = `<div class="page-head"><div class="page-head-main"><h2 class="page-title search-title">搜索 “<mark>${esc(q)}</mark>”</h2><div class="page-sub">找到 ${fmtCount(matches.length)} 首歌曲${albums.length ? ` · ${albums.length} 张相关专辑` : ''}</div></div><div class="page-actions">${allIds.length ? `${playAllButton('main')}${shuffleButton('main')}` : ''}</div></div>`;
    if (albums.length) html += `<div class="section-head"><div class="section-head-left"><h3 class="section-title">相关专辑</h3><span class="section-sub">${albums.length} 张</span></div></div><div class="album-row">${albums.map(albumCard).join('')}</div>`;
    if (shown.length) {
      html += `<div class="section-head"><div class="section-head-left"><h3 class="section-title">歌曲</h3><span class="section-sub">${fmtCount(matches.length)} 首匹配</span></div></div>${trackTable(shown, 'main', { columnNote: matches.length > shown.length ? `仅显示前 ${shown.length} 个结果，继续输入关键词可以缩小范围。` : '' })}${loadMoreRow(shown.length, matches.length)}`;
    }
    return html;
  }

  function currentViewHtml() {
    S.lists = {};
    if (S.query.trim()) return searchHtml();
    switch (S.view) {
      case 'library': return libraryHtml();
      case 'albums': return albumsHtml();
      case 'album': return albumDetailHtml(albumFromParam(S.params.album));
      case 'artists': return artistsHtml();
      case 'artist': return artistDetailHtml(S.params.name || '');
      case 'favorites': return favoritesHtml();
      case 'queue': return queueHtml();
      case 'settings': return settingsHtml();
      default: return homeHtml();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Shell chrome                                                        */
  /* ------------------------------------------------------------------ */

  function topbarMeta() {
    if (S.query.trim()) return { eyebrow: '搜索音乐资料库', title: '搜索' };
    switch (S.view) {
      case 'library': return { eyebrow: '你的音乐资料库', title: '歌曲' };
      case 'albums': return { eyebrow: '收藏与整理', title: '专辑' };
      case 'album': { const album = albumFromParam(S.params.album); return { eyebrow: '专辑', title: album?.title || '专辑' }; }
      case 'artists': return { eyebrow: '音乐人', title: '艺术家' };
      case 'artist': return { eyebrow: '艺术家', title: S.params.name || '艺术家' };
      case 'favorites': return { eyebrow: '只属于你的旋律', title: '我喜欢的音乐' };
      case 'queue': return { eyebrow: '接下来播放', title: '播放队列' };
      case 'settings': return { eyebrow: '偏好与资料库', title: '设置' };
      default: return { eyebrow: 'TINGYU MUSIC', title: '现在就听' };
    }
  }

  function isWallHome() {
    return S.view === 'home' && !S.query.trim() && Boolean(S.servers?.length) && Boolean(S.tracks?.length);
  }

  function isTheaterStage() {
    if (S.tracks.length || S.query.trim() || S.view === 'settings') return false;
    if (!S.servers.length) return true;
    return ['home', 'library', 'albums', 'artists'].includes(S.view);
  }

  function updateTopbar() {
    const meta = topbarMeta();
    const eyebrow = $('#topbar-eyebrow');
    const title = $('#topbar-title');
    const settingsView = S.view === 'settings' && !S.query.trim();
    const topbar = $('#topbar');
    if (topbar) topbar.classList.toggle('is-settings', settingsView);
    if (eyebrow) {
      eyebrow.textContent = settingsView ? '' : meta.eyebrow;
      eyebrow.hidden = settingsView;
    }
    if (title) title.textContent = meta.title;
    const wall = isWallHome();
    const wasWall = document.body.classList.contains('wall-home');
    if (wall !== wasWall) {
      document.body.classList.toggle('wall-home', wall);
      if (wall) {
        document.body.classList.remove('player-auto-hidden');
        if (P?.state?.status === 'playing') {
          schedulePlayerAutoHide();
          scheduleSidebarAutoHide();
        }
      } else {
        resetPlayerAutoHide();
        resetSidebarAutoHide();
      }
    }
    const theater = isTheaterStage();
    if (theater !== document.body.classList.contains('theater-empty')) {
      document.body.classList.toggle('theater-empty', theater);
    }
  }

  function searchBoxHtml() {
    const mod = /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘K' : 'Ctrl K';
    const value = S.query ? escapeAttr(S.query) : '';
    return `<label class="search-box sidebar-search">${ICON('search', 17)}<input id="search-input" type="search" placeholder="搜索歌曲、专辑、艺术家" aria-label="搜索音乐" autocomplete="off" spellcheck="false" value="${value}"><kbd>${mod}</kbd><button class="search-clear" id="search-clear" type="button" data-action="clear-search" aria-label="清空搜索"${S.query ? '' : ' hidden'}>${ICON('x', 12)}</button></label>`;
  }

  function bindSearchBox() {
    const input = $('#search-input');
    if (!input) return;
    input.value = S.query;
    const clear = $('#search-clear'); if (clear) clear.hidden = !S.query;
    if (input.dataset.bound === '1') return;
    input.dataset.bound = '1';
    input.addEventListener('input', () => {
      S.query = input.value;
      S.listLimit = LIST_PAGE_SIZE;
      const clear = $('#search-clear'); if (clear) clear.hidden = !S.query;
      updateTopbar();
      if (searchRenderScheduled) return;
      searchRenderScheduled = true;
      window.setTimeout(() => { searchRenderScheduled = false; renderView({ preserveScroll: false, animate: false }); }, 90);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.stopPropagation(); clearSearch(); }
      if (event.key === 'Enter' && S.query.trim()) { event.preventDefault(); renderView({ preserveScroll: false, animate: false }); }
    });
  }

  function mountTopbar() {
    $('#topbar').innerHTML = `<div class="topbar-titles"><div class="topbar-eyebrow" id="topbar-eyebrow">TINGYU MUSIC</div><div class="topbar-title" id="topbar-title">现在就听</div></div>
      <div class="topbar-actions">
        <button class="icon-btn poster-wall-shortcut" type="button" data-action="open-poster-wall" aria-label="动态海报墙：添加照片" title="动态海报墙 · 添加照片">${ICON('image', 18)}</button>
        <button class="icon-btn topbar-sound-shortcut" type="button" data-action="open-sound" aria-label="声音设置" title="声音 · 均衡器与响度平衡">${ICON('sliders', 18)}</button>
        <button class="icon-btn update-shortcut" id="update-shortcut" type="button" data-action="check-update" aria-label="检查更新" title="检查更新" hidden></button>
      </div>`;
  }

  function navigationItem(view, iconName, label, count) {
    const active = S.view === view && !S.query;
    return `<button class="nav-item ${active ? 'is-active' : ''}" data-action="navigate" data-view="${view}" aria-current="${active ? 'page' : 'false'}"><span class="nav-icon">${ICON(iconName, 19)}</span><span class="nav-label-text">${label}</span>${count !== undefined ? `<span class="count">${count}</span>` : ''}</button>`;
  }

  function serverItemHtml(server) {
    const count = S.tracks.reduce((n, track) => n + (track.serverId === server.id ? 1 : 0), 0);
    const meta = `${server.accessType === 'remote' ? '远程 · ' : ''}${PROTOCOL_LABEL[server.protocol]} · ${fmtCount(count)} 首`;
    return `<div class="server-item"><button class="server-item-main" data-action="server-open" data-id="${server.id}" title="${escapeAttr(server.name)} · ${escapeAttr(meta)}"><span class="server-icon ${server.protocol}">${ICON(PROTOCOL_ICON[server.protocol], 16)}<span class="server-dot"></span></span><span class="server-text"><span class="server-name">${esc(server.name)}</span><span class="server-meta">${esc(meta)}</span></span></button><button class="server-menu-btn" data-action="server-menu" data-id="${server.id}" aria-label="管理 ${escapeAttr(server.name)}" title="管理音乐来源">${ICON('moreVertical', 16)}</button></div>`;
  }

  function settingsHtml() {
    const serverHtml = S.servers.length
      ? S.servers.map(serverItemHtml).join('')
      : `<div class="side-empty">还没有连接 NAS。<br>支持飞牛音乐、SMB2/3 与 WebDAV。</div>`;
    return `<div class="settings-page settings-page-minimal">
      <h1 class="sr-only">设置</h1>
      <div class="settings-mobile-only">
        <div class="settings-grid settings-grid-simple">
          <section class="settings-card liquid-glass settings-sources">
            <div class="settings-card-head"><span class="settings-card-icon">${ICON('server', 19)}</span><h3>音乐来源</h3><button class="icon-btn settings-add" type="button" data-action="add-server" title="添加音乐来源" aria-label="添加音乐来源">${ICON('plus', 17)}</button></div>
            <div class="settings-source-list">${serverHtml}</div>
          </section>
          <section class="settings-card liquid-glass settings-nas-card">
            <div class="settings-card-head"><span class="settings-card-icon">${ICON('wifi', 19)}</span><h3>NAS 直连</h3></div>
            <div class="nas-pill settings-nas-pill"><div class="nas-pill-icon">${ICON('wifi', 16)}</div><div><div class="nas-pill-title">NAS 直连 · 原声播放</div><div class="nas-pill-sub">音乐不经过任何云端</div></div></div>
          </section>
        </div>
      </div>
    </div>`;
  }

  /* ------------------------------------------------------------------ */
  /* Windows in-app updates                                              */
  /* ------------------------------------------------------------------ */

  function updateDisplay() {
    const u = S.update;
    if (!u) return null;
    const info = u.info || {};
    switch (u.status) {
      case 'checking':
        return { label: '正在检查更新…', tone: 'busy', icon: 'refresh', spin: true, actionTitle: '正在检查更新' };
      case 'available':
        return { label: `发现新版本 v${info.version || ''}`, tone: 'accent', icon: 'download', spin: false, actionTitle: '发现新版本，点击查看更新内容' };
      case 'downloading': {
        const percent = Math.max(0, Math.min(100, Number(u.progress?.percent) || 0));
        return { label: `正在下载更新 ${percent}%`, tone: 'busy', icon: 'download', spin: false, actionTitle: '正在下载更新，点击查看进度' };
      }
      case 'ready':
        return { label: `新版本 v${info.version || ''} 已就绪`, tone: 'accent', icon: 'sparkles', spin: false, actionTitle: '更新已下载，点击重启并安装' };
      case 'installing':
        return { label: '正在安装更新…', tone: 'busy', icon: 'refresh', spin: true, actionTitle: '正在安装更新' };
      case 'up-to-date':
        return { label: '已是最新版本', tone: 'calm', icon: 'check', spin: false, actionTitle: '当前已是最新版本，点击重新检查' };
      case 'error':
        if (u.error?.context === 'download') return { label: '更新下载失败', tone: 'danger', icon: 'info', spin: false, actionTitle: u.error?.message || '下载更新失败，点击查看' };
        return { label: '检查更新', tone: 'calm', icon: 'refresh', spin: false, actionTitle: u.error?.message || '检查更新' };
      default:
        return { label: '检查更新', tone: 'calm', icon: 'refresh', spin: false, actionTitle: '检查是否有新版本' };
    }
  }

  function sidebarUpdateHtml() {
    const d = updateDisplay();
    if (!d) return '';
    const downloading = S.update?.status === 'downloading';
    const percent = Math.max(0, Math.min(100, Number(S.update?.progress?.percent) || 0));
    return `<button class="sidebar-update tone-${d.tone}${downloading ? ' is-downloading' : ''}" type="button" data-action="check-update" data-update-sidebar title="${escapeAttr(d.actionTitle)}" aria-label="${escapeAttr(`${d.label}，${d.actionTitle}`)}"${downloading ? ` style="--update-progress:${percent}%"` : ''}><span class="sidebar-update-icon">${ICON(d.icon, 15, d.spin ? 'is-spinning' : '')}</span><span class="sidebar-update-label" data-update-sidebar-label>${esc(d.label)}</span></button>`;
  }

  // Update checks happen in the background. Patch only this small slot instead
  // of rebuilding the whole sidebar (which used to drop hover / search focus).
  function syncSidebarUpdateButton() {
    const slot = $('#sidebar-update-slot');
    if (!slot) return;
    slot.innerHTML = S.update ? sidebarUpdateHtml() : '';
  }

  function renderUpdateShortcut() {
    const button = $('#update-shortcut');
    if (!button) return;
    if (!S.update) { button.hidden = true; button.innerHTML = ''; return; }
    const d = updateDisplay();
    button.hidden = false;
    button.title = d.actionTitle;
    button.setAttribute('aria-label', `${d.label}，${d.actionTitle}`);
    button.classList.toggle('has-alert', d.tone === 'accent' || d.tone === 'danger');
    button.classList.toggle('is-busy', d.tone === 'busy');
    button.innerHTML = `${ICON(d.icon, 18, d.spin ? 'is-spinning' : '')}<span class="update-shortcut-dot" aria-hidden="true"></span>`;
  }

  function syncUpdateProgressDom() {
    const u = S.update;
    // Progress events also arrive for repeated snapshots of other states; only
    // the downloading phase may rewrite the sidebar label/progress elements.
    if (!u || u.status !== 'downloading') return;
    const percent = Math.max(0, Math.min(100, Number(u.progress?.percent) || 0));
    const transferred = Number(u.progress?.transferred) || 0;
    const total = Number(u.progress?.total) || Number(u.info?.size) || 0;
    for (const el of $$('[data-update-bar]')) el.style.width = `${percent}%`;
    for (const el of $$('[data-update-percent]')) el.textContent = `${percent}%`;
    for (const el of $$('[data-update-bytes]')) el.textContent = `${fmtBytes(transferred)} / ${fmtBytes(total)}`;
    for (const el of $$('[data-update-sidebar-label]')) el.textContent = `正在下载更新 ${percent}%`;
    const sidebarButton = $('[data-update-sidebar]');
    if (sidebarButton) sidebarButton.style.setProperty('--update-progress', `${percent}%`);
  }

  function updateNotesHtml(info) {
    const notes = String(info?.notes || '').trim() || '本次更新包含问题修复与使用体验优化。';
    return `<div class="update-notes-label">更新内容</div><div class="update-notes">${esc(notes)}</div>`;
  }

  function updateMetaHtml(u, info) {
    const parts = [`<span class="update-version-pill">当前 v${esc(u.currentVersion || S.version)}</span>`, `<span class="update-version-pill update-version-pill-new">新版本 v${esc(info.version || '')}</span>`];
    if (info.size) parts.push(`<span>${esc(fmtBytes(info.size))}</span>`);
    if (info.publishedAt) { const date = U.formatDate(info.publishedAt); if (date) parts.push(`<span>${esc(date)}</span>`); }
    return `<div class="update-meta">${parts.join('')}</div>`;
  }

  function updateModalHtml() {
    const u = S.update || {};
    const status = u.status || 'idle';
    const info = u.info || {};
    const current = u.currentVersion || S.version;
    const closable = status !== 'installing';
    const closeButton = closable ? `<button class="icon-btn modal-close" data-action="close-modal" aria-label="关闭" title="关闭">${ICON('x', 19)}</button>` : '';
    let eyebrow = '软件更新';
    let title = '软件更新';
    let body = '';
    let foot = '';

    if (status === 'idle' || status === 'checking') {
      eyebrow = '检查更新';
      title = '正在检查更新';
      body = `<div class="update-state"><span class="spinner"></span><div><div class="update-state-title">正在连接更新服务…</div><div class="update-state-text">当前版本 v${esc(current)}，请稍候。</div></div></div>`;
      foot = `<button class="btn secondary" type="button" data-action="close-modal">取消</button>`;
    } else if (status === 'up-to-date') {
      eyebrow = '检查更新';
      title = '已是最新版本';
      body = `<div class="update-state"><span class="update-art tone-success">${ICON('check', 22)}</span><div><div class="update-state-title">你正在使用最新版本</div><div class="update-state-text">当前版本 v${esc(current)}，暂时没有可用的更新。</div></div></div>`;
      foot = `<button class="btn secondary" type="button" data-action="close-modal">关闭</button><button class="btn" type="button" data-action="check-update">${ICON('refresh', 15)} 再次检查</button>`;
    } else if (status === 'available') {
      eyebrow = '发现新版本';
      title = `听屿音乐 v${esc(info.version || '')}`;
      body = `<div class="update-state"><span class="update-art">${ICON('download', 22)}</span><div><div class="update-state-title">新版本已经可以更新</div><div class="update-state-text">下载完成后会自动校验安装包，确认无误后再安装。</div></div></div>${updateMetaHtml(u, info)}${updateNotesHtml(info)}${u.canAutoInstall ? '' : '<div class="update-hint">当前是免安装版本，无法自动覆盖安装；请下载新版本安装包后手动安装，你的资料不会丢失。</div>'}`;
      foot = `${u.canAutoInstall ? '<button class="btn ghost" type="button" data-action="update-open-download">手动下载</button>' : ''}<button class="btn secondary" type="button" data-action="close-modal">稍后</button><button class="btn accent" type="button" data-action="update-download">${ICON('download', 16)} ${u.canAutoInstall ? '立即更新' : '下载新版本'}</button>`;
    } else if (status === 'downloading') {
      eyebrow = '正在下载';
      title = `正在下载 v${esc(info.version || '')}`;
      const percent = Math.max(0, Math.min(100, Number(u.progress?.percent) || 0));
      body = `<div class="update-state"><span class="spinner"></span><div><div class="update-state-title">正在下载新版本…</div><div class="update-state-text">下载完成后会自动校验，整个过程不需要你操作。</div></div></div><div class="update-progress-block"><div class="update-progress"><i data-update-bar style="width:${percent}%"></i></div><div class="update-progress-meta"><strong data-update-percent>${percent}%</strong><span data-update-bytes>${esc(fmtBytes(Number(u.progress?.transferred) || 0))} / ${esc(fmtBytes(Number(u.progress?.total) || Number(info.size) || 0))}</span></div></div><div class="update-hint">可以关闭这个窗口，下载会在后台继续。安装包下载完成后会提示你重启安装。</div>`;
      foot = `<button class="btn ghost" type="button" data-action="update-cancel">取消下载</button><button class="btn secondary" type="button" data-action="close-modal">后台下载</button>`;
    } else if (status === 'ready') {
      eyebrow = '更新已就绪';
      title = '新版本已准备好';
      body = `<div class="update-state"><span class="update-art tone-success">${ICON('sparkles', 22)}</span><div><div class="update-state-title">v${esc(info.version || '')} 已下载并通过校验</div><div class="update-state-text">${u.canAutoInstall ? '安装时听屿音乐会自动退出并重新打开。NAS 连接、收藏、播放队列和设置都会保留。' : '当前版本无法自动安装，请下载新版本安装包后手动安装。'}</div></div></div>${updateMetaHtml(u, info)}<div class="update-hint">${u.canAutoInstall ? '如果安装后没有自动重新打开，请稍等片刻或手动启动听屿音乐。' : ''}</div>`;
      foot = `${u.canAutoInstall ? '<button class="btn ghost" type="button" data-action="update-open-download">手动下载</button><button class="btn secondary" type="button" data-action="close-modal">稍后</button><button class="btn accent" type="button" data-action="update-install">' + ICON('refresh', 16) + ' 重启并更新</button>' : '<button class="btn secondary" type="button" data-action="close-modal">稍后</button><button class="btn accent" type="button" data-action="update-open-download">' + ICON('download', 16) + ' 下载新版本</button>'}`;
    } else if (status === 'installing') {
      eyebrow = '正在安装';
      title = '正在重启并更新';
      body = `<div class="update-state"><span class="spinner"></span><div><div class="update-state-title">即将安装 v${esc(info.version || '')}</div><div class="update-state-text">听屿音乐会自动退出并重新打开，请稍候。你的音乐和设置不会丢失。</div></div></div><div class="update-hint">如果程序没有自动重新打开，请等待几秒后手动启动听屿音乐。</div>`;
      foot = `<button class="btn secondary" type="button" disabled>正在安装…</button>`;
    } else if (status === 'error') {
      const context = u.error?.context === 'download' ? 'download' : 'check';
      eyebrow = '更新遇到问题';
      title = context === 'download' ? '下载更新失败' : '检查更新失败';
      body = `<div class="update-state"><span class="update-art tone-danger">${ICON('info', 22)}</span><div><div class="update-state-title">${esc(u.error?.message || '更新失败，请稍后重试。')}</div><div class="update-state-text">当前版本 v${esc(current)} 可以继续正常使用。</div></div></div>${context === 'download' && info.version ? updateMetaHtml(u, info) : ''}<div class="update-hint">${context === 'download' ? '可以重新下载，或者手动下载安装包。' : '请检查网络后重试；如果一直失败，可以稍后再试。'}</div>`;
      if (context === 'download') {
        foot = `<button class="btn ghost" type="button" data-action="update-open-download">手动下载</button><button class="btn secondary" type="button" data-action="close-modal">关闭</button><button class="btn accent" type="button" data-action="update-download">${ICON('refresh', 16)} 重新下载</button>`;
      } else {
        foot = `<button class="btn secondary" type="button" data-action="close-modal">关闭</button><button class="btn accent" type="button" data-action="check-update">${ICON('refresh', 16)} 重试</button>`;
      }
    } else {
      body = `<div class="update-state"><span class="update-art">${ICON('info', 22)}</span><div><div class="update-state-title">暂时无法获取更新状态</div><div class="update-state-text">请关闭后重试。</div></div></div>`;
      foot = `<button class="btn secondary" type="button" data-action="close-modal">关闭</button>`;
    }

    return `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal update-modal" role="dialog" aria-modal="true" aria-labelledby="update-modal-title"><div class="modal-head"><div class="modal-head-main"><div class="modal-eyebrow">${esc(eyebrow)}</div><h2 class="modal-title" id="update-modal-title">${title}</h2></div>${closeButton}</div><div class="update-modal-body">${body}</div><div class="modal-foot update-foot">${foot}</div></div></div>`;
  }

  async function runUpdateCheck() {
    if (!S.update) return null;
    try {
      const state = await H.invoke('update.check');
      if (state) applyUpdateState(state);
      return state;
    } catch (error) {
      toast(error.message || '检查更新失败，请稍后重试。', 'error', 4200);
      return null;
    }
  }

  function maybeAcknowledgeUpdateNotice() {
    const u = S.update;
    if (!u || u.status !== 'available' || !u.notify) return;
    // Acknowledge optimistically so a quick "稍后" cannot immediately re-open the prompt.
    u.notify = false;
    H.invoke('update.notified').catch(() => {});
  }

  function openUpdateModal() {
    if (!S.update) return;
    S.modal = { type: 'update' };
    renderModal();
    maybeAcknowledgeUpdateNotice();
  }

  function maybeAutoOpenUpdate() {
    const u = S.update;
    if (!u || S.modal || S.expanded) return;
    if (u.status === 'available' && u.notify) {
      openUpdateModal();
    } else if (u.status === 'ready') {
      const key = u.info?.version || 'ready';
      if (S.updateReadyPromptedFor === key) return;
      S.updateReadyPromptedFor = key;
      S.modal = { type: 'update' };
      renderModal();
    }
  }

  function applyUpdateState(next) {
    if (!next || typeof next !== 'object') return;
    const prev = S.update;
    S.update = next;
    const phaseChanged = !prev
      || prev.status !== next.status
      || prev?.info?.version !== next.info?.version
      || prev?.error?.message !== next.error?.message
      || prev?.error?.context !== next.error?.context;
    if (phaseChanged) {
      syncSidebarUpdateButton();
      renderUpdateShortcut();
    } else {
      syncUpdateProgressDom();
    }
    const modalIsUpdate = S.modal?.type === 'update';
    if (modalIsUpdate) {
      if (phaseChanged) renderModal(); else syncUpdateProgressDom();
      maybeAcknowledgeUpdateNotice();
    }
    if (prev?.status === 'downloading' && next.status === 'ready') S.updateReadyPromptedFor = '';
    if (prev?.status === 'downloading' && next.status === 'error' && !modalIsUpdate) {
      toast(next.error?.message || '下载更新失败，请稍后重试。', 'error', 5200);
    }
    if (next.status === 'available' && next.notify) maybeAutoOpenUpdate();
    else if (next.status === 'ready' && prev?.status === 'downloading') maybeAutoOpenUpdate();
  }

  function setSidebarHidden(hidden, options = {}) {
    const persist = options.persist !== false;
    S.sidebarHidden = Boolean(hidden);
    document.body.classList.toggle('sidebar-hidden', S.sidebarHidden);
    if (persist) {
      try { localStorage.setItem('aria.sidebarHidden', S.sidebarHidden ? '1' : '0'); } catch { /* ignore */ }
    }
    if (S.sidebarHidden && $('#sidebar')?.contains(document.activeElement)) document.activeElement.blur();
    // The stage just changed width; measure on the next frame (not on every
    // pointer move) so pan limits remain accurate without layout thrash.
    requestAnimationFrame(() => refreshWallMetrics());
  }

  function renderSidebar() {
    const sidebar = $('#sidebar');
    if (!sidebar) return;
    const focusedSearch = document.activeElement?.id === 'search-input'
      ? { start: document.activeElement.selectionStart, end: document.activeElement.selectionEnd }
      : null;
    sidebar.innerHTML = `<div class="sidebar-top">
        <button class="brand" data-action="go-home" aria-label="听屿：收起侧栏 / 展开完整海报墙" title="点击收起侧栏，展开完整海报墙；点左上角的听屿图标恢复"><img class="brand-icon" src="assets/icon.png" alt=""><span class="brand-name">听屿</span></button>
        ${searchBoxHtml()}
      </div>
      <div class="side-scroll">
        <nav class="nav-group" aria-label="主要导航">${navigationItem('home', 'home', '首页')}${navigationItem('library', 'music', '歌曲', fmtCount(S.tracks.length))}${navigationItem('albums', 'album', '专辑', fmtCount(S.albums.length))}${navigationItem('artists', 'artists', '艺术家', fmtCount(S.artists.length))}</nav>
        <div class="nav-group"><div class="nav-label sidebar-my-music-head"><span>我的音乐</span></div>${navigationItem('favorites', 'heart', '我喜欢的音乐', fmtCount(S.favorites.length))}${navigationItem('queue', 'queue', '播放队列', fmtCount(P?.queue.length || 0))}<button class="nav-item sound-nav" type="button" data-action="open-sound" title="声音：均衡器、响度平衡与无缝播放"><span class="nav-icon">${ICON('sliders', 19)}</span><span class="nav-label-text">声音</span><span class="count" data-sound-nav-badge>${S.sound.eq.enabled || S.sound.loudness.mode !== 'off' ? '已调整' : '原声'}</span></button><button class="nav-item roam-nav" data-action="roam" title="随机漫游全部音乐（列表循环）"><span class="nav-icon">${ICON('shuffle', 19)}</span><span class="nav-label-text">音乐漫游</span><span class="count">随机</span></button>${S.capabilities.localFolder ? `<button class="nav-item add-local-nav" type="button" data-action="add-local-music" title="从本机选择音乐文件夹"><span class="nav-icon">${ICON('folderPlus', 19)}</span><span class="nav-label-text">添加本地音乐</span></button>` : ''}<button class="nav-item add-nas-nav topbar-add" type="button" data-action="manage-sources" data-kind="nas" title="NAS 音乐来源：查看、添加或删除"><span class="nav-icon">${ICON('server', 19)}</span><span class="nav-label-text">添加NAS音乐</span></button>${S.capabilities.localFolder ? `<button class="nav-item add-netdisk-nav" type="button" data-action="manage-sources" data-kind="netdisk" title="网盘音乐来源：查看、添加或删除"><span class="nav-icon">${ICON('link', 19)}</span><span class="nav-label-text">添加网盘音乐</span></button><button class="nav-item scan-meta-nav" type="button" data-action="open-metadata-scan" title="扫描缺少的封面、歌词，并自动整理歌手和专辑"><span class="nav-icon">${ICON('sparkles', 19)}</span><span class="nav-label-text">扫描封面歌词</span></button>` : ''}</div>
        <div class="sidebar-bottom">
          <button class="sidebar-contact sidebar-qqgroup" type="button" data-action="join-qq-group" title="点击直接打开 QQ，加入听屿音乐 QQ 群 ${QQ_GROUP_NUMBER}" aria-label="加入听屿音乐 QQ 群 ${QQ_GROUP_NUMBER}">
            <span class="sidebar-contact-label">QQ群</span>
            <span class="sidebar-contact-value">${QQ_GROUP_NUMBER}</span>
            <span class="sidebar-contact-join">点击加入</span>
          </button>
          <div id="sidebar-update-slot" class="sidebar-update-slot">${S.update ? sidebarUpdateHtml() : ''}</div>
          <div class="sidebar-version" aria-label="软件版本">版本 ${esc(S.version || '1.0.0')}</div>
        </div>
      </div>
      <button class="sidebar-hide-handle" type="button" data-action="hide-sidebar" title="隐藏侧栏，让海报墙铺满整个窗口" aria-label="隐藏侧栏"></button>`;
    bindSearchBox();
    if (focusedSearch && S.query) {
      const input = $('#search-input');
      if (input) {
        input.focus({ preventScroll: true });
        try { input.setSelectionRange(focusedSearch.start, focusedSearch.end); } catch { /* search inputs may forbid selection in some states */ }
      }
    }
  }

  function renderMobileNav() {
    const root = $('#mobile-nav');
    if (!root) return;
    let active = S.view;
    if (S.query.trim()) active = '';
    else if (S.view === 'album') active = 'albums';
    else if (S.view === 'artist') active = 'artists';
    else if (['queue', 'album'].includes(S.view)) active = '';
    const tabs = [['home', 'home', '首页'], ['library', 'music', '歌曲'], ['albums', 'album', '专辑'], ['artists', 'artists', '艺术家'], ['favorites', 'heart', '喜欢']];
    root.innerHTML = tabs.map(([view, iconName, label]) => `<button class="mobile-tab ${active === view ? 'is-active' : ''}" data-action="navigate" data-view="${view}" aria-label="${label}">${ICON(iconName, 21)}<span>${label}</span></button>`).join('');
  }

  function stashHomeView() {
    const viewEl = $('#view');
    if (!viewEl || S.view !== 'home' || S.query.trim() || !viewEl.querySelector('#album-wall')) {
      homeViewCache = null;
      return;
    }
    homeViewCache = { nodes: Array.from(viewEl.childNodes), scrollTop: viewEl.scrollTop };
    viewEl.replaceChildren();
  }

  function renderView({ preserveScroll = false, animate = true } = {}) {
    const viewEl = $('#view');
    if (!viewEl) return;
    const isHome = S.view === 'home' && !S.query.trim();
    const cached = isHome ? homeViewCache : null;
    if (cached && cached.nodes.length) {
      // Put the exact same home DOM back (loaded cover <img> nodes, wall trains,
      // daily picks) instead of rebuilding it and replaying every image fade.
      viewEl.replaceChildren(...cached.nodes);
      homeViewCache = null;
      viewEl.scrollTop = cached.scrollTop;
      viewEl.classList.remove('view-enter');
    } else {
      if (isHome) homeViewCache = null;
      const scrollTop = preserveScroll ? viewEl.scrollTop : 0;
      viewEl.innerHTML = currentViewHtml();
      viewEl.scrollTop = scrollTop;
      viewEl.classList.toggle('view-enter', Boolean(animate));
    }
    updateTopbar();
    C.hydrate(viewEl);
    bindWallNavigation();
    primeWallCoverReveal(viewEl.querySelector('.album-wall-wrap'));
    syncRowStates();
    syncProgressUI();
  }

  function navigate(view, params = {}) {
    if (S.expanded) closeNowPlaying();
    const hadQuery = Boolean(S.query.trim());
    const nextParams = params || {};
    const sameHome = view === 'home' && S.view === 'home' && !hadQuery
      && !Object.keys(S.params || {}).length && !Object.keys(nextParams).length;
    if (sameHome) {
      // Pressing the logo or Home while Home is already on screen is a
      // refresh-like no-op: just close overlays and return to the top.
      closePopover();
      closeModal();
      updateTopbar();
      const viewEl = $('#view');
      if (viewEl) viewEl.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (S.query) clearSearchInput();
    if (S.view === 'home' && !hadQuery) stashHomeView();
    S.view = view;
    S.params = nextParams;
    S.listLimit = LIST_PAGE_SIZE;
    closePopover();
    closeModal();
    updateTopbar();
    renderSidebar();
    renderMobileNav();
    renderView({ preserveScroll: false, animate: true });
  }

  function clearSearchInput() {
    S.query = '';
    const input = $('#search-input'); if (input) input.value = '';
    const clear = $('#search-clear'); if (clear) clear.hidden = true;
  }

  function clearSearch() {
    clearSearchInput();
    S.listLimit = LIST_PAGE_SIZE;
    closePopover();
    renderView({ preserveScroll: false, animate: false });
    renderSidebar();
    renderMobileNav();
    updateTopbar();
  }

  function syncRowStates() {
    if (!P) return;
    const state = P.state;
    for (const row of $$('[data-track-row]')) {
      const current = row.dataset.trackRow === state.currentTrackId;
      row.classList.toggle('is-current', current);
      row.classList.toggle('is-playing', current && state.status === 'playing');
    }
    syncHomeNowPlaying();
  }

  function syncFavoriteButtons() {
    for (const button of $$('[data-action="favorite"][data-id]')) {
      const favorite = S.favoriteSet.has(button.dataset.id);
      button.classList.toggle('is-favorite', favorite);
      button.setAttribute('aria-label', favorite ? '取消收藏' : '收藏');
      button.title = favorite ? '取消收藏' : '收藏';
    }
  }

  function syncHomeNowPlaying() {
    if (!P || S.view !== 'home' || S.query) return;
    const currentId = P.state.currentTrackId;
    const playing = P.state.status === 'playing';
    for (const tile of $$('.wall-tile')) {
      const current = Boolean(currentId && tile.dataset.id === currentId);
      tile.classList.toggle('is-current', current);
      const icon = tile.querySelector('.wall-tile-play');
      if (!icon) continue;
      const iconName = current && playing ? 'pause' : 'play';
      if (icon.dataset.icon !== iconName) {
        icon.dataset.icon = iconName;
        icon.innerHTML = ICON(iconName, 16);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Player bar and Now Playing                                          */
  /* ------------------------------------------------------------------ */

  function playerBarHtml() {
    const track = P.getCurrentTrack();
    if (!track) return `<div class="pb-empty"><img src="assets/icon.png" alt=""><span>选一首歌，让房间安静下来。</span></div>`;
    const spec = formatSpec(track) + (P.state.transcoded ? ' · 实时解码' : '');
    return `<div class="pb-left">
        <button class="pb-cover-btn" data-action="expand-player" aria-label="打开正在播放" title="打开正在播放">${trackCover(track, { className: 'tiny' })}</button>
        <div class="pb-meta"><button class="pb-title" data-action="expand-player" title="${escapeAttr(track.title)}">${esc(track.title)}</button><div class="pb-artist">${esc(track.artist)}</div></div>
        ${favoriteButton(track, { current: true })}
        <button class="icon-btn pb-volume-btn" data-action="open-volume" aria-label="调节音量" title="调节音量">${ICON('volume', 18)}</button>
      </div>
      <div class="pb-center">
        <div class="pb-controls">
          <button class="ctrl-btn" data-action="toggle-shuffle" title="随机播放" aria-label="随机播放">${ICON('shuffle', 17)}</button>
          <button class="ctrl-btn" data-action="prev" title="上一首" aria-label="上一首">${ICON('skipBack', 20)}</button>
          <button class="ctrl-btn play-btn" data-action="toggle-play" data-play-button aria-label="播放" title="播放 / 暂停">${ICON('play', 21)}</button>
          <button class="ctrl-btn" data-action="next" title="下一首" aria-label="下一首">${ICON('skipForward', 20)}</button>
          <button class="ctrl-btn" data-action="cycle-repeat" title="循环模式" aria-label="循环模式">${ICON('repeat', 18)}<span class="repeat-one-badge">1</span></button>
        </div>
        <div class="pb-progress"><span class="pb-time" data-time-current>0:00</span><div class="slider-wrap"><input class="aria-slider seek-slider" data-seek type="range" min="0" max="1000" step="1" value="0" aria-label="播放进度"></div><span class="pb-time" data-time-total>0:00</span></div>
      </div>
      <div class="pb-right">
        <span class="format-chip" data-spec-label>${esc(spec)}</span>
        <div class="pb-volume-control">
          <button class="icon-btn" data-action="toggle-mute" data-volume-icon aria-label="静音" title="静音">${ICON('volume', 18)}</button>
          <input class="aria-slider volume-slider" data-volume type="range" min="0" max="100" step="1" value="${Math.round((P.volume || 0) * 100)}" aria-label="音量">
          <span class="pb-volume-value" data-volume-label>${Math.round((P.volume || 0) * 100)}%</span>
        </div>
        <button class="icon-btn pb-sound-btn" data-action="open-sound" title="声音 · 均衡器与响度平衡" aria-label="声音设置">${ICON('sliders', 18)}</button>
        <button class="icon-btn" data-action="open-lyrics" title="歌词" aria-label="打开歌词">${ICON('list', 18)}</button>
        <button class="icon-btn expand-btn" data-action="expand-player" title="打开正在播放" aria-label="打开正在播放">${ICON('chevronUp', 18)}</button>
      </div>
      <button class="icon-btn play-btn pb-mobile-play" data-action="toggle-play" data-play-button aria-label="播放" title="播放 / 暂停">${ICON('play', 19)}</button>`;
  }

  // On the full-screen poster wall the player dock floats over the covers.
  // Once music is playing it fades away like a cinema HUD; moving the pointer
  // near the bottom brings it back until the pointer leaves again.
  const PLAYER_AUTO_HIDE_MS = 3600;
  let playerAutoHideTimer = 0;
  let playerPointerY = Number.POSITIVE_INFINITY;
  let playerPointerBound = false;

  function canAutoHidePlayerBar() {
    return isWallHome() && Boolean(P) && P.state.status === 'playing' && !S.expanded;
  }

  function clearPlayerAutoHideTimer() {
    if (playerAutoHideTimer) {
      window.clearTimeout(playerAutoHideTimer);
      playerAutoHideTimer = 0;
    }
  }

  function resetPlayerAutoHide() {
    clearPlayerAutoHideTimer();
    document.body.classList.remove('player-auto-hidden');
  }

  function schedulePlayerAutoHide(delay = PLAYER_AUTO_HIDE_MS) {
    clearPlayerAutoHideTimer();
    if (!canAutoHidePlayerBar()) return;
    playerAutoHideTimer = window.setTimeout(() => {
      playerAutoHideTimer = 0;
      if (!canAutoHidePlayerBar()) return;
      const bar = $('#player-bar');
      if (!bar) return;
      const top = bar.getBoundingClientRect().top;
      const pointerInRevealZone = Number.isFinite(playerPointerY) && playerPointerY >= top - 46;
      const pointerInteracting = bar.matches(':hover') || bar.contains(document.activeElement) || Boolean(S.popover);
      if (pointerInRevealZone || pointerInteracting) {
        schedulePlayerAutoHide(1200);
        return;
      }
      document.body.classList.add('player-auto-hidden');
    }, Math.max(0, Number(delay) || PLAYER_AUTO_HIDE_MS));
  }

  function handlePlayerAutoHidePointer(event) {
    playerPointerY = event.clientY;
    if (!canAutoHidePlayerBar()) return;
    const bar = $('#player-bar');
    if (!bar) return;
    const inRevealZone = event.clientY >= bar.getBoundingClientRect().top - 46;
    if (document.body.classList.contains('player-auto-hidden')) {
      if (!inRevealZone) return;
      document.body.classList.remove('player-auto-hidden');
      schedulePlayerAutoHide();
    } else if (inRevealZone) {
      schedulePlayerAutoHide();
    }
  }

  function bindPlayerAutoHide() {
    if (playerPointerBound) return;
    playerPointerBound = true;
    document.addEventListener('pointermove', handlePlayerAutoHidePointer, { passive: true });
    document.addEventListener('pointerdown', (event) => {
      playerPointerY = event.clientY;
      if (!canAutoHidePlayerBar()) return;
      if (event.target?.closest?.('#player-bar')) schedulePlayerAutoHide();
    }, { passive: true });
    document.addEventListener('focusin', (event) => {
      if (event.target?.closest?.('#player-bar')) {
        clearPlayerAutoHideTimer();
        document.body.classList.remove('player-auto-hidden');
      }
    });
    document.addEventListener('focusout', () => {
      if (canAutoHidePlayerBar()) schedulePlayerAutoHide();
    });
  }

  function bindSidebarAutoHide() {
    document.addEventListener('pointermove', (event) => {
      if (canAutoHideSidebar() && !S.sidebarHidden && event.target?.closest?.('#sidebar')) scheduleSidebarAutoHide();
    }, { passive: true });
    document.addEventListener('pointerdown', (event) => {
      if (canAutoHideSidebar() && !S.sidebarHidden && event.target?.closest?.('#sidebar')) scheduleSidebarAutoHide();
    }, { passive: true });
    document.addEventListener('focusin', (event) => {
      if (canAutoHideSidebar() && !S.sidebarHidden && event.target?.closest?.('#sidebar')) scheduleSidebarAutoHide();
    });
  }

  function syncPlayerAutoHideForState(state, statusChanged) {
    if (!isWallHome()) { resetPlayerAutoHide(); return; }
    if (state.status === 'playing') {
      // The player also emits a state snapshot on every progress tick while
      // playing. Only a real transition starts a fresh 3.6s countdown.
      if (statusChanged && !document.body.classList.contains('player-auto-hidden')) schedulePlayerAutoHide();
    } else if (state.status === 'paused' || state.status === 'ended' || state.status === 'error') {
      resetPlayerAutoHide();
    }
  }

  function revealPlayerBarForPlay() {
    if (!isWallHome()) return;
    clearPlayerAutoHideTimer();
    document.body.classList.remove('player-auto-hidden');
  }

  // The wall is meant to feel like a big screen: once a song is playing,
  // the navigation column quietly slides away too after a slightly longer
  // grace period (8s, inside the requested 10s limit). A click on 听屿 (or
  // simply pausing / leaving the wall) brings it back.
  const SIDEBAR_AUTO_HIDE_MS = 8000;
  let sidebarAutoHideTimer = 0;

  function canAutoHideSidebar() {
    return isWallHome() && Boolean(P) && P.state.status === 'playing' && !S.expanded;
  }

  function clearSidebarAutoHideTimer() {
    if (sidebarAutoHideTimer) {
      window.clearTimeout(sidebarAutoHideTimer);
      sidebarAutoHideTimer = 0;
    }
  }

  function scheduleSidebarAutoHide(delay = SIDEBAR_AUTO_HIDE_MS) {
    clearSidebarAutoHideTimer();
    if (!canAutoHideSidebar() || S.sidebarHidden) return;
    sidebarAutoHideTimer = window.setTimeout(() => {
      sidebarAutoHideTimer = 0;
      if (!canAutoHideSidebar() || S.sidebarHidden) return;
      const sidebar = $('#sidebar');
      if (sidebar?.matches(':hover') || sidebar?.contains(document.activeElement) || S.modal || S.popover) {
        scheduleSidebarAutoHide(1500);
        return;
      }
      S.sidebarAutoHidden = true;
      setSidebarHidden(true, { persist: false });
    }, Math.max(1000, Number(delay) || SIDEBAR_AUTO_HIDE_MS));
  }

  function resetSidebarAutoHide(options = {}) {
    clearSidebarAutoHideTimer();
    if (options.show !== false && S.sidebarAutoHidden) {
      S.sidebarAutoHidden = false;
      if (S.sidebarHidden) setSidebarHidden(false, { persist: false });
    }
  }

  function syncSidebarAutoHideForState(state, statusChanged) {
    if (!isWallHome()) { resetSidebarAutoHide(); return; }
    if (state.status === 'playing') {
      if (statusChanged && !S.sidebarHidden) scheduleSidebarAutoHide();
    } else if (state.status === 'paused' || state.status === 'ended' || state.status === 'error') {
      resetSidebarAutoHide();
    }
  }

  function nowQueuePanelHtml() {
    const items = P.queue.map((id, index) => ({ track: S.tracksById.get(id), index })).filter((item) => item.track).slice(0, NP_QUEUE_LIMIT);
    return `<div class="np-queue-head"><div><div class="np-queue-head-title">接下来播放</div><div class="np-queue-head-sub">${P.queue.length} 首 · ${P.shuffle ? '随机播放' : '顺序播放'} · ${P.repeat === 'one' ? '单曲循环' : P.repeat === 'all' ? '列表循环' : '播完停止'}</div></div><button class="np-icon-btn" data-action="close-np-queue" aria-label="关闭播放队列" title="关闭">${ICON('x', 18)}</button></div>
      <div class="np-queue-list">${items.length ? items.map(({ track, index }) => `<div class="npq-item ${index === P.currentIndex ? 'is-current' : ''}" data-action="jump-queue" data-id="${track.id}" role="button" tabindex="0"><div class="npq-cover">${trackCover(track, { className: 'tiny' })}</div><div class="npq-text"><div class="npq-title">${esc(track.title)}</div><div class="npq-artist">${esc(track.artist)}</div></div>${index !== P.currentIndex ? `<button class="npq-remove" data-action="remove-queue" data-id="${track.id}" aria-label="移出队列" title="移出队列">${ICON('x', 14)}</button>` : `<span style="color:#ff9aae">${ICON('wave', 17)}</span>`}</div>`).join('') : `<div class="npq-empty">播放队列是空的。<br>去资料库里挑一首喜欢的歌吧。</div>`}</div>${P.queue.length > items.length ? `<div class="npq-more"><button class="btn small" type="button" data-action="navigate" data-view="queue">查看完整队列（${fmtCount(P.queue.length)} 首）</button></div>` : ''}`;
  }

  function nowPlayingHtml(track) {
    const q = U.qualityMeta(track);
    const sourceLabel = track.source === 'local' ? '来自本机' : '来自 NAS';
    const queuePanel = `<aside class="np-queue-panel" aria-label="播放队列">${nowQueuePanelHtml()}</aside>`;
    const lyrics = S.lyrics && S.lyrics.trackId === track.id ? S.lyrics : null;
    const showLyrics = Boolean(S.lyricsOpen && lyrics);
    const paletteEntry = track ? NP_PALETTE_CACHE.get(track.id) : null;
    const palette = paletteEntry ? paletteEntry.palette : fallbackNpPalette(track);
    const paletteCover = paletteEntry?.coverUrl || null;
    const artColumn = `<div class="np-art-column">
            <div class="np-art-wrap">${trackCover(track)}</div>
            <div class="np-art-caption"><span class="np-pill">${ICON('sparkles', 13)} ${esc(q.label)}${q.detail ? ` · ${esc(q.detail)}` : ''}</span><span class="np-pill">${ICON('server', 13)} ${esc(serverNameForTrack(track))}</span></div>
          </div>`;
    const progressMarkup = `<div class="np-progress"><input class="aria-slider np-seek" data-seek type="range" min="0" max="1000" step="1" value="0" aria-label="播放进度"><div class="np-times"><span data-time-current>0:00</span><span data-time-total>0:00</span></div></div>`;
    const controlsMarkup = `<div class="np-controls">
              <button class="ctrl-btn" data-action="toggle-shuffle" title="随机播放" aria-label="随机播放">${ICON('shuffle', 20)}</button>
              <button class="ctrl-btn" data-action="prev" title="上一首" aria-label="上一首">${ICON('skipBack', 25)}</button>
              <button class="ctrl-btn np-play" data-action="toggle-play" data-play-button aria-label="播放" title="播放 / 暂停">${ICON('play', 27)}</button>
              <button class="ctrl-btn" data-action="next" title="下一首" aria-label="下一首">${ICON('skipForward', 25)}</button>
              <button class="ctrl-btn" data-action="cycle-repeat" title="循环模式" aria-label="循环模式">${ICON('repeat', 21)}<span class="repeat-one-badge">1</span></button>
            </div>`;
    const bottomMarkup = `<div class="np-bottom">
              <div class="np-aux">
                ${favoriteButton(track, { current: true })}
                ${S.albumMap.has(U.albumKey(track)) ? `<button class="icon-btn" data-action="open-album" data-album="${escapeAttr(encodeURIComponent(U.albumKey(track)))}" title="查看专辑" aria-label="查看专辑">${ICON('album', 19)}</button>` : ''}
                <button class="icon-btn" data-action="toggle-np-queue" title="播放队列" aria-label="播放队列">${ICON('queue', 19)}</button>
              </div>
              <div class="np-volume"><button class="icon-btn" data-action="toggle-mute" data-volume-icon aria-label="静音" title="静音">${ICON('volume', 17)}</button><input class="aria-slider volume-slider" data-volume type="range" min="0" max="100" step="1" value="${Math.round((P.volume || 0) * 100)}" aria-label="音量"></div>
            </div>`;
    const infoColumn = `<div class="np-info-column">
            <div class="np-kicker">${ICON('sparkles', 13)} 沉浸聆听 · ${esc(q.label)}</div>
            <h2 class="np-track-title">${esc(track.title)}</h2>
            <div class="np-artist-line"><span>${esc(track.artist)}</span><span class="np-dot">·</span><span>${esc(track.album || '未知专辑')}</span>${track.year ? `<span class="np-dot">·</span><span>${track.year}</span>` : ''}</div>
            <div class="np-album-line">${esc(formatSpec(track))}${track.size ? ` · ${fmtBytes(track.size)}` : ''}${track.bitrate && track.lossless ? ` · ${Math.round(track.bitrate / 1000)} kbps` : ''}</div>
            ${progressMarkup}
            ${controlsMarkup}
            ${bottomMarkup}
          </div>`;
    const leftColumn = showLyrics
      ? `<div class="np-left-column">
            ${artColumn}
            <div class="np-side-meta"><div class="np-side-title">${esc(track.title)}</div><div class="np-side-sub">${esc(track.artist)}<span class="dot">·</span>${esc(track.album || '未知专辑')}</div></div>
            <div class="np-side-controls">${progressMarkup}${controlsMarkup}${bottomMarkup}</div>
          </div>`
      : artColumn;
    const rightColumn = showLyrics ? `<div class="np-lyrics-column">${lyricsPanelHtml(lyrics)}</div>` : infoColumn;
    return `<div class="np-backdrop" style="${npPaletteVars(palette, paletteCover)}"><div class="np-glow np-glow-a"></div><div class="np-glow np-glow-b"></div></div><div class="np-shade"></div>
      <div class="np-shell">
        <div class="np-topbar">
          <button class="np-icon-btn" data-action="close-now-playing" aria-label="收起正在播放" title="收起">${ICON('chevronDown', 21)}</button>
          <div class="np-title">正在播放<span>${sourceLabel} · <span data-sound-state>${esc(soundStateLabel())}</span></span></div>
          <div class="np-top-actions">
            <div class="np-view-switch" role="group" aria-label="封面或歌词">
              <button class="np-switch ${S.lyricsOpen ? '' : 'is-active'}" type="button" data-action="show-cover" aria-pressed="${!S.lyricsOpen}">封面</button>
              <button class="np-switch ${S.lyricsOpen ? 'is-active' : ''}" type="button" data-action="show-lyrics" aria-pressed="${S.lyricsOpen}">歌词</button>
            </div>
            <button class="np-icon-btn" data-action="open-sound" aria-label="声音设置" title="声音 · 均衡器与响度平衡">${ICON('sliders', 20)}</button>
            <button class="np-icon-btn" data-action="toggle-np-queue" aria-label="播放队列" title="播放队列">${ICON('queue', 20)}</button>
          </div>
        </div>
        <div class="np-content ${showLyrics ? 'is-lyrics' : 'is-cover'}">
          ${leftColumn}
          ${rightColumn}
        </div>
        ${queuePanel}
      </div>`;
  }

  function renderNowPlaying() {
    const root = $('#now-playing');
    if (!root) return;
    const track = P.getCurrentTrack();
    if (!track) {
      root.innerHTML = '';
      root.classList.remove('is-open', 'queue-open');
      root.setAttribute('aria-hidden', 'true');
      S.expanded = false; S.queueOpen = false;
      return;
    }
    root.innerHTML = nowPlayingHtml(track);
    root.classList.toggle('is-open', S.expanded);
    root.classList.toggle('queue-open', S.queueOpen && S.expanded);
    root.setAttribute('aria-hidden', S.expanded ? 'false' : 'true');
    C.hydrate(root);
    refreshNpPalette(track);
    syncPlayerUI();
  }

  function renderNowPlayingQueue() {
    if (!S.expanded) return;
    const panel = $('.np-queue-panel', $('#now-playing'));
    if (!panel) return;
    panel.innerHTML = nowQueuePanelHtml();
    C.hydrate(panel);
  }

  function renderPlayerBar() {
    const root = $('#player-bar');
    if (!root) return;
    root.innerHTML = playerBarHtml();
    C.hydrate(root);
    syncPlayerUI();
  }

  function syncPlayerUI() {
    if (!P) return;
    const state = P.state;
    const track = P.getCurrentTrack();
    const bar = $('#player-bar'); const np = $('#now-playing');
    if (bar) { bar.classList.toggle('player-loading', state.status === 'loading'); bar.classList.toggle('player-error', state.status === 'error'); }
    if (np) { np.classList.toggle('is-playing', state.status === 'playing' && S.expanded); }
    const iconName = state.status === 'playing' ? 'pause' : 'play';
    for (const button of $$('[data-play-button]')) {
      const size = button.classList.contains('np-play') ? 27 : button.classList.contains('pb-mobile-play') ? 19 : 21;
      button.innerHTML = ICON(iconName, size);
      const label = state.status === 'playing' ? '暂停' : state.status === 'ended' ? '重新播放' : state.status === 'loading' ? '正在缓冲' : '播放';
      button.setAttribute('aria-label', label);
      button.title = state.status === 'error' ? '重试播放' : label;
    }
    for (const el of $$('[data-action="toggle-shuffle"]')) el.classList.toggle('is-active', P.shuffle);
    for (const el of $$('[data-action="cycle-repeat"]')) {
      el.classList.toggle('is-active', P.repeat !== 'off');
      el.classList.toggle('repeat-one', P.repeat === 'one');
      el.title = P.repeat === 'one' ? '单曲循环' : P.repeat === 'all' ? '列表循环' : '顺序播放（播完停止）';
    }
    for (const el of $$('[data-favorite-current]')) {
      const fav = Boolean(track && S.favoriteSet.has(track.id));
      el.classList.toggle('is-favorite', fav);
      el.setAttribute('aria-label', fav ? '取消收藏' : '收藏');
      el.title = fav ? '取消收藏' : '收藏';
    }
    const volume = Math.round((P.volume || 0) * 100);
    for (const slider of $$('[data-volume]')) {
      if (document.activeElement !== slider) slider.value = String(volume);
      slider.style.setProperty('--fill', `${volume}%`);
    }
    for (const el of $$('[data-volume-label]')) el.textContent = `${volume}%`;
    const volumeIcon = P._lastNonZeroVolume || 1;
    for (const el of $$('[data-volume-icon]')) {
      const shown = volume <= 0 ? 'volumeMute' : (volume < 45 ? 'volumeLow' : 'volume');
      el.innerHTML = ICON(shown, el.closest('.np-volume') ? 17 : 18);
      el.title = volume <= 0 ? '取消静音' : '静音';
    }
    if (track) {
      const spec = formatSpec(track) + (state.transcoded ? ' · 实时解码' : '');
      for (const el of $$('[data-spec-label]')) if (el.textContent !== spec) el.textContent = spec;
    }
    syncProgressUI();
    syncSoundBadges();
    document.title = track && ['playing', 'paused', 'loading'].includes(state.status) ? `${track.title} — ${track.artist} · 听屿` : '听屿音乐';
  }

  function syncProgressUI(positionOverride) {
    if (!P) return;
    const state = P.state;
    const track = P.getCurrentTrack();
    const duration = track ? Math.max(Number(state.duration) || 0, (Number(track.durationMs) || 0) / 1000) : 0;
    let position = S.seekDraft !== null ? S.seekDraft : (positionOverride !== undefined ? positionOverride : P.estimatePosition());
    if (!track) position = 0;
    position = clamp(Number(position) || 0, 0, duration || 0);
    const pct = duration > 0 ? clamp(position / duration, 0, 1) * 100 : 0;
    for (const el of $$('[data-progress-fill]')) el.style.width = `${pct.toFixed(2)}%`;
    for (const slider of $$('[data-seek]')) {
      if (S.seekDraft === null) slider.value = String(Math.round(pct * 10));
      slider.style.setProperty('--fill', `${pct.toFixed(2)}%`);
    }
    const currentText = fmtDuration(position); const totalText = fmtDuration(duration);
    for (const el of $$('[data-time-current]')) if (el.textContent !== currentText) el.textContent = currentText;
    for (const el of $$('[data-time-total]')) if (el.textContent !== totalText) el.textContent = totalText;
    syncLyricsUI(position);
  }

  function startProgressLoop() {
    // Update four times a second only while music is playing. The old loop
    // scheduled requestAnimationFrame forever (even paused/idle), which kept
    // the compositor and a full CPU core busy when the app was just sitting open.
    if (progressTimer) window.clearInterval(progressTimer);
    progressTimer = window.setInterval(() => {
      if (!P || P.state.status !== 'playing' || S.seekDraft !== null) return;
      if (document.hidden) return;
      syncProgressUI(P.estimatePosition());
    }, 250);
  }

  function openNowPlaying(openQueue = false) {
    if (!P || !P.getCurrentTrack()) { toast('先选一首音乐开始播放吧。', 'info'); return; }
    S.expanded = true;
    S.queueOpen = Boolean(openQueue);
    clearPlayerAutoHideTimer();
    clearSidebarAutoHideTimer();
    document.body.classList.remove('player-auto-hidden');
    prepareLyrics(P.getCurrentTrack());
    renderNowPlaying();
  }

  function closeNowPlaying() {
    S.expanded = false;
    S.queueOpen = false;
    const root = $('#now-playing');
    if (root) {
      root.classList.remove('is-open', 'queue-open');
      root.setAttribute('aria-hidden', 'true');
    }
    syncPlayerUI();
    if (canAutoHidePlayerBar()) schedulePlayerAutoHide();
    if (canAutoHideSidebar() && !S.sidebarHidden) scheduleSidebarAutoHide();
    maybeAutoOpenUpdate();
  }

  function toggleNowQueue(force) {
    if (!S.expanded) { openNowPlaying(true); return; }
    S.queueOpen = typeof force === 'boolean' ? force : !S.queueOpen;
    renderNowPlayingQueue();
    const root = $('#now-playing'); if (root) root.classList.toggle('queue-open', S.queueOpen);
  }

  /* ------------------------------------------------------------------ */
  /* Toasts, popovers, scan banner                                       */
  /* ------------------------------------------------------------------ */

  function toast(message, type = 'info', duration = 3300) {
    const root = $('#toast-root'); if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.innerHTML = `<span class="toast-icon">${ICON(type === 'success' ? 'check' : type === 'error' ? 'info' : 'info', 16)}</span><span>${esc(message)}</span>`;
    root.appendChild(el);
    while (root.children.length > 4) root.firstElementChild.remove();
    window.setTimeout(() => { el.classList.add('is-leaving'); window.setTimeout(() => el.remove(), 240); }, Math.max(1200, duration));
  }

  function closePopover() {
    if (!S.popover) return;
    S.popover = null;
    const root = $('#popover-root'); if (root) root.innerHTML = '';
  }

  function showPopover({ type, serverId = null, trackId = null, items, anchor, align = 'auto', width = 212 }) {
    const rect = anchor.getBoundingClientRect();
    const estimatedHeight = items.reduce((h, item) => h + (item.sep ? 9 : 36), 10);
    let left;
    if (align === 'right' || rect.left > window.innerWidth * 0.6) left = rect.right - width;
    else left = rect.left;
    left = clamp(left, 8, window.innerWidth - width - 8);
    let top = rect.bottom + 6;
    if (top + estimatedHeight > window.innerHeight - 8) top = Math.max(8, rect.top - estimatedHeight - 6);
    S.popover = { type, serverId, trackId, items, x: left, y: top, width };
    renderPopover();
  }

  function renderPopover() {
    const root = $('#popover-root'); if (!root) return;
    if (!S.popover) { root.innerHTML = ''; return; }
    const p = S.popover;
    if (p.type === 'volume') {
      const volume = Math.round((P?.volume || 0) * 100);
      root.innerHTML = `<div class="popover volume-popover" role="group" aria-label="音量" style="left:${Math.round(p.x)}px;top:${Math.round(p.y)}px;width:${p.width}px"><div class="volume-pop-head"><span>${P?.volume <= 0 ? '已静音' : '音量'}</span><strong data-volume-label>${volume}%</strong></div><input class="aria-slider volume-slider" data-volume type="range" min="0" max="100" step="1" value="${volume}" aria-label="音量" style="--fill:${volume}%"><button class="volume-pop-mute" type="button" data-action="toggle-mute" data-volume-icon title="静音 / 取消静音" aria-label="静音">${ICON('volume', 16)}</button></div>`;
      const slider = root.querySelector('[data-volume]');
      if (slider) slider.style.setProperty('--fill', `${volume}%`);
      return;
    }
    root.innerHTML = `<div class="popover" role="menu" style="left:${Math.round(p.x)}px;top:${Math.round(p.y)}px;width:${p.width}px">${p.items.map((item) => item.sep ? '<div class="popover-sep"></div>' : `<button class="popover-item ${item.danger ? 'danger' : ''}" role="menuitem" data-menu-action="${escapeAttr(item.action)}">${item.icon ? ICON(item.icon, 16) : ''}<span>${esc(item.label)}</span></button>`).join('')}</div>`;
  }

  function openVolumePopover(anchor) {
    if (S.popover?.type === 'volume') { closePopover(); return; }
    const rect = anchor.getBoundingClientRect();
    const width = 232;
    const left = clamp(rect.left + rect.width / 2 - width / 2, 8, window.innerWidth - width - 8);
    let top = rect.top - 86;
    if (top < 8) top = Math.min(window.innerHeight - 110, rect.bottom + 8);
    S.popover = { type: 'volume', x: left, y: top, width, items: [] };
    renderPopover();
  }

  function openServerMenu(serverId, anchor) {
    const server = serverById(serverId); if (!server) return;
    const items = server.protocol === '115'
      ? [{ action: 'server-choose', label: '选择音乐文件夹', icon: 'folderPlus' }, { action: 'server-sync', label: '重新扫描全部', icon: 'refresh' }, { action: 'server-reauth', label: '重新登录 115 网盘', icon: 'link' }, { sep: true }, { action: 'server-remove', label: '移除连接', icon: 'trash', danger: true }]
      : server.protocol === 'fnos'
      ? [{ action: 'server-sync', label: '同步飞牛音乐资料库', icon: 'refresh' }, { action: 'server-edit', label: '编辑连接', icon: 'sliders' }, { sep: true }, { action: 'server-remove', label: '移除连接', icon: 'trash', danger: true }]
      : [{ action: 'server-choose', label: '选择音乐文件夹', icon: 'folderPlus' }, { action: 'server-sync', label: '重新扫描全部', icon: 'refresh' }, { action: 'server-edit', label: '编辑连接', icon: 'sliders' }, { sep: true }, { action: 'server-remove', label: '移除连接', icon: 'trash', danger: true }];
    showPopover({ type: 'server', serverId, items, anchor, width: 210 });
  }

  function openTrackMenu(trackId, anchor) {
    const track = S.tracksById.get(trackId); if (!track) return;
    const items = [
      { action: 'track-play', label: '立即播放', icon: 'play' },
      { action: 'track-next', label: '下一首播放', icon: 'queue' },
      { action: 'track-favorite', label: S.favoriteSet.has(trackId) ? '取消收藏' : '收藏', icon: 'heart' },
    ];
    if (S.albumMap.has(U.albumKey(track))) items.push({ action: 'track-album', label: '查看专辑', icon: 'album' });
    if (S.view === 'queue' || S.expanded) items.push({ sep: true }, { action: 'track-remove', label: '从队列移除', icon: 'x', danger: true });
    showPopover({ type: 'track', trackId, items, anchor, align: 'right', width: 206 });
  }

  function updateScanBanner(event) {
    const banner = $('#scan-banner'); if (!banner) return;
    S.scan = event;
    if (S.scanTimer) { window.clearTimeout(S.scanTimer); S.scanTimer = null; }
    banner.classList.add('is-visible');
    banner.classList.remove('is-error');
    let text = ''; let current = ''; let percent = 0; let indeterminate = false; let iconHtml = `<span class="spinner"></span>`; let showTrack = true;
    if (event.phase === 'discovering') {
      text = `正在发现音乐… 已找到 ${fmtCount(event.found || 0)} 首`;
      current = event.folders ? `已查看 ${fmtCount(event.folders)} 个文件夹` : (event.current && event.current !== '/' ? event.current : '');
      indeterminate = !event.found;
    } else if (event.phase === 'reading') {
      const total = Number(event.total) > 0 ? Number(event.total) : Number(event.found) > 0 ? Number(event.found) : 0;
      const processed = Math.min(Number(event.processed) || 0, total || Number(event.processed) || 0);
      text = event.current === '正在读取飞牛音乐资料库…' || event.total > 0 ? `正在同步音乐资料库… ${fmtCount(event.found || processed)} / ${fmtCount(total || event.found || processed)} 首` : `正在读取音乐信息… ${fmtCount(processed)} / ${fmtCount(total)} 首`;
      current = event.current && event.current !== '正在读取飞牛音乐资料库…' ? event.current.split('/').pop() : '';
      percent = total > 0 ? clamp((processed / total) * 100, 0, 100) : 0;
      indeterminate = total === 0;
    } else if (event.phase === 'covers') {
      text = '正在缓存专辑封面…';
      current = `${fmtCount(event.coversDone || 0)} / ${fmtCount(event.coversTotal || 0)} 张`;
      percent = event.coversTotal > 0 ? clamp((event.coversDone / event.coversTotal) * 100, 0, 100) : 0;
    } else if (event.phase === 'done') {
      text = `同步完成 · 新增 ${fmtCount(event.added || 0)} 首 · 更新 ${fmtCount(event.updated || 0)} 首${event.removed ? ` · 移除 ${fmtCount(event.removed)} 首` : ''}`;
      current = `共 ${fmtCount(event.total || 0)} 首`;
      percent = 100; iconHtml = `<span style="color:var(--success)">${ICON('check', 17)}</span>`; showTrack = false;
      S.scanTimer = window.setTimeout(() => { banner.classList.remove('is-visible'); S.scan = null; }, 4200);
    } else if (event.phase === 'error') {
      text = `同步失败：${event.message || '未知错误'}`;
      banner.classList.add('is-error'); iconHtml = ICON('info', 17); showTrack = false; showTrack = false;
      S.scanTimer = window.setTimeout(() => { banner.classList.remove('is-visible'); S.scan = null; }, 7000);
    }
    banner.innerHTML = `${iconHtml}<span class="scan-text">${esc(text)}</span>${current ? `<span class="scan-current">${esc(current)}</span>` : ''}${showTrack ? `<div class="scan-track ${indeterminate ? 'indeterminate' : ''}"><i style="width:${percent.toFixed(1)}%"></i></div>` : ''}`;
  }

  /* ------------------------------------------------------------------ */
  /* Sound: equalizer, loudness balance, seamless playback               */
  /* ------------------------------------------------------------------ */

  function persistSoundSettings() {
    try { localStorage.setItem(SOUND_STORAGE_KEY, JSON.stringify(S.sound)); } catch { /* best effort */ }
  }

  function applySoundSettings({ persist = false } = {}) {
    S.sound = AudioCore.normalizeSoundSettings(S.sound);
    if (persist) persistSoundSettings();
    if (P?.setSoundSettings) P.setSoundSettings(S.sound);
    syncSoundBadges();
  }

  function signedDb(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '0.0';
    const rounded = Math.round(n * 10) / 10;
    return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}`;
  }

  function soundStateLabel() {
    const bits = [];
    if (S.sound.eq.enabled) bits.push('均衡器');
    if (S.sound.loudness.mode === 'track') bits.push('音轨响度');
    else if (S.sound.loudness.mode === 'album') bits.push('专辑响度');
    return bits.length ? bits.join(' · ') : '原声播放';
  }

  function syncSoundBadges() {
    if (!S.sound) return;
    const active = Boolean(S.sound.eq.enabled || S.sound.loudness.mode !== 'off');
    for (const button of $$('[data-action="open-sound"]')) {
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-label', active ? `声音设置，当前${soundStateLabel()}` : '声音设置，当前原声');
      button.title = active ? `声音：${soundStateLabel()}` : '声音 · 均衡器与响度平衡';
    }
    for (const el of $$('[data-sound-state]')) el.textContent = soundStateLabel();
    const configured = Boolean(S.sound.eq.enabled || S.sound.loudness.mode !== 'off');
    for (const el of $$('[data-sound-nav-badge]')) el.textContent = configured ? '已调整' : '原声';
  }

  function normalizeLoudnessState(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const asCount = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0);
    return {
      entries: src.entries && typeof src.entries === 'object' ? src.entries : {},
      scanning: Boolean(src.scanning),
      progress: src.progress && typeof src.progress === 'object' ? src.progress : null,
      error: typeof src.error === 'string' && src.error ? src.error : null,
      totalTracks: asCount(src.totalTracks),
      completeTracks: asCount(src.completeTracks),
      totalAlbums: asCount(src.totalAlbums),
      completeAlbums: asCount(src.completeAlbums),
      targetLufs: Number.isFinite(Number(src.targetLufs)) ? Number(src.targetLufs) : AudioCore.LOUDNESS_TARGET_LUFS,
    };
  }

  function applyLoudnessProgress(raw) {
    if (!raw || typeof raw !== 'object') return;
    const src = raw;
    const asCount = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0);
    S.loudness = {
      ...S.loudness,
      scanning: Boolean(src.scanning),
      progress: src.progress && typeof src.progress === 'object' ? src.progress : null,
      error: typeof src.error === 'string' && src.error ? src.error : null,
      totalTracks: asCount(src.totalTracks), completeTracks: asCount(src.completeTracks),
      totalAlbums: asCount(src.totalAlbums), completeAlbums: asCount(src.completeAlbums),
    };
    refreshSoundModalDynamic();
  }

  function applyLoudnessFull(raw) {
    const next = normalizeLoudnessState(raw);
    S.loudness = next;
    if (P?.setGainTable) P.setGainTable(S.loudness.entries);
    refreshSoundModalDynamic();
  }

  async function refreshLoudnessFromHost() {
    try {
      const state = await H.invoke('loudness.state');
      if (state) applyLoudnessFull(state);
      // A library scan may add new tracks. Let the auto-analysis run once for
      // the newly missing items, without looping after a user cancellation.
      if (loudnessNeedsAnalysis() && !S.loudness.scanning) S.loudnessAutoScanTried = false;
      maybeAutoLoudnessScan();
    } catch { /* an older host without loudness features simply keeps the panel empty */ }
  }

  function loudnessMissingCount(mode = S.sound.loudness.mode) {
    if (mode === 'track') return Math.max(0, S.loudness.totalTracks - S.loudness.completeTracks);
    if (mode === 'album') return Math.max(0, S.loudness.totalAlbums - S.loudness.completeAlbums);
    return Math.max(
      Math.max(0, S.loudness.totalTracks - S.loudness.completeTracks),
      Math.max(0, S.loudness.totalAlbums - S.loudness.completeAlbums),
    );
  }

  function loudnessNeedsAnalysis() {
    const mode = S.sound.loudness.mode;
    if (mode === 'track') return S.loudness.completeTracks < S.loudness.totalTracks;
    if (mode === 'album') return S.loudness.completeAlbums < S.loudness.totalAlbums;
    return false;
  }

  async function startLoudnessScan(force = false) {
    if (S.platform !== 'desktop' || !S.capabilities.soundEffects) return;
    if (S.loudness.scanning) return;
    S.loudnessAutoScanTried = true;
    try {
      const result = await H.invoke('loudness.scan', { force: Boolean(force) });
      if (result?.state) applyLoudnessProgress(result.state);
    } catch (error) {
      S.loudness.error = error.message || '响度分析启动失败。';
      refreshSoundModalDynamic();
      toast(S.loudness.error, 'error', 4200);
    }
  }

  async function cancelLoudnessScan() {
    try { await H.invoke('loudness.cancel'); }
    catch (error) { toast(error.message || '没能停止响度分析。', 'error', 3600); }
  }

  function maybeAutoLoudnessScan() {
    if (S.sound.loudness.mode === 'off' || S.loudness.scanning || S.loudnessAutoScanTried) return;
    if (!loudnessNeedsAnalysis()) return;
    if (S.platform !== 'desktop' || !S.capabilities.soundEffects) return;
    S.loudnessAutoScanTried = true;
    startLoudnessScan(false);
  }

  function loudnessCurrentText() {
    const track = P?.getCurrentTrack?.();
    const mode = S.sound.loudness.mode;
    if (!track) return '播放歌曲后，这里会显示当前实际应用的增益。';
    if (mode === 'off') return '当前：关闭，不改变歌曲响度。';
    const entry = S.loudness.entries[track.id];
    const rg = AudioCore.replayGainFor(entry, mode);
    if (!rg.applied) return '当前曲目还没有响度数据，暂不调整。';
    const basis = rg.modeUsed === 'album'
      ? (rg.fallback ? '专辑数据缺失，暂用音轨' : '专辑')
      : '音轨';
    const lufs = rg.modeUsed === 'album' ? entry.albumLufs : entry.trackLufs;
    let text = `当前曲目：${basis}增益 ${signedDb(rg.requestedDb)} dB`;
    if (Number.isFinite(Number(lufs))) text += ` · ${Number(lufs).toFixed(1)} LUFS`;
    if (rg.limited) text += ` · 按峰值保护限制为 ${signedDb(rg.gainDb)} dB，避免削波`;
    return `${text}。`;
  }

  function loudnessStatusHtml() {
    const ls = S.loudness || {};
    if (!ls.totalTracks) {
      return `<div class="ld-empty">${ICON('info', 15)}<span>资料库里还没有可分析的歌曲。添加音乐来源后即可使用响度平衡。</span></div>`;
    }
    const scanning = Boolean(ls.scanning);
    const p = ls.progress || {};
    const total = Number(p.total) || 0;
    const processed = Number(p.processed) || 0;
    const percent = total > 0 ? clamp((processed / total) * 100, 0, 100) : 0;
    const mode = S.sound.loudness.mode;
    const missing = loudnessMissingCount(mode);
    const stats = `<div class="ld-stats"><span>${ICON('music', 14)} 已分析 <strong>${fmtCount(ls.completeTracks || 0)}</strong> / ${fmtCount(ls.totalTracks || 0)} 首</span><span>${ICON('album', 14)} 专辑 <strong>${fmtCount(ls.completeAlbums || 0)}</strong> / ${fmtCount(ls.totalAlbums || 0)}</span></div>`;
    let body = '';
    if (scanning) {
      const phase = p.phase === 'album' ? '正在分析专辑响度' : '正在逐首分析响度';
      body = `<div class="ld-progress-head"><span class="spinner"></span><span class="ld-progress-label">${esc(phase)} · <span data-ld-current>${esc(p.current || '正在准备…')}</span></span><span class="ld-percent">${total ? `${Math.round(percent)}%` : ''}</span></div>
        <div class="ld-progress ${total ? '' : 'is-indeterminate'}"><i style="width:${percent.toFixed(1)}%"></i></div>
        <div class="ld-actions"><span class="ld-footnote">只在本机读取并缓存测量结果，不修改原始文件。</span><button class="btn small" type="button" data-action="loudness-cancel">停止分析</button></div>`;
    } else {
      const error = ls.error ? `<div class="ld-error">${ICON('info', 14)}<span>${esc(ls.error)}</span></div>` : '';
      const missingLine = mode !== 'off' && missing > 0
        ? `<div class="ld-hint">${ICON('sparkles', 14)}<span>还缺 ${fmtCount(missing)} 项${mode === 'album' ? '专辑' : '音轨'}响度数据。分析完成后会立即生效。</span></div>` : '';
      const scanButtons = missing > 0
        ? `<button class="btn small accent" type="button" data-action="loudness-scan" data-force="0">${ICON('sparkles', 14)} <span>分析缺失曲目</span></button>`
        : '';
      body = `${error}${missingLine}<div class="ld-actions">${scanButtons}<button class="btn small" type="button" data-action="loudness-scan" data-force="1">${ICON('refresh', 14)} <span>全部重新分析</span></button></div>`;
    }
    return `${stats}${body}`;
  }

  function eqValueText(value) {
    const n = Number(value) || 0;
    return `${n > 0 ? '+' : ''}${n === 0 ? '0' : n.toFixed(1)}`;
  }

  function loudnessModeButton(mode, title, description) {
    const active = S.sound.loudness.mode === mode;
    return `<button class="ld-mode ${active ? 'is-active' : ''}" type="button" data-action="loudness-mode" data-mode="${mode}" aria-pressed="${active}"><span class="ld-mode-title">${title}</span><span class="ld-mode-desc">${description}</span></button>`;
  }

  function soundModalHtml() {
    const eq = S.sound.eq;
    const spectrum = AudioCore.EQ_PRESETS;
    const presetButtons = Object.entries(spectrum).map(([id, preset]) => `<button class="eq-preset ${eq.preset === id ? 'is-active' : ''}" type="button" data-action="eq-preset" data-preset="${id}" aria-pressed="${eq.preset === id}">${esc(preset.label)}</button>`).join('');
    const currentPreset = eq.preset === 'custom' ? '<span class="eq-preset eq-preset-current">自定义</span>' : '';
    const bands = AudioCore.EQ_BANDS.map((band, index) => {
      const value = Number(eq.gains[index]) || 0;
      const fill = ((value - AudioCore.EQ_MIN_DB) / (AudioCore.EQ_MAX_DB - AudioCore.EQ_MIN_DB)) * 100;
      return `<div class="eq-band">
        <span class="eq-band-value" data-eq-value="${index}">${eqValueText(value)}</span>
        <div class="eq-band-track"><input class="eq-slider" data-eq-band="${index}" type="range" min="${AudioCore.EQ_MIN_DB}" max="${AudioCore.EQ_MAX_DB}" step="0.5" value="${value}" aria-label="${band.hz} Hz 增益" style="--fill:${fill}%" ${eq.enabled ? '' : 'disabled'}></div>
        <span class="eq-band-label">${band.label}<small>Hz</small></span>
      </div>`;
    }).join('');
    const trim = AudioCore.eqTrimDb(eq);
    const headroom = AudioCore.eqHeadroomDb(eq);
    const current = loudnessCurrentText();
    const seamless = S.sound.gapless;
    return `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal sound-modal" role="dialog" aria-modal="true" aria-labelledby="sound-title">
      <div class="modal-head">
        <div class="modal-head-main"><div class="modal-eyebrow">SOUND · 声音</div><h2 class="modal-title" id="sound-title">把声音调成你喜欢的样子</h2><p class="modal-desc">均衡器和响度平衡都只在这台电脑上即时处理；不改动 NAS、网盘或本地原始音乐文件。</p></div>
        <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="关闭" title="关闭">${ICON('x', 20)}</button>
      </div>
      <div class="sound-sections">
        <section class="sound-section ${eq.enabled ? 'is-on' : ''}" aria-labelledby="sound-eq-title">
          <div class="sound-section-head">
            <div><div class="sound-section-kicker">01 · 均衡器</div><h3 id="sound-eq-title">十段，调出你的口味</h3></div>
            <button class="sound-switch ${eq.enabled ? 'is-on' : ''}" type="button" data-action="eq-toggle" role="switch" aria-checked="${eq.enabled}" aria-label="均衡器开关" title="${eq.enabled ? '关闭均衡器' : '开启均衡器'}"><span></span></button>
          </div>
          <p class="sound-note">从 31 Hz 到 16 kHz，按喜好提亮或收敛。关闭时音频不经过均衡滤波器；开启后自动余量会抵消正增益，避免轻易削波。</p>
          <div class="eq-presets" role="group" aria-label="均衡器预设">${presetButtons}${currentPreset}</div>
          <div class="eq-bands ${eq.enabled ? '' : 'is-muted'}" role="group" aria-label="十段均衡器">${bands}</div>
          <div class="eq-footer">
            <label class="eq-preamp"><span>前级</span><input class="aria-slider" data-eq-preamp type="range" min="${AudioCore.PREAMP_MIN_DB}" max="0" step="0.5" value="${eq.preampDb}" aria-label="均衡器前级" style="--fill:${((eq.preampDb - AudioCore.PREAMP_MIN_DB) / -AudioCore.PREAMP_MIN_DB) * 100}%" ${eq.enabled ? '' : 'disabled'}><span data-eq-preamp-value>${signedDb(eq.preampDb)} dB</span></label>
            <label class="eq-check"><input type="checkbox" id="eq-headroom" ${eq.autoHeadroom ? 'checked' : ''}><span>自动余量</span></label>
            <span class="eq-summary" data-eq-summary>${eq.enabled ? `当前处理 ${signedDb(trim)} dB（含余量 ${signedDb(headroom)} dB）` : '原声直通：不启用滤波器'}</span>
            <button class="btn small ghost" type="button" data-action="eq-reset" title="关闭均衡器并恢复平直">恢复平直</button>
          </div>
        </section>
        <section class="sound-section" aria-labelledby="sound-loudness-title">
          <div class="sound-section-head">
            <div><div class="sound-section-kicker">02 · 响度平衡</div><h3 id="sound-loudness-title">让每首歌听起来一样从容</h3></div>
            <span class="sound-tech-pill">ReplayGain · EBU R128</span>
          </div>
          <p class="sound-note">参考 ${signedDb(AudioCore.LOUDNESS_TARGET_LUFS)} LUFS 分析并缓存增益与峰值。它平衡的是“响度”，不是提升解析力：安静的歌不必开大音量，过响的母带也不会更炸；已知峰值超过满刻度时会自动降低增益避免削波。</p>
          <div class="ld-modes" role="group" aria-label="响度平衡模式">
            ${loudnessModeButton('off', '关闭', '保留原曲响度')}
            ${loudnessModeButton('track', '音轨', '每首歌更一致')}
            ${loudnessModeButton('album', '专辑', '保留专辑动态')}
          </div>
          <div class="ld-current" data-loudness-current>${esc(current)}</div>
          <div class="ld-status" id="loudness-status" aria-live="polite">${loudnessStatusHtml()}</div>
        </section>
        <section class="sound-section sound-section-compact" aria-labelledby="sound-seamless-title">
          <div class="sound-section-head">
            <div><div class="sound-section-kicker">03 · 无缝播放</div><h3 id="sound-seamless-title">上一首的最后一帧，接着下一首的第一帧</h3></div>
            <button class="sound-switch ${seamless ? 'is-on' : ''}" type="button" data-action="gapless-toggle" role="switch" aria-checked="${seamless}" aria-label="无缝播放开关" title="${seamless ? '关闭无缝播放' : '开启无缝播放'}"><span></span></button>
          </div>
          <p class="sound-note">已提前解码下一首，并在当前曲目结束的同一音频时钟位置直接排程下一首，不再等 <code>ended</code> 后重新加载。支持 Chromium 可直接解码、时长不超过 10 分钟且文件不超过 300 MB 的 FLAC、WAV、MP3、AAC、Ogg、Opus；超长混音与 APE、ALAC、DSD 等转码格式仍走流式播放，不会假称无缝。</p>
        </section>
      </div>
      <div class="modal-foot"><span class="foot-note">设置立即生效并保存在本机。均衡器和响度处理只影响播放，不会写入音频标签。</span><button class="btn accent" type="button" data-action="close-modal">完成</button></div>
    </div></div>`;
  }

  function refreshSoundModalDynamic() {
    if (S.modal?.type !== 'sound') return;
    const status = document.getElementById('loudness-status');
    if (status) status.innerHTML = loudnessStatusHtml();
    const cur = document.querySelector('[data-loudness-current]');
    if (cur) cur.textContent = loudnessCurrentText();
    const summary = document.querySelector('[data-eq-summary]');
    if (summary) summary.textContent = S.sound.eq.enabled ? `当前处理 ${signedDb(AudioCore.eqTrimDb(S.sound.eq))} dB（含余量 ${signedDb(AudioCore.eqHeadroomDb(S.sound.eq))} dB）` : '原声直通：不启用滤波器';
    const preampValue = document.querySelector('[data-eq-preamp-value]');
    if (preampValue) preampValue.textContent = `${signedDb(S.sound.eq.preampDb)} dB`;
    const preampInput = document.querySelector('[data-eq-preamp]');
    if (preampInput) preampInput.style.setProperty('--fill', `${((S.sound.eq.preampDb - AudioCore.PREAMP_MIN_DB) / -AudioCore.PREAMP_MIN_DB) * 100}%`);
    for (const value of document.querySelectorAll('[data-eq-value]')) {
      const i = Number(value.dataset.eqValue);
      const v = S.sound.eq.gains[i] ?? 0;
      value.textContent = eqValueText(v);
    }
  }

  // Re-render only the scrolling content of the sound panel. The header, X and
  // footer stay mounted, and the inner scroll position is restored in the same
  // frame, so toggling the equalizer or switching 音轨 / 专辑 never makes the
  // secondary panel jump back to the top.
  function refreshSoundModalState() {
    if (S.modal?.type !== 'sound') return;
    const host = $('.sound-modal .sound-sections');
    if (!host) { renderModal(); return; }
    const scrollTop = host.scrollTop;
    const active = document.activeElement;
    let focusSelector = '';
    if (active && host.contains(active) && active.dataset?.action) {
      const action = active.dataset.action;
      if (action === 'loudness-mode') focusSelector = `[data-action="loudness-mode"][data-mode="${active.dataset.mode}"]`;
      else if (action === 'eq-preset') focusSelector = `[data-action="eq-preset"][data-preset="${active.dataset.preset}"]`;
      else focusSelector = `[data-action="${action}"]`;
    }
    const template = document.createElement('template');
    template.innerHTML = soundModalHtml();
    const fresh = template.content.querySelector('.sound-sections');
    if (!fresh) return;
    host.replaceChildren(...Array.from(fresh.childNodes));
    host.scrollTop = scrollTop;
    if (focusSelector) host.querySelector(focusSelector)?.focus({ preventScroll: true });
    refreshSoundModalDynamic();
  }

  async function openSoundModal() {
    closePopover();
    S.modal = { type: 'sound' };
    renderModal();
    if (S.platform === 'desktop' && S.capabilities.soundEffects) {
      try { applyLoudnessFull(await H.invoke('loudness.state')); } catch { /* keep the bootstrap copy */ }
      maybeAutoLoudnessScan();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Modal rendering                                                     */
  /* ------------------------------------------------------------------ */

  function closeModal() {
    if (!S.modal) return;
    if (S.modal.type === 'metadata' && S.modal.stage === 'scanning') return;
    const closing = S.modal;
    if (closing.type === 'sound') persistSoundSettings();
    if (closing.type === 'netdisk' && closing.sessionId) {
      H.invoke('netdisk.115.cancel', { sessionId: closing.sessionId }).catch(() => {});
    }
    S.modal = null;
    const root = $('#modal-root'); if (root) root.innerHTML = '';
    document.body.classList.remove('modal-open');
    // Closing any dialog should simply close it. Re-checking an auto-update
    // prompt here could immediately replace the sound panel with another
    // modal, which made its X look unresponsive.
  }

  function renderModal() {
    const root = $('#modal-root'); if (!root) return;
    if (!S.modal) { root.innerHTML = ''; document.body.classList.remove('modal-open'); return; }
    document.body.classList.add('modal-open');
    if (S.modal.type === 'server') root.innerHTML = serverModalHtml();
    else if (S.modal.type === 'folder') root.innerHTML = folderModalHtml();
    else if (S.modal.type === 'confirm') root.innerHTML = confirmModalHtml();
    else if (S.modal.type === 'update') root.innerHTML = updateModalHtml();
    else if (S.modal.type === 'metadata') root.innerHTML = metadataModalHtml();
    else if (S.modal.type === 'netdisk') root.innerHTML = netdiskModalHtml();
    else if (S.modal.type === 'source-manager') root.innerHTML = sourceManagerModalHtml();
    else if (S.modal.type === 'sound') root.innerHTML = soundModalHtml();
    else if (S.modal.type === 'poster-library') {
      root.innerHTML = posterLibraryModalHtml();
      syncPosterLibraryPreview();
    }
    else root.innerHTML = '';
  }

  function sourceTab(protocol, label, iconName, badge, activeProtocol) {
    return `<button class="source-tab ${activeProtocol === protocol ? 'is-active' : ''}" data-action="protocol-tab" data-protocol="${protocol}" role="tab" aria-selected="${activeProtocol === protocol}">${ICON(iconName, 17)}<span>${label}</span>${badge ? `<span class="tab-badge">${badge}</span>` : ''}</button>`;
  }

  function inputField(label, field, value, { type = 'text', placeholder = '', hint = '', optional = false, autocomplete = 'off', inputmode = '' } = {}) {
    return `<div class="field"><label for="field-${field}">${esc(label)}${optional ? '<span class="optional">可选</span>' : ''}</label><input class="input" id="field-${field}" data-field="${field}" type="${type}" value="${escapeAttr(value)}" placeholder="${escapeAttr(placeholder)}" autocomplete="${autocomplete}" ${inputmode ? `inputmode="${inputmode}"` : ''} spellcheck="false">${hint ? `<span class="field-hint">${esc(hint)}</span>` : ''}</div>`;
  }

  function discoveryBlock(m) {
    let result = '';
    if (m.discovering) result = `<div class="field-hint" style="margin-top:8px">正在扫描局域网里的 NAS，通常需要几秒钟…</div>`;
    else if (Array.isArray(m.devices)) {
      if (m.discoveryError) result = `<div class="form-status is-visible error" style="margin-top:8px">${ICON('info', 15)}<span>${esc(m.discoveryError)}</span></div>`;
      else if (!m.devices.length) result = `<div class="field-hint" style="margin-top:8px">没有发现设备。请确认 NAS 与这台设备在同一局域网，或者手动填写地址。</div>`;
      else result = `<div class="device-chips">${m.devices.map((device, index) => {
        const labels = [device.fnos ? '飞牛音乐' : '', device.smb ? 'SMB' : '', device.webdav ? 'WebDAV' : ''].filter(Boolean).join(' / ');
        return `<button class="device-chip" data-action="use-device" data-index="${index}"><span class="device-chip-icon">${ICON(device.fnos ? 'wave' : device.smb ? 'server' : 'link', 15)}</span><span class="device-chip-main"><span class="device-chip-name" style="display:block">${device.fnos ? '飞牛 fnOS' : '局域网 NAS'} · ${esc(device.host)}</span><span class="device-chip-sub" style="display:block">${esc(labels)}${device.fnos ? ' · 推荐直连' : ''}</span></span>${ICON('chevronRight', 15)}</button>`;
      }).join('')}</div>`;
    }
    return `<div class="discovery-area"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><span class="field-hint">不知道 IP？让听屿搜一下同一个局域网。</span><button class="btn small ghost" type="button" data-action="modal-discover" ${m.discovering ? 'disabled' : ''}>${m.discovering ? '<span class="spinner" style="width:13px;height:13px"></span> 搜索中…' : `${ICON('wifi', 14)} 搜索局域网`}</button></div>${result}</div>`;
  }

  function serverFormFields(m) {
    const d = m.draft;
    const editing = Boolean(m.editingId);
    const remote = d.accessType === 'remote';
    const passPlaceholder = editing && m.editingHasPassword ? '留空则沿用已保存的密码' : (d.protocol === 'fnos' ? '飞牛 OS 登录密码' : '密码');
    if (d.protocol === 'fnos') {
      const placeholder = remote ? 'https://你的域名或远程访问地址' : 'http://192.168.1.3:5666';
      const hint = remote
        ? '填写在外网可访问的 HTTPS 地址（需能访问 /music/api/v1 与音频流）。推荐 VPN、飞牛远程访问或反向代理。'
        : '填写飞牛 OS 的内网地址。默认是 http://NAS地址:5666，不是 5667 HTTPS 端口。';
      return `<div class="form-grid">
        ${inputField('显示名称', 'name', d.name, { optional: true, placeholder: '例如：客厅飞牛 NAS' })}
        ${inputField(remote ? '飞牛远程地址' : '飞牛 OS 地址', 'url', d.url, { placeholder, inputmode: 'url', hint })}
        <div class="field-row">${inputField('用户名', 'username', d.username, { placeholder: '飞牛 OS 账号' })}${inputField('密码', 'password', '', { type: 'password', placeholder: passPlaceholder })}</div>
      </div>
      <div class="form-note">${ICON(remote ? 'link' : 'sparkles', 15)}<span>${remote ? '外出时使用远程地址。请确认已开启 HTTPS、DDNS／反向代理或 VPN，并确认飞牛音乐服务可被外部访问；无需修改音频格式。' : '直接使用你现有的飞牛音乐资料库，不必再配置共享目录。听屿会读取歌曲、专辑、封面与无损规格，并播放 NAS 上的原始音频流。'}</span></div>
      ${remote ? '' : discoveryBlock(m)}`;
    }
    if (d.protocol === 'smb') {
      const advanced = m.showAdvanced ? `<div class="field-row"><div class="field"><label for="field-port">端口</label><input class="input" id="field-port" data-field="port" type="number" min="1" max="65535" value="${escapeAttr(d.port || '445')}"></div>${inputField('域', 'domain', d.domain, { optional: true, placeholder: '本地账号一般留空' })}</div>` : '';
      return `<div class="form-grid">
        ${inputField('显示名称', 'name', d.name, { optional: true, placeholder: '例如：飞牛音乐盘' })}
        ${inputField(remote ? 'NAS 远程地址（VPN）' : 'NAS 地址', 'host', d.host, { placeholder: remote ? '100.x.x.x 或 VPN 内网 IP' : '192.168.1.3', hint: remote ? '不要直接暴露 SMB 到公网。请先连接 Tailscale / ZeroTier / WireGuard，再填写 NAS 的 VPN 地址。' : '填写局域网 IP 或主机名，不需要加 smb://。' })}
        ${inputField('共享文件夹', 'share', d.share, { placeholder: 'music', hint: '在飞牛 OS 的「文件共享」里开启 SMB，并填写共享名称，例如 music。' })}
        <div class="field-row">${inputField('用户名', 'username', d.username, { placeholder: 'SMB 账号，可留空' })}${inputField('密码', 'password', '', { type: 'password', placeholder: passPlaceholder })}</div>
      </div>
      <div class="form-actions-row"><button class="text-link-btn" type="button" data-action="toggle-advanced">${ICON(m.showAdvanced ? 'chevronUp' : 'chevronDown', 14)} ${m.showAdvanced ? '收起高级选项' : '端口、域等高级选项'}</button><span class="field-hint">仅读取共享中的音频文件</span></div>
      ${m.showAdvanced ? `<div style="margin-top:10px">${advanced}</div>` : ''}
      <div class="form-note">${ICON(remote ? 'info' : 'info', 15)}<span>${remote ? '安全提示：不要在路由器上直接开放 445 端口。使用 VPN 组网后，在外也能像在家一样访问 SMB。' : '支持 SMB2 / SMB3。无需在电脑或手机上安装任何驱动，也无需把音乐下载到本地。'}</span></div>
      ${remote ? '' : discoveryBlock(m)}`;
    }
    if (d.protocol === 'webdav') {
      const placeholder = remote ? 'https://nas.example.com/music/' : 'http://192.168.1.3:5005/music/';
      const hint = remote
        ? '填写在外网可通过 HTTPS 访问的完整 WebDAV 地址；可通过 DDNS + 反向代理或 VPN 提供。'
        : '填写包含音乐目录的完整地址，例如 http://NAS:5005/music/。';
      return `<div class="form-grid">
        ${inputField('显示名称', 'name', d.name, { optional: true, placeholder: '例如：我的音乐库' })}
        ${inputField(remote ? 'WebDAV 远程地址' : 'WebDAV 地址', 'url', d.url, { placeholder, inputmode: 'url', hint })}
        <div class="field-row">${inputField('用户名', 'username', d.username, { placeholder: 'WebDAV 账号' })}${inputField('密码', 'password', '', { type: 'password', placeholder: passPlaceholder })}</div>
      </div>
      <div class="form-note">${ICON('link', 15)}<span>${remote ? '外出使用建议 HTTPS 并设置强密码；不要将未加密的 WebDAV 端口直接暴露到公网。' : '支持飞牛 OS、群晖、Nextcloud、AList 等标准 WebDAV 服务。若使用 HTTPS 且是自签名证书，建议改用局域网 HTTP 地址。'}</span></div>
      ${remote ? '' : discoveryBlock(m)}`;
    }
    return '';
  }

  function serverModalHtml() {
    const m = S.modal;
    const editing = Boolean(m.editingId);
    const tabs = `${sourceTab('fnos', '飞牛音乐', 'wave', '推荐', m.draft.protocol)}${sourceTab('smb', 'SMB 共享', 'folder', '', m.draft.protocol)}${sourceTab('webdav', 'WebDAV', 'link', '', m.draft.protocol)}`;
    const status = m.status ? `<div class="form-status is-visible ${m.status.kind === 'loading' ? 'info' : m.status.kind}" id="form-status">${m.status.kind === 'loading' ? '<span class="spinner"></span>' : ICON(m.status.kind === 'error' ? 'info' : 'check', 15)}<span>${esc(m.status.text)}</span></div>` : `<div class="form-status" id="form-status"></div>`;
    const submitLabel = editing ? '测试并保存' : '测试并继续';
    const accessSwitch = `<div class="access-switch" role="group" aria-label="访问场景"><button class="access-pill ${m.draft.accessType === 'remote' ? '' : 'is-active'}" type="button" data-action="access-tab" data-access="lan">${ICON('wifi', 14)} 局域网</button><button class="access-pill ${m.draft.accessType === 'remote' ? 'is-active' : ''}" type="button" data-action="access-tab" data-access="remote">${ICON('link', 14)} 远程访问 · 外出</button></div>`;
    return `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal add-server-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-head"><div class="modal-head-main"><div class="modal-eyebrow">${editing ? '编辑 NAS 来源' : '添加 NAS 音乐'}</div><h2 class="modal-title" id="modal-title">${editing ? '更新 NAS 连接' : '添加 NAS 音乐'}</h2><p class="modal-desc">${editing ? '修改地址或账号后，先测试连接，再保存修改。' : '选择音乐所在的 NAS 服务。飞牛 OS 用户请直接选「飞牛音乐」，也支持 SMB 共享与 WebDAV。'}</p></div><button class="icon-btn modal-close" data-action="close-modal" aria-label="关闭" title="关闭">${ICON('x', 19)}</button></div>
      ${accessSwitch}
      <div class="source-tabs" role="tablist" aria-label="连接方式">${tabs}</div>
      <div id="server-form-area">${serverFormFields(m)}</div>
      ${status}
      <div class="modal-foot"><span class="foot-note">连接信息只保存在这台设备的应用数据中，不会上传到任何云端。</span><button class="btn secondary" type="button" data-action="close-modal">取消</button><button class="btn accent" type="button" id="server-submit" data-action="server-submit" ${m.busy ? 'disabled' : ''}>${m.busy ? '<span class="spinner"></span> 正在验证…' : escapeAttr(submitLabel)}</button></div>
    </div></div>`;
  }

  function folderModalHtml() {
    const m = S.modal;
    const server = m.server;
    const path = m.path || '/';
    const segments = path.split('/').filter(Boolean);
    let accumulated = '';
    const crumbs = [`<button class="breadcrumb-btn ${path === '/' ? 'current' : ''}" data-action="folder-go" data-path="/">${ICON(PROTOCOL_ICON[server.protocol] || 'folder', 14)} ${esc(server.name)}</button>`];
    for (const segment of segments) {
      accumulated += '/' + segment;
      crumbs.push(`<span class="breadcrumb-sep">${ICON('chevronRight', 12)}</span>`);
      crumbs.push(`<button class="breadcrumb-btn ${accumulated === path ? 'current' : ''}" data-action="folder-go" data-path="${escapeAttr(accumulated)}">${esc(segment)}</button>`);
    }
    let body = '';
    if (m.loading) body = `<div class="folder-message"><span class="spinner"></span><span>正在读取文件夹…</span></div>`;
    else if (m.error) body = `<div class="folder-message error">${ICON('info', 24)}<span>${esc(m.error)}</span><button class="btn small" data-action="folder-refresh">${ICON('refresh', 14)} 重试</button></div>`;
    else if (m.data) {
      const rows = [];
      if (m.data.parent && m.data.parent !== path) rows.push(`<button class="folder-row" data-action="folder-open" data-path="${escapeAttr(m.data.parent)}">${ICON('arrowUp', 18, 'folder-icon')}<span class="folder-name">返回上一级</span></button>`);
      for (const folder of m.data.folders || []) rows.push(`<button class="folder-row" data-action="folder-open" data-path="${escapeAttr(folder.path)}">${ICON('folder', 19, 'folder-icon')}<span class="folder-name">${esc(folder.name)}</span><span class="folder-size">文件夹</span>${ICON('chevronRight', 15, 'folder-chevron')}</button>`);
      for (const file of m.data.files || []) rows.push(`<div class="folder-row file">${ICON('music', 17, 'folder-icon')}<span class="folder-name">${esc(file.name)}</span><span class="folder-size">${fmtBytes(file.size)}</span></div>`);
      body = rows.length ? rows.join('') : `<div class="folder-message">${ICON('folder', 30)}<span>这个文件夹是空的。<br>可以返回上一级，或者直接扫描当前文件夹试试。</span></div>`;
    }
    const fileCount = m.data?.files?.length || 0;
    return `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal wide folder-modal" role="dialog" aria-modal="true" aria-labelledby="folder-modal-title">
      <div class="modal-head"><div class="modal-head-main"><div class="modal-eyebrow">${esc(PROTOCOL_LABEL[server.protocol] || 'NAS')} · ${esc(server.name)}</div><h2 class="modal-title" id="folder-modal-title">选择音乐文件夹</h2></div><button class="icon-btn modal-close" data-action="close-modal" aria-label="关闭" title="关闭">${ICON('x', 19)}</button></div>
      <div class="folder-topline"><div class="breadcrumbs" aria-label="当前路径">${crumbs.join('')}</div><div class="folder-actions-top"><button class="icon-btn small" data-action="folder-refresh" title="刷新文件夹" aria-label="刷新文件夹">${ICON('refresh', 15)}</button></div></div>
      <div class="folder-list" aria-label="文件夹内容">${body}</div>
      <div class="folder-picker-meta"><label class="checkbox-row"><input type="checkbox" id="recursive-check" ${m.recursive ? 'checked' : ''}><span>包含所有子文件夹</span></label><span class="picker-hint" data-folder-count>${m.loading ? '' : (m.recursive ? `会扫描当前文件夹及所有子文件夹中的音频${fileCount ? `（当前目录 ${fileCount} 首）` : ''}` : `只扫描当前文件夹${fileCount ? `（${fileCount} 首音频）` : ''}`)}</span></div>
      <div class="modal-foot"><span class="foot-note">听屿只读取音乐文件，不会修改或删除网盘或 NAS 上的任何内容。</span><button class="btn secondary" type="button" data-action="close-modal">取消</button><button class="btn accent" type="button" id="folder-scan-btn" data-action="folder-scan" ${m.loading || m.error ? 'disabled' : ''}>${ICON('sparkles', 16)} ${m.recursive ? '扫描此文件夹' : '扫描当前目录'}</button></div>
    </div></div>`;
  }

  function confirmModalHtml() {
    const m = S.modal;
    return `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal small" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div class="danger-art">${ICON('trash', 24)}</div><h2 class="confirm-title" id="confirm-title">${esc(m.title)}</h2><p class="confirm-text">${esc(m.text || '')}</p>
      <div class="confirmation-actions"><button class="btn" type="button" data-action="close-modal">取消</button><button class="btn danger" type="button" data-action="confirm-submit">${esc(m.confirmText || '确认')}</button></div>
    </div></div>`;
  }

  function metaScanCountsHtml(p) {
    return `<span>${ICON('check', 14)} 补全封面 <strong>${fmtCount(p.coverAdded || 0)}</strong></span><span>${ICON('music', 14)} 补全歌词 <strong>${fmtCount(p.lyricsAdded || 0)}</strong></span><span>${ICON('sparkles', 14)} 整理归类 <strong>${fmtCount(p.organized || 0)}</strong> 首</span><span>已有歌词 <strong>${fmtCount(p.lyricsExisting || 0)}</strong></span>${p.failed ? `<span>失败 <strong>${fmtCount(p.failed)}</strong></span>` : ''}`;
  }

  function metadataModalHtml() {
    const m = S.modal;
    const stage = m.stage || 'loading';
    const candidates = Array.isArray(m.candidates) ? m.candidates : [];
    const selectedCount = candidates.reduce((n, c) => n + (m.selected?.[c.id] ? 1 : 0), 0);
    const coverCount = candidates.filter((c) => c.missingCover).length;
    const lyricCount = candidates.filter((c) => c.missingLyrics).length;
    const organizeCount = candidates.filter((c) => c.needsOrganize).length;
    let eyebrow = '音乐资料';
    let title = '扫描封面和歌词';
    let desc = '';
    let body = '';
    let foot = '';
    let showClose = true;

    if (stage === 'loading') {
      desc = '正在检查哪些歌曲还缺海报、歌词，或需要整理歌手和专辑。';
      body = `<div class="meta-state"><span class="spinner"></span><div><strong>正在检查资料库…</strong><span>只读取已保存的曲目信息，不会改动音乐文件。</span></div></div>`;
      foot = `<div class="modal-foot"><button class="btn secondary" type="button" data-action="close-modal">取消</button></div>`;
    } else if (stage === 'ready') {
      const filter = m.filter || 'all';
      const visible = candidates.filter((c) => filter === 'all' ? true : filter === 'cover' ? c.missingCover : filter === 'lyrics' ? c.missingLyrics : c.needsOrganize);
      const filterButtons = [['all', '全部', candidates.length], ['cover', '缺海报', coverCount], ['lyrics', '缺歌词', lyricCount], ['organize', '待整理', organizeCount]]
        .map(([id, label, count]) => `<button class="meta-filter-btn ${filter === id ? 'is-active' : ''}" type="button" data-action="metadata-filter" data-filter="${id}" aria-pressed="${filter === id}">${label}<span>${fmtCount(count)}</span></button>`).join('');
      const rows = visible.map((c) => {
        const sub = [c.artist, c.album, c.serverName].filter(Boolean).join(' · ');
        const badges = `${c.missingCover ? '<span class="meta-badge is-cover">缺海报</span>' : ''}${c.missingLyrics ? '<span class="meta-badge is-lyrics">缺歌词</span>' : ''}${c.missingArtist ? '<span class="meta-badge is-organize">缺歌手</span>' : ''}${c.missingAlbum ? '<span class="meta-badge is-organize">缺专辑</span>' : ''}`;
        return `<label class="meta-row"><input type="checkbox" data-meta-track="${escapeAttr(c.id)}" ${m.selected?.[c.id] ? 'checked' : ''} aria-label="选择 ${escapeAttr(c.title)}"><span class="meta-row-main"><span class="meta-row-title">${esc(c.title)}</span><span class="meta-row-sub">${esc(sub)}</span></span><span class="meta-badges">${badges}</span></label>`;
      }).join('');
      const list = visible.length
        ? `<div class="meta-list" aria-label="待补全曲目">${rows}</div>`
        : `<div class="meta-empty">${ICON('check', 19)}<span>${candidates.length ? '这一类没有需要处理的歌曲。' : '你的音乐封面、歌词和歌手/专辑分类都已整理好。'}</span></div>`;
      title = '扫描封面和歌词';
      desc = candidates.length
        ? `有 ${fmtCount(candidates.length)} 首歌曲需要补全或整理。勾选后确认开始，听屿会先检查已有歌词（飞牛音乐自带或同目录 .lrc），再联网匹配缺失的封面、歌词，并自动补齐缺少的歌手和专辑分类。`
        : '资料库里暂时没有缺少封面、歌词，或需要整理歌手和专辑的歌曲。';
      body = `<div class="meta-filters" role="group" aria-label="筛选缺失类型">${filterButtons}</div>
        ${candidates.length ? `<div class="meta-tools"><label class="checkbox-row"><input type="checkbox" id="meta-select-all" ${selectedCount === candidates.length ? 'checked' : ''}><span>全选</span></label><span class="meta-selected">已选 <strong id="meta-selected-count">${fmtCount(selectedCount)}</strong> 首</span></div>` : ''}
        ${list}`;
      foot = `<div class="modal-foot"><span class="foot-note">在线匹配只读取公开的封面、歌词、歌手和专辑信息；不会上传你的歌曲，也不改动原文件。</span><button class="btn secondary" type="button" data-action="close-modal">取消</button><button class="btn accent" type="button" id="meta-start-btn" data-action="metadata-start" ${selectedCount === 0 ? 'disabled' : ''}>${ICON('sparkles', 16)} <span data-meta-start-label>开始扫描（${fmtCount(selectedCount)} 首）</span></button></div>`;
    } else if (stage === 'scanning') {
      showClose = false;
      const p = m.progress || {};
      const total = Number(p.total) || 0;
      const processed = Number(p.processed) || 0;
      const percent = total > 0 ? clamp((processed / total) * 100, 0, 100) : 0;
      title = '正在补全封面和歌词';
      desc = '逐首检查已有歌词、匹配在线资料并整理歌手和专辑，匹配不准的歌曲会自动跳过。';
      body = `<div class="meta-scan-state"><div class="meta-scan-head"><span class="spinner"></span><div><strong id="meta-scan-count">${total ? `已处理 ${fmtCount(processed)} / ${fmtCount(total)} 首` : '正在准备扫描…'}</strong><span id="meta-scan-current">${esc(p.current || '正在开始扫描…')}</span></div><span class="meta-percent" id="meta-percent">${total ? `${Math.round(percent)}%` : ''}</span></div>
        <div class="meta-progress ${total ? '' : 'is-indeterminate'}" id="meta-scan-progress"><i id="meta-scan-progress-bar" style="width:${percent.toFixed(1)}%"></i></div>
        <div class="meta-scan-counts" id="meta-scan-counts">${metaScanCountsHtml(p)}</div></div>`;
      foot = `<div class="modal-foot"><span class="foot-note">可以先取消；已经补全和整理好的内容会保留下来。</span><button class="btn secondary" type="button" data-action="metadata-cancel" ${m.canceling ? 'disabled' : ''}>${m.canceling ? '<span class="spinner"></span> 正在停止…' : '取消扫描'}</button></div>`;
    } else if (stage === 'done') {
      const r = m.result || {};
      const canceled = Boolean(r.canceled);
      title = canceled ? '已停止扫描' : '扫描完成';
      desc = canceled ? '已保存已经补全和整理好的内容；随时可以再扫描一次。' : '已经保存补全的封面和歌词，并按歌手和专辑自动整理好。';
      const remainingCover = Number(r.remainingCover) || 0;
      const remainingLyrics = Number(r.remainingLyrics) || 0;
      const remainingOrganize = Number(r.remainingOrganize) || 0;
      const remaining = [];
      if (remainingCover) remaining.push(`${fmtCount(remainingCover)} 张封面`);
      if (remainingLyrics) remaining.push(`${fmtCount(remainingLyrics)} 首歌词`);
      if (remainingOrganize) remaining.push(`${fmtCount(remainingOrganize)} 首待整理的歌手/专辑`);
      const organizeNote = Number(r.organized || 0) ? `已归整歌手 ${fmtCount(r.artistsFixed || 0)} 首、专辑 ${fmtCount(r.albumsFixed || 0)} 首。` : '';
      const restNote = remaining.length
        ? `目前仍缺 ${remaining.join('、')}。可能是平台暂时没有对应资料，或网络暂时不可用，可以稍后再次扫描。`
        : '目前所有歌曲的封面、歌词和歌手/专辑分类都已齐全。';
      body = `<div class="meta-done"><div class="meta-done-art ${canceled ? 'is-canceled' : ''}">${ICON(canceled ? 'info' : 'check', 26)}</div>
        <div class="meta-summary-grid"><div><span>补全封面</span><strong>${fmtCount(r.coverAdded || 0)}</strong><small>张</small></div><div><span>补全歌词</span><strong>${fmtCount(r.lyricsAdded || 0)}</strong><small>首</small></div><div><span>整理归类</span><strong>${fmtCount(r.organized || 0)}</strong><small>首</small></div><div><span>已有歌词</span><strong>${fmtCount(r.lyricsExisting || 0)}</strong><small>首</small></div></div>
        <p class="meta-done-note">${organizeNote}${restNote}</p></div>`;
      foot = `<div class="modal-foot"><button class="btn accent" type="button" data-action="close-modal">完成</button></div>`;
    } else {
      title = '扫描没有完成';
      desc = '资料库没有改动，可以稍后重试。';
      body = `<div class="meta-state is-error">${ICON('info', 24)}<div><strong>没有完成扫描</strong><span>${esc(m.error || '请检查网络后重试。')}</span></div></div>`;
      foot = `<div class="modal-foot"><button class="btn secondary" type="button" data-action="close-modal">关闭</button><button class="btn accent" type="button" data-action="metadata-retry">重试</button></div>`;
    }

    return `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal wide metadata-modal" role="dialog" aria-modal="true" aria-labelledby="meta-modal-title">
      <div class="modal-head"><div class="modal-head-main"><div class="modal-eyebrow">${eyebrow}</div><h2 class="modal-title" id="meta-modal-title">${title}</h2>${desc ? `<p class="modal-desc">${desc}</p>` : ''}</div>${showClose ? `<button class="icon-btn modal-close" data-action="close-modal" aria-label="关闭" title="关闭">${ICON('x', 19)}</button>` : ''}</div>
      ${body}
      ${foot}
    </div></div>`;
  }

  function updateMetaSelectionUI() {
    const m = S.modal; if (!m || m.type !== 'metadata') return;
    const count = m.candidates.reduce((n, c) => n + (m.selected?.[c.id] ? 1 : 0), 0);
    const label = $('#meta-selected-count'); if (label) label.textContent = fmtCount(count);
    const start = $('#meta-start-btn');
    if (start) {
      start.disabled = count === 0;
      const text = start.querySelector('[data-meta-start-label]');
      if (text) text.textContent = `开始扫描（${fmtCount(count)} 首）`;
    }
    const all = $('#meta-select-all');
    if (all) all.checked = m.candidates.length > 0 && count === m.candidates.length;
  }

  // Progress updates patch the existing DOM instead of re-rendering the modal:
  // replacing the dialog on every track restarted its entrance animation and
  // made the whole scan menu flicker.
  function updateMetadataScanProgress(event) {
    const m = S.modal;
    if (!m || m.type !== 'metadata' || m.stage !== 'scanning') return;
    m.progress = { ...(m.progress || {}), ...event };
    const p = m.progress;
    const total = Number(p.total) || 0;
    const processed = Number(p.processed) || 0;
    const percent = total > 0 ? clamp((processed / total) * 100, 0, 100) : 0;
    const count = $('#meta-scan-count');
    if (count) count.textContent = total ? `已处理 ${fmtCount(processed)} / ${fmtCount(total)} 首` : '正在准备扫描…';
    const current = $('#meta-scan-current');
    if (current) current.textContent = p.current || '正在开始扫描…';
    const pct = $('#meta-percent');
    if (pct) pct.textContent = total ? `${Math.round(percent)}%` : '';
    const progress = $('#meta-scan-progress');
    const bar = $('#meta-scan-progress-bar');
    if (progress) progress.classList.toggle('is-indeterminate', !total);
    if (bar) bar.style.width = `${percent.toFixed(1)}%`;
    const counts = $('#meta-scan-counts');
    if (counts) counts.innerHTML = metaScanCountsHtml(p);
  }

  async function openMetadataScan(options = {}) {
    if (S.modal?.type === 'metadata' && S.modal.stage === 'scanning') { toast('正在扫描封面、歌词并整理分类，请稍候。', 'info'); return; }
    closePopover();
    const m = { type: 'metadata', stage: 'loading', candidates: [], selected: {}, filter: 'all', serverId: options.serverId || null, autoStart: Boolean(options.autoStart), progress: null, result: null, error: null, canceling: false };
    S.modal = m;
    renderModal();
    try {
      const data = await H.invoke('metadata.gaps', m.serverId ? { serverId: m.serverId } : {});
      if (S.modal !== m) return;
      m.candidates = Array.isArray(data?.candidates) ? data.candidates : [];
      m.selected = {};
      for (const c of m.candidates) m.selected[c.id] = true;
      if (m.autoStart && !m.candidates.length) {
        closeModal();
        toast('这份音乐的封面、歌词和歌手/专辑分类都已经整理好了。', 'success', 3200);
        return;
      }
      m.stage = 'ready';
      renderModal();
      if (m.autoStart) await startMetadataScan(m);
    } catch (error) {
      if (S.modal !== m) return;
      m.stage = 'error'; m.error = error.message || '读取缺失曲目失败，请稍后重试。';
      renderModal();
    }
  }

  async function startMetadataScan(m = S.modal) {
    if (!m || m.type !== 'metadata' || m.stage !== 'ready') return;
    const ids = m.candidates.filter((c) => m.selected?.[c.id]).map((c) => c.id);
    if (!ids.length) return;
    m.stage = 'scanning'; m.canceling = false; m.result = null;
    m.progress = { phase: 'scanning', total: ids.length, processed: 0, current: '', coverAdded: 0, lyricsAdded: 0, lyricsExisting: 0, coverNotFound: 0, lyricsNotFound: 0, organized: 0, artistsFixed: 0, albumsFixed: 0, failed: 0 };
    renderModal();
    try {
      const data = await H.invoke('metadata.scan', { ids });
      m.result = data?.result || { total: ids.length, processed: 0, canceled: true };
      m.stage = 'done';
      // Covers, lyrics, artist and album credits changed. Drop every
      // renderer-side cache before applying the updated library so the new
      // state is actually painted: the list view, player bar, and now-playing
      // page all use separate cover/palette caches and must not keep a placeholder.
      window.AriaCovers?.clear?.();
      S.lyricsCache.clear();
      NP_PALETTE_CACHE.clear();
      S.lyrics = null;
      if (data?.library) applyLibraryState(data.library);
      const current = P?.getCurrentTrack?.();
      if (current && S.expanded) { prepareLyrics(current); renderNowPlaying(); }
      if (S.modal === m) renderModal();
    } catch (error) {
      if (S.modal === m) { m.stage = 'error'; m.error = error.message || '扫描失败，请稍后重试。'; renderModal(); }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Netdisk music (115 community login)                                 */
  /* ------------------------------------------------------------------ */

  const NETDISK_PROVIDERS = [
    { id: '115', name: '115 网盘', desc: '扫码登录，直接读取网盘里的无损音乐', available: true },
    { id: 'aliyun', name: '阿里云盘', desc: '后续接入', available: false },
    { id: '123', name: '123 云盘', desc: '后续接入', available: false },
    { id: 'quark', name: '夸克网盘', desc: '后续接入', available: false },
    { id: 'baidu', name: '百度网盘', desc: '后续接入', available: false },
  ];

  function sourceEndpointLabel(server) {
    if (server.protocol === 'smb') return `${server.host || '未填写地址'}${server.share ? ` / ${server.share}` : ''}`;
    if (server.protocol === 'fnos' || server.protocol === 'webdav') {
      try {
        const url = new URL(server.url);
        return `${url.hostname}${url.port ? `:${url.port}` : ''}`;
      } catch { return server.url || '未填写地址'; }
    }
    if (server.protocol === '115') return '115 网盘 · 已登录';
    if (server.protocol === 'local') return server.path || '';
    return '';
  }

  function openSourceManager(kind = 'nas') {
    closePopover();
    S.modal = { type: 'source-manager', kind: kind === 'netdisk' ? 'netdisk' : 'nas' };
    renderModal();
  }

  function sourceManagerModalHtml() {
    const m = S.modal;
    const isNetdisk = m.kind === 'netdisk';
    const allowed = isNetdisk ? ['115'] : ['fnos', 'smb', 'webdav'];
    const list = S.servers.filter((server) => allowed.includes(server.protocol));
    const counts = new Map();
    for (const track of S.tracks) counts.set(track.serverId, (counts.get(track.serverId) || 0) + 1);
    const rows = list.map((server) => {
      const count = counts.get(server.id) || 0;
      const endpoint = sourceEndpointLabel(server);
      const protocol = PROTOCOL_LABEL[server.protocol] || server.protocol;
      const where = endpoint && endpoint.includes('115 网盘') ? endpoint : `${protocol}${endpoint ? ` · ${endpoint}` : ''}`;
      return `<div class="source-manager-row" data-source-id="${escapeAttr(server.id)}">
          <span class="source-manager-icon ${escapeAttr(server.protocol)}">${ICON(PROTOCOL_ICON[server.protocol] || 'server', 18)}</span>
          <span class="source-manager-main"><span class="source-manager-name">${esc(server.name || protocol)}</span><span class="source-manager-meta">${esc(where)} · ${fmtCount(count)} 首</span></span>
          <button class="source-manager-delete" type="button" data-action="server-remove" data-id="${escapeAttr(server.id)}" aria-label="删除 ${escapeAttr(server.name || protocol)}" title="从此来源列表删除">${ICON('trash', 14)}<span>删除</span></button>
        </div>`;
    }).join('');
    return `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal source-manager-modal" role="dialog" aria-modal="true" aria-labelledby="source-manager-title">
      <div class="source-manager-head">
        <div><div class="modal-eyebrow">音乐来源</div><h2 class="source-manager-title" id="source-manager-title">${isNetdisk ? '网盘音乐' : 'NAS 音乐'}</h2><p class="source-manager-desc">${isNetdisk ? '这里列出已添加的网盘来源。删除后可随时重新添加。' : '这里列出已添加的 NAS 来源，可查看网络/IP 和歌曲数量。删除后可随时重新添加。'}</p></div>
        <button class="icon-btn" type="button" data-action="close-modal" aria-label="关闭" title="关闭">${ICON('x', 18)}</button>
      </div>
      <div class="source-manager-list" aria-label="${isNetdisk ? '已添加的网盘来源' : '已添加的 NAS 来源'}">${rows || `<div class="source-manager-empty">${ICON(isNetdisk ? 'link' : 'server', 20)}<span>还没有添加${isNetdisk ? '网盘' : ' NAS '}音乐。点下面的按钮添加即可。</span></div>`}</div>
      <div class="source-manager-foot"><span class="foot-note">删除只移除听屿里的来源、曲目索引和封面，不会删除${isNetdisk ? '网盘' : ' NAS '}上的任何原始音乐文件。</span><div class="source-manager-actions"><button class="btn secondary" type="button" data-action="close-modal">关闭</button><button class="btn accent" type="button" data-action="source-manager-add">${ICON('plus', 15)} 添加${isNetdisk ? '网盘音乐' : 'NAS音乐'}</button></div></div>
    </div></div>`;
  }

  function openNetdiskChooser({ serverId = null } = {}) {
    closePopover();
    S.modal = { type: 'netdisk', stage: 'providers', serverId: serverId || null, sessionId: null, qrDataUrl: null, qrState: 'waiting', error: null, authRun: null };
    renderModal();
  }

  function netdiskModalHtml() {
    const m = S.modal;
    const reauth = Boolean(m.serverId);
    let title = reauth ? '重新登录 115 网盘' : '添加网盘音乐';
    let desc = reauth ? '登录状态可能已经过期。重新扫码后会继续使用原来的网盘来源。' : '选择要连接的网盘。登录后可以像 NAS 一样扫描歌曲、播放原文件，并补全封面和歌词。';
    let body = '';
    let foot = '';
    if (m.stage === 'providers') {
      const existing115 = S.servers.find((server) => server.protocol === '115') || null;
      const opensExisting = Boolean(existing115) && !reauth;
      const cards = NETDISK_PROVIDERS.map((provider) => {
        if (provider.available) {
          return `<button class="netdisk-card is-available" type="button" data-action="${opensExisting ? 'netdisk-115-open' : 'netdisk-115-start'}" data-id="${escapeAttr(existing115?.id || '')}"><span class="netdisk-card-icon">${ICON('link', 22)}</span><span class="netdisk-card-main"><span class="netdisk-card-title">${provider.name} <span class="netdisk-pill is-ready">${opensExisting ? '已登录' : '可用'}</span></span><span class="netdisk-card-desc">${opensExisting ? '点击选择网盘里的音乐文件夹' : provider.desc}</span></span>${ICON('chevronRight', 18)}</button>`;
        }
        return `<button class="netdisk-card" type="button" disabled aria-disabled="true"><span class="netdisk-card-icon">${ICON('link', 22)}</span><span class="netdisk-card-main"><span class="netdisk-card-title">${provider.name} <span class="netdisk-pill">即将支持</span></span><span class="netdisk-card-desc">${provider.desc}</span></span></button>`;
      }).join('');
      desc = reauth ? '请选择要重新登录的网盘。当前已接入：115 网盘。' : '目前先接入 115 网盘；其他网盘的位置已经预留，后续会继续添加。';
      const connected = opensExisting
        ? `<div class="netdisk-connected"><span class="netdisk-connected-label">${ICON('check', 15)} 已连接 ${esc(existing115.name)}</span><button class="text-link-btn" type="button" data-action="netdisk-115-reauth">${ICON('refresh', 14)} 重新登录 / 刷新登录状态</button></div>`
        : '';
      body = `${connected}<div class="netdisk-provider-list" aria-label="选择网盘">${cards}</div>`;
      foot = `<div class="modal-foot"><span class="foot-note">网盘登录仅用于读取你自己账号里的音乐；不会修改或删除网盘里的文件。</span><button class="btn secondary" type="button" data-action="close-modal">取消</button></div>`;
      if (reauth) title = '重新登录 115 网盘';
    } else if (m.stage === '115-loading') {
      title = '登录 115 网盘'; desc = '正在生成登录二维码，请稍候…';
      body = `<div class="meta-state"><span class="spinner"></span><div><strong>正在连接 115 网盘</strong><span>马上就会出现扫码二维码。</span></div></div>`;
      foot = `<div class="modal-foot"><button class="btn secondary" type="button" data-action="close-modal">取消</button></div>`;
    } else if (m.stage === '115-qr' || m.stage === '115-scanned') {
      const scanned = m.stage === '115-scanned';
      title = '用 115 App 扫码登录'; desc = scanned ? '已扫码，请在手机上确认登录。' : '打开手机上的 115 App，扫一扫下面的二维码并确认登录。';
      body = `<div class="netdisk-login"><div class="netdisk-qr-wrap">${m.qrDataUrl ? `<img class="netdisk-qr" src="${escapeAttr(m.qrDataUrl)}" alt="115 网盘登录二维码">` : '<span class="spinner"></span>'}</div><div class="netdisk-login-main"><div class="netdisk-login-state ${scanned ? 'is-scanned' : ''}">${scanned ? `${ICON('check', 16)} 已扫码，请在手机上点「确认登录」` : '<span class="spinner"></span> 等待扫码…'}</div><p class="netdisk-login-help">打开 115 App → 扫一扫，扫描左侧二维码。登录成功后，听屿会让你选择网盘里的音乐文件夹。</p><p class="netdisk-login-note">二维码约几分钟内有效。看不到二维码或已过期，可以点下面的「刷新二维码」。</p></div></div>`;
      foot = `<div class="modal-foot"><span class="foot-note">登录凭据只保存在这台电脑的应用数据里，不会上传到别处。</span><button class="btn secondary" type="button" data-action="close-modal">取消</button><button class="btn secondary" type="button" data-action="netdisk-115-refresh">${ICON('refresh', 15)} 刷新二维码</button></div>`;
    } else if (m.stage === '115-error') {
      title = '115 网盘登录没有完成';
      desc = m.error || '二维码可能已经过期，可以重新生成后再试。';
      body = `<div class="meta-state is-error">${ICON('info', 24)}<div><strong>没有拿到登录授权</strong><span>${esc(m.error || '请重新生成二维码，或用手机 115 App 再扫一次。')}</span></div></div>`;
      foot = `<div class="modal-foot"><button class="btn secondary" type="button" data-action="close-modal">取消</button><button class="btn accent" type="button" data-action="netdisk-115-refresh">${ICON('refresh', 15)} 重新生成二维码</button></div>`;
    }
    return `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal wide netdisk-modal" role="dialog" aria-modal="true" aria-labelledby="netdisk-title">
      <div class="modal-head"><div class="modal-head-main"><div class="modal-eyebrow">添加网盘音乐 · 115</div><h2 class="modal-title" id="netdisk-title">${esc(title)}</h2><p class="modal-desc">${esc(desc)}</p></div><button class="icon-btn modal-close" data-action="close-modal" aria-label="关闭" title="关闭">${ICON('x', 19)}</button></div>
      ${body}
      ${foot}
    </div></div>`;
  }

  async function start115Login(m = S.modal) {
    if (!m || m.type !== 'netdisk' || !['providers', '115-qr', '115-scanned', '115-error'].includes(m.stage)) return;
    if (m.sessionId) H.invoke('netdisk.115.cancel', { sessionId: m.sessionId }).catch(() => {});
    const run = Symbol('115-login');
    m.authRun = run; m.stage = '115-loading'; m.error = null; m.sessionId = null; m.qrDataUrl = null; m.qrState = 'waiting';
    renderModal();
    try {
      const data = await H.invoke('netdisk.115.start', m.serverId ? { serverId: m.serverId } : {});
      if (S.modal !== m || m.authRun !== run) return;
      m.sessionId = data?.sessionId || null; m.qrDataUrl = data?.qrDataUrl || null;
      if (!m.sessionId || !m.qrDataUrl) throw new Error('没有拿到登录二维码。');
      m.stage = '115-qr'; m.qrState = 'waiting'; renderModal();
      await poll115Login(m, run);
    } catch (error) {
      if (S.modal === m && m.authRun === run) { m.stage = '115-error'; m.error = error.message || '生成二维码失败，请稍后重试。'; renderModal(); }
    }
  }

  async function poll115Login(m, run) {
    while (S.modal === m && m.authRun === run && (m.stage === '115-qr' || m.stage === '115-scanned')) {
      let result;
      try { result = await H.invoke('netdisk.115.poll', { sessionId: m.sessionId }); }
      catch (error) {
        if (S.modal === m && m.authRun === run) { m.stage = '115-error'; m.sessionId = null; m.error = error.message || '登录失败，请稍后重试。'; renderModal(); }
        return;
      }
      if (S.modal !== m || m.authRun !== run) return;
      if (result?.status === 'authorized') {
        m.sessionId = null;
        const reauth = Boolean(m.serverId);
        closeModal();
        toast(reauth ? '115 网盘已重新登录。' : '115 网盘已登录，可以选择音乐文件夹了。', 'success', 4200);
        await refreshLibraryFromBootstrap();
        const server = serverById(result.server?.id) || result.server;
        if (server) openFolderPicker(server, '/');
        return;
      }
      if (result?.status === 'scanned') {
        if (m.stage !== '115-scanned') { m.stage = '115-scanned'; m.qrState = 'scanned'; renderModal(); }
        continue;
      }
      if (result?.status === 'expired' || result?.status === 'canceled') {
        m.stage = '115-error'; m.sessionId = null;
        m.error = result.status === 'expired' ? '二维码已过期，请重新生成后再扫码。' : '登录已取消，请重新生成二维码。';
        renderModal();
        return;
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Modal interactions                                                  */
  /* ------------------------------------------------------------------ */

  function blankServerDraft(protocol = 'fnos') {
    return { protocol, name: '', url: '', host: '', port: '445', share: '', username: '', password: '', domain: '', path: '', accessType: 'lan' };
  }

  function openAddServer(prefill = null) {
    S.modal = {
      type: 'server', editingId: null, editingHasPassword: false, busy: false, status: null,
      draft: { ...blankServerDraft(), ...(prefill || {}) },
      devices: null, discovering: false, discoveryError: null, showAdvanced: false,
    };
    renderModal();
    window.setTimeout(() => { const input = $('#server-form-area .input'); if (input) input.focus({ preventScroll: true }); }, 80);
  }

  function openEditServer(serverId) {
    const server = serverById(serverId); if (!server) return;
    S.modal = {
      type: 'server', editingId: server.id, editingHasPassword: Boolean(server.hasPassword), busy: false, status: null,
      draft: { ...blankServerDraft(server.protocol), name: server.name || '', url: server.url || '', host: server.host || '', port: String(server.port || 445), share: server.share || '', username: server.username || '', password: '', domain: server.domain || '', path: server.path || '', accessType: server.accessType || 'lan' },
      devices: null, discovering: false, discoveryError: null, showAdvanced: false,
    };
    renderModal();
  }

  function setModalStatus(kind, text) {
    if (!S.modal || S.modal.type !== 'server') return;
    S.modal.status = text ? { kind, text } : null;
    const statusEl = $('#form-status'); if (!statusEl) return;
    if (!text) { statusEl.className = 'form-status'; statusEl.innerHTML = ''; return; }
    statusEl.className = `form-status is-visible ${kind === 'loading' ? 'info' : kind}`;
    statusEl.innerHTML = `${kind === 'loading' ? '<span class="spinner"></span>' : ICON(kind === 'error' ? 'info' : 'check', 15)}<span>${esc(text)}</span>`;
    const button = $('#server-submit');
    if (button) {
      button.disabled = kind === 'loading';
      button.innerHTML = kind === 'loading' ? '<span class="spinner"></span> 正在验证…' : (S.modal.editingId ? '测试并保存' : '测试并继续');
    }
  }

  function validateServerDraft(d) {
    const editing = Boolean(S.modal?.editingId);
    if (d.protocol === 'fnos') {
      if (!String(d.url || '').trim()) return '请填写飞牛 OS 地址，例如 http://192.168.1.3:5666。';
      if (!/^https?:\/\//i.test(String(d.url).trim()) && !/^[\w.-]+(:\d+)?$/.test(String(d.url).trim())) return 'NAS 地址格式不正确。';
      if (!String(d.username || '').trim()) return '请填写飞牛 OS 用户名。';
      if (!String(d.password || '') && !(editing && S.modal?.editingHasPassword)) return '请填写飞牛 OS 登录密码。';
    } else if (d.protocol === 'smb') {
      if (!String(d.host || '').trim()) return '请填写 NAS 的 IP 地址或主机名。';
      if (!String(d.share || '').trim()) return '请填写共享文件夹名称，例如 music。';
      if (d.port && (!Number.isInteger(Number(d.port)) || Number(d.port) < 1 || Number(d.port) > 65535)) return 'SMB 端口应在 1–65535 之间。';
    } else if (d.protocol === 'webdav') {
      if (!String(d.url || '').trim()) return '请填写 WebDAV 地址。';
    }
    return '';
  }

  async function submitServerForm() {
    const m = S.modal;
    if (!m || m.type !== 'server' || m.busy) return;
    const error = validateServerDraft(m.draft);
    if (error) { setModalStatus('error', error); return; }
    m.busy = true;
    setModalStatus('loading', '正在测试连接，请稍候…');
    const payload = { ...m.draft, port: m.draft.port ? Number(m.draft.port) : undefined };
    if (m.editingId) payload.id = m.editingId;
    try {
      const result = await H.invoke('server.test', { server: payload });
      if (S.modal !== m) return;
      m.status = { kind: 'success', text: result.message || '连接成功，正在保存…' };
      setModalStatus('success', result.message || '连接成功，正在保存…');
      const saved = await H.invoke('server.save', { server: payload });
      if (S.modal !== m) return;
      const serverId = saved?.server?.id || m.editingId;
      closeModal();
      await refreshLibraryFromBootstrap();
      const server = S.servers.find((item) => item.id === serverId) || saved.server;
      toast(m.editingId ? `已更新「${server.name}」` : `已连接「${server.name}」`, 'success');
      if (server.protocol === 'fnos') await syncServer(server);
      else openFolderPicker(server, '/');
    } catch (err) {
      if (S.modal === m) {
        m.busy = false;
        setModalStatus('error', err.message || '连接失败，请检查填写内容后重试。');
      }
    }
  }

  async function runModalDiscovery() {
    const m = S.modal; if (!m || m.type !== 'server' || m.discovering) return;
    m.discovering = true; m.devices = null; m.discoveryError = null; m.status = null;
    renderModal();
    try {
      const result = await H.invoke('discover');
      if (S.modal !== m) return;
      m.discovering = false; m.devices = Array.isArray(result.devices) ? result.devices : [];
      renderModal();
    } catch (err) {
      if (S.modal !== m) return;
      m.discovering = false; m.devices = []; m.discoveryError = err.message || '搜索局域网设备失败。';
      renderModal();
    }
  }

  function useDevice(index) {
    const m = S.modal; if (!m || m.type !== 'server') return;
    const device = (m.devices || [])[Number(index)]; if (!device) return;
    m.devices = null; m.discoveryError = null; m.status = null;
    if (device.fnos) {
      m.draft.protocol = 'fnos'; m.draft.url = device.fnosUrl || `http://${device.host}:5666`;
      if (!m.draft.name) m.draft.name = `飞牛音乐 · ${device.host}`;
    } else if (device.smb) {
      m.draft.protocol = 'smb'; m.draft.host = device.host;
      if (!m.draft.name) m.draft.name = `飞牛 SMB · ${device.host}`;
    } else if (device.webdav) {
      m.draft.protocol = 'webdav'; m.draft.url = `http://${device.host}:5005/`;
      if (!m.draft.name) m.draft.name = `WebDAV · ${device.host}`;
    }
    const label = device.fnos ? '飞牛音乐' : device.smb ? 'SMB 共享' : 'WebDAV';
    m.status = { kind: 'info', text: `已选择 ${label} · ${device.host}。请输入账号和密码，然后点「测试并继续」。` };
    renderModal();
    window.setTimeout(() => {
      const input = $(m.draft.protocol === 'fnos' ? '#field-username' : m.draft.protocol === 'smb' ? '#field-username' : '#field-username');
      if (input) { try { input.focus({ preventScroll: true }); } catch { input.focus(); } input.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    }, 80);
  }

  async function quickDiscover() {
    openAddServer({ protocol: 'fnos' });
    await runModalDiscovery();
  }

  async function addLocalMusicFromSidebar() {
    if (!S.capabilities.localFolder || S.addingLocalMusic) return;
    S.addingLocalMusic = true;
    try {
      const result = await H.invoke('folder.pickLocal');
      if (!result || result.canceled || !result.path) return;
      const path = result.path;
      const name = result.name || path.split(/[\\/]/).filter(Boolean).pop() || '本机音乐';
      const saved = await H.invoke('server.save', { server: { protocol: 'local', name, path } });
      await refreshLibraryFromBootstrap();
      const server = S.servers.find((item) => item.id === saved?.server?.id) || { id: saved.server.id, name, protocol: 'local' };
      toast(`已添加本机文件夹「${name}」`, 'success');
      // Choosing the folder is the confirmation for a local add: scan the
      // library and then automatically fill missing covers and lyrics.
      await syncServer(server, { autoFill: true });
    } catch (err) {
      toast(err.message || '添加本机文件夹失败。', 'error');
    } finally {
      S.addingLocalMusic = false;
    }
  }

  function openFolderPicker(server, path = '/') {
    S.modal = { type: 'folder', server, path, loading: true, error: null, data: null, recursive: true };
    renderModal();
    loadFolder();
  }

  async function loadFolder() {
    const m = S.modal; if (!m || m.type !== 'folder') return;
    m.loading = true; m.error = null;
    renderModal();
    try {
      const data = await H.invoke('server.browse', { id: m.server.id, path: m.path || '/' });
      if (S.modal !== m) return;
      m.data = data; m.path = data.path || m.path; m.loading = false;
      renderModal();
    } catch (err) {
      if (S.modal !== m) return;
      m.loading = false; m.error = err.message || '读取文件夹失败。';
      renderModal();
    }
  }

  async function scanCurrentFolder() {
    const m = S.modal; if (!m || m.type !== 'folder') return;
    const server = m.server; const path = m.path || '/'; const recursive = Boolean(m.recursive);
    closeModal();
    try {
      const data = await H.invoke('server.scanFolder', { id: server.id, path, recursive });
      if (data?.library) applyLibraryState(data.library);
      const result = data?.result || {};
      if ((result.total || 0) > 0) toast(`扫描完成 · 新增 ${result.added || 0} 首 · 更新 ${result.updated || 0} 首`, 'success');
      else toast('这个文件夹里没有找到支持的音频文件。', 'info');
      if ((result.total || 0) > 0 && server.protocol === 'local') await openMetadataScan({ autoStart: true, serverId: server.id });
    } catch (err) { toast(err.message || '扫描失败，请稍后重试。', 'error'); }
  }

  function openRemoveServer(serverId) {
    closePopover();
    const server = serverById(serverId); if (!server) return;
    const count = S.tracks.reduce((n, track) => n + (track.serverId === server.id ? 1 : 0), 0);
    S.modal = { type: 'confirm', title: '移除这个音乐来源？', text: `将移除「${server.name}」以及听屿中缓存的 ${count} 首曲目索引和封面。不会删除网盘或 NAS 上的任何音乐文件。`, confirmText: '移除连接', action: 'remove-server', serverId: server.id };
    renderModal();
  }

  async function confirmModalSubmit() {
    const m = S.modal; if (!m || m.type !== 'confirm') return;
    if (m.action === 'remove-server') {
      try {
        await H.invoke('server.remove', { id: m.serverId });
        closeModal();
        await refreshLibraryFromBootstrap();
        toast('已移除音乐来源，NAS / 网盘上的原始文件保持不变。', 'success');
      } catch (err) { toast(err.message || '移除失败，请稍后重试。', 'error'); }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Library data flow                                                   */
  /* ------------------------------------------------------------------ */

  function applyLibraryState(state, { rerender = true } = {}) {
    if (!state) return;
    homeViewCache = null;
    if (Array.isArray(state.servers)) S.servers = state.servers;
    if (Array.isArray(state.tracks)) S.tracks = state.tracks;
    if (Array.isArray(state.favorites)) S.favorites = state.favorites;
    rebuildDerived();
    if (P) P.syncTracks(S.tracks);
    if (S.view === 'album' && !albumFromParam(S.params.album)) { S.view = 'albums'; S.params = {}; }
    if (S.view === 'artist' && !S.artistMap.has(S.params.name || '')) { S.view = 'artists'; S.params = {}; }
    renderSidebar();
    renderMobileNav();
    updateTopbar();
    if (rerender) renderView({ preserveScroll: true, animate: false });
    // The player bar is not part of #view and used to keep the old cover after
    // a metadata scan or library refresh. Rebuild its small DOM from the new
    // track map instead of only syncing play/pause/seek controls.
    if (P) { renderPlayerBar(); syncRowStates(); }
    refreshLoudnessFromHost();
  }

  async function refreshLibraryFromBootstrap() {
    const b = await H.invoke('app.bootstrap');
    S.servers = b.servers || []; S.tracks = b.tracks || []; S.favorites = b.favorites || [];
    if (b.version) S.version = b.version;
    applyLibraryState({ servers: S.servers, tracks: S.tracks, favorites: S.favorites });
    return b;
  }

  async function syncServer(server, { autoFill = false } = {}) {
    closePopover();
    try {
      const data = await H.invoke('server.scan', { id: server.id });
      if (data?.library) applyLibraryState(data.library);
      const r = data?.result || {};
      if ((r.total || 0) > 0 || server.protocol === 'fnos') toast(`「${server.name}」同步完成 · 新增 ${r.added || 0} 首 · 更新 ${r.updated || 0} 首`, 'success', 4200);
      else toast(`「${server.name}」里没有找到音频文件。`, 'info', 4200);
      if (autoFill && (r.total || 0) > 0) await openMetadataScan({ autoStart: true, serverId: server.id });
    } catch (err) {
      toast(err.message || '同步失败，请确认 NAS 在线后重试。', 'error', 5000);
    }
  }

  async function handleServerOpen(serverId) {
    const server = serverById(serverId); if (!server) return;
    closePopover();
    if (server.protocol === 'fnos') await syncServer(server);
    else openFolderPicker(server, '/');
  }

  async function handleFavorite(trackId) {
    const currently = S.favoriteSet.has(trackId);
    try {
      const result = await H.invoke('favorite.set', { trackId, favorite: !currently });
      S.favorites = Array.isArray(result?.favorites) ? result.favorites : S.favorites;
      S.favoriteSet = new Set(S.favorites);
      // Update the heart buttons and counts in place. Never rebuild Home (or
      // any other list) just to paint a favorite toggle — that re-created the
      // poster <img> nodes and made the whole wall flash.
      syncFavoriteButtons();
      renderSidebar();
      renderMobileNav();
      if (S.view === 'favorites' && !S.query) renderView({ preserveScroll: true, animate: false });
      syncPlayerUI();
    } catch (err) { toast(err.message || '更新收藏失败。', 'error'); }
  }

  function playFromList(listKey, trackId) {
    const ids = (S.lists[listKey] || []).slice();
    if (!ids.length || !ids.includes(trackId) || !S.tracksById.has(trackId)) return;
    P.playContext(ids, trackId, { autoplay: true }).catch((err) => toast(err.message || '无法开始播放。', 'error'));
  }

  function playAllFromList(listKey, shuffled = false) {
    const ids = (S.lists[listKey] || []).slice();
    if (!ids.length) return;
    if (shuffled) {
      P.shuffle = true;
      P.emit('queue', P.getQueueInfo());
      P._persist(true);
      const start = ids[Math.floor(Math.random() * ids.length)];
      P.playContext(ids, start, { autoplay: true }).catch((err) => toast(err.message || '无法开始播放。', 'error'));
    } else {
      P.playContext(ids, ids[0], { autoplay: true }).catch((err) => toast(err.message || '无法开始播放。', 'error'));
    }
  }

  function startRoam() {
    const pool = S.tracks.filter((track) => track && track.id && !track.isCue);
    if (!pool.length) { toast('资料库里还没有音乐，先连接 NAS 并同步资料库吧。', 'info'); return; }
    const currentId = P.state.currentTrackId;
    const candidates = pool.length > 1 ? pool.filter((track) => track.id !== currentId) : pool;
    const startTrack = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
    navigate('home');
    P.shuffle = true;
    if (P.repeat === 'off' || P.repeat === 'one') P.repeat = 'all';
    P.emit('queue', P.getQueueInfo());
    P._persist(true);
    P.playContext(pool.map((track) => track.id), startTrack.id, { autoplay: true })
      .then(() => toast(`音乐漫游 · 从「${startTrack.title}」开始，随机播放全部 ${fmtCount(pool.length)} 首`, 'success', 3600))
      .catch((err) => toast(err.message || '无法开始漫游。', 'error'));
  }

  function playAlbumByParam(param) {
    const album = albumFromParam(param); if (!album) return;
    const ids = albumTracksSorted(album).map((track) => track.id);
    if (!ids.length) return;
    P.playContext(ids, ids[0], { autoplay: true }).catch((err) => toast(err.message || '无法开始播放。', 'error'));
  }

  /* ------------------------------------------------------------------ */
  /* Action handling                                                     */
  /* ------------------------------------------------------------------ */

  async function handleAction(action, el, event) {
    const dataset = el.dataset || {};
    switch (action) {
      case 'navigate': {
        const view = dataset.view;
        if (!view) break;
        if (view === 'home') navigate('home'); else navigate(view);
        break;
      }
      case 'go-home': {
        // On the wall the 听屿 logo is a sidebar/full-wall toggle. Away from
        // the wall it keeps its original "return home" behaviour.
        if (isWallHome() && window.matchMedia('(min-width: 821px)').matches) {
          S.sidebarAutoHidden = false;
          clearSidebarAutoHideTimer();
          setSidebarHidden(!S.sidebarHidden);
          if (!S.sidebarHidden && canAutoHideSidebar()) scheduleSidebarAutoHide();
        } else {
          navigate('home');
        }
        break;
      }
      case 'join-qq-group': {
        try {
          await H.invoke('app.openQQGroup');
          toast(`正在打开 QQ 群聊 ${QQ_GROUP_NUMBER}…`, 'info', 2000);
        } catch (error) {
          toast(error.message || `未能打开 QQ，请手动搜索群号 ${QQ_GROUP_NUMBER} 加入。`, 'error', 5200);
        }
        break;
      }
      case 'hero-play': {
        const heroId = String(dataset.id || '');
        const heroTrack = S.tracksById.get(heroId);
        if (!heroTrack) break;
        revealPlayerBarForPlay();
        if (P.state.currentTrackId === heroId && P.state.status !== 'ended') await P.toggle();
        else await P.playContext(S.tracks.map((item) => item.id), heroId, { autoplay: true });
        break;
      }
      case 'roam': startRoam(); break;
      case 'show-more-tracks': {
        S.listLimit = Math.max(LIST_PAGE_SIZE, Number(S.listLimit) || LIST_PAGE_SIZE) + LIST_PAGE_SIZE;
        renderView({ preserveScroll: true, animate: false });
        break;
      }
      case 'add-server': openAddServer(); break;
      case 'open-poster-wall': openPosterLibrary(); break;
      case 'choose-poster-files': $('#poster-file-input')?.click(); break;
      case 'poster-remove': await removePosterPhoto(dataset.id); break;
      case 'poster-clear': await clearPosterPhotos(); break;
      case 'manage-sources': openSourceManager(dataset.kind); break;
      case 'server-remove': openRemoveServer(dataset.id); break;
      case 'source-manager-add': {
        if (S.modal?.type === 'source-manager' && S.modal.kind === 'netdisk') openNetdiskChooser();
        else openAddServer();
        break;
      }
      case 'hide-sidebar':
        S.sidebarAutoHidden = false;
        clearSidebarAutoHideTimer();
        setSidebarHidden(true);
        break;
      case 'show-sidebar':
        S.sidebarAutoHidden = false;
        setSidebarHidden(false);
        if (canAutoHideSidebar()) scheduleSidebarAutoHide();
        break;
      case 'quick-discover': await quickDiscover(); break;
      case 'clear-search': clearSearch(); break;
      case 'check-update': {
        if (!S.update) break;
        const status = S.update.status;
        const downloadError = status === 'error' && S.update.error?.context === 'download' && Boolean(S.update.info);
        if (['available', 'downloading', 'ready', 'installing', 'checking'].includes(status) || downloadError) {
          if (status === 'ready') S.updateReadyPromptedFor = S.update.info?.version || 'ready';
          if (S.modal?.type !== 'update') { S.modal = { type: 'update' }; renderModal(); }
          maybeAcknowledgeUpdateNotice();
        } else {
          S.modal = { type: 'update' };
          renderModal();
          await runUpdateCheck();
        }
        break;
      }
      case 'update-download': {
        try {
          const state = await H.invoke('update.download');
          if (state) applyUpdateState(state);
        } catch (error) { toast(error.message || '下载更新失败，请稍后重试。', 'error', 4600); }
        break;
      }
      case 'update-cancel': {
        try {
          const state = await H.invoke('update.cancel');
          if (state) applyUpdateState(state);
        } catch (error) { toast(error.message || '取消下载失败，请稍后重试。', 'error', 4200); }
        break;
      }
      case 'update-install': {
        try {
          const state = await H.invoke('update.install');
          if (state) applyUpdateState(state);
        } catch (error) { toast(error.message || '无法开始安装更新，请稍后重试。', 'error', 5200); }
        break;
      }
      case 'update-open-download': {
        try { await H.invoke('update.openDownload'); }
        catch (error) { toast(error.message || '无法打开下载地址，请稍后重试。', 'error', 4200); }
        break;
      }
      case 'close-modal': closeModal(); break;
      case 'modal-backdrop': if (event.target === el) closeModal(); break;
      case 'protocol-tab': {
        const m = S.modal; if (!m || m.type !== 'server') break;
        m.draft.protocol = dataset.protocol; m.draft.password = ''; m.status = null; m.devices = null; m.discoveryError = null; m.showAdvanced = false;
        renderModal();
        break;
      }
      case 'access-tab': {
        const m = S.modal; if (!m || m.type !== 'server') break;
        m.draft.accessType = dataset.access === 'remote' ? 'remote' : 'lan';
        m.status = null; m.devices = null; m.discoveryError = null;
        renderModal();
        break;
      }
      case 'toggle-advanced': { const m = S.modal; if (m?.type === 'server') { m.showAdvanced = !m.showAdvanced; renderModal(); } break; }
      case 'show-cover': {
        S.lyricsOpen = false;
        if (S.expanded) renderNowPlaying();
        break;
      }
      case 'show-lyrics': {
        S.lyricsOpen = true;
        prepareLyrics(P?.getCurrentTrack());
        if (S.expanded) renderNowPlaying();
        break;
      }
      case 'open-sound': await openSoundModal(); break;
      case 'eq-toggle': {
        S.sound.eq.enabled = !S.sound.eq.enabled;
        applySoundSettings({ persist: true });
        if (S.modal?.type === 'sound') refreshSoundModalState();
        break;
      }
      case 'eq-preset': {
        const preset = dataset.preset;
        if (preset && Object.prototype.hasOwnProperty.call(AudioCore.EQ_PRESETS, preset)) {
          S.sound.eq.gains = AudioCore.presetGains(preset);
          S.sound.eq.preset = preset;
          S.sound.eq.enabled = preset !== 'flat';
          S.sound.eq.preampDb = 0;
          applySoundSettings({ persist: true });
          if (S.modal?.type === 'sound') refreshSoundModalState();
        }
        break;
      }
      case 'eq-reset': {
        S.sound.eq.enabled = false;
        S.sound.eq.preset = 'flat';
        S.sound.eq.gains = AudioCore.presetGains('flat');
        S.sound.eq.preampDb = 0;
        S.sound.eq.autoHeadroom = true;
        applySoundSettings({ persist: true });
        if (S.modal?.type === 'sound') refreshSoundModalState();
        break;
      }
      case 'loudness-mode': {
        const mode = ['off', 'track', 'album'].includes(dataset.mode) ? dataset.mode : 'off';
        if (S.sound.loudness.mode !== mode) {
          S.sound.loudness.mode = mode;
          S.loudnessAutoScanTried = false;
          applySoundSettings({ persist: true });
          if (S.modal?.type === 'sound') refreshSoundModalState();
          maybeAutoLoudnessScan();
        }
        break;
      }
      case 'gapless-toggle': {
        S.sound.gapless = !S.sound.gapless;
        applySoundSettings({ persist: true });
        if (S.modal?.type === 'sound') refreshSoundModalState();
        break;
      }
      case 'loudness-scan': await startLoudnessScan(dataset.force === '1'); break;
      case 'loudness-cancel': await cancelLoudnessScan(); break;
      case 'reload-lyrics': {
        const track = P?.getCurrentTrack();
        if (track) { S.lyricsCache.delete(track.id); S.lyrics = null; prepareLyrics(track); if (S.expanded) renderNowPlaying(); }
        break;
      }
      case 'lyric-seek': {
        const ms = Number(dataset.time);
        if (Number.isFinite(ms) && P?.getCurrentTrack()) {
          P.seek(ms / 1000).catch((err) => toast(err.message || '跳转失败。', 'error'));
          S.lyricActive = -2;
          syncLyricsUI(ms / 1000);
        }
        break;
      }
      case 'open-lyrics': {
        S.lyricsOpen = true;
        openNowPlaying(false);
        break;
      }
      case 'open-volume': openVolumePopover(el); break;
      case 'modal-discover': await runModalDiscovery(); break;
      case 'use-device': useDevice(dataset.index); break;
      case 'server-submit': await submitServerForm(); break;
      case 'add-local-music': await addLocalMusicFromSidebar(); break;
      case 'add-netdisk-music': openSourceManager('netdisk'); break;
      case 'netdisk-115-start': await start115Login(S.modal); break;
      case 'netdisk-115-refresh': await start115Login(S.modal); break;
      case 'netdisk-115-open': {
        const existing = serverById(dataset.id) || S.servers.find((server) => server.protocol === '115');
        if (existing) { closeModal(); openFolderPicker(existing, '/'); }
        break;
      }
      case 'netdisk-115-reauth': {
        const m = S.modal;
        if (m?.type === 'netdisk') {
          const existing = S.servers.find((server) => server.protocol === '115');
          if (existing) m.serverId = existing.id;
          await start115Login(m);
        }
        break;
      }
      case 'open-metadata-scan': await openMetadataScan(); break;
      case 'metadata-start': await startMetadataScan(); break;
      case 'metadata-cancel': {
        const m = S.modal;
        if (m?.type === 'metadata' && m.stage === 'scanning' && !m.canceling) {
          m.canceling = true; renderModal();
          try { await H.invoke('metadata.cancel'); }
          catch (error) { if (S.modal === m) { m.canceling = false; renderModal(); toast(error.message || '取消扫描失败。', 'error'); } }
        }
        break;
      }
      case 'metadata-filter': {
        const m = S.modal;
        if (m?.type === 'metadata' && m.stage === 'ready') { m.filter = dataset.filter || 'all'; renderModal(); }
        break;
      }
      case 'metadata-retry': await openMetadataScan({ serverId: S.modal?.serverId || undefined }); break;
      case 'server-open': await handleServerOpen(dataset.id); break;
      case 'server-menu': { const anchor = el.closest('.server-item')?.querySelector('.server-menu-btn') || el; openServerMenu(dataset.id, anchor); break; }
      case 'folder-open': { const m = S.modal; if (m?.type === 'folder') { m.path = dataset.path; await loadFolder(); } break; }
      case 'folder-up': { const m = S.modal; if (m?.type === 'folder' && m.data?.parent) { m.path = m.data.parent; await loadFolder(); } break; }
      case 'folder-go': { const m = S.modal; if (m?.type === 'folder') { m.path = dataset.path; await loadFolder(); } break; }
      case 'folder-refresh': await loadFolder(); break;
      case 'folder-scan': await scanCurrentFolder(); break;
      case 'confirm-submit': await confirmModalSubmit(); break;
      case 'favorite': event.stopPropagation(); await handleFavorite(dataset.id); break;
      case 'track-menu': event.stopPropagation(); openTrackMenu(dataset.id, el); break;
      case 'play-row': playFromList(dataset.list, dataset.id); break;
      case 'play-list': playAllFromList(dataset.list, false); break;
      case 'shuffle-list': playAllFromList(dataset.list, true); break;
      case 'play-album': { event.stopPropagation(); playAlbumByParam(dataset.album); break; }
      case 'open-album': navigate('album', { album: dataset.album }); break;
      case 'open-artist': { const name = dataset.name; if (name && S.artistMap.has(name)) navigate('artist', { name }); else navigate('artists'); break; }
      case 'set-filter': S.filter = dataset.filter || 'all'; S.view = 'library'; S.params = {}; S.listLimit = LIST_PAGE_SIZE; if (S.query) clearSearchInput(); renderSidebar(); renderMobileNav(); renderView({ preserveScroll: false, animate: false }); break;
      case 'toggle-play': await P.toggle(); break;
      case 'prev': await P.previous(); break;
      case 'next': await P.next(); break;
      case 'toggle-shuffle': P.toggleShuffle(); if (!S.query && S.view !== 'queue') syncPlayerUI(); break;
      case 'cycle-repeat': P.cycleRepeat(); syncPlayerUI(); break;
      case 'expand-player': openNowPlaying(false); break;
      case 'open-now-playing': openNowPlaying(false); break;
      case 'close-now-playing': closeNowPlaying(); break;
      case 'toggle-np-queue': toggleNowQueue(); break;
      case 'close-np-queue': toggleNowQueue(false); break;
      case 'jump-queue': {
        event.stopPropagation();
        if (dataset.id === P.state.currentTrackId) await P.toggle();
        else await P.jumpTo(dataset.id);
        break;
      }
      case 'remove-queue': event.stopPropagation(); P.removeFromQueue(dataset.id); syncPlayerUI(); break;
      case 'clear-upcoming': P.clearUpcoming(); syncPlayerUI(); break;
      case 'toggle-mute': {
        if ((P.volume || 0) > 0) { P._lastNonZeroVolume = P.volume; await P.setVolume(0); }
        else await P.setVolume(P._lastNonZeroVolume || 0.8);
        break;
      }
      default: break;
    }
  }

  function handleMenuAction(action, el) {
    const popover = S.popover; if (!popover) return;
    closePopover();
    if (popover.type === 'server') {
      const server = serverById(popover.serverId); if (!server) return;
      if (action === 'server-sync') syncServer(server);
      else if (action === 'server-choose') openFolderPicker(server, '/');
      else if (action === 'server-edit') openEditServer(server.id);
      else if (action === 'server-reauth') openNetdiskChooser({ serverId: server.id });
      else if (action === 'server-remove') openRemoveServer(server.id);
      return;
    }
    if (popover.type === 'track') {
      const trackId = popover.trackId; const track = S.tracksById.get(trackId); if (!track) return;
      if (action === 'track-play') {
        const ids = S.tracks.map((item) => item.id); P.playTrack(trackId, ids).catch((err) => toast(err.message || '无法开始播放。', 'error'));
      } else if (action === 'track-next') {
        if (P.queueNext(trackId)) toast(`已将「${track.title}」设为下一首播放。`, 'success', 2200);
      } else if (action === 'track-favorite') handleFavorite(trackId);
      else if (action === 'track-album') { if (S.albumMap.has(U.albumKey(track))) navigate('album', { album: encodeURIComponent(U.albumKey(track)) }); }
      else if (action === 'track-remove') { P.removeFromQueue(trackId); syncPlayerUI(); }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Player events                                                       */
  /* ------------------------------------------------------------------ */

  function bindPlayerEvents() {
    P.on('state', (state) => {
      if (state.status === 'playing') S.lastPlayerErrorToast = null;
      if (state.status === 'playing') scheduleNextPrefetch(state.currentTrackId);
      if (state.status === 'error' && state.error && state.error !== S.lastPlayerErrorToast) {
        S.lastPlayerErrorToast = state.error;
        toast(state.error, 'error', 5200);
      }
      const statusChanged = state.status !== S.lastStatus;
      S.lastStatus = state.status;
      syncPlayerAutoHideForState(state, statusChanged);
      syncSidebarAutoHideForState(state, statusChanged);
        if (statusChanged && !S.query && S.view === 'queue') {
          renderView({ preserveScroll: true, animate: false });
        }
      syncPlayerUI();
      syncRowStates();
      if (S.modal?.type === 'sound') {
        const currentText = document.querySelector('[data-loudness-current]');
        if (currentText) currentText.textContent = loudnessCurrentText();
      }
    });
    P.on('trackchange', () => {
      prepareLyrics(P.getCurrentTrack());
      renderPlayerBar();
      renderNowPlaying();
      syncPlayerUI();
      syncRowStates();
      if (S.expanded) { const root = $('#now-playing'); if (root) { root.classList.toggle('is-open', true); } }
      refreshSoundModalDynamic();
    });
    P.on('queue', () => {
      renderSidebar();
      renderMobileNav();
      if (S.view === 'queue' && !S.query) renderView({ preserveScroll: true, animate: false });
      if (S.view === 'settings' && !S.query) renderView({ preserveScroll: true, animate: false });
      if (S.expanded) renderNowPlayingQueue();
      syncRowStates();
    });
  }

  function scheduleNextPrefetch(currentId) {
    if (S.prefetchTimer) { window.clearTimeout(S.prefetchTimer); S.prefetchTimer = null; }
    S.prefetchTimer = window.setTimeout(() => {
      S.prefetchTimer = null;
      if (!P || P.state.status !== 'playing' || P.state.currentTrackId !== currentId) return;
      const index = P.queue.indexOf(currentId);
      if (index < 0 || !P.queue.length) return;
      const nextId = P.queue[index + 1] || (P.repeat === 'all' ? P.queue[0] : null);
      if (!nextId || nextId === currentId) return;
      const nextTrack = S.tracksById.get(nextId);
      if (!nextTrack || !window.AriaPlayer?.needsTranscode?.(nextTrack)) return;
      if (S.prefetching.has(nextId)) return;
      S.prefetching.add(nextId);
      H.invoke('stream.prefetch', { trackId: nextId }).catch(() => {}).finally(() => S.prefetching.delete(nextId));
    }, 1200);
  }

  /* ------------------------------------------------------------------ */
  /* DOM event wiring                                                    */
  /* ------------------------------------------------------------------ */

  function isSlider(target) { return target && target.matches && target.matches('[data-seek]'); }

  function onDocumentClick(event) {
    const menuEl = event.target.closest?.('[data-menu-action]');
    if (menuEl) { event.preventDefault(); handleMenuAction(menuEl.dataset.menuAction, menuEl); return; }
    const actionEl = event.target.closest?.('[data-action]');
    if (actionEl) {
      if (actionEl.dataset.action === 'hero-play' && actionEl.classList.contains('wall-tile')) {
        event.preventDefault();
        if (event.detail > 1) return; // second click belongs to the double-click gesture
        scheduleWallTileActivate(actionEl);
        return;
      }
      const promise = handleAction(actionEl.dataset.action, actionEl, event);
      if (promise && typeof promise.catch === 'function') promise.catch((err) => { console.error('[aria action]', err); toast(err.message || '操作失败，请稍后重试。', 'error'); });
      return;
    }
    if (S.popover && !event.target.closest?.('#popover-root')) closePopover();
  }

  function onDocumentInput(event) {
    const target = event.target;
    if (!target || !target.matches) return;
    if (S.modal && S.modal.type === 'server' && target.dataset.field !== undefined) {
      S.modal.draft[target.dataset.field] = target.value;
      return;
    }
    if (target.matches('[data-eq-band]')) {
      if (!S.sound.eq.enabled) return;
      const index = Number(target.dataset.eqBand);
      if (!Number.isInteger(index) || index < 0 || index >= AudioCore.EQ_BANDS.length) return;
      const value = clamp(Number(target.value) || 0, AudioCore.EQ_MIN_DB, AudioCore.EQ_MAX_DB);
      S.sound.eq.gains[index] = value;
      S.sound.eq.preset = 'custom';
      for (const chip of document.querySelectorAll('.eq-preset[data-preset]')) {
        chip.classList.remove('is-active');
        chip.setAttribute('aria-pressed', 'false');
      }
      const row = document.querySelector('.eq-presets');
      if (row && !row.querySelector('.eq-preset-current')) row.insertAdjacentHTML('beforeend', '<span class="eq-preset eq-preset-current">自定义</span>');
      target.style.setProperty('--fill', `${((value - AudioCore.EQ_MIN_DB) / (AudioCore.EQ_MAX_DB - AudioCore.EQ_MIN_DB)) * 100}%`);
      applySoundSettings();
      refreshSoundModalDynamic();
      return;
    }
    if (target.matches('[data-eq-preamp]')) {
      S.sound.eq.preampDb = clamp(Number(target.value) || 0, AudioCore.PREAMP_MIN_DB, 0);
      target.style.setProperty('--fill', `${((S.sound.eq.preampDb - AudioCore.PREAMP_MIN_DB) / -AudioCore.PREAMP_MIN_DB) * 100}%`);
      applySoundSettings();
      refreshSoundModalDynamic();
      return;
    }
    if (target.id === 'recursive-check' && S.modal && S.modal.type === 'folder') {
      S.modal.recursive = target.checked;
      const btn = $('#folder-scan-btn'); const hint = $('[data-folder-count]');
      if (btn) btn.innerHTML = `${ICON('sparkles', 16)} ${S.modal.recursive ? '扫描此文件夹' : '扫描当前目录'}`;
      if (hint) { const fileCount = S.modal.data?.files?.length || 0; hint.textContent = S.modal.recursive ? `会扫描当前文件夹及所有子文件夹中的音频${fileCount ? `（当前目录 ${fileCount} 首）` : ''}` : `只扫描当前文件夹${fileCount ? `（${fileCount} 首音频）` : ''}`; }
      return;
    }
    if (isSlider(target)) {
      const state = P.state; const track = P.getCurrentTrack();
      const duration = track ? Math.max(Number(state.duration) || 0, (Number(track.durationMs) || 0) / 1000) : 0;
      S.seekDraft = duration > 0 ? (Number(target.value) / 1000) * duration : 0;
      syncProgressUI();
      return;
    }
    if (target.matches('[data-volume]')) {
      P.setVolume((Number(target.value) || 0) / 100);
    }
  }

  function onDocumentChange(event) {
    const target = event.target;
    if (!target || !target.matches) return;
    if (target.id === 'poster-file-input') {
      const files = target.files ? Array.from(target.files) : [];
      target.value = '';
      if (files.length) handlePosterFiles(files);
      return;
    }
    if (target.id === 'sort-select') {
      S.sort = target.value || 'default';
      S.listLimit = LIST_PAGE_SIZE;
      renderView({ preserveScroll: false, animate: false });
      return;
    }
    if (target.id === 'eq-headroom') {
      S.sound.eq.autoHeadroom = Boolean(target.checked);
      applySoundSettings({ persist: true });
      refreshSoundModalDynamic();
      return;
    }
    if (target.matches('[data-eq-band], [data-eq-preamp]')) {
      persistSoundSettings();
      return;
    }
    if (target.matches('[data-seek]')) {
      const draft = S.seekDraft;
      if (draft === null) return;
      const state = P.state; const track = P.getCurrentTrack();
      const duration = track ? Math.max(Number(state.duration) || 0, (Number(track.durationMs) || 0) / 1000) : 0;
      const value = clamp(Number(draft) || 0, 0, duration || Number.MAX_SAFE_INTEGER);
      P.seek(value).then(() => { if (S.seekDraft === draft) S.seekDraft = null; syncProgressUI(); }).catch(() => { if (S.seekDraft === draft) S.seekDraft = null; });
      return;
    }
    if (target.id === 'recursive-check' && S.modal && S.modal.type === 'folder') {
      S.modal.recursive = target.checked;
    }
    if (S.modal && S.modal.type === 'metadata' && S.modal.stage === 'ready') {
      if (target.matches('[data-meta-track]')) {
        S.modal.selected[target.dataset.metaTrack] = target.checked;
        updateMetaSelectionUI();
        return;
      }
      if (target.id === 'meta-select-all') {
        for (const candidate of S.modal.candidates) S.modal.selected[candidate.id] = target.checked;
        for (const box of document.querySelectorAll('[data-meta-track]')) box.checked = target.checked;
        updateMetaSelectionUI();
        return;
      }
    }
  }

  function onDocumentKeydown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      const input = $('#search-input'); if (input) { input.focus(); input.select(); }
      return;
    }
    if (event.key === 'Escape') {
      if (S.popover) { closePopover(); event.preventDefault(); return; }
      if (S.modal) { closeModal(); event.preventDefault(); return; }
      if (S.expanded) { if (S.queueOpen) toggleNowQueue(false); else closeNowPlaying(); event.preventDefault(); return; }
      if (S.query) { clearSearch(); event.preventDefault(); return; }
      return;
    }
    if (event.key === 'Enter' && S.modal?.type === 'server' && event.target?.matches?.('#server-form-area input')) {
      event.preventDefault();
      submitServerForm();
      return;
    }
    const target = event.target;
    const isText = target && target.matches && target.matches('input, textarea, select, [contenteditable="true"]');
    if (!isText && (event.key === 'Enter' || event.key === ' ') && target && target.closest) {
      const interactive = target.closest('[data-action]');
      if (interactive && interactive.tagName !== 'BUTTON' && interactive !== target) {
        // Only keyboard-activate rows/cards themselves, not a nested child control.
        if (!('action' in target.dataset) && target.getAttribute('role') === 'button') {
          event.preventDefault(); target.click(); return;
        }
      }
      if (interactive && interactive === target && interactive.tagName !== 'BUTTON' && interactive.tagName !== 'A') {
        event.preventDefault(); interactive.click(); return;
      }
    }
    if (event.code === 'Space' && !isText && !(target && target.closest && target.closest('button, [role="button"], a'))) {
      if (P && P.getCurrentTrack()) { event.preventDefault(); P.toggle().catch(() => {}); }
      return;
    }
    if (event.altKey && !isText && P && P.getCurrentTrack()) {
      if (event.key === 'ArrowRight') { event.preventDefault(); P.seek(P.estimatePosition() + 5).catch(() => {}); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); P.seek(P.estimatePosition() - 5).catch(() => {}); }
    }
  }

  function bindEvents() {
    bindPlayerAutoHide();
    bindSidebarAutoHide();
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('input', onDocumentInput);
    document.addEventListener('change', onDocumentChange);
    document.addEventListener('keydown', onDocumentKeydown);
    document.addEventListener('dragover', (event) => {
      const zone = event.target?.closest?.('#poster-dropzone');
      if (!zone) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      zone.classList.add('is-dragover');
    });
    document.addEventListener('dragleave', (event) => {
      const zone = event.target?.closest?.('#poster-dropzone');
      if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove('is-dragover');
    });
    document.addEventListener('drop', (event) => {
      const zone = event.target?.closest?.('#poster-dropzone');
      if (!zone) return;
      event.preventDefault();
      zone.classList.remove('is-dragover');
      const files = event.dataTransfer?.files;
      if (files && files.length) handlePosterFiles(files);
    });
    const viewEl = $('#view');
    viewEl?.addEventListener('scroll', () => { if (S.popover) closePopover(); }, { passive: true });
    window.addEventListener('resize', () => { if (S.popover) closePopover(); });
    window.addEventListener('beforeunload', () => { if (P) P._persist(true); });
  }

  function handleHostEvent(event) {
    if (!event) return;
    if (event.type === 'scan') updateScanBanner(event);
    else if (event.type === 'loudness') applyLoudnessFull(event.state);
    else if (event.type === 'loudness-progress') applyLoudnessProgress(event.state);
    else if (event.type === 'metadata-scan') {
      const m = S.modal;
      if (m?.type === 'metadata' && m.stage === 'scanning' && event.phase === 'scanning') {
        updateMetadataScanProgress(event);
      }
    }
    else if (event.type === 'update') applyUpdateState(event.state);
    else if (event.type === 'window') {
      if (event.resizing !== undefined) setWindowResizing(Boolean(event.resizing));
      if (event.maximized !== undefined) document.documentElement.classList.toggle('window-maximized', Boolean(event.maximized));
    }
  }

  let windowResizeClassTimer = null;
  function setWindowResizing(active) {
    window.clearTimeout(windowResizeClassTimer);
    if (active) {
      document.body.classList.add('is-resizing');
      windowResizeClassTimer = window.setTimeout(() => document.body.classList.remove('is-resizing'), 260);
    } else {
      windowResizeClassTimer = window.setTimeout(() => document.body.classList.remove('is-resizing'), 90);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Initialization                                                      */
  /* ------------------------------------------------------------------ */

  async function init() {
    if (started) return;
    started = true;
    try { S.sidebarHidden = localStorage.getItem('aria.sidebarHidden') === '1'; } catch { S.sidebarHidden = false; }
    document.body.classList.toggle('sidebar-hidden', Boolean(S.sidebarHidden));
    document.body.classList.add(`platform-${H.platform}`);
    mountTopbar();
    bindEvents();
    renderBackdropPosterWall();
    const posterCustomPromise = PosterWall ? PosterWall.loadCustom().catch(() => []) : Promise.resolve([]);
    window.addEventListener('resize', () => setWindowResizing(true));
    H.onEvent(handleHostEvent);
    let boot;
    try { boot = await H.invoke('app.bootstrap'); }
    catch (error) {
      $('#view').innerHTML = `<div class="boot-error"><h2>暂时打不开音乐资料库</h2><p>${esc(error.message || '未知错误')}</p><button class="btn accent" data-action="retry-boot">${ICON('refresh', 16)} 重新尝试</button></div>`;
      $('#view').addEventListener('click', (event) => { if (event.target.closest('[data-action="retry-boot"]')) location.reload(); });
      return;
    }
    S.platform = boot.platform || H.platform;
    S.capabilities = boot.capabilities || {};
    if (S.capabilities.acrylic) {
      document.documentElement.classList.add('uses-acrylic');
      document.body.classList.add('uses-acrylic');
    }
    S.version = boot.version || S.version;
    S.update = boot.update && typeof boot.update === 'object' ? boot.update : null;
    S.servers = Array.isArray(boot.servers) ? boot.servers : [];
    S.tracks = Array.isArray(boot.tracks) ? boot.tracks : [];
    S.favorites = Array.isArray(boot.favorites) ? boot.favorites : [];
    S.customPosters = await posterCustomPromise;
    renderBackdropPosterWall();
    S.loudness = normalizeLoudnessState(boot.loudness);
    document.body.classList.add(`platform-${S.platform}`);
    if (S.platform === 'desktop') {
      H.invoke('window.state')
        .then((state) => document.documentElement.classList.toggle('window-maximized', Boolean(state?.maximized)))
        .catch(() => {});
    }
    rebuildDerived();
    P = new window.AriaPlayer.PlayerController({ host: H, tracks: S.tracks });
    bindPlayerEvents();
    P.setSoundSettings(S.sound);
    P.setGainTable(S.loudness.entries);
    if (boot.debug) {
      window.__ariaDebug = {
        get player() { return P; },
        get engine() { return P?.engine; },
        get sound() { return S.sound; },
        get loudness() { return S.loudness; },
      };
    }
    prepareLyrics(P.getCurrentTrack());
    renderSidebar();
    renderUpdateShortcut();
    renderMobileNav();
    updateTopbar();
    renderView({ preserveScroll: false, animate: true });
    renderPlayerBar();
    renderNowPlaying();
    syncPlayerUI();
    syncRowStates();
    startProgressLoop();
    maybeAutoOpenUpdate();
    window.setTimeout(() => maybeAutoLoudnessScan(), 900);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
