'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, ipcMain, dialog, safeStorage, shell, screen, nativeTheme, clipboard } = require('electron');
const { ConfigStore } = require('./config-store');
const { SecretBox } = require('./secret-box');
const { Library } = require('./library');
const { MetadataFill } = require('./metadata-fill');
const { Net115Auth } = require('./net115-auth');
const { MediaServer } = require('./media-server');
const { discoverLan } = require('./discovery');
const { UserError } = require('./errors');
const { Updater } = require('./updater');
const UPDATE_CONFIG = require('./update-config');
const { WINDOW_CORNER_RADIUS, roundedShapeRects } = require('./window-shape');

const APP_NAME = '听屿音乐';
// Keep the legacy Windows AppUserModelID so existing pins and notifications keep working.
const APP_ID = 'com.ariamusic.player';
// The rename must not orphan a user's NAS connections, playlists or encrypted secrets.
const LEGACY_USER_DATA_NAME = 'Aria Music';

// Windows 11 (22H2+, build 22621) can composite the real desktop wallpaper
// behind a window with Mica. We keep the window itself opaque elsewhere and
// paint the in-app satin wallpaper fallback. ARIA_BACKDROP_MATERIAL=acrylic is
// available for manual comparison; Mica is the calmer, less GPU-hungry default.
function preferredBackdropMaterial() {
  if (process.platform !== 'win32') return '';
  const build = Number(String(process.getSystemVersion() || '').split('.')[2] || 0);
  if (!(build >= 22621)) return '';
  const requested = String(process.env.ARIA_BACKDROP_MATERIAL || '').toLowerCase();
  return requested === 'acrylic' ? 'acrylic' : requested === 'none' ? '' : 'mica';
}
const BACKDROP_MATERIAL = preferredBackdropMaterial();

if (process.env.ARIA_USER_DATA_DIR) {
  app.setPath('userData', path.resolve(process.env.ARIA_USER_DATA_DIR));
} else {
  app.setPath('userData', path.join(app.getPath('appData'), LEGACY_USER_DATA_NAME));
}
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

let mainWindow = null;
let store = null;
let library = null;
let metadataFill = null;
let net115Auth = null;
let mediaServer = null;
let updater = null;
let updateFirstCheckTimer = null;
let updateCheckInterval = null;
let quitting = false;
let cleanupStarted = false;

// Native Windows caption buttons in the Window Controls Overlay. Keeping them
// out of the DOM means Chromium's drag-region hit-testing can never swallow a
// click, and Windows gets to handle Snap Layouts, hover and accessibility.
const TITLEBAR_HEIGHT = 36;
const DARK_TITLEBAR_OVERLAY = { color: '#00000000', symbolColor: '#c9c6d6', height: TITLEBAR_HEIGHT };
const LIGHT_TITLEBAR_OVERLAY = { color: '#00000000', symbolColor: '#474354', height: TITLEBAR_HEIGHT };

function logLine(message) {
  // Diagnostics live in userData/logs/aria.log. Never log request params:
  // server.test/server.save contain the NAS password.
  try {
    if (!app.isReady()) return;
    const dir = path.join(app.getPath('userData'), 'logs');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'aria.log'), `[${new Date().toISOString()}] ${message}\n`, 'utf8');
  } catch { /* logging must never break the app */ }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function resourcePath(...parts) {
  if (app.isPackaged) return path.join(process.resourcesPath, ...parts);
  return path.join(__dirname, '..', '..', 'resources', ...parts);
}

function assetPath(...parts) {
  return path.join(__dirname, '..', 'renderer', 'assets', ...parts);
}

function sendEvent(event) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('aria:event', event);
  }
}

// A transparent (layered) Electron window reports isFullScreen() === false even
// after F11 fills the display. Treat both the native flags and "covers its
// whole display" as maximized chrome so the CSS corner radius still clears.
function isWindowFullscreenVisual() {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (mainWindow.isFullScreen()) return true;
  const bounds = mainWindow.getBounds();
  const display = screen.getDisplayMatching(bounds);
  return bounds.x <= display.bounds.x && bounds.y <= display.bounds.y
    && bounds.width >= display.bounds.width && bounds.height >= display.bounds.height;
}

