'use strict';

// Validation and signing helpers for the Windows update feed. This module is
// deliberately free of Electron dependencies so the release scripts and unit
// tests exercise exactly the same rules as the running application.

const crypto = require('node:crypto');

const MAX_MANIFEST_BYTES = 64 * 1024;
const MAX_NOTES_LENGTH = 4000;
const MAX_INSTALLER_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_URL_LENGTH = 2048;
const SIGNATURE_ALGORITHM = 'Ed25519';

// Official semver.org regex (major.minor.patch with optional pre-release/build).
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

class UpdateManifestError extends Error {
  constructor(message, code = 'UPDATE_MANIFEST_INVALID') {
    super(message);
    this.name = 'UpdateManifestError';
    this.code = code;
  }
}

function parseVersion(input) {
  const text = String(input ?? '').trim();
  if (text.length > 64) throw new UpdateManifestError('版本号不正确。', 'UPDATE_BAD_VERSION');
  const match = SEMVER_RE.exec(text);
  if (!match) throw new UpdateManifestError('版本号不正确。', 'UPDATE_BAD_VERSION');
  return {
    raw: text,
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (a.major !== b.major) return a.major > b.major ? 1 : -1;
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;
  if (!a.prerelease.length && !b.prerelease.length) return 0;
  if (!a.prerelease.length) return 1;
  if (!b.prerelease.length) return -1;
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < length; i++) {
    const x = a.prerelease[i];
    const y = b.prerelease[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xNumeric = /^\d+$/.test(x);
    const yNumeric = /^\d+$/.test(y);
    if (xNumeric && yNumeric) return Number(x) > Number(y) ? 1 : -1;
    if (xNumeric !== yNumeric) return xNumeric ? -1 : 1;
    return x > y ? 1 : -1;
  }
  return 0;
}

function isLoopbackHostname(hostname) {
  const host = String(hostname || '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
}

/**
 * Only HTTPS is accepted for real hosts. Plain HTTP is tolerated solely for
 * loopback addresses so automated tests can serve a local fixture feed.
 */
function resolveUpdateUrl(ref, base) {
  const raw = String(ref ?? '').trim();
  if (!raw || raw.length > MAX_URL_LENGTH) {
    throw new UpdateManifestError('更新地址不正确。', 'UPDATE_BAD_URL');
  }
  let url;
  try {
    url = base ? new URL(raw, base) : new URL(raw);
  } catch {
    throw new UpdateManifestError('更新地址格式不正确。', 'UPDATE_BAD_URL');
  }
  if (url.username || url.password) {
    throw new UpdateManifestError('更新地址不能包含账号或密码。', 'UPDATE_BAD_URL');
  }
  const loopbackHttp = url.protocol === 'http:' && isLoopbackHostname(url.hostname);
  if (url.protocol !== 'https:' && !loopbackHttp) {
    throw new UpdateManifestError('更新地址必须使用 HTTPS。', 'UPDATE_INSECURE_URL');
  }
  url.hash = '';
  return url;
}

/** Normalize the configured address of latest.json. Empty input means "not configured". */
function normalizeFeedUrl(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return '';
  return resolveUpdateUrl(raw).href;
}

/** Resolve the installer reference in the manifest; it must point at a Windows executable. */
function resolveInstallerUrl(ref, base) {
  const url = resolveUpdateUrl(ref, base);
  if (!/\.exe$/i.test(url.pathname)) {
    throw new UpdateManifestError('更新安装包地址必须指向 .exe 文件。', 'UPDATE_BAD_URL');
  }
  return url.href;
}

/** Deterministic JSON with sorted object keys, used as the signed byte stream. */
function canonicalJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value === undefined ? null : value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJson(item)).join(',') + ']';
  }
  const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
  return '{' + keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',') + '}';
}

/** The manifest body to sign: every field except `signature`, in canonical order. */
function manifestSigningBytes(manifest) {
  const body = { ...manifest };
  delete body.signature;
  return Buffer.from(canonicalJson(body), 'utf8');
}

function createManifestSignature(manifest, privateKey) {
  return crypto.sign(null, manifestSigningBytes(manifest), privateKey).toString('base64');
}

