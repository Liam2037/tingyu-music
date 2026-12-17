'use strict';

// Lightweight Windows updater for the NSIS package built by
// scripts/build-desktop.mjs. It checks a static latest.json, downloads the
// installer with progress, verifies its size + SHA-256, then asks the
// bootstrapper in packaging/TingyuSetupLauncher.cs to wait for this process to
// exit, install silently and restart the new version.

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const { UserError } = require('./errors');
const {
  UpdateManifestError,
  MAX_MANIFEST_BYTES,
  normalizeFeedUrl,
  normalizeManifest,
  compareVersions,
  resolveUpdateUrl,
} = require('./update-manifest');

const CHECK_TIMEOUT_MS = 15_000;
const DOWNLOAD_IDLE_TIMEOUT_MS = 60_000;
const MAX_REDIRECTS = 5;
const PROGRESS_INTERVAL_MS = 200;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const DOWNLOAD_PREFIX = 'Tingyu-Music-Setup-';
const STATE_FILE_NAME = 'state.json';

class UpdateError extends UserError {
  constructor(message, code = 'UPDATE_FAILED') {
    super(message, code);
    this.name = 'UpdateError';
  }
}

function friendlyFetchError(error, { context = 'check', timedOut = false } = {}) {
  if (error instanceof UserError || error instanceof UpdateManifestError) return error;
  if (timedOut) {
    return new UpdateError(
      context === 'download' ? '下载更新超时，请检查网络后重试。' : '连接更新服务超时，请稍后重试。',
      'UPDATE_TIMEOUT',
    );
  }
  const raw = String(error?.message || error || '');
  if (/ERR_CERT|ERR_SSL|certificate|SELF_SIGNED|CERT_/i.test(raw)) {
    return new UpdateError('更新服务的 HTTPS 证书校验失败，已取消连接。', 'UPDATE_TLS');
  }
  if (/ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ERR_TIMED_OUT|ERR_PROXY|ERR_ADDRESS_UNREACHABLE|ERR_NETWORK|failed to fetch|fetch failed|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ECONNRESET|socket/i.test(raw)) {
    return new UpdateError('无法连接更新服务，请检查网络后重试。', 'UPDATE_NETWORK');
  }
  return new UpdateError(
    context === 'download' ? '下载更新失败，请稍后重试。' : '检查更新失败，请稍后重试。',
    'UPDATE_FAILED',
  );
}

function installerFileName(version) {
  // parseVersion only allows [0-9A-Za-z.+-], but sanitize defensively because
  // the name becomes a local path component.
  const safe = String(version || '').replace(/[^0-9A-Za-z.+-]/g, '_');
  return `${DOWNLOAD_PREFIX}${safe}.exe`;
}

function defaultLaunchInstaller(installerPath, { env }) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(installerPath, ['/S'], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env,
      });
    } catch (error) {
      reject(error);
      return;
    }
    let settled = false;
    child.once('error', (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
    child.once('spawn', () => {
      if (settled) return;
      settled = true;
      child.unref();
      resolve();
    });
  });
}

async function readTextLimited(response, maxBytes) {
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new UpdateError('更新服务返回的信息过大，已取消。', 'UPDATE_MANIFEST_TOO_LARGE');
    }
    return text;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch { /* ignore */ }
        throw new UpdateError('更新服务返回的信息过大，已取消。', 'UPDATE_MANIFEST_TOO_LARGE');
      }
      chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
    }
  } finally {
    try { reader.releaseLock(); } catch { /* ignore */ }
  }
  return Buffer.concat(chunks).toString('utf8');
}

