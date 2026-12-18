/**
 * Builds the portable Electron distribution and a Chinese NSIS installer.
 * Usage: node scripts/build-desktop.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, TOOLCHAIN } from './lib/download.mjs';

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const VERSION = pkg.version;
const BUILD = path.join(ROOT, 'build', 'desktop');
const APP_STAGE = path.join(ROOT, 'build', 'app');
const WIN_UNPACKED = path.join(BUILD, 'win-unpacked');
const RELEASE = path.join(ROOT, 'release');
const NPM_CLI = path.join(TOOLCHAIN, 'npm', 'package', 'bin', 'npm-cli.js');
const CACHE = path.join(ROOT, '.cache', 'npm-cache');
fs.mkdirSync(RELEASE, { recursive: true });

function run(command, args, options = {}) {
  console.log('[build-desktop]', path.basename(command), args.join(' ').slice(0, 260));
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', ...options });
  if (result.status !== 0) throw new Error(`Command failed (${result.status}): ${command} ${args.join(' ')}`);
  return result;
}

function findOne(dir, predicate) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (predicate(entry, full)) return full;
    if (entry.isDirectory()) { const nested = findOne(full, predicate); if (nested) return nested; }
  }
  return null;
}

// 1. Runtime app with production dependencies only.
fs.rmSync(APP_STAGE, { recursive: true, force: true });
fs.mkdirSync(APP_STAGE, { recursive: true });
const runtimePackage = {
  name: pkg.name, productName: pkg.productName, version: VERSION,
  description: pkg.description, main: pkg.main, author: pkg.author, license: pkg.license,
  private: true, dependencies: pkg.dependencies,
};
fs.writeFileSync(path.join(APP_STAGE, 'package.json'), JSON.stringify(runtimePackage, null, 2));
fs.cpSync(path.join(ROOT, 'src'), path.join(APP_STAGE, 'src'), { recursive: true });
if (!fs.existsSync(path.join(APP_STAGE, 'src', 'renderer', 'assets', 'icon.ico'))) throw new Error('Renderer assets are missing');
const npmArgs = ['install', '--omit=dev', '--no-audit', '--no-fund', '--loglevel=error', '--cache', CACHE];
if (fs.existsSync(NPM_CLI)) {
  run(process.execPath, [NPM_CLI, ...npmArgs], { cwd: APP_STAGE, env: { ...process.env, ELECTRON_SKIP_BINARY_DOWNLOAD: '1' } });
} else {
  // Public-source checkout: use the npm that installed the project instead of
  // the maintainer's private .toolchain copy.
  run(process.platform === 'win32' ? 'npm.cmd' : 'npm', npmArgs, { cwd: APP_STAGE, env: { ...process.env, ELECTRON_SKIP_BINARY_DOWNLOAD: '1' } });
}
if (!fs.existsSync(path.join(APP_STAGE, 'node_modules', 'music-metadata'))) throw new Error('Production dependencies were not installed');

// 2. Electron runtime, icon/version metadata and resources.
fs.rmSync(BUILD, { recursive: true, force: true });
fs.mkdirSync(BUILD, { recursive: true });
const electronRuntime = [path.join(TOOLCHAIN, 'electron'), path.join(ROOT, 'node_modules', 'electron', 'dist')].find((dir) => fs.existsSync(path.join(dir, 'electron.exe')));
if (!electronRuntime) throw new Error('Electron runtime not found. Run npm install, or node scripts/fetch-toolchain.mjs electron.');
fs.cpSync(electronRuntime, WIN_UNPACKED, { recursive: true });
const resourcesDir = path.join(WIN_UNPACKED, 'resources');
const defaultAsar = path.join(resourcesDir, 'default_app.asar');
if (fs.existsSync(defaultAsar)) fs.rmSync(defaultAsar, { force: true });
// Chromium ships 55 locale packs (~49 MB). This is a Chinese Windows-only
// desktop client; keep the Chinese locales plus English fallback and drop the
// other 51 packs. It does not change any UI or functionality.
const KEEP_LOCALES = new Set(['zh-CN.pak', 'zh-TW.pak', 'en-US.pak', 'en-GB.pak']);
const localesDir = path.join(WIN_UNPACKED, 'locales');
if (fs.existsSync(localesDir)) {
  for (const entry of fs.readdirSync(localesDir)) {
    if (entry.endsWith('.pak') && !KEEP_LOCALES.has(entry)) fs.rmSync(path.join(localesDir, entry), { force: true });
  }
}
// Electron ships Dawn's DirectX shader compiler for WebGPU. This player has no
// WebGPU/WebGL feature (its wall and visualizer are DOM/CSS and Canvas 2D), so
// the 24.6 MB DLL is dead payload. The normal D3D11/ANGLE DLLs stay intact.
const dxCompiler = path.join(WIN_UNPACKED, 'dxcompiler.dll');
if (fs.existsSync(dxCompiler)) fs.rmSync(dxCompiler, { force: true });
const exeName = '听屿音乐.exe';
const exePath = path.join(WIN_UNPACKED, exeName);
fs.renameSync(path.join(WIN_UNPACKED, 'electron.exe'), exePath);

const rcedit = [path.join(ROOT, 'node_modules', 'rcedit', 'bin', 'rcedit-x64.exe'), path.join(ROOT, 'node_modules', 'rcedit', 'bin', 'rcedit.exe')].find((p) => fs.existsSync(p));
if (!rcedit) throw new Error('rcedit helper not found. Run npm install.');
const icon = path.join(ROOT, 'src', 'renderer', 'assets', 'icon.ico');
run(rcedit, [
  exePath, '--set-icon', icon, '--set-file-version', `${VERSION}.0`, '--set-product-version', `${VERSION}.0`,
  '--set-version-string', 'ProductName', '听屿音乐', '--set-version-string', 'FileDescription', '听屿音乐 — NAS 无损音乐播放器',
  '--set-version-string', 'CompanyName', 'Tingyu Music', '--set-version-string', 'LegalCopyright', '© 2026 Tingyu Music',
  '--set-version-string', 'OriginalFilename', exeName, '--set-version-string', 'InternalName', 'TingyuMusic',
]);

fs.cpSync(APP_STAGE, path.join(resourcesDir, 'app'), { recursive: true });
fs.mkdirSync(path.join(resourcesDir, 'bin'), { recursive: true });
const ffmpeg = [path.join(ROOT, 'resources', 'bin', 'ffmpeg.exe'), path.join(ROOT, 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe')].find((p) => fs.existsSync(p));
if (!ffmpeg) throw new Error('ffmpeg.exe not found. Run npm install (provides @ffmpeg-installer/win32-x64).');
fs.copyFileSync(ffmpeg, path.join(resourcesDir, 'bin', 'ffmpeg.exe'));
const ffmpegLicense = path.join(ROOT, 'node_modules', '@ffmpeg-installer', 'win32-x64', 'README.md');
if (fs.existsSync(ffmpegLicense)) fs.copyFileSync(ffmpegLicense, path.join(resourcesDir, 'bin', 'FFMPEG-README.md'));
fs.writeFileSync(path.join(resourcesDir, 'bin', 'THIRD-PARTY-NOTICES.txt'), [
  'Tingyu Music bundles third-party open-source components:',
  '  Electron / Chromium (MIT, BSD and other licenses; see resources/LICENSE and LICENSES.chromium.html)',
  '  FFmpeg (LGPL/GPL depending on build; this build is the @ffmpeg-installer/win32-x64 4.1.0 binary)',
  '  mpv is NOT bundled. Desktop uses Chromium audio + FFmpeg fallback transcoding.',
  '  @marsaud/smb2 (MIT), music-metadata (MIT), and their transitive dependencies.',
  'Inter font (OFL-1.1); vendored 115pan-node client (MIT); see THIRD_PARTY_NOTICES.md.',
  '',
].join('\r\n'));
// Include the project README next to the app so portable users can read the NAS setup guide.
for (const doc of ['README.md', 'docs/USER-GUIDE.md']) {
  const srcDoc = path.join(ROOT, doc);
  if (fs.existsSync(srcDoc)) fs.copyFileSync(srcDoc, path.join(WIN_UNPACKED, path.basename(doc)));
}

// 3. NSIS installer (the payload), wrapped in a tiny native launcher that
// gives the child a private writable TEMP. This avoids NSIS's
// "Error writing temporary file" failure when the parent environment supplies
// a locked-down temp directory (some managed browsers/desktop apps do this).
const makensis = findOne(path.join(TOOLCHAIN, 'nsis'), (entry) => entry.isFile() && entry.name.toLowerCase() === 'makensis.exe');
if (!makensis) throw new Error('makensis.exe not found. Run node scripts/fetch-toolchain.mjs nsis (or install NSIS and point this script to it).');
const templatePath = path.join(ROOT, 'packaging', 'installer.nsi');
const outFile = path.join(RELEASE, `Tingyu-Music-Setup-${VERSION}.exe`);
const payloadFile = path.join(BUILD, 'TingyuMusicPayload.exe');
const script = '\uFEFF' + fs.readFileSync(templatePath, 'utf8')
  .replaceAll('{{OUTFILE}}', payloadFile)
  .replaceAll('{{APP_SOURCE}}', WIN_UNPACKED)
  .replaceAll('{{ICON}}', icon)
  .replaceAll('{{VERSION4}}', `${VERSION}.0`)
  .replaceAll('{{VERSION}}', VERSION);
const generatedScript = path.join(BUILD, 'installer.generated.nsi');
fs.writeFileSync(generatedScript, script, 'utf8');
// NSIS memory-maps a large temp file while compressing the installer. Keep
// that temp directory inside the workspace so restricted Windows TEMP ACLs
// cannot make makensis fail with "error creating mmap".
const nsisTemp = path.join(BUILD, '.nsis-temp');
fs.mkdirSync(nsisTemp, { recursive: true });
run(makensis, ['/V2', generatedScript], {
  cwd: path.dirname(makensis),
  env: { ...process.env, TEMP: nsisTemp, TMP: nsisTemp },
});
if (!fs.existsSync(payloadFile)) throw new Error('NSIS payload was not produced');

const csc = [
  'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
  'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe',
].find((candidate) => fs.existsSync(candidate));
if (!csc) throw new Error('.NET Framework C# compiler (csc.exe) not found; it is built into Windows 10/11');
// Keep the bootstrapper's Win32 version resources in lockstep with
// package.json. (Previously these were hard-coded to 1.0.0.0, which would
// make an updated installer report the old version.)
const launcherTemplatePath = path.join(ROOT, 'packaging', 'TingyuSetupLauncher.cs');
const launcherSource = path.join(BUILD, 'TingyuSetupLauncher.generated.cs');
const launcherSourceText = '\uFEFF' + fs.readFileSync(launcherTemplatePath, 'utf8')
  .replaceAll('{{VERSION4}}', `${VERSION}.0`)
  .replaceAll('{{VERSION}}', VERSION);
fs.writeFileSync(launcherSource, launcherSourceText, 'utf8');
const launcherOutput = path.join(BUILD, 'TingyuSetupLauncher.exe');
fs.rmSync(launcherOutput, { force: true });
run(csc, [
  '/nologo', '/codepage:65001', '/target:winexe', '/optimize+',
  `/out:${launcherOutput}`, `/win32icon:${icon}`,
  `/resource:${payloadFile},TingyuMusic.SetupPayload.exe`,
  '/r:System.Windows.Forms.dll', launcherSource,
], { cwd: ROOT });
if (!fs.existsSync(launcherOutput)) throw new Error('Installer launcher was not produced');
fs.copyFileSync(launcherOutput, outFile);
const size = fs.statSync(outFile).size;
console.log(`[build-desktop] installer (with self-contained TEMP launcher): ${outFile} (${(size / 1024 / 1024).toFixed(1)} MB)`);
console.log(`[build-desktop] unpacked app: ${exePath}`);
