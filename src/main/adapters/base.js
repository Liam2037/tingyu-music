'use strict';

const { Readable } = require('node:stream');
const { UserError, mapNetworkError } = require('../errors');

const IGNORED_NAMES = new Set([
  '.DS_Store', 'Thumbs.db', 'desktop.ini', '@eaDir', '#recycle', '$RECYCLE.BIN',
  'System Volume Information', '.Trashes', '.Spotlight-V100', '.fseventsd',
  'lost+found', 'node_modules', '.git', '__MACOSX',
]);

function normalizeRemotePath(input) {
  let value = String(input || '').replace(/\\/g, '/').trim();
  if (!value) return '/';
  if (!value.startsWith('/')) value = '/' + value;
  value = value.replace(/\/{2,}/g, '/');
  if (value.length > 1) value = value.replace(/\/+$/, '');
  return value || '/';
}

function joinRemotePath(parent, name) {
  const p = normalizeRemotePath(parent);
  return (p === '/' ? '' : p) + '/' + name;
}

function parentRemotePath(input) {
  const p = normalizeRemotePath(input);
  if (p === '/') return '/';
  const idx = p.lastIndexOf('/');
  return idx <= 0 ? '/' : p.slice(0, idx);
}

function baseName(input) {
  const p = normalizeRemotePath(input);
  return p === '/' ? '' : p.slice(p.lastIndexOf('/') + 1);
}

function encodePathSegments(path) {
  return normalizeRemotePath(path).split('/').filter(Boolean).map((part) => encodeURIComponent(part)).join('/');
}

function safeDecodeURIComponent(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function ignoreEntry(name, isDirectory) {
  if (!name) return true;
  if (IGNORED_NAMES.has(name)) return true;
  if (isDirectory && name.startsWith('.')) return true;
  if (name.startsWith('._')) return true;
  return false;
}

function rangeReadable(webBody, { start = 0, end = Infinity } = {}) {
  async function* iterate() {
    const reader = webBody.getReader();
    let position = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = Buffer.from(value);
        const from = Math.max(0, start - position);
        const to = Math.min(chunk.length, end + 1 - position);
        if (to > from) yield chunk.subarray(from, to);
        position += chunk.length;
        if (position > end) break;
      }
    } finally {
      try {
        await reader.cancel();
      } catch {
        // The socket may already be closed.
      }
    }
  }
  return Readable.from(iterate(), { objectMode: false });
}

async function responseError(response, context = {}) {
  let text = '';
  try {
    text = (await response.text()).slice(0, 800);
  } catch {
    // ignore
  }
  if (response.status === 401) return new UserError('登录失败：用户名或密码不正确，或登录会话已过期。', 'AUTH_FAILED');
  if (response.status === 403) return new UserError('没有权限访问这个目录或文件，请检查 NAS 账号权限。', 'ACCESS_DENIED');
  if (response.status === 404) return new UserError('找不到该目录或文件，它可能已被移动或删除。', 'NOT_FOUND');
  if (response.status === 405) return new UserError('服务器没有开启 WebDAV 或不允许此操作，请检查套件设置。', 'WEBDAV_DISABLED');
  const hint = text && !/^<!doctype|<html/i.test(text.trim()) ? `（${text.replace(/\s+/g, ' ').slice(0, 160)}）` : '';
  return new UserError(`NAS 返回 HTTP ${response.status}${hint}`, 'HTTP_ERROR');
}

function wrapError(error, context) {
  if (error instanceof UserError) return error;
  return mapNetworkError(error, context);
}

module.exports = {
  IGNORED_NAMES,
  normalizeRemotePath,
  joinRemotePath,
  parentRemotePath,
  baseName,
  encodePathSegments,
  safeDecodeURIComponent,
  ignoreEntry,
  rangeReadable,
  responseError,
  wrapError,
};
