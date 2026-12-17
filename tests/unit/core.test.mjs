import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import formats from '../../src/main/formats.js';
import { parseRange } from '../../src/main/media-server.js';
import { ConfigStore } from '../../src/main/config-store.js';
import { SecretBox } from '../../src/main/secret-box.js';
import { normalizeRemotePath, joinRemotePath, parentRemotePath, ignoreEntry } from '../../src/main/adapters/base.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { classifyTrack, isAudioFile, qualityLabel } = formats;

test('format classification handles lossless, hi-res, DSD and lossy files', () => {
  const flac = classifyTrack({ format: 'FLAC', codec: 'flac', filename: 'song.flac', bitDepth: 24, sampleRate: 96000, lossless: true });
  assert.equal(flac.format, 'FLAC');
  assert.equal(flac.lossless, true);
  assert.equal(flac.hiRes, true);
  assert.equal(flac.dsd, false);
  assert.equal(qualityLabel(flac), 'Hi-Res');

  const cd = classifyTrack({ format: 'FLAC', codec: 'flac', filename: 'song.flac', bitDepth: 16, sampleRate: 44100, lossless: true });
  assert.equal(cd.hiRes, false);
  assert.equal(qualityLabel(cd), '无损');

  const dsd = classifyTrack({ filename: '专辑/01.dsf', bitDepth: 1, sampleRate: 2822400 });
  assert.equal(dsd.lossless, true);
  assert.equal(dsd.dsd, true);
  assert.equal(dsd.hiRes, true);
  assert.equal(dsd.format, 'DSF');

  const alac = classifyTrack({ format: 'M4A', codec: 'alac', filename: 'song.m4a', bitDepth: 24, sampleRate: 96000 });
  assert.equal(alac.lossless, true);
  assert.equal(alac.hiRes, true);

  const aac = classifyTrack({ format: 'M4A', codec: 'AAC', filename: 'song.m4a', bitDepth: 16, sampleRate: 44100 });
  assert.equal(aac.lossless, false);
  assert.equal(aac.hiRes, false);

  const mp3 = classifyTrack({ format: 'MP3', codec: 'MPEG 1 Layer 3', filename: 'song.mp3', bitrate: 320000 });
  assert.equal(mp3.lossless, false);
  assert.equal(qualityLabel(mp3), '有损');
  assert.equal(isAudioFile('track.FLAC'), true);
  assert.equal(isAudioFile('cover.jpg'), false);
  assert.equal(isAudioFile('no-extension'), false);
});

test('range parsing is safe and never overshoots the resource', () => {
  assert.deepEqual(parseRange('bytes=0-1023', 5000), { start: 0, end: 1023 });
  assert.deepEqual(parseRange('bytes=4000-', 5000), { start: 4000, end: 4999 });
  assert.deepEqual(parseRange('bytes=4990-9999', 5000), { start: 4990, end: 4999 });
  assert.deepEqual(parseRange('bytes=-100', 5000), { start: 4900, end: 4999 });
  assert.deepEqual(parseRange('bytes=5000-', 5000), { invalid: true });
  assert.deepEqual(parseRange('bytes=10-5', 5000), { invalid: true });
  assert.deepEqual(parseRange('bytes=-0', 5000), { invalid: true });
  assert.deepEqual(parseRange('items=0-5', 5000), { invalid: true });
  assert.equal(parseRange('bytes=0-', 0), null);
});

test('remote path helpers keep POSIX paths canonical', () => {
  assert.equal(normalizeRemotePath(''), '/');
  assert.equal(normalizeRemotePath('\\Music\\Album\\'), '/Music/Album');
  assert.equal(normalizeRemotePath('//a///b//'), '/a/b');
  assert.equal(joinRemotePath('/', 'hello world.flac'), '/hello world.flac');
  assert.equal(joinRemotePath('/专辑', '01.flac'), '/专辑/01.flac');
  assert.equal(parentRemotePath('/专辑/01.flac'), '/专辑');
  assert.equal(parentRemotePath('/专辑'), '/');
  assert.equal(parentRemotePath('/'), '/');
  assert.equal(ignoreEntry('@eaDir', true), true);
  assert.equal(ignoreEntry('._track.flac', false), true);
  assert.equal(ignoreEntry('正常.flac', false), false);
});

test('server drafts are normalized without accepting invalid protocols', () => {
  const dir = path.join(ROOT, '.testdata', 'unit-config-' + Date.now());
  const store = new ConfigStore(dir, new SecretBox(null));
  const fn = store.upsertServer({ protocol: 'fnos', url: '192.168.1.3:5666/music/', username: ' alice ', password: 'pw', name: '' });
  assert.equal(fn.url, 'http://192.168.1.3:5666');
  assert.equal(fn.protocol, 'fnos');
  assert.equal(fn.username, 'alice');
  assert.equal(fn.name, '飞牛音乐 · 192.168.1.3');
  assert.equal(fn.hasPassword, true);
  assert.equal('password' in fn, false);
  assert.equal('secretPassword' in fn, false);
  const withSecrets = store.getServer(fn.id, { withSecrets: true });
  assert.equal(withSecrets.password, 'pw');
  assert.equal(store.getState().servers.length, 1);

  const smb = store.upsertServer({ protocol: 'smb', host: 'nas.local', share: '\\music\\', username: 'u', password: 'p' });
  assert.equal(smb.share, 'music');
  assert.equal(smb.port, 445);
  const dav = store.upsertServer({ protocol: 'webdav', url: 'http://nas:5005/music', username: 'u', password: 'p' });
  assert.equal(dav.url, 'http://nas:5005/music/');
  assert.throws(() => store.upsertServer({ protocol: 'ftp', host: 'x' }), /不支持/);
  assert.throws(() => store.upsertServer({ protocol: 'smb', host: '', share: 'music' }), /IP 地址|主机名/);
  assert.throws(() => store.upsertServer({ protocol: 'fnos', url: 'http://nas:5666', username: 'u' }), /密码/);

  // Favorites and removing a server must not leak stale indices.
  const fakeTrackId = 'tr_test_1';
  store.data.tracks.push({ id: fakeTrackId, serverId: fn.id, title: 'test' });
  store.setFavorite(fakeTrackId, true);
  assert.deepEqual(store.getState().favorites, [fakeTrackId]);
  store.removeServer(fn.id);
  assert.equal(store.getState().servers.some((s) => s.id === fn.id), false);
  assert.equal(store.getState().tracks.some((t) => t.id === fakeTrackId), false);
  assert.deepEqual(store.getState().favorites, []);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('secret box seals values and supports round-tripping', () => {
  const box = new SecretBox(null);
  const sealed = box.seal('中文 & secret');
  assert.equal(sealed.enc, false);
  assert.equal(box.open(sealed), '中文 & secret');
  assert.equal(box.open(null), '');
  assert.equal(box.seal(''), null);
  const fake = {
    isEncryptionAvailable: () => true,
    encryptString: (value) => Buffer.from('x' + value),
    decryptString: (buffer) => buffer.toString('utf8').slice(1),
  };
  const encrypted = new SecretBox(fake).seal('hello');
  assert.equal(encrypted.enc, true);
  assert.equal(new SecretBox(fake).open(encrypted), 'hello');
});
