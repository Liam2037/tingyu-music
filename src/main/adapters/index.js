'use strict';

const { LocalAdapter } = require('./local-adapter');
const { SmbAdapter } = require('./smb-adapter');
const { WebDAVAdapter } = require('./webdav-adapter');
const { FnOSAdapter } = require('./fnos-adapter');
const { Cloud115Adapter } = require('./cloud115-adapter');

function createAdapter(server, options = {}) {
  switch (server.protocol) {
    case 'local':
      return new LocalAdapter(server);
    case 'smb':
      return new SmbAdapter(server);
    case 'webdav':
      return new WebDAVAdapter(server);
    case 'fnos':
      return new FnOSAdapter(server, options);
    case '115':
      return new Cloud115Adapter(server, options);
    default:
      throw new Error(`Unknown adapter protocol: ${server.protocol}`);
  }
}

module.exports = { createAdapter, LocalAdapter, SmbAdapter, WebDAVAdapter, FnOSAdapter, Cloud115Adapter };
