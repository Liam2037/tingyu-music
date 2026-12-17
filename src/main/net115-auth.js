'use strict';

const crypto = require('node:crypto');
const QRCode = require('qrcode');
const { UserError } = require('./errors');
const { load115Sdk } = require('./vendor115');

const UA = 'Mozilla/5.0 AppleWebKit/600 Chrome/124.0 115pan-node/1.0';
const TOKEN_URL = 'https://qrcodeapi.115.com/api/1.0/web/1.0/token/';
const STATUS_URL = 'https://qrcodeapi.115.com/get/status/';
const QR_LOGIN_URL = 'https://qrcodeapi.115.com/app/1.0/web/1.0/login/qrcode/';
const SESSION_TTL = 10 * 60 * 1000;

function requestHeaders(extra = {}) {
  return {
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9',
    'User-Agent': UA,
    Referer: 'https://115.com/',
    ...extra,
  };
}

async function jsonFetch(url, options = {}) {
  const response = await fetch(url, { ...options, headers: requestHeaders(options.headers) });
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* non-JSON error body */ }
  return { response, data, text };
}

class Net115Auth {
  constructor(store, options = {}) {
    this.store = store;
    this.log = options.log || (() => {});
    this.sessions = new Map();
  }

  _prune() {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (now - session.createdAt > SESSION_TTL) this.sessions.delete(id);
    }
  }

  async start({ serverId = null } = {}) {
    this._prune();
    let result;
    try { result = await jsonFetch(`${TOKEN_URL}?_=${Date.now()}`, { signal: AbortSignal.timeout(15000) }); }
    catch (error) { throw new UserError(`无法连接 115 网盘登录服务：${error?.message || '网络异常'}`, '115_AUTH_NETWORK'); }
    const payload = result.data;
    if (!result.response.ok || !payload || Number(payload.state) !== 1 || !payload.data?.uid) {
      throw new UserError(payload?.message || '115 网盘没有返回登录二维码，请稍后重试。', '115_AUTH_TOKEN_FAILED');
    }
    const uid = String(payload.data.uid);
    const time = payload.data.time;
    const sign = String(payload.data.sign || '');
    const content = String(payload.data.qrcode || `https://115.com/scan/dg-${uid}`);
    let qrDataUrl;
    try {
      qrDataUrl = await QRCode.toDataURL(content, { errorCorrectionLevel: 'M', margin: 2, width: 264 });
    } catch (error) {
      throw new UserError(`生成二维码失败：${error?.message || '未知错误'}`, '115_QR_FAILED');
    }
    const id = crypto.randomUUID();
    // A login attempt only needs the latest few sessions; forget the oldest.
    while (this.sessions.size >= 5) this.sessions.delete(this.sessions.keys().next().value);
    this.sessions.set(id, { uid, time, sign, serverId: serverId ? String(serverId) : null, createdAt: Date.now(), failures: 0 });
    return { sessionId: id, qrDataUrl };
  }

  async _cookieFromScan(uid) {
    let result;
    try {
      const sdk = await load115Sdk();
      const client = new sdk.P115Client();
      result = await client.loginQrcodeScanResult(uid, 'web');
    } catch (error) {
      this.log(`115 QR exchange failed: ${error?.message || error}`);
    }
    let rawCookie = result?.data?.cookie || result?.data?.cookies;
    if (!rawCookie) {
      try {
        const fallback = await jsonFetch(QR_LOGIN_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ account: uid }).toString(),
          signal: AbortSignal.timeout(15000),
        });
        rawCookie = fallback.data?.data?.cookie || fallback.data?.data?.cookies;
      } catch { /* handled below */ }
    }
    if (!rawCookie || typeof rawCookie !== 'object') {
      throw new UserError('115 网盘没有返回登录凭据，请重新生成二维码再试。', '115_AUTH_COOKIE_FAILED');
    }
    const picked = {};
    for (const [key, value] of Object.entries(rawCookie)) {
      const upper = key.toUpperCase();
      if (['UID', 'CID', 'SEID', 'KID'].includes(upper) && value != null && String(value)) picked[upper] = String(value);
    }
    if (!picked.UID || !picked.CID || !picked.SEID) {
      throw new UserError('115 网盘登录凭据不完整，请重新扫码。', '115_AUTH_COOKIE_INCOMPLETE');
    }
    return picked;
  }

  async poll(sessionId) {
    this._prune();
    const session = this.sessions.get(String(sessionId || ''));
    if (!session) return { status: 'expired' };
    let response;
    let payload;
    try {
      const url = new URL(STATUS_URL);
      url.searchParams.set('uid', session.uid);
      url.searchParams.set('time', String(session.time));
      url.searchParams.set('sign', session.sign);
      url.searchParams.set('_', String(Date.now()));
      const result = await jsonFetch(url.toString(), { signal: AbortSignal.timeout(12000) });
      response = result.response;
      payload = result.data;
      if (response.ok) session.failures = 0;
    } catch (error) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') return { status: 'waiting' };
      session.failures = (session.failures || 0) + 1;
      if (session.failures >= 3) throw new UserError('无法连接 115 网盘登录服务，请检查网络后重试。', '115_AUTH_NETWORK');
      return { status: 'waiting' };
    }
    if (this.sessions.get(String(sessionId)) !== session) return { status: 'canceled' };
    if (!response.ok) {
      session.failures = (session.failures || 0) + 1;
      if (session.failures >= 3) throw new UserError(`115 网盘登录服务返回 HTTP ${response.status}。`, '115_AUTH_HTTP_ERROR');
      return { status: 'waiting' };
    }
    if (!payload) return { status: 'waiting' };
    if (Number(payload.state) === 0) {
      this.sessions.delete(String(sessionId));
      return { status: 'expired' };
    }
    const code = Number(payload.data?.status);
    if (code === 1) return { status: 'scanned' };
    if (code === -1) { this.sessions.delete(String(sessionId)); return { status: 'expired' }; }
    if (code === -2) { this.sessions.delete(String(sessionId)); return { status: 'canceled' }; }
    if (code !== 2) return { status: 'waiting' };

    const cookie = await this._cookieFromScan(session.uid);
    if (this.sessions.get(String(sessionId)) !== session) return { status: 'canceled' };
    // Verify the new cookie with a cheap signed-in request before saving it.
    try {
      const sdk = await load115Sdk();
      const client = new sdk.P115Client(Object.entries(cookie).map(([k, v]) => `${k}=${v}`).join('; '));
      const status = await client.loginStatus();
      if (status && Number(status.state) === 0) {
        throw new UserError('115 网盘登录验证没有通过，请重新扫码。', '115_AUTH_VERIFY_FAILED');
      }
    } catch (error) {
      if (error instanceof UserError) throw error;
      this.log(`115 login verify failed: ${error?.message || error}`);
      throw new UserError('115 网盘登录验证失败，请重新扫码。', '115_AUTH_VERIFY_FAILED');
    }
    const existing = session.serverId ? this.store.getServer(session.serverId) : null;
    let saved;
    try {
      saved = this.store.upsertServer({
        ...(existing ? { id: existing.id, name: existing.name || '115 网盘' } : { name: '115 网盘' }),
        protocol: '115',
        password: Object.entries(cookie).map(([k, v]) => `${k}=${v}`).join('; '),
      });
    } catch (error) {
      throw new UserError(error?.message || '无法保存 115 网盘登录状态。', '115_AUTH_SAVE_FAILED');
    }
    this.sessions.delete(String(sessionId));
    return { status: 'authorized', server: saved };
  }

  cancel(sessionId) {
    this.sessions.delete(String(sessionId || ''));
  }
}

module.exports = { Net115Auth };
