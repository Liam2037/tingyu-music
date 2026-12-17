/**
 * Generate the Ed25519 key pair used to sign Windows update manifests.
 *
 *   node scripts/update-keygen.mjs
 *
 * Outputs (by default in ./secrets, which is git-ignored and never packaged):
 *   tingyu-update-private.pem  — keep private, use with make-update-manifest.mjs
 *   tingyu-update-public.txt   — paste into src/main/update-config.js
 *
 * The public key is baked into the app; the private key never leaves your
 * build machine. Back up the private key: rotating it means old clients will
 * reject manifests signed with a different key until they update manually.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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

export function generateKeyPairFiles({ outDir, force = false } = {}) {
  if (!outDir) throw new Error('缺少密钥输出目录。');
  const privatePath = path.join(outDir, 'tingyu-update-private.pem');
  const publicPath = path.join(outDir, 'tingyu-update-public.txt');
  if (!force && (fs.existsSync(privatePath) || fs.existsSync(publicPath))) {
    throw new Error(`密钥文件已存在：${outDir}\n更换密钥会让还在使用旧公钥的客户端无法验证新清单。确认要覆盖请加 --force。`);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicBase64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  fs.writeFileSync(privatePath, privatePem, { encoding: 'utf8', mode: 0o600 });
  fs.writeFileSync(publicPath, `${publicBase64}\n`, 'utf8');
  return { privatePath, publicPath, publicBase64 };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('用法: node scripts/update-keygen.mjs [--out <目录>] [--force]');
    return;
  }
  const outDir = path.resolve(ROOT, args.out || 'secrets');
  const result = generateKeyPairFiles({ outDir, force: args.force === 'true' });
  console.log('已生成更新签名密钥：');
  console.log('  私钥（不要上传、不要打包、不要发给别人）:', result.privatePath);
  console.log('  公钥:', result.publicPath);
  console.log('');
  console.log('把下面这串公钥填到 src/main/update-config.js 的 UPDATE_PUBLIC_KEY：');
  console.log(result.publicBase64);
  console.log('');
  console.log('之后生成清单时带上私钥：');
  console.log('  node scripts/make-update-manifest.mjs --key secrets/tingyu-update-private.pem');
  console.log('请备份私钥；丢失后无法给已发出的客户端签名更新。');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { main(); }
  catch (error) { console.error(error?.message || error); process.exitCode = 1; }
}
