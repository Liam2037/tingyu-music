/**
 * Regression checks for the three desktop issues reported after the rebrand:
 *  1. native OS caption buttons (no fragile DOM/drag-region click handling),
 *  2. opaque window chrome instead of DWM Acrylic (no resize/drag trails),
 *  3. album-wall trains keep moving while the pointer is hovering over them.
 *
 * Uses the synthetic WebDAV fixture library, so it never touches the user's NAS.
 * Run: node tests/e2e/ui-stability.mjs
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';
import { startWebDAVServer } from '../helpers/webdav-server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROFILE = path.join(ROOT, '.testdata', 'ui-stability-profile');
const SHOTS = path.join(ROOT, '.testdata', 'shots', 'ui-stability');
fs.rmSync(PROFILE, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
const dav = await startWebDAVServer(path.join(ROOT, 'tests', 'fixtures', 'library'), { username: 'aria', password: 'ui-stability-password' });
const env = { ...process.env, ARIA_USER_DATA_DIR: PROFILE, ARIA_DEBUG: '1' };
delete env.ELECTRON_RUN_AS_NODE;

let app;
let passed = 0;
let exitExpected = false;
const assert = (condition, message) => { if (!condition) throw new Error(message); passed++; console.log('PASS', message); };
const trackTops = () => app.firstWindow().then((page) => page.evaluate(() => [...document.querySelectorAll('.wall-column-track')].filter((el) => el.offsetParent !== null).map((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42)));
const deltas = (a, b) => b.map((value, index) => Math.round((value - a[index]) * 10) / 10);
// Neighbouring trains move opposite ways: down, up, down, up, down, up.
// (Narrower windows may hide the last column, but the alternating pattern stays.)
const movingBothWays = (values) => values.length >= 2 && values.every((value, index) => (index % 2 === 0 ? value > 1 : value < -1));

try {
  app = await electron.launch({
    executablePath: path.join(ROOT, '.toolchain', 'electron', 'electron.exe'),
    args: ['.', '--no-sandbox', '--mute-audio', '--disable-gpu'],
    cwd: ROOT, env, timeout: 45000,
  });
  const page = await app.firstWindow({ timeout: 30000 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.waitForSelector('#sidebar .brand', { timeout: 25000 });
  await page.waitForFunction(() => !document.querySelector('.boot-screen'), { timeout: 20000 });

  // ---------------------------------------------------------- window chrome
  const chrome = await page.evaluate(() => ({
    overlay: Boolean(navigator.windowControlsOverlay?.visible),
    rect: navigator.windowControlsOverlay?.getTitlebarAreaRect?.() || null,
    domControls: document.querySelectorAll('#window-controls, [data-win], .traffic-lights').length,
    acrylic: document.documentElement.classList.contains('uses-acrylic') || document.body.classList.contains('uses-acrylic'),
    bodyBg: getComputedStyle(document.body).backgroundColor,
    appBg: getComputedStyle(document.querySelector('#app')).backgroundColor,
    wallpaper: getComputedStyle(document.body).backgroundImage,
    glass: getComputedStyle(document.querySelector('#sidebar')).backdropFilter,
    topbarDrag: getComputedStyle(document.querySelector('#topbar')).webkitAppRegion,
  }));
  console.log('chrome', chrome);
  assert(chrome.overlay && chrome.rect?.width > 0 && chrome.rect?.height === 36, 'native Windows caption buttons are active via Window Controls Overlay');
  assert(chrome.domControls === 0, 'old DOM window buttons are gone, so drag regions or animations cannot swallow their clicks');
  assert(chrome.acrylic && chrome.bodyBg === 'rgba(0, 0, 0, 0)' && chrome.appBg === 'rgba(10, 12, 24, 0.38)' && chrome.wallpaper === 'none' && chrome.glass === 'none', 'Windows 11 Mica see-through glass is active: transparent body + dark tint over the real desktop wallpaper, no duplicate CSS blur');
  assert(chrome.topbarDrag === 'drag', 'title bar remains draggable through the native drag region');

  // ----------------------------------------------------------- connect fixture
  await page.locator('.topbar-add').click();
  await page.waitForSelector('.source-manager-modal');
  await page.locator('[data-action="source-manager-add"]').click();
  await page.waitForSelector('#modal-root .modal .source-tab');
  await page.locator('.source-tab[data-protocol="webdav"]').click();
  await page.locator('#field-name').fill('UI 稳定版测试 WebDAV');
  await page.locator('#field-url').fill(dav.url);
  await page.locator('#field-username').fill(dav.username);
  await page.locator('#field-password').fill(dav.password);
  await page.locator('#server-submit').click();
  await page.waitForSelector('.folder-modal', { timeout: 25000 });
  await page.waitForSelector('.folder-row', { timeout: 15000 });
  await page.locator('#folder-scan-btn').click();
  await page.waitForSelector('.wall-tile', { timeout: 40000 });
  await page.waitForSelector('.wall-tile', { timeout: 20000 });
  await page.waitForTimeout(700);
  await page.mouse.move(60, 500);
  await page.waitForTimeout(180);

  const wallInfo = await page.evaluate(() => ({
    columns: document.querySelectorAll('.wall-column').length,
    tracks: document.querySelectorAll('.wall-column-track').length,
    paused: [...document.querySelectorAll('.wall-column-track')].map((el) => getComputedStyle(el).animationPlayState),
    hovered: document.querySelector('#album-wall')?.matches(':hover') || false,
  }));
  console.log('wall', wallInfo);
  assert(wallInfo.columns === 22 && wallInfo.tracks === 22 && wallInfo.paused.every((value) => value === 'running'), '22 interleaved album trains start running');
  assert(!wallInfo.hovered, 'pointer starts outside the wall');

  // ---------------------------------------------------- hover keeps trains moving
  const beforeHover = await trackTops();
  await page.waitForTimeout(900);
  const afterIdle = await trackTops();
  const idleDeltas = deltas(beforeHover, afterIdle);
  console.log('train deltas without hover:', idleDeltas);
  assert(movingBothWays(idleDeltas), 'without hover, neighbouring columns alternate down/up/down/up/down/up');

  const hoverPoint = await page.evaluate(() => {
    const wall = document.querySelector('#album-wall');
    const r = wall.getBoundingClientRect();
    for (const el of wall.querySelectorAll('.wall-tile:not([data-duplicate])')) {
      const b = el.getBoundingClientRect();
      const x = b.left + b.width / 2;
      const y = b.top + b.height / 2;
      if (x < r.left + 8 || x > r.right - 8 || y < r.top + 8 || y > r.bottom - 8) continue;
      if (document.elementFromPoint(x, y)?.closest('.wall-tile') !== el) continue;
      return { x, y };
    }
    return null;
  });
  assert(Boolean(hoverPoint), 'found a tile under the pointer inside the moving wall');
  await page.mouse.move(hoverPoint.x, hoverPoint.y);
  await page.waitForTimeout(350);
  const hoverState = await page.evaluate(([x, y]) => {
    const wall = document.querySelector('#album-wall');
    const tile = document.elementFromPoint(x, y)?.closest('.wall-tile');
    return {
      wallHovered: wall?.matches(':hover') || false,
      tileHovered: Boolean(tile?.matches(':hover')),
      infoOpacity: tile ? parseFloat(getComputedStyle(tile.querySelector('.wall-tile-info')).opacity) : 0,
      playState: [...document.querySelectorAll('.wall-column-track')].map((el) => getComputedStyle(el).animationPlayState),
    };
  }, [hoverPoint.x, hoverPoint.y]);
  console.log('hover state', hoverState);
  assert(hoverState.wallHovered && hoverState.tileHovered && hoverState.infoOpacity > 0.5, 'hovering a cover shows its title/play overlay');
  assert(hoverState.playState.every((value) => value === 'running'), 'hovering does not set animation-play-state to paused');

  const beforeHoverRun = await trackTops();
  await page.waitForTimeout(950);
  const afterHoverRun = await trackTops();
  const hoverDeltas = deltas(beforeHoverRun, afterHoverRun);
  console.log('train deltas while hovering:', hoverDeltas);
  assert(movingBothWays(hoverDeltas), 'all trains keep moving in their alternating directions while the pointer stays over the wall');
  await page.screenshot({ path: path.join(SHOTS, 'wall-hover-running.png') });

  // ------------------------------------------------------- resize guard + theme
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: -3200, y: 0, width: 1240, height: 820 }));
  await page.waitForFunction(() => document.body.classList.contains('is-resizing'), { timeout: 2500 });
  const resizeState = await page.evaluate(() => ({
    wallPaused: [...document.querySelectorAll('.wall-column-track')].every((el) => getComputedStyle(el).animationPlayState === 'paused'),
    sidebarBlur: getComputedStyle(document.querySelector('#sidebar')).backdropFilter,
  }));
  console.log('resize state', resizeState);
  assert(resizeState.wallPaused && resizeState.sidebarBlur === 'none', 'resizing pauses the trains and removes blur work until the resize ends');
  await page.waitForFunction(() => !document.body.classList.contains('is-resizing'), { timeout: 3000 });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: -3200, y: 0, width: 1440, height: 920 }));
  await page.waitForTimeout(900);
  const resumed = await page.evaluate(() => [...document.querySelectorAll('.wall-column-track')].map((el) => getComputedStyle(el).animationPlayState));
  assert(resumed.every((value) => value === 'running'), 'album trains resume after the resize ends');
  const restoredGlass = await page.evaluate(() => ({ acrylic: document.documentElement.classList.contains('uses-acrylic'), tint: getComputedStyle(document.querySelector('#app')).backgroundColor }));
  assert(restoredGlass.acrylic && restoredGlass.tint === 'rgba(10, 12, 24, 0.38)', 'Mica glass tint remains active after the resize ends');

  // Maximize / restore should stay responsive and keep the glass layout intact.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].maximize());
  await page.waitForTimeout(900);
  const maxed = await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return { max: w.isMaximized(), bounds: w.getBounds() }; });
  const maxLayout = await page.evaluate(() => ({ resizing: document.body.classList.contains('is-resizing'), overflow: document.documentElement.scrollWidth - window.innerWidth, width: window.innerWidth, acrylic: document.documentElement.classList.contains('uses-acrylic'), tint: getComputedStyle(document.querySelector('#app')).backgroundColor }));
  console.log('maximized', { maxed, maxLayout });
  assert(maxed.max && maxLayout.width >= 1000 && maxLayout.overflow <= 1 && !maxLayout.resizing && maxLayout.acrylic && maxLayout.tint === 'rgba(10, 12, 24, 0.38)', 'maximize stays responsive: Mica glass layout fits the work area without horizontal overflow');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].unmaximize());
  await page.waitForTimeout(900);
  const unmax = await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return { max: w.isMaximized(), bounds: w.getBounds() }; });
  const unmaxLayout = await page.evaluate(() => ({ resizing: document.body.classList.contains('is-resizing'), overflow: document.documentElement.scrollWidth - window.innerWidth, acrylic: document.documentElement.classList.contains('uses-acrylic'), tint: getComputedStyle(document.querySelector('#app')).backgroundColor }));
  console.log('unmaximized', { unmax, unmaxLayout });
  assert(!unmax.max && unmax.bounds.width === 1440 && unmax.bounds.height === 920 && unmaxLayout.overflow <= 1 && !unmaxLayout.resizing && unmaxLayout.acrylic && unmaxLayout.tint === 'rgba(10, 12, 24, 0.38)', 'restore returns to 1440x920 with the Mica glass tint and the layout still responsive');

  await page.mouse.move(900, 500);
  const darkOnly = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, themeFab: document.querySelectorAll('#theme-fab, [data-action="toggle-theme"]').length, bodyBg: getComputedStyle(document.body).backgroundColor, appBg: getComputedStyle(document.querySelector('#app')).backgroundColor, wallpaper: getComputedStyle(document.body).backgroundImage, glass: getComputedStyle(document.querySelector('#sidebar')).backdropFilter }));
  console.log('dark-only theme', darkOnly);
  assert(darkOnly.theme === 'dark' && darkOnly.themeFab === 0 && darkOnly.bodyBg === 'rgba(0, 0, 0, 0)' && darkOnly.appBg === 'rgba(10, 12, 24, 0.38)' && darkOnly.wallpaper === 'none' && darkOnly.glass === 'none', 'appearance switching is removed: the theme icon is gone and Mica stays on the dark tint');
  assert(errors.length === 0, `no page errors (${errors.join('; ')})`);

  exitExpected = true;
  const exited = new Promise((resolve) => app.process().once('exit', (code) => resolve(code)));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  const code = await Promise.race([exited, new Promise((resolve) => setTimeout(() => resolve('timeout'), 8000))]);
  assert(code !== 'timeout', 'closing the window exits the app cleanly');
  console.log(`UI STABILITY TEST PASSED (${passed} assertions)`);
} catch (error) {
  console.error('UI STABILITY TEST FAILED:', error.stack || error.message);
  process.exitCode = 1;
} finally {
  if (!exitExpected) await app?.close().catch(() => {});
  await dav.close().catch(() => {});
}
