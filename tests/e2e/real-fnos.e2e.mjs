/**
 * Real fnOS end-to-end smoke test. Credentials are read from the environment
 * (FNOS_USER / FNOS_PASS) and are never written to disk or printed.
 *
 * Run:  $env:FNOS_USER='...'; $env:FNOS_PASS='...'; node tests/e2e/real-fnos.e2e.mjs
 * This talks to the real NAS at 192.168.1.3:5666 and creates a test-only
 * profile under .testdata/real-fnos-profile (not the user's app data).
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROFILE = path.join(ROOT, '.testdata', 'real-fnos-profile');
const SHOTS = path.join(ROOT, '.testdata', 'shots', 'real-fnos');
const username = process.env.FNOS_USER || '';
const password = process.env.FNOS_PASS || '';
if (!username || !password) {
  console.log('SKIP real fnOS E2E: set FNOS_USER and FNOS_PASS in the environment.');
  process.exit(0);
}
fs.rmSync(PROFILE, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
const env = { ...process.env, ARIA_USER_DATA_DIR: PROFILE, ARIA_DEBUG: '1' };
delete env.ELECTRON_RUN_AS_NODE;
let app;
let exitCode = 1;
let exitExpected = false;
const errors = [];
const t0 = Date.now();
const stamp = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
const log = (...args) => console.log(stamp(), ...args);
let page;
async function goView(view) {
  await page.locator(`#sidebar [data-view="${view}"]`).click();
  await page.waitForTimeout(300);
}
try {
  const installedExe = process.env.ARIA_E2E_EXE || '';
  app = await electron.launch({
    executablePath: installedExe || path.join(ROOT, '.toolchain', 'electron', 'electron.exe'),
    args: installedExe ? ['--no-sandbox', '--mute-audio'] : ['.', '--no-sandbox', '--mute-audio'],
    cwd: ROOT, env, timeout: 45000,
  });
  app.process()?.stderr?.setEncoding?.('utf8');
  app.process()?.stderr?.on('data', (chunk) => { const text = String(chunk); if (/error|uncaught|failed|crash/i.test(text)) log('[main stderr]', text.trim().slice(0, 700)); });
  app.process()?.on('exit', (code, signal) => log('[main exit]', code, signal));
  page = await app.firstWindow({ timeout: 30000 });
  page.on('pageerror', (error) => { errors.push('pageerror: ' + error.message); log('[pageerror]', error.message); });
  page.on('console', (message) => { if (message.type() === 'error') { errors.push('console: ' + message.text()); log('[console.error]', message.text().slice(0, 500)); } });
  page.on('crash', () => { errors.push('renderer crashed'); log('[renderer crashed]'); });
  await page.waitForSelector('#sidebar .brand', { timeout: 25000 });
  await page.waitForFunction(() => !document.querySelector('.boot-screen'), { timeout: 20000 });
  log('booted', await page.title());

  // 1. LAN discovery from the welcome screen.
  await page.locator('[data-action="quick-discover"]').click();
  await page.waitForSelector('.device-chip', { timeout: 30000 });
  const devices = await page.locator('.device-chip').allInnerTexts();
  log('discovered', devices.map((text) => text.replace(/\s+/g, ' ')));
  if (!devices.some((text) => text.includes('192.168.1.3'))) throw new Error('real fnOS 192.168.1.3 was not discovered');
  await page.screenshot({ path: path.join(SHOTS, '01-discovered.png') });

  // 2. Clicking the discovered device must not crash and should guide the user.
  await page.locator('.device-chip').first().click();
  await page.waitForTimeout(600);
  const selected = await page.evaluate(() => ({
    url: document.querySelector('#field-url')?.value,
    name: document.querySelector('#field-name')?.value,
    status: document.querySelector('#form-status')?.innerText || '',
    focused: document.activeElement?.id,
    modal: Boolean(document.querySelector('#modal-root .modal')),
  }));
  log('after device click', selected);
  if (!selected.modal) throw new Error('modal disappeared after clicking discovered device');
  if (!/^http:\/\/192\.168\.1\.3:(5666|5667)$/.test(selected.url || '')) throw new Error('discovered URL was not filled: ' + selected.url);
  if (!selected.status.includes('已选择') || !selected.status.includes('请输入账号和密码')) throw new Error('device selection guidance missing');
  if (selected.focused !== 'field-username') throw new Error('username field was not focused after selecting device');
  await page.screenshot({ path: path.join(SHOTS, '02-device-selected.png') });

  // 3. Real login + automatic sync of the existing fnOS music library.
  await page.locator('#field-username').fill(username);
  await page.locator('#field-password').fill(password);
  await page.locator('#server-submit').click();
  await page.waitForFunction(() => !document.querySelector('#modal-root .modal') || (document.querySelector('#form-status')?.innerText || '').match(/失败|错误|不正确|过期|超时|拒绝|异常/), { timeout: 30000 });
  if (await page.locator('#modal-root .modal').count()) throw new Error('login failed: ' + await page.locator('#form-status').innerText());
  log('login succeeded, modal closed; waiting for sync');
  await page.waitForFunction(() => {
    const banner = document.querySelector('#scan-banner');
    const text = banner?.innerText || '';
    return text.includes('同步完成') || text.includes('同步失败');
  }, { timeout: 180000 });
  const bannerText = (await page.locator('#scan-banner').innerText()).replace(/\s+/g, ' ');
  log('sync result:', bannerText);
  if (bannerText.includes('同步失败')) throw new Error('sync failed: ' + bannerText);
  const libraryCount = Number((await page.locator('#sidebar [data-view="library"] .count').innerText()).trim());
  log('sidebar library count', libraryCount);
  if (!(libraryCount > 100)) throw new Error('real library did not sync expected number of tracks: ' + libraryCount);
  await page.waitForSelector('.wall-tile');
  await page.screenshot({ path: path.join(SHOTS, '03-synced-home.png') });

  // 4. Large library must render only one page at a time and remain scrollable.
  const renderStart = Date.now();
  await goView('library');
  await page.waitForSelector('.track-row');
  await page.waitForTimeout(300);
  const renderMs = Date.now() - renderStart;
  let stats = await page.evaluate(() => ({ rows: document.querySelectorAll('.track-row').length, nodes: document.querySelectorAll('*').length, more: document.querySelector('.load-more-row .btn')?.innerText || '' }));
  log('library page:', { renderMs, ...stats });
  if (stats.rows !== 100) throw new Error('expected first library page of 100 rows, got ' + stats.rows);
  if (!stats.more.includes('/')) throw new Error('load-more hint missing');
  const scrollPerf = await page.evaluate(async () => { const el = document.querySelector('#view'); el.scrollTop = 0; let frames = 0; const start = performance.now(); let last = start; let maxGap = 0; await new Promise((resolve) => { function tick(t) { frames++; maxGap = Math.max(maxGap, t - last); last = t; el.scrollTop += 45; if (t - start < 1800) requestAnimationFrame(tick); else resolve(); } requestAnimationFrame(tick); }); return { fps: +(frames / 1.8).toFixed(1), maxFrameGapMs: +maxGap.toFixed(1), scrollTop: Math.round(el.scrollTop) }; });
  log('library auto-scroll:', scrollPerf);
  if (scrollPerf.fps < 25) throw new Error('large-library scrolling is still janky: ' + scrollPerf.fps + ' fps');
  await page.screenshot({ path: path.join(SHOTS, '04-library-paged.png') });
  await page.locator('.load-more-row .btn').click();
  await page.waitForFunction(() => document.querySelectorAll('.track-row').length === 200, { timeout: 15000 });
  log('show more -> 200 rows');
  await page.screenshot({ path: path.join(SHOTS, '05-library-200-rows.png') });

  // 5. Play a short real DSD256 file from the NAS (FFmpeg fallback).
  await page.locator('#search-input').fill('Sixology');
  await page.waitForFunction(() => [...document.querySelectorAll('.track-row')].some((row) => row.innerText.includes('Sixology')), { timeout: 15000 });
  const sixologyRow = page.locator('.track-row', { hasText: 'Sixology' }).first();
  const firstResult = (await sixologyRow.innerText()).replace(/\s+/g, ' ').slice(0, 160);
  log('search result:', firstResult);
  if (!firstResult.includes('Sixology')) throw new Error('Sixology test track not found on the real NAS');
  const playStart = Date.now();
  await sixologyRow.click();
  await page.waitForFunction(() => !!document.querySelector('.track-row.is-current.is-playing'), { timeout: 60000 });
  await page.waitForFunction(() => { const t = document.querySelector('#player-bar [data-time-current]')?.textContent || ''; return t !== '0:00' && t !== '--:--' && t !== ''; }, { timeout: 30000 });
  const playMs = Date.now() - playStart;
  log('DSD256 playback started in', playMs, 'ms; now time:', await page.locator('#player-bar [data-time-current]').innerText());
  await page.screenshot({ path: path.join(SHOTS, '06-dsd-playing.png') });

  // 6. Albums / artists render without exceptions.
  await page.locator('#search-clear').click();
  await page.waitForTimeout(400);
  await goView('albums');
  await page.waitForSelector('.album-card');
  const albumCount = await page.locator('.album-card').count();
  log('albums:', albumCount);
  await page.screenshot({ path: path.join(SHOTS, '07-albums.png') });
  await goView('artists');
  await page.waitForSelector('.artist-card');
  log('artists:', await page.locator('.artist-card').count());
  await page.screenshot({ path: path.join(SHOTS, '08-artists.png') });

  // 7. Close the window; the app must exit.
  exitExpected = true;
  const exitPromise = new Promise((resolve) => app.process().once('exit', (code) => resolve(code)));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close()).catch(() => {});
  const code = await Promise.race([exitPromise, new Promise((resolve) => setTimeout(() => resolve('timeout'), 8000))]);
  log('close exit:', code);
  if (code === 'timeout') throw new Error('app did not exit after closing the window');
  if (errors.length) throw new Error('renderer errors: ' + errors.join(' | '));
  exitCode = 0;
  const summary = { at: new Date().toISOString(), libraryCount, renderMs, scrollPerf, playMs, albumCount, discovered: devices, bannerText: bannerText.slice(0, 200) };
  fs.writeFileSync(path.join(SHOTS, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log('REAL FNOS E2E PASSED', JSON.stringify(summary));
} catch (error) {
  console.error('REAL FNOS E2E FAILED:', error.stack || error.message);
  if (page && !page.isClosed()) await page.screenshot({ path: path.join(SHOTS, 'failure.png') }).catch(() => {});
} finally {
  if (!exitExpected) await app?.close().catch(() => {});
  process.exitCode = exitCode;
}
