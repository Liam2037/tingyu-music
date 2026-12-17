'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { URL } = require('node:url');
const { spawn } = require('node:child_process');

function contentTypeFor(track) {
  const ext = String(track.format || track.filename?.split('.').pop() || '').toLowerCase();
  if (ext === 'flac') return 'audio/flac';
  if (ext === 'wav' || ext === 'wave') return 'audio/wav';
  if (ext === 'aiff' || ext === 'aif' || ext === 'aifc') return 'audio/aiff';
  if (['m4a', 'mp4', 'm4b', 'alac'].includes(ext)) return 'audio/mp4';
  if (ext === 'mp3') return 'audio/mpeg';
  if (ext === 'ogg' || ext === 'oga') return 'audio/ogg';
  if (ext === 'opus') return 'audio/ogg';
  if (ext === 'ape') return 'audio/x-ape';
  if (ext === 'wv' || ext === 'wavpack') return 'audio/x-wavpack';
  if (ext === 'dsf') return 'audio/x-dsf';
  if (ext === 'dff') return 'audio/x-dff';
  if (ext === 'aac') return 'audio/aac';
  if (ext === 'wma') return 'audio/x-ms-wma';
  return 'application/octet-stream';
}

function parseRange(header, total) {
  if (!header || !total || total <= 0) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!match) return { invalid: true };
  let start;
  let end;
  if (match[1] === '' && match[2] !== '') {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? total - 1 : Number(match[2]);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start < 0 || start >= total) return { invalid: true };
  return { start, end: Math.min(end, total - 1) };
}

function transcodedName(track) {
  const bits = track.dsd || (Number(track.bitDepth) || 0) > 16 ? 24 : 16;
  const rate = track.dsd || (Number(track.sampleRate) || 0) > 96000
    ? 96000
    : (Number(track.sampleRate) >= 8000 ? Number(track.sampleRate) : (bits === 24 ? 96000 : 48000));
  return { rate, bits };
}

