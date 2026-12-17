import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

import manifestModule from '../../src/main/update-manifest.js';
import updaterModule from '../../src/main/updater.js';

const {
  compareVersions, normalizeManifest, normalizeFeedUrl, createManifestSignature, verifyManifestSignature,
} = manifestModule;
const { Updater, installerFileName } = updaterModule;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TESTDATA = path.join(ROOT, '.testdata');

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function makeDir(t, label) {
  fs.mkdirSync(TESTDATA, { recursive: true });
  const dir = fs.mkdtempSync(path.join(TESTDATA, `updater-${label}-`));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ } });
  return dir;
}

async function startServer(t, handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  t.after(() => new Promise((resolve) => {
    try { server.closeAllConnections?.(); } catch { /* ignore */ }
    server.close(() => resolve());
  }));
  return { base: `http://127.0.0.1:${port}`, server };
}

function sendJson(res, value, status = 200) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  res.writeHead(status, {
    'content-type': typeof value === 'string' ? 'text/plain; charset=utf-8' : 'application/json',
    'content-length': Buffer.byteLength(text),
  });
  res.end(text);
}

function sendBytes(res, bytes, status = 200) {
  res.writeHead(status, { 'content-type': 'application/octet-stream', 'content-length': bytes.length });
  res.end(bytes);
}

function makeManifest(payload, overrides = {}) {
  return {
    schema: 1,
    version: '1.1.0',
    notes: '修复已知问题，提升稳定性。',
    publishedAt: '2026-12-20T02:00:00.000Z',
    url: 'Tingyu-Music-Setup-1.1.0.exe',
    sha256: sha256(payload),
    size: payload.length,
    ...overrides,
  };
}

function newUpdater(dir, overrides = {}) {
  return new Updater({
    currentVersion: '1.0.0',
    fetchImpl: (url, init) => fetch(url, init),
    updatesDir: dir,
    log: () => {},
    progressIntervalMs: 0,
    idleTimeoutMs: 5000,
    checkTimeoutMs: 3000,
    ...overrides,
  });
}

async function waitUntil(check, timeoutMs = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await check()) return true;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return false;
}

test('version comparison follows semver ordering and rejects malformed versions', () => {
  assert.ok(compareVersions('1.0.1', '1.0.0') > 0);
  assert.ok(compareVersions('1.1.0', '1.0.99') > 0);
  assert.ok(compareVersions('2.0.0', '1.99.99') > 0);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
  assert.equal(compareVersions('1.2.3+build.1', '1.2.3+build.2'), 0);
  assert.ok(compareVersions('1.0.0', '1.0.0-rc.1') > 0);
  assert.ok(compareVersions('1.0.0-rc.10', '1.0.0-rc.2') > 0);
  assert.ok(compareVersions('1.0.0-rc.1', '1.0.0-beta.11') > 0);
  assert.ok(compareVersions('1.0.0-1', '1.0.0-alpha') < 0);
  assert.ok(compareVersions('1.0.0-alpha', '1.0.0-alpha.1') < 0);
  assert.throws(() => compareVersions('1.0', '1.0.0'), /版本号/);
  assert.throws(() => compareVersions('01.2.3', '1.2.3'), /版本号/);
  assert.throws(() => compareVersions('1.2.3.x', '1.2.3'), /版本号/);
});

