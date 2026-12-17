/**
 * Fetches the portable build toolchain into .toolchain (all inside the workspace).
 * Usage: node scripts/fetch-toolchain.mjs [electron,mpv,nsis,jdk,android,gradle,all]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ROOT, TOOLCHAIN, fetchJson, download, formatBytes } from './lib/download.mjs';

const args = new Set(process.argv.slice(2).flatMap((value) => value.split(',')).filter(Boolean));
const want = (name) => args.has('all') || args.size === 0 || args.has(name);
const logs = (...parts) => console.log(...parts);
fs.mkdirSync(TOOLCHAIN, { recursive: true });

function extractZip(archive, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const r = spawnSync('tar.exe', ['-xf', archive, '-C', dest], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`Failed to extract ${archive}`);
}

function findOne(dir, predicate) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (predicate(entry, full)) return full;
    if (entry.isDirectory()) {
      const nested = findOne(full, predicate);
      if (nested) return nested;
    }
  }
  return null;
}

async function ensure7zip() {
  const exe = path.join(TOOLCHAIN, '7zr.exe');
  if (!fs.existsSync(exe)) await download('https://www.7-zip.org/a/7zr.exe', exe);
  return exe;
}

async function ensureMpv() {
  const exe = path.join(TOOLCHAIN, 'mpv', 'mpv.exe');
  if (fs.existsSync(exe)) return exe;
  const release = await fetchJson('https://api.github.com/repos/shinchiro/mpv-winbuild-cmake/releases/latest', {
    headers: { Accept: 'application/vnd.github+json' },
  });
  const asset = release.assets.find((a) => /^mpv-x86_64-\d{8}-git-[0-9a-f]+\.7z$/.test(a.name));
  if (!asset) throw new Error('No baseline x86_64 mpv build found in latest release');
  logs(`[mpv] ${release.tag_name} / ${asset.name} (${formatBytes(asset.size)})`);
  const archive = path.join(TOOLCHAIN, 'mpv.7z');
  const mirrorUrl = asset.browser_download_url.replace('https://github.com/', 'https://gh-proxy.com/https://github.com/');
  await download(mirrorUrl, archive, { expectedSize: asset.size });
  if (asset.digest && asset.digest.startsWith('sha256:')) {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
    if (hash !== asset.digest.slice(7)) {
      fs.rmSync(archive, { force: true });
      throw new Error('mpv archive checksum mismatch');
    }
  }
  const sevenZip = await ensure7zip();
  fs.rmSync(path.join(TOOLCHAIN, 'mpv'), { recursive: true, force: true });
  const r = spawnSync(sevenZip, ['x', archive, `-o${path.join(TOOLCHAIN, 'mpv')}`, '-y'], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('Failed to extract mpv');
  if (!fs.existsSync(exe)) throw new Error('mpv.exe not found after extraction');
  return exe;
}

async function ensureElectron() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const version = pkg.devDependencies.electron.replace(/^[^\d]*/, '');
  const archive = path.join(TOOLCHAIN, `electron-v${version}-win32-x64.zip`);
  const versionInfo = await fetchJson('https://api.github.com/repos/electron/electron/releases/tags/v' + version, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  const asset = versionInfo.assets.find((a) => a.name === `electron-v${version}-win32-x64.zip`);
  if (!asset) throw new Error(`Electron ${version} win32-x64 asset not found`);
  await download(`https://npmmirror.com/mirrors/electron/${version}/electron-v${version}-win32-x64.zip`, archive, { expectedSize: asset.size });
  return archive;
}

