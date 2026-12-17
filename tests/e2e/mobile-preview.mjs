import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROFILE = path.join(ROOT, '.testdata', 'e2e-profile');
const SHOTS = path.join(ROOT, '.testdata', 'shots', 'mobile');
fs.mkdirSync(SHOTS, { recursive: true });
const env = { ...process.env, ARIA_USER_DATA_DIR: PROFILE, ARIA_DEBUG: '1' };
delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({
  executablePath: path.join(ROOT, '.toolchain', 'electron', 'electron.exe'),
  args: ['.', '--no-sandbox', '--mute-audio'], cwd: ROOT, env, timeout: 45000,
});
try {
  const page = await app.firstWindow({ timeout: 30000 });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.waitForSelector('#sidebar .brand', { timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector('.boot-screen'), { timeout: 15000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  console.log('CSS viewport:', await page.evaluate(() => ({ w: innerWidth, h: innerHeight, sidebar: getComputedStyle(document.querySelector('#sidebar')).display, mobileNav: getComputedStyle(document.querySelector('#mobile-nav')).display })));
  await page.screenshot({ path: path.join(SHOTS, '01-home-mobile.png') });
  await page.locator('#mobile-nav [data-view="favorites"]').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, '01b-favorites-mobile.png') });
  await page.locator('#mobile-nav [data-view="library"]').click();
  await page.waitForSelector('.track-row');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, '02-library-mobile.png') });
  console.log('mobile library overflow:', await page.evaluate(() => ({ bodyW: document.body.scrollWidth, viewW: innerWidth, viewScrollW: document.querySelector('#view').scrollWidth, viewClientW: document.querySelector('#view').clientWidth })));
  // Add-NAS sheet on a phone viewport.
  await page.locator('.topbar-add').click();
  await page.waitForSelector('#modal-root .modal');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, '03-add-server-mobile.png') });
  await page.locator('#modal-root [data-action="close-modal"]').first().click();
  // Open the now-playing overlay (the restored track is present even if NAS is offline).
  await page.locator('#player-bar .pb-cover-btn').click();
  await page.waitForSelector('#now-playing.is-open', { timeout: 5000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SHOTS, '04-now-playing-mobile.png') });
  console.log('now-playing overflow:', await page.evaluate(() => ({ w: innerWidth, sw: document.querySelector('#now-playing').scrollWidth, sh: document.querySelector('#now-playing').scrollHeight, ch: document.querySelector('#now-playing').clientHeight })));
  console.log('mobile preview done');
} finally {
  await app.close().catch(() => {});
}
