import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const shots = path.join(ROOT, '.testdata', 'shots');
fs.mkdirSync(shots, { recursive: true });
const port = process.env.ARIA_CDP_PORT || '9333';
let browser;
for (let attempt = 0; attempt < 40; attempt++) {
  try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); break; }
  catch { await new Promise((resolve) => setTimeout(resolve, 500)); }
}
if (!browser) { console.error('Could not connect to Electron CDP'); process.exit(1); }
try {
  const contexts = browser.contexts();
  let page = null;
  for (const context of contexts) for (const candidate of context.pages()) { if (candidate.url().includes('index.html')) page = candidate; }
  if (!page) page = contexts.flatMap((c) => c.pages())[0];
  console.log('page url', page.url());
  page.on('console', (msg) => console.log('[console]', msg.type(), msg.text()));
  page.on('pageerror', (error) => console.log('[pageerror]', error.message));
  await page.setViewportSize({ width: 1440, height: 900 }).catch(() => {});
  await page.waitForSelector('#sidebar .brand', { timeout: 15000 }).catch((error) => console.log('wait brand:', error.message));
  await page.waitForTimeout(1400);
  console.log('title:', await page.title());
  console.log('sidebar:', (await page.locator('#sidebar').innerText().catch(() => '')).replace(/\n+/g, ' | ').slice(0, 260));
  console.log('view:', (await page.locator('#view').innerText().catch(() => '')).replace(/\n+/g, ' | ').slice(0, 400));
  console.log('overflow info:', await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, body: document.body.className, appTheme: document.documentElement.dataset.theme })).catch(() => null));
  await page.screenshot({ path: path.join(shots, process.argv[2] || 'cdp.png') });
  console.log('saved screenshot');
} finally {
  await browser.close().catch(() => {});
}