test('manifest validation resolves URLs and rejects unsafe or malformed fields', () => {
  const payload = crypto.randomBytes(256);
  const raw = makeManifest(payload, { sha256: sha256(payload).toUpperCase() });
  const normalized = normalizeManifest(raw, { manifestUrl: 'https://updates.example.com/tingyu/latest.json' });
  assert.equal(normalized.version, '1.1.0');
  assert.equal(normalized.url, 'https://updates.example.com/tingyu/Tingyu-Music-Setup-1.1.0.exe');
  assert.equal(normalized.sha256, sha256(payload));
  assert.equal(normalized.size, payload.length);
  assert.equal(normalized.notes, raw.notes);

  const httpLocal = normalizeManifest(makeManifest(payload), { manifestUrl: 'http://127.0.0.1:8080/latest.json' });
  assert.equal(httpLocal.url, 'http://127.0.0.1:8080/Tingyu-Music-Setup-1.1.0.exe');

  const bad = (patch, pattern) => assert.throws(
    () => normalizeManifest({ ...raw, ...patch }, { manifestUrl: 'https://updates.example.com/latest.json' }),
    pattern,
  );
  bad({ schema: 2 }, /不受支持/);
  bad({ version: 'banana' }, /版本号/);
  bad({ sha256: 'abc' }, /校验信息/);
  bad({ size: '123' }, /大小/);
  bad({ size: 0 }, /大小/);
  bad({ url: 'http://updates.example.com/x.exe' }, /HTTPS/);
  bad({ url: 'https://user:pass@updates.example.com/x.exe' }, /账号或密码/);
  bad({ url: 'https://updates.example.com/x.zip' }, /\.exe/);
  bad({ url: 'javascript:alert(1)' }, /HTTPS/);
  bad({ notes: 42 }, /更新说明/);
  bad({ notes: 'x'.repeat(4001) }, /过长/);
  bad({ publishedAt: 'not-a-date' }, /时间/);

  assert.equal(normalizeFeedUrl(''), '');
  assert.equal(normalizeFeedUrl('https://updates.example.com/latest.json'), 'https://updates.example.com/latest.json');
  assert.throws(() => normalizeFeedUrl('http://updates.example.com/latest.json'), /HTTPS/);
});

test('Ed25519 signatures cover the canonical manifest and reject tampering', () => {
  const payload = crypto.randomBytes(64);
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicBase64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const raw = makeManifest(payload);
  const signature = createManifestSignature(raw, privateKey);
  assert.equal(verifyManifestSignature({ ...raw, signature }, publicBase64), true);

  // Insertion order must not change the signed bytes.
  const reordered = {
    signature,
    size: raw.size,
    sha256: raw.sha256,
    url: raw.url,
    publishedAt: raw.publishedAt,
    notes: raw.notes,
    version: raw.version,
    schema: raw.schema,
  };
  const normalized = normalizeManifest(reordered, {
    manifestUrl: 'https://updates.example.com/latest.json',
    publicKey: publicBase64,
  });
  assert.equal(normalized.version, '1.1.0');

  assert.throws(
    () => normalizeManifest({ ...raw, signature, notes: 'tampered' }, { manifestUrl: 'https://updates.example.com/latest.json', publicKey: publicBase64 }),
    (error) => error.code === 'UPDATE_BAD_SIGNATURE',
  );
  assert.throws(
    () => normalizeManifest(raw, { manifestUrl: 'https://updates.example.com/latest.json', publicKey: publicBase64 }),
    (error) => error.code === 'UPDATE_BAD_SIGNATURE',
  );
  const other = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  assert.throws(
    () => normalizeManifest({ ...raw, signature }, { manifestUrl: 'https://updates.example.com/latest.json', publicKey: other }),
    (error) => error.code === 'UPDATE_BAD_SIGNATURE',
  );
  assert.throws(() => verifyManifestSignature({ ...raw, signature }, 'not-a-key'), /公钥/);
});

