/*
 * 听屿 · 动态海报墙（桌面端与官网共用）
 * ------------------------------------------------------------------
 * 36 张 1980–90 年代华语经典唱片封面（1982–1996）：邓丽君、罗大佑、苏芮、
 * 崔健、王菲、张学友、Beyond……照片文件随应用/官网本地打包，不在运行时
 * 联网拉图。封面版权归原唱片公司及权利人所有，仅作听屿空场背景展示。
 *
 * window.TingyuPosterWall:
 *   DEFAULT_POSTERS / MAX_CUSTOM
 *   renderWall(container, posters, options)
 *   cardHtml(item, index, { clone })
 *   loadCustom() / saveCustom(list) / addFiles(files, existing) / dataUrlForFile(file)
 */
(function () {
  'use strict';

  const MAX_CUSTOM = 12;
  const DB_NAME = 'tingyu-poster-wall';
  const DB_STORE = 'photos';
  const DB_KEY = 'wall';
  const FALLBACK_KEY = 'tingyu.posterWall.custom.v1';

  const DEFAULT_POSTERS = [
    { id: 'p01', src: 'assets/posters/poster-01.webp', title: '淡淡幽情', artist: '邓丽君', year: '1983', tag: '1983', clean: true, accent: '#ffcf99' },
    { id: 'p02', src: 'assets/posters/poster-02.webp', title: '之乎者也', artist: '罗大佑', year: '1982', tag: '1982', clean: true, accent: '#e6b07a' },
    { id: 'p03', src: 'assets/posters/poster-03.webp', title: '搭错车', artist: '苏芮', year: '1983', tag: '1983', clean: true, accent: '#d8c8bd' },
    { id: 'p04', src: 'assets/posters/poster-04.webp', title: '生命中的精灵', artist: '李宗盛', year: '1986', tag: '1986', clean: true, accent: '#e2b166' },
    { id: 'p05', src: 'assets/posters/poster-05.webp', title: '狼的专辑', artist: '齐秦', year: '1985', tag: '1985', clean: true, accent: '#e4b369' },
    { id: 'p06', src: 'assets/posters/poster-06.webp', title: '一场游戏一场梦', artist: '王杰', year: '1987', tag: '1987', clean: true, accent: '#e1474c' },
    { id: 'p07', src: 'assets/posters/poster-07.webp', title: '偏偏喜欢你', artist: '陈百强', year: '1983', tag: '1983', clean: true, accent: '#e7c799' },
    { id: 'p08', src: 'assets/posters/poster-08.webp', title: '爱的根源', artist: '谭咏麟', year: '1984', tag: '1984', clean: true, accent: '#e4a671' },
    { id: 'p09', src: 'assets/posters/poster-09.webp', title: '烈焰红唇', artist: '梅艳芳', year: '1987', tag: '1987', clean: true, accent: '#f07388' },
    { id: 'p10', src: 'assets/posters/poster-10.webp', title: '永远是你的朋友', artist: '陈慧娴', year: '1989', tag: '1989', clean: true, accent: '#dfbb82' },
    { id: 'p11', src: 'assets/posters/poster-11.webp', title: '秘密警察', artist: 'Beyond', year: '1988', tag: '1988', clean: true, accent: '#c8a170' },
    { id: 'p12', src: 'assets/posters/poster-12.webp', title: '爱', artist: '小虎队', year: '1991', tag: '1991', clean: true, accent: '#a8a0ff' },
    { id: 'p13', src: 'assets/posters/poster-13.webp', title: '新长征路上的摇滚', artist: '崔健', year: '1989', tag: '1989', clean: true, accent: '#f04747' },
    { id: 'p14', src: 'assets/posters/poster-14.webp', title: '梦回唐朝', artist: '唐朝乐队', year: '1992', tag: '1992', clean: true, accent: '#e0413d' },
    { id: 'p15', src: 'assets/posters/poster-15.webp', title: '黑豹', artist: '黑豹乐队', year: '1991', tag: '1991', clean: true, accent: '#b8a6a1' },
    { id: 'p16', src: 'assets/posters/poster-16.webp', title: '黑梦', artist: '窦唯', year: '1994', tag: '1994', clean: true, accent: '#92a69a' },
    { id: 'p17', src: 'assets/posters/poster-17.webp', title: '天空', artist: '王菲', year: '1994', tag: '1994', clean: true, accent: '#9ed4f2' },
    { id: 'p18', src: 'assets/posters/poster-18.webp', title: '吻别', artist: '张学友', year: '1993', tag: '1993', clean: true, accent: '#ff9a7d' },
    { id: 'p19', src: 'assets/posters/poster-19.webp', title: '爱上一个不回家的人', artist: '林忆莲', year: '1990', tag: '1990', clean: true, accent: '#f2b892' },
    { id: 'p20', src: 'assets/posters/poster-20.webp', title: '白天不懂夜的黑', artist: '那英', year: '1995', tag: '1995', clean: true, accent: '#f0b7bf' },
    { id: 'p21', src: 'assets/posters/poster-21.webp', title: '渴望', artist: '毛阿敏', year: '1991', tag: '1991', clean: true, accent: '#f29eaa' },
    { id: 'p22', src: 'assets/posters/poster-22.webp', title: '让我欢喜让我忧', artist: '周华健', year: '1991', tag: '1991', clean: true, accent: '#f0b16a' },
    { id: 'p23', src: 'assets/posters/poster-23.webp', title: '大海', artist: '张雨生', year: '1992', tag: '1992', clean: true, accent: '#f4b44e' },
    { id: 'p24', src: 'assets/posters/poster-24.webp', title: '私房歌', artist: '郑智化', year: '1992', tag: '1992', clean: true, accent: '#7ab9eb' },
    { id: 'p25', src: 'assets/posters/poster-25.webp', title: '心事', artist: '张信哲', year: '1993', tag: '1993', clean: true, accent: '#f3b89e' },
    { id: 'p26', src: 'assets/posters/poster-26.webp', title: '心太软', artist: '任贤齐', year: '1996', tag: '1996', clean: true, accent: '#ecc07b' },
    { id: 'p27', src: 'assets/posters/poster-27.webp', title: '风含情水含笑', artist: '杨钰莹', year: '1993', tag: '1993', clean: true, accent: '#f1b5cb' },
    { id: 'p28', src: 'assets/posters/poster-28.webp', title: '跨越四海的歌声', artist: '费翔', year: '1986', tag: '1986', clean: true, accent: '#e8d2b1' },
    { id: 'p29', src: 'assets/posters/poster-29.webp', title: '潇洒走一回', artist: '叶倩文', year: '1991', tag: '1991', clean: true, accent: '#e4b581' },
    { id: 'p30', src: 'assets/posters/poster-30.webp', title: '此情可待', artist: '蔡琴', year: '1984', tag: '1984', clean: true, accent: '#dcb480' },
    { id: 'p31', src: 'assets/posters/poster-31.webp', title: '跟你说 听你说', artist: '陈淑桦', year: '1989', tag: '1989', clean: true, accent: '#e8caa4' },
    { id: 'p32', src: 'assets/posters/poster-32.webp', title: '冬季到台北来看雨', artist: '孟庭苇', year: '1992', tag: '1992', clean: true, accent: '#98bce3' },
    { id: 'p33', src: 'assets/posters/poster-33.webp', title: '我想有个家', artist: '潘美辰', year: '1990', tag: '1990', clean: true, accent: '#d7c19a' },
    { id: 'p34', src: 'assets/posters/poster-34.webp', title: '其实你不懂我的心', artist: '童安格', year: '1989', tag: '1989', clean: true, accent: '#c2b6a2' },
    { id: 'p35', src: 'assets/posters/poster-35.webp', title: '让我一次爱个够', artist: '庾澄庆', year: '1989', tag: '1989', clean: true, accent: '#f08449' },
    { id: 'p36', src: 'assets/posters/poster-36.webp', title: '请把我的情感带回家', artist: '郭富城', year: '1990', tag: '1990', clean: true, accent: '#eca677' },
  ];

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function defaults() {
    return DEFAULT_POSTERS.map((item) => ({ ...item }));
  }

  function normalizePoster(item, index) {
    if (!item || typeof item.src !== 'string' || !item.src) return null;
    return {
      id: String(item.id || `poster-${index}`),
      src: item.src,
      title: String(item.title || item.name || '未命名海报'),
      artist: String(item.artist || '我的海报'),
      year: String(item.year || ''),
      tag: String(item.tag || 'MY WALL'),
      accent: String(item.accent || '#f0c18a'),
      clean: item.clean === true,
      custom: Boolean(item.custom),
    };
  }

  function normalizeList(posters) {
    const list = Array.isArray(posters) ? posters.map(normalizePoster).filter(Boolean) : [];
    return list.length ? list : defaults();
  }

  function palette(index) {
    const palettes = [
      ['#261847', '#8d3665', '#ee8c74'],
      ['#0b2c43', '#1e6680', '#9ce4d0'],
      ['#221d34', '#5b426f', '#ffb091'],
      ['#381b27', '#8e3d3d', '#ffcf85'],
      ['#162e3e', '#376a72', '#c2e8df'],
      ['#25213d', '#514a8d', '#bcb9ff'],
    ];
    return palettes[Math.abs(Number(index) || 0) % palettes.length];
  }

  function cardHtml(item, index, options = {}) {
    const poster = normalizePoster(item, index) || normalizePoster(DEFAULT_POSTERS[index % DEFAULT_POSTERS.length], index);
    const colors = palette(index);
    const number = String(((Number(index) || 0) % 99) + 1).padStart(2, '0');
    const clone = Boolean(options.clone);
    const extraClass = options.className ? ` ${options.className}` : '';
    const coverClass = poster.clean ? ' poster-card--cover' : '';
    const label = poster.year ? `${poster.title} · ${poster.artist} · ${poster.year}` : `${poster.title} · ${poster.artist}`;
    if (poster.clean) {
      return `<article class="poster-card poster-card--cover${extraClass}" data-poster-id="${escapeHtml(poster.id)}" data-poster-kind="cover" title="${escapeHtml(label)}"${clone ? ' data-poster-clone="1" aria-hidden="true"' : ''} style="--poster-bg:linear-gradient(145deg,${colors[0]} 0%,${colors[1]} 55%,${colors[2]} 100%)">
      <img class="poster-card-img" src="${escapeHtml(poster.src)}" alt="" draggable="false" decoding="async" loading="eager">
    </article>`;
    }
    return `<article class="poster-card${extraClass}" data-poster-id="${escapeHtml(poster.id)}" data-poster-kind="photo" title="${escapeHtml(label)}"${clone ? ' data-poster-clone="1" aria-hidden="true"' : ''} style="--poster-accent:${escapeHtml(poster.accent)};--poster-bg:linear-gradient(145deg,${colors[0]} 0%,${colors[1]} 55%,${colors[2]} 100%)">
      <img class="poster-card-img" src="${escapeHtml(poster.src)}" alt="" draggable="false" decoding="async" loading="eager">
      <span class="poster-card-wash" aria-hidden="true"></span>
      <span class="poster-card-tag">${escapeHtml(poster.tag)}</span>
      <span class="poster-card-no" aria-hidden="true">${number}</span>
      <div class="poster-card-copy">
        <span class="poster-card-rule" aria-hidden="true"></span>
        <strong class="poster-card-title">${escapeHtml(poster.title)}</strong>
        <span class="poster-card-artist">${escapeHtml(poster.artist)}</span>
        <span class="poster-card-foot"><i aria-hidden="true"></i>${escapeHtml(poster.artist === '我的海报' ? 'MY POSTER WALL' : 'TINGYU LIVE SESSIONS')}</span>
      </div>
    </article>`;
  }

  function columnItems(list, col, perColumn) {
    const len = list.length;
    if (!len) return [];
    const out = [];
    // A small deterministic walk through the deck keeps adjacent columns out
    // of sync and makes the wall feel curated rather than like a single tiled
    // image repeated ten times.
    const step = len > 6 ? 7 : 1;
    for (let row = 0; row < perColumn; row += 1) {
      out.push(list[(col * 5 + row * step) % len]);
    }
    return out;
  }

  function renderWall(container, posters, options = {}) {
    if (!container) return;
    const list = normalizeList(posters);
    const columns = Math.max(1, Math.min(12, Number(options.columns) || 10));
    const perColumn = Math.max(3, Math.min(10, Number(options.perColumn) || 5));
    const compact = Boolean(options.compact);
    const baseDuration = Number(options.duration) || 84;
    const parts = [];
    for (let col = 0; col < columns; col += 1) {
      const items = columnItems(list, col, perColumn);
      const visible = items.map((item, i) => cardHtml(item, list.indexOf(item) < 0 ? i : list.indexOf(item), {})).join('');
      const clones = items.map((item, i) => cardHtml(item, list.indexOf(item) < 0 ? i : list.indexOf(item), { clone: true })).join('');
      const direction = col % 2 === 0 ? 'down' : 'up';
      const duration = baseDuration + (col % 5) * 7 + Math.round((col % 3) * 2.5);
      const delay = -((col * 11.7 + 5.2) % duration);
      parts.push(`<div class="poster-theater-col ${direction}" style="--poster-dur:${duration}s;--poster-delay:${delay.toFixed(1)}s"><div class="poster-theater-track">${visible}${clones}</div></div>`);
    }
    container.innerHTML = `<div class="poster-theater${compact ? ' poster-theater--compact' : ''}"${compact ? ` style="--poster-cols:${columns}"` : ''} aria-hidden="true">${parts.join('')}</div>`;
    container.dataset.posterCount = String(list.length);
    container.dataset.posterColumns = String(columns);
  }

  /* ---- Local photo library: compressed images in IndexedDB, local only. ---- */

  function readFallback() {
    try {
      const parsed = JSON.parse(localStorage.getItem(FALLBACK_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.map(normalizePoster).filter(Boolean).slice(0, MAX_CUSTOM) : [];
    } catch { return []; }
  }

  function writeFallback(list) {
    try {
      if (list.length) localStorage.setItem(FALLBACK_KEY, JSON.stringify(list));
      else localStorage.removeItem(FALLBACK_KEY);
      return true;
    } catch { return false; }
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('IndexedDB unavailable')); return; }
      let request;
      try { request = indexedDB.open(DB_NAME, 1); } catch (error) { reject(error); return; }
      request.onupgradeneeded = () => {
        try {
          if (!request.result.objectStoreNames.contains(DB_STORE)) request.result.createObjectStore(DB_STORE);
        } catch { /* handled by onerror */ }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open photo library'));
      request.onblocked = () => reject(new Error('Photo library is busy'));
    });
  }

  function idbGet() {
    return openDb().then((db) => new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).get(DB_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Unable to read photos'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      } catch (error) { db.close(); reject(error); }
    }));
  }

  function idbSet(list) {
    return openDb().then((db) => new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(DB_STORE, 'readwrite');
        const store = tx.objectStore(DB_STORE);
        if (list.length) store.put(list, DB_KEY); else store.delete(DB_KEY);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error || new Error('Unable to save photos')); };
        tx.onabort = () => { db.close(); reject(tx.error || new Error('Unable to save photos')); };
      } catch (error) { db.close(); reject(error); }
    }));
  }

  async function loadCustom() {
    try {
      const stored = await idbGet();
      if (Array.isArray(stored) && stored.length) {
        return stored.map(normalizePoster).filter(Boolean).slice(0, MAX_CUSTOM);
      }
      // If IDB is available but empty, still check the small localStorage
      // fallback in case a previous session had to use it.
      return readFallback();
    } catch {
      return readFallback();
    }
  }

  async function saveCustom(list) {
    const clean = (Array.isArray(list) ? list : []).map(normalizePoster).filter(Boolean).slice(0, MAX_CUSTOM);
    try {
      await idbSet(clean);
      try { localStorage.removeItem(FALLBACK_KEY); } catch { /* ignore */ }
      return clean;
    } catch (error) {
      if (!writeFallback(clean)) throw error;
      return clean;
    }
  }

  function readAsObjectUrl(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
      image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('无法识别这张图片')); };
      image.src = url;
    });
  }

  async function dataUrlForFile(file) {
    if (!file || !/^image\//i.test(String(file.type || ''))) throw new Error('不是可识别的图片文件');
    if (file.size > 30 * 1024 * 1024) throw new Error('单张照片请不要超过 30 MB');
    const image = await readAsObjectUrl(file);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error('图片尺寸无效');
    const maxEdge = 1280;
    const scale = Math.min(1, maxEdge / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法处理这张图片');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, w, h);
    let dataUrl = '';
    try { dataUrl = canvas.toDataURL('image/webp', 0.82); } catch { dataUrl = ''; }
    if (!dataUrl || dataUrl.length < 32 || dataUrl.startsWith('data:image/png')) {
      try { dataUrl = canvas.toDataURL('image/jpeg', 0.86); } catch { dataUrl = ''; }
    }
    if (!dataUrl) throw new Error('无法压缩这张图片');
    const stem = String(file.name || '我的照片').replace(/\.[^.]+$/, '').replace(/[_\s]+/g, ' ').trim().slice(0, 22) || '我的照片';
    return { src: dataUrl, title: stem, name: stem };
  }

  async function addFiles(files, existing = []) {
    const current = (Array.isArray(existing) ? existing.slice() : []).map(normalizePoster).filter(Boolean);
    const input = Array.from(files || []);
    const result = { photos: current, added: [], skipped: [] };
    for (const file of input) {
      if (current.length >= MAX_CUSTOM) {
        result.skipped.push({ name: file.name || '图片', reason: `最多保存 ${MAX_CUSTOM} 张` });
        continue;
      }
      try {
        const prepared = await dataUrlForFile(file);
        const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        const photo = {
          id, src: prepared.src, title: prepared.title, artist: '我的海报', tag: 'MY WALL',
          accent: '#f3c48b', custom: true, clean: false, year: '',
          fileName: String(file.name || '').slice(0, 80),
        };
        current.push(photo);
        result.added.push(photo);
      } catch (error) {
        result.skipped.push({ name: file.name || '图片', reason: error && error.message ? error.message : '处理失败' });
      }
    }
    result.photos = current;
    return result;
  }

  window.TingyuPosterWall = {
    DEFAULT_POSTERS,
    MAX_CUSTOM,
    defaults,
    renderWall,
    cardHtml,
    normalizeList,
    loadCustom,
    saveCustom,
    addFiles,
    dataUrlForFile,
  };
})();
