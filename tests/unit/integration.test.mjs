import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigStore } from '../../src/main/config-store.js';
import { SecretBox } from '../../src/main/secret-box.js';
import { Library } from '../../src/main/library.js';
import { MediaServer } from '../../src/main/media-server.js';
import { startWebDAVServer } from '../helpers/webdav-server.mjs';
import { startFnOSMock } from '../helpers/fnos-mock.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIXTURES = path.join(ROOT, 'tests', 'fixtures', 'library');
const DSD_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'dsd');
const COVERS = path.join(ROOT, 'tests', 'fixtures', 'covers');
const FFMPEG = path.join(ROOT, 'resources', 'bin', 'ffmpeg.exe');

function createLibrary(prefix) {
  const dir = path.join(ROOT, '.testdata', `tests-${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const store = new ConfigStore(dir, new SecretBox(null));
  const library = new Library(store);
  return { dir, store, library };
}

async function collect(stream, max = Infinity) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
    size += chunk.length;
    if (size >= max) break;
  }
  return Buffer.concat(chunks);
}

test('WebDAV scan reads rich tags, covers, and all lossless containers', { timeout: 120000 }, async () => {
  const dav = await startWebDAVServer(FIXTURES, { username: 'aria', password: 'dav-secret' });
  const { dir, store, library } = createLibrary('dav');
  const events = [];
  library.on('event', (event) => events.push(event));
  try {
    const draft = { protocol: 'webdav', name: '测试 WebDAV', url: dav.url, username: dav.username, password: dav.password };
    const tested = await library.testServer(draft);
    assert.equal(tested.ok, true);
    await assert.rejects(() => library.testServer({ ...draft, password: 'wrong' }), /用户名或密码|登录失败|401/);
    const server = store.upsertServer(draft);
    const result = await library.scanServer(server.id);
    assert.equal(result.found, 12);
    assert.equal(result.total, 12);
    const tracks = store.getTracks();
    const byTitle = new Map(tracks.map((t) => [t.title, t]));
    assert.equal(tracks.length, 12);

    const flac = byTitle.get('晨雾里');
    assert.ok(flac, 'FLAC track missing');
    assert.equal(flac.format, 'FLAC');
    assert.equal(flac.bitDepth, 24);
    assert.equal(flac.sampleRate, 96000);
    assert.equal(flac.lossless, true);
    assert.equal(flac.hiRes, true);
    assert.equal(flac.artist, '林间电台');
    assert.equal(flac.album, '微光收集者');
    assert.ok(Math.abs(flac.durationMs / 1000 - 34) < 1.2, `unexpected duration ${flac.durationMs}`);
    assert.equal(flac.cover, true, 'embedded FLAC cover should be extracted');

    const cd = byTitle.get('微风经过');
    assert.equal(cd.bitDepth, 16);
    assert.equal(cd.sampleRate, 44100);
    assert.equal(cd.hiRes, false);
    assert.equal(cd.lossless, true);

    const alac = byTitle.get('灯火晚安');
    assert.ok(alac, 'ALAC track missing');
    assert.equal(alac.lossless, true);
    assert.equal(alac.hiRes, true);
    assert.match(String(alac.format) + ' ' + String(alac.codec), /ALAC/i);

    const wav = byTitle.get('写给明天');
    assert.equal(wav.format, 'WAV');
    assert.equal(wav.lossless, true);
    assert.equal(wav.hiRes, true);

    const wavpack = byTitle.get('零点的桥');
    assert.ok(wavpack, 'WavPack track missing');
    assert.equal(wavpack.lossless, true);
    assert.match(wavpack.format, /WV|WAVPACK/i);

    const aiff = byTitle.get('南方来信');
    assert.equal(aiff.lossless, true);
    assert.match(aiff.format, /AIFF|AIFC|PCM/i);

    const tta = byTitle.get('慢慢醒来');
    assert.equal(tta.lossless, true);
    assert.match(tta.format, /TTA/i);

    const mp3 = byTitle.get('Paper Moon');
    assert.equal(mp3.lossless, false);
    assert.equal(mp3.hiRes, false);

    // A tag-free file must still be indexed with artist/title parsed from its name.
    const fallback = byTitle.get('夜与海 (Demo)');
    assert.ok(fallback, 'filename fallback track missing');
    assert.equal(fallback.artist, 'Aria');
    assert.equal(fallback.title, '夜与海 (Demo)');

    const root = await library.browse(server.id, '/');
    assert.equal(root.folders.length, 4);
    assert.ok(root.folders.every((entry) => !entry.name.startsWith('.')));
    const sub = await library.browse(server.id, root.folders.find((f) => f.name === '微光收集者').path);
    assert.equal(sub.files.length, 4);
    assert.ok(sub.files.some((file) => file.name.includes('晨雾里')));
    assert.ok(events.some((event) => event.type === 'scan' && event.phase === 'done'));
    assert.ok(events.some((event) => event.type === 'scan' && event.phase === 'done' && event.total === 12));

    const cover = store.readCover(flac);
    assert.ok(cover && fs.statSync(cover.file).size > 1000);
    // A same-name .lrc sidecar is found on demand, without becoming a track.
    const lyrics = await library.getLyrics(flac.id);
    assert.ok(lyrics && /\[00:03\.20\]薄雾落在安静的山谷/.test(lyrics.content), 'WebDAV sidecar LRC should be readable');
    assert.equal(lyrics.source, 'sidecar');
    await assert.rejects(() => library.browse(server.id, '/不存在的目录'), /找不到|404/);
  } finally {
    await library.closeAll();
    await dav.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('media proxy supports Range and FFmpeg fallback transcoding', { timeout: 120000 }, async () => {
  const dav = await startWebDAVServer(FIXTURES);
  const { dir, store, library } = createLibrary('media');
  // Keep the transcode cache inside the test workspace: the process TEMP can
  // be a restricted/managed directory in CI and terminal sandboxes.
  const media = new MediaServer(library, { ffmpegPath: FFMPEG, cacheDir: path.join(dir, 'transcode') });
  try {
    const server = store.upsertServer({ protocol: 'webdav', name: 'DAV', url: dav.url, username: dav.username, password: dav.password });
    const result = await library.scanServer(server.id);
    assert.equal(result.total, 12);
    const tracks = store.getTracks();
    const flac = tracks.find((t) => t.title === '晨雾里');
    const alac = tracks.find((t) => t.title === '灯火晚安');
    await media.start();

    const raw = await fetch(media.urlFor(flac.id), { headers: { Range: 'bytes=0-2047' } });
    assert.equal(raw.status, 206);
    assert.equal(raw.headers.get('content-type'), 'audio/flac');
    assert.equal(raw.headers.get('accept-ranges'), 'bytes');
    assert.equal(raw.headers.get('content-range'), `bytes 0-2047/${flac.size}`);
    const rawBytes = Buffer.from(await raw.arrayBuffer());
    assert.equal(rawBytes.length, 2048);
    assert.equal(rawBytes.subarray(0, 4).toString('ascii'), 'fLaC');

    const badRange = await fetch(media.urlFor(flac.id), { headers: { Range: 'bytes=999999999-1000000000' } });
    assert.equal(badRange.status, 416);
    assert.equal(badRange.headers.get('content-range'), `bytes */${flac.size}`);
    await badRange.body.cancel();

    // ALAC is not natively decoded by Chromium; the desktop engine asks for encode=1.
    const transcode = await fetch(media.transcodeUrlFor(alac.id, 0));
    assert.equal(transcode.status, 200);
    assert.equal(transcode.headers.get('content-type'), 'audio/wav');
    assert.equal(transcode.headers.get('x-aria-transcoded'), '1');
    const body = Buffer.from(await transcode.arrayBuffer());
    assert.ok(body.length > 100_000, `transcoded PCM too small: ${body.length}`);
    assert.equal(body.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(body.subarray(8, 12).toString('ascii'), 'WAVE');
    assert.equal(body.readUInt32LE(4) + 8, body.length, 'RIFF length must match the complete response');
    assert.equal(body.readUInt32LE(40), body.length - 44, 'data chunk length must match the PCM payload');
    assert.equal(body.readUInt16LE(22), 2);

    // The completed cached transcode is a real seekable file and supports Range.
    const part = await fetch(media.transcodeUrlFor(alac.id), { headers: { Range: 'bytes=0-4095' } });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get('content-type'), 'audio/wav');
    assert.equal(part.headers.get('x-aria-transcoded'), '1');
    assert.equal(part.headers.get('content-range'), `bytes 0-4095/${body.length}`);
    const partBody = Buffer.from(await part.arrayBuffer());
    assert.equal(partBody.length, 4096);
    assert.equal(partBody.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.ok(body.subarray(44).some((byte) => byte !== 0), 'PCM payload must contain decoded audio');

    // Raw route is not exposed without the per-launch token.
    const forbidden = await fetch(`http://127.0.0.1:${media.port}/stream/not-the-token/${encodeURIComponent(flac.id)}`);
    assert.equal(forbidden.status, 403);
    await forbidden.body.cancel();
  } finally {
    await media.stop();
    await library.closeAll();
    await dav.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('DSD (.dsf) is classified as DSD and decoded through the FFmpeg fallback', { timeout: 120000 }, async () => {
  const { dir, store, library } = createLibrary('dsd');
  const media = new MediaServer(library, { ffmpegPath: FFMPEG, cacheDir: path.join(dir, 'transcode') });
  try {
    const server = store.upsertServer({ protocol: 'local', name: 'DSD 测试', path: DSD_FIXTURE });
    const result = await library.scanServer(server.id);
    assert.equal(result.total, 1);
    const track = store.getTracks()[0];
    assert.equal(track.title, '星尘脉冲');
    assert.equal(track.format, 'DSF');
    assert.equal(track.dsd, true);
    assert.equal(track.lossless, true);
    assert.equal(track.hiRes, true);
    assert.equal(track.sampleRate, 2822400);
    assert.equal(track.bitDepth, 1);
    assert.ok(track.durationMs > 10000, 'DSD duration should be parsed from the fmt chunk');
    await media.start();
    const response = await fetch(media.transcodeUrlFor(track.id));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'audio/wav');
    assert.equal(response.headers.get('x-aria-transcoded'), '1');
    const body = Buffer.from(await response.arrayBuffer());
    assert.ok(body.length > 100_000, 'DSD fallback output is unexpectedly small');
    assert.equal(body.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(body.subarray(8, 12).toString('ascii'), 'WAVE');
    assert.equal(body.readUInt32LE(4) + 8, body.length);
    assert.equal(body.readUInt32LE(40), body.length - 44);
    assert.equal(body.readUInt32LE(24), 96000);
    assert.equal(body.readUInt16LE(34), 24);
    assert.ok(body.subarray(44).some((byte) => byte !== 0), 'DSD PCM payload must contain decoded audio');
  } finally {
    await media.stop();
    await library.closeAll();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fnOS music API login, pagination, covers, redirect stream, and token refresh', { timeout: 120000 }, async () => {
  const files = [
    { file: path.join(FIXTURES, '微光收集者', '01 - 晨雾里.flac'), title: '晨雾里', artist: '林间电台', album: '微光收集者', year: 2024, durationMs: 34000, bitDepth: 24, sampleRate: 96000, codec: 'flac', format: 'flac', coverId: 'cover-warm', coverFile: path.join(COVERS, 'cover-0.jpg') },
    { file: path.join(FIXTURES, 'Blue Echoes', '01 - Blue Hour.m4a'), title: 'Blue Hour', artist: 'Solaris', album: 'Blue Echoes', year: 2022, durationMs: 52000, bitDepth: 24, sampleRate: 96000, codec: 'alac', format: 'm4a', coverId: 'cover-blue', coverFile: path.join(COVERS, 'cover-2.jpg') },
    { file: path.join(FIXTURES, '城市夜航', '02 - 零点的桥.wv'), title: '零点的桥', artist: '北纬三十度', album: '城市夜航', year: 2023, durationMs: 40000, bitDepth: 24, sampleRate: 96000, codec: 'wavpack', format: 'wv', coverId: null },
  ];
  const mock = await startFnOSMock({ files });
  const { dir, store, library } = createLibrary('fnos');
  try {
    const draft = { protocol: 'fnos', name: 'Mock 飞牛', url: mock.url + '/music/', username: mock.username, password: mock.password };
    const tested = await library.testServer(draft);
    assert.equal(tested.ok, true);
    assert.equal(tested.total, 3);
    await assert.rejects(() => library.testServer({ ...draft, password: 'bad' }), /用户名或密码/);
    const server = store.upsertServer(draft);
    assert.equal(server.url, mock.url);
    assert.equal(server.hasPassword, true);
    const result = await library.scanServer(server.id);
    assert.equal(result.total, 3);
    const tracks = store.getTracks();
    assert.equal(tracks.length, 3);
    const first = tracks.find((t) => t.title === '晨雾里');
    assert.equal(first.source, 'fnos');
    assert.equal(first.format, 'FLAC');
    assert.equal(first.lossless, true);
    assert.equal(first.hiRes, true);
    assert.equal(first.bitDepth, 24);
    assert.equal(first.cover, true);
    assert.ok(mock.loginAttempts.length >= 2, 'login should be called for test and scan');
    const blue = tracks.find((t) => t.title === 'Blue Hour');
    assert.equal(blue.lossless, true);
    assert.match(String(blue.format) + ' ' + String(blue.codec), /ALAC/i);
    const wv = tracks.find((t) => t.title === '零点的桥');
    assert.equal(wv.lossless, true);

    const stream = await library.openTrackStream(first.id, { start: 0, end: 4095 });
    const bytes = await collect(stream, 4096);
    assert.equal(bytes.length, 4096);
    assert.equal(bytes.subarray(0, 4).toString('ascii'), 'fLaC');

    // Simulate an expired token: next stream request gets 401 INVALID TOKEN and
    // the adapter must transparently log in again using the saved password.
    const loginsBefore = mock.loginAttempts.length;
    mock.expireNextStream();
    const refreshed = await library.openTrackStream(first.id, { start: 0, end: 1023 });
    const refreshedBytes = await collect(refreshed, 1024);
    assert.equal(refreshedBytes.length, 1024);
    assert.equal(refreshedBytes.subarray(0, 4).toString('ascii'), 'fLaC');
    assert.ok(mock.loginAttempts.length > loginsBefore, 'adapter should re-login after token expiry');
  } finally {
    await library.closeAll();
    await mock.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