function isWindowChromeMaximized() {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  return mainWindow.isMaximized() || isWindowFullscreenVisual();
}

let windowShapeQueued = false;
let windowShapeErrorLogged = false;

// CSS can only round the web contents. DWM paints Mica behind the full
// rectangular HWND, so the outer corners stayed square (1.1.3 bug). Apply a
// real Win32 window region around the same 28px curve; maximize / fullscreen
// use the full rectangle so the window snaps edge-to-edge again.
function refreshWindowShape() {
  if (!mainWindow || mainWindow.isDestroyed() || process.platform !== 'win32' || !BACKDROP_MATERIAL) return;
  if (typeof mainWindow.setShape !== 'function') return;
  try {
    const [width, height] = mainWindow.getContentSize();
    if (!width || !height) return;
    const rects = isWindowChromeMaximized()
      ? [{ x: 0, y: 0, width, height }]
      : roundedShapeRects(width, height, WINDOW_CORNER_RADIUS);
    mainWindow.setShape(rects);
  } catch (error) {
    if (!windowShapeErrorLogged) {
      windowShapeErrorLogged = true;
      logLine(`setShape failed: ${error?.message || error}`);
    }
  }
}

function scheduleWindowShape() {
  if (windowShapeQueued || !mainWindow || mainWindow.isDestroyed()) return;
  windowShapeQueued = true;
  setImmediate(() => {
    windowShapeQueued = false;
    refreshWindowShape();
  });
}

function friendlyError(error) {
  if (error instanceof UserError) return { message: error.message, code: error.code };
  return { message: error?.message || '操作失败，请稍后重试。', code: error?.code || 'UNKNOWN' };
}

async function cleanup() {
  if (cleanupStarted) return;
  cleanupStarted = true;
  try { metadataFill?.cancel(); } catch { /* ignore */ }
  try { await library?.closeAll(); } catch { /* ignore */ }
  try { await mediaServer?.stop(); } catch { /* ignore */ }
}

