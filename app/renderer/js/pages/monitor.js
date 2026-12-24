/** 实时监控页：画面、状态、时间线、手机次数/时长、今日有效学习 */
import { $, $$, toast, fmtClock, dayKey } from '../utils.js';
import { api } from '../api.js';
import { STATES } from '../constants.js';
import { appState, focusRatio, elapsedSeconds, tickStats, resetSession } from '../state.js';
import { fmtDuration } from '../phone_tracker.js';
import { buildSessionReward, badgesUnlockedSince } from '../reward.js';
import { icon } from '../icons.js';
import { tr } from '../i18n.js';

const RING_C = 2 * Math.PI * 52;
let lastUi = 0;
let lastState = '';
let lastTimeline = 0;
let lastStudyUi = 0;

function btnHtml(iconName, text) {
  return `${icon(iconName)}<span class="btn-text">${text}</span>`;
}

function setStatus(state, confidence) {
  const info = STATES[state] || STATES.normal;
  const dot = $('#statusDot');
  dot.style.background = info.color;
  dot.style.boxShadow = `0 0 0 4px ${info.color}26`;
  $('#statusLabel').textContent = info.label;
  $('#statusSub').textContent = info.desc;
  $('#confBar').style.width = Math.round(confidence * 100) + '%';
  $('#confBar').style.background = info.color;
  $('#confText').textContent = Math.round(confidence * 100) + '%';
}

function refreshMetrics() {
  const s = appState.session;
  const d = appState.phone?.day(dayKey(Date.now())) || { studySec: 0, phoneSec: 0, phoneCount: 0 };
  $('#mStudy').textContent = (d.studySec / 60).toFixed(1) + ' 分';
  $('#mPhoneCount').textContent = String(d.phoneCount);
  $('#mPhoneTime').textContent = fmtDuration(d.phoneSec);
  $('#mFocus').textContent = s.frames ? Math.round(focusRatio() * 100) + '%' : '--';
  const mins = Math.floor(elapsedSeconds() / 60);
  $('#mDuration').textContent = mins + ' 分';
  $('#mStreak').textContent = Math.floor((s.maxStreak / Math.max(1, s.frames || 1)) * elapsedSeconds() / 60) + ' 分';
  const mv = appState.motivation?.snapshot?.();
  if (mv && $('#motivMini')) {
    $('#motivMini').textContent = mv.todayInfo.checkedIn
      ? `今日已打卡 ✓ · 连续 ${mv.streak} 天 · 任务 ${mv.todayInfo.missionsDone}/6`
      : `连续打卡 ${mv.streak} 天 · 今日任务 ${mv.todayInfo.missionsDone}/6 · 还差 ${mv.remainToCheckIn} 分打卡`;
  }
}

function refreshRecent() {
  const list = appState.records.slice(0, 5);
  $('#recentLog').innerHTML = list.length
    ? list.map((r) => {
      const info = STATES[r.state] || STATES.normal;
      return `<div class="log-item"><span class="dot" style="background:${info.color}"></span><span>${info.label}</span><span class="muted">持续 ${r.duration || 0} 秒</span><span class="time">${fmtClock(r.startedAt)}</span></div>`;
    }).join('')
    : '<div class="empty-mini">暂无记录</div>';
}

function renderTimeline() {
  const box = $('#timeline');
  const legend = $('#timelineLegend');
  const now = Date.now();
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const today = appState.records.filter((r) => r.startedAt >= dayStart.getTime());

  if (!today.length) {
    box.innerHTML = '<div class="timeline-empty">今天还没有提醒记录</div>';
    legend.innerHTML = '';
    $('#timelineRange').textContent = '—';
    return;
  }

  const first = Math.min(...today.map((r) => r.startedAt));
  const from = Math.min(first, now - 15 * 60000);
  const span = Math.max(60000, now - from);

  box.innerHTML = today.map((r) => {
    const start = r.startedAt;
    const end = r.endedAt || now;
    const left = Math.max(0, ((start - from) / span) * 100);
    const width = Math.max(0.5, ((end - start) / span) * 100);
    const color = STATES[r.state]?.color || '#8A9099';
    return `<i class="timeline-seg" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%;background:${color}" title="${STATES[r.state]?.label || ''}"></i>`;
  }).join('');

  $('#timelineRange').textContent = `${fmtClock(from)} – ${fmtClock(now)}`;

  const counts = {};
  today.forEach((r) => { counts[r.state] = (counts[r.state] || 0) + 1; });
  legend.innerHTML = Object.keys(counts)
    .sort((a, b) => counts[b] - counts[a])
    .map((k) => `<span class="legend-item"><i style="background:${STATES[k]?.color || '#8A9099'}"></i>${STATES[k]?.label || k} ${counts[k]}</span>`)
    .join('');
}

