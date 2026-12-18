/**
 * 听屿音乐 1.2.1 · 动态封面开场 & 声音面板回归（真实 Electron）
 *
 * 覆盖：
 *   - 首次启动（未连接 NAS / 未加载曲库）背景是 36 张经典唱片封面，且正在移动
 *   - 所有封面素材都能在本机加载；侧栏「声音」在「播放队列」下面
 *   - 导航文字为白色，图标为更淡的珊瑚 accent；数量徽标保持弱化
 *   - 上传 2 张照片后与 36 张内置封面混排（38 个不同 src），重启后仍保留
 *   - 「恢复默认海报」移除自定义照片，回到 36 张内置封面
 *   - 声音面板标题/底部固定，中间区域独立滚动；点均衡器开关或音轨/专辑
 *     不会让面板跳回顶部；点右上角 X 后面板与遮罩彻底关闭
 *   - 再点可滚动的均衡器面板里的「音轨 / 专辑」切换，不会触发更新弹窗顶掉它
 */
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROFILE = path.join(ROOT, '.testdata', 'poster-theater-profile');
const SHOTS = path.join(ROOT, '.testdata', 'shots', 'poster-theater');
const ELECTRON = path.join(ROOT, '.toolchain', 'electron', 'electron.exe');
fs.rmSync(PROFILE, { recursive: true, force: true });
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

let stage = 'boot';
const pageErrors = [];
const consoleErrors = [];

async function launch() {
  const env = { ...process.env, ARIA_USER_DATA_DIR: PROFILE, ARIA_DEBUG: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ executablePath: ELECTRON, args: ['.', '--no-sandbox'], cwd: ROOT, env, timeout: 45000 });
  const page = await app.firstWindow({ timeout: 30000 });
  page.on('pageerror', (error) => { pageErrors.push(error.message); console.log('[pageerror]', error.message); });
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    consoleErrors.push(msg.text());
    console.log('[console.error]', msg.text().slice(0, 300));
  });
  await page.waitForSelector('#sidebar .brand', { timeout: 25000 });
  await page.waitForFunction(() => !document.querySelector('.boot-screen'), { timeout: 20000 });
  await page.setViewportSize({ width: 1440, height: 920 }).catch(() => {});
  await page.waitForTimeout(650);
  return { app, page };
}

