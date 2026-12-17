import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigStore } from '../../src/main/config-store.js';
import { SecretBox } from '../../src/main/secret-box.js';
import { Library } from '../../src/main/library.js';
import metadataFillModule from '../../src/main/metadata-fill.js';

const { MetadataFill, bestCandidate, isConfidentMatch, rankCandidate } = metadataFillModule;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

test('metadata matching prefers the same artist and duration, and rejects a different song', () => {
  const track = { title: '月亮代表我的心', artist: '鄧麗君', durationMs: 208000 };
  const good = { title: '月亮代表我的心', artist: '邓丽君', durationMs: 208813 };
  const other = { title: '月亮代表谁的心', artist: '陶喆', durationMs: 240000 };
  assert.ok(isConfidentMatch(track, rankCandidate(track, good)), 'traditional/simplified artist names are accepted when title and duration agree');
  assert.equal(bestCandidate(track, [other, good]).title, good.title);
  const sameTitleOtherArtist = { title: '月亮代表我的心', artist: '某歌手', durationMs: 270000 };
  assert.equal(bestCandidate({ ...track, durationMs: 0 }, [sameTitleOtherArtist]), null, 'a large duration mismatch with a different artist is not a confident match');
});

test('metadata fill fills missing covers and lyrics, falls back to LRCLIB/iTunes, and skips existing lyrics', { timeout: 30000 }, async () => {
  const dir = path.join(ROOT, '.testdata', `tests-metadata-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  fs.mkdirSync(dir, { recursive: true });
  const store = new ConfigStore(dir, new SecretBox(null));
  const server = store.upsertServer({ protocol: 'local', name: '本地测试', path: dir });
  const base = { serverId: server.id, source: 'local', filename: 'song.flac', album: '测试专辑', size: 1000, mtimeMs: 1000 };
  const tracks = [
    { ...base, id: 't_netease', path: '/missing-a.flac', title: '月亮代表我的心', artist: '邓丽君', durationMs: 208000, cover: false },
    { ...base, id: 't_lrclib', path: '/missing-b.flac', title: 'Some English Song', artist: 'Test Artist', durationMs: 200000, cover: true, coverExt: 'jpg' },
    { ...base, id: 't_itunes', path: '/missing-c.flac', title: 'Another Cover Song', artist: 'Cover Singer', durationMs: 240000, cover: false, lyricsSource: 'sidecar' },
    { ...base, id: 't_none', path: '/missing-d.flac', title: '完全不存在的歌曲 zzz', artist: '未知艺术家', durationMs: 0, cover: false },
  ];
  store.replaceServerTracks(server.id, tracks, { prune: true });
  const library = new Library(store);
  const requested = [];
  const fetchImpl = async (url) => {
    const parsed = new URL(url);
    requested.push(parsed);
    if (parsed.hostname === 'music.163.com' && parsed.pathname.includes('/cloudsearch')) {
      const query = parsed.searchParams.get('s') || '';
      if (query.includes('月亮代表我的心')) {
        return jsonResponse({ result: { songs: [
          { id: 111, name: '月亮代表谁的心', ar: [{ name: '陶喆' }], al: { name: '乐之路', picUrl: 'https://img.example.test/wrong.jpg' }, dt: 240000 },
          { id: 112, name: '月亮代表我的心', ar: [{ name: '邓丽君' }], al: { name: '甜蜜蜜', picUrl: 'http://img.example.test/cover.jpg' }, dt: 208000 },
        ] } });
      }
      return jsonResponse({ result: { songs: [] } });
    }
    if (parsed.hostname === 'music.163.com' && parsed.pathname.includes('/song/lyric')) {
      assert.equal(parsed.searchParams.get('id'), '112');
      return jsonResponse({ lrc: { lyric: '[00:01.00] 你问我爱你有多深' } });
    }
    if (parsed.hostname === 'img.example.test' && parsed.pathname.endsWith('cover.jpg')) {
      return new Response(Buffer.from('fake-jpeg-'.repeat(120)), { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }
    if (parsed.hostname === 'itunes.apple.com') {
      return jsonResponse({ results: [{ trackId: 9, trackName: 'Another Cover Song', artistName: 'Cover Singer', collectionName: 'Covers', trackTimeMillis: 240000, artworkUrl100: 'https://img.example.test/100x100bb.jpg' }] });
    }
    if (parsed.hostname === 'img.example.test' && /(?:100x100|600x600)bb/.test(parsed.pathname)) {
      return new Response(Buffer.from('itunes-cover-'.repeat(80)), { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }
    if (parsed.hostname === 'lrclib.net') {
      return jsonResponse([{ id: 5, trackName: 'Some English Song', artistName: 'Test Artist', duration: 200, syncedLyrics: '[00:05.00] Hello world', plainLyrics: 'Hello world' }]);
    }
    return new Response('not found', { status: 404 });
  };
  const fill = new MetadataFill(store, library, { fetchImpl });

  const before = fill.inspect();
  assert.equal(before.totalTracks, 4);
  assert.equal(before.missingCover, 3);
  assert.equal(before.missingLyrics, 3);
  assert.equal(before.candidates.length, 4);
  assert.equal(before.candidates[0].missingCover, true, 'cover gaps are sorted first');
  assert.equal(fill.inspect(server.id).totalTracks, 4, 'the gap list can be scoped to one newly added folder');
  assert.equal(fill.inspect('no-such-server').totalTracks, 0);

  const progress = [];
  const result = await fill.scan(before.candidates.map((candidate) => candidate.id), { onProgress: (event) => progress.push(event) });
  assert.equal(result.canceled, false);
  assert.equal(result.processed, 4);
  assert.equal(result.coverAdded, 2);
  assert.equal(result.lyricsAdded, 2);
  assert.equal(result.lyricsExisting, 0);
  assert.equal(result.coverNotFound, 1);
  assert.equal(result.lyricsNotFound, 1);
  assert.ok(progress.some((event) => event.phase === 'done'));

  const neteaseTrack = store.getTrack('t_netease');
  assert.equal(neteaseTrack.cover, true);
  assert.equal(neteaseTrack.coverSource, 'netease');
  assert.equal(neteaseTrack.lyricsSource, 'netease');
  assert.match(store.readLyrics('t_netease').content, /你问我爱你有多深/);
  assert.equal((await library.getLyrics('t_netease')).source, 'netease');
  assert.ok(fs.existsSync(store.coverPath(neteaseTrack)));

  const lrclibTrack = store.getTrack('t_lrclib');
  assert.equal(lrclibTrack.lyricsSource, 'lrclib');
  assert.match(store.readLyrics('t_lrclib').content, /Hello world/);

  const itunesTrack = store.getTrack('t_itunes');
  assert.equal(itunesTrack.cover, true);
  assert.equal(itunesTrack.coverSource, 'itunes');
  assert.equal(itunesTrack.lyricsSource, 'sidecar');
  assert.ok(requested.some((url) => url.hostname === 'itunes.apple.com'));
  assert.ok(requested.some((url) => url.hostname === 'img.example.test' && url.pathname.endsWith('/600x600bb.jpg')));

  const missingTrack = store.getTrack('t_none');
  assert.equal(missingTrack.cover, false);
  assert.equal(missingTrack.lyricsSource, undefined);

  const after = fill.inspect();
  assert.equal(after.missingCover, 1);
  assert.equal(after.missingLyrics, 1);
  assert.equal(result.remainingCover, 1);
  assert.equal(result.remainingLyrics, 1);

  // Failed online lookups stay in the list so a later scan can retry them.
  assert.equal(after.candidates[0].id, 't_none');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('missing cover count is not reduced by a failed scan, and cancel is reported', { timeout: 30000 }, async () => {
  const dir = path.join(ROOT, '.testdata', `tests-cancel-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  fs.mkdirSync(dir, { recursive: true });
  const store = new ConfigStore(dir, new SecretBox(null));
  const server = store.upsertServer({ protocol: 'local', name: '取消测试', path: dir });
  store.replaceServerTracks(server.id, [{ id: 'slow', serverId: server.id, source: 'local', path: '/slow.flac', filename: 'slow.flac', title: '慢歌', artist: '歌手', durationMs: 0, cover: false }], { prune: true });
  let calls = 0;
  const fetchImpl = async (_url, init) => {
    calls++;
    await new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
      setTimeout(resolve, 5000);
    });
    return jsonResponse({ result: { songs: [] } });
  };
  const fill = new MetadataFill(store, new Library(store), { fetchImpl });
  const promise = fill.scan(['slow']);
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(fill.isRunning(), true);
  await assert.rejects(() => fill.scan(['slow'], {}), /正在补全封面和歌词/);
  fill.cancel();
  const result = await promise;
  assert.equal(result.canceled, true);
  assert.equal(result.processed, 0);
  assert.ok(calls >= 1);
  assert.equal(fill.isRunning(), false);
  assert.equal(store.getTrack('slow').cover, false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a local album folder cover.jpg is picked up during the normal scan', { timeout: 30000 }, async () => {
  const dir = path.join(ROOT, '.testdata', `tests-localart-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const dataDir = path.join(dir, 'data');
  const musicDir = path.join(dir, 'music', '夜与海');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(musicDir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'tests', 'fixtures', 'library', '单曲', 'Aria - 夜与海 (Demo).flac'), path.join(musicDir, 'Aria - 夜与海 (Demo).flac'));
  fs.copyFileSync(path.join(ROOT, 'tests', 'fixtures', 'covers', 'cover-0.jpg'), path.join(musicDir, 'cover.jpg'));
  const store = new ConfigStore(dataDir, new SecretBox(null));
  const library = new Library(store);
  const server = store.upsertServer({ protocol: 'local', name: '本地封面测试', path: path.join(dir, 'music') });
  const result = await library.scanServer(server.id);
  assert.equal(result.total, 1);
  const track = store.getTracks()[0];
  assert.equal(track.cover, true, 'folder art gives the track a real cover even without an embedded picture');
  assert.equal(track.coverSource, 'folder');
  assert.ok(track.coverExt);
  assert.ok(fs.existsSync(store.coverPath(track)));
  const fill = new MetadataFill(store, library);
  assert.equal(fill.inspect().missingCover, 0);
  assert.equal(fill.inspect().missingLyrics, 1);
  await library.closeAll();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('QQ Music fallback fills an audiophile cover album that NetEase and iTunes miss', { timeout: 30000 }, async () => {
  const dir = path.join(ROOT, '.testdata', `tests-qq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  fs.mkdirSync(dir, { recursive: true });
  const store = new ConfigStore(dir, new SecretBox(null));
  const server = store.upsertServer({ protocol: 'local', name: 'QQ 补全测试', path: dir });
  store.replaceServerTracks(server.id, [{
    id: 't_qq', serverId: server.id, source: 'local', path: '/missing-qq.flac', filename: 'missing-qq.flac',
    title: '似是故人来', artist: '梅小琴', album: '奔流 [DSD]', durationMs: 281983, cover: false,
  }], { prune: true });
  const library = new Library(store);
  const fetchImpl = async (url) => {
    const parsed = new URL(url);
    if (parsed.hostname === 'music.163.com' || parsed.hostname === 'lrclib.net' || parsed.hostname === 'itunes.apple.com') {
      if (parsed.hostname === 'music.163.com') return jsonResponse({ result: { songs: [] } });
      return jsonResponse([]);
    }
    if (parsed.hostname === 'c.y.qq.com' && parsed.pathname.includes('/client_search_cp')) {
      return jsonResponse({ data: { song: { list: [{
        songmid: 'qq_song_1', songname: '似是故人来', singer: [{ name: '梅小琴' }],
        albumname: '奔流', albummid: 'qq_album_1', interval: 282,
      }, { songmid: 'qq_song_bad', songname: '似是故人来 (Demo)', singer: [{ name: '梅小琴' }], albumname: '其他', albummid: 'other', interval: 73 }] } } });
    }
    if (parsed.hostname === 'y.gtimg.cn' && parsed.pathname.includes('qq_album_1')) {
      return new Response(Buffer.from('fake-qq-cover-'.repeat(80)), { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }
    if (parsed.hostname === 'c.y.qq.com' && parsed.pathname.includes('fcg_query_lyric_new')) {
      assert.equal(parsed.searchParams.get('songmid'), 'qq_song_1');
      const body = { retcode: 0, lyric: '[00:01.00] 似是故人来\n[00:05.00] 梅小琴' };
      return new Response(`MusicJsonCallback(${JSON.stringify(body)})`, { status: 200, headers: { 'content-type': 'application/javascript' } });
    }
    return new Response('not found', { status: 404 });
  };
  const fill = new MetadataFill(store, library, { fetchImpl });
  const result = await fill.scan(['t_qq']);
  assert.equal(result.coverAdded, 1);
  assert.equal(result.lyricsAdded, 1);
  const track = store.getTrack('t_qq');
  assert.equal(track.coverSource, 'qq');
  assert.equal(track.lyricsSource, 'qq');
  assert.match(store.readLyrics('t_qq').content, /似是故人来/);
  assert.ok(fs.existsSync(store.coverPath(track)));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('cached online lyrics remain readable when the NAS lyric request is temporarily offline', async () => {
  const dir = path.join(ROOT, '.testdata', `tests-lyrics-fallback-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  fs.mkdirSync(dir, { recursive: true });
  const store = new ConfigStore(dir, new SecretBox(null));
  const server = store.upsertServer({ protocol: 'fnos', name: '离线测试', url: 'http://127.0.0.1:1', username: 'demo', password: 'demo-password' });
  store.replaceServerTracks(server.id, [{ id: 'fn_lyric_test', serverId: server.id, source: 'fnos', guid: 'guid-test', title: '歌词缓存测试', artist: '测试', path: '/x.flac', cover: false }], { prune: true });
  store.saveLyrics('fn_lyric_test', { content: '[00:01.00] 缓存的歌词', format: 'lrc', source: 'netease', offset: 0 });
  const library = new Library(store);
  library.getAdapter = async () => ({ getLyrics: async () => { throw new Error('NAS offline'); } });
  const payload = await library.getLyrics('fn_lyric_test');
  assert.equal(payload.source, 'netease');
  assert.match(payload.content, /缓存的歌词/);
  fs.rmSync(dir, { recursive: true, force: true });
});