test('updater checks, persists notice state, downloads with hash verification and builds install env', async (t) => {
  const payload = crypto.randomBytes(300 * 1024);
  const manifest = makeManifest(payload, { notes: '<b>不是 HTML</b>\n第二行' });
  const requests = [];
  const { base } = await startServer(t, (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    requests.push(req.url);
    if (url.pathname === '/latest.json') return sendJson(res, manifest);
    if (url.pathname === '/Tingyu-Music-Setup-1.1.0.exe') return sendBytes(res, payload);
    return sendJson(res, 'missing', 404);
  });
  const dir = makeDir(t, 'flow');
  const states = [];
  const launched = [];
  const updater = newUpdater(dir, {
    feedUrl: `${base}/latest.json`,
    canAutoInstall: true,
    appExePath: 'C:\\Users\\测试\\AppData\\Local\\Programs\\Tingyu Music\\听屿音乐.exe',
    processId: 43210,
    launchInstaller: async (installerPath, context) => { launched.push({ installerPath, context }); },
  });
  updater.on('state', (state) => states.push(state));
  t.after(() => { try { updater._abortController?.abort(); } catch { /* ignore */ } });

  assert.equal(updater.getSnapshot().status, 'idle');
  assert.equal(updater.getSnapshot().configured, true);

  const checked = await updater.check({ reason: 'auto' });
  assert.equal(checked.status, 'available');
  assert.equal(checked.currentVersion, '1.0.0');
  assert.equal(checked.info.version, '1.1.0');
  assert.equal(checked.info.url, `${base}/Tingyu-Music-Setup-1.1.0.exe`);
  assert.equal(checked.notify, true);
  assert.ok(requests.some((value) => value.startsWith('/latest.json?_ts=')), 'the manifest request bypasses stale caches');

  // Acknowledging persists across a fresh Updater instance for the same profile.
  assert.equal(updater.acknowledgeNotice().notify, false);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
  assert.equal(saved.notifiedVersion, '1.1.0');
  const reloaded = newUpdater(dir, { feedUrl: `${base}/latest.json` });
  const rechecked = await reloaded.check({ reason: 'auto' });
  assert.equal(rechecked.status, 'available');
  assert.equal(rechecked.notify, false, 'the same release does not prompt again on next launch');

  const started = updater.download();
  assert.equal(started.status, 'downloading');
  const finished = await updater.waitForDownload();
  assert.equal(finished.status, 'ready');
  assert.equal(finished.progress, null);
  assert.equal(finished.error, null);
  assert.ok(states.some((state) => state.status === 'downloading'), 'progress phases are pushed to listeners');
  assert.ok(states.some((state) => state.status === 'ready'));
  const installerPath = updater.getInstallerPath('1.1.0');
  assert.equal(path.basename(installerPath), 'Tingyu-Music-Setup-1.1.0.exe');
  assert.equal(installerPath, path.join(dir, 'Tingyu-Music-Setup-1.1.0.exe'));
  assert.deepEqual(fs.readFileSync(installerPath), payload);
  assert.equal(fs.existsSync(`${installerPath}.part`), false);

  const installed = await updater.install();
  assert.equal(installed.status, 'installing');
  assert.equal(launched.length, 1);
  assert.equal(launched[0].installerPath, installerPath);
  assert.equal(launched[0].context.env.TINGYU_UPDATE_WAIT_PID, '43210');
  assert.equal(launched[0].context.env.TINGYU_UPDATE_RESTART_EXE, 'C:\\Users\\测试\\AppData\\Local\\Programs\\Tingyu Music\\听屿音乐.exe');
  assert.equal(launched[0].context.info.version, '1.1.0');
  assert.equal(updater.getManualDownloadUrl(), `${base}/Tingyu-Music-Setup-1.1.0.exe`);

  assert.equal(installerFileName('1.2.3-rc.1'), 'Tingyu-Music-Setup-1.2.3-rc.1.exe');
});

