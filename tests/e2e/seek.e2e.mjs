/**
 * Regression for forward seeking during progressive DSD/WAV transcoding.
 * A long DSD track is started, then immediately dragged near the end. Before
 * the fix Chromium waited 15–25s (or looked silent until seeking back) for the
 * sequential FFmpeg to reach the requested PCM. Now a synthetic DSF header +
 * ranged source bytes lets a second decoder start at the target block at once.
 *
 * Run: $env:FNOS_USER='...'; $env:FNOS_PASS='...'; node tests/e2e/seek.e2e.mjs
 * Optional: $env:ARIA_E2E_EXE='E:\软件测试\听屿音乐\听屿音乐.exe'
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROFILE = path.join(ROOT, '.testdata', 'seek-profile');
const SHOTS = path.join(ROOT, '.testdata', 'shots', 'seek-e2e');
const username = process.env.FNOS_USER || '';
const password = process.env.FNOS_PASS || '';
if (!username || !password) { console.log('SKIP seek real fnOS E2E: set FNOS_USER and FNOS_PASS.'); process.exit(0); }
fs.rmSync(PROFILE, { recursive: true, force: true });
fs.mkdirSync(PROFILE, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });
const env = { ...process.env, ARIA_USER_DATA_DIR: PROFILE, ARIA_DEBUG: '1' };
delete env.ELECTRON_RUN_AS_NODE;
let passed = 0;
const assert = (condition, message) => { if (!condition) throw new Error(message); passed++; console.log('PASS', message); };
const installedExe = process.env.ARIA_E2E_EXE || '';
let app;
try {
  app = await electron.launch({
    executablePath: installedExe || path.join(ROOT, '.toolchain', 'electron', 'electron.exe'),
    args: installedExe ? ['--no-sandbox', '--mute-audio'] : ['.', '--no-sandbox', '--mute-audio'],
    cwd: ROOT, env, timeout: 45000,
  });
  app.process()?.stderr?.setEncoding?.('utf8');
  app.process()?.stderr?.on('data', (chunk) => {
    const text = String(chunk);
    if (/error|uncaught|failed|crash/i.test(text) && !/gpu.*WaitForGetOffset|DEP0190|sandbox/i.test(text)) console.log('[main stderr]', text.trim().slice(0, 400));
  });
  const page = await app.firstWindow({ timeout: 30000 });
  page.on('pageerror', (error) => console.log('[pageerror]', error.message));
  await page.waitForFunction(() => !document.querySelector('.boot-screen'), { timeout: 20000 });

  // Log in once to the real fnOS, then reload with an Audio-constructor probe.
  await page.locator('.topbar-add').click();
  await page.waitForSelector('#modal-root .modal');
  // Let LAN discovery finish before typing: its result re-renders the modal
  // and can otherwise wipe a password typed a moment earlier.
  await page.locator('#modal-root [data-action="modal-discover"]:not([disabled])').waitFor({ timeout: 8000 }).catch(() => {});
  await page.locator('#field-url').fill('http://192.168.1.3:5666');
  await page.locator('#field-username').fill(username);
  await page.locator('#field-password').fill(password);
  await page.locator('#server-submit').click();
  await page.waitForFunction(() => !document.querySelector('#modal-root .modal'), { timeout: 30000 });
  await page.waitForFunction(() => (document.querySelector('#scan-banner')?.innerText || '').includes('同步完成'), { timeout: 180000 });
  await page.addInitScript(() => {
    const NativeAudio = window.Audio;
    window.__audios = [];
    window.Audio = function (...args) { const audio = new NativeAudio(...args); window.__audios.push(audio); return audio; };
    window.Audio.prototype = NativeAudio.prototype;
  });
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('.boot-screen'), { timeout: 20000 });
  await page.waitForFunction(() => Boolean(document.querySelector('#sidebar [data-view="library"] .count')), { timeout: 20000 });

  const readAudio = () => page.evaluate(() => {
    const audio = window.__audios?.[window.__audios.length - 1];
    if (!audio) return null;
    return {
      src: audio.src.replace(/\/stream\/[^/]+\//, '/stream/<token>/').slice(0, 120),
      currentTime: Math.round(audio.currentTime * 100) / 100,
      duration: Math.round(audio.duration * 100) / 100,
      paused: audio.paused,
      seeking: audio.seeking,
      readyState: audio.readyState,
      error: audio.error ? { code: audio.error.code, message: audio.error.message } : null,
      buffered: Array.from({ length: audio.buffered.length }, (_, i) => [Math.round(audio.buffered.start(i) * 10) / 10, Math.round(audio.buffered.end(i) * 10) / 10]),
    };
  });
  const seekPct = (value) => page.locator('#player-bar [data-seek]').first().evaluate((el, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);

  // An 11.7-minute DSD track: seeking to 90% after 1.5s is far beyond the
  // sequential PCM written so far.
  const query = '向阳而生 - 日出版';
  await page.locator('#search-input').fill(query);
  await page.waitForFunction((q) => [...document.querySelectorAll('.track-row')].some((row) => row.innerText.includes(q)), query, { timeout: 15000 });
  await page.locator('.track-row', { hasText: query }).first().click();
  await page.waitForFunction(() => document.querySelector('#player-bar [data-play-button]')?.getAttribute('aria-label') === '暂停', { timeout: 20000 });
  await page.waitForTimeout(1500);
  const before = await readAudio();
  console.log('before seek', before);
  assert(before && before.src.includes('encode=1') && before.duration > 600, `long DSD track uses progressive transcode (${before?.duration}s)`);
  assert(before.paused === false && before.currentTime < 10, 'long DSD track is playing near its beginning before the jump');

  const forwardTarget = before.duration * 0.9;
  let t0 = Date.now();
  await seekPct(900);
  await page.waitForFunction((target) => {
    const audio = window.__audios?.[window.__audios.length - 1];
    return Boolean(audio && !audio.seeking && audio.currentTime > target && audio.readyState >= 2);
  }, forwardTarget + 1.2, { timeout: 8000 });
  await page.waitForTimeout(1100);
  const forwardMs = Date.now() - t0;
  const afterForward = await readAudio();
  console.log('forward seek', forwardMs + 'ms', afterForward);
  assert(afterForward && afterForward.currentTime > forwardTarget + 1.2 && !afterForward.seeking, `jumping to 90% starts sound promptly instead of waiting for the sequential transcode (${forwardMs}ms including a 1.1s stability wait)`);
  assert(afterForward.readyState >= 2 && !afterForward.error, 'forward seek produces playable audio without a media error');
  await page.screenshot({ path: path.join(SHOTS, '01-forward-seek.png') });

  // Seeking back to the already-buffered opening region must also recover.
  t0 = Date.now();
  await seekPct(20);
  await page.waitForFunction(() => {
    const audio = window.__audios?.[window.__audios.length - 1];
    return Boolean(audio && !audio.seeking && audio.readyState >= 2 && audio.currentTime < 60);
  }, null, { timeout: 6000 });
  const backStart = await readAudio();
  await page.waitForTimeout(800);
  const backMs = Date.now() - t0;
  const afterBack = await readAudio();
  console.log('back seek', backMs + 'ms', afterBack);
  assert(afterBack && afterBack.currentTime > backStart.currentTime + 0.4 && afterBack.currentTime < 70 && afterBack.readyState >= 2 && !afterBack.error, `seeking back into the opening region keeps sound playing and the clock advancing (${backMs}ms)`);
  console.log(`SEEK E2E PASSED (${passed} assertions)`);
  await app.close().catch(() => {});
  process.exitCode = 0;
} catch (error) {
  console.error('SEEK E2E FAILED:', error.stack || error.message);
  try { const p = await app?.firstWindow(); await p?.screenshot({ path: path.join(SHOTS, 'failure.png') }); } catch { /* ignore */ }
  await app?.close().catch(() => {});
  process.exitCode = 1;
}