function renderStudy() {
  const d = appState.phone?.day(dayKey(Date.now()));
  const goal = Math.max(10, Number(appState.settings?.goals?.studyMinutes) || 120);
  const studySec = Number(d?.studySec) || 0;
  const pct = Math.min(1, studySec / (goal * 60));
  const ring = $('#studyRing');
  ring.style.strokeDasharray = String(RING_C);
  ring.style.strokeDashoffset = String(RING_C * (1 - pct));

  const mins = Math.floor(studySec / 60);
  $('#studyTime').textContent = mins >= 60 ? `${Math.floor(mins / 60)}时${mins % 60}分` : `${mins} 分`;
  $('#studyTarget').textContent = `目标 ${goal} 分`;
  $('#studyDone').textContent = (pct >= 1 ? '已达标 · ' : '') + '总时长 − 手机 − 离开';
  $('#studyPhone').textContent = d ? `今日手机 ${d.phoneCount} 次 · ${fmtDuration(d.phoneSec)}` : '今日手机 0 次 · 0 秒';

  const m = appState.motivation?.snapshot();
  if (m) {
    $('#motivMini').textContent = `连续打卡 ${m.streak} 天 · 今日任务 ${m.todayInfo.missionsDone}/6 · ${m.remainToCheckIn > 0 ? `还差 ${m.remainToCheckIn} 分打卡` : '今日已打卡'}`;
    $('#studyCheer').textContent = m.cheer;
  }
}

