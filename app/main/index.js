/** Electron 主进程：窗口、协议、IPC、通知、弹窗、托盘 */
const {
  app, BrowserWindow, ipcMain, protocol, Notification, screen, shell,
  systemPreferences, Menu, Tray, nativeImage, nativeTheme
} = require('electron');
const fs = require('fs');
const path = require('path');
// 开发/打包运行时都把用户数据与 Chromium 缓存固定到程序所在目录的 data/，避免写入 C 盘 AppData
const APP_ROOT = app.isPackaged ? path.dirname(process.execPath) : path.join(__dirname, '..', '..');
app.setPath('userData', path.join(APP_ROOT, 'data', 'electron'));

// 单实例锁：重复双击快捷方式时只唤起已有窗口，不再生成第二个托盘图标与检测进程
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.whenReady().then(() => app.quit());
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });
}
// 依赖统一放在 runtime/node_modules，加入全局模块搜索路径（供整个主进程使用）
require('module').globalPaths.push(path.join(__dirname, '..', '..', 'runtime', 'node_modules'));
const P = require('./persistence');
const { STATES } = require('./constants');

const UI_TEXT = {
  zh: { open: '打开主窗口', stats: '查看今日统计', quit: '退出（停止监测）', adjust: ' · 该调整了' },
  en: { open: 'Open Main Window', stats: 'View Today\'s Stats', quit: 'Quit (Stop Monitoring)', adjust: ' · Time to adjust' }
};
const uiText = () => UI_TEXT[P.getSettings()?.general?.language === 'en' ? 'en' : 'zh'];
const stateLabel = (key) => {
  const info = STATES[key] || STATES.normal;
  return P.getSettings()?.general?.language === 'en' ? info.labelEn : info.label;
};

const RENDERER_DIR = path.join(__dirname, '..', 'renderer');
const ASSETS_DIR = app.isPackaged
  ? path.join(process.resourcesPath, 'fg-assets')
  : path.join(__dirname, '..', '..', 'resources');

const isDev = process.argv.includes('--dev');
const isMac = process.platform === 'darwin';

// 后台常驻：禁止 Chromium 在窗口隐藏/最小化时把定时器节流到 1Hz，
// 否则摄像头检测帧率骤降，手机使用时长与有效学习时长会统计失真。
for (const sw of [
  'disable-background-timer-throttling',
  'disable-backgrounding-occluded-windows',
  'disable-renderer-backgrounding'
]) app.commandLine.appendSwitch(sw);

protocol.registerSchemesAsPrivileged([
  { scheme: 'focusguard', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, allowServiceWorkers: false } }
]);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.tflite': 'application/octet-stream'
};

function resolveResource(pathname) {
  let rel = pathname.replace(/^\/+/, '');
  if (!rel) rel = 'index.html';
  let base = RENDERER_DIR;
  if (rel.startsWith('assets/')) {
    base = ASSETS_DIR;
    rel = rel.slice('assets/'.length);
  }
  const file = path.resolve(base, rel);
  if (!file.startsWith(base)) return null;
  return file;
}