test('a corrupted download fails verification, leaves no partial file, and retry succeeds', async (t) => {
  const good = crypto.randomBytes(220 * 1024);
  const bad = crypto.randomBytes(good.length);
  const manifest = makeManifest(good);
  let hits = 0;
  const { base } = await startServer(t, (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/latest.json') return sendJson(res, manifest);
    if (url.pathname === '/Tingyu-Music-Setup-1.1.0.exe') {
      hits++;
      return sendBytes(res, hits === 1 ? bad : good);
    }
    return sendJson(res, 'missing', 404);
  });
  const dir = makeDir(t, 'retry');
  const updater = newUpdater(dir, { feedUrl: `${base}/latest.json` });
  await updater.check();

  updater.download();
  const failed = await updater.waitForDownload();
  assert.equal(failed.status, 'error');
  assert.equal(failed.error.context, 'download');
  assert.match(failed.error.message, /校验失败/);
  assert.equal(failed.info.version, '1.1.0');
  assert.equal(failed.progress, null);
  assert.equal(fs.existsSync(updater.getInstallerPath('1.1.0')), false);
  assert.equal(fs.existsSync(`${updater.getInstallerPath('1.1.0')}.part`), false);

  // Error -> retry downloads again from the same manifest.
  updater.download();
  const retried = await updater.waitForDownload();
  assert.equal(retried.status, 'ready');
  assert.equal(hits, 2);
  assert.deepEqual(fs.readFileSync(updater.getInstallerPath('1.1.0')), good);
});

test('up-to-date, older, missing and malformed manifests produce the right states', async (t) => {
  const payload = crypto.randomBytes(512);
  const { base } = await startServer(t, (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/same.json') return sendJson(res, makeManifest(payload, { version: '1.0.0' }));
    if (url.pathname === '/old.json') return sendJson(res, makeManifest(payload, { version: '0.9.9' }));
    if (url.pathname === '/redirect.json') {
      res.writeHead(302, { location: '/same.json' });
      return res.end();
    }
    if (url.pathname === '/insecure.json') {
      res.writeHead(302, { location: 'http://updates.example.com/latest.json' });
      return res.end();
    }
    if (url.pathname === '/missing.json') return sendJson(res, 'missing', 404);
    if (url.pathname === '/bad.json') return sendJson(res, 'this is not json');
    if (url.pathname === '/wrong-schema.json') return sendJson(res, makeManifest(payload, { schema: 2 }));
    return sendJson(res, 'missing', 404);
  });
  const dir = makeDir(t, 'states');
  const upstream = (name, extra = {}) => newUpdater(path.join(dir, name.replace(/\W/g, '')), { feedUrl: `${base}/${name}`, ...extra });

  const same = await upstream('same.json').check();
  assert.equal(same.status, 'up-to-date');
  assert.equal(same.latestVersion, '1.0.0');
  assert.equal(same.notify, false);

  const old = await upstream('old.json').check();
  assert.equal(old.status, 'up-to-date');
  assert.equal(old.info, null, 'older versions are never offered as an update');

  const redirected = await upstream('redirect.json').check();
  assert.equal(redirected.status, 'up-to-date', 'a same-host redirect is followed after validation');

  const insecure = await upstream('insecure.json').check();
  assert.equal(insecure.status, 'error');
  assert.equal(insecure.error.context, 'check');
  assert.equal(insecure.error.code, 'UPDATE_INSECURE_URL');
  assert.match(insecure.error.message, /HTTPS/);

  const missing = await upstream('missing.json').check();
  assert.equal(missing.status, 'error');
  assert.match(missing.error.message, /HTTP 404/);

  const malformed = await upstream('bad.json').check();
  assert.equal(malformed.status, 'error');
  assert.equal(malformed.error.code, 'UPDATE_MANIFEST_INVALID');

  const schema = await upstream('wrong-schema.json').check();
  assert.equal(schema.status, 'error');
  assert.equal(schema.error.code, 'UPDATE_MANIFEST_SCHEMA');

  const unconfigured = await newUpdater(path.join(dir, 'unconfigured'), { feedUrl: '' }).check();
  assert.equal(unconfigured.status, 'error');
  assert.equal(unconfigured.error.code, 'UPDATE_NOT_CONFIGURED');
  assert.equal(unconfigured.configured, false);
});