export function createMonitorPage() {
  const d = appState.detector;

  function bind() {
    $('#mirrorChk').checked = !!appState.settings.camera.mirror;
    $('#landmarkChk').checked = !!appState.settings.camera.showLandmarks;
    $('#blurChk').checked = !!appState.settings.privacy?.blurPreview;
    syncToggles();

    $('#startBtn').addEventListener('click', toggleMonitor);
    $$('#modeSeg .seg-btn').forEach((btn) => btn.addEventListener('click', async () => {
      const on = btn.dataset.mode === 'homework';
      appState.settings.homeworkMode = on;
      d.updateSettings(appState.settings);
      try { await api.setSettings({ homeworkMode: on }); } catch {}
      syncToggles();
      window.dispatchEvent(new CustomEvent('focusguard:settings'));
      toast(on ? '写作业模式：请露出手部，低头书写/思考不算玩手机' : '工作模式：持续高度低头 ≥10 秒按疑似用手机计入', 'ok');
    }));

    $('#mirrorChk').addEventListener('change', (e) => {
      appState.settings.camera.mirror = e.target.checked;
      applyMirror();
      api.setSettings({ camera: { mirror: e.target.checked } }).catch(() => {});
    });
    $('#landmarkChk').addEventListener('change', (e) => {
      appState.settings.camera.showLandmarks = e.target.checked;
      d.updateSettings(appState.settings);
      api.setSettings({ camera: { showLandmarks: e.target.checked } }).catch(() => {});
    });
    $('#blurChk').addEventListener('change', (e) => {
      if (!appState.settings.privacy) appState.settings.privacy = {};
      appState.settings.privacy.blurPreview = e.target.checked;
      applyBlur();
      api.setSettings({ privacy: { blurPreview: e.target.checked } }).catch(() => {});
    });

    applyMirror();
    applyBlur();
    refreshRecent();
    renderTimeline();
    window.addEventListener('focusguard:settings', () => { syncToggles(); renderStudy(); });
  }

  function syncToggles() {
    $('#mirrorChk').checked = !!appState.settings.camera.mirror;
    $('#landmarkChk').checked = !!appState.settings.camera.showLandmarks;
    $('#blurChk').checked = !!appState.settings.privacy?.blurPreview;
    const homework = appState.settings.homeworkMode !== false;
    $$('#modeSeg .seg-btn').forEach((b) => b.classList.toggle('active', (b.dataset.mode === 'homework') === homework));
    $('#modeHint').innerHTML = homework
      ? `${icon('pen')}<span>请露出手部：低头书写、思考都算学习，只有出现手机并使用才计入。</span>`
      : `${icon('phone')}<span>工作模式：应持续看电脑；高度低头 ≥${appState.settings.detection?.deepLookSeconds ?? 10} 秒即使没拍到手机也按疑似用手机计入。</span>`;
    applyMirror();
    applyBlur();
  }

  function applyMirror() {
    $('#video').classList.toggle('unmirrored', !appState.settings.camera.mirror);
  }

  function applyBlur() {
    $('#videoWrap').classList.toggle('blurred', !!appState.settings.privacy?.blurPreview);
  }

  function monitorTip() {
    return appState.settings.homeworkMode !== false
      ? '写作业模式：请露出手部，低头书写/思考不算玩手机，只有露出手机并使用才计入。'
      : `工作模式：应持续看电脑；高度低头 ≥${appState.settings.detection?.deepLookSeconds ?? 10} 秒按疑似用手机计入。`;
  }

  function daySnapshot() {
    const d = appState.phone?.day(dayKey(Date.now()));
    return {
      monitoredSec: Number(d?.monitoredSec) || 0,
      studySec: Number(d?.studySec) || 0,
      phoneSec: Number(d?.phoneSec) || 0,
      phoneCount: Number(d?.phoneCount) || 0
    };
  }

  async function toggleMonitor() {
    const btn = $('#startBtn');
    if (appState.running) {
      const startedAt = appState.sessionStartedAt || appState.session.startedAt || Date.now();
      const startSnap = appState.sessionStartSnap || {};
      d.stop();
      appState.phone?.finish();
      appState.running = false;
      await appState.alerts.reset();
      btn.innerHTML = btnHtml('play', '开始监测');
      btn.classList.add('primary');
      $('#liveChip').classList.remove('on');
      $('#liveText').textContent = '未开始';
      $('#videoPlaceholder').style.display = 'flex';
      $('#camBadge').style.display = 'none';
      setStatus('normal', 0);
      $('#statusLabel').textContent = '已停止';
      $('#statusSub').textContent = '开启监测后实时判定';
      api.trayStatus('').catch(() => {});

      // 结束监测后结算本段战报：像领取奖励一样呈现有效学习、手机、评级与能量
      const totalStudyBefore = appState.motivation?.snapshot()?.totalStudyMinutes ?? 0;
      appState.motivation?.refresh();
      const snap = appState.motivation?.snapshot();
      const recentBadges = badgesUnlockedSince(snap, appState.motivation?.state?.unlocked, startedAt);
      const report = buildSessionReward({
        start: startSnap, end: daySnapshot(), startedAt, endedAt: Date.now(),
        motivation: snap, recentBadges, settings: appState.settings,
        totalStudyBefore, totalStudyAfter: snap?.totalStudyMinutes ?? 0
      });
      appState.rewardOverlay?.show(report);
      return;
    }
    btn.disabled = true;
    btn.innerHTML = btnHtml('refresh', '加载中…');
    try {
      const status = await api.cameraStatus();
      if (status === 'denied') {
        const ok = await api.requestCamera();
        if (!ok) throw new Error('摄像头权限被拒绝，请在系统设置中允许');
      }
      await d.start();
      resetSession();
      appState.sessionStartedAt = Date.now();
      appState.sessionStartSnap = daySnapshot();
      appState.running = true;
      btn.innerHTML = btnHtml('stop', '停止监测');
      btn.classList.remove('primary');
      $('#liveChip').classList.add('on');
      $('#liveText').textContent = '监测中';
      $('#videoPlaceholder').style.display = 'none';
      $('#camBadge').style.display = 'flex';
      $('#monitorTip').textContent = monitorTip();
      api.trayStatus(tr('监测中')).catch(() => {});
      toast('监测已开始，画面只在本机处理', 'ok');
      await refreshRecent();
      renderTimeline();
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      btn.disabled = false;
    }
  }

  return {
    bind,
    toggle: toggleMonitor,
    renderStudy,
    onShow() {
      refreshMetrics();
      refreshRecent();
      renderTimeline();
      renderStudy();
      const shownState = appState.phone?.using ? 'phone' : (appState.running ? appState.detector.lastState : 'normal');
      setStatus(shownState, shownState === 'phone' ? 1 : (appState.detector.lastConfidence || 0));
    },
    onFrame(frame) {
      tickStats(frame.state);
      const now = performance.now();
      if (now - lastUi < 160) return;
      lastUi = now;
      const shownState = appState.phone?.using ? 'phone' : frame.state;
      setStatus(shownState, shownState === 'phone' ? 1 : frame.confidence);
      $('#fpsText').textContent = Math.round(appState.detector.fps) + ' FPS';
      refreshMetrics();
      if (shownState !== lastState) {
        lastState = shownState;
        refreshRecent();
        api.trayStatus(tr(`监测中 · ${STATES[shownState]?.label || ''}`)).catch(() => {});
      }
      if (now - lastTimeline > 5000) {
        lastTimeline = now;
        renderTimeline();
      }
      if (now - lastStudyUi > 1000) {
        lastStudyUi = now;
        renderStudy();
      }
    }
  };
}
