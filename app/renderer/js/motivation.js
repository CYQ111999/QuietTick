/**
 * 打卡激励引擎：唯一时间口径 = 摄像头计算出的「有效学习时长」
 * （监测中扣除手机与离席的秒数），不依赖任何独立计时器或窗口采集。
 * 纯本地持久化，静默触发里程碑。
 */
import { dayKey } from './utils.js';

const STORE_KEY = 'focusguard_motivation_v1';

export const DEFAULT_MOTIVATION_CFG = {
  checkInMinutes: 60,   // 每日打卡门槛（有效学习分钟）
  phoneLimitMin: 20,    // 每日手机时长上限（分钟）
  popup: true           // 里程碑静默弹窗
};

export const BADGES = [
  { id: 'first_check', name: '第一步', desc: '完成首次每日打卡', icon: 'check', color: '#0E7C5A' },
  { id: 'streak_3', name: '三日不辍', desc: '连续打卡 3 天', icon: 'bolt', color: '#0E7C5A' },
  { id: 'streak_7', name: '一周成习', desc: '连续打卡 7 天', icon: 'activity', color: '#1F5FA8' },
  { id: 'streak_14', name: '半月磨剑', desc: '连续打卡 14 天', icon: 'shield', color: '#7C3AED' },
  { id: 'streak_30', name: '月度坚持', desc: '连续打卡 30 天', icon: 'target', color: '#D97706' },
  { id: 'study_100', name: '渐入佳境', desc: '累计有效学习 100 分钟', icon: 'clock', color: '#C2410C' },
  { id: 'study_600', name: '十小时沉淀', desc: '累计有效学习 600 分钟', icon: 'note', color: '#0E7490' },
  { id: 'study_1000', name: '千分钟深耕', desc: '累计有效学习 1000 分钟', icon: 'clock', color: '#B3261E' },
  { id: 'study_3000', name: '五十小时深耕', desc: '累计有效学习 3000 分钟', icon: 'stats', color: '#0E7C5A' },
  { id: 'clean_day', name: '零手机一日', desc: '打卡当天手机 0 次', icon: 'eyeOff', color: '#0E7C5A' },
  { id: 'clean_3', name: '清净三日', desc: '连续 3 天零手机且打卡', icon: 'shield', color: '#1F5FA8' },
  { id: 'early_bird', name: '早起的专注', desc: '8 点前开始有效学习', icon: 'sun', color: '#D97706' },
  { id: 'deep_work', name: '深度沉浸', desc: '单日有效学习 ≥ 4 小时', icon: 'bolt', color: '#7C3AED' },
  { id: 'perfect_day', name: '全勤圆满', desc: '单日完成全部 3 项任务', icon: 'target', color: '#B3261E' }
];

function num(v) { return Number(v) || 0; }

/** 单日 3 项任务：全部由摄像头有效学习 / 手机数据自动完成，无需手动勾选 */
export function missionsFor(key, day, cfg) {
  const studyMin = num(day?.studySec) / 60;
  const monitoredSec = num(day?.monitoredSec);
  const phoneMin = num(day?.phoneSec) / 60;
  const checkIn = Math.max(5, num(cfg.checkInMinutes) || 60);
  const goal = Math.max(10, num(cfg.dailyGoalMinutes) || 120);
  const limit = Math.max(1, num(cfg.phoneLimitMin) || 20);
  const pct = (v, t) => Math.min(1, Math.max(0, v / t));

  return [
    { id: 'checkin', name: '今日打卡', desc: `有效专注满 ${checkIn} 分钟`,
      done: studyMin >= checkIn, value: Math.min(Math.round(studyMin), checkIn), target: checkIn,
      unit: '分', progress: pct(studyMin, checkIn) },
    { id: 'goal', name: '今日深耕', desc: `有效专注满 ${goal} 分钟`,
      done: studyMin >= goal, value: Math.min(Math.round(studyMin), goal), target: goal,
      unit: '分', progress: pct(studyMin, goal) },
    { id: 'phone', name: '手机自控', desc: `手机使用不超过 ${limit} 分钟`,
      done: monitoredSec > 0 && phoneMin <= limit,
      value: Math.round(Math.min(phoneMin, limit) * 10) / 10, target: limit, unit: '分',
      progress: monitoredSec > 0 ? pct(limit, Math.max(phoneMin, limit)) : 0 }
  ];
}

