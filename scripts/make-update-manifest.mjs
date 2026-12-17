/**
 * Build release/latest.json for the Windows in-app updater.
 *
 *   node scripts/make-update-manifest.mjs --notes "修复了……"
 *   node scripts/make-update-manifest.mjs --notes-file notes.txt --key secrets/tingyu-update-private.pem
 *
 * Upload the installer (same release folder) and latest.json to the static
 * HTTPS host configured in src/main/update-config.js. No backend is needed.
 * See docs/UPDATE-GUIDE.md for the complete release checklist.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const {
  parseVersion,
  normalizeManifest,
  createManifestSignature,
  MAX_INSTALLER_BYTES,
  MAX_NOTES_LENGTH,
} = require('../src/main/update-manifest.js');

const DEFAULT_NOTES = '本次更新包含问题修复与使用体验优化。';
const DEFAULT_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const value = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
    args[key] = value;
  }
  return args;
}

async function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(filePath)) hash.update(chunk);
  return hash.digest('hex');
}

/**
 * Create (and optionally sign) the manifest object for an existing installer.
 * The installer's version must match package.json (or the explicit version).
 */
export async function buildManifest({
  installerPath,
  version = DEFAULT_VERSION,
  notes = DEFAULT_NOTES,
  url = '',
  publishedAt = new Date().toISOString(),
  privateKey = null,
} = {}) {
  if (!installerPath) throw new Error('缺少安装包路径。');
  parseVersion(version);
  const text = String(notes ?? '').trim();
  if (text.length > MAX_NOTES_LENGTH) throw new Error(`更新说明不能超过 ${MAX_NOTES_LENGTH} 个字符。`);
  const stat = fs.statSync(installerPath);
  if (!stat.isFile()) throw new Error(`安装包不是文件：${installerPath}`);
  if (!stat.size || stat.size > MAX_INSTALLER_BYTES) throw new Error(`安装包大小异常（${stat.size} 字节）。`);
  const timestamp = Date.parse(publishedAt);
  if (!Number.isFinite(timestamp)) throw new Error('publishedAt 不是有效时间。');
  const manifest = {
    schema: 1,
    version: String(version),
    notes: text || DEFAULT_NOTES,
    publishedAt: new Date(timestamp).toISOString(),
    url: url || path.basename(installerPath),
    sha256: await sha256File(installerPath),
    size: stat.size,
  };
  // Run the exact client-side validation before handing the manifest out.
  normalizeManifest(manifest, { manifestUrl: 'https://updates.invalid/latest.json', publicKey: '' });
  if (privateKey) {
    const key = privateKey instanceof crypto.KeyObject ? privateKey : crypto.createPrivateKey(privateKey);
    if (key.asymmetricKeyType !== 'ed25519') throw new Error('更新签名私钥必须是 Ed25519（PKCS#8 PEM）。');
    manifest.signature = createManifestSignature(manifest, key);
  }
  return manifest;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log([
      '用法: node scripts/make-update-manifest.mjs [选项]',
      '  --installer <路径>   安装包路径（默认 release/Tingyu-Music-Setup-<package版本>.exe）',
      '  --notes <文字>       更新说明（默认：通用说明）',
      '  --notes-file <路径>  从文本文件读取更新说明（优先级高于 --notes）',
      '  --url <地址>         清单里的安装包地址（默认：安装包文件名，与 latest.json 同目录）',
      '  --key <私钥路径>     Ed25519 私钥（PKCS#8 PEM）；配置了公钥后必须签名',
      '  --out <路径>         清单输出位置（默认 release/latest.json）',
      '  --published-at <ISO> 发布时间（默认当前时间）',
    ].join('\n'));
    return;
  }
  const version = String(args.version || DEFAULT_VERSION);
  parseVersion(version);
  const installerPath = path.resolve(ROOT, args.installer || `release/Tingyu-Music-Setup-${version}.exe`);
  if (!fs.existsSync(installerPath)) throw new Error(`找不到安装包：${installerPath}\n请先运行 npm run desktop:build。`);
  if (!args.installer && version !== DEFAULT_VERSION) {
    throw new Error('指定了 --version 时必须同时指定 --installer。');
  }
  let notes = args.notes || '';
  if (args['notes-file']) notes = fs.readFileSync(path.resolve(ROOT, args['notes-file']), 'utf8');
  let privateKey = null;
  let publicBase64 = '';
  if (args.key) {
    const keyPath = path.resolve(ROOT, args.key);
    privateKey = fs.readFileSync(keyPath, 'utf8');
    const keyObject = crypto.createPrivateKey(privateKey);
    if (keyObject.asymmetricKeyType !== 'ed25519') throw new Error('更新签名私钥必须是 Ed25519（PKCS#8 PEM）。');
    publicBase64 = crypto.createPublicKey(keyObject).export({ type: 'spki', format: 'der' }).toString('base64');
    privateKey = keyObject;
  }
  const manifest = await buildManifest({
    installerPath,
    version,
    notes: notes || DEFAULT_NOTES,
    url: args.url || '',
    publishedAt: args['published-at'] || new Date().toISOString(),
    privateKey,
  });
  const outPath = path.resolve(ROOT, args.out || 'release/latest.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tempPath = `${outPath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  fs.renameSync(tempPath, outPath);

  console.log(`已生成更新清单: ${outPath}`);
  console.log(`  版本: ${manifest.version}`);
  console.log(`  大小: ${manifest.size} 字节`);
  console.log(`  SHA-256: ${manifest.sha256}`);
  console.log(`  安装包地址: ${manifest.url}`);
  if (manifest.signature) {
    console.log('  已签名（Ed25519）。请确认 src/main/update-config.js 的 UPDATE_PUBLIC_KEY 与下面公钥一致：');
    console.log(`  ${publicBase64}`);
  } else {
    console.log('  未签名：客户端会依赖 HTTPS + SHA-256 校验。建议运行 update-keygen 并配置公钥。');
  }
  console.log('');
  console.log('把下面两个文件上传到同一静态目录（例如 https://dl.example.com/tingyu/）：');
  console.log(`  1. ${installerPath}`);
  console.log(`  2. ${outPath}`);
  console.log('上传顺序：先传安装包，最后覆盖 latest.json。');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error('[update-manifest]', error?.message || error);
    process.exitCode = 1;
  });
}
