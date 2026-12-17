'use strict';

const SMB2 = require('@marsaud/smb2');
const { UserError } = require('../errors');
const { normalizeRemotePath, joinRemotePath, ignoreEntry, wrapError } = require('./base');

function toSmbPath(remotePath) {
  return normalizeRemotePath(remotePath).replace(/^\/+/, '').replace(/\//g, '\\');
}

class SmbAdapter {
  constructor(server) {
    this.server = server;
    this.protocol = 'smb';
    this.client = null;
  }

  connect() {
    if (!this.client) {
      try {
        this.client = new SMB2({
          share: `\\\\${this.server.host}\\${this.server.share}`,
          domain: this.server.domain || '',
          username: this.server.username || '',
          password: this.server.password || '',
          port: Number(this.server.port) || 445,
          autoCloseTimeout: 0,
          packetConcurrency: 8,
        });
      } catch (error) {
        throw new UserError('SMB 共享配置不正确，请检查主机和共享文件夹名称。', 'SMB_CONFIG');
      }
    }
    return this.client;
  }

  async test() {
    try {
      const items = await this.connect().readdir('', { stats: true });
      if (!Array.isArray(items)) throw new Error('SMB 返回了意外的数据');
      return { ok: true, message: 'SMB 共享连接成功' };
    } catch (error) {
      throw wrapError(error, { protocol: 'smb', share: this.server.share });
    }
  }

  async list(remotePath) {
    try {
      const path = normalizeRemotePath(remotePath);
      const items = await this.connect().readdir(toSmbPath(path), { stats: true });
      const output = [];
      for (const item of items || []) {
        const isDirectory = typeof item.isDirectory === 'function' ? item.isDirectory() : Boolean(item.isDirectory);
        if (ignoreEntry(item.name, isDirectory)) continue;
        output.push({
          name: item.name,
          path: joinRemotePath(path, item.name),
          isDirectory,
          size: isDirectory ? 0 : Number(item.size) || 0,
          mtimeMs: item.mtime instanceof Date ? item.mtime.getTime() : null,
          birthtimeMs: item.birthtime instanceof Date ? item.birthtime.getTime() : null,
        });
      }
      return output;
    } catch (error) {
      throw wrapError(error, { protocol: 'smb', share: this.server.share });
    }
  }

  async createReadStream(remotePath, { start = 0, end = Infinity } = {}) {
    try {
      const options = { start };
      if (Number.isFinite(end)) options.end = end;
      return await new Promise((resolve, reject) => {
        this.connect().createReadStream(toSmbPath(remotePath), options, (error, stream) => {
          if (error) reject(wrapError(error, { protocol: 'smb', share: this.server.share }));
          else resolve(stream);
        });
      });
    } catch (error) {
      throw wrapError(error, { protocol: 'smb', share: this.server.share });
    }
  }

  async close() {
    if (!this.client) return;
    try {
      this.client.disconnect();
    } catch {
      // Ignore disconnect failures during shutdown.
    }
    this.client = null;
  }
}

module.exports = { SmbAdapter, toSmbPath };
