/**
 * 官网海报墙 · 老手机浏览器兼容回归
 *
 * 新海报墙用 CSS 画方形封面。旧版手机 WebView（Android Chrome 70–87、
 * iOS 14 等）没有 aspect-ratio、inset、容器查询单位 cqw，卡片曾因为高度为 0
 * 而整面墙看不见。本测试在 390×844 手机视口下从 CSS 中剥掉这些新特性，
 * 验证：
 *   - 封面卡片仍由 padding 撑出 1:1 高度，3 列封面真实可见且图片加载成功；
 *   - app.js 不再使用旧手机不认识的 ?. / ?? 语法；
 *   - 关闭 JavaScript 时仍会显示静态海报兜底图，不会只剩黑底。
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
if (!edge) { server.close(); throw new Error('Edge/Chrome is required for the legacy landing-page E2E'); }

// 旧手机 WebView 的语法限制：这两个运算符在 Chrome 80 / iOS 13.4 之前会整份脚本报错。
const appSource = fs.readFileSync(path.join(LANDING, 'app.js'), 'utf8');
assert.ok(!/\?\.|\?\?/.test(appSource), 'promo/landing/app.js must not use optional chaining or nullish coalescing');

// 模拟没有 aspect-ratio / inset / container queries 的旧手机浏览器。
const stripLegacyUnsupported = (css) => css
  .replace(/[^;{}]*\baspect-ratio\s*:[^;}]*;?/g, '')
  .replace(/[^;{}]*\bcontainer-(?:type|name)\s*:[^;}]*;?/g, '')
  .replace(/[^;{}]*\binset\s*:[^;}]*;?/g, '')
  .replace(/[^;{}]*cqw[^;}]*;?/g, '');

const browser = await chromium.launch({ executablePath: edge, headless: true });
try {
  // 1) JS 可运行，但 CSS 只按旧浏览器认识的部分解析。
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 9; Pixel 2) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/70.0.3538.110 Mobile Safari/537.36',
  });
  await context.route('**/*.css', async (route) => {
    const response = await route.fetch();
    const body = stripLegacyUnsupported(await response.text());
    await route.fulfill({ response, body, headers: { ...response.headers(), 'content-type': 'text/css; charset=utf-8' } });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(base + 'index.html', { waitUntil: 'load', timeout: 45000 });
  await page.waitForSelector('#heroPosterWall .poster-card', { timeout: 15000 });
  await page.waitForFunction(() => [...document.querySelectorAll('#heroPosterWall img')].every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 15000 });
  await page.waitForTimeout(700);
  const legacy = await page.evaluate(() => {
    const visibleCols = [...document.querySelectorAll('#heroPosterWall .poster-theater-col')].filter((el) => getComputedStyle(el).display !== 'none');
    const cards = visibleCols.flatMap((col) => [...col.querySelectorAll('.poster-card--cover')]);
    const imgs = cards.map((card) => card.querySelector('img')).filter(Boolean);
    const rect = cards[0] ? cards[0].getBoundingClientRect() : { width: 0, height: 0 };
    const track = document.querySelector('#heroPosterWall .poster-theater-track');
    return {
      visibleCols: visibleCols.length,
      cards: cards.length,
      allLoaded: imgs.length > 0 && imgs.every((img) => img.complete && img.naturalWidth > 0),
      cardWidth: +rect.width.toFixed(1),
      cardHeight: +rect.height.toFixed(1),
      fallbackGoneAfterRender: document.querySelectorAll('#heroPosterWall .poster-wall-fallback').length === 0,
      trackHeight: +track.getBoundingClientRect().height.toFixed(1),
    };
  });
  console.log('legacy mobile CSS (no aspect-ratio / inset / cqw)', legacy);
  assert.equal(legacy.visibleCols, 3, 'legacy mobile should still show three poster columns');
  assert.ok(legacy.cards >= 24, 'legacy mobile should render real cover cards');
  assert.ok(legacy.allLoaded, 'legacy mobile cover images must load');
  assert.ok(legacy.cardWidth >= 80, `legacy cover width too small: ${legacy.cardWidth}`);
  assert.ok(legacy.cardHeight >= legacy.cardWidth * 0.95, `legacy cover collapsed to zero height (w=${legacy.cardWidth}, h=${legacy.cardHeight})`);
  assert.ok(legacy.trackHeight > legacy.cardHeight * 4, 'poster column track should have full card height');
  assert.equal(legacy.fallbackGoneAfterRender, true, 'live wall should replace the static fallback once JS runs');
  await page.screenshot({ path: path.join(SHOTS, '06-mobile-legacy-css.png') });
  assert.deepEqual(errors, [], `legacy browser errors: ${errors.join(' | ')}`);
  await context.close();

  // 2) JS 被禁用/无法执行：至少还有一张静态封面墙兜底图。
  const noJs = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, javaScriptEnabled: false });
  const noJsPage = await noJs.newPage();
  await noJsPage.goto(base + 'index.html', { waitUntil: 'networkidle', timeout: 45000 });
  await noJsPage.waitForSelector('#heroPosterWall .poster-wall-fallback');
  const fallback = await noJsPage.evaluate(() => {
    const el = document.querySelector('#heroPosterWall .poster-wall-fallback');
    const r = el.getBoundingClientRect();
    const bg = getComputedStyle(el).backgroundImage;
    return { hasFallbackImage: bg !== 'none' && bg.includes('poster-wall-fallback'), width: +r.width.toFixed(1), height: +r.height.toFixed(1), cards: document.querySelectorAll('#heroPosterWall .poster-card').length };
  });
  console.log('no-JS mobile fallback', fallback);
  assert.equal(fallback.cards, 0);
  assert.ok(fallback.hasFallbackImage && fallback.width >= 380 && fallback.height >= 300, 'no-JS fallback poster image should fill the hero');
  await noJsPage.screenshot({ path: path.join(SHOTS, '07-mobile-no-js-fallback.png') });
  await noJs.close();
  console.log('SITE POSTER LEGACY MOBILE E2E PASSED');
} finally {
  await browser.close().catch(() => {});
  await new Promise((resolve) => server.close(resolve));
}
