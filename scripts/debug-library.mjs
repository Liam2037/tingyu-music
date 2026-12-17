import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startWebDAVServer } from '../tests/helpers/webdav-server.mjs';
const require = createRequire(import.meta.url);
const { ConfigStore } = require('../src/main/config-store.js');
const { SecretBox } = require('../src/main/secret-box.js');
const { Library } = require('../src/main/library.js');
const root = process.cwd();
const dir = path.join(root, '.testdata', 'debug-library-' + Date.now());
const dav = await startWebDAVServer(path.join(root, 'tests/fixtures/library'), { username: 'aria', password: 'dav-secret' });
const store = new ConfigStore(dir, new SecretBox(null));
const lib = new Library(store);
lib.on('event', (e) => { if (e.type === 'scan' && e.phase === 'done') console.log('done event', e); });
const server = store.upsertServer({ protocol: 'webdav', name: 'Test', url: dav.url, username: dav.username, password: dav.password });
const result = await lib.scanServer(server.id);
console.log('result', result);
for (const t of store.getTracks()) {
  console.log(JSON.stringify({ title: t.title, artist: t.artist, path: t.path, format: t.format, codec: t.codec, bits: t.bitDepth, sr: t.sampleRate, dur: t.durationMs, lossless: t.lossless, hires: t.hiRes, dsd: t.dsd, cover: t.cover, parsed: t.metaParsed }));
}
await lib.closeAll(); await dav.close();
fs.rmSync(dir, { recursive: true, force: true });
