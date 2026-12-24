/**
 * 结束监测后的「领取战报」奖励引擎。
 *
 * 唯一数据来源：PhoneSessionTracker 的日统计（摄像头有效学习 / 手机 / 离开），
 * 用本段开始与结束的差值计算本段成绩，不另设计时器。纯逻辑，可独立单测。
 */
import { BADGES } from './motivation.js';

const STORAGE_KEY = 'focusguard_reward_v1';
export const XP_PER_LEVEL = 300;
export const LEVEL_NAMES = ['启程者', '专注学徒', '静心行者', '时间舵手', '心流匠人', '深度探索者'];

export const GRADES = {
  S: { key: 'S', title: '心流大师', color: '#0E7C5A', tag: '零打扰 · 满状态' },
  A: { key: 'A', title: '专注达人', color: '#1F5FA8', tag: '节奏很稳' },
  B: { key: 'B', title: '渐入佳境', color: '#D97706', tag: '正在升温' },
  C: { key: 'C', title: '稳步启动', color: '#7C3AED', tag: '重新开始' },
  D: { key: 'D', title: '热身完成', color: '#8A9099', tag: '下一段见' }
};

function num(v) { return Math.max(0, Number(v) || 0); }

function delta(start, end, key) {
  return Math.max(0, num(end?.[key]) - num(start?.[key]));
}

export function gradeFor({ studySec, monitoredSec, quality, phoneCount }) {
  if (monitoredSec < 60) return 'D';
  if (quality >= 0.9 && phoneCount === 0 && studySec >= 25 * 60) return 'S';
  if (quality >= 0.8 && studySec >= 15 * 60) return 'A';
  if (quality >= 0.6 && studySec >= 5 * 60) return 'B';
  return 'C';
}

/** 激励话语：按评级与手机情况给出有温度的反馈，不评判坐姿 */
export function praiseFor({ grade, studySec, phoneCount, quality, motivation }) {
  const min = Math.round(studySec / 60);
  const streak = num(motivation?.streak);
  const headlines = {
    S: '这一段几乎没有被手机打断，心流稳稳落在你手里。',
    A: '专注节奏很稳，你把主动权握回来了。',
    B: '已经进入状态，再少拿一次手机就能更进一步。',
    C: '坐下来开始就是胜利，下一段给自己一个更小的目标。',
    D: '短短热身也已入账，点「开始监测」收集下一份战报。'
  };
  const details = {
    S: streak > 1 ? `连续打卡 ${streak} 天，这样的节奏比一次猛学更耐用。`
      : '零手机、高有效时长，今天这一笔值得给自己记上。',
    A: phoneCount === 0 ? '这一段没有拿起手机，专注度已经跑赢大多数分心时刻。'
      : `手机 ${phoneCount} 次没有打乱节奏，收放自如。`,
    B: `有效学习 ${min} 分钟，专注占比 ${Math.round(quality * 100)}%，离 S 级只差一点克制。`,
    C: `有效学习 ${min} 分钟，先把手机放到伸手够不到的地方试试。`,
    D: '监测时长满 1 分钟后会生成评级与专注能量。'
  };
  let next = '下一段目标：连续 25 分钟不碰手机，冲一次 S 级。';
  if (motivation?.remainToCheckIn > 0) {
    next = `再专注 ${motivation.remainToCheckIn} 分钟完成今日打卡，别让连续 ${streak} 天停在这里。`;
  } else if (motivation?.todayInfo?.checkedIn) {
    next = `今日已打卡 · 连续 ${streak} 天，继续保持这份稳定。`;
  }
  return { headline: headlines[grade] || headlines.C, detail: details[grade] || details.C, next };
}

/**
 * 构造本段战报。
 * @param {object} p
 * @param {object} p.start    开始监测时的日统计快照
 * @param {object} p.end      结束监测时的日统计快照
 * @param {number} [p.startedAt]
 * @param {number} [p.endedAt]
 * @param {object} [p.motivation] 最新激励快照
 * @param {object} [p.recentBadges] 本段新解锁徽章（BADGES 子集）
 */