/** 计算连续打卡天数：今天未打卡时从昨天起算，不因当天还没学而清零 */
export function streakDays(checkDays, now = Date.now()) {
  const set = new Set(checkDays);
  let streak = 0;
  let cursor = dayKey(now);
  if (!set.has(cursor)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    cursor = dayKey(d.getTime());
  }
  while (set.has(cursor)) {
    streak++;
    const [y, m, dd] = cursor.split('-').map(Number);
    const d = new Date(y, m - 1, dd - 1);
    cursor = dayKey(d.getTime());
  }
  return streak;
}

export function longestStreak(checkDays) {
  const sorted = [...new Set(checkDays)].sort();
  let best = 0, cur = 0, prev = null;
  for (const key of sorted) {
    const [y, m, d] = key.split('-').map(Number);
    const t = dayKey(new Date(y, m - 1, d - 1).getTime());
    cur = prev && t === prev ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = key;
  }
  return best;
}

/** 从所有历史日计算完整激励快照（唯一数据源：daily） */
export function computeMotivation({ daily = {}, cfg = {}, now = Date.now() } = {}) {
  const c = { ...DEFAULT_MOTIVATION_CFG, ...cfg };
  const checkIn = Math.max(5, num(c.checkInMinutes) || 60);
  const keys = Object.keys(daily || {}).sort();

  const dayInfo = {};
  const checkDays = [];
  const cleanDays = [];
  let totalStudySec = 0, totalPhoneSec = 0, totalPhoneCount = 0;
  let earlyBird = false, deepWork = false, perfectDay = false;

  for (const key of keys) {
    const d = daily[key] || {};
    const missions = missionsFor(key, d, c);
    const studySec = num(d.studySec);
    const phoneSec = num(d.phoneSec);
    const phoneCount = num(d.phoneCount);
    const checkedIn = studySec / 60 >= checkIn && num(d.monitoredSec) > 0;
    const clean = checkedIn && phoneCount === 0;
    dayInfo[key] = {
      studyMin: studySec / 60, phoneMin: phoneSec / 60, phoneCount,
      checkedIn, clean, missionsDone: missions.filter((m) => m.done).length, missions
    };
    if (checkedIn) checkDays.push(key);
    if (clean) cleanDays.push(key);
    totalStudySec += studySec;
    totalPhoneSec += phoneSec;
    totalPhoneCount += phoneCount;
    if (d.earlyBird || Object.values(d.studyByHour || []).some((v, h) => h < 8 && num(v) > 0)) earlyBird = true;
    if (studySec / 60 >= 240) deepWork = true;
    if (d.perfectDay || (checkedIn && missions.every((m) => m.done))) perfectDay = true;
  }

  const today = dayKey(now);
  const streak = streakDays(checkDays, now);
  const cleanStreak = streakDays(cleanDays, now);
  const unlocked = {
    first_check: checkDays.length > 0,
    streak_3: streak >= 3 || longestStreak(checkDays) >= 3,
    streak_7: streak >= 7 || longestStreak(checkDays) >= 7,
    streak_14: streak >= 14 || longestStreak(checkDays) >= 14,
    streak_30: streak >= 30 || longestStreak(checkDays) >= 30,
    study_100: totalStudySec >= 100 * 60,
    study_1000: totalStudySec >= 1000 * 60,
    study_600: totalStudySec >= 600 * 60,
    study_3000: totalStudySec >= 3000 * 60,
    clean_day: cleanDays.length > 0,
    clean_3: cleanStreak >= 3 || longestStreak(cleanDays) >= 3,
    early_bird: earlyBird,
    deep_work: deepWork,
    perfect_day: perfectDay
  };

  const todayInfo = dayInfo[today] || {
    studyMin: 0, phoneMin: 0, phoneCount: 0,
    checkedIn: false, clean: false, missionsDone: 0,
    missions: missionsFor(today, {}, c)
  };
  const remain = Math.max(0, Math.ceil(checkIn - todayInfo.studyMin));
  const totalMinutes = Math.round(totalStudySec / 60);
  const milestones = BADGES.filter((b) => /^study_/.test(b.id))
    .map((b) => ({ minutes: Number(b.id.split('_')[1]), name: b.name }))
    .sort((a, b) => a.minutes - b.minutes);
  const nextMilestone = milestones.find((m) => totalMinutes < m.minutes) ||
    { minutes: Math.max(6000, Math.ceil((totalMinutes + 1) / 3000) * 3000), name: '持续深耕' };
  const milestoneProgress = Math.min(1, totalMinutes / nextMilestone.minutes);

  let cheer;
  if (todayInfo.checkedIn && streak > 0) {
    cheer = `今日已打卡，连续坚持 ${streak} 天。稳健的节奏比一次猛学更耐用。`;
  } else if (remain > 0 && streak > 0) {
    cheer = `再专注 ${remain} 分钟即可完成今日打卡，别让连续 ${streak} 天断在这里。`;
  } else if (remain > 0) {
    cheer = `再专注 ${remain} 分钟完成今日打卡，攒下你的第 1 天。`;
  } else if (todayInfo.phoneMin > c.phoneLimitMin) {
    cheer = '今天手机时间偏长，把手机放远一点，继续专注。';
  } else {
    cheer = '今天状态不错，继续保持。';
  }

  return {
    cfg: c,
    today, todayInfo, dayInfo, checkDays, cleanDays,
    streak, longest: longestStreak(checkDays),
    totalCheckDays: checkDays.length,
    totalStudyMinutes: totalMinutes,
    nextMilestone: { ...nextMilestone, remain: Math.max(0, nextMilestone.minutes - totalMinutes), progress: milestoneProgress },
    totalPhoneCount, totalPhoneMin: Math.round(totalPhoneSec / 60),
    remainToCheckIn: remain,
    unlocked, cheer
  };
}

