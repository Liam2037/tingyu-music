'use strict';

const path = require('node:path');
const { classifyTrack, extensionOf } = require('./formats');

let metadataModulePromise = null;
function getMetadataModule() {
  if (!metadataModulePromise) metadataModulePromise = import('music-metadata');
  return metadataModulePromise;
}

function cleanText(value, fallback = '') {
  if (value == null) return fallback;
  let text = String(Array.isArray(value) ? value.join(' / ') : value).replace(/\u0000/g, '');
  // C0 control characters mean the tag was not text at all (some old AIFF/WAV
  // writers produce corrupt ID3 chunks there). Treating it as absent is better
  // than showing garbage in the library.
  if (/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) return fallback;
  text = text.replace(/\s+/g, ' ').trim();
  // Repair common UTF-8-read-as-Latin-1 mojibake found in WAV/BWF tags written
  // by older FFmpeg builds. Only accept a round-trip that produces valid text.
  if (/[\u0080-\u00FF]/.test(text)) {
    try {
      const decoded = Buffer.from(text, 'latin1').toString('utf8');
      if (decoded && !decoded.includes('\uFFFD') && !/[\u0080-\u009F]/.test(decoded)) text = decoded;
    } catch { /* keep original */ }
  }
  if (/[\u0000-\u001F\u007F-\u009F\uFFFD]/.test(text)) return fallback;
  return text || fallback;
}

function fallbackFromFilename(filename) {
  let base = path.basename(String(filename || ''), path.extname(String(filename || '')));
  base = base.replace(/^\s*\d{1,3}\s*[._\-、]\s*/, '').trim() || base;
  const parts = base.split(/\s+-\s+/);
  if (parts.length >= 2) {
    const artist = cleanText(parts[0], '');
    const title = cleanText(parts.slice(1).join(' - '), base);
    return { title, artist: artist || '未知艺术家', album: `单曲 · ${title}` };
  }
  const title = cleanText(base, '未知标题');
  return { title, artist: '未知艺术家', album: `单曲 · ${title}` };
}

function mimeFromExtension(name) {
  switch (extensionOf(name)) {
    case 'flac': return 'audio/flac';
    case 'mp3': return 'audio/mpeg';
    case 'wav': case 'wave': return 'audio/wav';
    case 'aiff': case 'aif': case 'aifc': return 'audio/aiff';
    case 'm4a': case 'mp4': case 'm4b': return 'audio/mp4';
    case 'ogg': case 'oga': return 'audio/ogg';
    case 'opus': return 'audio/opus';
    case 'ape': return 'audio/ape';
    case 'wv': return 'audio/wavpack';
    case 'dsf': case 'dff': return 'audio/dsd';
    default: return 'audio/*';
  }
}

function choosePicture(pictures) {
  if (!Array.isArray(pictures) || !pictures.length) return null;
  const front = pictures.find((p) => /front|cover/i.test(String(p.type || '')));
  const chosen = front || pictures.find((p) => p.data?.length) || pictures[0];
  if (!chosen || !chosen.data || !chosen.data.length) return null;
  if (chosen.data.length > 20 * 1024 * 1024) return null;
  return { data: Buffer.from(chosen.data), mime: chosen.format || 'image/jpeg' };
}

/**
 * Parses a remote metadata stream. Only the first few MB of a file are requested
 * by the caller. Any parse error is non-fatal: the caller keeps the filename-based
 * fallback so a damaged tag never makes a playable file disappear from the library.
 */
async function parseTrackStream(stream, filename, size = 0) {
  const fallback = fallbackFromFilename(filename);
  let metadata;
  try {
    const mm = await getMetadataModule();
    metadata = await mm.parseStream(stream, { mimeType: mimeFromExtension(filename), size: size || undefined }, { duration: true, skipCovers: false });
  } catch (error) {
    if (process.env.ARIA_DEBUG) console.error('[metadata] parse failed:', filename, error?.message || error);
    metadata = null;
  } finally {
    try { stream.destroy(); } catch { /* already closed */ }
  }
  if (!metadata) {
    return {
      ok: false,
      fallback,
      track: {
        title: fallback.title,
        artist: fallback.artist,
        album: fallback.album,
        albumArtist: fallback.artist,
        ...classifyTrack({ filename }),
        durationMs: 0,
        cover: null,
      },
    };
  }
  const common = metadata.common || {};
  const format = metadata.format || {};
  const firstAudio = Array.isArray(format.trackInfo)
    ? format.trackInfo.map((info) => info?.audio).find(Boolean)
    : null;
  const sampleRate = Number(format.sampleRate || firstAudio?.samplingFrequency) || null;
  const bitDepth = Number(format.bitsPerSample || firstAudio?.bitDepth) || null;
  const channels = Number(format.numberOfChannels || firstAudio?.channels) || null;
  const artists = Array.isArray(common.artists) && common.artists.length
    ? common.artists.map((a) => cleanText(a)).filter(Boolean)
    : cleanText(common.artist) ? [cleanText(common.artist)] : [];
  const artist = artists.length ? artists.join(' / ') : cleanText(common.albumartist, fallback.artist);
  const flags = classifyTrack({
    format: format.format || format.codec || '',
    codec: format.codec || '',
    filename,
    bitDepth,
    sampleRate,
    lossless: typeof format.lossless === 'boolean' ? format.lossless : undefined,
    container: format.container,
  });
  return {
    ok: true,
    fallback,
    track: {
      title: cleanText(common.title, fallback.title),
      artist,
      album: cleanText(common.album, fallback.album),
      albumArtist: cleanText(common.albumartist, artist),
      artistNames: artists,
      genre: Array.isArray(common.genre) ? common.genre.map((g) => cleanText(g)).filter(Boolean).join(' / ') : cleanText(common.genre),
      year: Number(common.year) || null,
      trackNo: Number(common.track?.no) || null,
      discNo: Number(common.disk?.no) || null,
      durationMs: Number.isFinite(format.duration) ? Math.round(format.duration * 1000) : 0,
      bitDepth,
      sampleRate,
      channels,
      bitrate: Number(format.bitrate) || null,
      codec: cleanText(format.codec) || undefined,
      ...flags,
      cover: choosePicture(common.picture),
    },
  };
}

function guessMime(filename) {
  return mimeFromExtension(filename);
}

module.exports = { parseTrackStream, fallbackFromFilename, mimeFromExtension, guessMime, cleanText, choosePicture };
