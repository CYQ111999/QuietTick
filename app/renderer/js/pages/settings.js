/** 设置页：标签页分区 */
import { $, $$, toast } from '../utils.js';
import { api } from '../api.js';
import { THRESHOLD_DEFS } from '../constants.js';
import { appState } from '../state.js';
import { applyTheme } from '../theme.js';
import { getLang, setLang, tr } from '../i18n.js';

let settings;

function thresholdsToForm() {
  $('#thresholdFields').innerHTML = THRESHOLD_DEFS.map((d) => {
    const v = settings.detection.thresholds[d.key];
    return `<div class="field">
      <label>${d.name} <span class="muted">· ${d.tip}</span></label>
      <div style="display:flex;gap:10px;align-items:center">
        <input type="range" data-th="${d.key}" min="${d.min}" max="${d.max}" value="${v}" style="flex:1">
        <input class="input" data-th-num="${d.key}" type="number" min="${d.min}" max="${d.max}" value="${v}" style="width:74px">
        <span class="muted">${d.unit}</span>
      </div>
    </div>`;
  }).join('');
  $$('[data-th]').forEach((el) => el.addEventListener('input', () => {
    settings.detection.thresholds[el.dataset.th] = Number(el.value);
    $(`[data-th-num="${el.dataset.th}"]`).value = el.value;
    saveDebounced();
  }));
  $$('[data-th-num]').forEach((el) => el.addEventListener('change', () => {
    settings.detection.thresholds[el.dataset.thNum] = Number(el.value);
    $(`[data-th="${el.dataset.thNum}"]`).value = el.value;
    save();
  }));
}

function fmtBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
  return (b / 1024 / 1024).toFixed(2) + ' MB';
}

async function refreshStorage() {
  const el = $('#storageOverview');
  if (!el) return;
  try {
    const info = await api.storageInfo();
    const d = info.dirs;
    const lsBytes = ['focusguard_daily_v2', 'focusguard_focus_daily_v1', 'focusguard_daily_stats', 'focusguard_motivation_v1', 'focusguard_monthly_v1']
      .reduce((sum, k) => sum + (localStorage.getItem(k)?.length || 0), 0);
    const monthly = (() => { try { return JSON.parse(localStorage.getItem('focusguard_monthly_v1') || '{}'); } catch { return {}; } })();
    const months = Object.keys(monthly).sort().slice(-6).reverse();
    const last = info.cleanup?.lastCleanupAt
      ? new Date(info.cleanup.lastCleanupAt).toLocaleString('zh-CN', { hour12: false })
      : '尚未执行';
    const rows = [
      ['详细事件 records.json', `${info.records.count} 条 · ${fmtBytes(info.records.bytes)}`],
      ['抓拍快照 snapshots/', `${d.snapshots.files} 张 · ${fmtBytes(d.snapshots.bytes)}`],
      ['训练样本与模型', `${d.dataset.files + d.images.files + d.models.files} 个文件 · ${fmtBytes(d.dataset.bytes + d.images.bytes + d.models.bytes)}`],
      ['每日统计（浏览器本地）', `约 ${fmtBytes(lsBytes)}`],
      ['月度平均归档', `${Object.keys(monthly).length} 个月`],
      ['上次明细清理', last]
    ];
    el.innerHTML = `<div class="storage-rows">${rows.map(([k, v]) => `<div><span>${k}</span><strong>${v}</strong></div>`).join('')}</div>`
      + (months.length
        ? `<div class="storage-months"><b>长期月度平均（保留 ${info.summaryRetentionDays} 天日摘要后自动折叠）</b>`
          + months.map((m) => {
            const x = monthly[m];
            return `<span>${m}：日均 ${x.avgStudyMin} 分 · 手机 ${x.avgPhoneMin} 分 · 打卡 ${x.checkInDays} 天</span>`;
          }).join('') + '</div>'
        : `<div class="storage-months muted">暂无折叠归档；超过日摘要期限后会自动生成月度平均。</div>`);
  } catch (err) {
    el.textContent = '读取存储概览失败：' + err.message;
  }
}

let timer = null;
function saveDebounced() {
  clearTimeout(timer);
  timer = setTimeout(save, 350);
}

async function save() {
  await api.setSettings(settings);
  appState.settings = settings;
  appState.detector.updateSettings(settings);
  appState.alerts.updateSettings(settings);
  window.dispatchEvent(new CustomEvent('focusguard:settings'));
}

