/* 听屿音乐官网 · 交互（无依赖） */
(() => {
  'use strict';

  const cfg = window.TINGYU_CONFIG || {};
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Download data comes from config.js (the same file the build script inlines). */
  if (cfg.version) $$('[data-version]').forEach((el) => { el.textContent = cfg.version; });
  if (cfg.fileSizeLabel) $$('[data-size]').forEach((el) => { el.textContent = cfg.fileSizeLabel; });
  if (cfg.fileName) $$('[data-filename]').forEach((el) => { el.textContent = cfg.fileName; });
  if (cfg.sha256) $$('[data-sha]').forEach((el) => { el.textContent = cfg.sha256.toUpperCase(); });
  const downloadUrl = cfg.primary && cfg.primary.url;
  if (downloadUrl) $$('[data-download-link]').forEach((el) => { el.href = downloadUrl; });

  /* Search / cover / lyrics tabs */
  const searchTabs = $$('.search-tab');
  const screenTitles = { songs: '搜歌 · 全库搜索', cover: '扫描封面和歌词 · 缺什么补什么', lyrics: '正在播放 · 同步歌词' };
  const activateTab = (name, moveFocus = false) => {
    const tab = searchTabs.find((item) => item.dataset.tab === name);
    if (!tab) return;
    searchTabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', active ? 'true' : 'false');
      item.tabIndex = active ? 0 : -1;
    });
    $$('.tab-panel').forEach((panel) => {
      const active = panel.dataset.panel === name;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });
    $$('.tab-info').forEach((info) => {
      const active = info.dataset.info === name;
      info.classList.toggle('is-active', active);
      info.hidden = !active;
    });
    const title = $('[data-screen-title]');
    if (title) title.textContent = screenTitles[name] || '';
    if (moveFocus) tab.focus();
  };
  searchTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activateTab(tab.dataset.tab));
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      let next = index;
      if (event.key === 'ArrowRight') next = (index + 1) % searchTabs.length;
      if (event.key === 'ArrowLeft') next = (index - 1 + searchTabs.length) % searchTabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = searchTabs.length - 1;
      activateTab(searchTabs[next].dataset.tab, true);
    });
  });
  $$('[data-cover-jump]').forEach((link) => {
    link.addEventListener('click', () => activateTab('cover'));
  });

  /* Copy SHA-256 */
  $$('[data-copy-sha]').forEach((button) => {
    const label = $('span', button);
    let resetTimer = null;
    button.addEventListener('click', async () => {
      const value = String(cfg.sha256 || '').toUpperCase();
      let copied = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(value);
          copied = true;
        }
      } catch { /* clipboard may need user permission */ }
      if (!copied) {
        try {
          const area = document.createElement('textarea');
          area.value = value;
          area.setAttribute('readonly', '');
          area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
          document.body.appendChild(area);
          area.select();
          copied = document.execCommand('copy');
          area.remove();
        } catch { copied = false; }
      }
      if (label) label.textContent = copied ? '已复制' : '请手动复制';
      button.classList.toggle('is-copied', copied);
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => { if (label) label.textContent = '复制'; button.classList.remove('is-copied'); }, 2200);
    });
  });

  /* Copy QQ group number */
  $$('[data-copy-qq]').forEach((button) => {
    const label = $('span', button);
    let resetTimer = null;
    button.addEventListener('click', async () => {
      let copied = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText('777682935');
          copied = true;
        }
      } catch { /* clipboard may need user permission */ }
      if (!copied) {
        try {
          const area = document.createElement('textarea');
          area.value = '777682935';
          area.setAttribute('readonly', '');
          area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
          document.body.appendChild(area);
          area.select();
          copied = document.execCommand('copy');
          area.remove();
        } catch { copied = false; }
      }
      if (label) label.textContent = copied ? '已复制 777682935' : '请手动复制 777682935';
      button.classList.toggle('is-copied', copied);
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => { if (label) label.textContent = '复制群号'; button.classList.remove('is-copied'); }, 2400);
    });
  });

  /* Sticky header gets a more solid glass after leaving the very top. */
  const header = $('#siteHeader');
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      if (header) header.classList.toggle('is-scrolled', window.scrollY > 24);
      ticking = false;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* Gentle reveal-on-scroll; content is always visible if motion is reduced or IO is missing. */
  const revealItems = $$('[data-reveal]');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealItems.forEach((el) => el.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealItems.forEach((el) => revealObserver.observe(el));
  }

  /* Native FAQ details: only one open at a time feels calmer on mobile. */
  const faqDetails = $$('.faq-list details');
  faqDetails.forEach((item) => {
    item.addEventListener('toggle', () => {
      if (!item.open) return;
      faqDetails.forEach((other) => { if (other !== item) other.open = false; });
    });
  });
})();