class Updater extends EventEmitter {
  constructor({
    currentVersion,
    feedUrl = '',
    publicKey = '',
    fetchImpl,
    updatesDir,
    canAutoInstall = false,
    appExePath = '',
    processId = process.pid,
    processEnv = process.env,
    log = () => {},
    now = () => Date.now(),
    launchInstaller = null,
    stateFile = '',
    maxRedirects = MAX_REDIRECTS,
    checkTimeoutMs = CHECK_TIMEOUT_MS,
    idleTimeoutMs = DOWNLOAD_IDLE_TIMEOUT_MS,
    progressIntervalMs = PROGRESS_INTERVAL_MS,
  } = {}) {
    super();
    if (typeof fetchImpl !== 'function') throw new TypeError('Updater requires fetchImpl');
    if (!updatesDir) throw new TypeError('Updater requires updatesDir');
    this.currentVersion = String(currentVersion || '');
    this.publicKey = String(publicKey || '').trim();
    this.fetchImpl = fetchImpl;
    this.updatesDir = updatesDir;
    this.canAutoInstall = Boolean(canAutoInstall);
    this.appExePath = appExePath;
    this.processId = processId;
    this.processEnv = processEnv;
    this.log = typeof log === 'function' ? log : () => {};
    this.now = now;
    this.launchInstaller = launchInstaller || defaultLaunchInstaller;
    this.stateFile = stateFile || path.join(updatesDir, STATE_FILE_NAME);
    this.maxRedirects = maxRedirects;
    this.checkTimeoutMs = checkTimeoutMs;
    this.idleTimeoutMs = idleTimeoutMs;
    this.progressIntervalMs = progressIntervalMs;

    this.feedUrl = '';
    this.feedConfigError = null;
    try {
      this.feedUrl = normalizeFeedUrl(feedUrl);
    } catch (error) {
      this.feedConfigError = error.message || '更新服务地址配置不正确。';
    }
    if (this.publicKey) {
      // Fail early on an obviously malformed public key; the check reports a
      // clear message and no manifest can ever pass verification.
      try {
        const key = crypto.createPublicKey({
          key: Buffer.from(this.publicKey.replace(/\s+/g, ''), 'base64'),
          format: 'der',
          type: 'spki',
        });
        if (key.asymmetricKeyType !== 'ed25519') throw new Error('not ed25519');
      } catch {
        this.feedConfigError = '更新公钥配置无效，请联系开发者。';
        this.publicKey = '';
        this.publicKeyInvalid = true;
      }
    }

    this.notifiedVersion = '';
    const saved = this._readStateFile();
    if (saved && typeof saved.notifiedVersion === 'string') this.notifiedVersion = saved.notifiedVersion;

    this._checkPromise = null;
    this._downloadPromise = null;
    this._abortController = null;
    this._cancelRequested = false;

    this.state = {
      status: 'idle',
      info: null,
      latestVersion: null,
      progress: null,
      error: null,
      checkedAt: null,
    };
  }

  isConfigured() {
    return Boolean(this.feedUrl) && !this.feedConfigError;
  }

  getSnapshot() {
    const s = this.state;
    const info = s.info ? {
      version: s.info.version,
      notes: s.info.notes,
      publishedAt: s.info.publishedAt,
      size: s.info.size,
      sha256: s.info.sha256,
      url: s.info.url,
    } : null;
    return {
      status: s.status,
      currentVersion: this.currentVersion,
      info,
      latestVersion: s.latestVersion,
      progress: s.progress ? { ...s.progress } : null,
      error: s.error ? { ...s.error } : null,
      checkedAt: s.checkedAt,
      configured: this.isConfigured(),
      configError: this.feedConfigError,
      canAutoInstall: this.canAutoInstall,
      notify: Boolean(s.status === 'available' && info && this.notifiedVersion !== info.version),
    };
  }

  _setState(patch) {
    this.state = { ...this.state, ...patch };
    this.emit('state', this.getSnapshot());
  }

  _setError(error, context) {
    const mapped = error instanceof UpdateError || error instanceof UpdateManifestError || error instanceof UserError
      ? error
      : friendlyFetchError(error, { context });
    this._setState({
      status: 'error',
      progress: null,
      error: {
        message: mapped.message || '更新失败，请稍后重试。',
        code: mapped.code || 'UPDATE_FAILED',
        context,
      },
    });
    return mapped;
  }

  _readStateFile() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.stateFile, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  _writeStateFile() {
    try {
      fs.mkdirSync(path.dirname(this.stateFile), { recursive: true });
      const temp = `${this.stateFile}.tmp`;
      fs.writeFileSync(temp, JSON.stringify({ notifiedVersion: this.notifiedVersion }), 'utf8');
      fs.renameSync(temp, this.stateFile);
    } catch (error) {
      this.log(`update state file write failed: ${error?.message || error}`);
    }
  }

