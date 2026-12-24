/**
 * 手机使用追踪器：把物体检测命中的每一段「拿起手机」聚合成一次事件，
 * 统计次数与总时长，并按天持久化，供实时监控页与统计页展示。
 *
 * 纯逻辑与 I/O 解耦：PhoneSessionTracker 不依赖 DOM/Electron，可直接单测。
 */
import { dayKey } from './utils.js';
import { compactStorage, DEFAULT_RETENTION } from './retention.js';

const STORE_KEY = 'focusguard_daily_v2';
const MONTHLY_KEY = 'focusguard_monthly_v1';

function emptyDay() {
  return { monitoredSec: 0, studySec: 0, phoneSec: 0, phoneCount: 0, studyByHour: new Array(24).fill(0), events: [] };
}

export function normalizeDaily(raw) {
  const out = {};
  for (const [k, v] of Object.entries(raw || {})) {
    if (!v || typeof v !== 'object') continue;
    const byHour = Array.isArray(v.studyByHour) && v.studyByHour.length === 24
      ? v.studyByHour.map((x) => Number(x) || 0)
      : new Array(24).fill(0);
    out[k] = {
      monitoredSec: Number(v.monitoredSec) || 0,
      studySec: Number(v.studySec) || 0,
      phoneSec: Number(v.phoneSec) || 0,
      phoneCount: Number(v.phoneCount) || 0,
      studyByHour: byHour,
      events: Array.isArray(v.events) ? v.events : [],
      ...(v.compact ? {
        pomos: Number(v.pomos) || 0,
        pomoMin: Number(v.pomoMin) || 0,
        checkedIn: !!v.checkedIn,
        clean: !!v.clean,
        earlyBird: !!v.earlyBird,
        noPhoneStreak: !!v.noPhoneStreak,
        perfectDay: !!v.perfectDay,
        missionsDone: Number(v.missionsDone) || 0,
        compact: true
      } : {})
    };
  }
  return out;
}

/** 纯状态机 + 按天汇总 */
export class PhoneSessionTracker {
  constructor(options = {}) {
    this.cfg = {
      holdMs: 350,
      graceMs: 3500,
      ...options
    };
    this.daily = normalizeDaily(options.daily);
    this.seenSince = 0;
    this.lastSeen = 0;
    this.using = false;
    this.current = null;
    this.suspectMode = false;
    this.onEventStart = options.onEventStart || (() => {});
    this.onEventEnd = options.onEventEnd || (() => {});
    this.onChange = options.onChange || (() => {});
  }

  day(key = dayKey(Date.now())) {
    if (!this.daily[key]) this.daily[key] = emptyDay();
    return this.daily[key];
  }

  /**
   * 每帧调用：sampled=false 的中间采样帧不重置 seenSince，
   * 只推进宽限期结束判断，避免隔帧采样把连续持机误判为多次断开。
   */
  onFrame(detected, now = Date.now(), sampled = true) {
    if (!sampled) {
      if (this.using && now - this.lastSeen >= this.cfg.graceMs) this._end(now);
      return;
    }
    if (detected) {
      if (!this.seenSince) this.seenSince = now;
      if (!this.using && now - this.seenSince >= this.cfg.holdMs) {
        this._begin(this.seenSince, now);
      }
      this.lastSeen = now;
    } else {
      this.seenSince = 0;
      if (this.using && now - this.lastSeen >= this.cfg.graceMs) {
        this._end(now);
      }
    }
  }

  /** 每秒累计有效学习时长：监测中且非手机、非离席的时段计入学习 */
  tick(state, phoneUsing, dtSec, now = Date.now()) {
    const d = this.day(dayKey(now));
    if (dtSec <= 0) return;
    d.monitoredSec += dtSec;
    if (!phoneUsing && state !== 'phone' && state !== 'away') {
      d.studySec += dtSec;
      const h = new Date(now).getHours();
      d.studyByHour[h] = (d.studyByHour[h] || 0) + dtSec;
    }
  }

  /** 停止监测时收尾未闭合事件 */
  finish(now = Date.now()) {
    if (this.using) this._end(now);
  }

