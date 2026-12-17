'use strict';

const path = require('node:path');

const FORMAT_INFO = {
  flac: { label: 'FLAC', lossless: true },
  alac: { label: 'ALAC', lossless: true },
  wav: { label: 'WAV', lossless: true },
  wave: { label: 'WAV', lossless: true },
  aiff: { label: 'AIFF', lossless: true },
  aif: { label: 'AIFF', lossless: true },
  aifc: { label: 'AIFF', lossless: true },
  ape: { label: 'APE', lossless: true },
  wv: { label: 'WavPack', lossless: true },
  wavpack: { label: 'WavPack', lossless: true },
  dsf: { label: 'DSF', lossless: true, dsd: true },
  dff: { label: 'DFF', lossless: true, dsd: true },
  dsd: { label: 'DSD', lossless: true, dsd: true },
  tta: { label: 'TTA', lossless: true },
  tak: { label: 'TAK', lossless: true },
  caf: { label: 'CAF', lossless: true },
  m4a: { label: 'M4A', lossless: false },
  m4b: { label: 'M4B', lossless: false },
  mp4: { label: 'MP4', lossless: false },
  mka: { label: 'MKA', lossless: false },
  mpc: { label: 'MPC', lossless: false },
  mpp: { label: 'MPC', lossless: false },
  ogg: { label: 'OGG', lossless: false },
  oga: { label: 'OGG', lossless: false },
  opus: { label: 'OPUS', lossless: false },
  mp3: { label: 'MP3', lossless: false },
  aac: { label: 'AAC', lossless: false },
  wma: { label: 'WMA', lossless: false },
  ac3: { label: 'AC3', lossless: false },
  eac3: { label: 'EAC3', lossless: false },
  dts: { label: 'DTS', lossless: false },
  truehd: { label: 'TrueHD', lossless: true },
  mlp: { label: 'MLP', lossless: true },
  au: { label: 'AU', lossless: false },
  amr: { label: 'AMR', lossless: false },
  dss: { label: 'DSS', lossless: false },
  ra: { label: 'RA', lossless: false },
  rm: { label: 'RM', lossless: false },
};

const LOSSY_FORMATS = new Set([
  'm4a', 'm4b', 'mp4', 'mka', 'mpc', 'mpp', 'ogg', 'oga', 'opus', 'mp3', 'aac', 'wma',
  'ac3', 'eac3', 'dts', 'au', 'amr', 'dss', 'ra', 'rm',
]);

function extensionOf(name) {
  return path.extname(String(name || '')).slice(1).toLowerCase();
}

function isAudioFile(name) {
  return Object.prototype.hasOwnProperty.call(FORMAT_INFO, extensionOf(name));
}

function formatLabel(value, filename) {
  const key = String(value || '').trim().toLowerCase();
  if (FORMAT_INFO[key]) return FORMAT_INFO[key].label;
  const info = {
    'free lossless audio codec': 'FLAC',
    'apple lossless audio codec': 'ALAC',
    'monkey\'s audio': 'APE',
    'wavpack': 'WavPack',
    'pcm': 'PCM',
    'pcm_s16le': 'PCM',
    'pcm_s24le': 'PCM',
    'pcm_s32le': 'PCM',
    'mpeg audio': 'MP3',
    'mpeg-4': 'M4A',
    'aac': 'AAC',
    'vorbis': 'OGG',
    'dsd': 'DSD',
  };
  if (info[key]) return info[key];
  if (filename) return (FORMAT_INFO[extensionOf(filename)]?.label || extensionOf(filename).toUpperCase() || 'AUDIO');
  return 'AUDIO';
}

function isLosslessCodec(codec) {
  const c = String(codec || '').trim().toLowerCase();
  if (!c) return false;
  return /(flac|alac|monkey|ape|wavpack|(^|[^a-z])wv([^a-z]|$)|dsd|dsf|dff|truehd|mlp|tta|tak|shorten|pcm|lpcm|wmalossless|lossless)/.test(c);
}

/**
 * Classifies a track from probing/metadata. The returned flags are stored with each
 * track so the renderer and Android backend share the same quality semantics.
 */
function classifyTrack({ format, codec, filename, bitDepth, sampleRate, lossless, container }) {
  const ext = extensionOf(filename);
  const extInfo = FORMAT_INFO[ext] || {};
  const extKey = ext === 'aif' || ext === 'aifc' || ext === 'aiff' ? 'aiff' : ext;
  let formatName = formatLabel(format || codec || ext, filename);
  if (formatName.toUpperCase() === 'PCM' && extInfo.label && ['wav', 'wave', 'aiff', 'aif', 'aifc', 'wv', 'wavpack', 'caf'].includes(ext)) {
    formatName = extInfo.label;
  }
  let isLossless = typeof lossless === 'boolean' ? lossless : undefined;
  if (isLossless === undefined) {
    if (isLosslessCodec(codec)) isLossless = true;
    else if (extInfo.lossless) isLossless = true;
    else if (LOSSY_FORMATS.has(extKey)) isLossless = false;
    else isLossless = false;
  }
  // PCM inside WAV/AIFF is always lossless. ALAC inside M4A is lossless even
  // though its container extension says otherwise.
  if (['wav', 'wave', 'aiff', 'aif', 'aifc', 'flac', 'ape', 'wv', 'wavpack', 'dsf', 'dff', 'dsd', 'tta', 'tak', 'caf'].includes(ext)) {
    isLossless = true;
  }
  if (/alac|flac|monkey|wavpack|truehd|(^|_)dsd($|_)/.test(String(codec || '').toLowerCase())) isLossless = true;
  if (/aac|mp3|opus|vorbis/.test(String(codec || '').toLowerCase()) && ext === 'm4a') {
    // M4A is usually AAC, but codec "alac" was handled above.
    isLossless = /alac/.test(String(codec || '').toLowerCase());
  }
  const isDsd = Boolean(extInfo.dsd) || /(^|[_ -])(dsd|dsf|dff)([_ -]|$)/i.test(String(codec || '')) || ['DSD', 'DSF', 'DFF'].includes(formatName);
  const depth = Number(bitDepth) || 0;
  const rate = Number(sampleRate) || 0;
  const isHiRes = isDsd || (isLossless && (depth >= 24 || rate > 48000));
  const label = formatName.toUpperCase();
  return {
    format: label,
    container: String(container || ext || '').toUpperCase() || undefined,
    lossless: isLossless,
    hiRes: isHiRes,
    dsd: isDsd,
  };
}

function qualityKey(track) {
  if (track?.dsd) return 'dsd';
  if (track?.hiRes) return 'hires';
  if (track?.lossless) return 'lossless';
  return 'lossy';
}

function qualityLabel(track) {
  const key = qualityKey(track);
  if (key === 'dsd') return 'DSD';
  if (key === 'hires') return 'Hi-Res';
  if (key === 'lossless') return '无损';
  return '有损';
}

module.exports = {
  FORMAT_INFO,
  extensionOf,
  isAudioFile,
  formatLabel,
  classifyTrack,
  qualityKey,
  qualityLabel,
  isLosslessCodec,
};
