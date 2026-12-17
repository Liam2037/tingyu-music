/**
 * Smoke test for the installed/packaged Windows app. It checks the resource
 * paths that differ from `electron .` (bundled FFmpeg, renderer, prod modules).
 * Run with:  node tests/e2e/installed-smoke.mjs
 * Set ARIA_INSTALLED_EXE to override the default installed location.
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';
import { startWebDAVServer } from '../helpers/webdav-server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const EXE = process.env.ARIA_INSTALLED_EXE || path.join(ROOT, '.testdata', 'installed-tingyu', '听屿音乐.exe');
const PROFILE = path.join(ROOT, '.testdata', 'installed-profile');
const SHOTS = path.join(ROOT, '.testdata', 'shots', 'installed');
fs.rmSync(PROFILE, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
if (!fs.existsSync(EXE)) throw new Error('Installed executable not found: ' + EXE);
const dav = await startWebDAVServer(path.join(ROOT, 'tests', 'fixtures', 'library'), { username: 'aria', password: 'installed-test-password' });
const env = { ...process.env, ARIA_USER_DATA_DIR: PROFILE, ARIA_DEBUG: '1' };
delete env.ELECTRON_RUN_AS_NODE;
let app;
try {
  app = await electron.launch({ executablePath: EXE, args: ['--no-sandbox', '--mute-audio'], cwd: ROOT, env, timeout: 45000 });
  const page = await app.firstWindow({ timeout: 30000 });
  const errors = [];
  page.on('pageerror', (error) => { errors.push(error.message); console.log('[pageerror]', error.message); });
  await page.waitForSelector('#sidebar .brand', { timeout: 25000 });
  await page.waitForFunction(() => !document.querySelector('.boot-screen'), { timeout: 20000 });
  console.log('installed version title:', await page.title());
  await page.locator('.topbar-add').click();
  await page.waitForSelector('#modal-root .modal');
  await page.locator('.source-tab[data-protocol="webdav"]').click();
  await page.locator('#field-name').fill('安装包测试 WebDAV');
  await page.locator('#field-url').fill(dav.url);
  await page.locator('#field-username').fill(dav.username);
  await page.locator('#field-password').fill(dav.password);
  await page.locator('#server-submit').click();
  await page.waitForSelector('.folder-modal', { timeout: 25000 });
  await page.waitForSelector('.folder-row', { timeout: 15000 });
  await page.locator('#folder-scan-btn').click();
  await page.waitForSelector('.daily-pick', { timeout: 40000 });
  await page.waitForFunction(() => document.querySelector('#sidebar [data-view="library"] .count')?.textContent.trim() === '12', { timeout: 20000 });
  console.log('installed package: library sync OK (12 tracks)');
  await page.locator('#sidebar [data-view="library"]').click();
  await page.waitForSelector('.track-row');
  // ALAC exercises the bundled resources/bin/ffmpeg.exe and the transcode cache.
  await page.locator('.track-row', { hasText: '灯火晚安' }).first().click();
  await page.waitForFunction(() => {
    const row = document.querySelector('.track-row.is-current.is-playing');
    return Boolean(row && row.innerText.includes('灯火晚安'));
  }, { timeout: 45000 });
  await page.waitForFunction(() => (document.querySelector('#player-bar [data-time-current]')?.textContent || '0:00') !== '0:00', { timeout: 15000 });
  const cacheDir = path.join(PROFILE, 'transcode-cache');
  const cached = fs.readdirSync(cacheDir).filter((name) => name.endsWith('.wav'));
  if (!cached.length) throw new Error('bundled FFmpeg transcode produced no cache file');
  console.log('installed package: bundled FFmpeg ALAC fallback OK; cache files:', cached.length);
  await page.screenshot({ path: path.join(SHOTS, 'installed-alac-playing.png') });
  if (errors.length) throw new Error('page errors: ' + errors.join('; '));
  console.log('INSTALLED PACKAGE SMOKE TEST PASSED');
} finally {
  if (app) await app.close().catch(() => {});
  await dav.close();
}
