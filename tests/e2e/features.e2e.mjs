/**
 * Real fnOS E2E for the 2026-12-17 feature update:
 * frosted glass theme, animated hero, synced lyrics, main-interface volume,
 * roaming random play, and progressive WAV near-instant track switching.
 * Credentials come from FNOS_USER / FNOS_PASS and are never written or logged.
 * Run: node tests/e2e/features.e2e.mjs
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROFILE = path.join(ROOT, '.testdata', 'features-profile');
const SHOTS = path.join(ROOT, '.testdata', 'shots', 'features-e2e');
const username = process.env.FNOS_USER || '';
const password = process.env.FNOS_PASS || '';
if (!username || !password) { console.log('SKIP features real fnOS E2E: set FNOS_USER and FNOS_PASS.'); process.exit(0); }
fs.rmSync(PROFILE, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
const env = { ...process.env, ARIA_USER_DATA_DIR: PROFILE, ARIA_DEBUG: '1' };
delete env.ELECTRON_RUN_AS_NODE;
let passed = 0;
const assert = (condition, message) => { if (!condition) throw new Error(message); passed++; console.log('PASS', message); };
const errors = [];
let app;
let exitExpected = false;
let exitCode = 1;
try {
  const installedExe = process.env.ARIA_E2E_EXE || '';
  app = await electron.launch({
    executablePath: installedExe || path.join(ROOT, '.toolchain', 'electron', 'electron.exe'),
    args: installedExe ? ['--no-sandbox', '--mute-audio'] : ['.', '--no-sandbox', '--mute-audio'],
    cwd: ROOT, env, timeout: 45000,
  });
  app.process()?.stderr?.setEncoding?.('utf8');
  app.process()?.stderr?.on('data', (chunk) => { const text = String(chunk); if (/error|uncaught|failed|crash/i.test(text) && !/gpu.*WaitForGetOffset|DEP0190/.test(text)) console.log('[main stderr]', text.trim().slice(0, 600)); });
  const page = await app.firstWindow({ timeout: 30000 });
  page.on('pageerror', (error) => { errors.push(error.message); console.log('[pageerror]', error.message); });
  page.on('console', (message) => { if (message.type() === 'error') { errors.push(message.text()); console.log('[console.error]', message.text().slice(0, 400)); } });
  page.on('requestfailed', (request) => console.log('[requestfailed]', request.failure()?.errorText, request.resourceType(), request.url().replace(/\/stream\/[^/]+\//, '/stream/<token>/').slice(0, 200)));
  page.on('crash', () => { errors.push('renderer crashed'); console.log('[renderer crashed]'); });
  const playingNow = () => page.waitForFunction(() => document.querySelector('#player-bar [data-play-button]')?.getAttribute('aria-label') === '暂停', { timeout: 20000 });
  const currentTitle = () => page.locator('#player-bar .pb-title').innerText().catch(() => '');
  await page.waitForSelector('#sidebar .brand', { timeout: 25000 });
  await page.waitForFunction(() => !document.querySelector('.boot-screen'), { timeout: 20000 });

  // Login to the real fnOS.
  await page.locator('.topbar-add').click();
  await page.waitForSelector('#modal-root .modal');
  await page.locator('#field-url').fill('http://192.168.1.3:5666');
  await page.locator('#field-username').fill(username);
  await page.locator('#field-password').fill(password);
  await page.locator('#server-submit').click();
  await page.waitForFunction(() => !document.querySelector('#modal-root .modal'), { timeout: 30000 });
  await page.waitForFunction(() => (document.querySelector('#scan-banner')?.innerText || '').includes('同步完成'), { timeout: 180000 });
  const count = Number((await page.locator('#sidebar [data-view="library"] .count').innerText()).trim());
  assert(count > 100, `real fnOS library synced (${count} tracks)`);
  const sidebarInfo = await page.evaluate(() => ({
    navs: [...document.querySelectorAll('#sidebar .nav-label-text')].map((el) => el.textContent.trim()),
    traffic: document.querySelectorAll('.traffic-lights').length,
    sidebarFooter: document.querySelectorAll('#sidebar .sidebar-footer').length,
    brandSub: document.querySelectorAll('#sidebar .brand-sub').length,
    navFont: parseFloat(getComputedStyle(document.querySelector('#sidebar [data-view="home"] .nav-label-text')).fontSize),
    brandIcon: Math.round(document.querySelector('#sidebar .brand-icon').getBoundingClientRect().width),
    brandNameFont: parseFloat(getComputedStyle(document.querySelector('#sidebar .brand-name')).fontSize),
    nasStatus: document.querySelectorAll('#sidebar .nas-status').length,
    settingsNav: document.querySelectorAll('#sidebar [data-view="settings"], #mobile-nav [data-view="settings"]').length,
    contactLabel: document.querySelector('#sidebar .sidebar-contact-label')?.textContent?.trim() || '',
    contact: document.querySelector('#sidebar .sidebar-contact-value')?.textContent?.trim() || '',
    version: document.querySelector('#sidebar .sidebar-version')?.textContent?.trim() || '',
    contactAboveVersion: document.querySelector('#sidebar .sidebar-contact').getBoundingClientRect().bottom <= document.querySelector('#sidebar .sidebar-version').getBoundingClientRect().top,
    versionGap: Math.round(document.querySelector('#sidebar').getBoundingClientRect().bottom - document.querySelector('#sidebar .sidebar-version').getBoundingClientRect().bottom),
  }));
  console.log('sidebar', sidebarInfo);
  assert(sidebarInfo.navs.join(',') === '首页,歌曲,专辑,艺术家,我喜欢的音乐,播放队列,音乐漫游,添加本地音乐,添加网盘音乐,扫描封面歌词', 'Settings is removed; the music destinations remain in order with local, netdisk and metadata-scan shortcuts under 音乐漫游');
  assert(sidebarInfo.traffic === 0 && sidebarInfo.sidebarFooter === 0 && sidebarInfo.brandSub === 0, 'traffic lights, sidebar footer cards and the logo subtitle stay removed');
  assert(sidebarInfo.settingsNav === 0 && sidebarInfo.nasStatus === 0 && sidebarInfo.contactLabel === 'QQ群' && sidebarInfo.contact === '777682935' && /^版本 \d+\.\d+\.\d+$/.test(sidebarInfo.version) && sidebarInfo.contactAboveVersion && sidebarInfo.versionGap >= 8 && sidebarInfo.versionGap <= 34, 'footer shows author contact above the app version at the very bottom; Settings and NAS cards are gone');
  assert(sidebarInfo.brandIcon >= 42 && sidebarInfo.brandNameFont >= 26 && sidebarInfo.navFont >= 15, 'logo and brand name are a touch larger, and nav labels keep their larger size');
  await page.screenshot({ path: path.join(SHOTS, '00-sidebar-footer.png') });
  await page.waitForSelector('.wall-tile');

  // Pressing the logo or Home while Home is already showing must not rebuild
  // the poster wall / replay image fades. Returning from another view should
  // also reuse the same loaded wall DOM.
  await page.evaluate(() => {
    window.__ariaHomeWall = document.querySelector('#album-wall');
    window.__ariaHomeImg = document.querySelector('.wall-tile img');
    window.__ariaHomePick = document.querySelector('.daily-pick');
  });
  await page.locator('#sidebar .brand').click();
  await page.waitForTimeout(450);
  let homeClickProbe = await page.evaluate(() => ({
    wallSame: window.__ariaHomeWall === document.querySelector('#album-wall') && Boolean(window.__ariaHomeWall?.isConnected),
    imgKept: Boolean(window.__ariaHomeImg && window.__ariaHomeImg.isConnected && window.__ariaHomeWall.contains(window.__ariaHomeImg)),
    pickSame: window.__ariaHomePick === document.querySelector('.daily-pick') && Boolean(window.__ariaHomePick?.isConnected),
  }));
  console.log('brand click on home', homeClickProbe);
  assert(homeClickProbe.wallSame && homeClickProbe.imgKept && homeClickProbe.pickSame, 'clicking the logo while Home is active is a quiet no-op: wall, daily pick and loaded covers stay the same nodes');
  await page.locator('#sidebar [data-view="home"]').click();
  await page.waitForTimeout(350);
  homeClickProbe = await page.evaluate(() => ({
    wallSame: window.__ariaHomeWall === document.querySelector('#album-wall') && Boolean(window.__ariaHomeWall?.isConnected),
    imgKept: Boolean(window.__ariaHomeImg && window.__ariaHomeImg.isConnected && window.__ariaHomeWall.contains(window.__ariaHomeImg)),
    pickSame: window.__ariaHomePick === document.querySelector('.daily-pick') && Boolean(window.__ariaHomePick?.isConnected),
  }));
  console.log('home nav click on home', homeClickProbe);
  assert(homeClickProbe.wallSame && homeClickProbe.imgKept && homeClickProbe.pickSame, 'clicking Home while Home is active does not rebuild the poster wall or flash its images');
  await page.locator('#sidebar [data-view="library"]').click();
  await page.waitForSelector('.track-row', { timeout: 15000 });
  await page.locator('#sidebar [data-view="home"]').click();
  await page.waitForSelector('.wall-tile');
  await page.waitForTimeout(300);
  const homeReturnProbe = await page.evaluate(() => ({
    wallSame: window.__ariaHomeWall === document.querySelector('#album-wall') && Boolean(window.__ariaHomeWall?.isConnected),
    imgKept: Boolean(window.__ariaHomeImg && window.__ariaHomeImg.isConnected && window.__ariaHomeWall.contains(window.__ariaHomeImg)),
  }));
  console.log('return home', homeReturnProbe);
  assert(homeReturnProbe.wallSame && homeReturnProbe.imgKept, 'returning Home from another view reuses the existing poster wall and keeps its loaded cover images instead of flashing');

  // Glass theme + Kugou Wave-inspired album wall (mosaic of many covers).
  await page.waitForTimeout(900);
  const ui = await page.evaluate(() => {
    const sidebar = document.querySelector('#sidebar');
    const table = document.querySelector('.track-table');
    return {
      usesAcrylic: document.documentElement.classList.contains('uses-acrylic') && document.body.classList.contains('uses-acrylic'),
      bodyBg: getComputedStyle(document.body).backgroundColor,
      appBg: getComputedStyle(document.querySelector('#app')).backgroundColor,
      wallpaper: getComputedStyle(document.body).backgroundImage,
      sidebarBg: getComputedStyle(sidebar).backgroundImage,
      sidebarBlur: getComputedStyle(sidebar).backdropFilter,
      tableBlur: table ? getComputedStyle(table).backdropFilter : '',
      wallTiles: document.querySelectorAll('.wall-tile:not([data-duplicate])').length,
      wallClones: document.querySelectorAll('.wall-tile[data-duplicate]').length,
      wallNestedButtons: document.querySelectorAll('.wall-tile button').length,
      wallDisplay: getComputedStyle(document.querySelector('#album-wall') || document.body).display,
      wallColumns: document.querySelectorAll('.wall-column').length,
      wallDown: document.querySelectorAll('.wall-column.down').length,
      wallUp: document.querySelectorAll('.wall-column.up').length,
      wallAnimationNames: [...document.querySelectorAll('.wall-column-track')].map((el) => getComputedStyle(el).animationName),
      wallAnimationDurations: [...document.querySelectorAll('.wall-column-track')].map((el) => getComputedStyle(el).animationDuration),
      wallHeight: document.querySelector('#album-wall')?.getBoundingClientRect().height || 0,
      wallOverflow: getComputedStyle(document.querySelector('#album-wall') || document.body).overflowY,
      wallRatios: [...new Set([...document.querySelectorAll('.wall-tile:not([data-duplicate])')].map((el) => el.style.aspectRatio))].length,
      wallOverlays: document.querySelectorAll('.wall-tile:not([data-duplicate]) .wall-tile-info').length,
      wallBadges: document.querySelectorAll('.wall-tile:not([data-duplicate]) .wall-tile-play').length,
      heroCopy: document.querySelectorAll('.hero-copy, .hero-actions').length,
      posterLabel: document.querySelector('.wall-tile')?.getAttribute('aria-label') || '',
      posterHead: document.querySelectorAll('.home-poster-head').length,
      statsCards: document.querySelectorAll('.stats-row').length,
      themeFab: Boolean(document.querySelector('#theme-fab')),
      volumeSlider: Boolean(document.querySelector('#player-bar [data-volume]')),
    };
  });
  console.log('UI', ui);
  assert(ui.usesAcrylic, 'Windows 11 Mica see-through window material is active so the real desktop wallpaper faintly shows behind the app');
  assert(ui.bodyBg === 'rgba(0, 0, 0, 0)' && ui.appBg === 'rgba(10, 12, 24, 0.38)' && ui.wallpaper === 'none', 'dark theme is a transparent tint over the real wallpaper (no painted in-app wallpaper in Mica mode)');
  assert(ui.sidebarBg.includes('gradient') && ui.sidebarBlur === 'none' && ui.tableBlur === 'none', 'surfaces stay translucent glass over the OS blur; CSS backdrop blur is off to keep resizing smooth');
  assert(ui.wallTiles >= 24 && ui.wallNestedButtons === 0 && ui.heroCopy === 0 && ui.posterLabel.startsWith('今日推荐：'), 'home is a dense wall of many album covers — no nested buttons, no hero copy');
  assert(ui.wallClones === ui.wallTiles, 'every album column is duplicated for a seamless infinite loop');
  assert(ui.wallDisplay === 'flex' && ui.wallColumns === 6 && ui.wallDown === 3 && ui.wallUp === 3, 'wall has six columns: left three go down, right three go up');
  assert(ui.wallAnimationNames.every((name) => /wallTrain(Up|Down)/.test(name)) && ui.wallAnimationDurations.every((value) => parseFloat(value) >= 50), 'columns drift slowly with CSS train animations');
  assert(ui.wallOverlays === ui.wallTiles && ui.wallBadges === ui.wallTiles && ui.wallRatios >= 3, 'every cover has title/play overlay and covers mix several aspect ratios');
  assert(ui.wallHeight >= 400 && ui.wallHeight <= 640 && ui.wallOverflow === 'hidden', 'album wall is a fixed-height window, not an endlessly long page');
  assert(ui.posterHead === 0 && ui.statsCards === 0, 'poster heading, wheel hint and the four stats cards are removed');
  assert(ui.themeFab, 'appearance switch is back on the main interface (bottom-right floating button)');
  // Different columns drift in opposite directions, slowly and continuously.
  const trainBefore = await page.evaluate(() => [...document.querySelectorAll('.wall-column-track')].filter((el) => el.offsetParent !== null).map((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42));
  await page.waitForTimeout(1300);
  const trainAfter = await page.evaluate(() => [...document.querySelectorAll('.wall-column-track')].filter((el) => el.offsetParent !== null).map((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42));
  const trainDeltas = trainAfter.map((value, index) => Math.round((value - trainBefore[index]) * 10) / 10);
  console.log('wall train deltas (px):', trainDeltas);
  assert(trainDeltas.slice(0, 3).every((value) => value > 1) && trainDeltas.slice(3).every((value) => value < -1), 'left columns slowly move down while right columns slowly move up');
  await page.screenshot({ path: path.join(SHOTS, '01-glass-home.png') });

  // Hovering a cover reveals the Kugou-Wave-style title/play overlay.
  const wallBox = await page.locator('#album-wall').boundingBox();
  const hoverPoint = await page.evaluate(() => {
    const wall = document.querySelector('#album-wall');
    const r = wall.getBoundingClientRect();
    for (const el of wall.querySelectorAll('.wall-tile')) {
      const b = el.getBoundingClientRect();
      const x = b.left + b.width / 2;
      const y = b.top + b.height / 2;
      if (x < r.left + 8 || x > r.right - 8 || y < r.top + 8 || y > r.bottom - 8) continue;
      if (document.elementFromPoint(x, y)?.closest('.wall-tile') !== el) continue;
      return { x, y };
    }
    return null;
  });
  assert(Boolean(hoverPoint), 'a visible album tile is available for hover inspection');
  await page.mouse.move(hoverPoint.x, hoverPoint.y);
  await page.waitForTimeout(420);
  const hoverOverlay = await page.evaluate(([x, y]) => { const tile = document.elementFromPoint(x, y)?.closest('.wall-tile'); const el = tile?.querySelector('.wall-tile-info'); return el ? parseFloat(getComputedStyle(el).opacity) : 0; }, [hoverPoint.x, hoverPoint.y]);
  assert(hoverOverlay > 0.5, 'hovering an album tile reveals its title and play affordance');
  const hoverTrainBefore = await page.evaluate(() => [...document.querySelectorAll('.wall-column-track')].filter((el) => el.offsetParent !== null).map((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42));
  await page.waitForTimeout(900);
  const hoverTrainAfter = await page.evaluate(() => [...document.querySelectorAll('.wall-column-track')].filter((el) => el.offsetParent !== null).map((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42));
  const hoverTrainDeltas = hoverTrainAfter.map((value, index) => Math.round((value - hoverTrainBefore[index]) * 10) / 10);
  console.log('wall train deltas while hovering (px):', hoverTrainDeltas);
  assert(hoverTrainDeltas.slice(0, 3).every((value) => value > 1) && hoverTrainDeltas.slice(3).every((value) => value < -1), 'album trains keep moving while the mouse hovers over the wall');

  // PureTune-inspired daily recommendation hero, using our own NAS library.
  const dailyInfo = await page.evaluate(() => ({
    title: document.querySelector('.daily-pick-title')?.textContent?.trim() || '',
    rows: document.querySelectorAll('.daily-pick-row').length,
    play: Boolean(document.querySelector('[data-action="daily-play"]')),
    greeting: document.querySelector('.home-greeting-title')?.textContent?.trim() || '',
    eyebrowCount: document.querySelectorAll('.daily-pick-eyebrow').length,
  }));
  console.log('daily hero', dailyInfo);
  assert(dailyInfo.title === '每日推荐' && dailyInfo.rows === 3 && dailyInfo.play && dailyInfo.greeting.length > 0, 'daily recommendation hero shows greeting, 3-track preview and play button');
  assert(dailyInfo.eyebrowCount === 0 && !/[0-9]+月|[0-9]+日|星期|夜深了|上午好|下午好|晚上好|中午好/.test(dailyInfo.greeting), 'the red “每日精选 · 来自你的 NAS” eyebrow is gone; the hero has no date, weekday or time-of-day words');
  const dailyFirstLabel = await page.locator('.wall-tile[data-index="0"]').getAttribute('aria-label');
  await page.evaluate(() => { window.__ariaWallNode = document.querySelector('#album-wall'); window.__ariaWallImg = document.querySelector('.wall-tile img'); });
  await page.locator('[data-action="daily-play"]').click();
  await playingNow();
  const dailyTitle = await page.locator('#player-bar .pb-title').innerText();
  assert(dailyFirstLabel.includes(dailyTitle), `daily play starts today's first pick (${dailyTitle})`);
  await page.waitForFunction(() => Boolean(document.querySelector('.wall-tile.is-current')), { timeout: 8000 });
  const dailyProbe = await page.evaluate(() => ({ wallSame: Boolean(window.__ariaWallNode && window.__ariaWallNode.isConnected && window.__ariaWallNode === document.querySelector('#album-wall')), imgSame: Boolean(window.__ariaWallImg && window.__ariaWallImg.isConnected && window.__ariaWallImg === document.querySelector('.wall-tile img')), currentTiles: document.querySelectorAll('.wall-tile.is-current').length }));
  console.log('daily play in-place update', dailyProbe);
  assert(dailyProbe.wallSame && dailyProbe.imgSame, 'daily play highlights in place without rebuilding the wall or flashing cover images');
  assert(dailyProbe.currentTiles >= 2, 'the currently playing album stays highlighted in the wall (original + loop copy)');
  await page.waitForTimeout(350);

  // Favoriting the current song on Home must not re-render Home or its wall.
  const favCountBefore = Number((await page.locator('#sidebar [data-view="favorites"] .count').innerText()).trim());
  await page.evaluate(() => { window.__favWall = document.querySelector('#album-wall'); window.__favImg = document.querySelector('.wall-tile img'); });
  await page.locator('#player-bar [data-favorite-current]').click();
  await page.waitForFunction((before) => Number(document.querySelector('#sidebar [data-view="favorites"] .count')?.textContent) === before + 1, favCountBefore, { timeout: 8000 });
  const favProbe = await page.evaluate(() => ({
    wallSame: window.__favWall === document.querySelector('#album-wall') && Boolean(window.__favWall?.isConnected),
    imgKept: Boolean(window.__favImg && window.__favImg.isConnected && window.__favWall.contains(window.__favImg)),
    heartOn: document.querySelector('#player-bar [data-favorite-current]')?.classList.contains('is-favorite') || false,
  }));
  console.log('favorite on home', favProbe);
  assert(favProbe.wallSame && favProbe.imgKept && favProbe.heartOn, 'favoriting on Home updates the heart and sidebar count in place — poster wall and loaded covers do not rebuild or flash');
  await page.locator('#player-bar [data-favorite-current]').click();
  await page.waitForFunction((before) => Number(document.querySelector('#sidebar [data-view="favorites"] .count')?.textContent) === before, favCountBefore, { timeout: 8000 });

  // One click on another visible cover plays its recommended song.
  const clickTarget = await page.evaluate(() => {
    const wall = document.querySelector('#album-wall');
    const r = wall.getBoundingClientRect();
    for (const el of wall.querySelectorAll('.wall-tile:not(.is-current)')) {
      const b = el.getBoundingClientRect();
      const x = b.left + b.width / 2;
      const y = b.top + b.height / 2;
      if (x < r.left + 8 || x > r.right - 8 || y < r.top + 8 || y > r.bottom - 8) continue;
      if (document.elementFromPoint(x, y)?.closest('.wall-tile') !== el) continue;
      return { x, y, label: el.getAttribute('aria-label') || '' };
    }
    return null;
  });
  assert(Boolean(clickTarget) && clickTarget.label.startsWith('今日推荐：'), 'a non-current cover is visible under the pointer in the moving wall');
  await page.mouse.move(clickTarget.x, clickTarget.y);
  await page.waitForTimeout(180);
  await page.mouse.click(clickTarget.x, clickTarget.y);
  await playingNow();
  const posterTitle = await page.locator('#player-bar .pb-title').innerText();
  assert(clickTarget.label.includes(posterTitle), `clicking a poster plays its recommended track (${posterTitle})`);
  const wallClickProbe = await page.evaluate(() => ({ wallSame: Boolean(window.__ariaWallNode && window.__ariaWallNode === document.querySelector('#album-wall')), imgSame: Boolean(window.__ariaWallImg && window.__ariaWallImg === document.querySelector('.wall-tile img')), currentTiles: document.querySelectorAll('.wall-tile.is-current').length }));
  console.log('wall click in-place update', wallClickProbe);
  assert(wallClickProbe.wallSame && wallClickProbe.imgSame && wallClickProbe.currentTiles >= 2, 'clicking a wall cover updates the highlighted album in place without rebuild/flash');
  await page.waitForTimeout(400);

  // Play a known track with lyrics and measure click-to-sound latency.
  await page.locator('#search-input').fill('下辈子也要找到你');
  await page.waitForFunction(() => [...document.querySelectorAll('.track-row')].some((r) => r.innerText.includes('下辈子也要找到你')), { timeout: 15000 });
  await page.waitForTimeout(250);
  const row = page.locator('.track-row', { hasText: '下辈子也要找到你' }).first();
  let t0 = Date.now();
  await row.click();
  await playingNow();
  const firstPlayMs = Date.now() - t0;
  await page.waitForFunction(() => { const t = document.querySelector('#player-bar [data-time-current]')?.textContent || ''; return t && t !== '0:00' && t !== '--:--'; }, { timeout: 15000 });
  console.log('first click-to-sound ms:', firstPlayMs);
  assert(firstPlayMs < 2000, `long DSD track starts within 2s (${firstPlayMs}ms)`);
  await page.screenshot({ path: path.join(SHOTS, '02-playing-glass.png') });

  // Open Now Playing → synced lyrics from fnOS.
  await page.locator('#player-bar .pb-cover-btn').click();
  await page.waitForSelector('#now-playing.is-open');
  await page.waitForSelector('#np-lyrics-body .lyric-line', { timeout: 20000 });
  await page.waitForFunction(() => /--np-cover:/.test(document.querySelector('.np-backdrop')?.getAttribute('style') || ''), { timeout: 6000 }).catch(() => {});
  const lyricInfo = await page.evaluate(() => ({ column: Boolean(document.querySelector('.np-lyrics-column')), lines: document.querySelectorAll('#np-lyrics-body .lyric-line').length, active: document.querySelector('#np-lyrics-body .lyric-line.is-active')?.textContent || '', source: document.querySelector('.np-lyrics-source')?.textContent || '' }));
  console.log('lyrics', lyricInfo);
  assert(lyricInfo.column && lyricInfo.lines > 5, 'real fnOS lyrics are displayed');
  assert(/飞牛音乐歌词/.test(lyricInfo.source), 'lyrics source is shown');
  assert(Boolean(lyricInfo.active), 'current lyric line is highlighted');
  const stage1 = await page.evaluate(() => {
    const art = document.querySelector('.np-art-column')?.getBoundingClientRect();
    const lyrics = document.querySelector('.np-lyrics-column')?.getBoundingClientRect();
    const backdrop = document.querySelector('.np-backdrop');
    return { art: Boolean(art), lyrics: Boolean(lyrics), artX: art?.x || 0, lyricsX: lyrics?.x || 0, style: backdrop?.getAttribute('style') || '', hasCoverVar: /--np-cover:/.test(backdrop?.getAttribute('style') || '') };
  });
  console.log('stage', { ...stage1, styleLength: stage1.style.length });
  assert(stage1.art && stage1.lyrics && stage1.artX < stage1.lyricsX, 'now-playing layout: album art on the left, lyrics on the right');
  assert(stage1.style.includes('--np-c1:') && stage1.hasCoverVar, 'now-playing background is generated from the current cover');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, '03-synced-lyrics.png') });
  // Click a later lyric line to seek.
  const line3 = page.locator('#np-lyrics-body .lyric-line[data-lyric-index="3"]');
  const seekText = await line3.innerText();
  await line3.click();
  await page.waitForTimeout(900);
  const lyricAfterSeek = await page.evaluate(() => ({ active: document.querySelector('#np-lyrics-body .lyric-line.is-active')?.dataset.lyricIndex || '', time: document.querySelector('#now-playing [data-time-current]')?.textContent || '' }));
  console.log('after lyric click', lyricAfterSeek, 'target:', seekText);
  assert(lyricAfterSeek.active === '3', 'clicking a lyric line seeks the track and highlights that line');
  // Toggle cover / lyrics.
  await page.locator('[data-action="show-cover"]').click();
  await page.waitForTimeout(350);
  assert(await page.locator('.np-art-column').count() === 1 && await page.locator('.np-lyrics-column').count() === 0, 'cover/lyrics switch shows album art');
  await page.locator('[data-action="show-lyrics"]').click();
  await page.waitForTimeout(350);
  assert(await page.locator('.np-lyrics-column').count() === 1, 'cover/lyrics switch returns to lyrics');
  await page.locator('[data-action="close-now-playing"]').click();
  await page.waitForTimeout(350);

  // Main player bar inline volume control.
  await page.evaluate(() => { const s = document.querySelector('#player-bar [data-volume]'); if (!s) return; s.value = '37'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(600);
  const vol = await page.evaluate(() => ({ value: document.querySelector('#player-bar [data-volume]')?.value, label: document.querySelector('#player-bar [data-volume-label]')?.textContent || '', visible: (() => { const el = document.querySelector('#player-bar [data-volume]'); return el ? !!(el.offsetWidth || el.offsetHeight) : false; })() }));
  console.log('volume', vol);
  assert(vol.visible && vol.value === '37' && vol.label === '37%', 'main player bar volume slider is visible and adjustable');

  // Compact width: the volume button opens a slider popover.
  await app.evaluate(async ({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setSize(800, 620); });
  await page.waitForTimeout(600);
  const compact = await page.evaluate(() => ({ volumeBtn: getComputedStyle(document.querySelector('.pb-volume-btn')).display, inlineRight: getComputedStyle(document.querySelector('.pb-right')).display }));
  console.log('compact', compact);
  assert(compact.volumeBtn !== 'none' && compact.inlineRight === 'none', 'compact layout exposes the dedicated volume button');
  await page.locator('.pb-volume-btn').click();
  await page.waitForSelector('.volume-popover [data-volume]');
  await page.evaluate(() => { const s = document.querySelector('.volume-popover [data-volume]'); s.value = '58'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(500);
  const popVol = await page.evaluate(() => ({ value: document.querySelector('.volume-popover [data-volume]')?.value, label: document.querySelector('.volume-pop-head [data-volume-label]')?.textContent }));
  assert(popVol.value === '58' && popVol.label === '58%', 'compact volume popover adjusts volume');
  await page.screenshot({ path: path.join(SHOTS, '04-compact-volume.png') });
  await page.locator('.pb-volume-btn').click();
  await app.evaluate(async ({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setSize(1440, 920); });
  await page.waitForTimeout(500);

  // Resize guard: during a native resize, paint-heavy effects pause and the
  // class is removed afterwards (prevents Windows DWM ghost trails).
  await app.evaluate(async ({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setSize(1320, 860); });
  await page.waitForFunction(() => document.body.classList.contains('is-resizing'), { timeout: 2000 });
  const resizeGuard = await page.evaluate(() => ({ heroAnim: getComputedStyle(document.querySelector('.hero-cover-main') || document.querySelector('#app')).animationPlayState, sidebarBlur: getComputedStyle(document.querySelector('#sidebar')).backdropFilter }));
  assert(resizeGuard.heroAnim === 'paused' && resizeGuard.sidebarBlur === 'none', 'resize mode pauses hero animation and blur surfaces');
  await page.waitForFunction(() => !document.body.classList.contains('is-resizing'), { timeout: 2200 });
  await app.evaluate(async ({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setSize(1440, 920); });
  await page.waitForTimeout(500);

  // Roaming random play: shuffles all tracks, repeats the list and starts playing.
  await page.locator('#sidebar .roam-nav').click();
  await playingNow();
  await page.waitForTimeout(600);
  const roam = await page.evaluate(() => ({ title: document.querySelector('#player-bar .pb-title')?.textContent || '', shuffle: !!document.querySelector('#player-bar [data-action="toggle-shuffle"].is-active'), repeat: document.querySelector('#player-bar [data-action="cycle-repeat"]')?.title || '', poster: Boolean(document.querySelector('.wall-tile')), homeNavActive: document.querySelector('#sidebar [data-view="home"]')?.classList.contains('is-active') }));
  console.log('roam', roam);
  assert(roam.title.length > 0 && roam.shuffle && roam.repeat.includes('列表循环'), 'roaming starts a random track with shuffle + repeat all');
  assert(roam.poster && roam.homeNavActive, 'roam returns to Home and keeps the daily poster');
  await page.screenshot({ path: path.join(SHOTS, '05-roaming.png') });
  const queueMeta = await page.locator('#sidebar [data-view="queue"] .count').innerText();
  assert(Number(queueMeta.replace(/\D/g, '')) > 100, 'roaming queue includes the whole library');
  // Let the next-track prefetch start, then switch and measure latency.
  await page.waitForTimeout(2200);
  const beforeNext = await currentTitle();
  t0 = Date.now();
  await page.locator('#player-bar [data-action="next"]').click();
  await page.waitForFunction((oldTitle) => { const title = document.querySelector('#player-bar .pb-title')?.textContent || ''; const label = document.querySelector('#player-bar [data-play-button]')?.getAttribute('aria-label'); return title && title !== oldTitle && label === '暂停'; }, beforeNext, { timeout: 20000 });
  const nextPlayMs = Date.now() - t0;
  console.log('next track click-to-sound ms:', nextPlayMs, beforeNext, '->', await currentTitle());
  assert(nextPlayMs < 1500, `switching to the next DSD track is near-instant (${nextPlayMs}ms)`);
  await page.waitForFunction(() => { const t = document.querySelector('#player-bar [data-time-current]')?.textContent || ''; return t && t !== '0:00' && t !== '--:--'; }, { timeout: 15000 });
  // Open Now Playing again on the newly switched track: background must follow.
  await page.locator('#player-bar .pb-cover-btn').click();
  await page.waitForSelector('#now-playing.is-open');
  await page.waitForFunction(() => /--np-cover:/.test(document.querySelector('.np-backdrop')?.getAttribute('style') || ''), { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(700);
  const stage2 = await page.evaluate(() => ({ title: document.querySelector('#player-bar .pb-title')?.textContent || '', style: document.querySelector('.np-backdrop')?.getAttribute('style') || '', hasLyrics: Boolean(document.querySelector('#np-lyrics-body .lyric-line')) }));
  const paletteChanged = stage2.style !== stage1.style;
  console.log('palette changed with track:', paletteChanged, 'new title:', stage2.title);
  assert(paletteChanged, 'now-playing background changes with the current song');
  await page.screenshot({ path: path.join(SHOTS, '06-next-track-stage.png') });
  await page.locator('#now-playing [data-action="close-now-playing"]').click();
  await page.waitForTimeout(350);

  // A single click on pause is enough even if the track is still loading.
  await page.locator('#search-input').fill('未完成');
  await page.waitForFunction(() => [...document.querySelectorAll('.track-row')].some((r) => r.innerText.includes('未完成')), { timeout: 15000 });
  await page.waitForTimeout(250);
  await page.locator('.track-row', { hasText: '未完成' }).first().click();
  await page.evaluate(() => document.querySelector('#player-bar .pb-center [data-play-button]')?.click());
  await page.waitForTimeout(1100);
  const pausedDuringLoad = await page.evaluate(() => ({ label: document.querySelector('#player-bar .pb-center [data-play-button]')?.getAttribute('aria-label') || '', playing: Boolean(document.querySelector('.track-row.is-current.is-playing')) }));
  console.log('pause during loading:', pausedDuringLoad);
  assert(pausedDuringLoad.label === '播放' && !pausedDuringLoad.playing, 'one click pauses even while the track is still loading');
  await page.evaluate(() => document.querySelector('#player-bar .pb-center [data-play-button]')?.click());
  await page.waitForFunction(() => document.querySelector('#player-bar .pb-center [data-play-button]')?.getAttribute('aria-label') === '暂停', { timeout: 15000 });
  assert(await page.evaluate(() => document.querySelector('#player-bar .pb-center [data-play-button]')?.getAttribute('aria-label') === '暂停'), 'play resumes after pausing during loading');

  // Light glass theme.
  await page.locator('#theme-fab').click();
  await page.waitForTimeout(700);
  const lightUi = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    appBg: getComputedStyle(document.querySelector('#app')).backgroundColor,
    wallpaper: getComputedStyle(document.body).backgroundImage,
    sidebarBg: getComputedStyle(document.querySelector('#sidebar')).backgroundImage,
    sidebarBlur: getComputedStyle(document.querySelector('#sidebar')).backdropFilter,
  }));
  console.log('light glass', lightUi);
  assert(lightUi.theme === 'light' && lightUi.bodyBg === 'rgba(0, 0, 0, 0)' && lightUi.appBg === 'rgba(246, 246, 253, 0.42)' && lightUi.wallpaper === 'none', 'light glass theme swaps to a pale translucent tint over the real desktop wallpaper');
  assert(lightUi.sidebarBg.includes('gradient') && lightUi.sidebarBlur === 'none', 'light theme keeps translucent glass surfaces without a second CSS blur');
  await page.screenshot({ path: path.join(SHOTS, '07-light-glass.png') });
  assert(errors.length === 0, 'no renderer/page errors during the whole flow');

  exitExpected = true;
  const exitPromise = new Promise((resolve) => app.process().once('exit', (code) => resolve(code)));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close()).catch(() => {});
  const code = await Promise.race([exitPromise, new Promise((resolve) => setTimeout(() => resolve('timeout'), 8000))]);
  assert(code !== 'timeout', 'closing the window exits the app');
  exitCode = 0;
  const summary = { at: new Date().toISOString(), count, firstPlayMs, nextPlayMs, lyricInfo, vol, popVol, roam, paletteChanged };
  fs.writeFileSync(path.join(SHOTS, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log(`FEATURES E2E PASSED (${passed} assertions)`);
} catch (error) {
  console.error('FEATURES E2E FAILED:', error.stack || error.message);
  try { const p = await app?.firstWindow(); if (p && !p.isClosed()) await p.screenshot({ path: path.join(SHOTS, 'failure.png') }); } catch { /* ignore */ }
} finally {
  if (!exitExpected) await app?.close().catch(() => {});
  process.exitCode = exitCode;
}
