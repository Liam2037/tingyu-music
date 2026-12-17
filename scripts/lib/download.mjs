import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const TOOLCHAIN = path.join(ROOT, '.toolchain');
export const CACHE = path.join(ROOT, '.cache', 'downloads');

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '?';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

/**
 * Resumable download with retries. Returns the local path.
 * If expectedSize is given, a complete file with that exact size is accepted.
 */
export async function download(url, destination, { expectedSize, attempts = 8, log = true } = {}) {
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  if (fs.existsSync(destination)) {
    const size = fs.statSync(destination).size;
    if (expectedSize ? size === expectedSize : size > 0) {
      if (log) console.log(`[download] cached ${path.basename(destination)} (${formatBytes(size)})`);
      return destination;
    }
  }
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    let handle;
    try {
      const existing = fs.existsSync(destination) ? fs.statSync(destination).size : 0;
      const headers = { 'User-Agent': 'TingyuMusic-Builder/1.0' };
      if (existing > 0) headers.Range = `bytes=${existing}-`;
      const response = await fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(90_000) });
      if (existing > 0 && response.status === 200) {
        fs.rmSync(destination, { force: true });
      } else if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
      }
      if (!response.body) throw new Error(`Empty response for ${url}`);
      const contentLength = Number(response.headers.get('content-length') || 0);
      const total = existing > 0 && response.status === 206 ? existing + contentLength : contentLength;
      let received = existing > 0 && response.status === 206 ? existing : 0;
      const out = fs.createWriteStream(destination, { flags: received > 0 ? 'a' : 'w' });
      handle = out;
      const reader = response.body.getReader();
      let lastLog = Date.now();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!out.write(Buffer.from(value))) await new Promise((resolve) => out.once('drain', resolve));
        received += value.length;
        if (log && Date.now() - lastLog > 5000) {
          lastLog = Date.now();
          const pct = total ? ` ${((received / total) * 100).toFixed(1)}%` : '';
          console.log(`[download] ${path.basename(destination)} ${formatBytes(received)} / ${formatBytes(total)}${pct}`);
        }
      }
      await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
      handle = null;
      const size = fs.statSync(destination).size;
      if (expectedSize && size !== expectedSize) throw new Error(`Size mismatch: got ${size}, expected ${expectedSize}`);
      if (log) console.log(`[download] saved ${path.basename(destination)} (${formatBytes(size)})`);
      return destination;
    } catch (error) {
      lastError = error;
      if (handle && !handle.destroyed) handle.destroy();
      if (log) console.log(`[download] attempt ${attempt}/${attempts} failed for ${path.basename(destination)}: ${error.message}`);
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, Math.min(15_000, attempt * 1200)));
    }
  }
  throw new Error(`Download failed for ${url}: ${lastError?.message}`);
}

export async function fetchJson(url, { attempts = 6, headers = {} } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'TingyuMusic-Builder/1.0', ...headers },
        signal: AbortSignal.timeout(45_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, Math.min(10_000, attempt * 1000)));
    }
  }
  throw new Error(`Request failed for ${url}: ${lastError?.message}`);
}
