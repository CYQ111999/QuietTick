/**
 * 分层数据保留：
 *  - 明细层（默认 7 天）：逐次手机事件、时段分布、异常记录与快照
 *  - 日摘要层（默认 365 天）：每天仅留汇总数值，支撑连续打卡 / 日历 / 趋势
 *  - 月度平均层（超过摘要期限）：折叠为每月平均值，长期参考且几乎不占空间
 *
 * 纯逻辑，不依赖 DOM / Electron，可直接单测。
 */
import { dayKey } from './utils.js';
import { missionsFor } from './motivation.js';

export const DEFAULT_RETENTION = {
  detailDays: 7,
  summaryDays: 365,
  autoCleanup: true
};

function startOfDay(ts) {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** 计算 key 日期距 now 所在日的自然日差 */
export function ageDays(key, now = Date.now()) {
  const [y, m, d] = String(key).split('-').map(Number);
  if (!y || !m || !d) return 0;
  return Math.max(0, Math.round((startOfDay(now) - new Date(y, m - 1, d).getTime()) / 86400000));
}

function round1(v) { return Math.round((Number(v) || 0) * 10) / 10; }

/** 把超过明细期的某一天压成日摘要（不含 events / studyByHour） */
export function summarizeDay(key, day, cfg) {
  const studySec = Number(day?.studySec) || 0;
  const studyMin = studySec / 60;
  const phoneCount = Number(day?.phoneCount) || 0;
  const checkedIn = day?.checkedIn !== undefined
    ? !!day.checkedIn
    : (studyMin >= (cfg?.checkInMinutes || 60) && (Number(day?.monitoredSec) || 0) > 0);
  const clean = day?.clean !== undefined ? !!day.clean : (checkedIn && phoneCount === 0);
  const missions = missionsFor(key, day, cfg || {});
  const earlyBird = day?.earlyBird !== undefined
    ? !!day.earlyBird
    : Object.values(day?.studyByHour || []).some((v, h) => h < 8 && (Number(v) || 0) > 0);
  const noPhoneStreak = day?.noPhoneStreak !== undefined
    ? !!day.noPhoneStreak
    : (Array.isArray(day?.events) && day.events.length >= 2 && !!missions.find((m) => m.id === 'noPhone25')?.done);
  const perfectDay = day?.perfectDay !== undefined
    ? !!day.perfectDay
    : (checkedIn && missions.every((m) => m.done));
  return {
    events: [],
    studyByHour: [],
    monitoredSec: Number(day?.monitoredSec) || 0,
    studySec,
    phoneSec: Number(day?.phoneSec) || 0,
    phoneCount,
    checkedIn,
    clean,
    earlyBird,
    noPhoneStreak,
    perfectDay,
    missionsDone: missions.filter((m) => m.done).length,
    compact: true
  };
}

/** 折叠一条过期日摘要到月度平均 */
function foldMonth(monthly, key, d) {
  const month = key.slice(0, 7);
  const m = monthly[month] || {
    days: 0, totalStudyMin: 0, totalPhoneMin: 0, totalPhoneCount: 0,
    checkInDays: 0
  };
  m.days += 1;
  m.totalStudyMin += (Number(d.studySec) || 0) / 60;
  m.totalPhoneMin += (Number(d.phoneSec) || 0) / 60;
  m.totalPhoneCount += Number(d.phoneCount) || 0;
  if (d.checkedIn) m.checkInDays += 1;
  m.avgStudyMin = round1(m.totalStudyMin / m.days);
  m.avgPhoneMin = round1(m.totalPhoneMin / m.days);
  m.avgPhoneCount = round1(m.totalPhoneCount / m.days);
  monthly[month] = m;
}

/**
 * 执行分层压缩，返回新对象与统计信息（不修改入参）。
 * @param {object} p
 * @param {object} p.daily 每日学习/手机统计（focusguard_daily_v2）
 * @param {object} [p.frameDaily] 每日帧统计（focusguard_daily_stats）
 * @param {object} [p.monthly] 既有月度平均（focusguard_monthly_v1）
 * @param {object} [p.cfg] 激励配置（用于补算历史打卡字段）
 */
export function compactStorage({
  daily = {}, frameDaily = {}, monthly = {},
  now = Date.now(), detailDays = 7, summaryDays = 365, cfg = {}
} = {}) {
  const detail = Math.max(1, Number(detailDays) || 7);
  const summary = Math.max(detail + 1, Number(summaryDays) || 365);
  const outDaily = {};
  const outFrame = {};
  const outMonthly = { ...monthly };
  let compactedDays = 0, archivedDays = 0, trimmedFrameDays = 0;

  for (const [key, val] of Object.entries(daily || {})) {
    if (!val || typeof val !== 'object') continue;
    const age = ageDays(key, now);
    if (age > summary) { // 超摘要期：先结算摘要再折叠进月度平均
      foldMonth(outMonthly, key, val.compact ? val : summarizeDay(key, val, cfg));
      archivedDays++;
    } else if (age >= detail) { // 明细期之后：压缩为日摘要
      outDaily[key] = val.compact ? val : summarizeDay(key, val, cfg);
      compactedDays++;
    } else {
      outDaily[key] = val;
    }
  }
  for (const [key, val] of Object.entries(frameDaily || {})) {
    if (ageDays(key, now) < detail) outFrame[key] = val;
    else trimmedFrameDays++;
  }
  return {
    daily: outDaily,
    frameDaily: outFrame,
    monthly: outMonthly,
    stats: { compactedDays, archivedDays, trimmedFrameDays, detailDays: detail, summaryDays: summary }
  };
}