function fillForm() {
  thresholdsToForm();
  $$('[data-alert]:not([disabled])').forEach((el) => { el.checked = !!settings.alerts[el.dataset.alert]; });
  $('#cooldown').value = settings.alerts.cooldownSeconds;
  $('#maxPerHour').value = settings.alerts.maxPerHour;
  $('#snooze').value = settings.alerts.snoozeMinutes;
  $('#resolution').value = `${settings.camera.width}x${settings.camera.height}`;
  $('#fps').value = settings.camera.fps;
  $('#mirrorSetting').checked = !!settings.camera.mirror;
  $('#showLandmarks').checked = !!settings.camera.showLandmarks;
  $('#blurSetting').checked = !!settings.privacy?.blurPreview;
  $('#homeworkMode').checked = settings.homeworkMode !== false;
  $('#awayEnabled').checked = settings.detection.awayEnabled !== false;
  $('#autoStart').checked = !!settings.general.autoStart;
  $('#closeToTray').checked = !!settings.general.closeToTray;
  $('#detailRetentionDays').value = settings.general.detailRetentionDays ?? 7;
  $('#summaryRetentionDays').value = settings.general.summaryRetentionDays ?? 365;
  $('#autoCleanup').checked = settings.general.autoCleanup !== false;

  $('#goalStudyMinutes').value = settings.goals?.studyMinutes ?? 120;
  const motiv = settings.motivation || {};
  $('#checkInMinutes').value = motiv.checkInMinutes ?? 60;
  $('#phoneLimitMin').value = motiv.phoneLimitMin ?? 20;
  $('#motivationPopup').checked = motiv.popup !== false;
  const phone = settings.phone || {};
  $('#phoneEnabled').checked = phone.enabled !== false;
  $('#phoneConfidence').value = phone.minConfidence ?? 0.35;
  $('#phoneWeakConfidence').value = phone.weakConfidence ?? 0.22;
  $('#phoneHoldMs').value = phone.holdMs ?? 350;
  $('#phoneGraceMs').value = phone.graceMs ?? 3500;
  $('#phoneSampleEvery').value = phone.sampleEvery ?? 1;
  $('#phonePopupOnStart').checked = phone.popupOnStart !== false;

  $$('#themeSeg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.themeMode === (settings.appearance?.theme || 'system')));
  $$('#languageSeg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.lang === getLang()));
}

function bind() {
  /* 标签页 */
  $$('#settingsTabs .tab').forEach((tab) => tab.addEventListener('click', () => {
    $$('#settingsTabs .tab').forEach((t) => t.classList.toggle('active', t === tab));
    $$('.tab-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === tab.dataset.tab));
  }));

  $$('[data-alert]').forEach((el) => el.addEventListener('change', async () => {
    settings.alerts[el.dataset.alert] = el.checked;
    await save();
  }));

  const bindNum = (sel, path, key) => $(sel).addEventListener('change', async () => {
    settings[path][key] = Number($(sel).value);
    await save();
  });
  bindNum('#cooldown', 'alerts', 'cooldownSeconds');
  bindNum('#maxPerHour', 'alerts', 'maxPerHour');
  bindNum('#snooze', 'alerts', 'snoozeMinutes');
  bindNum('#fps', 'camera', 'fps');
  $('#homeworkMode').addEventListener('change', async () => {
    settings.homeworkMode = $('#homeworkMode').checked;
    await save();
  });
  $('#awayEnabled').addEventListener('change', async () => {
    settings.detection.awayEnabled = $('#awayEnabled').checked;
    await save();
  });
  $('#detailRetentionDays').addEventListener('change', async () => {
    const v = Math.max(1, Number($('#detailRetentionDays').value) || 7);
    settings.general.detailRetentionDays = v;
    settings.general.retentionDays = v;
    await save();
    refreshStorage();
  });
  bindNum('#summaryRetentionDays', 'general', 'summaryRetentionDays');
  $('#autoCleanup').addEventListener('change', async () => {
    settings.general.autoCleanup = $('#autoCleanup').checked;
    await save();
    refreshStorage();
  });
  bindNum('#goalStudyMinutes', 'goals', 'studyMinutes');
  const bindMotivNum = (sel, key) => $(sel).addEventListener('change', async () => {
    if (!settings.motivation) settings.motivation = {};
    settings.motivation[key] = Number($(sel).value);
    await save();
    appState.motivation?.refresh();
  });
  bindMotivNum('#checkInMinutes', 'checkInMinutes');
  bindMotivNum('#phoneLimitMin', 'phoneLimitMin');
  $('#motivationPopup').addEventListener('change', async () => {
    if (!settings.motivation) settings.motivation = {};
    settings.motivation.popup = $('#motivationPopup').checked;
    await save();
  });
  bindNum('#phoneConfidence', 'phone', 'minConfidence');
  bindNum('#phoneWeakConfidence', 'phone', 'weakConfidence');
  bindNum('#phoneHoldMs', 'phone', 'holdMs');
  bindNum('#phoneGraceMs', 'phone', 'graceMs');
  bindNum('#phoneSampleEvery', 'phone', 'sampleEvery');
  $('#phoneEnabled').addEventListener('change', async () => {
    if (!settings.phone) settings.phone = {};
    settings.phone.enabled = $('#phoneEnabled').checked;
    await save();
  });
  $('#phonePopupOnStart').addEventListener('change', async () => {
    if (!settings.phone) settings.phone = {};
    settings.phone.popupOnStart = $('#phonePopupOnStart').checked;
    await save();
  });
  $('#resolution').addEventListener('change', () => {
    const [w, h] = $('#resolution').value.split('x').map(Number);
    settings.camera.width = w; settings.camera.height = h;
    save();
  });
  $('#mirrorSetting').addEventListener('change', async () => { settings.camera.mirror = $('#mirrorSetting').checked; await save(); });
  $('#showLandmarks').addEventListener('change', async () => { settings.camera.showLandmarks = $('#showLandmarks').checked; await save(); });
  $('#blurSetting').addEventListener('change', async () => {
    if (!settings.privacy) settings.privacy = {};
    settings.privacy.blurPreview = $('#blurSetting').checked;
    await save();
  });
  $('#autoStart').addEventListener('change', async () => {
    settings.general.autoStart = $('#autoStart').checked;
    try { await api.autoStart(settings.general.autoStart); } catch {}
    await save();
  });
  $('#closeToTray').addEventListener('change', async () => { settings.general.closeToTray = $('#closeToTray').checked; await save(); });

  $$('#themeSeg .seg-btn').forEach((btn) => btn.addEventListener('click', async () => {
    const mode = btn.dataset.themeMode;
    if (!settings.appearance) settings.appearance = {};
    settings.appearance.theme = mode;
    applyTheme(mode);
    $$('#themeSeg .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    await save();
  }));

  $$('#languageSeg .seg-btn').forEach((btn) => btn.addEventListener('click', async () => {
    const next = btn.dataset.lang === 'en' ? 'en' : 'zh';
    settings.general.language = next;
    setLang(next, { persist: false });
    $$('#languageSeg .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    await save();
  }));

  $('#resetThresholds').addEventListener('click', async () => {
    THRESHOLD_DEFS.forEach((d) => {
      if (d.key === 'deepLookSeconds') settings.detection.deepLookSeconds = d.def;
      else settings.detection.thresholds[d.key] = d.def;
    });
    await save();
    thresholdsToForm();
    toast('阈值已恢复默认', 'ok');
  });

  $('#resetAll').addEventListener('click', async () => {
    if (!confirm(tr('确定恢复全部默认设置？训练数据和记录不会被删除。'))) return;
    settings = await api.resetSettings();
    appState.settings = settings;
    appState.detector.updateSettings(settings);
    appState.alerts.updateSettings(settings);
    applyTheme(settings.appearance?.theme || 'system');
    fillForm();
    window.dispatchEvent(new CustomEvent('focusguard:settings'));
    toast('已恢复默认设置', 'ok');
  });

  $('#refreshStorage').addEventListener('click', () => refreshStorage());
  $('#cleanupNow').addEventListener('click', async () => {
    try {
      const r = await api.storageCleanup();
      window.dispatchEvent(new CustomEvent('focusguard:settings'));
      toast(`已清理 ${r.removedRecords} 条明细记录、${r.removedSnapshots} 张快照`, 'ok');
      refreshStorage();
    } catch (err) {
      toast('清理失败：' + err.message, 'err');
    }
  });

  $('#openDataDir').addEventListener('click', async () => {
    const dirs = await api.paths();
    await api.openPath(dirs.root);
  });

  $('#cameraSelect').addEventListener('change', async () => {
    settings.camera.deviceId = $('#cameraSelect').value;
    await save();
    toast('摄像头已切换，重新开始监测生效', 'ok');
  });
}

export function createSettingsPage() {
  return {
    bind,
    async onShow() {
      settings = JSON.parse(JSON.stringify(appState.settings));
      fillForm();
      const devices = await appState.detector.refreshCameras();
      $('#cameraSelect').innerHTML = '<option value="">默认摄像头</option>' + devices.map((d, i) =>
        `<option value="${d.deviceId}">${d.label || `摄像头 ${i + 1}`}</option>`).join('');
      $('#cameraSelect').value = settings.camera.deviceId || '';
      refreshStorage();
    }
  };
}