async function ensureNsis() {
  const sevenZip = await ensure7zip();
  const base = path.join(TOOLCHAIN, 'nsis');
  const makensis = findOne(base, (entry) => entry.isFile() && entry.name.toLowerCase() === 'makensis.exe');
  if (makensis) return makensis;
  const archive = path.join(TOOLCHAIN, 'nsis.7z');
  await download('https://registry.npmmirror.com/-/binary/electron-builder-binaries/nsis-3.0.4.1/nsis-3.0.4.1.7z', archive);
  fs.mkdirSync(base, { recursive: true });
  const r = spawnSync(sevenZip, ['x', archive, `-o${base}`, '-y'], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('Failed to extract NSIS');
  const exe = findOne(base, (entry) => entry.isFile() && entry.name.toLowerCase() === 'makensis.exe');
  if (!exe) throw new Error('makensis.exe not found');
  return exe;
}

async function ensureJdk() {
  const base = path.join(TOOLCHAIN, 'jdk17');
  let javac = findOne(base, (entry) => entry.isFile() && entry.name.toLowerCase() === 'javac.exe');
  if (javac) return path.dirname(path.dirname(javac));
  const pkg = { name: 'OpenJDK 17.0.2 (Huawei mirror)', link: 'https://repo.huaweicloud.com/openjdk/17.0.2/openjdk-17.0.2_windows-x64_bin.zip', size: 186216309 };
  logs(`[jdk] ${pkg.name} (${formatBytes(pkg.size)})`);
  const archive = path.join(TOOLCHAIN, 'temurin17.zip');
  await download(pkg.link, archive, { expectedSize: pkg.size });
  extractZip(archive, base);
  javac = findOne(base, (entry) => entry.isFile() && entry.name.toLowerCase() === 'javac.exe');
  if (!javac) throw new Error('javac.exe not found in JDK');
  return path.dirname(path.dirname(javac));
}

async function ensureGradle() {
  const version = '8.14.3';
  const base = path.join(TOOLCHAIN, `gradle-${version}`);
  if (fs.existsSync(path.join(base, 'bin', 'gradle.bat'))) return base;
  const archive = path.join(TOOLCHAIN, `gradle-${version}-bin.zip`);
  await download(`https://mirrors.cloud.tencent.com/gradle/gradle-${version}-bin.zip`, archive, { expectedSize: 137393837 });
  extractZip(archive, TOOLCHAIN);
  if (!fs.existsSync(path.join(base, 'bin', 'gradle.bat'))) throw new Error('Gradle extraction failed');
  return base;
}

async function ensureAndroid() {
  const sdk = path.join(TOOLCHAIN, 'android-sdk');
  // The 2026 "android" CLI insists on creating launcher files inside the
  // sandbox-denied user profile. The SDK packages themselves are ordinary zips
  // on dl.google.com, so install the three components directly.
  const components = [
    {
      name: 'platform-36', target: path.join(sdk, 'platforms', 'android-36'),
      archive: 'platform-36_r02.zip', url: 'https://dl.google.com/android/repository/platform-36_r02.zip', size: 65878410,
      isRoot: (dir) => fs.existsSync(path.join(dir, 'android.jar')),
    },
    {
      name: 'build-tools-36', target: path.join(sdk, 'build-tools', '36.0.0'),
      archive: 'build-tools_r36_windows.zip', url: 'https://dl.google.com/android/repository/build-tools_r36_windows.zip', size: 58699878,
      isRoot: (dir) => fs.existsSync(path.join(dir, 'aapt2.exe')) && fs.existsSync(path.join(dir, 'apksigner.bat')),
    },
    {
      name: 'platform-tools', target: path.join(sdk, 'platform-tools'),
      archive: 'platform-tools_r37.0.4-win.zip', url: 'https://dl.google.com/android/repository/platform-tools_r37.0.4-win.zip', size: 8186951,
      isRoot: (dir) => fs.existsSync(path.join(dir, 'adb.exe')),
    },
  ];
  for (const component of components) {
    if (component.isRoot(component.target)) continue;
    const archive = path.join(TOOLCHAIN, component.archive);
    await download(component.url, archive, { expectedSize: component.size });
    const unpack = path.join(TOOLCHAIN, 'sdk-unpack-' + component.name);
    fs.rmSync(unpack, { recursive: true, force: true });
    extractZip(archive, unpack);
    let source = null;
    const visit = (dir, depth) => {
      if (source || depth > 4) return;
      if (component.isRoot(dir)) { source = dir; return; }
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) visit(path.join(dir, entry.name), depth + 1);
      }
    };
    visit(unpack, 0);
    if (!source) throw new Error(`Could not find SDK component root for ${component.name}`);
    fs.rmSync(component.target, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(component.target), { recursive: true });
    fs.cpSync(source, component.target, { recursive: true });
    fs.rmSync(unpack, { recursive: true, force: true });
    logs(`[android] installed ${component.name}`);
  }
  return sdk;
}

if (want('nsis')) await ensureNsis();
if (want('jdk')) await ensureJdk();
if (want('gradle')) await ensureGradle();
if (want('android')) await ensureAndroid();
if (want('electron')) await ensureElectron();
logs('[toolchain] ready');