  /**
   * The user has now seen the "new version" prompt. Remember it per version so
   * the same release does not pop up on every launch. A later release prompts
   * again.
   */
  acknowledgeNotice() {
    if (this.state.status === 'available' && this.state.info) {
      if (this.notifiedVersion !== this.state.info.version) {
        this.notifiedVersion = this.state.info.version;
        this._writeStateFile();
      }
    }
    return this.getSnapshot();
  }

  getManualDownloadUrl() {
    const info = this.state.info;
    if (!info || !info.url) return null;
    try {
      return resolveUpdateUrl(info.url).href;
    } catch {
      return null;
    }
  }

  getInstallerPath(version = this.state.info?.version) {
    if (!version) return null;
    return path.join(this.updatesDir, installerFileName(version));
  }

  async check({ reason = 'manual' } = {}) {
    if (this.feedConfigError) {
      this._setState({ status: 'error', info: null, latestVersion: null, progress: null, error: null });
      this._setError(new UpdateError(this.feedConfigError, 'UPDATE_CONFIG_INVALID'), 'check');
      return this.getSnapshot();
    }
    if (!this.feedUrl) {
      this._setState({ status: 'error', info: null, latestVersion: null, progress: null, error: null });
      this._setError(new UpdateError('当前版本尚未配置更新服务，暂时无法在线检查更新。', 'UPDATE_NOT_CONFIGURED'), 'check');
      return this.getSnapshot();
    }
    if (this._checkPromise) {
      await this._checkPromise;
      return this.getSnapshot();
    }
    if (this._downloadPromise || ['downloading', 'ready', 'installing'].includes(this.state.status)) {
      return this.getSnapshot();
    }
    if (this.state.status === 'available' && this.state.info) {
      // A periodic background check must notice a newer release even when the
      // previous one was dismissed and is still being offered. Manual checks
      // just re-open the existing offer from the renderer.
      if (reason === 'auto') return this.refreshAvailable();
      return this.getSnapshot();
    }

    this._checkPromise = this._runCheck(reason).catch((error) => {
      // _runCheck handles its own failures; this is a last-resort guard.
      this._setState({ status: 'error', progress: null, info: null, latestVersion: null });
      this._setError(error, 'check');
    }).finally(() => { this._checkPromise = null; });
    await this._checkPromise;
    return this.getSnapshot();
  }

  /**
   * Silent refresh while an update is already offered. If a newer version has
   * been published it replaces the offer (and prompts again); otherwise the
   * existing offer is left untouched. Failures never discard the offer.
   */
  async refreshAvailable() {
    if (!this.isConfigured()) return this.getSnapshot();
    if (this._checkPromise || this._downloadPromise || this.state.status !== 'available' || !this.state.info) return this.getSnapshot();
    const run = (async () => {
      try {
        const manifest = await this._fetchManifest();
        const offered = this.state.info?.version;
        if (!offered || this.state.status !== 'available') return;
        if (compareVersions(manifest.version, this.currentVersion) > 0 && compareVersions(manifest.version, offered) > 0) {
          this._setState({
            status: 'available', info: manifest, latestVersion: manifest.version,
            checkedAt: new Date(this.now()).toISOString(), error: null, progress: null,
          });
          this.log(`update refresh found newer version=${manifest.version}`);
        }
      } catch (error) {
        this.log(`update refresh failed (kept ${this.state.info?.version || 'current offer'}) code=${error?.code || 'UNKNOWN'} message=${error?.message || error}`);
      }
    })();
    this._checkPromise = run.finally(() => { this._checkPromise = null; });
    await this._checkPromise;
    return this.getSnapshot();
  }

