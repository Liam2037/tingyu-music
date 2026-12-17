import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
for (const script of ['build-desktop.mjs']) {
  console.log(`\n[build-all] ${script}`);
  const result = spawnSync(process.execPath, [path.join(ROOT, 'scripts', script)], { cwd: ROOT, env, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log('\n[build-all] finished');