let { app, page } = await launch();
try {
  stage = 'fresh classic cover wall';
  assert.equal(await page.locator('body').evaluate((el) => el.classList.contains('theater-empty')), true, 'fresh app should show the empty-state theater');
  const coverInfo = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('#poster-backdrop img')];
    return {
      cards: document.querySelectorAll('#poster-backdrop .poster-card').length,
      covers: document.querySelectorAll('#poster-backdrop .poster-card--cover').length,
      sources: new Set(imgs.map((img) => img.getAttribute('src'))).size,
      columns: [...document.querySelectorAll('#poster-backdrop .poster-theater-col')].filter((el) => getComputedStyle(el).display !== 'none').length,
      broken: imgs.filter((img) => img.complete && img.naturalWidth === 0).length,
    };
  });
  console.log('cover wall', coverInfo);
  assert.ok(coverInfo.cards >= 60, 'cover wall should contain many tiles');
  assert.equal(coverInfo.cards, coverInfo.covers, 'the built-in empty-state wall should be classic square covers');
  assert.equal(coverInfo.sources, 36, 'the wall should use all 36 classic covers');
  assert.equal(coverInfo.broken, 0, 'all cover files should load locally');
  assert.ok(coverInfo.columns >= 4, 'columns should be visible');

  const before = await page.locator('#poster-backdrop .poster-theater-track').first().evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(800);
  const after = await page.locator('#poster-backdrop .poster-theater-track').first().evaluate((el) => getComputedStyle(el).transform);
  console.log('first column moves', before.slice(0, 36), '→', after.slice(0, 36));
  assert.notEqual(before, after, 'the poster background must actually be moving');
  await page.screenshot({ path: path.join(SHOTS, '01-empty-theater.png') });

  stage = 'sidebar order and colours';
  const sidebar = await page.evaluate(() => {
    const sidebar = document.querySelector('#sidebar');
    const group = sidebar.querySelectorAll('.side-scroll > .nav-group')[1];
    const css = getComputedStyle(sidebar);
    const items = [...group.querySelectorAll('.nav-item')].map((el) => ({
      label: el.querySelector('.nav-label-text')?.textContent || '',
      text: el.querySelector('.nav-label-text') ? getComputedStyle(el.querySelector('.nav-label-text')).color : '',
      icon: el.querySelector('.nav-icon') ? getComputedStyle(el.querySelector('.nav-icon')).color : '',
    }));
    const firstGroup = [...sidebar.querySelectorAll('.side-scroll > .nav-group')[0].querySelectorAll('.nav-item')];
    return {
      items,
      first: firstGroup.map((el) => ({ label: el.querySelector('.nav-label-text')?.textContent, text: getComputedStyle(el.querySelector('.nav-label-text')).color, icon: getComputedStyle(el.querySelector('.nav-icon')).color })),
      textColor: css.getPropertyValue('--text').trim(),
      accentText: css.getPropertyValue('--accent-text').trim(),
      probeText: (() => { const p = document.createElement('span'); p.style.color = 'var(--text)'; sidebar.appendChild(p); const c = getComputedStyle(p).color; p.remove(); return c; })(),
      probeAccent: (() => { const p = document.createElement('span'); p.style.color = 'var(--accent-text)'; sidebar.appendChild(p); const c = getComputedStyle(p).color; p.remove(); return c; })(),
    };
  });
  console.log('sidebar', { order: sidebar.items.map((x) => x.label), text: sidebar.items[0].text, icon: sidebar.items[0].icon });
  assert.deepEqual(sidebar.items.slice(0, 4).map((x) => x.label), ['我喜欢的音乐', '播放队列', '声音', '音乐漫游'], '声音 goes directly below 播放队列');
  for (const item of [...sidebar.first, ...sidebar.items]) {
    assert.equal(item.text, sidebar.probeText, `label should be white: ${item.label}`);
    assert.equal(item.icon, sidebar.probeAccent, `icon should use the paler accent: ${item.label}`);
    assert.notEqual(item.icon, item.text, 'the icon must be tinted, not same as the white label');
  }

  stage = 'add own photos';
  await page.locator('.poster-add-btn').click();
  await page.waitForSelector('.poster-library-modal');
  await page.waitForTimeout(300);
  assert.match(await page.locator('.poster-library-preview-copy strong').textContent(), /36 张/);
  assert.match(await page.locator('.poster-library-modal .modal-desc').textContent(), /1980–90 年代华语经典唱片封面/);
  await page.locator('#poster-file-input').setInputFiles([
    path.join(ROOT, 'src', 'renderer', 'assets', 'posters', 'poster-16.webp'),
    path.join(ROOT, 'src', 'renderer', 'assets', 'posters', 'poster-20.webp'),
  ]);
  await page.waitForFunction(() => document.querySelectorAll('.poster-library-grid .poster-library-item').length === 2, null, { timeout: 15000 });
  await page.waitForTimeout(700);
  const afterAdd = await page.evaluate(() => ({
    customs: document.querySelectorAll('#poster-backdrop .poster-card[data-poster-kind="photo"]').length,
    covers: document.querySelectorAll('#poster-backdrop .poster-card[data-poster-kind="cover"]').length,
    unique: new Set([...document.querySelectorAll('#poster-backdrop img')].map((img) => img.getAttribute('src'))).size,
    heading: document.querySelector('.poster-library-preview-copy strong')?.textContent || '',
  }));
  console.log('after upload', afterAdd);
  assert.ok(afterAdd.customs > 0 && afterAdd.covers > 0, 'custom photos must mix with built-in covers');
  assert.equal(afterAdd.unique, 38, '36 covers + 2 uploaded photos');
  assert.match(afterAdd.heading, /我的海报 · 2 张/);
  await page.screenshot({ path: path.join(SHOTS, '02-poster-library.png') });
  await page.locator('.poster-library-modal .modal-close').click();
  await page.waitForTimeout(280);
  assert.equal(await page.locator('.poster-library-modal').count(), 0);

  stage = 'sound panel independent scrolling and stable toggles';
  await page.locator('#sidebar [data-action="open-sound"]').click();
  await page.waitForSelector('.sound-modal');
  await page.waitForTimeout(650);
  const sound = await page.evaluate(() => {
    const modal = document.querySelector('.sound-modal');
    const host = modal.querySelector('.sound-sections');
    const header = modal.querySelector('.modal-head');
    const foot = modal.querySelector('.modal-foot');
    const x = modal.querySelector('.modal-close');
    const metrics = {
      viewport: [innerWidth, innerHeight],
      modal: modal.getBoundingClientRect().toJSON(),
      host: { clientHeight: host.clientHeight, scrollHeight: host.scrollHeight, overflowY: getComputedStyle(host).overflowY },
      headerTop: header.getBoundingClientRect().top,
      footBottom: foot.getBoundingClientRect().bottom,
      x: x.getBoundingClientRect().toJSON(),
    };
    // Scroll the inner pane, not the modal/window; X stays pinned in view.
    host.scrollTop = Math.min(180, host.scrollHeight - host.clientHeight);
    const scrollBeforeToggle = host.scrollTop;
    const headerBefore = header.getBoundingClientRect().top;
    const footBefore = foot.getBoundingClientRect().bottom;
    const hostNode = host;
    modal.querySelector('[data-action="eq-toggle"]').click();
    const eq = hostNode.querySelector('[data-action="eq-toggle"]');
    const afterToggle = {
      sameHost: modal.querySelector('.sound-sections') === hostNode,
      scrollTop: hostNode.scrollTop,
      eqOn: eq.getAttribute('aria-checked'),
      headerTop: header.getBoundingClientRect().top,
      footBottom: foot.getBoundingClientRect().bottom,
    };
    hostNode.scrollTop = hostNode.scrollHeight - hostNode.clientHeight;
    const scrollBeforeMode = hostNode.scrollTop;
    hostNode.querySelector('[data-action="loudness-mode"][data-mode="album"]').click();
    const album = hostNode.querySelector('[data-action="loudness-mode"][data-mode="album"]');
    const afterMode = {
      scrollTop: hostNode.scrollTop,
      albumActive: album.getAttribute('aria-pressed'),
      headerTop: header.getBoundingClientRect().top,
      footBottom: foot.getBoundingClientRect().bottom,
    };
    hostNode.scrollTop = hostNode.scrollHeight - hostNode.clientHeight;
    const scrollBeforeGapless = hostNode.scrollTop;
    const gapBefore = hostNode.querySelector('[data-action="gapless-toggle"]').getAttribute('aria-checked');
    hostNode.querySelector('[data-action="gapless-toggle"]').click();
    const afterGapless = { scrollTop: hostNode.scrollTop, gapOn: hostNode.querySelector('[data-action="gapless-toggle"]').getAttribute('aria-checked') };
    const xAtEnd = modal.querySelector('.modal-close').getBoundingClientRect().toJSON();
    return { metrics, headerBefore, footBefore, scrollBeforeToggle, afterToggle, scrollBeforeMode, afterMode, scrollBeforeGapless, gapBefore, afterGapless, xAtEnd };
  });
  console.log('sound panel', JSON.stringify(sound, null, 2));
  assert.equal(sound.metrics.host.overflowY, 'auto');
  assert.ok(sound.metrics.host.scrollHeight > sound.metrics.host.clientHeight, 'sound content must be taller than its scrolling pane');
  assert.ok(sound.scrollBeforeToggle > 0, 'inner pane must be scrollable');
  assert.equal(sound.afterToggle.sameHost, true, 'toggling EQ should not rebuild the whole modal');
  assert.equal(sound.afterToggle.eqOn, 'true');
  assert.equal(sound.afterToggle.scrollTop, sound.scrollBeforeToggle, 'EQ toggle must preserve inner scroll position');
  assert.equal(sound.afterToggle.headerTop, sound.headerBefore, 'header must stay fixed while content scrolls');
  assert.equal(sound.afterToggle.footBottom, sound.footBefore, 'footer must stay fixed while content scrolls');
  assert.equal(sound.scrollBeforeMode, sound.scrollBeforeToggle, 'inner pane should scroll to its own bottom');
  assert.equal(sound.afterMode.albumActive, 'true', '音轨/专辑 button should switch');
  assert.equal(sound.afterMode.scrollTop, sound.scrollBeforeMode, '音轨/专辑 toggle must preserve inner scroll position');
  assert.equal(sound.afterMode.headerTop, sound.headerBefore);
  assert.equal(sound.afterMode.footBottom, sound.footBefore);
  assert.notEqual(sound.afterGapless.gapOn, sound.gapBefore, 'gapless switch should toggle');
  assert.equal(sound.afterGapless.scrollTop, sound.scrollBeforeGapless, 'gapless toggle must preserve scroll position');
  assert.equal(sound.xAtEnd.top, sound.metrics.x.top, 'X button must stay pinned while content scrolls');
  assert.equal(sound.xAtEnd.bottom, sound.metrics.x.bottom);
  await page.screenshot({ path: path.join(SHOTS, '03-sound-panel-scrolled.png') });
  await page.locator('.sound-modal .modal-close').click();
  await page.waitForTimeout(320);
  assert.equal(await page.locator('.sound-modal').count(), 0, 'clicking X must close the sound panel');
  assert.equal((await page.locator('#modal-root').innerHTML()).trim(), '', 'no other dialog should replace it');
  console.log('X closes sound panel, no leftover dialog');
} finally {
  await app.close().catch(() => {});
}

