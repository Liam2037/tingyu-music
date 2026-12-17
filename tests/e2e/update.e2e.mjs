// End-to-end Windows update UI test.
// Runs the real Electron app against a local signed update feed and verifies:
// auto prompt -> dismiss -> manual open -> download progress -> background
// download -> ready prompt -> verified installer on disk -> narrow layout ->
// up-to-date modal -> error modal.
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { _electron as electron } from 'playwright-core';

const require = createRequire(import.meta.url);
const { createManifestSignature } = require('../../src/main/update-manifest.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CURRENT_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const NEXT_VERSION = (() => {
  const parts = CURRENT_VERSION.split('.').map(Number);
  parts[2] += 1;
  return parts.join('.');
})();
const INSTALLER_NAME = `Tingyu-Music-Setup-${NEXT_VERSION}.exe`;
const PROFILE = path.join(ROOT, '.testdata', 'e2e-update-profile');
const SHOTS = path.join(ROOT, '.testdata', 'shots', 'update');
const ELECTRON = path.join(ROOT, '.toolchain', 'electron', 'electron.exe');
const payload = crypto.randomBytes(2.4 * 1024 * 1024);
const payloadSha = crypto.createHash('sha256').update(payload).digest('hex');
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const publicBase64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');

fs.rmSync(PROFILE, { recursive: true, force: true });
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(PROFILE, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

let release = {
  version: NEXT_VERSION,
  notes: '<b>不是 HTML</b>\n修复若干问题，提升播放稳定性。\n支持 Windows 在线更新。',
};
let feedMode = 'ok';

function signedManifest() {
  const manifest = {
    schema: 1,
    version: release.version,
    notes: release.notes,
    publishedAt: '2026-12-20T02:00:00.000Z',
    url: INSTALLER_NAME,
    sha256: payloadSha,
    size: payload.length,
  };
  manifest.signature = createManifestSignature(manifest, privateKey);
  return manifest;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/latest.json') {
    res.writeHead(302, { location: '/feed/latest.json' });
    res.end();
    return;
  }
  if (url.pathname === '/feed/latest.json') {
    if (feedMode === '500') {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end('{}');
      return;
    }
    const text = JSON.stringify(signedManifest());
    res.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), 'cache-control': 'no-store' });
    res.end(text);
    return;
  }
  if (url.pathname === `/feed/${INSTALLER_NAME}`) {
    res.writeHead(302, { location: `/files/${INSTALLER_NAME}` });
    res.end();
    return;
  }
  if (url.pathname === `/files/${INSTALLER_NAME}`) {
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': payload.length });
    res.on('error', () => {});
    let offset = 0;
    const chunk = 64 * 1024;
    const timer = setInterval(() => {
      if (res.destroyed || offset >= payload.length) {
        clearInterval(timer);
        if (!res.writableEnded) res.end();
        return;
      }
      const end = Math.min(payload.length, offset + chunk);
      res.write(payload.subarray(offset, end));
      offset = end;
    }, 32);
    res.on('close', () => clearInterval(timer));
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain' });
  res.end('missing');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const feedUrl = `http://127.0.0.1:${port}/latest.json`;

const logs = [];
let pageErrors = 0;
let app = null;

async function launch() {
  const env = {
    ...process.env,
    ARIA_USER_DATA_DIR: PROFILE,
    ARIA_UPDATE_FEED_URL: feedUrl,
    ARIA_UPDATE_PUBLIC_KEY: publicBase64,
    ARIA_UPDATE_DEV: '1',
    ARIA_UPDATE_FIRST_CHECK_MS: '450',
    ARIA_UPDATE_CHECK_INTERVAL_MS: '3600000',
    ARIA_DEBUG: '1',
  };
  delete env.ELECTRON_RUN_AS_NODE;
  app = await electron.launch({
    executablePath: ELECTRON,
    args: ['.', '--no-sandbox', '--mute-audio'],
    cwd: ROOT,
    env,
    timeout: 45000,
  });
  const proc = app.process();
  proc?.stderr?.setEncoding?.('utf8');
  proc?.stderr?.on('data', (chunk) => { logs.push('[main:stderr] ' + String(chunk)); });
  proc?.stdout?.setEncoding?.('utf8');
  proc?.stdout?.on('data', (chunk) => { logs.push('[main:stdout] ' + String(chunk)); });
  const page = await app.firstWindow({ timeout: 30000 });
  page.on('console', (message) => {
    logs.push(`[console:${message.type()}] ${message.text()}`);
    if (message.type() === 'error') console.log('[console:error]', message.text().slice(0, 500));
  });
  page.on('pageerror', (error) => { pageErrors++; console.log('[pageerror]', error.stack || error.message); });
  await page.waitForSelector('#sidebar .brand', { timeout: 25000 });
  await page.waitForFunction(() => !document.querySelector('.boot-screen'), { timeout: 20000 });
  return page;
}

async function waitUntilFile(predicate, timeoutMs = 4000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return true;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  return false;
}

async function shot(page, name) {
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(SHOTS, name) });
  console.log('screenshot:', name);
}