function registerProtocol() {
  protocol.handle('focusguard', async (request) => {
    const url = new URL(request.url);
    const file = resolveResource(decodeURIComponent(url.pathname));
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return new Response('FocusGuard: 404 ' + url.pathname, { status: 404, headers: { 'Content-Type': 'text/plain' } });
    }
    const ext = path.extname(file).toLowerCase();
    const data = await fs.promises.readFile(file);
    return new Response(data, { headers: { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' } });
  });
}

let mainWindow = null;
let popupWindow = null;
let tray = null;
let lastTrayStatus = '';

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1020,
    minHeight: 680,
    title: '静刻 QuietTick',
    icon: app.isPackaged
      ? path.join(process.resourcesPath, 'fg-assets', 'tray.png')
      : path.join(__dirname, '..', '..', 'resources', 'icons', 'quiet-tick.ico'),
    // macOS 用系统原生红绿灯（hiddenInset），其他平台保留自绘窗口按钮
    frame: isMac,
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: isMac ? { x: 19, y: 21 } : undefined,
    backgroundColor: '#F4F3EF',
    show: !P.getSettings().general.startMinimized,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false
    }
  });
  mainWindow.webContents.setBackgroundThrottling(false);

  const pageArg = (process.argv.find((a) => a.startsWith('--page=')) || '').slice(7);
  mainWindow.loadURL('focusguard://local/index.html' + (pageArg ? '#' + pageArg : ''));
  if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' });

  mainWindow.on('close', (e) => {
    if (P.getSettings().general.closeToTray && !app.isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

/* ---------- 提醒弹窗（无边框圆角卡片） ---------- */
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function popupHtml({ title, message, color }) {
  const dark = nativeTheme.shouldUseDarkColors;
  const bg = dark ? 'rgba(30,31,34,.97)' : 'rgba(255,255,255,.98)';
  const ink = dark ? '#F2F3F5' : '#16181D';
  const sub = dark ? '#B4B9C2' : '#4E545E';
  const line = dark ? 'rgba(255,255,255,.12)' : 'rgba(22,24,29,.10)';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box}
    html,body{margin:0;height:100vh;background:transparent;overflow:hidden;
      font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}
    .card{position:relative;height:100vh;border-radius:14px;background:${bg};border:1px solid ${line};
      display:flex;align-items:center;gap:14px;padding:18px 20px}
    .dot{width:10px;height:10px;border-radius:50%;background:${color};box-shadow:0 0 0 4px ${color}26;flex:none}
    h3{margin:0 0 5px;font-size:15px;font-weight:600;color:${ink};letter-spacing:.2px}
    p{margin:0;font-size:12.5px;color:${sub};line-height:1.55}
    .brand{position:absolute;right:16px;top:12px;font-size:10.5px;color:${sub};opacity:.65}
  </style></head><body><div class="card"><span class="dot"></span>
    <div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(message)}</p></div>
    <span class="brand">静刻 QuietTick</span></div></body></html>`;
}

function showPopup(stateKey, message, opts = {}) {
  const info = STATES[stateKey] || STATES.normal;
  const title = opts.title || `${stateLabel(stateKey)}${uiText().adjust}`;
  const color = opts.color || info.color;
  const seconds = Math.max(2, Math.min(60, Number(opts.seconds) || 6));
  const W = 384, H = 124;

  if (!popupWindow || popupWindow.isDestroyed()) {
    popupWindow = new BrowserWindow({
      width: W,
      height: H,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      hasShadow: true,
      webPreferences: { nodeIntegration: false, contextIsolation: true }
    });
    popupWindow.setMenu(null);
    popupWindow.on('closed', () => { popupWindow = null; });
  }
  const display = screen.getPrimaryDisplay().workArea;
  popupWindow.setBounds({
    x: display.x + display.width - W - 20,
    y: display.y + display.height - H - 20,
    width: W,
    height: H
  });
  popupWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(popupHtml({ title, message, color })));
  popupWindow.showInactive();
  if (popupWindow._timer) clearTimeout(popupWindow._timer);
  popupWindow._timer = setTimeout(() => {
    if (popupWindow && !popupWindow.isDestroyed()) popupWindow.hide();
  }, seconds * 1000);
  return true;
}

/** 静音红线：工作室环境绝对安静，系统通知一律不发出（即使旧配置残留为 true） */
function sendNotification() {
  return false;
}

/* ---------- IPC ---------- */
function registerIpc() {
  const h = (name, fn) => ipcMain.handle(name, async (_e, ...args) => {
    try { return { ok: true, data: await fn(...args) }; }
    catch (err) { return { ok: false, error: err.message }; }
  });

  h('app:settings', () => P.getSettings());
  h('app:setSettings', (patch) => {
    const s = P.setSettings(patch);
    updateTray(lastTrayStatus);
    return s;
  });
  h('app:resetSettings', () => P.resetSettings());
  h('app:setBaseline', (baseline) => P.setBaseline(baseline));
  h('app:paths', () => P.DIRS);
  h('storage:info', () => P.storageInfo());
  h('storage:cleanup', () => P.cleanup());
  h('app:openPath', (p) => shell.openPath(p));
  h('app:version', () => app.getVersion());
  h('app:assetUrl', (name) => path.join(ASSETS_DIR, name));
  h('app:trayStatus', (text) => { lastTrayStatus = String(text || ''); updateTray(lastTrayStatus); return true; });

  h('system:cameraStatus', () =>
    process.platform === 'darwin' ? systemPreferences.getMediaAccessStatus('camera') : 'granted');
  h('system:requestCamera', async () =>
    process.platform === 'darwin' ? await systemPreferences.askForMediaAccess('camera') : true);
  h('system:autoStart', (enabled) => {
    P.setSettings({ general: { autoStart: !!enabled } });
    app.setLoginItemSettings({ openAtLogin: !!enabled, openAsHidden: true });
    return app.getLoginItemSettings().openAtLogin;
  });

  h('dataset:list', () => P.listSamples());
  h('dataset:save', (payload) => P.saveSample(payload));
  h('dataset:image', (sample) => P.sampleImageUrl(sample));
  h('dataset:relabel', (id, label) => P.relabelSample(id, label));
  h('dataset:delete', (id) => P.deleteSample(id));
  h('dataset:clear', () => P.clearDataset());

  h('model:list', () => P.listModels());
  h('model:get', (id) => P.getModel(id));
  h('model:save', (model) => P.saveModel(model));
  h('model:delete', (id) => P.deleteModel(id));

  h('record:list', () => P.listRecords());
  h('record:add', (record) => P.addRecord(record));
  h('record:update', (id, patch) => P.updateRecord(id, patch));
  h('record:clear', () => P.clearRecords());
  h('record:snapshot', (dataUrl) => P.saveSnapshot(dataUrl));
  h('record:snapshotUrl', (rel) => P.snapshotUrl(rel));
  h('record:export', () => P.exportCsv());

  h('alert:popup', (stateKey, message, opts) => showPopup(stateKey, message, opts || {}));
  h('alert:notification', (stateKey, message, opts) => sendNotification(stateKey, message, opts || {}));

  ipcMain.on('window:control', (_e, action) => {
    if (!mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    if (action === 'maximize') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
    if (action === 'close') mainWindow.close();
  });
}

/* ---------- 托盘 ---------- */
function trayIconPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'fg-assets', 'tray.png')
    : path.join(__dirname, '..', '..', 'resources', 'icons', 'quiet-tick-64.png');
}

function updateTray(status) {
  if (!tray || tray.isDestroyed()) return;
  const t = uiText();
  tray.setToolTip(status ? `QuietTick · ${status}` : 'QuietTick');
  const items = [];
  if (status) items.push({ label: status, enabled: false });
  items.push({ label: t.open, click: () => mainWindow && mainWindow.show() });
  items.push({ label: t.stats, click: () => {
    if (!mainWindow) return;
    mainWindow.show();
    mainWindow.webContents.send('app:navigate', 'stats');
  } });
  items.push({ type: 'separator' });
  items.push({ label: t.quit, click: () => { app.isQuitting = true; app.quit(); } });
  tray.setContextMenu(Menu.buildFromTemplate(items));
}

function createTray() {
  try {
    let img = nativeImage.createFromPath(trayIconPath());
    if (img.isEmpty()) img = nativeImage.createEmpty();
    else img = img.resize({ width: 18, height: 18 });
    tray = new Tray(img);
    updateTray('');
    tray.on('click', () => mainWindow && (mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show()));
  } catch { /* 托盘失败不影响主功能 */ }
}

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;
  registerProtocol();
  createWindow();
  registerIpc();
  createTray();
  if (P.getSettings().general.autoCleanup !== false) P.cleanup();
  // 长时间挂后台时定期清理明细文件，避免 records.json 与快照无限增长
  setInterval(() => {
    try { if (P.getSettings().general.autoCleanup !== false) P.cleanup(); } catch {}
  }, 6 * 3600 * 1000);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else mainWindow && mainWindow.show();
  });
});

app.on('before-quit', () => { app.isQuitting = true; });
app.on('window-all-closed', () => { if (!isMac) app.quit(); });
