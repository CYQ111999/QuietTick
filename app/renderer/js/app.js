/** 应用入口：初始化、路由、检测回调、快捷键、命令面板 */
import { $, $$, toast } from './utils.js';
import { api } from './api.js';
import { appState, resetSession, recordDaily, dailyStats } from './state.js';
import { createPhoneTracker, readMonthlyAvg, writeMonthlyAvg } from './phone_tracker.js';
import { compactStorage, DEFAULT_RETENTION } from './retention.js';
import { FocusDetector } from './detector.js';
import { AlertManager } from './alerts.js';
import { MotivationEngine } from './motivation.js';
import { RewardVault } from './reward.js';
import { createRewardOverlay } from './pages/reward.js';
import { initPalette } from './palette.js';
import { applyTheme, isDark, onThemeChange, watchTheme } from './theme.js';
import { icon, hydrateIcons } from './icons.js';
import { createMonitorPage } from './pages/monitor.js';
import { createHistoryPage } from './pages/history.js';
import { createStatsPage } from './pages/stats.js';
import { createMotivationPage } from './pages/motivation.js';
import { createSettingsPage } from './pages/settings.js';
import { createHelpPage } from './pages/help.js';
import { initLang, onLangChange, tr } from './i18n.js';

const PAGE_META = {
  monitor: ['实时监控', '只统计离开与手机，摄像头本地检测'],
  history: ['历史记录', '所有提醒都保存在本机'],
  stats: ['数据统计', '看看学习时长与手机使用变化'],
  motivation: ['打卡激励', '任务、坚持天数与成就徽章'],
  settings: ['设置', '离席、手机检测与数据'],
  help: ['帮助', '使用说明与隐私说明']
};

// 旧版本遗留的姿态类记录不再展示，避免继续输出「驼背/前倾」等已移除状态
const LEGACY_STATES = new Set(['hunchback', 'lean', 'tilt', 'lookdown', 'offscreen', 'distracted']);
const activeRecords = (list) => (Array.isArray(list) ? list : []).filter((r) => !LEGACY_STATES.has(r.state));

/** 把 localStorage 与内存中的统计按分层策略压缩（明细 → 日摘要 → 月度平均） */
function runRetention() {
  const s = appState.settings || {};
  const r = compactStorage({
    daily: appState.phone?.daily || {},
    frameDaily: dailyStats(),
    monthly: readMonthlyAvg(),
    detailDays: s.general?.detailRetentionDays ?? DEFAULT_RETENTION.detailDays,
    summaryDays: s.general?.summaryRetentionDays ?? DEFAULT_RETENTION.summaryDays,
    cfg: {
      checkInMinutes: s.motivation?.checkInMinutes,
      phoneLimitMin: s.motivation?.phoneLimitMin,
      dailyGoalMinutes: s.goals?.studyMinutes
    }
  });
  if (appState.phone) appState.phone.daily = r.daily;
  try { localStorage.setItem('focusguard_daily_v2', JSON.stringify(r.daily)); } catch {}
  try { localStorage.setItem('focusguard_daily_stats', JSON.stringify(r.frameDaily)); } catch {}
  writeMonthlyAvg(r.monthly);
  return r.stats;
}

let currentPage = 'monitor';
let pages = {};
let lastAlertState = 'normal';
let lastTickAt = 0;

function route(page) {
  if (!PAGE_META[page]) return;
  currentPage = page;
  $$('.page').forEach((el) => el.classList.toggle('active', el.id === 'page-' + page));
  $$('.nav-item').forEach((el) => el.classList.toggle('active', el.dataset.page === page));
  $('#pageTitle').textContent = tr(PAGE_META[page][0]);
  $('#pageDesc').textContent = tr(PAGE_META[page][1]);
  pages[page]?.onShow?.();
}

function refreshThemeIcon() {
  $('#themeIcon').innerHTML = icon(isDark() ? 'sun' : 'moon');
}

function toggleTheme() {
  const next = isDark() ? 'light' : 'dark';
  applyTheme(next);
  if (appState.settings?.appearance) appState.settings.appearance.theme = next;
  api.setSettings({ appearance: { theme: next } }).catch(() => {});
  toast(next === 'dark' ? '已切换到深色外观' : '已切换到浅色外观');
}