  async _fetchManifest() {
    let timedOut = false;
    const controller = new AbortController();
    const timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch { /* ignore */ } }, this.checkTimeoutMs);
    try {
      const cacheBusted = new URL(this.feedUrl);
      cacheBusted.searchParams.set('_ts', String(this.now()));
      const { response, finalUrl } = await this._fetchFollowingRedirects(cacheBusted.href, {
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
        signal: controller.signal,
      });
      if (!response.ok) {
        try { await response.body?.cancel?.(); } catch { /* ignore */ }
        throw new UpdateError(`更新服务暂时不可用（HTTP ${response.status}）。`, 'UPDATE_HTTP');
      }
      const text = await readTextLimited(response, MAX_MANIFEST_BYTES);
      let raw;
      try {
        raw = JSON.parse(text.replace(/^\uFEFF/, ''));
      } catch {
        throw new UpdateError('更新服务返回的信息格式不正确。', 'UPDATE_MANIFEST_INVALID');
      }
      if (this.publicKeyInvalid) throw new UpdateError('更新公钥配置无效，请联系开发者。', 'UPDATE_BAD_PUBLIC_KEY');
      return normalizeManifest(raw, { manifestUrl: finalUrl, publicKey: this.publicKey });
    } catch (error) {
      throw friendlyFetchError(error, { context: 'check', timedOut });
    } finally {
      clearTimeout(timer);
    }
  }

  async _runCheck(reason) {
    this._setState({ status: 'checking', info: null, latestVersion: null, progress: null, error: null });
    try {
      const manifest = await this._fetchManifest();
      const cmp = compareVersions(manifest.version, this.currentVersion);
      const checkedAt = new Date(this.now()).toISOString();
      if (cmp > 0) {
        this._setState({ status: 'available', info: manifest, latestVersion: manifest.version, checkedAt, error: null, progress: null });
        this.log(`update check reason=${reason} current=${this.currentVersion} latest=${manifest.version} result=available`);
      } else {
        this._setState({ status: 'up-to-date', info: null, latestVersion: manifest.version, checkedAt, error: null, progress: null });
        this.log(`update check reason=${reason} current=${this.currentVersion} latest=${manifest.version} result=up-to-date`);
      }
    } catch (error) {
      const mapped = friendlyFetchError(error, { context: 'check' });
      this._setState({
        status: 'error', info: null, latestVersion: null, progress: null,
        checkedAt: new Date(this.now()).toISOString(),
        error: {
          message: mapped.message || '检查更新失败，请稍后重试。',
          code: mapped.code || 'UPDATE_CHECK_FAILED',
          context: 'check',
        },
      });
      this.log(`update check failed code=${mapped.code || 'UNKNOWN'} message=${mapped.message || error}`);
    }
  }

  async _fetchFollowingRedirects(url, { headers, signal }) {
    let current = url;
    for (let redirect = 0; redirect <= this.maxRedirects; redirect++) {
      const response = await this.fetchImpl(current, { method: 'GET', headers, signal, redirect: 'manual' });
      if (!REDIRECT_STATUSES.has(response.status)) return { response, finalUrl: current };
      const location = response.headers.get('location');
      try { await response.body?.cancel?.(); } catch { /* ignore */ }
      if (!location) throw new UpdateError('更新服务的重定向信息不完整。', 'UPDATE_REDIRECT');
      current = resolveUpdateUrl(location, current).href;
    }
    throw new UpdateError('更新服务重定向次数过多，已取消连接。', 'UPDATE_TOO_MANY_REDIRECTS');
  }

  /**
   * Start (or resume) downloading the offered update in the background. The
   * call returns immediately with the fresh snapshot; progress is pushed via
   * the "state" event. Use waitForDownload() from tests/CLI code.
   */
  download() {
    if (this._downloadPromise) return this.getSnapshot();
    const s = this.state;
    const info = s.info;
    const canDownload = Boolean(info) && (s.status === 'available' || (s.status === 'error' && s.error?.context === 'download'));
    if (!canDownload) {
      if (s.status === 'ready') return this.getSnapshot();
      throw new UpdateError('当前没有可下载的更新，请先检查更新。', 'UPDATE_NOT_AVAILABLE');
    }
    this._cancelRequested = false;
    this._setState({ status: 'downloading', error: null, progress: { percent: 0, transferred: 0, total: info.size } });
    this._downloadPromise = this._runDownload(info).catch((error) => {
      // _runDownload handles its own failures; this is a last-resort guard.
      this._setState({ status: 'error', progress: null });
      this._setError(error, 'download');
    }).finally(() => {
      this._downloadPromise = null;
      this._cancelRequested = false;
      this._abortController = null;
    });
    return this.getSnapshot();
  }

  async waitForDownload() {
    if (this._downloadPromise) await this._downloadPromise;
    return this.getSnapshot();
  }

  async cancelDownload() {
    if (!this._downloadPromise) return this.getSnapshot();
    this._cancelRequested = true;
    try { this._abortController?.abort(); } catch { /* ignore */ }
    try { await this._downloadPromise; } catch { /* _runDownload never rejects normally */ }
    return this.getSnapshot();
  }

  async _fileMatches(filePath, info) {
    try {
      const stat = await fsp.stat(filePath);
      if (!stat.isFile() || stat.size !== info.size) return false;
      const hash = crypto.createHash('sha256');
      for await (const chunk of fs.createReadStream(filePath)) hash.update(chunk);
      return hash.digest('hex') === info.sha256;
    } catch {
      return false;
    }
  }

  async _cleanupOldDownloads(keepFinalPath) {
    let entries = [];
    try { entries = await fsp.readdir(this.updatesDir); } catch { return; }
    for (const name of entries) {
      if (!name.startsWith(DOWNLOAD_PREFIX) || !/\.exe(?:\.part)?$/i.test(name)) continue;
      const full = path.join(this.updatesDir, name);
      if (full === keepFinalPath || full === `${keepFinalPath}.part`) continue;
      try { await fsp.rm(full, { force: true }); } catch { /* ignore */ }
    }
  }

  async _runDownload(info) {
    const finalPath = this.getInstallerPath(info.version);
    const partPath = `${finalPath}.part`;
    let controller = null;
    let idleTimer = null;
    let idleTimedOut = false;
    let file = null;
    let reader = null;
    let lastEmit = 0;
    let received = 0;
    const stopIdle = () => { if (idleTimer) { clearInterval(idleTimer); clearTimeout(idleTimer); idleTimer = null; } };
    const armIdle = () => {
      stopIdle();
      if (!(this.idleTimeoutMs > 0)) return;
      idleTimer = setTimeout(() => {
        idleTimedOut = true;
        try { controller?.abort(); } catch { /* ignore */ }
      }, this.idleTimeoutMs);
    };

    try {
      await fsp.mkdir(this.updatesDir, { recursive: true });
      await this._cleanupOldDownloads(finalPath);

      // A previous launch may already have downloaded and verified this exact
      // installer. Re-check it in place instead of downloading 180+ MB again.
      if (await this._fileMatches(finalPath, info)) {
        this._setState({ status: 'ready', progress: null, error: null });
        this.log(`update ready from existing verified installer version=${info.version}`);
        return;
      }
      await fsp.rm(finalPath, { force: true });
      await fsp.rm(partPath, { force: true });

      let currentUrl = info.url;
      let response = null;
      for (let redirect = 0; redirect <= this.maxRedirects; redirect++) {
        controller = new AbortController();
        this._abortController = controller;
        armIdle();
        const result = await this.fetchImpl(currentUrl, {
          method: 'GET',
          headers: { Accept: 'application/octet-stream' },
          redirect: 'manual',
          signal: controller.signal,
        });
        if (!REDIRECT_STATUSES.has(result.status)) { response = result; break; }
        const location = result.headers.get('location');
        try { await result.body?.cancel?.(); } catch { /* ignore */ }
        if (!location) throw new UpdateError('更新下载地址的重定向信息不完整。', 'UPDATE_REDIRECT');
        currentUrl = resolveUpdateUrl(location, currentUrl).href;
      }
      if (!response) throw new UpdateError('更新下载地址重定向次数过多。', 'UPDATE_TOO_MANY_REDIRECTS');
      if (!response.ok) {
        const status = response.status;
        try { await response.body?.cancel?.(); } catch { /* ignore */ }
        throw new UpdateError(`更新安装包下载失败（HTTP ${status}）。`, 'UPDATE_DOWNLOAD_HTTP');
      }
      const declaredHeader = response.headers.get('content-length');
      const declared = declaredHeader === null ? NaN : Number(declaredHeader);
      if (Number.isFinite(declared) && declared > 0 && declared !== info.size) {
        try { await response.body?.cancel?.(); } catch { /* ignore */ }
        throw new UpdateError('安装包大小与更新信息不一致，已取消下载。', 'UPDATE_SIZE_MISMATCH');
      }
      if (!response.body || typeof response.body.getReader !== 'function') {
        throw new UpdateError('更新服务没有返回安装包内容。', 'UPDATE_EMPTY_RESPONSE');
      }

      reader = response.body.getReader();
      file = await fsp.open(partPath, 'w');
      const hash = crypto.createHash('sha256');
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
        received += chunk.length;
        if (received > info.size) {
          throw new UpdateError('下载的安装包超出预期大小，已取消下载。', 'UPDATE_SIZE_MISMATCH');
        }
        hash.update(chunk);
        await file.write(chunk);
        armIdle();
        const timestamp = this.now();
        if (timestamp - lastEmit >= this.progressIntervalMs) {
          lastEmit = timestamp;
          const percent = Math.min(100, Math.floor((received / info.size) * 100));
          this._setState({ progress: { percent, transferred: received, total: info.size } });
        }
      }
      await file.close();
      file = null;

      if (received !== info.size) {
        throw new UpdateError('下载的安装包不完整，请检查网络后重试。', 'UPDATE_SIZE_MISMATCH');
      }
      const digest = hash.digest('hex');
      if (digest !== info.sha256) {
        throw new UpdateError('安装包校验失败，文件可能已损坏，请重新下载。', 'UPDATE_HASH_MISMATCH');
      }
      await fsp.rm(finalPath, { force: true });
      await fsp.rename(partPath, finalPath);
      stopIdle();
      this._setState({ status: 'ready', progress: null, error: null });
      this.log(`update downloaded version=${info.version} bytes=${received}`);
    } catch (error) {
      stopIdle();
      if (file) { try { await file.close(); } catch { /* ignore */ } }
      try { await reader?.cancel?.(); } catch { /* ignore */ }
      try { await fsp.rm(partPath, { force: true }); } catch { /* ignore */ }
      if (this._cancelRequested) {
        this._setState({ status: 'available', progress: null, error: null });
        this.log(`update download cancelled version=${info.version}`);
      } else {
        const mapped = friendlyFetchError(error, { context: 'download', timedOut: idleTimedOut });
        this._setState({
          status: 'error', progress: null, info,
          error: {
            message: mapped.message || '下载更新失败，请稍后重试。',
            code: mapped.code || 'UPDATE_DOWNLOAD_FAILED',
            context: 'download',
          },
        });
        this.log(`update download failed code=${mapped.code || 'UNKNOWN'} message=${mapped.message || error}`);
      }
    }
  }

  _installerEnv() {
    return {
      ...this.processEnv,
      TINGYU_UPDATE_WAIT_PID: String(this.processId),
      TINGYU_UPDATE_RESTART_EXE: this.appExePath,
    };
  }

  /**
   * Verify the downloaded installer once more, tell the bootstrapper to wait
   * for this process, and launch it detached. The caller is responsible for
   * quitting the app right after this resolves.
   */
  async install() {
    const s = this.state;
    if (s.status !== 'ready' || !s.info) {
      throw new UpdateError('当前没有已下载完成的更新，请先下载更新。', 'UPDATE_NOT_READY');
    }
    if (!this.canAutoInstall) {
      throw new UpdateError('当前版本无法自动安装更新，请手动下载新版本安装包。', 'UPDATE_NOT_INSTALLABLE');
    }
    const info = s.info;
    const installerPath = this.getInstallerPath(info.version);
    if (!(await this._fileMatches(installerPath, info))) {
      try { await fsp.rm(installerPath, { force: true }); } catch { /* ignore */ }
      const failure = new UpdateError('更新安装包校验失败，请重新下载。', 'UPDATE_HASH_MISMATCH');
      this._setState({
        status: 'error', progress: null,
        error: { message: failure.message, code: failure.code, context: 'download' },
      });
      throw failure;
    }
    this._setState({ status: 'installing', progress: null, error: null });
    try {
      await this.launchInstaller(installerPath, { env: this._installerEnv(), info: { ...info } });
    } catch (error) {
      this._setState({ status: 'ready', progress: null, error: null });
      this.log(`update installer launch failed: ${error?.message || error}`);
      throw new UpdateError('无法启动更新安装程序，请稍后重试或手动下载新版本。', 'UPDATE_INSTALL_LAUNCH');
    }
    this.log(`update install launched version=${info.version} waitPid=${this.processId}`);
    return this.getSnapshot();
  }
}

module.exports = {
  Updater,
  UpdateError,
  installerFileName,
  friendlyFetchError,
  defaultLaunchInstaller,
};