async function invoke(method, params = {}) {
  switch (method) {
    case 'app.bootstrap': {
      const state = store.getState();
      return {
        ...state,
        version: app.getVersion(),
        platform: 'desktop',
        isPackaged: app.isPackaged,
        userDataDir: app.getPath('userData'),
        capabilities: { localFolder: true, discovery: true, windowControls: true, fnos: true, acrylic: Boolean(BACKDROP_MATERIAL), updates: Boolean(updater) },
        update: updater ? updater.getSnapshot() : null,
      };
    }
    case 'app.openQQGroup': {
      // Fixed destination only — the renderer cannot ask the main process to
      // open arbitrary custom-scheme URLs. mqqapi's group card is what QQ's
      // own group jump page uses; QQ will show the group's Join button.
      const group = '777682935';
      const scheme = `mqqapi://card/show_pslcard?src_type=internal&version=1&uin=${group}&card_type=group&source=qrcode`;
      try {
        await shell.openExternal(scheme);
        return { ok: true, group };
      } catch (error) {
        try { clipboard.writeText(group); } catch { /* clipboard is best-effort */ }
        throw new UserError(`没能打开 QQ。群号 ${group} 已复制，请在 QQ 里粘贴群号加入。`, 'QQ_GROUP_OPEN_FAILED');
      }
    }
    case 'server.test': {
      return library.testServer(params.server || {});
    }
    case 'server.save': {
      const saved = store.upsertServer(params.server || {});
      await library.invalidateAdapter(saved.id);
      return { server: saved };
    }
    case 'server.remove': {
      const id = String(params.id || '');
      await library.invalidateAdapter(id);
      store.removeServer(id);
      return { ok: true };
    }
    case 'server.scan': {
      if (metadataFill?.isRunning()) throw new UserError('正在补全封面和歌词，请稍候再扫描资料库。', 'METADATA_SCAN_IN_PROGRESS');
      const result = await library.scanServer(String(params.id || ''));
      return { result, library: store.getState() };
    }
    case 'server.scanFolder': {
      if (metadataFill?.isRunning()) throw new UserError('正在补全封面和歌词，请稍候再扫描资料库。', 'METADATA_SCAN_IN_PROGRESS');
      const result = await library.scanFolder(String(params.id || ''), params.path || '/', { recursive: params.recursive !== false });
      return { result, library: store.getState() };
    }
    case 'metadata.gaps': {
      if (!metadataFill) throw new UserError('当前环境不支持扫描封面和歌词。', 'NOT_SUPPORTED');
      return metadataFill.inspect(params.serverId ? String(params.serverId) : null);
    }
    case 'metadata.scan': {
      if (!metadataFill) throw new UserError('当前环境不支持扫描封面和歌词。', 'NOT_SUPPORTED');
      if (library.scanning.size) throw new UserError('正在扫描音乐文件夹，请稍候再补全封面和歌词。', 'SCAN_IN_PROGRESS');
      const ids = Array.isArray(params.ids) ? [...new Set(params.ids.map(String))] : [];
      const result = await metadataFill.scan(ids, { onProgress: (event) => sendEvent({ type: 'metadata-scan', ...event }) });
      return { result, library: store.getState() };
    }
    case 'metadata.cancel': {
      metadataFill?.cancel();
      return { ok: true };
    }
    case 'netdisk.115.start': {
      if (!net115Auth) throw new UserError('当前环境不支持 115 网盘登录。', 'NOT_SUPPORTED');
      return net115Auth.start({ serverId: params.serverId || null });
    }
    case 'netdisk.115.poll': {
      if (!net115Auth) throw new UserError('当前环境不支持 115 网盘登录。', 'NOT_SUPPORTED');
      const result = await net115Auth.poll(String(params.sessionId || ''));
      if (result.server && library) await library.invalidateAdapter(result.server.id);
      return result;
    }
    case 'netdisk.115.cancel': {
      net115Auth?.cancel(String(params.sessionId || ''));
      return { ok: true };
    }
    case 'server.browse': {
      return library.browse(String(params.id || ''), params.path || '/');
    }
    case 'discover': {
      const devices = await discoverLan((progress) => sendEvent({ type: 'discover', ...progress }));
      return { devices };
    }
    case 'folder.pickLocal': {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: '选择本机音乐文件夹',
        properties: ['openDirectory'],
        buttonLabel: '选择此文件夹',
      });
      if (result.canceled || !result.filePaths.length) return { canceled: true };
      return { canceled: false, path: result.filePaths[0] };
    }
    case 'cover.get': {
      const track = store.getTrack(String(params.id || ''));
      if (!track) return null;
      const cover = store.readCover(track);
      if (!cover) return null;
      const mime = cover.ext === 'png' ? 'image/png' : cover.ext === 'webp' ? 'image/webp' : 'image/jpeg';
      try {
        const data = fs.readFileSync(cover.file);
        return `data:${mime};base64,${data.toString('base64')}`;
      } catch {
        return null;
      }
    }
    case 'favorite.set': {
      const favorites = store.setFavorite(String(params.trackId || ''), Boolean(params.favorite));
      return { favorites };
    }
    case 'stream.info': {
      const trackId = String(params.trackId || '');
      const track = store.getTrack(trackId);
      if (!track) throw new UserError('找不到这首音乐，请重新同步资料库。', 'TRACK_NOT_FOUND');
      await mediaServer.start();
      return {
        rawUrl: mediaServer.urlFor(trackId),
        transcodeBaseUrl: mediaServer.transcodeUrlFor(trackId),
        transcodeAvailable: Boolean(mediaServer.ffmpegPath),
        size: track.size || 0,
      };
    }
    case 'stream.prefetch': {
      const prefetched = mediaServer.prefetch(String(params.trackId || ''));
      return { ok: prefetched };
    }
    case 'lyric.get': {
      return library.getLyrics(String(params.trackId || ''));
    }
    case 'window.state': {
      return { maximized: isWindowChromeMaximized() };
    }
    case 'update.status': {
      if (!updater) throw new UserError('当前平台不支持在线更新。', 'UPDATE_UNSUPPORTED');
      return updater.getSnapshot();
    }
    case 'update.check': {
      if (!updater) throw new UserError('当前平台不支持在线更新。', 'UPDATE_UNSUPPORTED');
      return updater.check({ reason: params.reason === 'auto' ? 'auto' : 'manual' });
    }
    case 'update.download': {
      if (!updater) throw new UserError('当前平台不支持在线更新。', 'UPDATE_UNSUPPORTED');
      return updater.download();
    }
    case 'update.cancel': {
      if (!updater) throw new UserError('当前平台不支持在线更新。', 'UPDATE_UNSUPPORTED');
      return updater.cancelDownload();
    }
    case 'update.install': {
      if (!updater) throw new UserError('当前平台不支持在线更新。', 'UPDATE_UNSUPPORTED');
      const state = await updater.install();
      // Let the "installing" state paint before the window closes. The
      // bootstrapper waits for this process to exit before touching files.
      setTimeout(() => app.quit(), 900);
      return state;
    }
    case 'update.notified': {
      if (!updater) throw new UserError('当前平台不支持在线更新。', 'UPDATE_UNSUPPORTED');
      return updater.acknowledgeNotice();
    }
    case 'update.openDownload': {
      if (!updater) throw new UserError('当前平台不支持在线更新。', 'UPDATE_UNSUPPORTED');
      const url = updater.getManualDownloadUrl();
      if (!url) throw new UserError('当前没有可下载的更新安装包，请先检查更新。', 'UPDATE_NOT_AVAILABLE');
      await shell.openExternal(url);
      return { ok: true };
    }
    default:
      throw new UserError(`未知的操作：${method}`, 'UNKNOWN_METHOD');
  }
}