function wavHeader(dataBytes, rate, bits, channels = 2) {
  const bytesPerSample = bits / 8;
  const blockAlign = channels * bytesPerSample;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(Math.min(0xffffffff, 36 + dataBytes), 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * blockAlign, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bits, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataBytes, 40);
  return header;
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Loopback-only HTTP proxy for the desktop renderer's <audio> element.
 *
 *  • Raw route: streams the original bytes (with HTTP Range) from SMB/WebDAV/
 *    fnOS/local storage via the private adapter. Credentials never leave main.
 *  • Transcode route: formats Chromium cannot decode are first decoded by the
 *    bundled FFmpeg into a cached 16/24-bit FLAC file. The finished file is then
 *    served with normal Range support, so seeking, duration and gapless HTML
 *    audio work exactly like a local file. FLAC itself is lossless, so nothing
 *    is lost relative to the decoded PCM.
 */
class MediaServer {
  constructor(library, { ffmpegPath = null, cacheDir = null } = {}) {
    this.library = library;
    this.ffmpegPath = ffmpegPath;
    this.cacheDir = cacheDir || path.join(os.tmpdir(), 'aria-music-transcode');
    this.token = crypto.randomBytes(24).toString('hex');
    this.server = null;
    this.port = 0;
    this.jobs = new Map();
    this.wavJobs = new Map();
  }

  async start() {
    if (this.server) return;
    try { fs.mkdirSync(this.cacheDir, { recursive: true }); } catch { /* best effort */ }
    this._pruneCache();
    this.server = http.createServer((req, res) => this.handle(req, res));
    await new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(0, '127.0.0.1', () => {
        this.server.removeListener('error', reject);
        this.port = this.server.address().port;
        resolve();
      });
    });
  }

  urlFor(trackId) {
    return `http://127.0.0.1:${this.port}/stream/${this.token}/${encodeURIComponent(trackId)}`;
  }

  transcodeUrlFor(trackId) {
    const url = new URL(this.urlFor(trackId));
    url.searchParams.set('encode', '1');
    return url.toString();
  }

  rawUrlFor(trackId) {
    return `http://127.0.0.1:${this.port}/raw/${this.token}/${encodeURIComponent(trackId)}`;
  }

  async handle(req, res) {
    try {
      const url = new URL(req.url, `http://127.0.0.1:${this.port}`);
      const rawPrefix = `/raw/${this.token}/`;
      const streamPrefix = `/stream/${this.token}/`;
      const isRaw = url.pathname.startsWith(rawPrefix);
      const isStream = url.pathname.startsWith(streamPrefix);
      if (!isRaw && !isStream) { res.writeHead(403); res.end('Forbidden'); return; }
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405, { Allow: 'GET, HEAD' }); res.end('Method Not Allowed'); return;
      }
      const trackId = decodeURIComponent(url.pathname.slice((isRaw ? rawPrefix : streamPrefix).length));
      const track = this.library.store.getTrack(trackId);
      if (!track) { res.writeHead(404); res.end('Not found'); return; }
      if (isStream && url.searchParams.get('encode') === '1') {
        if (!this.ffmpegPath) { res.writeHead(503); res.end('Transcoder unavailable'); return; }
        if (process.env.ARIA_DEBUG) console.error('[encode-request]', track.id, req.method, req.headers.range || 'no-range');
        let job;
        try { job = await this.ensureTranscoded(track); }
        catch (error) {
          if (process.env.ARIA_DEBUG) console.error('[transcode] failed:', error.message);
          res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('无法解码此音频文件'); return;
        }
        if (job.type === 'wav') await this.serveProgressiveWav(req, res, job);
        else await this.serveFile(req, res, job.path, { transcoded: true });
        return;
      }
      await this.serveRaw(req, res, track);
    } catch (error) {
      if (process.env.ARIA_DEBUG) console.error('[media-server]', error);
      try {
        if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Stream error');
      } catch { /* ignore */ }
    }
  }

  _rangeFor(req, res, total) {
    const rangeHeader = req.headers.range;
    if (!rangeHeader || !total) return { start: 0, end: total ? total - 1 : Infinity, status: 200 };
    const parsed = parseRange(rangeHeader, total);
    if (!parsed || parsed.invalid) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` }); res.end();
      return null;
    }
    return { ...parsed, status: 206 };
  }

  _headersFor(track, total, range, extra = {}) {
    const headers = {
      'Content-Type': extra.contentType || contentTypeFor(track),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Content-Disposition': 'inline',
      ...extra.headers,
    };
    if (total) {
      headers['Content-Length'] = range.end - range.start + 1;
      if (range.status === 206) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${total}`;
    }
    return headers;
  }

  async serveRaw(req, res, track) {
    const trackId = track.id;
    const total = this.library.getTrackSize(trackId);
    const range = this._rangeFor(req, res, total);
    if (!range) return;
    const headers = this._headersFor(track, total, range);
    if (!total) headers['Transfer-Encoding'] = 'chunked';
    res.writeHead(range.status, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    let stream;
    try {
      stream = await this.library.openTrackStream(trackId, { start: range.start, end: range.end });
    } catch (error) {
      res.destroy(error instanceof Error ? error : new Error('stream open failed'));
      return;
    }
    stream.on('error', () => { if (!res.destroyed) res.destroy(); });
    res.on('close', () => { if (!stream.destroyed) stream.destroy(); });
    stream.pipe(res);
  }

  async serveFile(req, res, filePath, { transcoded = false } = {}) {
    const stat = await fsp.stat(filePath);
    const total = stat.size;
    const range = this._rangeFor(req, res, total);
    if (!range) return;
    const track = { format: transcoded ? 'flac' : 'bin' };
    const headers = this._headersFor(track, total, range, {
      contentType: transcoded ? 'audio/flac' : 'application/octet-stream',
      headers: transcoded ? { 'X-Aria-Transcoded': '1' } : {},
    });
    res.writeHead(range.status, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    const stream = fs.createReadStream(filePath, { start: range.start, end: range.end });
    stream.on('error', () => { if (!res.destroyed) res.destroy(); });
    res.on('close', () => { if (!stream.destroyed) stream.destroy(); });
    stream.pipe(res);
  }

  ensureTranscoded(track) {
    const { rate, bits } = transcodedName(track);
    // Progressive path: a normal lossless PCM WAV file has a predictable final
    // length (using the metadata duration). We write its 44-byte header first
    // and let FFmpeg append raw PCM while the browser already starts playing.
    // Typical DSD tracks used to wait 2–7 seconds for the whole transcode;
    // now the first sound arrives as soon as the first PCM frames are ready.
    const durationMs = Number(track.durationMs) || 0;
    const dataBytes = durationMs > 0 ? Math.round((durationMs / 1000) * rate * 2 * (bits / 8)) : 0;
    if (durationMs > 0 && dataBytes > 0 && 44 + dataBytes <= 0xffffffff) {
      return this._ensureProgressiveWav(track, rate, bits, dataBytes);
    }
    // Unknown-duration sources fall back to the historical FLAC-cache path.
    const key = crypto.createHash('sha1').update(`${track.id}|${track.size || 0}|${track.mtimeMs || 0}|${rate}|${bits}|v2`).digest('hex');
    const output = path.join(this.cacheDir, `${key}.flac`);
    const existing = (() => { try { return fs.statSync(output); } catch { return null; } })();
    if (existing && existing.size > 44) {
      try { const now = new Date(); fs.utimesSync(output, now, now); } catch { /* ignore */ }
      return Promise.resolve({ type: 'flac', path: output, totalSize: existing.size, complete: true });
    }
    if (this.jobs.has(output)) return this.jobs.get(output);
    const job = this._runFfmpeg(track, output, rate, bits)
      .then((resultPath) => ({ type: 'flac', path: resultPath, totalSize: fs.statSync(resultPath).size, complete: true }));
    this.jobs.set(output, job);
    return job.finally(() => { this.jobs.delete(output); setImmediate(() => this._pruneCache()); });
  }

  _ensureProgressiveWav(track, rate, bits, dataBytes) {
    const key = crypto.createHash('sha1').update(`${track.id}|${track.size || 0}|${track.mtimeMs || 0}|${rate}|${bits}|wav-v1`).digest('hex');
    const output = path.join(this.cacheDir, `${key}.wav`);
    const totalSize = 44 + dataBytes;
    const existing = (() => { try { return fs.statSync(output); } catch { return null; } })();
    if (existing && existing.size === totalSize) {
      try { const now = new Date(); fs.utimesSync(output, now, now); } catch { /* ignore */ }
      let cachedJob = this.wavJobs.get(output);
      if (!cachedJob) {
        cachedJob = { type: 'wav', path: output, totalSize, complete: true, done: Promise.resolve(), error: null, readFd: null, activeRequests: 0, rate, bits, bytesPerSec: rate * 2 * (bits / 8), track };
        this.wavJobs.set(output, cachedJob);
      }
      return Promise.resolve(cachedJob);
    }
    if (existing) { try { fs.rmSync(output, { force: true }); } catch { /* retry below */ } }
    if (this.wavJobs.has(output)) return Promise.resolve(this.wavJobs.get(output));
    const job = this._startProgressiveWav(track, output, rate, bits, dataBytes, totalSize);
    this.wavJobs.set(output, job);
    job.done.finally(() => { if (job.error) this.wavJobs.delete(output); }).catch(() => {});
    return Promise.resolve(job);
  }

  _startProgressiveWav(track, output, rate, bits, dataBytes, totalSize) {
    const tempErr = output + '.' + crypto.randomBytes(4).toString('hex') + '.log';
    const job = { type: 'wav', path: output, totalSize, dataBytes, complete: false, error: null, done: null, readFd: null, rate, bits, bytesPerSec: rate * 2 * (bits / 8), track };
    fs.mkdirSync(this.cacheDir, { recursive: true });
    let outFd = null;
    let errFd = null;
    try {
      outFd = fs.openSync(output, 'w');
      // No explicit position: advance the descriptor to byte 44 so the child
      // (which inherits a duplicate of this handle) appends PCM right after
      // the header instead of overwriting it.
      fs.writeSync(outFd, wavHeader(dataBytes, rate, bits, 2));
      errFd = fs.openSync(tempErr, 'w');
    } catch (error) {
      if (outFd !== null) try { fs.closeSync(outFd); } catch { /* ignore */ }
      if (errFd !== null) try { fs.closeSync(errFd); } catch { /* ignore */ }
      job.error = error;
      job.done = Promise.reject(error);
      job.done.catch(() => {});
      return job;
    }
    const args = [
      '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
      '-i', this.rawUrlFor(track.id),
      '-map', '0:a:0', '-vn', '-sn', '-dn',
      '-ac', '2', '-ar', String(rate),
      '-c:a', bits === 24 ? 'pcm_s24le' : 'pcm_s16le',
      '-f', bits === 24 ? 's24le' : 's16le',
      'pipe:1',
    ];
    let child;
    try {
      child = spawn(this.ffmpegPath, args, { windowsHide: true, stdio: ['ignore', outFd, errFd] });
    } catch (error) {
      try { fs.closeSync(outFd); } catch { /* ignore */ }
      try { fs.closeSync(errFd); } catch { /* ignore */ }
      fs.rmSync(tempErr, { force: true });
      try { fs.rmSync(output, { force: true }); } catch { /* ignore */ }
      job.error = error;
      job.done = Promise.reject(error);
      job.done.catch(() => {});
      return job;
    }
    // The child inherited duplicates of both handles; the shared file offset
    // is at byte 44, so FFmpeg appends PCM directly after our WAV header.
    try { fs.closeSync(outFd); } catch { /* ignore */ }
    try { fs.closeSync(errFd); } catch { /* ignore */ }
    // Windows may refuse extra opens while FFmpeg's inherited stdout handle is
    // still writing. Open one shared read handle now (the first open succeeds)
    // and reuse it for every HTTP range including seeks; do not close it until
    // the job is done / the server shuts down.
    try { job.readFd = fs.openSync(output, 'r+'); } catch { try { job.readFd = fs.openSync(output, 'r'); } catch { job.readFd = null; } }
    job.done = new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        try { fs.rmSync(tempErr, { force: true }); } catch { /* ignore */ }
        if (error) {
          job.error = error;
          try { fs.rmSync(output, { force: true }); } catch { /* ignore */ }
          reject(error);
          return;
        }
        try {
          // Metadata duration and the actual DSD sample count may differ by a
          // few milliseconds. Keep the WAV header truthful by truncating or
          // zero-padding the PCM payload to the announced data length.
          const stat = fs.statSync(output);
          if (stat.size < totalSize) {
            if (job.readFd !== null) {
              try { fs.ftruncateSync(job.readFd, totalSize); } catch { const fd = fs.openSync(output, 'r+'); try { fs.ftruncateSync(fd, totalSize); } finally { fs.closeSync(fd); } }
            } else {
              const fd = fs.openSync(output, 'r+');
              try { fs.ftruncateSync(fd, totalSize); } finally { fs.closeSync(fd); }
            }
          } else if (stat.size > totalSize) {
            fs.truncateSync(output, totalSize);
          }
          job.complete = true;
          setImmediate(() => this._pruneCache());
          resolve(job);
        } catch (e) {
          job.error = e;
          try { fs.rmSync(output, { force: true }); } catch { /* ignore */ }
          reject(e);
        }
      };
      child.once('error', finish);
      child.once('close', (code) => {
        if (code === 0) { finish(); return; }
        let tail = '';
        try { tail = fs.readFileSync(tempErr, 'utf8').trim().slice(-1200); } catch { /* ignore */ }
        if (process.env.ARIA_DEBUG) console.error('[ffmpeg:wav]', code, tail);
        finish(new Error(tail || `ffmpeg exited with code ${code}`));
      });
    });
    job.done.catch(() => {});
    return job;
  }

  /**
   * Bounded on-disk cache: keep the most recently used 8 transcodes and remove
   * older files (never an active job or the file currently being served). This
   * matters for “roam all 661 tracks”, which would otherwise cache tens of GB
   * of uncompressed PCM.
   */
  _pruneCache() {
    try {
      const names = fs.readdirSync(this.cacheDir);
      for (const name of names) {
        if (/\.(?:wav|flac)\.[0-9a-f]+\.log$/i.test(name)) {
          try { fs.rmSync(path.join(this.cacheDir, name), { force: true }); } catch { /* ignore */ }
        }
      }
      const files = [];
      for (const name of names) {
        if (!/\.(?:wav|flac)$/i.test(name)) continue;
        const full = path.join(this.cacheDir, name);
        try { const st = fs.statSync(full); if (st.isFile()) files.push({ full, mtimeMs: st.mtimeMs }); } catch { /* ignore */ }
      }
      files.sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (const file of files.slice(8)) {
        const job = this.wavJobs.get(file.full);
        if (job && (!job.complete || (job.activeRequests || 0) > 0)) continue;
        if (this.jobs.has(file.full)) continue;
        if (job) {
          if (job.readFd !== null && job.readFd !== undefined) { try { fs.closeSync(job.readFd); } catch { /* ignore */ } job.readFd = null; }
          this.wavJobs.delete(file.full);
        }
        try { fs.rmSync(file.full, { force: true }); } catch { /* ignore */ }
      }
    } catch { /* cache pruning is best effort */ }
  }

  /** Start transcoding in the background (used to prewarm the next queue item). */
  prefetch(trackId) {
    const track = this.library.store.getTrack(String(trackId || ''));
    if (!track || !this.ffmpegPath) return false;
    try {
      this.ensureTranscoded(track).catch(() => {});
      return true;
    } catch { return false; }
  }

  /**
   * A forward seek can target PCM that the progressive transcoder has not
   * written yet. Waiting for the original sequential FFmpeg can mean tens of
   * seconds of silence on a long DSD track (and Chrome may look frozen).
   * For such jumps, decode a second stream starting near the requested sample
   * frame and serve the remaining bytes directly for this Range request.
   * The original sequential job keeps writing, so seeking back stays instant.
   */
  async _readStreamBytes(trackId, start, end) {
    const stream = await this.library.openTrackStream(trackId, { start, end });
    const chunks = [];
    let total = 0;
    for await (const chunk of stream) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      chunks.push(buffer);
      total += buffer.length;
      if (total > 64 * 1024) break;
    }
    return Buffer.concat(chunks);
  }

  /**
   * DSF is a simple uncompressed 1-bit format. FFmpeg's DSF demuxer cannot
   * fast-seek over HTTP (it scans from the beginning, 15+ seconds on a 12 min
   * DSD track). For a forward seek we therefore build a tiny synthetic DSF
   * header whose sample count starts at a block boundary near the requested
   * time, then pipe the original DSF bytes from that block into FFmpeg via
   * stdin. Decoding then starts immediately, while the sequential job keeps
   * filling the main cache for backward seeks.
   */
  async _serveDsfSeekRange(req, res, job, range) {
    const track = job.track;
    if (!track || !track.id || !this.ffmpegPath || !job.rate || !job.bits) return false;
    let raw;
    try { raw = await this._readStreamBytes(track.id, 0, 1023); } catch { return false; }
    if (raw.length < 120 || raw.toString('ascii', 0, 4) !== 'DSD ') return false;
    const fmtOff = raw.indexOf('fmt ');
    const dataOff = fmtOff >= 0 ? raw.indexOf('data', fmtOff) : -1;
    if (fmtOff < 0 || dataOff < 0) return false;
    const channels = raw.readUInt32LE(fmtOff + 24);
    const sampleRate = raw.readUInt32LE(fmtOff + 28);
    const bitsPerSample = raw.readUInt32LE(fmtOff + 32);
    const originalSamples = raw.readBigUInt64LE(fmtOff + 36);
    const blockSize = raw.readUInt32LE(fmtOff + 44);
    const originalDataSize = raw.readBigUInt64LE(dataOff + 4);
    const dataStart = dataOff + 12;
    if (channels !== 2 || bitsPerSample !== 1 || !sampleRate || !blockSize || dataStart > raw.length || originalDataSize <= 0n) return false;
    const frameSize = 2 * (job.bits / 8);
    const bytesPerSec = job.rate * frameSize;
    // Chrome requests WAV ranges at 32 KiB boundaries, which are not aligned
    // to 24-bit PCM frames. Its WAV decoder aligns by the file's data offset
    // (44), so reproduce that exact byte phase: the requested byte is inside
    // a PCM frame, so send the remaining bytes of that partial frame
    // (`framePad`, ignored by the decoder) before complete frames. Serving
    // whole frames from stream offset 0 instead makes every 24-bit sample
    // straddle the decoder's boundaries → the "滋滋" crackle.
    const dataOffset = Math.max(0, range.start - 44);
    const framePad = (frameSize - (dataOffset % frameSize)) % frameSize;
    const firstFrameByte = dataOffset + framePad;
    const targetTime = firstFrameByte / bytesPerSec;
    const samplesPerBlock = blockSize * 8;
    const blockBytes = blockSize * channels;
    const blockDuration = samplesPerBlock / sampleRate;
    const totalBlocks = Number(originalDataSize) / blockBytes;
    let skipBlocks = Math.floor(targetTime / blockDuration);
    if (!Number.isFinite(skipBlocks) || skipBlocks < 0 || skipBlocks >= totalBlocks) return false;
    // Keep the requested frame exact: encode from the preceding DSF block
    // boundary, then drop the few leading PCM frames at the HTTP layer.
    const startSample = skipBlocks * samplesPerBlock;
    const startTime = startSample / sampleRate;
    const skipFrames = Math.max(0, Math.round((targetTime - startTime) * job.rate));
    const skipPcmBytes = skipFrames * frameSize;
    const startOffset = dataStart + skipBlocks * blockBytes;
    const remainingData = Number(originalDataSize) - skipBlocks * blockBytes;
    const newSamples = originalSamples - BigInt(startSample);
    if (remainingData <= 0 || newSamples <= 0n || startOffset < dataStart) return false;
    const header = Buffer.from(raw.subarray(0, dataStart));
    header.writeBigUInt64LE(BigInt(dataStart + remainingData), 12);
    header.writeBigUInt64LE(0n, 20);
    header.writeBigUInt64LE(newSamples, fmtOff + 36);
    header.writeBigUInt64LE(BigInt(remainingData), dataOff + 4);
    const args = [
      '-hide_banner', '-loglevel', 'error', '-nostdin',
      '-i', 'pipe:0',
      '-map', '0:a:0', '-vn', '-sn', '-dn',
      '-ac', '2', '-ar', String(job.rate),
      '-c:a', job.bits === 24 ? 'pcm_s24le' : 'pcm_s16le',
      '-f', job.bits === 24 ? 's24le' : 's16le',
      'pipe:1',
    ];
    let child;
    try {
      child = spawn(this.ffmpegPath, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch { return false; }
    if (process.env.ARIA_DEBUG) console.error('[seek-wav] dsf-slice', { startSeconds: startTime, skipPcmBytes, framePad, skipBlocks, startOffset, remainingData, newSamples: Number(newSamples) });
    let dataStream = null;
    try {
      dataStream = await this.library.openTrackStream(track.id, { start: startOffset, end: dataStart + Number(originalDataSize) - 1 });
    } catch {
      try { child.kill(); } catch { /* ignore */ }
      return false;
    }
    // Safe writes: a client-seek abort may close stdin before the header lands.
    child.stdin.on('error', () => {});
    child.stdin.write(header);
    dataStream.on('error', () => { try { child.stdin.destroy(); } catch { /* ignore */ } });
    dataStream.pipe(child.stdin);
    const total = job.totalSize;
    const headers = {
      'Content-Type': 'audio/wav',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Content-Disposition': 'inline',
      'X-Aria-Transcoded': '1',
      'X-Aria-Seek-Transcoded': '1',
      'Content-Length': range.end - range.start + 1,
    };
    if (range.status === 206) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${total}`;
    res.writeHead(range.status, headers);
    job.activeRequests = (job.activeRequests || 0) + 1;
    const need = range.end - range.start + 1;
    let sent = 0;
    let skip = skipPcmBytes;
    let stderr = '';
    let closed = false;
    let resolveClosed;
    const closedPromise = new Promise((resolve) => { resolveClosed = resolve; });
    const onClose = () => {
      closed = true;
      try { dataStream.destroy(); } catch { /* ignore */ }
      try { child.kill(); } catch { /* ignore */ }
      resolveClosed();
    };
    res.once('close', onClose);
    child.stderr?.on('data', (chunk) => { stderr = (stderr + String(chunk)).slice(-1200); });
    try {
      if (framePad > 0 && !closed && !res.destroyed) {
        sent = framePad;
        res.write(Buffer.alloc(framePad));
      }
      for await (const rawChunk of child.stdout) {
        if (closed || res.destroyed) break;
        let buffer = rawChunk;
        if (skip > 0) {
          if (buffer.length <= skip) { skip -= buffer.length; continue; }
          buffer = buffer.subarray(skip);
          skip = 0;
        }
        if (sent >= need) continue;
        if (sent + buffer.length > need) buffer = buffer.subarray(0, need - sent);
        sent += buffer.length;
        if (!res.write(buffer)) await Promise.race([new Promise((resolve) => res.once('drain', resolve)), closedPromise]);
      }
      if (!closed && !res.destroyed && sent < need) {
        const zeros = Buffer.alloc(Math.min(64 * 1024, need - sent));
        while (sent < need && !closed && !res.destroyed) {
          const length = Math.min(zeros.length, need - sent);
          const part = zeros.subarray(0, length);
          sent += length;
          if (!res.write(part)) await Promise.race([new Promise((resolve) => res.once('drain', resolve)), closedPromise]);
        }
      }
      if (!closed && !res.destroyed) res.end();
    } catch (error) {
      if (!closed && !res.destroyed) res.destroy(error);
    } finally {
      job.activeRequests = Math.max(0, (job.activeRequests || 1) - 1);
      res.removeListener('close', onClose);
      try { dataStream.destroy(); } catch { /* ignore */ }
      if (!child.killed) { try { child.kill(); } catch { /* ignore */ } }
      if (stderr && process.env.ARIA_DEBUG) console.error('[ffmpeg:dsf-slice]', stderr);
    }
    return true;
  }

  async _serveSeekRange(req, res, job, range) {
    const fast = await this._serveDsfSeekRange(req, res, job, range);
    if (fast) return true;
    return this._serveFfmpegSeekRange(req, res, job, range);
  }

  async _serveFfmpegSeekRange(req, res, job, range) {
    const track = job.track;
    if (!track || !track.id || !this.ffmpegPath || !job.rate || !job.bits) return false;
    const frameSize = 2 * (job.bits / 8);
    const dataOffset = Math.max(0, range.start - 44);
    const frameIndex = Math.max(0, Math.floor(dataOffset / frameSize));
    const startSeconds = frameIndex / job.rate;
    const skipBytes = dataOffset - frameIndex * frameSize;
    if (process.env.ARIA_DEBUG) console.error('[seek-wav] start', { track: track.id, rangeStart: range.start, startSeconds, skipBytes, rangeEnd: range.end });
    const args = [
      '-hide_banner', '-loglevel', 'error', '-nostdin',
      '-ss', startSeconds.toFixed(6),
      '-i', this.rawUrlFor(track.id),
      '-map', '0:a:0', '-vn', '-sn', '-dn',
      '-ac', '2', '-ar', String(job.rate),
      '-c:a', job.bits === 24 ? 'pcm_s24le' : 'pcm_s16le',
      '-f', job.bits === 24 ? 's24le' : 's16le',
      'pipe:1',
    ];
    let child;
    try {
      child = spawn(this.ffmpegPath, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      if (process.env.ARIA_DEBUG) console.error('[seek-wav] spawn failed', error.message);
      return false;
    }
    const total = job.totalSize;
    const headers = {
      'Content-Type': 'audio/wav',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Content-Disposition': 'inline',
      'X-Aria-Transcoded': '1',
      'X-Aria-Seek-Transcoded': '1',
      'Content-Length': range.end - range.start + 1,
    };
    if (range.status === 206) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${total}`;
    res.writeHead(range.status, headers);
    job.activeRequests = (job.activeRequests || 0) + 1;
    const need = range.end - range.start + 1;
    let sent = 0;
    let skip = skipBytes;
    let stderr = '';
    let closed = false;
    let resolveClosed;
    const closedPromise = new Promise((resolve) => { resolveClosed = resolve; });
    const onClose = () => { closed = true; try { child.kill(); } catch { /* ignore */ } resolveClosed(); };
    res.once('close', onClose);
    child.stderr?.on('data', (chunk) => { stderr = (stderr + String(chunk)).slice(-1200); });
    try {
      for await (const raw of child.stdout) {
        if (closed || res.destroyed) break;
        let buffer = raw;
        if (skip > 0) {
          if (buffer.length <= skip) { skip -= buffer.length; continue; }
          buffer = buffer.subarray(skip);
          skip = 0;
        }
        if (sent >= need) continue;
        if (sent + buffer.length > need) buffer = buffer.subarray(0, need - sent);
        sent += buffer.length;
        if (!res.write(buffer)) await Promise.race([new Promise((resolve) => res.once('drain', resolve)), closedPromise]);
      }
      if (!closed && !res.destroyed && sent < need) {
        // The decoder's real sample count can be a few ms shorter than the
        // metadata duration. Match the main progressive job by zero-padding.
        const zeros = Buffer.alloc(Math.min(64 * 1024, need - sent));
        while (sent < need && !closed && !res.destroyed) {
          const length = Math.min(zeros.length, need - sent);
          const part = zeros.subarray(0, length);
          sent += length;
          if (!res.write(part)) await Promise.race([new Promise((resolve) => res.once('drain', resolve)), closedPromise]);
        }
      }
      if (!closed && !res.destroyed) {
        if (child.exitCode && sent === 0) res.destroy(new Error(stderr || `ffmpeg seek exited with ${child.exitCode}`));
        else res.end();
      }
    } catch (error) {
      if (!closed && !res.destroyed) res.destroy(error);
    } finally {
      job.activeRequests = Math.max(0, (job.activeRequests || 1) - 1);
      res.removeListener('close', onClose);
      if (!child.killed) { try { child.kill(); } catch { /* ignore */ } }
      if (stderr && process.env.ARIA_DEBUG) console.error('[ffmpeg:seek-wav]', child.exitCode, stderr);
    }
    return true;
  }

  async serveProgressiveWav(req, res, job) {
    const total = job.totalSize;
    const range = this._rangeFor(req, res, total);
    if (!range) return;
    const written = (() => {
      try {
        if (job.readFd !== null && job.readFd !== undefined) return fs.fstatSync(job.readFd).size;
        return fs.existsSync(job.path) ? fs.statSync(job.path).size : 0;
      } catch { return 0; }
    })();
    const bytesPerSec = job.bytesPerSec || 0;
    if (process.env.ARIA_DEBUG) console.error('[wav-range]', { start: range.start, end: range.end, written, total, complete: job.complete, rate: job.rate, bits: job.bits, bytesPerSec, track: job.track?.id });
    if (req.method !== 'HEAD' && bytesPerSec > 0 && !job.complete && !job.error
      && range.start > 44 && written < total && range.start > written + bytesPerSec * 2) {
      const served = await this._serveSeekRange(req, res, job, range);
      if (served) return;
    }
    const headers = {
      'Content-Type': 'audio/wav',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Content-Disposition': 'inline',
      'X-Aria-Transcoded': '1',
      'Content-Length': range.end - range.start + 1,
    };
    if (range.status === 206) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${total}`;
    res.writeHead(range.status, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    let fd = job.readFd ?? null;
    let ownsFd = fd === null;
    let fdClosed = false;
    const closeFd = () => {
      if (ownsFd && fd !== null && !fdClosed) { try { fs.closeSync(fd); } catch { /* ignore */ } fdClosed = true; }
    };
    let resolveClosed;
    const closedPromise = new Promise((resolve) => { resolveClosed = resolve; });
    res.once('close', () => { closeFd(); resolveClosed(); });
    job.activeRequests = (job.activeRequests || 0) + 1;
    try {
      if (fd === null) { fd = fs.openSync(job.path, 'r'); ownsFd = true; }
      let pos = range.start;
      while (pos <= range.end && !res.destroyed) {
        const size = (() => { try { return fs.fstatSync(fd).size; } catch { return 0; } })();
        if (size > pos) {
          const want = Math.min(256 * 1024, size - pos, range.end + 1 - pos);
          const buffer = Buffer.allocUnsafe(want);
          const n = fs.readSync(fd, buffer, 0, want, pos);
          if (n <= 0) { await delay(20); continue; }
          pos += n;
          if (!res.write(n === buffer.length ? buffer : buffer.subarray(0, n))) {
            await Promise.race([new Promise((resolve) => res.once('drain', resolve)), closedPromise]);
          }
          continue;
        }
        if (job.error) throw job.error;
        if (job.complete) {
          // A completed job is always padded/truncated to totalSize. If we get
          // here the client's fd may have been closed; terminate gracefully.
          break;
        }
        await Promise.race([job.done.catch(() => {}), delay(45)]);
      }
      if (!res.destroyed) res.end();
    } catch (error) {
      if (process.env.ARIA_DEBUG) console.error('[wav-serve-error]', error?.message, 'range=' + req.headers.range, 'destroyed=' + res.destroyed);
      if (!res.destroyed) {
        try { res.destroy(error); } catch { /* ignore */ }
      }
    } finally {
      job.activeRequests = Math.max(0, (job.activeRequests || 1) - 1);
      closeFd();
    }
  }

  async _runFfmpeg(track, output, rate, bits) {
    await fsp.mkdir(this.cacheDir, { recursive: true });
    const tempOut = output + '.' + crypto.randomBytes(4).toString('hex') + '.part';
    const tempErr = output + '.' + crypto.randomBytes(4).toString('hex') + '.log';
    fs.rmSync(tempOut, { force: true });
    const args = [
      '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
      '-i', this.rawUrlFor(track.id),
      '-map', '0:a:0', '-vn', '-sn', '-dn',
      '-ac', '2', '-ar', String(rate),
      '-c:a', 'flac', '-compression_level', '2',
      '-sample_fmt', bits === 24 ? 's32' : 's16',
      ...(bits === 24 ? ['-bits_per_raw_sample', '24'] : []),
      '-f', 'flac', tempOut,
    ];
    let outFd = null;
    let errFd = null;
    try {
      outFd = fs.openSync(tempOut, 'w');
      errFd = fs.openSync(tempErr, 'w');
      await new Promise((resolve, reject) => {
        let child;
        try {
          child = spawn(this.ffmpegPath, args, { windowsHide: true, stdio: ['ignore', outFd, errFd] });
        } catch (error) { reject(error); return; }
        // The child inherited its own duplicates of these handles.
        try { fs.closeSync(outFd); } catch { /* ignore */ } outFd = null;
        try { fs.closeSync(errFd); } catch { /* ignore */ } errFd = null;
        let settled = false;
        const finish = (error) => { if (settled) return; settled = true; error ? reject(error) : resolve(); };
        child.once('error', (error) => finish(error));
        child.once('close', (code) => {
          if (code === 0) finish();
          else {
            let tail = '';
            try { tail = fs.readFileSync(tempErr, 'utf8').trim().slice(-1200); } catch { /* ignore */ }
            if (process.env.ARIA_DEBUG) console.error('[ffmpeg]', code, tail);
            finish(new Error(tail || `ffmpeg exited with code ${code}`));
          }
        });
      });
      const stat = fs.statSync(tempOut);
      if (!stat.size || stat.size < 44) throw new Error('FFmpeg produced an empty stream');
      fs.renameSync(tempOut, output);
      return output;
    } finally {
      if (outFd !== null) { try { fs.closeSync(outFd); } catch { /* ignore */ } }
      if (errFd !== null) { try { fs.closeSync(errFd); } catch { /* ignore */ } }
      fs.rmSync(tempOut, { force: true });
      fs.rmSync(tempErr, { force: true });
    }
  }

  async stop() {
    for (const job of this.wavJobs.values()) {
      if (job && job.readFd !== null && job.readFd !== undefined) {
        try { fs.closeSync(job.readFd); } catch { /* ignore */ }
        job.readFd = null;
      }
    }
    this.wavJobs.clear();
    if (!this.server) return;
    const server = this.server;
    this.server = null;
    await new Promise((resolve) => server.close(() => resolve()));
  }
}

module.exports = { MediaServer, parseRange, contentTypeFor, transcodedName };
