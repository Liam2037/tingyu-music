'use strict';

class UserError extends Error {
  constructor(message, code = 'ARIA_ERROR', details) {
    super(message);
    this.name = 'UserError';
    this.code = code;
    this.details = details;
  }
}

function mapNetworkError(error, context = {}) {
  if (error instanceof UserError) return error;
  const raw = String(error?.message || error || '');
  const code = String(error?.code || '');
  const lower = raw.toLowerCase();
  if (code === 'ECONNREFUSED') {
    const hint = context.protocol === 'webdav' ? '地址或端口' : context.protocol === 'fnos' ? '飞牛 OS 地址（默认端口 5666）' : 'NAS 地址和端口';
    return new UserError(`连接被拒绝，请检查 ${hint} 是否正确、对应服务是否已开启。`, 'CONNECTION_REFUSED');
  }
  if (code === 'ENOTFOUND' || lower.includes('getaddrinfo')) {
    return new UserError('找不到这台设备，请检查主机名或 IP 地址。', 'HOST_NOT_FOUND');
  }
  if (code === 'ETIMEDOUT' || code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'UND_ERR_HEADERS_TIMEOUT' || lower.includes('timeout') || lower.includes('timed out')) {
    return new UserError('连接超时，请确认电脑或手机与 NAS 在同一个局域网内。', 'TIMEOUT');
  }
  if (code === 'EHOSTUNREACH' || code === 'ENETUNREACH') {
    return new UserError('无法到达 NAS，请确认它已开机并与当前设备处于同一网络。', 'UNREACHABLE');
  }
  if (/STATUS_LOGON_FAILURE|STATUS_WRONG_PASSWORD|logon failure|password.*(wrong|incorrect)|用户名或密码/.test(raw)) {
    return new UserError('用户名或密码不正确，请重新输入。', 'AUTH_FAILED');
  }
  if (/STATUS_BAD_NETWORK_NAME|bad network name|network name.*not.*found/i.test(raw)) {
    return new UserError(`找不到共享文件夹${context.share ? `「${context.share}」` : ''}，请检查名称是否正确。`, 'SHARE_NOT_FOUND');
  }
  if (/STATUS_ACCESS_DENIED|access denied|permission denied|EACCES|EPERM/i.test(raw)) {
    return new UserError('没有权限访问这个位置，请检查账号权限或换一个文件夹。', 'ACCESS_DENIED');
  }
  if (/certificate|self.signed|SELF_SIGNED|ERR_TLS|CERT_/i.test(raw)) {
    return new UserError('HTTPS 证书校验失败。局域网 NAS 建议使用 HTTP 地址；飞牛音乐默认使用 http://NAS地址:5666。', 'TLS_ERROR');
  }
  if (/fetch failed|socket|ECONNRESET|EPIPE/i.test(raw)) {
    return new UserError('与 NAS 的连接中断了，请确认网络稳定后重试。', 'NETWORK_ERROR');
  }
  return new UserError(raw || '操作失败，请稍后重试。', code || 'UNKNOWN');
}

module.exports = { UserError, mapNetworkError };
