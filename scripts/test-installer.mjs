/**
 * Small helper around installing/running/uninstalling the built installer.
 * Usage: node scripts/test-installer.mjs install|smoke|uninstall|cleanup
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { ROOT } from './lib/download.mjs';

const action = process.argv[2] || 'smoke';
const installer = path.join(ROOT, 'release', 'Tingyu-Music-Setup-1.0.0.exe');
const installDir = process.env.ARIA_TEST_INSTALL_DIR || path.join(ROOT, '.testdata', 'installed-tingyu');
const installedExe = path.join(installDir, '听屿音乐.exe');
const uninstaller = path.join(installDir, 'Uninstall Tingyu Music.exe');
const node = process.execPath;

function runInstaller(file, args, timeoutMs = 180000) {
  return new Promise((resolve) => {
    console.log('[installer-test] spawn', path.basename(file), args.join(' '));
    const child = spawn(file, args, { cwd: ROOT, env: { ...process.env, ELECTRON_RUN_AS_NODE: '' }, stdio: 'ignore', windowsHide: true });
    let done = false;
    const timer = setTimeout(() => { if (!done) { console.log('[installer-test] timeout; killing pid', child.pid); try { child.kill(); } catch {} } }, timeoutMs);
    child.once('error', (error) => { if (done) return; done = true; clearTimeout(timer); resolve({ error: error.message }); });
    child.once('exit', (code, signal) => { if (done) return; done = true; clearTimeout(timer); resolve({ code, signal }); });
  });
}

if (action === 'cleanup') {
  if (fs.existsSync(installDir)) fs.rmSync(installDir, { recursive: true, force: true });
  console.log('cleanup done');
  process.exit(0);
}

if (action === 'install' || action === 'smoke') {
  if (!fs.existsSync(installedExe)) {
    if (fs.existsSync(installDir)) fs.rmSync(installDir, { recursive: true, force: true });
    const r = await runInstaller(installer, [...(process.env.ARIA_NCRC === '1' ? ['/NCRC'] : []), '/S', `/D=${installDir}`]);
    console.log('[installer-test] install result', r);
  }
  console.log('[installer-test] dir exists', fs.existsSync(installDir), 'exe exists', fs.existsSync(installedExe));
  if (fs.existsSync(installDir)) console.log('[installer-test] entries', fs.readdirSync(installDir).slice(0, 10).join(', '));
  if (!fs.existsSync(installedExe)) process.exit(1);
}
if (action === 'smoke') {
  const env = { ...process.env, ARIA_INSTALLED_EXE: installedExe };
  delete env.ELECTRON_RUN_AS_NODE;
  const result = spawnSync(node, [path.join(ROOT, 'tests', 'e2e', 'installed-smoke.mjs')], { cwd: ROOT, env, stdio: 'inherit', timeout: 240000 });
  console.log('[installer-test] smoke status', result.status);
  if (result.status !== 0) process.exitCode = 1;
}
if (action === 'uninstall' || action === 'smoke') {
  if (fs.existsSync(uninstaller)) {
    const r = await runInstaller(uninstaller, ['/S']);
    console.log('[installer-test] uninstall result', r);
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  console.log('[installer-test] dir exists after uninstall', fs.existsSync(installDir));
}
