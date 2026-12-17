import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, TOOLCHAIN, fetchJson, download } from './lib/download.mjs';

const dest = path.join(TOOLCHAIN, 'npm');
const cli = path.join(dest, 'package', 'bin', 'npm-cli.js');
if (!fs.existsSync(cli)) {
  const meta = await fetchJson('https://registry.npmjs.org/npm/latest');
  const archive = path.join(TOOLCHAIN, 'npm.tgz');
  await download(meta.dist.tarball, archive, { expectedSize: meta.dist.unpackedSize ? undefined : undefined });
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  const result = spawnSync('tar.exe', ['-xzf', archive, '-C', dest], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Failed to extract npm');
}
const node = process.execPath;
const args = [cli, '--version'];
const child = spawnSync(node, args, { cwd: ROOT, stdio: 'inherit' });
if (child.status !== 0) process.exit(child.status ?? 1);
