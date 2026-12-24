/**
 * 提醒管理（静音版）：去重、冷却、限频、静默弹窗、记录落盘。
 * 静音红线：不播放任何声音、不发送任何系统通知，即使旧配置中 sound/notification 为 true。
 */
import { api } from './api.js';
import { STATES } from './constants.js';
import { clamp } from './utils.js';
import { tr } from './i18n.js';

/** 保留导出以兼容旧引用，但恒为空操作：工作室环境绝对安静 */
export function playSound() { /* 静音：故意不发声 */ }

export class AlertManager {
  constructor({ settings, onUi }) {
    this.settings = settings;
    this.onUi = onUi || (() => {});
    this.current = null;
    this.lastAt = {};
    this.timestamps = [];
    this.snoozeUntil = 0;
    this.enabled = true;
  }

  updateSettings(s) { this.settings = s; }

  snooze(minutes) {
    this.snoozeUntil = Date.now() + minutes * 60000;
    this.onUi({ type: 'ok', message: `已稍后提醒 ${minutes} 分钟` });
  }

  /** 自定义静默提醒（仅右下角弹窗） */
  notifyCustom({ title, message, color = '#0E7C5A', seconds = 8 }) {
    const cfg = this.settings.alerts || {};
    if (cfg.popup !== false) api.popup('normal', tr(message), { title: tr(title), color, seconds }).catch(() => {});
    this.onUi({ message: `${title} · ${message}`, type: 'ok' });
  }

  async handle(state, confidence = 0.7, snapshotDataUrl = '') {
    // 手机事件由 PhoneTracker 独立记次/计时与弹窗，避免重复提醒
    if (state === 'normal' || state === 'phone') {
      if (state === 'normal') await this._closeCurrent();
      return;
    }
    if (this.current && this.current.state === state) return;
    await this._closeCurrent();

    const now = Date.now();
    const cfg = this.settings.alerts || {};
    const cooldown = (cfg.cooldownSeconds || 0) * 1000;
    if (now < this.snoozeUntil) return;
    if (this.lastAt[state] && now - this.lastAt[state] < cooldown) return;
    this.timestamps = this.timestamps.filter((t) => now - t < 3600000);
    if (this.timestamps.length >= (cfg.maxPerHour || 20)) return;

    this.lastAt[state] = now;
    this.timestamps.push(now);

    let snapshotRel = '';
    if (snapshotDataUrl) {
      try { snapshotRel = await api.saveSnapshot(snapshotDataUrl); } catch {}
    }
    const info = STATES[state] || STATES.away;
    const severity = confidence >= 0.85 ? '高' : confidence >= 0.68 ? '中' : '低';
    const record = {
      id: `rec_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      startedAt: now,
      state,
      label: info.label,
      severity,
      confidence: Math.round(clamp(confidence, 0, 1) * 100) / 100,
      duration: 0,
      endedAt: null,
      snapshot: snapshotRel,
      note: ''
    };
    try { await api.recordAdd(record); } catch {}
    this.current = record;

    const message = info.advice;
    this.onUi({ state, message, type: 'warn' });
    if (cfg.popup !== false) api.popup(state, tr(message)).catch(() => {});
  }

  async _closeCurrent() {
    if (!this.current) return;
    const r = this.current;
    this.current = null;
    const duration = Math.max(1, Math.round((Date.now() - r.startedAt) / 1000));
    try { await api.recordUpdate(r.id, { endedAt: Date.now(), duration }); } catch {}
  }

  async reset() {
    await this._closeCurrent();
    this.lastAt = {};
    this.timestamps = [];
  }
}
