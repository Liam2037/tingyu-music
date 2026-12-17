import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const mm = await import('music-metadata');
const root = process.cwd();
const file = path.join(root, 'tests/fixtures/library/微光收集者/01 - 晨雾里.flac');
console.log('parseFile start');
try {
  const meta = await mm.parseFile(file, { duration: true });
  console.log('parseFile ok', JSON.stringify({ format: meta.format, common: { title: meta.common.title, artist: meta.common.artist, album: meta.common.album, picture: meta.common.picture?.length } }));
} catch (e) { console.log('parseFile error', e.stack); }
const { parseTrackStream } = require('../src/main/metadata.js');
const stream = fs.createReadStream(file, { start: 0, end: 6 * 1024 * 1024 - 1 });
const parsed = await parseTrackStream(stream, path.basename(file), fs.statSync(file).size);
console.log('parseTrackStream ok?', parsed.ok, JSON.stringify({ ...parsed.track, cover: parsed.track.cover ? { mime: parsed.track.cover.mime, bytes: parsed.track.cover.data.length } : null }));
const { startWebDAVServer } = await import('../tests/helpers/webdav-server.mjs');
const dav = await startWebDAVServer(path.join(root, 'tests/fixtures/library'), { username: 'aria', password: 'dav-secret' });
const response = await fetch(dav.url + '%E5%BE%AE%E5%85%89%E6%94%B6%E9%9B%86%E8%80%85/01%20-%20%E6%99%A8%E9%9B%BE%E9%87%8C.flac', { headers: { Authorization: 'Basic ' + Buffer.from('aria:dav-secret').toString('base64'), Range: 'bytes=0-6291455' } });
console.log('dav range response', response.status, response.headers.get('content-length'));
const { Readable } = require('node:stream');
const web = response.body;
const nodeStream = Readable.fromWeb(web);
const parsed2 = await parseTrackStream(nodeStream, '01 - 晨雾里.flac', fs.statSync(file).size);
console.log('parseTrackStream web ok?', parsed2.ok, JSON.stringify({ format: parsed2.track.format, bitDepth: parsed2.track.bitDepth, sampleRate: parsed2.track.sampleRate, title: parsed2.track.title }));
await dav.close();
