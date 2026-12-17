import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { URL } from 'node:url';

function escapeXml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function encodeHref(relative) {
  return '/dav/' + relative.split('/').map((part) => encodeURIComponent(part)).join('/');
}

/**
 * A small standards-shaped WebDAV server (PROPFIND Depth: 1, GET/HEAD, Range)
 * backed by a local folder. Used only by tests; supports Basic auth so the
 * credential path in the client is exercised.
 */
export async function startWebDAVServer(rootDir, { username = 'aria', password = 'test-password' } = {}) {
  const root = path.resolve(rootDir);
  const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
  const server = http.createServer((req, res) => {
    try {
      if (req.headers.authorization !== authHeader) {
        res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Aria Test DAV"', 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Unauthorized');
        return;
      }
      const url = new URL(req.url, 'http://127.0.0.1');
      if (!url.pathname.startsWith('/dav/') && url.pathname !== '/dav') {
        res.writeHead(404); res.end('Not found'); return;
      }
      let relative = decodeURIComponent(url.pathname.replace(/^\/dav\/?/, ''));
      if (relative.endsWith('/')) relative = relative.slice(0, -1);
      const full = path.resolve(root, relative);
      if (full !== root && !full.startsWith(root + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
      if (!fs.existsSync(full)) { res.writeHead(404); res.end('Not found'); return; }
      const stat = fs.statSync(full);

      if (req.method === 'PROPFIND') {
        const depth = String(req.headers.depth ?? '1');
        const entries = [];
        const appendEntry = (hrefPath, itemPath, isDirectory) => {
          const s = fs.statSync(itemPath);
          const href = encodeHref(hrefPath) + (isDirectory && hrefPath ? '/' : '');
          entries.push(`<D:response><D:href>${escapeXml(href)}</D:href><D:propstat><D:prop>${isDirectory ? '<D:resourcetype><D:collection/></D:resourcetype><D:getcontentlength>0</D:getcontentlength>' : `<D:resourcetype/><D:getcontentlength>${s.size}</D:getcontentlength>`}<D:getlastmodified>${new Date(s.mtimeMs).toUTCString()}</D:getlastmodified></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`);
        };
        let requestRelative = relative;
        if (url.pathname.endsWith('/') && relative) requestRelative = relative;
        appendEntry(requestRelative, full, stat.isDirectory());
        if (stat.isDirectory() && depth !== '0') {
          for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
            const childRel = relative ? `${relative}/${entry.name}` : entry.name;
            appendEntry(childRel, path.join(full, entry.name), entry.isDirectory());
          }
        }
        const xml = `<?xml version="1.0" encoding="utf-8"?><D:multistatus xmlns:D="DAV:">${entries.join('')}</D:multistatus>`;
        res.writeHead(207, { 'Content-Type': 'application/xml; charset=utf-8', 'Content-Length': Buffer.byteLength(xml) });
        res.end(xml);
        return;
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (stat.isDirectory()) { res.writeHead(405); res.end('Directory listing not available over GET'); return; }
        let start = 0; let end = stat.size - 1;
        const range = req.headers.range;
        if (range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(range);
          if (!match) { res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); res.end(); return; }
          if (match[1] === '') { start = Math.max(0, stat.size - Number(match[2])); }
          else { start = Number(match[1]); if (match[2] !== '') end = Math.min(Number(match[2]), stat.size - 1); }
          if (start > end || start >= stat.size) { res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); res.end(); return; }
        }
        const status = range ? 206 : 200;
        const headers = { 'Content-Type': 'audio/' + path.extname(full).slice(1).toLowerCase(), 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Last-Modified': stat.mtime.toUTCString() };
        if (range) headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
        res.writeHead(status, headers);
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(full, { start, end }).pipe(res);
        return;
      }
      res.writeHead(405, { Allow: 'PROPFIND, GET, HEAD' }); res.end();
    } catch (error) {
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Test DAV server error: ' + error.message);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  return {
    server, port,
    url: `http://127.0.0.1:${port}/dav/`,
    username, password,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
