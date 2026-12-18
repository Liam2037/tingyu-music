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

  /* ------------------------------------------------------------------ */
  /* Live classic-cover backdrop + visitor photo picker                 */
  /* Photos added here stay in this browser (IndexedDB/localStorage).    */
  /* ------------------------------------------------------------------ */
  const PosterWall = window.TingyuPosterWall;
  if (PosterWall) {
    const heroWall = $('#heroPosterWall');
    const featureWall = $('#featurePosterWall');
    const showcaseWall = $('#showcasePosterWall');
    const picker = $('#sitePosterPicker');
    const pickerPanel = $('#sitePosterPickerPanel');
    const samplesHost = $('#sitePosterSamples');
    const mineHost = $('#sitePosterMine');
    const mineWrap = $('#sitePosterMineWrap');
    const dropZone = $('#sitePosterDrop');
    const chooseButton = $('#sitePosterChoose');
    const fileInput = $('#sitePosterInput');
    const resetButton = $('#sitePosterReset');
    const messageEl = $('#sitePosterMessage');
    const countEl = $('#sitePosterCount');
    const builtin = PosterWall.defaults();
    let custom = [];
    let lastFocus = null;
    let messageTimer = 0;

    const escapeMarkup = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const activePosters = () => (custom.length ? [...custom, ...builtin] : builtin);

    function showPickerMessage(text, isError = false) {
      if (!messageEl) return;
      window.clearTimeout(messageTimer);
      messageEl.hidden = !text;
      messageEl.textContent = text || '';
      messageEl.classList.toggle('is-error', Boolean(isError));
      if (text && !isError) messageTimer = window.setTimeout(() => { messageEl.hidden = true; }, 5200);
    }

    function syncPosterStatus() {
      const status = custom.length ? `已加入我的 ${custom.length} 张照片 · 实时流动` : `${builtin.length} 张华语经典封面 · 实时流动`;
      $$('[data-poster-status]').forEach((el) => { el.textContent = status; });
      if (countEl) countEl.textContent = custom.length ? `已加入你的 ${custom.length} 张照片，和经典封面一起流动` : `${builtin.length} 张华语经典封面正在流动`;
      if (resetButton) resetButton.disabled = custom.length === 0;
    }

    function renderLiveWalls() {
      const posters = activePosters();
      // Same column count, alternating directions, per-column tile count and
      // base speed as the desktop empty-state theater (88s in app.js).
      PosterWall.renderWall(heroWall, posters, { duration: 88 });
      if (featureWall) PosterWall.renderWall(featureWall, posters, { duration: 76, perColumn: 4 });
      if (showcaseWall) PosterWall.renderWall(showcaseWall, posters, { duration: 88 });
      syncPosterStatus();
    }

    function renderPickerLibrary() {
      if (samplesHost) {
        samplesHost.innerHTML = builtin.map((item, index) => `<div class="site-poster-sample" role="img" aria-label="${escapeMarkup(`${item.title} · ${item.artist} · ${item.year}`)}">${PosterWall.cardHtml(item, index, {})}</div>`).join('');
      }
      if (mineHost) {
        mineHost.innerHTML = custom.map((photo, index) => `<div class="site-poster-mine-item">${PosterWall.cardHtml(photo, index, {})}<button class="site-poster-mine-remove" type="button" data-site-poster-remove="${escapeMarkup(photo.id)}" aria-label="移除 ${escapeMarkup(photo.title || '这张照片')}" title="移除这张照片">×</button></div>`).join('');
      }
      if (mineWrap) mineWrap.hidden = custom.length === 0;
      syncPosterStatus();
    }

    function setPickerBusy(busy) {
      if (dropZone) dropZone.classList.toggle('is-busy', busy);
      if (chooseButton) chooseButton.disabled = busy;
      const title = dropZone ? dropZone.querySelector('.site-poster-drop-copy strong') : null;
      if (title) title.textContent = busy ? '正在整理照片…' : '从你的设备选择照片';
    }

    function openPicker() {
      if (!picker) return;
      lastFocus = document.activeElement;
      showPickerMessage('');
      renderPickerLibrary();
      picker.hidden = false;
      document.body.classList.add('site-poster-open');
      $$('[data-poster-open]').forEach((el) => el.setAttribute('aria-expanded', 'true'));
      window.requestAnimationFrame(() => { if (pickerPanel) pickerPanel.focus({ preventScroll: true }); });
    }

    function closePicker() {
      if (!picker || picker.hidden) return;
      picker.hidden = true;
      document.body.classList.remove('site-poster-open');
      $$('[data-poster-open]').forEach((el) => el.setAttribute('aria-expanded', 'false'));
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
    }

    async function handlePickedFiles(fileList) {
      if (!dropZone || dropZone.classList.contains('is-busy')) return;
      const files = Array.from(fileList || []);
      if (!files.length) return;
      const maxCustom = PosterWall.MAX_CUSTOM || 12;
      if (custom.length >= maxCustom) {
        showPickerMessage(`最多保存 ${maxCustom} 张照片，请先移除几张再添加。`, true);
        return;
      }
      setPickerBusy(true);
      try {
        const result = await PosterWall.addFiles(files, custom);
        if (result.added.length) {
          custom = await PosterWall.saveCustom(result.photos);
          renderLiveWalls();
          renderPickerLibrary();
          const extra = result.skipped.length ? `；另有 ${result.skipped.length} 张未添加（${result.skipped[0].reason}）` : '';
          showPickerMessage(`已添加 ${result.added.length} 张照片，已加入首屏海报墙，和经典封面一起流动${extra}。`, false);
        } else if (result.skipped.length) {
          showPickerMessage(`未添加照片：${result.skipped[0].reason || '文件无法读取'}`, true);
        }
      } catch (error) {
        showPickerMessage((error && error.message) || '添加照片失败，请稍后再试。', true);
      } finally {
        setPickerBusy(false);
      }
    }

    $$('[data-poster-open]').forEach((button) => {
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-expanded', 'false');
      button.addEventListener('click', openPicker);
    });
    if (picker) {
      picker.addEventListener('click', (event) => {
        if (event.target.closest('[data-poster-close]')) closePicker();
      });
      document.addEventListener('keydown', (event) => {
        if (picker.hidden) return;
        if (event.key === 'Escape') { event.preventDefault(); closePicker(); return; }
        if (event.key !== 'Tab' || !pickerPanel) return;
        const focusable = $$('button:not([disabled]), input:not([hidden]), [href], [tabindex]:not([tabindex="-1"])', pickerPanel).filter((el) => el.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === pickerPanel)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      });
    }
    if (chooseButton && fileInput) {
      chooseButton.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', () => {
        const files = fileInput.files ? Array.from(fileInput.files) : [];
        fileInput.value = '';
        handlePickedFiles(files);
      });
    }
    if (dropZone) {
      ['dragenter', 'dragover'].forEach((name) => dropZone.addEventListener(name, (event) => {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        dropZone.classList.add('is-dragover');
      }));
      dropZone.addEventListener('dragleave', (event) => {
        if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('is-dragover');
      });
      dropZone.addEventListener('drop', (event) => {
        event.preventDefault();
        dropZone.classList.remove('is-dragover');
        handlePickedFiles(event.dataTransfer ? event.dataTransfer.files : null);
      });
    }
    if (resetButton) {
      resetButton.addEventListener('click', async () => {
        if (!custom.length) return;
        resetButton.disabled = true;
        try {
          custom = await PosterWall.saveCustom([]);
          renderLiveWalls();
          renderPickerLibrary();
          showPickerMessage(`已恢复 ${builtin.length} 张 80、90 年代华语经典唱片封面。`, false);
        } catch (error) {
          resetButton.disabled = false;
          showPickerMessage((error && error.message) || '恢复内置海报失败，请稍后再试。', true);
        }
      });
    }
    if (mineHost) {
      mineHost.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-site-poster-remove]');
        if (!button) return;
        const id = button.dataset.sitePosterRemove;
        const next = custom.filter((photo) => photo.id !== id);
        button.disabled = true;
        try {
          custom = await PosterWall.saveCustom(next);
          renderLiveWalls();
          renderPickerLibrary();
          showPickerMessage(custom.length ? '已移除这张照片。' : `已移除全部自定义照片，恢复 ${builtin.length} 张经典封面。`, false);
        } catch (error) {
          button.disabled = false;
          showPickerMessage((error && error.message) || '移除照片失败，请稍后再试。', true);
        }
      });
    }

    renderLiveWalls();
    renderPickerLibrary();
    PosterWall.loadCustom().then((stored) => {
      if (!stored.length) return;
      custom = stored;
      renderLiveWalls();
      if (picker && !picker.hidden) renderPickerLibrary();
    }).catch(() => {});
  }
})();
