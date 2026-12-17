'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { UserError } = require('../errors');
const { normalizeRemotePath, joinRemotePath, ignoreEntry, wrapError } = require('./base');

class LocalAdapter {
  constructor(server) {
    this.server = server;
    this.root = path.resolve(server.path);
    this.protocol = 'local';
  }

  resolve(remotePath) {
    const normalized = normalizeRemotePath(remotePath);
    const full = path.resolve(this.root, '.' + normalized);
    const relative = path.relative(this.root, full);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new UserError('该路径不在已授权的音乐文件夹内。', 'PATH_ESCAPE');
    }
    return full;
  }

  async test() {
    try {
      const stat = await fsp.stat(this.root);
      if (!stat.isDirectory()) throw new UserError('所选位置不是文件夹。', 'NOT_DIRECTORY');
      await fsp.access(this.root, fs.constants.R_OK);
      return { ok: true, message: '文件夹可以读取' };
    } catch (error) {
      if (error instanceof UserError) throw error;
      if (error.code === 'ENOENT') throw new UserError('找不到这个文件夹。', 'NOT_FOUND');
      if (error.code === 'EACCES' || error.code === 'EPERM') throw new UserError('没有权限读取这个文件夹。', 'ACCESS_DENIED');
      throw wrapError(error, { protocol: 'local' });
    }
  }

  async list(remotePath) {
    try {
      const directory = this.resolve(remotePath);
      const entries = await fsp.readdir(directory, { withFileTypes: true });
      const output = [];
      for (const entry of entries) {
        let stat;
        try {
          stat = await fsp.stat(path.join(directory, entry.name));
        } catch {
          continue;
        }
        const isDirectory = stat.isDirectory();
        if (ignoreEntry(entry.name, isDirectory)) continue;
        output.push({
          name: entry.name,
          path: joinRemotePath(remotePath, entry.name),
          isDirectory,
          size: isDirectory ? 0 : stat.size,
          mtimeMs: stat.mtimeMs,
          birthtimeMs: stat.birthtimeMs,
        });
      }
      return output;
    } catch (error) {
      if (error instanceof UserError) throw error;
      if (error.code === 'ENOENT') throw new UserError('找不到这个文件夹，它可能已被移动或删除。', 'NOT_FOUND');
      if (error.code === 'EACCES' || error.code === 'EPERM') throw new UserError('没有权限读取这个文件夹。', 'ACCESS_DENIED');
      throw wrapError(error, { protocol: 'local' });
    }
  }

  async createReadStream(remotePath, { start = 0, end = Infinity } = {}) {
    const full = this.resolve(remotePath);
    return fs.createReadStream(full, Number.isFinite(end) ? { start, end } : { start });
  }

  async close() {}
}

module.exports = { LocalAdapter };
