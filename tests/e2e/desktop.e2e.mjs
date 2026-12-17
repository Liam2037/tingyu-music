import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';
import { startWebDAVServer } from '../helpers/webdav-server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIXTURES = path.join(ROOT, 'tests', 'fixtures', 'library');
const SHOTS = path.join(ROOT, '.testdata', 'shots', 'e2e');
const PROFILE = path.join(ROOT, '.testdata', 'e2e-profile');
const ELECTRON = path.join(ROOT, '.toolchain', 'electron', 'electron.exe');
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
fs.rmSync(PROFILE, { recursive: true, force: true });

const logs = [];
let pageErrors = 0;
let shotIndex = 0;
const dav = await startWebDAVServer(FIXTURES, { username: 'aria', password: 'e2e-password' });

function shotName(label) {
  shotIndex++;
  return `${String(shotIndex).padStart(2, '0')}-${label}.png`;
}

async function launchApp() {
  const env = { ...process.env, ARIA_USER_DATA_DIR: PROFILE, ARIA_DEBUG: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath: ELECTRON,
    args: ['.', '--no-sandbox', '--mute-audio'],
    cwd: ROOT,
    env,
    timeout: 45000,
  });
  const proc = app.process();
  proc?.stderr?.setEncoding?.('utf8');
  proc?.stderr?.on('data', (chunk) => { const text = String(chunk); logs.push('[main:stderr] ' + text); if (/transcode|ffmpeg|aria invoke|Error|error/i.test(text)) console.log('[main:stderr]', text.trim().slice(0, 900)); });
  proc?.stdout?.setEncoding?.('utf8');
  proc?.stdout?.on('data', (chunk) => { logs.push('[main:stdout] ' + String(chunk)); });
  const page = await app.firstWindow({ timeout: 30000 });
  page.on('console', (message) => {
    const text = `[console:${message.type()}] ${message.text()}`;
    logs.push(text);
    if (message.type() === 'error') console.log(text.slice(0, 600));
  });
  page.on('pageerror', (error) => { pageErrors++; console.log('[pageerror]', error.stack || error.message); });
  await page.waitForSelector('#sidebar .brand', { timeout: 25000 });
  await page.waitForFunction(() => !document.querySelector('.boot-screen'), { timeout: 20000 });
  return { app, page };
}

async function shot(page, label) {
  await page.waitForTimeout(520);
  await page.waitForFunction(() => !document.querySelector('#toast-root .toast'), { timeout: 5200 }).catch(() => {});
  const name = shotName(label);
  await page.screenshot({ path: path.join(SHOTS, name) });
  console.log('screenshot:', name);
  return name;
}

async function goView(view) {
  await page.locator(`#sidebar [data-view="${view}"]`).click();
  await page.waitForTimeout(300);
}