function startUpdateSchedule() {
  // No feed configured (or malformed config): stay quiet automatically; the
  // manual "检查更新" entry still explains the problem.
  if (!updater || !updater.isConfigured()) return;
  const envFirst = Number(process.env.ARIA_UPDATE_FIRST_CHECK_MS);
  const envInterval = Number(process.env.ARIA_UPDATE_CHECK_INTERVAL_MS);
  const firstDelay = Number.isFinite(envFirst) && envFirst >= 0 ? envFirst : 4200;
  const interval = Number.isFinite(envInterval) && envInterval >= 1000 ? envInterval : 4 * 60 * 60 * 1000;
  updateFirstCheckTimer = setTimeout(() => {
    updateFirstCheckTimer = null;
    updater?.check({ reason: 'auto' }).catch(() => {});
  }, firstDelay);
  updateCheckInterval = setInterval(() => {
    updater?.check({ reason: 'auto' }).catch(() => {});
  }, interval);
}

function registerIpc() {
  ipcMain.handle('aria:invoke', async (_event, method, params) => {
    try {
      return { ok: true, data: await invoke(String(method || ''), params || {}) };
    } catch (error) {
      const info = friendlyError(error);
      logLine(`invoke failed: ${method} [${info.code}] ${info.message}${error?.stack ? ` | ${String(error.stack).split('\n').slice(0, 4).join(' | ')}` : ''}`);
      if (process.env.ARIA_DEBUG) console.error('[aria invoke]', method, error);
      return { ok: false, error: info };
    }
  });
  ipcMain.on('aria:window', (_event, action) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (action === 'minimize') mainWindow.minimize();
    else if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize(); else mainWindow.maximize();
    } else if (action === 'close') mainWindow.close();
  });
  ipcMain.on('aria:window-theme', (_event, theme) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (process.platform === 'win32') nativeTheme.themeSource = theme === 'light' ? 'light' : 'dark';
    if (process.platform === 'win32' || process.platform === 'linux') {
      mainWindow.setTitleBarOverlay(theme === 'light' ? LIGHT_TITLEBAR_OVERLAY : DARK_TITLEBAR_OVERLAY);
    }
  });
}

