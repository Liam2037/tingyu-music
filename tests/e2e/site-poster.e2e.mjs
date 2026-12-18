/**
 * 官网动态经典封面墙 + 访客照片选择器回归（真实 Edge/Chromium，本地静态服务器）
 *
 * 覆盖：
 *   - 首屏 #heroPosterWall 由 36 张 80/90 年代华语经典封面组成，正在移动
 *   - 点击「换上海报照片」打开选择面板，36 张内置封面可见
 *   - 选 1 张本地照片后加入现有墙（37 个不同 src），不是替换掉经典封面
 *   - 关闭并刷新页面后，访客照片仍从浏览器本地存储恢复；「恢复内置海报」清空
 *   - 390×844 手机视口无横向溢出，面板以底部抽屉形式打开
 * 图片不会上传：测试只使用本地静态服务器，不监听上传接口。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const LANDING = path.join(ROOT, 'promo', 'landing');
const SHOTS = path.join(ROOT, '.testdata', 'shots', 'site-poster');
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const target = path.resolve(LANDING, rel);
    if (!target.startsWith(LANDING + path.sep) && target !== LANDING) { res.writeHead(403); res.end('forbidden'); return; }
    const data = fs.readFileSync(target);
    res.writeHead(200, { 'content-type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/`;
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', process.env.CHROME_PATH].filter(Boolean).find((p) => fs.existsSync(p));
if (!edge) { server.close(); throw new Error('Edge/Chrome is required for the landing-page E2E'); }
const browser = await chromium.launch({ executablePath: edge, headless: true });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1514, height: 988 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(base + 'index.html', { waitUntil: 'networkidle', timeout: 45000 });
  await page.waitForSelector('#heroPosterWall .poster-card', { timeout: 15000 });
  await page.waitForFunction(() => [...document.querySelectorAll('#heroPosterWall img')].every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 15000 });

  const wall = await page.evaluate(() => ({
    cards: document.querySelectorAll('#heroPosterWall .poster-card').length,
    covers: document.querySelectorAll('#heroPosterWall .poster-card--cover').length,
    unique: new Set([...document.querySelectorAll('#heroPosterWall img')].map((img) => img.getAttribute('src'))).size,
    columns: [...document.querySelectorAll('#heroPosterWall .poster-theater-col')].filter((el) => getComputedStyle(el).display !== 'none').length,
    status: document.querySelector('[data-poster-status]')?.textContent || '',
    floatingChips: document.querySelectorAll('.hero .floating-chip').length,
    heroDevice: document.querySelectorAll('.hero .hero-device').length,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth,
  }));
  console.log('site hero wall', wall);
  assert.ok(wall.cards >= 60 && wall.cards === wall.covers);
  assert.equal(wall.unique, 36, '36 classic Chinese covers in the hero');
  assert.ok(wall.columns >= 5);
  assert.match(wall.status, /36 张华语经典封面/);
  assert.equal(wall.floatingChips, 0, 'the 22-column/zoom and playback chips must be gone from the hero');
  assert.equal(wall.heroDevice, 0, 'the hero should be just the type over the scrolling cover wall');
  assert.ok(wall.scrollWidth <= wall.innerWidth + 1, 'desktop page should not overflow horizontally');
  const t1 = await page.locator('#heroPosterWall .poster-theater-track').first().evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(850);
  const t2 = await page.locator('#heroPosterWall .poster-theater-track').first().evaluate((el) => getComputedStyle(el).transform);
  console.log('site hero motion', t1.slice(0, 34), '→', t2.slice(0, 34));
  assert.notEqual(t1, t2, 'the landing background must move on its own');
  const sections = await page.evaluate(() => ({
    feature: document.querySelectorAll('#featurePosterWall .poster-card--cover').length,
    showcase: document.querySelectorAll('#showcasePosterWall .poster-card--cover').length,
    featureUnique: new Set([...document.querySelectorAll('#featurePosterWall img')].map((img) => img.getAttribute('src'))).size,
    showcaseUnique: new Set([...document.querySelectorAll('#showcasePosterWall img')].map((img) => img.getAttribute('src'))).size,
    oldZoomImages: [...document.images].filter((img) => (img.getAttribute('src') || '').includes('zoom.webp')).length,
  }));
  console.log('classic wall sections', sections);
  assert.ok(sections.feature > 20 && sections.featureUnique > 28, 'the features card uses the same live classic cover pool');
  assert.ok(sections.showcase > 40 && sections.showcaseUnique === 36, 'the wall showcase uses the live classic cover wall');
  assert.equal(sections.oldZoomImages, 0, 'old gradient cover-wall screenshots must be gone from the landing page');
  const s1 = await page.locator('#showcasePosterWall .poster-theater-track').first().evaluate((el) => getComputedStyle(el).transform);
  const f1 = await page.locator('#featurePosterWall .poster-theater-track').first().evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(800);
  const s2 = await page.locator('#showcasePosterWall .poster-theater-track').first().evaluate((el) => getComputedStyle(el).transform);
  const f2 = await page.locator('#featurePosterWall .poster-theater-track').first().evaluate((el) => getComputedStyle(el).transform);
  assert.notEqual(s1, s2, 'the classic wall showcase background must also move');
  assert.notEqual(f1, f2, 'the feature card cover wall must also move');
  await page.screenshot({ path: path.join(SHOTS, '01-desktop-hero.png') });

  await page.locator('.hero-cta [data-poster-open]').click();
  await page.waitForSelector('#sitePosterPicker:not([hidden])');
  await page.waitForTimeout(350);
  assert.equal(await page.locator('#sitePosterSamples .poster-card').count(), 36, 'picker should show the 36 built-in covers');
  assert.equal(await page.locator('#sitePosterReset').isDisabled(), true, 'restore button starts disabled without customs');
  await page.screenshot({ path: path.join(SHOTS, '02-desktop-picker.png') });

  await page.locator('#sitePosterInput').setInputFiles(path.join(ROOT, 'src', 'renderer', 'assets', 'posters', 'poster-16.webp'));
  await page.waitForFunction(() => document.querySelectorAll('#sitePosterMine .poster-card').length === 1, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  const added = await page.evaluate(() => ({
    unique: new Set([...document.querySelectorAll('#heroPosterWall img')].map((img) => img.getAttribute('src'))).size,
    photos: document.querySelectorAll('#heroPosterWall .poster-card[data-poster-kind="photo"]').length,
    covers: document.querySelectorAll('#heroPosterWall .poster-card[data-poster-kind="cover"]').length,
    featurePhotos: document.querySelectorAll('#featurePosterWall .poster-card[data-poster-kind="photo"]').length,
    showcasePhotos: document.querySelectorAll('#showcasePosterWall .poster-card[data-poster-kind="photo"]').length,
    status: document.querySelector('[data-poster-status]')?.textContent || '',
    message: document.querySelector('#sitePosterMessage')?.textContent || '',
    resetDisabled: document.querySelector('#sitePosterReset')?.disabled,
  }));
  console.log('site after upload', added);
  assert.ok(added.unique > 30 && added.unique <= 37, 'uploaded photo joins the large built-in cover pool');
  assert.ok(added.photos > 0 && added.covers > 0, 'uploaded photo should mix with built-ins');
  assert.ok(added.featurePhotos > 0 && added.showcasePhotos > 0, 'uploaded photo should also join the feature card and wall showcase backgrounds');
  assert.match(added.status, /已加入我的 1 张照片/);
  assert.equal(added.resetDisabled, false);
  await page.screenshot({ path: path.join(SHOTS, '03-desktop-uploaded.png') });
  await page.locator('.site-poster-picker-close').click();
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#sitePosterPicker').getAttribute('hidden'), '');

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#heroPosterWall .poster-card');
  await page.waitForFunction(() => [...document.querySelectorAll('#heroPosterWall img')].every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  const persisted = await page.evaluate(() => ({
    unique: new Set([...document.querySelectorAll('#heroPosterWall img')].map((img) => img.getAttribute('src'))).size,
    photos: document.querySelectorAll('#heroPosterWall .poster-card[data-poster-kind="photo"]').length,
    status: document.querySelector('[data-poster-status]')?.textContent || '',
  }));
  console.log('site after reload', persisted);
  assert.ok(persisted.unique > 30 && persisted.unique <= 37, 'visitor photos persist in this browser alongside covers');
  assert.ok(persisted.photos > 0);
  assert.match(persisted.status, /已加入我的 1 张照片/);

  await page.locator('.hero-cta [data-poster-open]').click();
  await page.waitForSelector('#sitePosterPicker:not([hidden])');
  await page.locator('#sitePosterReset').click();
  await page.waitForFunction(() => document.querySelectorAll('#sitePosterMine .poster-card').length === 0, null, { timeout: 10000 });
  await page.waitForTimeout(400);
  const reset = await page.evaluate(() => ({
    unique: new Set([...document.querySelectorAll('#heroPosterWall img')].map((img) => img.getAttribute('src'))).size,
    photos: document.querySelectorAll('#heroPosterWall .poster-card[data-poster-kind="photo"]').length,
    status: document.querySelector('[data-poster-status]')?.textContent || '',
    resetDisabled: document.querySelector('#sitePosterReset')?.disabled,
  }));
  console.log('site after restore defaults', reset);
  assert.equal(reset.unique, 36);
  assert.equal(reset.photos, 0);
  assert.equal(reset.resetDisabled, true);
  await page.locator('.site-poster-picker-close').click();

  // Mobile checks (same browser context).
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#heroPosterWall .poster-card');
  await page.waitForFunction(() => [...document.querySelectorAll('#heroPosterWall img')].every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 15000 });
  await page.waitForTimeout(600);
  const mobile = await page.evaluate(() => ({
    cols: [...document.querySelectorAll('#heroPosterWall .poster-theater-col')].filter((el) => getComputedStyle(el).display !== 'none').length,
    overflow: document.documentElement.scrollWidth - innerWidth,
    width: innerWidth,
  }));
  console.log('mobile', mobile);
  assert.equal(mobile.cols, 3, 'three poster columns on a 390px phone');
  assert.ok(mobile.overflow <= 1, `mobile page must not overflow horizontally (overflow=${mobile.overflow})`);
  await page.screenshot({ path: path.join(SHOTS, '04-mobile-hero.png') });
  await page.locator('.hero-cta [data-poster-open]').click();
  await page.waitForSelector('#sitePosterPicker:not([hidden])');
  await page.waitForTimeout(350);
  const sheet = await page.locator('#sitePosterPickerPanel').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, width: r.width, innerWidth, innerHeight, position: getComputedStyle(el.parentElement).alignItems, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
  });
  console.log('mobile picker sheet', sheet);
  assert.ok(sheet.width <= sheet.innerWidth + 1);
  assert.ok(sheet.bottom <= sheet.innerHeight + 1 && sheet.top >= 0);
  assert.ok(['flex-end', 'flow-end'].includes(sheet.position), `mobile picker must anchor to the bottom (align-items=${sheet.position})`);
  await page.screenshot({ path: path.join(SHOTS, '05-mobile-picker.png') });
  await page.locator('.site-poster-picker-close').click();

  assert.deepEqual(errors, [], `browser errors: ${errors.join(' | ')}`);
  console.log('SITE POSTER E2E PASSED');
} finally {
  await browser.close().catch(() => {});
  await new Promise((resolve) => server.close(resolve));
}