let app;
let page;
let stage = 'boot';
try {
  ({ app, page } = await launchApp());
  await shot(page, 'welcome-dark');

  // Add the in-process WebDAV "NAS".
  stage = 'open-add-server';
  await page.locator('.topbar-add').click();
  await page.waitForSelector('#modal-root .modal');
  await shot(page, 'add-server-fnos');
  await page.locator('.source-tab[data-protocol="webdav"]').click();
  await page.locator('.access-pill[data-access="remote"]').click();
  await page.waitForSelector('.access-pill[data-access="remote"].is-active');
  const remoteHelp = await page.locator('#server-form-area').innerText();
  if (!/远程地址|HTTPS|公网/.test(remoteHelp)) throw new Error('remote access mode did not show its dedicated guidance');
  await shot(page, 'add-server-remote-access');
  await page.locator('.access-pill[data-access="lan"]').click();
  await page.waitForSelector('.access-pill[data-access="lan"].is-active');
  await page.locator('#field-name').fill('家庭音乐 WebDAV');
  await page.locator('#field-url').fill(dav.url);
  await page.locator('#field-username').fill(dav.username);
  await page.locator('#field-password').fill(dav.password);
  await shot(page, 'add-server-webdav');
  stage = 'test-and-save-server';
  await page.locator('#server-submit').click();
  await page.waitForSelector('.folder-modal', { timeout: 25000 });
  await page.waitForSelector('.folder-row', { timeout: 15000 });
  await shot(page, 'folder-picker');
  const folderNames = await page.locator('.folder-row .folder-name').allInnerTexts();
  if (!folderNames.includes('微光收集者')) throw new Error('folder picker did not list the fixture folders: ' + folderNames.join(', '));

  stage = 'scan-library';
  await page.locator('#folder-scan-btn').click();
  await page.waitForSelector('.daily-pick', { timeout: 40000 });
  await page.waitForFunction(() => Boolean(document.querySelector('.wall-tile')), { timeout: 20000 });
  const posterLabel = await page.locator('.wall-tile').first().getAttribute('aria-label');
  if (!posterLabel || !posterLabel.startsWith('今日推荐：')) throw new Error('daily poster is missing: ' + posterLabel);
  if (await page.locator('.wall-tile').count() < 2) throw new Error('album wall should contain multiple covers');
  if (await page.locator('.wall-tile button').count()) throw new Error('album cover must not contain nested buttons');
  if (await page.locator('.stats-row').count()) throw new Error('the four stats cards should be removed from Home');
  if (await page.locator('.home-poster-head').count()) throw new Error('poster heading text should be removed from Home');
  await shot(page, 'home-library');

  stage = 'library-view';
  await goView('library');
  await page.waitForSelector('.track-row');
  const rowCount = await page.locator('.track-row').count();
  if (rowCount !== 12) throw new Error(`expected 12 track rows, got ${rowCount}`);
  await shot(page, 'library');
  const titles = await page.locator('.track-row .track-title').allInnerTexts();
  console.log('first titles:', titles.slice(0, 5).join(' / '));
  for (const expected of ['晨雾里', '灯火晚安', '零点的桥', '南方来信', '慢慢醒来', 'Blue Hour']) {
    if (!titles.includes(expected)) throw new Error('missing track in UI: ' + expected);
  }

  stage = 'play-flac';
  await page.locator('.track-row', { hasText: '晨雾里' }).first().click();
  await page.waitForFunction(() => {
    const row = document.querySelector('.track-row.is-current.is-playing');
    return Boolean(row && row.innerText.includes('晨雾里'));
  }, { timeout: 25000 });
  await page.waitForFunction(() => {
    const el = document.querySelector('#player-bar [data-time-current]');
    return el && el.textContent.trim() !== '0:00';
  }, { timeout: 12000 });
  const playerTitle = await page.locator('#player-bar .pb-title').innerText();
  if (!playerTitle.includes('晨雾里')) throw new Error('player bar title mismatch: ' + playerTitle);
  const totalTime = await page.locator('#player-bar [data-time-total]').innerText();
  if (totalTime !== '0:34') throw new Error('FLAC duration should be 0:34, got ' + totalTime);
  await shot(page, 'library-playing-flac');

  stage = 'pause-resume';
  await page.locator('#player-bar .pb-center [data-action="toggle-play"]').click();
  await page.waitForFunction(() => !document.querySelector('.track-row.is-current')?.classList.contains('is-playing'), { timeout: 5000 });
  await page.locator('#player-bar .pb-center [data-action="toggle-play"]').click();
  await page.waitForFunction(() => document.querySelector('.track-row.is-current')?.classList.contains('is-playing'), { timeout: 8000 });

  stage = 'seek-flac';
  await page.evaluate(() => {
    const slider = document.querySelector('#player-bar [data-seek]');
    slider.value = '500';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    slider.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(1300);
  const seekedTime = await page.locator('#player-bar [data-time-current]').first().innerText();
  const toSeconds = (value) => { const parts = value.split(':').map(Number); return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1]; };
  if (toSeconds(seekedTime) < 10) throw new Error('seek did not move playback position: ' + seekedTime);
  console.log('seeked to', seekedTime);

  stage = 'favorite';
  await page.locator('.track-row.is-current .heart-btn').click();
  await page.waitForFunction(() => document.querySelector('.track-row.is-current .heart-btn')?.classList.contains('is-favorite'), { timeout: 5000 });
  if (!(await page.locator('.track-row.is-current .heart-btn').evaluate((el) => el.classList.contains('is-favorite')))) throw new Error('favorite state did not update in the track row');

  stage = 'volume';
  await page.evaluate(() => {
    const slider = document.querySelector('#player-bar [data-volume]');
    slider.value = '35';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(250);
  const volumeValue = await page.locator('#player-bar [data-volume]').inputValue();
  if (volumeValue !== '35') throw new Error('volume slider did not accept 35: ' + volumeValue);

  stage = 'next-track';
  const beforeNext = await page.locator('#player-bar .pb-title').innerText();
  await page.locator('#player-bar .pb-controls [data-action="next"]').click();
  await page.waitForFunction((previous) => {
    const title = document.querySelector('#player-bar .pb-title')?.textContent || '';
    return title && title !== previous;
  }, beforeNext, { timeout: 8000 });
  await page.waitForFunction(() => Boolean(document.querySelector('.track-row.is-current.is-playing')), { timeout: 40000 });
  const afterNext = await page.locator('#player-bar .pb-title').innerText();
  console.log('next track:', beforeNext, '→', afterNext);
  await shot(page, 'library-next-track');

  stage = 'now-playing';
  await page.locator('#player-bar .pb-cover-btn').click();
  await page.waitForSelector('#now-playing.is-open', { timeout: 5000 });
  await page.waitForTimeout(500);
  await shot(page, 'now-playing');
  await page.locator('#now-playing .np-topbar [data-action="toggle-np-queue"]').click();
  await page.waitForSelector('#now-playing.queue-open');
  await shot(page, 'now-playing-queue');
  await page.locator('#now-playing [data-action="close-np-queue"]').click();
  await page.waitForFunction(() => !document.querySelector('#now-playing').classList.contains('queue-open'));
  await page.locator('#now-playing [data-action="close-now-playing"]').click();
  await page.waitForFunction(() => !document.querySelector('#now-playing').classList.contains('is-open'));

  stage = 'queue-view';
  await goView('queue');
  await page.waitForSelector('.queue-row');
  await shot(page, 'queue');

  stage = 'search';
  await page.locator('#search-input').fill('晨雾');
  await page.waitForSelector('.search-title', { timeout: 5000 });
  await page.waitForFunction(() => document.querySelectorAll('.track-row').length > 0, { timeout: 5000 });
  await shot(page, 'search');
  await page.locator('#search-clear').click();
  await page.waitForFunction(() => !document.querySelector('.search-title'), { timeout: 5000 });

  stage = 'albums';
  await goView('albums');
  await page.waitForSelector('.album-card');
  const albumCount = await page.locator('.album-card').count();
  if (albumCount < 3) throw new Error('expected at least 3 albums, got ' + albumCount);
  for (const expected of ['微光收集者', '城市夜航', 'Blue Echoes']) {
    if (!(await page.locator('.album-card', { hasText: expected }).count())) throw new Error('missing album card: ' + expected);
  }
  await shot(page, 'albums');
  await page.locator('.album-card', { hasText: '微光收集者' }).click();
  await page.waitForSelector('.detail-title', { timeout: 5000 });
  const albumTitle = await page.locator('.detail-title').innerText();
  if (!albumTitle.includes('微光收集者')) throw new Error('album detail title mismatch: ' + albumTitle);
  const albumRows = await page.locator('.track-row').count();
  if (albumRows !== 4) throw new Error('expected 4 tracks in album detail, got ' + albumRows);
  await shot(page, 'album-detail');

  stage = 'artists';
  await goView('artists');
  await page.waitForSelector('.artist-card');
  await shot(page, 'artists');
  await page.locator('.artist-card', { hasText: '北纬三十度' }).click();
  await page.waitForSelector('.artist-detail');
  await shot(page, 'artist-detail');

  stage = 'favorites';
  await goView('favorites');
  await page.waitForSelector('.favorites-hero');
  if ((await page.locator('.track-row').count()) !== 1) throw new Error('favorites view should show 1 track');
  await shot(page, 'favorites');

  stage = 'alac-transcode';
  await goView('library');
  await page.waitForSelector('.track-row');
  await page.locator('.track-row', { hasText: '灯火晚安' }).first().click();
  await page.waitForFunction(() => {
    const row = document.querySelector('.track-row.is-current.is-playing');
    return Boolean(row && row.innerText.includes('灯火晚安'));
  }, { timeout: 45000 });
  await page.waitForFunction(() => {
    const el = document.querySelector('#player-bar [data-time-current]');
    return el && el.textContent.trim() !== '0:00';
  }, { timeout: 15000 });
  const transcodeCache = path.join(PROFILE, 'transcode-cache');
  const cacheFiles = fs.existsSync(transcodeCache) ? fs.readdirSync(transcodeCache).filter((f) => f.endsWith('.wav')) : [];
  if (!cacheFiles.length) throw new Error('ALAC transcode cache file was not created');
  console.log('ALAC transcode cache files:', cacheFiles.length);
  await page.evaluate(() => {
    const slider = document.querySelector('#player-bar [data-seek]');
    slider.value = '550';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    slider.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(1400);
  const alacSeekTime = await page.locator('#player-bar [data-time-current]').first().innerText();
  if (toSeconds(alacSeekTime) < 12) throw new Error('ALAC seek did not move playback: ' + alacSeekTime);
  await shot(page, 'alac-transcoded-playing');
  await page.locator('#player-bar .pb-cover-btn').click();
  await page.waitForSelector('#now-playing.is-open');
  await shot(page, 'now-playing-alac');
  await page.locator('#now-playing [data-action="close-now-playing"]').click();

  stage = 'sidebar-footer';
  await goView('home');
  await shot(page, 'sidebar-footer');

  stage = 'light-theme';
  await page.locator('#theme-fab').click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  await shot(page, 'home-light');
  await page.locator('#theme-fab').click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await goView('home');

  stage = 'persistence';
  const savedTitle = await page.locator('#player-bar .pb-title').innerText();
  await app.close();
  await new Promise((resolve) => setTimeout(resolve, 1000));
  ({ app, page } = await launchApp());
  await page.waitForFunction(() => Boolean(document.querySelector('.wall-tile')) && document.querySelector('#sidebar [data-view="library"] .count')?.textContent.trim() === '12', { timeout: 15000 });
  const restoredTitle = await page.locator('#player-bar .pb-title').innerText().catch(() => '');
  if (!restoredTitle || restoredTitle !== savedTitle) throw new Error(`saved playback state was not restored: expected ${savedTitle}, got ${restoredTitle}`);
  await shot(page, 'restored-after-relaunch');
  console.log('persistence OK:', restoredTitle);
  console.log('UI E2E PASSED; screenshots:', shotIndex, 'pageErrors:', pageErrors);
  if (pageErrors > 0) throw new Error(`Encountered ${pageErrors} uncaught page errors`);
} catch (error) {
  console.error('UI E2E FAILED at stage:', stage);
  console.error(error.stack || error.message);
  if (page) {
    try {
      await page.screenshot({ path: path.join(SHOTS, 'failure.png') });
      console.error('failure screenshot saved. View text:', (await page.locator('#view').innerText()).slice(0, 600).replace(/\n+/g, ' | '));
      if (await page.locator('#modal-root .modal').count()) console.error('modal text:', (await page.locator('#modal-root .modal').innerText()).slice(0, 800).replace(/\n+/g, ' | '));
      if (await page.locator('#toast-root').count()) console.error('toasts:', (await page.locator('#toast-root').innerText()).slice(0, 500));
    } catch (e) { console.error('could not capture failure state:', e.message); }
  }
  console.error('recent console logs:\n' + logs.slice(-20).join('\n'));
  process.exitCode = 1;
} finally {
  if (app) await app.close().catch(() => {});
  await dav.close();
}