export function buildSessionReward({
  start = {}, end = {}, startedAt = 0, endedAt = Date.now(),
  motivation = null, recentBadges = [], settings = {},
  totalStudyBefore = null, totalStudyAfter = null
} = {}) {
  const monitoredSec = delta(start, end, 'monitoredSec');
  const phoneSec = delta(start, end, 'phoneSec');
  const phoneCount = delta(start, end, 'phoneCount');
  const studySec = Math.min(delta(start, end, 'studySec'), monitoredSec);
  const awaySec = Math.max(0, monitoredSec - studySec - phoneSec);
  const totalGainMin = Math.round(studySec / 60);
  const after = Number.isFinite(totalStudyAfter)
    ? num(totalStudyAfter)
    : (motivation?.totalStudyMinutes != null ? num(motivation.totalStudyMinutes) : null);
  const before = Number.isFinite(totalStudyBefore)
    ? num(totalStudyBefore)
    : (after != null ? Math.max(0, after - totalGainMin) : null);
  const quality = monitoredSec > 0 ? studySec / monitoredSec : 0;
  const grade = gradeFor({ studySec, monitoredSec, quality, phoneCount });
  const info = GRADES[grade];
  const streak = num(motivation?.streak);

  const baseXp = Math.round((studySec / 60) * 10);
  const qualityXp = Math.round(quality * 40);
  const cleanBonus = phoneCount === 0 && studySec >= 5 * 60 ? 30 : 0;
  const streakBonus = Math.min(50, streak * 5);
  const xp = monitoredSec > 0 ? Math.max(1, baseXp + qualityXp + cleanBonus + streakBonus) : 0;

  const chips = [`+${xp} 专注能量`];
  if (cleanBonus) chips.push('零手机加成 +30');
  if (quality >= 0.9 && studySec >= 25 * 60) chips.push('心流加成');
  if (streak > 1) chips.push(`连续 ${streak} 天`);
  if (motivation?.todayInfo?.checkedIn) chips.push('今日已打卡');
  (recentBadges || []).slice(0, 3).forEach((b) => chips.push(`解锁「${b.name}」`));

  const praise = praiseFor({ grade, studySec, phoneCount, quality, motivation });
  const durationMin = Math.max(1, Math.round(monitoredSec / 60));

  return {
    startedAt, endedAt, durationMin,
    monitoredSec, studySec, phoneSec, phoneCount, awaySec,
    totalStudyBefore: before, totalStudyAfter: after, totalGainMin,
    quality, grade, gradeInfo: info, xp,
    chips, recentBadges: (recentBadges || []).slice(0, 3),
    motivation, settings,
    headline: praise.headline, detail: praise.detail, next: praise.next
  };
}

export function levelInfo(totalXp) {
  const xp = Math.max(0, Math.floor(num(totalXp)));
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const cur = xp % XP_PER_LEVEL;
  const name = LEVEL_NAMES[Math.min(level - 1, LEVEL_NAMES.length - 1)];
  return { totalXp: xp, level, name, cur, need: XP_PER_LEVEL, pct: cur / XP_PER_LEVEL };
}

const defaultStorage = {
  get: (key) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key, val) => { try { localStorage.setItem(key, val); } catch {} }
};

/** 累计专注能量与等级（本地持久化，可注入 storage 单测） */
export class RewardVault {
  constructor(storage = defaultStorage) {
    this.storage = storage;
    this.data = this._load();
  }

  _load() {
    try {
      const raw = JSON.parse(this.storage.get(STORAGE_KEY) || '{}');
      return { totalXp: Math.max(0, Number(raw?.totalXp) || 0), claims: Math.max(0, Number(raw?.claims) || 0) };
    } catch {
      return { totalXp: 0, claims: 0 };
    }
  }

  _save() {
    this.storage.set(STORAGE_KEY, JSON.stringify(this.data));
  }

  state() {
    return { ...levelInfo(this.data.totalXp), claims: this.data.claims };
  }

  /** 领取本段战报：把 XP 入账并返回是否升级 */
  claim(report) {
    const before = levelInfo(this.data.totalXp);
    this.data.totalXp += Math.max(0, Math.round(Number(report?.xp) || 0));
    this.data.claims += 1;
    this._save();
    const after = levelInfo(this.data.totalXp);
    return { ...after, leveledUp: after.level > before.level, gained: Math.max(0, Math.round(Number(report?.xp) || 0)) };
  }
}

export function badgesUnlockedSince(snap, stamps, since, now = Date.now()) {
  const unlocked = snap?.unlocked || {};
  return BADGES.filter((b) => {
    if (!unlocked[b.id]) return false;
    const at = Number(stamps?.[b.id]) || 0;
    return since > 0 && at >= since && at <= now + 1000;
  });
}
