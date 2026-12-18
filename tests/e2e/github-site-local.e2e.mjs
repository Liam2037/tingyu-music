/**
 * 直接以 file:// 打开 promo/github_site/index.html（GitHub Pages 单文件构建），
 * 验证它完全不依赖同级资源：36 张经典封面均已内嵌为 data URI、100 个封面节点、
 * 无外链脚本/样式、版本/下载直链/大小/文件名与 config.js 一致，选择面板显示 36 张内置封面。
 */
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const target = path.join(ROOT, 'promo', 'github_site', 'index.html');
const SHOTS = path.join(ROOT, '.testdata', 'shots', 'site-poster');
fs.mkdirSync(SHOTS, { recursive: true });
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', process.env.CHROME_PATH].filter(Boolean).find((p) => fs.existsSync(p));
if (!edge) throw new Error('Edge/Chrome is required');
const browser = await chromium.launch({ executablePath: edge, headless: true });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(target).href, { waitUntil: 'load', timeout: 45000 });
  await page.waitForSelector('#heroPosterWall .poster-card', { timeout: 15000 });
  await page.waitForFunction(() => [...document.querySelectorAll('#heroPosterWall img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 15000 });
  await page.waitForTimeout(700);
  const info = await page.evaluate(() => ({
    cards: document.querySelectorAll('#heroPosterWall .poster-card').length,
    covers: document.querySelectorAll('#heroPosterWall .poster-card--cover').length,
    featureWall: document.querySelectorAll('#featurePosterWall .poster-card--cover').length,
    showcaseWall: document.querySelectorAll('#showcasePosterWall .poster-card--cover').length,
    unique: new Set([...document.querySelectorAll('#heroPosterWall img')].map((i) => i.src)).size,
    dataImages: [...document.querySelectorAll('#heroPosterWall img')].every((i) => i.src.startsWith('data:image/')),
    version: [...new Set([...document.querySelectorAll('[data-version]')].map((e) => e.textContent))],
    download: [...new Set([...document.querySelectorAll('[data-download-link]')].map((e) => e.getAttribute('href')))],
    externalScripts: document.querySelectorAll('script[src]').length,
    externalStyles: document.querySelectorAll('link[rel="stylesheet"]').length,
    assetImgTags: document.querySelectorAll('img[src^="assets/"]').length,
    status: document.querySelector('[data-poster-status]')?.textContent || '',
    size: document.querySelector('[data-size]')?.textContent || '',
    fileName: document.querySelector('[data-filename]')?.textContent || '',
    sha: document.querySelector('[data-sha]')?.textContent || '',
  }));
  console.log('single-file GitHub Pages build', info);
  assert.ok(info.cards >= 60 && info.cards === info.covers);
  assert.ok(info.featureWall > 20 && info.showcaseWall > 40, 'feature card and classic-wall showcase must also use the live cover wall');
  assert.equal(info.unique, 36);
  assert.equal(info.dataImages, true, 'all poster images must be inlined');
  assert.deepEqual(info.version, ['1.2.1']);
  assert.equal(info.externalScripts, 0);
  assert.equal(info.externalStyles, 0);
  assert.equal(info.assetImgTags, 0, 'no unresolved relative image src may remain');
  assert.match(info.status, /36 张华语经典封面/);
  assert.equal(info.fileName, 'Tingyu-Music-Setup-1.2.1.exe');
  assert.equal(info.download[0], 'https://tingyu-music-update-1256742646.cos.ap-guangzhou.myqcloud.com/tingyu/Tingyu-Music-Setup-1.2.1.exe');
  assert.equal(info.size, '112.2 MB');
  assert.equal(info.sha, 'F7AA9225A6A8E57EF7AED5133F3C0938CFEA1C218A8E4AFDBA718F71D7AAD38A');

  await page.locator('.hero-cta [data-poster-open]').click();
  await page.waitForSelector('#sitePosterPicker:not([hidden])');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#sitePosterSamples .poster-card').count(), 36);
  await page.screenshot({ path: path.join(SHOTS, '06-github-site-local-picker.png') });
  assert.deepEqual(errors, []);
  console.log('GITHUB SITE LOCAL E2E PASSED');
} finally {
  await browser.close().catch(() => {});
}