test('a follow-up release prompts again while a bad signature blocks the manifest', async (t) => {
  const payload = crypto.randomBytes(128);
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicBase64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  let current = makeManifest(payload, { version: '1.1.0' });
  current.signature = createManifestSignature(current, privateKey);
  let failFeed = false;
  const { base } = await startServer(t, (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/latest.json') return failFeed ? sendJson(res, 'nope', 500) : sendJson(res, current);
    if (url.pathname === '/tampered.json') return sendJson(res, { ...current, notes: '被篡改的说明' });
    return sendJson(res, 'missing', 404);
  });
  const dir = makeDir(t, 'signed');
  const updater = newUpdater(dir, { feedUrl: `${base}/latest.json`, publicKey: publicBase64 });
  const first = await updater.check();
  assert.equal(first.status, 'available');
  assert.equal(first.notify, true);
  updater.acknowledgeNotice();

  current = makeManifest(payload, { version: '1.2.0' });
  current.signature = createManifestSignature(current, privateKey);
  // The periodic automatic check must notice a newer release even while the
  // previous (dismissed) offer is still the visible state.
  const second = await updater.check({ reason: 'auto' });
  assert.equal(second.status, 'available');
  assert.equal(second.info.version, '1.2.0');
  assert.equal(second.notify, true, 'a newer release prompts even after the previous one was dismissed');

  // A failed background refresh keeps the current offer instead of replacing
  // it with an error state.
  failFeed = true;
  const kept = await updater.check({ reason: 'auto' });
  assert.equal(kept.status, 'available');
  assert.equal(kept.info.version, '1.2.0');
  assert.equal(kept.notify, true);
  failFeed = false;
  updater.acknowledgeNotice();

  // The acknowledgement persists per version across launches.
  const later = newUpdater(dir, { feedUrl: `${base}/latest.json`, publicKey: publicBase64 });
  const relaunched = await later.check({ reason: 'auto' });
  assert.equal(relaunched.status, 'available');
  assert.equal(relaunched.info.version, '1.2.0');
  assert.equal(relaunched.notify, false);

  const tampered = newUpdater(path.join(dir, 'tampered'), { feedUrl: `${base}/tampered.json`, publicKey: publicBase64 });
  const blocked = await tampered.check();
  assert.equal(blocked.status, 'error');
  assert.equal(blocked.error.code, 'UPDATE_BAD_SIGNATURE');
  assert.equal(blocked.info, null);

  const invalidKey = newUpdater(path.join(dir, 'badkey'), { feedUrl: `${base}/latest.json`, publicKey: 'AAAA' });
  const invalid = await invalidKey.check();
  assert.equal(invalid.status, 'error');
  assert.equal(invalid.configured, false);
  assert.match(invalid.error.message, /公钥/);
});

test('cancelling a slow download returns to available and removes the partial file', async (t) => {
  const total = 64 * 32 * 1024;
  const chunk = crypto.randomBytes(32 * 1024);
  const payloadHash = (() => {
    const hash = crypto.createHash('sha256');
    for (let i = 0; i < 64; i++) hash.update(chunk);
    return hash.digest('hex');
  })();
  const manifest = makeManifest(chunk, { sha256: payloadHash, size: total });
  const { base } = await startServer(t, (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/latest.json') return sendJson(res, manifest);
    if (url.pathname === '/Tingyu-Music-Setup-1.1.0.exe') {
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': total });
      res.on('error', () => {});
      let sent = 0;
      const timer = setInterval(() => {
        if (res.destroyed || sent >= 64) { clearInterval(timer); if (!res.writableEnded) res.end(); return; }
        sent++;
        res.write(chunk);
      }, 20);
      res.on('close', () => clearInterval(timer));
      return;
    }
    return sendJson(res, 'missing', 404);
  });
  const dir = makeDir(t, 'cancel');
  const updater = newUpdater(dir, { feedUrl: `${base}/latest.json`, idleTimeoutMs: 5000 });
  await updater.check();
  updater.download();
  const progressed = await waitUntil(() => {
    const snap = updater.getSnapshot();
    return snap.status === 'downloading' && (snap.progress?.transferred || 0) > 0;
  });
  assert.equal(progressed, true, 'download made progress before cancel');
  const cancelled = await updater.cancelDownload();
  assert.equal(cancelled.status, 'available');
  assert.equal(cancelled.info.version, '1.1.0');
  assert.equal(cancelled.progress, null);
  assert.equal(fs.existsSync(updater.getInstallerPath('1.1.0')), false);
  assert.equal(fs.existsSync(`${updater.getInstallerPath('1.1.0')}.part`), false);

  // Nothing is left running that could later flip the state back to ready.
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(updater.getSnapshot().status, 'available');
});