({ app, page } = await launch());
try {
  stage = 'persistence across relaunch';
  const persisted = await page.evaluate(() => ({
    customs: document.querySelectorAll('#poster-backdrop .poster-card[data-poster-kind="photo"]').length,
    covers: document.querySelectorAll('#poster-backdrop .poster-card[data-poster-kind="cover"]').length,
    unique: new Set([...document.querySelectorAll('#poster-backdrop img')].map((img) => img.getAttribute('src'))).size,
  }));
  console.log('after relaunch', persisted);
  assert.ok(persisted.customs > 0 && persisted.covers > 0, 'uploaded photos should persist and stay mixed with covers');
  assert.equal(persisted.unique, 38);
  await page.locator('.poster-wall-shortcut').click();
  await page.waitForSelector('.poster-library-modal');
  await page.screenshot({ path: path.join(SHOTS, '04-poster-library-persisted.png') });
  await page.locator('[data-action="poster-clear"]').click();
  await page.waitForFunction(() => document.querySelectorAll('.poster-library-grid .poster-library-item').length === 0, null, { timeout: 10000 });
  await page.waitForTimeout(450);
  const reset = await page.evaluate(() => ({
    photos: document.querySelectorAll('#poster-backdrop .poster-card[data-poster-kind="photo"]').length,
    covers: document.querySelectorAll('#poster-backdrop .poster-card[data-poster-kind="cover"]').length,
    unique: new Set([...document.querySelectorAll('#poster-backdrop img')].map((img) => img.getAttribute('src'))).size,
  }));
  console.log('after restore defaults', reset);
  assert.equal(reset.photos, 0);
  assert.equal(reset.unique, 36);
  await page.locator('.poster-library-modal .modal-close').click();
  await page.waitForTimeout(200);
  assert.equal(pageErrors.length, 0, `page errors: ${pageErrors.join(' | ')}`);
  assert.equal(consoleErrors.length, 0, `console errors: ${consoleErrors.join(' | ')}`);
  console.log('POSTER THEATER E2E PASSED');
} finally {
  await app.close().catch(() => {});
}