  _begin(startAt, now) {
    const key = dayKey(startAt);
    const d = this.day(key);
    this.using = true;
    this.current = {
      id: `phone_${startAt.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      startedAt: startAt,
      endedAt: null,
      duration: 0,
      state: 'phone',
      label: this.suspectMode ? '疑似看手机' : '看手机',
      severity: '中',
      confidence: 1,
      snapshot: '',
      note: this.suspectMode ? '工作模式下持续高度低头，未直接看到手机' : ''
    };
    d.events.push(this.current);
    d.phoneCount = d.events.length;
    this.onEventStart(this.current, d, now);
    this.onChange(d, now);
  }

  _end(now) {
    const ev = this.current;
    if (!ev) { this.using = false; return; }
    const endAt = Math.max(ev.startedAt + 1, this.lastSeen || now);
    const sec = Math.max(1, Math.round((endAt - ev.startedAt) / 1000));
    ev.endedAt = endAt;
    ev.duration = sec;
    const d = this.day(dayKey(ev.startedAt));
    d.phoneSec += sec;
    this.using = false;
    this.current = null;
    this.seenSince = 0;
    this.lastSeen = 0;
    this.onEventEnd(ev, d, now);
    this.onChange(d, now);
  }

  toJSON() {
    // 保留期限由 retention.js 统一分层控制（明细 → 日摘要 → 月度平均）
    return this.daily;
  }
}

export function readMonthlyAvg() {
  try { return JSON.parse(localStorage.getItem(MONTHLY_KEY) || '{}'); } catch { return {}; }
}
export function writeMonthlyAvg(monthly) {
  try { localStorage.setItem(MONTHLY_KEY, JSON.stringify(monthly || {})); } catch {}
}

/** 浏览器端包装：负责 localStorage 持久化、分层压缩、records.json 落盘与静默弹窗 */
export function createPhoneTracker({ settings, api, popup, onRecordsDirty = () => {} }) {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch { /* 忽略损坏数据 */ }
  let saveTimer = 0;
  const applyRetention = () => {
    const s = settings() || {};
    const r = compactStorage({
      daily: tracker.daily,
      monthly: readMonthlyAvg(),
      detailDays: s.general?.detailRetentionDays ?? DEFAULT_RETENTION.detailDays,
      summaryDays: s.general?.summaryRetentionDays ?? DEFAULT_RETENTION.summaryDays,
      cfg: {
        checkInMinutes: s.motivation?.checkInMinutes,
        phoneLimitMin: s.motivation?.phoneLimitMin,
        dailyGoalMinutes: s.goals?.studyMinutes
      }
    });
    tracker.daily = r.daily;
    writeMonthlyAvg(r.monthly);
  };
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      applyRetention();
      try { localStorage.setItem(STORE_KEY, JSON.stringify(tracker.toJSON())); } catch {}
    }, 1200);
  };

  const tracker = new PhoneSessionTracker({
    daily: raw,
    onEventStart(ev) {
      api.recordAdd(ev).then(onRecordsDirty).catch(() => {});
      const cfg = settings()?.phone || {};
      if (cfg.popupOnStart !== false) {
        popup('phone', '检测到手机，使用时长已开始计入。').catch(() => {});
      }
      persist();
    },
    onEventEnd(ev) {
      api.recordUpdate(ev.id, { endedAt: ev.endedAt, duration: ev.duration }).then(onRecordsDirty).catch(() => {});
      persist();
    },
    onChange: persist
  });

  // 让运行期可在设置页调整阈值
  Object.defineProperty(tracker.cfg, 'holdMs', { get: () => Number(settings()?.phone?.holdMs) || 350, configurable: true });
  Object.defineProperty(tracker.cfg, 'graceMs', { get: () => Number(settings()?.phone?.graceMs) || 3500, configurable: true });
  applyRetention();

  return tracker;
}

export function fmtDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h} 小时 ${m} 分`;
  if (m > 0) return `${m} 分 ${r} 秒`;
  return `${r} 秒`;
}

export function fmtMinutes(sec) {
  return (Math.max(0, Number(sec) || 0) / 60).toFixed(1);
}