/** 应用内运行包装：负责持久化已解锁徽章与静默里程碑弹窗 */
export class MotivationEngine {
  constructor({ getSources, getSettings, onMilestone = () => {} } = {}) {
    this.getSources = getSources || (() => ({ daily: {} }));
    this.getSettings = getSettings || (() => ({}));
    this.onMilestone = onMilestone;
    this.state = this._load();
    this.last = null;
  }

  _load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      return {
        unlocked: raw && typeof raw.unlocked === 'object' ? raw.unlocked : {},
        celebratedCheckIn: raw?.celebratedCheckIn || ''
      };
    } catch {
      return { unlocked: {}, celebratedCheckIn: '' };
    }
  }

  _save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.state)); } catch {}
  }

  /** 返回最新快照；有新打卡 / 新徽章时通过 onMilestone 静默弹一次 */
  refresh() {
    const s = this.getSettings() || {};
    const cfg = {
      checkInMinutes: s.motivation?.checkInMinutes ?? DEFAULT_MOTIVATION_CFG.checkInMinutes,
      phoneLimitMin: s.motivation?.phoneLimitMin ?? DEFAULT_MOTIVATION_CFG.phoneLimitMin,
      popup: s.motivation?.popup !== false,
      dailyGoalMinutes: s.goals?.studyMinutes ?? 120
    };
    const { daily } = this.getSources();
    const snap = computeMotivation({ daily, cfg });
    this.last = snap;
    if (!cfg.popup) return snap;

    const newBadges = [];
    for (const b of BADGES) {
      if (snap.unlocked[b.id] && !this.state.unlocked[b.id]) {
        this.state.unlocked[b.id] = Date.now();
        newBadges.push(b);
      }
    }
    const badgeNames = newBadges.slice(0, 3).map((b) => b.name).join('、') + (newBadges.length > 3 ? ' 等' : '');
    let milestone = null;
    if (snap.todayInfo.checkedIn && this.state.celebratedCheckIn !== snap.today) {
      this.state.celebratedCheckIn = snap.today;
      milestone = {
        title: `今日打卡完成 · 连续 ${snap.streak} 天`,
        message: `有效学习 ${Math.round(snap.todayInfo.studyMin)} 分钟` + (badgeNames ? ` · 解锁成就：${badgeNames}` : '，已记入坚持日历。'),
        color: '#0E7C5A',
        seconds: 8
      };
    } else if (newBadges.length === 1) {
      milestone = { title: `解锁成就 · ${newBadges[0].name}`, message: newBadges[0].desc, color: newBadges[0].color, seconds: 8 };
    } else if (newBadges.length > 1) {
      milestone = { title: `解锁 ${newBadges.length} 枚成就`, message: badgeNames, color: '#0E7C5A', seconds: 8 };
    }
    if (milestone) {
      this._save();
      this.onMilestone(milestone);
    }
    return snap;
  }

  snapshot() { return this.last; }
}