function verifyManifestSignature(manifest, publicKeyBase64) {
  const encoded = String(publicKeyBase64 || '').replace(/\s+/g, '');
  let key;
  try {
    key = crypto.createPublicKey({ key: Buffer.from(encoded, 'base64'), format: 'der', type: 'spki' });
  } catch {
    throw new UpdateManifestError('更新公钥配置无效，请联系开发者。', 'UPDATE_BAD_PUBLIC_KEY');
  }
  if (key.asymmetricKeyType !== 'ed25519') {
    throw new UpdateManifestError('更新公钥配置无效，请联系开发者。', 'UPDATE_BAD_PUBLIC_KEY');
  }
  const signature = manifest && typeof manifest.signature === 'string' ? manifest.signature : '';
  let bytes;
  try {
    bytes = Buffer.from(signature, 'base64');
  } catch {
    bytes = Buffer.alloc(0);
  }
  if (!signature || bytes.length !== 64) {
    throw new UpdateManifestError('更新清单缺少有效签名，已取消更新。', 'UPDATE_BAD_SIGNATURE');
  }
  let valid = false;
  try {
    valid = crypto.verify(null, manifestSigningBytes(manifest), key, bytes);
  } catch {
    valid = false;
  }
  if (!valid) {
    throw new UpdateManifestError('更新清单签名校验失败，已取消更新，请稍后重试。', 'UPDATE_BAD_SIGNATURE');
  }
  return true;
}

function requirePlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new UpdateManifestError('更新信息格式不正确。', 'UPDATE_MANIFEST_INVALID');
  }
}

/**
 * Validate an untrusted latest.json document and return the small, typed
 * subset the updater and renderer are allowed to see.
 */
function normalizeManifest(raw, { manifestUrl, publicKey = '' } = {}) {
  requirePlainObject(raw);
  if (raw.schema !== 1) {
    throw new UpdateManifestError('更新服务返回了不受支持的版本信息，请手动下载新版本。', 'UPDATE_MANIFEST_SCHEMA');
  }

  const version = String(raw.version ?? '').trim();
  parseVersion(version);

  let notes = '';
  if (raw.notes !== undefined && raw.notes !== null) {
    if (typeof raw.notes !== 'string') throw new UpdateManifestError('更新说明格式不正确。', 'UPDATE_MANIFEST_INVALID');
    notes = raw.notes.replace(/\r\n/g, '\n').trim();
    if (notes.length > MAX_NOTES_LENGTH) throw new UpdateManifestError('更新说明内容过长。', 'UPDATE_MANIFEST_INVALID');
  }

  let publishedAt = null;
  if (raw.publishedAt !== undefined && raw.publishedAt !== null) {
    if (typeof raw.publishedAt !== 'string') throw new UpdateManifestError('更新时间格式不正确。', 'UPDATE_MANIFEST_INVALID');
    const timestamp = Date.parse(raw.publishedAt);
    if (!Number.isFinite(timestamp)) throw new UpdateManifestError('更新时间格式不正确。', 'UPDATE_MANIFEST_INVALID');
    publishedAt = new Date(timestamp).toISOString();
  }

  if (typeof raw.sha256 !== 'string' || !/^[a-fA-F0-9]{64}$/.test(raw.sha256)) {
    throw new UpdateManifestError('更新安装包的校验信息不正确。', 'UPDATE_MANIFEST_INVALID');
  }
  if (!Number.isSafeInteger(raw.size) || raw.size <= 0 || raw.size > MAX_INSTALLER_BYTES) {
    throw new UpdateManifestError('更新安装包的大小不正确。', 'UPDATE_MANIFEST_INVALID');
  }
  if (typeof raw.url !== 'string' || !raw.url.trim()) {
    throw new UpdateManifestError('更新安装包地址不正确。', 'UPDATE_MANIFEST_INVALID');
  }
  if (!manifestUrl) throw new UpdateManifestError('缺少更新清单地址。', 'UPDATE_MANIFEST_INVALID');
  const installerUrl = resolveInstallerUrl(raw.url, manifestUrl);

  if (publicKey) verifyManifestSignature(raw, publicKey);

  return {
    schema: 1,
    version,
    notes,
    publishedAt,
    url: installerUrl,
    sha256: raw.sha256.toLowerCase(),
    size: raw.size,
  };
}

module.exports = {
  UpdateManifestError,
  MAX_MANIFEST_BYTES,
  MAX_NOTES_LENGTH,
  MAX_INSTALLER_BYTES,
  SIGNATURE_ALGORITHM,
  parseVersion,
  compareVersions,
  isLoopbackHostname,
  resolveUpdateUrl,
  resolveInstallerUrl,
  normalizeFeedUrl,
  canonicalJson,
  manifestSigningBytes,
  createManifestSignature,
  verifyManifestSignature,
  normalizeManifest,
};
