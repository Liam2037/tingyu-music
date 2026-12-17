import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const profile = path.join(ROOT, '.testdata', 'e2e-profile-smoke');
fs.rmSync(profile, { recursive: true, force: true });
const shots = path.join(ROOT, '.testdata', 'shots');
fs.mkdirSync(shots, { recursive: true });
const exe = path.join(ROOT, '.toolchain', 'electron', 'electron.exe');

const app = await electron.launch({
  executablePath: exe,
  args: ['.', '--no-sandbox', '--disable-gpu'],
  cwd: ROOT,
  env: { ...process.env, ARIA_USER_DATA_DIR: profile, ARIA_DEBUG: '1' },
  timeout: 45000,
});
try {
  const page = await app.firstWindow({ timeout: 30000 });
  page.on('console', (msg) => console.log('[console]', msg.type(), msg.text()));
  page.on('pageerror', (error) => console.log('[pageerror]', error.message));
  await page.waitForSelector('#sidebar .brand', { timeout: 20000 }).catch(async (error) => {
    console.log('brand wait failed:', error.message);
    console.log('page title:', await page.title().catch(() => 'n/a'));
    console.log('body text:', (await page.locator('body').innerText().catch(() => '')).slice(0, 600));
  });
  await page.waitForTimeout(1000);
  console.log('title:', await page.title());
  console.log('sidebar chars:', (await page.locator('#sidebar').innerText().catch(() => '')).length);
  console.log('view text:', (await page.locator('#view').innerText().catch(() => '')).slice(0, 300));
  await page.screenshot({ path: path.join(shots, 'smoke-empty.png') });
  console.log('screenshot saved');
} finally {
  await app.close().catch(() => {});
}
