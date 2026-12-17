/**
 * Real Electron window regression test.
 *
 * Caption buttons are now drawn natively by Windows in Electron's Window
 * Controls Overlay, so they are outside the DOM and cannot be clicked through
 * Playwright. This test proves the overlay is active and that the old DOM
 * controls (which needed 2-3 clicks for the user) are gone, then exercises
 * the underlying window operations and keyboard shortcuts.
 *
 * Run: node tests/e2e/window-controls.mjs
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROFILE = path.join(ROOT, '.testdata', 'controls-profile');
fs.rmSync(PROFILE, { recursive: true, force: true });
const env = { ...process.env, ARIA_USER_DATA_DIR: PROFILE, ARIA_DEBUG: '1' };
delete env.ELECTRON_RUN_AS_NODE;
const installedExe = process.env.ARIA_E2E_EXE || '';
const app = await electron.launch({
  executablePath: installedExe || path.join(ROOT, '.toolchain', 'electron', 'electron.exe'),
  args: installedExe ? ['--no-sandbox', '--mute-audio'] : ['.', '--no-sandbox', '--mute-audio'],
  cwd: ROOT, env, timeout: 45000,
});
const page = await app.firstWindow({ timeout: 30000 });
const state = () => app.evaluate(async ({ BrowserWindow, screen }) => {
  const w = BrowserWindow.getAllWindows()[0];
  if (!w) return null;
  const bounds = w.getBounds();
  const display = screen.getDisplayMatching(bounds);
  // Transparent layered windows fill the display on F11 while isFullScreen()
  // stays false; treat a bounds-filling window as full screen for the test.
  const fillsDisplay = bounds.x <= display.bounds.x && bounds.y <= display.bounds.y && bounds.width >= display.bounds.width && bounds.height >= display.bounds.height;
  return { max: w.isMaximized(), min: w.isMinimized(), full: w.isFullScreen() || fillsDisplay, bounds, resizable: w.isResizable(), minimizable: w.isMinimizable(), maximizable: w.isMaximizable() };
});
const doWindow = (action) => app.evaluate(({ BrowserWindow }, action) => { const w = BrowserWindow.getAllWindows()[0]; if (!w) return; if (action === 'maximize') w.maximize(); else if (action === 'unmaximize') w.unmaximize(); else if (action === 'minimize') w.minimize(); else if (action === 'restore') w.restore(); else if (action === 'close') w.close(); }, action);
let passed = 0;
const assert = (condition, message) => { if (!condition) throw new Error(message); passed++; console.log('PASS', message); };
let closed = false;
try {
  await page.waitForSelector('#sidebar .brand', { timeout: 25000 });
  await page.waitForFunction(() => !document.querySelector('.boot-screen'), { timeout: 20000 });
  await page.waitForTimeout(400);
  const initial = await state();
  console.log('initial', initial);
  assert(initial.resizable && initial.minimizable && initial.maximizable, 'window is resizable, minimizable and maximizable');

  const chrome = await page.evaluate(() => {
    const overlay = navigator.windowControlsOverlay;
    return {
      supported: Boolean(overlay),
      visible: Boolean(overlay?.visible),
      rect: overlay?.getTitlebarAreaRect?.() || null,
      innerWidth: window.innerWidth,
      customControls: document.querySelectorAll('#window-controls, [data-win], .traffic-lights').length,
      acrylic: document.body.classList.contains('uses-acrylic') || document.documentElement.classList.contains('uses-acrylic'),
      theme: document.documentElement.dataset.theme,
    };
  });
  console.log('window chrome', chrome);
  assert(chrome.supported && chrome.visible && chrome.rect && chrome.rect.height === 36 && chrome.rect.width < chrome.innerWidth,
    'native Window Controls Overlay is active with OS-drawn caption buttons');
  assert(chrome.customControls === 0, 'old DOM-rendered window buttons and traffic lights are removed');
  assert(chrome.acrylic, 'Windows 11 Mica see-through backdrop is active so the real desktop wallpaper faintly shows behind the app');

  // Maximize / restore. The OS caption buttons call these same window methods.
  await doWindow('maximize');
  await page.waitForTimeout(700);
  let s = await state();
  assert(s.max, 'maximizing fills the screen');
  await doWindow('unmaximize');
  await page.waitForTimeout(700);
  s = await state();
  assert(!s.max, 'restoring returns the window to its normal bounds');
  await page.waitForFunction(() => !document.body.classList.contains('is-resizing'), { timeout: 2500 }).catch(() => {});
  const afterRestore = await page.evaluate(() => ({
    resizing: document.body.classList.contains('is-resizing'),
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    acrylic: document.documentElement.classList.contains('uses-acrylic'),
    tint: getComputedStyle(document.querySelector('#app')).backgroundColor,
  }));
  console.log('after restore', afterRestore);
  assert(!afterRestore.resizing && afterRestore.overflow <= 1 && afterRestore.acrylic && afterRestore.tint === 'rgba(10, 12, 24, 0.38)', 'maximize → restore keeps the Mica glass tint and the layout responsive');

  // Window resizing down to the smaller laptop-friendly size.
  await app.evaluate(async ({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setSize(800, 620); });
  await page.waitForTimeout(500);
  s = await state();
  console.log('resized', s);
  assert(s.bounds.width === 800 && s.bounds.height === 620, 'window can be resized to 800x620');
  await page.screenshot({ path: path.join(ROOT, '.testdata', 'shots', 'window-800x620.png') });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '800px layout has no horizontal page overflow');
  await app.evaluate(async ({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setSize(1440, 920); });
  await page.waitForTimeout(400);

  // Minimize / restore.
  await doWindow('minimize');
  await page.waitForTimeout(600);
  s = await state();
  assert(s.min, 'minimizing hides the window');
  await doWindow('restore');
  await page.waitForTimeout(600);
  s = await state();
  assert(!s.min, 'window restores after minimize');

  // Keyboard window shortcuts: Ctrl +/−/0 zoom and F11 fullscreen.
  const sendKey = (keyCode, modifiers = []) => app.evaluate(({ BrowserWindow }, payload) => {
    const wc = BrowserWindow.getAllWindows()[0].webContents;
    wc.sendInputEvent({ type: 'keyDown', keyCode: payload.keyCode, modifiers: payload.modifiers });
    wc.sendInputEvent({ type: 'keyUp', keyCode: payload.keyCode, modifiers: payload.modifiers });
  }, { keyCode, modifiers });
  const zoom = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor());
  const zoom0 = await zoom();
  await sendKey('=', ['control']);
  await page.waitForTimeout(400);
  const zoomIn = await zoom();
  assert(zoomIn > zoom0, `Ctrl+= zooms in (${zoom0} -> ${zoomIn})`);
  await sendKey('-', ['control']);
  await sendKey('-', ['control']);
  await page.waitForTimeout(400);
  const zoomOut = await zoom();
  assert(zoomOut < zoom0, `Ctrl+- zooms out (${zoom0} -> ${zoomOut})`);
  await sendKey('0', ['control']);
  await page.waitForTimeout(400);
  assert((await zoom()) === 1, 'Ctrl+0 resets zoom to 100%');
  await sendKey('F11');
  await page.waitForTimeout(700);
  assert((await state()).full, 'F11 enters fullscreen');
  await sendKey('F11');
  await page.waitForTimeout(700);
  assert(!(await state()).full, 'F11 leaves fullscreen');

  // Appearance switching is removed: dark only, no theme FAB.
  const darkOnly = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, themeFab: document.querySelectorAll('#theme-fab, [data-action="toggle-theme"]').length }));
  const darkNative = await app.evaluate(({ nativeTheme }) => ({ themeSource: nativeTheme.themeSource, shouldUseDarkColors: nativeTheme.shouldUseDarkColors }));
  console.log('dark-only chrome', darkOnly, darkNative);
  assert(darkOnly.theme === 'dark' && darkOnly.themeFab === 0 && darkNative.themeSource === 'dark' && darkNative.shouldUseDarkColors, 'appearance switching is removed: no theme icon and Windows Mica stays on the dark appearance');

  // Close quits the app; a stuck cleanup must not leave the process hanging.
  const exitPromise = new Promise((resolve) => { app.process().once('exit', (code) => resolve(code)); });
  await doWindow('close');
  const exitCode = await Promise.race([exitPromise, new Promise((resolve) => setTimeout(() => resolve('timeout'), 8000))]);
  console.log('close exit:', exitCode);
  assert(exitCode !== 'timeout', 'closing the window exits the application within 8 seconds');
  closed = true;
  console.log(`WINDOW CONTROLS TEST PASSED (${passed} assertions)`);
} catch (error) {
  console.error('WINDOW CONTROLS TEST FAILED:', error.message);
  process.exitCode = 1;
} finally {
  if (!closed) await app.close().catch(() => {});
}