let stage = 'first-launch';
let page = null;
try {
  page = await launch();
  stage = 'auto-prompt';
  await page.waitForSelector('#update-modal-title', { timeout: 15000 });
  assert.equal((await page.locator('#update-modal-title').innerText()).trim(), `听屿音乐 v${NEXT_VERSION}`);
  assert.equal((await page.locator('.sidebar-version').innerText()).trim(), `版本 ${CURRENT_VERSION}`);
  assert.equal((await page.locator('.sidebar-update-label').innerText()).trim(), `发现新版本 v${NEXT_VERSION}`);
  const notesText = await page.locator('.update-notes').textContent();
  assert.ok(notesText.includes('<b>不是 HTML</b>'), 'release notes are shown as literal text, not markup');
  assert.ok(notesText.includes('\n'), 'release notes preserve line breaks');
  assert.equal(await page.locator('.update-notes b').count(), 0, 'manifest HTML must never be injected into the renderer');
  assert.equal(await page.locator('.update-meta .update-version-pill-new').innerText(), `新版本 v${NEXT_VERSION}`);
  await shot(page, '01-auto-prompt.png');

  stage = 'ack-notice';
  assert.equal(await waitUntilFile(() => {
    try { return JSON.parse(fs.readFileSync(path.join(PROFILE, 'updates', 'state.json'), 'utf8')).notifiedVersion === NEXT_VERSION; }
    catch { return false; }
  }), true, 'the auto prompt acknowledgement should be persisted for this release');

  stage = 'dismiss';
  await page.locator('.update-foot [data-action="close-modal"]').click();
  await page.waitForFunction(() => !document.querySelector('.update-modal'));
  await page.waitForTimeout(650);
  assert.equal(await page.locator('.update-modal').count(), 0, 'the same release does not keep popping up after dismissal');
  assert.equal((await page.locator('.sidebar-update-label').innerText()).trim(), `发现新版本 v${NEXT_VERSION}`);

  stage = 'manual-open-and-download';
  await page.locator('.sidebar-update').click();
  await page.waitForSelector('#update-modal-title');
  await page.locator('.update-foot [data-action="update-download"]').click();
  await page.waitForFunction((v) => document.querySelector('#update-modal-title')?.textContent === `正在下载 v${v}`, NEXT_VERSION, { timeout: 10000 });
  await page.waitForSelector('[data-update-bar]');
  await page.waitForFunction(() => document.querySelector('[data-update-bytes]')?.textContent?.includes('/'), { timeout: 5000 });
  const progress = await page.evaluate(() => ({
    bar: document.querySelector('[data-update-bar]')?.style.width || '',
    percent: document.querySelector('[data-update-percent]')?.textContent || '',
    bytes: document.querySelector('[data-update-bytes]')?.textContent || '',
    cancel: Boolean(document.querySelector('.update-foot [data-action="update-cancel"]')),
  }));
  assert.ok(progress.cancel, 'a running download can be cancelled');
  assert.ok(progress.bytes.includes('MB'), 'download size is displayed in readable units');
  await shot(page, '02-downloading.png');

  stage = 'background-download';
  await page.locator('.update-foot .btn.secondary').click();
  await page.waitForFunction(() => !document.querySelector('.update-modal'));
  await page.waitForFunction(() => document.querySelector('#update-modal-title')?.textContent === '新版本已准备好', { timeout: 25000 });
  assert.equal(await page.locator('.update-foot [data-action="update-install"]').count(), 1);
  assert.match(await page.locator('.update-foot [data-action="update-install"]').innerText(), /重启并更新/);
  assert.equal((await page.locator('.sidebar-update-label').innerText()).trim(), `新版本 v${NEXT_VERSION} 已就绪`);
  const installerPath = path.join(PROFILE, 'updates', INSTALLER_NAME);
  assert.equal(fs.existsSync(installerPath), true, 'the installer was written to the profile update directory');
  assert.equal(fs.existsSync(`${installerPath}.part`), false);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(installerPath)).digest('hex'), payloadSha);
  await shot(page, '03-ready.png');

  stage = 'narrow-layout';
  await page.locator('.update-foot [data-action="close-modal"]').click();
  await page.waitForFunction(() => !document.querySelector('.update-modal'));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(720, 600));
  await page.waitForTimeout(550);
  assert.equal(await page.locator('#sidebar').isVisible(), false, 'sidebar collapses at 720px');
  assert.equal(await page.locator('#update-shortcut').isVisible(), true, 'narrow windows keep an update entry in the top bar');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, 'no horizontal overflow at 720px');
  await shot(page, '04-narrow-shortcut.png');
  await page.locator('#update-shortcut').click();
  await page.waitForFunction(() => document.querySelector('#update-modal-title')?.textContent === '新版本已准备好');
  await page.waitForTimeout(260);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, 'update modal fits a 720px window');
  await shot(page, '05-narrow-ready-modal.png');
  await page.locator('.update-foot [data-action="close-modal"]').click();

  stage = 'close-first-instance';
  await app.close();
  app = null;
  page = null;

  stage = 'second-launch-up-to-date';
  release = { version: CURRENT_VERSION, notes: '当前版本说明。' };
  feedMode = 'ok';
  page = await launch();
  await page.waitForFunction(() => document.querySelector('.sidebar-update-label')?.textContent === '已是最新版本', { timeout: 15000 });
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.update-modal').count(), 0, 'an up-to-date check happens quietly without a modal');
  await page.locator('.sidebar-update').click();
  await page.waitForFunction(() => document.querySelector('#update-modal-title')?.textContent === '已是最新版本', { timeout: 8000 });
  assert.match(await page.locator('.update-state-title').innerText(), /最新版本/);
  await shot(page, '06-up-to-date.png');
  await page.locator('.update-foot [data-action="close-modal"]').click();
  await page.waitForFunction(() => !document.querySelector('.update-modal'));

  stage = 'check-error-state';
  feedMode = '500';
  await page.locator('.sidebar-update').click();
  await page.waitForFunction(() => document.querySelector('#update-modal-title')?.textContent === '检查更新失败', { timeout: 8000 });
  assert.match(await page.locator('.update-state-title').innerText(), /HTTP 500/);
  assert.equal(await page.locator('.update-foot [data-action="check-update"]').count(), 1, 'the error state offers a retry action');
  assert.equal((await page.locator('.sidebar-version').innerText()).trim(), `版本 ${CURRENT_VERSION}`);
  await shot(page, '07-check-error.png');
  await page.locator('.update-foot [data-action="close-modal"]').click();
  await page.waitForFunction(() => !document.querySelector('.update-modal'));

  assert.equal(pageErrors, 0, 'renderer produced no page errors');
  console.log('update e2e: all assertions passed');
} catch (error) {
  console.error(`[update-e2e] failed at stage: ${stage}`);
  console.error(error?.stack || error);
  console.error(logs.slice(-25).join(''));
  process.exitCode = 1;
} finally {
  if (app) await app.close().catch(() => {});
  await new Promise((resolve) => {
    try { server.closeAllConnections?.(); } catch { /* ignore */ }
    server.close(() => resolve());
  });
}