function createWindow() {
  // Fit the initial window to the screen that currently has the cursor. On
  // 1366×768 laptops the old fixed 1440×920 window extended past the desktop,
  // hiding the bottom and making the window controls feel unavailable.
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const area = display.workArea;
  const width = Math.max(720, Math.min(1440, area.width - 40));
  const height = Math.max(540, Math.min(920, area.height - 40));
  const windowOptions = {
    width,
    height,
    minWidth: 720,
    minHeight: 540,
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + (area.height - height) / 2),
    show: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...DARK_TITLEBAR_OVERLAY },
    resizable: true,
    minimizable: true,
    maximizable: true,
    fullscreenable: true,
    thickFrame: true,
    // On Win11 Mica builds use a transparent, layered window so CSS can give
    // the outer window the same soft 26px corner radius as the dialogs.
    transparent: Boolean(BACKDROP_MATERIAL),
    ...(BACKDROP_MATERIAL
      ? { backgroundColor: '#00000000', backgroundMaterial: BACKDROP_MATERIAL }
      : { backgroundColor: '#0b0a11' }),
    title: APP_NAME,
    icon: assetPath('icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  };
  mainWindow = new BrowserWindow(windowOptions);
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
    mainWindow.once('ready-to-show', () => {
      mainWindow.show();
      scheduleWindowShape();
    });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    logLine(`did-fail-load code=${errorCode} desc=${errorDescription} url=${String(validatedURL || '').slice(0, 200)}`);
  });
  let resizing = false;
  let resizeEndTimer = null;
  const notifyResizing = (active) => {
    if (resizing === active) return;
    resizing = active;
    sendEvent({ type: 'window', resizing: active });
  };
  mainWindow.on('will-resize', () => { clearTimeout(resizeEndTimer); notifyResizing(true); });
  mainWindow.on('resize', () => {
    clearTimeout(resizeEndTimer);
    notifyResizing(true);
    resizeEndTimer = setTimeout(() => notifyResizing(false), 170);
  });
  mainWindow.on('resized', () => { clearTimeout(resizeEndTimer); notifyResizing(false); });
  const notifyWindowState = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    sendEvent({ type: 'window', maximized: isWindowChromeMaximized() });
    scheduleWindowShape();
  };
  for (const name of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) {
    mainWindow.on(name, notifyWindowState);
  }
  mainWindow.on('resize', notifyWindowState);
  mainWindow.webContents.on('unresponsive', () => logLine('renderer unresponsive'));
  mainWindow.webContents.on('responsive', () => logLine('renderer responsive again'));
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    logLine(`render-process-gone reason=${details?.reason} exitCode=${details?.exitCode}`);
    // Recover from a crashed/killed renderer instead of leaving a dead window.
    if (!quitting && details?.reason !== 'clean-exit') {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.reload();
      }, 800);
    }
  });
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (process.env.ARIA_DEBUG && input.key === 'F12' && !input.control && !input.alt) {
      mainWindow.webContents.toggleDevTools();
      return;
    }
    if (input.key === 'F11' && !input.control && !input.alt) {
      event.preventDefault();
      mainWindow.setFullScreen(!isWindowFullscreenVisual());
      return;
    }
    if (!(input.control || input.meta)) return;
    let next = mainWindow.webContents.getZoomFactor();
    if (input.key === '+' || input.key === '=') next += 0.1;
    else if (input.key === '-' || input.key === '_') next -= 0.1;
    else if (input.key === '0') next = 1;
    else return;
    event.preventDefault();
    mainWindow.webContents.setZoomFactor(Math.max(0.75, Math.min(1.5, Math.round(next * 100) / 100)));
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(async () => {
  try {
    const userData = app.getPath('userData');
    logLine(`startup version=${app.getVersion()} electron=${process.versions.electron} packaged=${app.isPackaged}`);
    store = new ConfigStore(userData, new SecretBox(safeStorage));
    library = new Library(store);
    metadataFill = new MetadataFill(store, library, { log: (message) => logLine(message) });
    net115Auth = new Net115Auth(store, { log: (message) => logLine(message) });
    library.on('event', sendEvent);
    let ffmpegPath = process.env.ARIA_FFMPEG_PATH || resourcePath('bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
    if (!fs.existsSync(ffmpegPath) && process.env.ARIA_FFMPEG_PATH === undefined) {
      const fallback = path.join(__dirname, '..', '..', 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe');
      if (fs.existsSync(fallback)) ffmpegPath = fallback;
      else ffmpegPath = null;
    }
    mediaServer = new MediaServer(library, { ffmpegPath, cacheDir: path.join(userData, 'transcode-cache') });
    logLine(`media server ready; ffmpeg=${ffmpegPath ? 'yes' : 'no'}`);
    // Updates are a Windows-only feature. Development builds stay quiet unless
    // an explicit test feed is configured, so ordinary `npm start` runs keep
    // their existing sidebar unchanged.
    const updatesSupported = process.platform === 'win32' && (app.isPackaged || Boolean(UPDATE_CONFIG.feedUrl));
    if (updatesSupported) {
      const installDir = path.dirname(process.execPath);
      const installed = app.isPackaged && fs.existsSync(path.join(installDir, 'Uninstall Tingyu Music.exe'));
      updater = new Updater({
        currentVersion: app.getVersion(),
        feedUrl: UPDATE_CONFIG.feedUrl,
        publicKey: UPDATE_CONFIG.publicKey,
        // Node's fetch gives us redirect:'manual' (Electron net.fetch cancels
        // manual redirects), so every redirect hop can be re-validated as HTTPS
        // before the updater reads a single byte from it.
        fetchImpl: (url, init) => fetch(url, init),
        updatesDir: path.join(userData, 'updates'),
        // ARIA_UPDATE_DEV=1 lets the update UI run from `electron .` in tests;
        // real installs require both a packaged build and the NSIS uninstaller.
        canAutoInstall: process.platform === 'win32' && (installed || process.env.ARIA_UPDATE_DEV === '1'),
        appExePath: process.execPath,
        log: (message) => logLine(message),
      });
      updater.on('state', (state) => sendEvent({ type: 'update', state }));
    }
    registerIpc();
    createWindow();
    startUpdateSchedule();
  } catch (error) {
    logLine(`startup failed: ${error?.stack || error}`);
    dialog.showErrorBox('听屿音乐启动失败', error?.message || String(error));
    app.quit();
  }
});

app.on('before-quit', (event) => {
  if (updateFirstCheckTimer) { clearTimeout(updateFirstCheckTimer); updateFirstCheckTimer = null; }
  if (updateCheckInterval) { clearInterval(updateCheckInterval); updateCheckInterval = null; }
  if (quitting) return;
  event.preventDefault();
  quitting = true;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    app.exit(0);
  };
  cleanup().catch(() => {}).finally(finish);
  // Never let a stuck network stream prevent the window from closing.
  setTimeout(finish, 2500);
});

app.on('window-all-closed', () => { app.quit(); });

app.on('child-process-gone', (_event, details) => {
  logLine(`child-process-gone type=${details?.type} reason=${details?.reason} exitCode=${details?.exitCode}`);
});

process.on('uncaughtException', (error) => {
  logLine(`uncaughtException: ${error?.stack || error}`);
  if (process.env.ARIA_DEBUG) console.error('[uncaught]', error);
});
process.on('unhandledRejection', (error) => {
  logLine(`unhandledRejection: ${error?.stack || error}`);
  if (process.env.ARIA_DEBUG) console.error('[unhandledRejection]', error);
});
