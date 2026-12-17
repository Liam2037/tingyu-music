(function () {
  'use strict';

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function pad2(n) { return String(n).padStart(2, '0'); }

  function fmtDuration(seconds) {
    const value = Number(seconds);
    if (!Number.isFinite(value) || value <= 0) return '--:--';
    const total = Math.floor(value);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
  }

  function fmtLongDuration(seconds) {
    const value = Number(seconds);
    if (!Number.isFinite(value) || value <= 0) return '0 分钟';
    const minutes = Math.round(value / 60);
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h > 0 ? `${h} 小时 ${m} 分钟` : `${m} 分钟`;
  }

  function fmtBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value >= 1024 ** 4) return (value / 1024 ** 4).toFixed(2) + ' TB';
    if (value >= 1024 ** 3) return (value / 1024 ** 3).toFixed(value >= 100 ? 1 : 2) + ' GB';
    if (value >= 1024 ** 2) return (value / 1024 ** 2).toFixed(1) + ' MB';
    if (value >= 1024) return Math.round(value / 1024) + ' KB';
    return value + ' B';
  }

  function fmtCount(n) { return new Intl.NumberFormat('zh-CN').format(Number(n) || 0); }

  function hashString(input) {
    let hash = 2166136261;
    const text = String(input || '');
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  const GRADIENTS = [
    ['#ff9966', '#ff5e62', '#b23a78'],
    ['#7f7fd5', '#86a8e7', '#91eae4'],
    ['#f6d365', '#fda085', '#d76d77'],
    ['#30cfd0', '#330867', '#5b4b8a'],
    ['#a18cd1', '#fbc2eb', '#7795f8'],
    ['#ffecd2', '#fcb69f', '#e56b6f'],
    ['#4facfe', '#00f2fe', '#4053d6'],
    ['#fa709a', '#fee140', '#c94b4b'],
    ['#0f2027', '#2c5364', '#5c6bc0'],
    ['#d299c2', '#fef9d7', '#b07aa1'],
    ['#f093fb', '#f5576c', '#5b247a'],
    ['#43e97b', '#38f9d7', '#2b5876'],
  ];

  function paletteFor(seed) {
    const idx = hashString(seed) % GRADIENTS.length;
    return GRADIENTS[idx];
  }
  function gradientFor(seed) {
    const p = paletteFor(seed);
    return `linear-gradient(140deg, ${p[0]} 0%, ${p[1]} 48%, ${p[2]} 100%)`;
  }
  function glowFor(seed) {
    const p = paletteFor(seed);
    return `radial-gradient(circle at 20% 20%, ${p[0]}77, transparent 58%), radial-gradient(circle at 80% 75%, ${p[2]}88, transparent 60%)`;
  }

  function extensionOf(name) {
    const match = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return match ? match[1].toLowerCase() : '';
  }

  function dsdRateLabel(sampleRate) {
    const rate = Number(sampleRate) || 0;
    if (rate >= 22579200) return 'DSD512';
    if (rate >= 11289600) return 'DSD256';
    if (rate >= 5644800) return 'DSD128';
    if (rate >= 2822400) return 'DSD64';
    return 'DSD';
  }

  function qualityMeta(track) {
    if (!track) return { tone: 'lossy', label: '音频', detail: '' };
    if (track.dsd) return { tone: 'dsd', label: 'DSD', detail: dsdRateLabel(track.sampleRate) };
    if (track.hiRes) {
      const bits = track.bitDepth ? `${track.bitDepth}bit` : '';
      const rate = track.sampleRate ? `${Math.round(track.sampleRate / 100) / 10}kHz` : '';
      return { tone: 'hires', label: 'Hi-Res', detail: [track.format, bits, rate].filter(Boolean).join(' · ') };
    }
    if (track.lossless) return { tone: 'lossless', label: '无损', detail: track.format || '' };
    return { tone: 'lossy', label: track.format || '有损', detail: track.bitrate ? `${Math.round(track.bitrate / 1000)} kbps` : '有损' };
  }

  function specText(track) {
    if (!track) return '';
    const parts = [];
    if (track.format) parts.push(String(track.format).toUpperCase());
    if (track.dsd) parts.push(dsdRateLabel(track.sampleRate));
    else {
      if (track.bitDepth) parts.push(`${track.bitDepth} bit`);
      if (track.sampleRate) parts.push(`${Math.round(track.sampleRate / 100) / 10} kHz`);
    }
    if (track.bitrate && !track.lossless) parts.push(`${Math.round(track.bitrate / 1000)} kbps`);
    return parts.join(' · ') || qualityMeta(track).label;
  }

  function greeting() {
    const hour = new Date().getHours();
    if (hour < 6) return '夜深了';
    if (hour < 12) return '早上好';
    if (hour < 18) return '下午好';
    return '晚上好';
  }

  function escapeRegExp(text) { return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function highlight(text, query) {
    const safe = esc(text);
    const q = String(query || '').trim();
    if (!q) return safe;
    try {
      return safe.replace(new RegExp(`(${escapeRegExp(esc(q))})`, 'ig'), '<mark>$1</mark>');
    } catch { return safe; }
  }

  function debounce(fn, wait = 120) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  function normalizeSearch(text) { return String(text || '').toLocaleLowerCase(); }

  function formatDate(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  }

  function albumKey(track) { return `${track.album || '未知专辑'}\u0001${track.artist || '未知艺术家'}`; }
  function artistKey(track) { return track.artist || '未知艺术家'; }

  window.AriaUtils = {
    esc, clamp, fmtDuration, fmtLongDuration, fmtBytes, fmtCount, hashString, gradientFor, glowFor, paletteFor,
    extensionOf, qualityMeta, specText, dsdRateLabel, greeting, highlight, debounce, normalizeSearch, formatDate,
    albumKey, artistKey,
  };
})();
