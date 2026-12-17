import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { URL } from 'node:url';

function hashPassword(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { body += chunk; if (body.length > 2e6) reject(new Error('body too large')); });
    req.on('end', () => { try { resolve(body ? JSON.parse(body) : {}); } catch (error) { reject(error); } });
    req.on('error', reject);
  });
}

/**
 * Minimal fnOS music API mock based on the public API used by the fnOS Music
 * app/third-party clients. It serves real FLAC bytes from the fixture library,
 * includes a 302 hop and Range support so the player proxy can be tested.
 */
export async function startFnOSMock({ username = 'aria', password = 'fnos-secret', fixtureRoot, files }) {
  const tokens = new Set();
  const loginAttempts = [];
  let expireNextStream = false;
  const trackDefs = files.map((entry, index) => {
    const stat = fs.statSync(entry.file);
    const base = path.basename(entry.file);
    return {
      guid: `mock-guid-${index + 1}`,
      title: entry.title, coverId: entry.coverId ?? null, year: entry.year ?? 2024,
      discNo: 1, trackNo: index + 1, duration: entry.durationMs, isCue: false,
      createdAt: 1720000000000 + index, updatedAt: 1720000000000 + index,
      album: { guid: `album-${entry.album}`, name: entry.album, coverId: entry.coverId ?? null, releaseDate: entry.year ?? 2024, trackCount: 2 },
      artists: [{ guid: `artist-${entry.artist}`, name: entry.artist }],
      isFavorite: false, hasLyric: false,
      audioSpec: { bitDepth: entry.bitDepth ?? 24, sampleRate: entry.sampleRate ?? 96000, channel: 2, bitrate: entry.bitrate ?? 2400000, codec: entry.codec ?? 'flac', format: entry.format ?? 'flac', duration: entry.durationMs, size: stat.size, path: `/vol1/1000/music/${entry.album}/${base}` },
      isAudioFileDeleted: false, __file: entry.file, __cover: entry.coverFile || null,
    };
  });
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      const sendJson = (status, payload, headers = {}) => {
        const body = JSON.stringify(payload);
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), ...headers });
        res.end(body);
      };
      const token = String(req.headers.cookie || '').match(/music-token=([^;]+)/)?.[1] || '';
      const requireAuth = () => {
        if (!token || !tokens.has(token)) {
          sendJson(401, { code: 99999, msg: 'INVALID TOKEN', data: null });
          return false;
        }
        return true;
      };
      if (url.pathname === '/music/api/v1/user/password-login' && req.method === 'POST') {
        const body = await readJson(req);
        loginAttempts.push({ username: body.username, deviceId: body.deviceId });
        if (body.username !== username || body.password !== hashPassword(password)) {
          sendJson(200, { code: 120001, msg: 'Invalid username or password', data: null });
          return;
        }
        const newToken = 'mocktoken-' + crypto.randomBytes(10).toString('hex');
        tokens.add(newToken);
        sendJson(200, { code: 0, msg: '', data: { userToken: newToken, user: { name: username, guid: 'user-1', role: 'admin' } } });
        return;
      }
      if (url.pathname === '/music/api/v1/track/list' && req.method === 'GET') {
        if (!requireAuth()) return;
        const page = Number(url.searchParams.get('page') || 1);
        const size = Number(url.searchParams.get('size') || 50);
        // Deliberately clamp page size to exercise the client's total-based pagination.
        const effective = Math.min(size, 1);
        const start = (page - 1) * effective;
        const list = trackDefs.slice(start, start + effective).map(({ __file, __cover, ...track }) => track);
        sendJson(200, { code: 0, msg: '', data: { list, total: trackDefs.length, sort: '' } });
        return;
      }
      if (url.pathname === '/music/api/v1/static/cover' && req.method === 'GET') {
        if (!requireAuth()) return;
        const coverId = url.searchParams.get('coverId');
        const def = trackDefs.find((track) => track.coverId === coverId && track.__cover);
        if (!def) { sendJson(200, { code: 0, msg: '', data: null }); return; }
        const data = fs.readFileSync(def.__cover);
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': data.length });
        res.end(data);
        return;
      }
      if (url.pathname === '/music/api/v1/track/stream' && req.method === 'GET') {
        if (!requireAuth()) return;
        const guid = url.searchParams.get('guid') || '';
        const def = trackDefs.find((track) => track.guid === guid);
        if (!def) { sendJson(404, { code: 404, msg: 'track not found', data: null }); return; }
        if (expireNextStream) {
          expireNextStream = false;
          tokens.delete(token);
          sendJson(401, { code: 99999, msg: 'INVALID TOKEN', data: null });
          return;
        }
        res.writeHead(302, { Location: `/cdn-audio/${encodeURIComponent(guid)}` });
        res.end();
        return;
      }
      if (url.pathname.startsWith('/cdn-audio/') && req.method === 'GET') {
        // Same-origin redirect target: it still expects the auth cookie.
        if (!requireAuth()) return;
        const guid = decodeURIComponent(url.pathname.slice('/cdn-audio/'.length));
        const def = trackDefs.find((track) => track.guid === guid);
        if (!def) { res.writeHead(404); res.end(); return; }
        const stat = fs.statSync(def.__file);
        let start = 0; let end = stat.size - 1;
        const range = req.headers.range;
        if (range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(range);
          if (!match) { res.writeHead(416); res.end(); return; }
          if (match[1] !== '') start = Number(match[1]);
          if (match[2] !== '') end = Math.min(Number(match[2]), stat.size - 1);
        }
        const status = range ? 206 : 200;
        const headers = { 'Content-Type': 'audio/flac', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 };
        if (range) headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
        res.writeHead(status, headers);
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(def.__file, { start, end }).pipe(res);
        return;
      }
      sendJson(404, { code: 404, msg: 'not found', data: null });
    } catch (error) {
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: 500, msg: error.message, data: null }));
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    server, port: server.address().port, url: `http://127.0.0.1:${server.address().port}`,
    username, password, tokens, loginAttempts, trackDefs,
    expireNextStream() { expireNextStream = true; },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