test('updates cannot be installed from a portable/dev build or before a download is ready', async (t) => {
  const payload = crypto.randomBytes(128);
  const { base } = await startServer(t, (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/latest.json') return sendJson(res, makeManifest(payload));
    if (url.pathname === '/Tingyu-Music-Setup-1.1.0.exe') return sendBytes(res, payload);
    return sendJson(res, 'missing', 404);
  });
  const dir = makeDir(t, 'portable');
  const updater = newUpdater(dir, { feedUrl: `${base}/latest.json`, canAutoInstall: false });
  await assert.rejects(() => updater.install(), (error) => error.code === 'UPDATE_NOT_READY');
  await updater.check();
  updater.download();
  await updater.waitForDownload();
  assert.equal(updater.getSnapshot().status, 'ready');
  assert.equal(updater.getSnapshot().canAutoInstall, false);
  await assert.rejects(() => updater.install(), (error) => error.code === 'UPDATE_NOT_INSTALLABLE');
  assert.equal(updater.getSnapshot().status, 'ready', 'a refusal does not consume the ready installer');
});

test('release tooling builds checksummed manifests signed with the generated Ed25519 key', async (t) => {
  const dir = makeDir(t, 'tooling');
  const keysDir = path.join(dir, 'keys');
  const { generateKeyPairFiles } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'update-keygen.mjs')).href);
  const generated = generateKeyPairFiles({ outDir: keysDir });
  assert.equal(generated.publicBase64.length > 40, true);
  const privateKey = fs.readFileSync(path.join(keysDir, 'tingyu-update-private.pem'), 'utf8');
  const publicBase64 = fs.readFileSync(path.join(keysDir, 'tingyu-update-public.txt'), 'utf8').trim();
  assert.throws(() => generateKeyPairFiles({ outDir: keysDir }), /密钥文件已存在/, 'existing keys are not silently overwritten');

  const installer = path.join(dir, 'Tingyu-Music-Setup-2.3.4.exe');
  const payload = crypto.randomBytes(4096);
  fs.writeFileSync(installer, payload);
  const { buildManifest } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'make-update-manifest.mjs')).href);
  const manifest = await buildManifest({
    installerPath: installer,
    version: '2.3.4',
    notes: '支持在线更新。\n修复若干问题。',
    publishedAt: '2026-12-20T03:04:05.000Z',
    privateKey,
  });
  assert.equal(manifest.schema, 1);
  assert.equal(manifest.version, '2.3.4');
  assert.equal(manifest.sha256, sha256(payload));
  assert.equal(manifest.size, payload.length);
  assert.equal(manifest.url, 'Tingyu-Music-Setup-2.3.4.exe');
  assert.equal(typeof manifest.signature, 'string');

  const normalized = normalizeManifest(manifest, { manifestUrl: 'https://dl.example.com/tingyu/latest.json', publicKey: publicBase64 });
  assert.equal(normalized.url, 'https://dl.example.com/tingyu/Tingyu-Music-Setup-2.3.4.exe');
  assert.throws(
    () => normalizeManifest({ ...manifest, notes: 'changed' }, { manifestUrl: 'https://dl.example.com/tingyu/latest.json', publicKey: publicBase64 }),
    (error) => error.code === 'UPDATE_BAD_SIGNATURE',
  );
});