async function init() {
  document.body.classList.add('platform-' + (api.platform || 'unknown'));
  hydrateIcons();

  try {
    appState.settings = await api.settings();
    appState.records = activeRecords(await api.recordList());
    $('#version').textContent = 'v' + (await api.version());
  } catch (err) {
    toast('初始化失败：' + err.message, 'err');
    return;
  }

  initLang(appState.settings);
  applyTheme(appState.settings.appearance?.theme || 'system');
  watchTheme();
  refreshThemeIcon();
  onThemeChange(() => {
    refreshThemeIcon();
    pages[currentPage]?.onShow?.();
  });

  appState.phone = createPhoneTracker({
    settings: () => appState.settings,
    api,
    popup: (state, message, opts) => api.popup(state, tr(message), { ...(opts || {}), title: opts?.title ? tr(opts.title) : undefined }),
    onRecordsDirty: () => api.recordList().then((list) => { appState.records = activeRecords(list); }).catch(() => {})
  });

  const detector = new FocusDetector({
    video: $('#video'),
    canvas: $('#overlay'),
    settings: appState.settings,
    onStatus: (msg) => { $('#monitorTip').textContent = msg; },
    onFrame: (frame) => {
      const now = Date.now();
      const dt = lastTickAt ? Math.min(2, Math.max(0, (now - lastTickAt) / 1000)) : 0;
      lastTickAt = now;
      appState.lastFrame = frame;
      recordDaily(frame.state);
      // 高度低头疑似用手机属于逐帧人脸判定，即使物体检测本帧未采样也要推进计时
      const phoneHit = !!frame.phoneDetected || !!frame.suspectedPhone;
      appState.phone.suspectMode = !!frame.suspectedPhone && !frame.phoneDetected;
      appState.phone.onFrame(phoneHit, now, frame.phoneSampled !== false || !!frame.suspectedPhone);
      appState.phone.tick(frame.state, appState.phone.using, dt, now);
      pages.monitor?.onFrame?.(frame);
      if (frame.state !== lastAlertState) {
        lastAlertState = frame.state;
        const snapshot = frame.state === 'normal' ? '' : detector.captureFrame();
        appState.alerts.handle(frame.state, frame.confidence, snapshot).catch(() => {});
        if (frame.state !== 'normal') {
          api.recordList().then((list) => { appState.records = activeRecords(list); }).catch(() => {});
        }
      }
    }
  });
  appState.detector = detector;

  appState.alerts = new AlertManager({
    settings: appState.settings,
    onUi: (info) => {
      if (info.message) toast(info.message, info.type || 'warn');
    }
  });

  appState.motivation = new MotivationEngine({
    getSources: () => ({ daily: appState.phone?.daily || {} }),
    getSettings: () => appState.settings,
    onMilestone: (m) => api.popup('normal', tr(m.message), {
      title: tr(m.title), color: m.color, seconds: m.seconds
    }).catch(() => {})
  });

  appState.rewardVault = new RewardVault();
  appState.rewardOverlay = createRewardOverlay({
    vault: appState.rewardVault,
    onGoMotivation: () => route('motivation')
  });
  appState.rewardOverlay.bind();

  const monitor = createMonitorPage();
  pages = {
    monitor,
    history: createHistoryPage(),
    stats: createStatsPage(),
    motivation: createMotivationPage(),
    settings: createSettingsPage(),
    help: createHelpPage()
  };
  Object.values(pages).forEach((p) => p.bind?.());

  onLangChange(() => route(currentPage));
  api.onNavigate?.((page) => route(page));
  $$('.nav-item').forEach((el) => el.addEventListener('click', () => route(el.dataset.page)));
  $$('[data-page]').forEach((el) => {
    if (!el.classList.contains('nav-item')) el.addEventListener('click', () => route(el.dataset.page));
  });
  $$('[data-win]').forEach((el) => el.addEventListener('click', () => api.windowControl(el.dataset.win)));
  $('#openDataBtn').addEventListener('click', async () => {
    const dirs = await api.paths();
    api.openPath(dirs.root);
  });
  $('#themeBtn').addEventListener('click', toggleTheme);

  const palette = initPalette(() => {
    const cmds = Object.keys(PAGE_META).map((k, i) => ({
      label: tr('前往 ') + tr(PAGE_META[k][0]),
      keywords: k + ' page',
      hint: '⌘' + (i + 1),
      run: () => route(k)
    }));
    cmds.push({
      label: tr(appState.running ? '停止监测' : '开始监测'),
      keywords: 'monitor start stop',
      run: () => pages.monitor.toggle()
    });
    cmds.push({
      label: tr('稍后提醒'),
      keywords: 'snooze',
      hint: 'S',
      run: () => appState.alerts.snooze(appState.settings.alerts.snoozeMinutes || 5)
    });
    cmds.push({
      label: tr(isDark() ? '切换到浅色外观' : '切换到深色外观'),
      keywords: 'theme dark light 主题',
      run: toggleTheme
    });
    cmds.push({
      label: tr('打开数据目录'),
      keywords: 'data folder 数据',
      run: async () => { const dirs = await api.paths(); api.openPath(dirs.root); }
    });
    return cmds;
  });
  $('#paletteBtn').addEventListener('click', () => palette.toggle());

  document.addEventListener('keydown', (e) => {
    if (/input|textarea|select/i.test(document.activeElement?.tagName || '')) return;
    if ((e.ctrlKey || e.metaKey) && /^[1-6]$/.test(e.key)) {
      e.preventDefault();
      route(Object.keys(PAGE_META)[Number(e.key) - 1]);
    }
    if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey) {
      appState.alerts.snooze(appState.settings.alerts.snoozeMinutes || 5);
    }
  });

  window.addEventListener('beforeunload', () => {
    if (appState.running) detector.stop();
  });

  route('monitor');
  const hash = (location.hash || '').replace(/^#/, '');
  if (PAGE_META[hash]) route(hash);
  resetSession();
  runRetention();
  appState.motivation.refresh();
  setInterval(() => appState.motivation?.refresh(), 5000);
  setInterval(() => { runRetention(); }, 6 * 3600 * 1000);
  window.addEventListener('focusguard:settings', () => runRetention());
}

init();
