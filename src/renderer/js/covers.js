(function () {
  'use strict';

  const { esc, paletteFor, gradientFor, hashString } = window.AriaUtils;
  const cache = new Map();
  const pending = new Map();
  // The wall renders hundreds of covers simultaneously. Keep a separate
  // cache of 320px thumbnails for wall tiles so full-size decoded covers
  // (used by now-playing and album detail) are not multiplied hundreds of
  // times in memory. The two caches stay independent.
  const WALL_COVER_SIZE = 320;
  const wallCache = new Map();
  const wallPending = new Map();
  let observer = null;
  let wallObserver = null;
  let wallObserverRoot = null;

  function ensureObserver() {
    if (observer || !('IntersectionObserver' in window)) return observer;
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        loadForElement(entry.target);
      }
    }, { rootMargin: '180px' });
    return observer;
  }

  // The poster wall is a huge transformed plane: a cover can go from far
  // outside the viewport to fully visible in one wheel notch or one drag.
  // Preload much farther around it (especially sideways, where the wall pans
  // and zooms out to reveal whole columns) so those covers are already in the
  // DOM before they enter view. This removes the blank/pop-in flash on pan
  // and zoom; the total wall DOM is bounded (968 tiles) regardless of library.
  function ensureWallObserver(scope) {
    if (!scope || !('IntersectionObserver' in window)) return observer;
    if (wallObserver && wallObserverRoot === scope) return wallObserver;
    try { wallObserver?.disconnect(); } catch { /* the old wall DOM may be gone */ }
    wallObserverRoot = scope;
    const obs = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        obs.unobserve(entry.target);
        loadForElement(entry.target);
      }
    }, { root: scope, rootMargin: '900px 1400px' });
    wallObserver = obs;
    return wallObserver;
  }

  async function loadCover(trackId) {
    if (cache.has(trackId)) return cache.get(trackId);
    if (pending.has(trackId)) return pending.get(trackId);
    const promise = window.AriaHost.invoke('cover.get', { id: trackId })
      .then((url) => { if (url) cache.set(trackId, url); pending.delete(trackId); return url || null; })
      .catch(() => { pending.delete(trackId); return null; });
    pending.set(trackId, promise);
    return promise;
  }

  async function loadWallCover(trackId) {
    if (wallCache.has(trackId)) return wallCache.get(trackId);
    if (wallPending.has(trackId)) return wallPending.get(trackId);
    const promise = window.AriaHost.invoke('cover.get', { id: trackId, size: WALL_COVER_SIZE })
      .then((url) => {
        if (url) {
          wallCache.set(trackId, url);
          if (wallCache.size > 420) {
            const firstKey = wallCache.keys().next().value;
            if (firstKey && firstKey !== trackId) wallCache.delete(firstKey);
          }
        }
        wallPending.delete(trackId);
        return url || null;
      })
      .catch(() => { wallPending.delete(trackId); return null; });
    wallPending.set(trackId, promise);
    return promise;
  }

  async function loadForElement(element) {
    if (!element.isConnected || element.dataset.coverRequested === '1') return;
    const trackId = element.dataset.coverId;
    if (!trackId) return;
    element.dataset.coverRequested = '1';
    const inWall = Boolean(element.closest?.('.album-wall-wrap'));
    let url = inWall ? wallCache.get(trackId) : cache.get(trackId);
    if (!url) url = inWall ? await loadWallCover(trackId) : await loadCover(trackId);
    if (!url || !element.isConnected) return;
    if (!inWall && cache.size > 420) {
      const firstKey = cache.keys().next().value;
      if (firstKey && firstKey !== trackId) cache.delete(firstKey);
    }
    const image = document.createElement('img');
    image.alt = '';
    image.decoding = 'async';
    image.draggable = false;
    image.src = url;
    image.addEventListener('load', () => { element.classList.add('has-cover'); element.dataset.coverLoaded = '1'; }, { once: true });
    image.addEventListener('error', () => { image.remove(); element.dataset.coverRequested = '0'; }, { once: true });
    element.appendChild(image);
  }

  function hydrateCovers(root = document) {
    const nodes = root.querySelectorAll('[data-cover-id]:not([data-cover-requested="1"]):not([data-cover-loaded="1"])');
    const isWall = root.classList?.contains('wall-column-track') || root.classList?.contains('wall-column') || Boolean(root.querySelector?.('.album-wall'));
    const wallScope = isWall ? (root.closest?.('.album-wall-wrap') || root.querySelector?.('.album-wall-wrap') || (root.classList?.contains('album-wall-wrap') ? root : null)) : null;
    const obs = wallScope ? ensureWallObserver(wallScope) : ensureObserver();
    for (const node of nodes) {
      const cached = cache.get(node.dataset.coverId);
      if (cached) {
        loadForElement(node);
      } else if (obs) {
        obs.observe(node);
      } else {
        loadForElement(node);
      }
    }
  }

  /**
   * Markup for a cover. Track metadata is escaped; the gradient is generated from
   * a fixed palette so no untrusted CSS ever reaches the page.
   */
  function coverMarkup({ track, title, subtitle, seed, className = '', forceFallback = false, minimal = false }) {
    const seedText = seed || (track && (track.id || track.album || track.title)) || title || 'aria';
    const p = paletteFor(seedText);
    const coverId = track && track.cover && track.id ? track.id : null;
    const glyph = (window.AriaUtils.esc((title || track?.album || track?.title || 'A').trim()[0] || 'A')).toUpperCase();
    const gradient = forceFallback ? gradientFor(seedText) : gradientFor(seedText);
    const coverAttr = coverId ? ` data-cover-id="${esc(coverId)}"` : '';
    return `<div class="cover ${esc(className)}"${coverAttr} style="--g1:${p[0]};--g2:${p[1]};--g3:${p[2]};background:${gradient}" role="img" aria-label="${esc(title || track?.title || '专辑封面')}">
      ${minimal ? '' : '<div class="cover-orb cover-orb-one"></div><div class="cover-orb cover-orb-two"></div><div class="cover-grid-lines"></div>'}
      <div class="cover-fallback"><span class="cover-glyph">${glyph}</span><span class="cover-tag">${esc(subtitle || track?.artist || 'TINGYU')}</span></div>
    </div>`;
  }

  window.AriaCovers = {
    cache,
    hydrate: hydrateCovers,
    coverMarkup,
    loadCover,
    clear: () => { cache.clear(); pending.clear(); wallCache.clear(); wallPending.clear(); },
  };
})();
