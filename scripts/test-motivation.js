/** 打卡激励核心逻辑测试（纯 Node，无 DOM / Electron 依赖） */
import assert from 'node:assert/strict';
import { computeMotivation, missionsFor, streakDays, longestStreak, MotivationEngine, BADGES } from '../app/renderer/js/motivation.js';
import { dayKey } from '../app/renderer/js/utils.js';

const now = new Date(2026, 11, 24, 18, 0, 0).getTime();
const key = (offset) => dayKey(now - offset * 86400000);
const cfg = { checkInMinutes: 60, phoneLimitMin: 20, dailyGoalMinutes: 120, popup: true };

function day(studyMin, phoneSec = 0, phoneCount = 0, events = [], studyByHour = []) {
  return { monitoredSec: Math.round(studyMin * 60) + phoneSec, studySec: Math.round(studyMin * 60), phoneSec, phoneCount, events, studyByHour };
}

// 1. 空数据
{
  const s = computeMotivation({ daily: {}, cfg, now });
  assert.equal(s.streak, 0);
  assert.equal(s.todayInfo.checkedIn, false);
  assert.equal(s.remainToCheckIn, 60);
  assert.equal(s.todayInfo.missions.length, 3);
}

// 2. 今日打卡与剩余时间
{
  const s = computeMotivation({ daily: { [key(0)]: day(42.4) }, cfg, now });
  assert.equal(s.todayInfo.checkedIn, false);
  assert.equal(s.remainToCheckIn, 18);
  assert.equal(s.todayInfo.missions[0].done, false); // 今日打卡 60 分
  assert.equal(s.todayInfo.missions[1].done, false); // 今日深耕 120 分
  const done = computeMotivation({ daily: { [key(0)]: day(70) }, cfg, now });
  assert.equal(done.todayInfo.checkedIn, true);
  assert.equal(done.streak, 1);
  assert.equal(done.unlocked.first_check, true);
}

// 3. 连续天数（今天未打卡不中断）与最长连续
{
  const checkDays = [key(1), key(2), key(3), key(7), key(8)];
  assert.equal(streakDays(checkDays, now), 3);
  assert.equal(longestStreak(checkDays), 3);
  assert.equal(streakDays([...checkDays, key(0)], now), 4);
  assert.equal(longestStreak([...checkDays, key(0)]), 4);
}

// 4. 全部 3 项任务与里程碑徽章（全部来自摄像头有效时长）
{
  const good = day(150, 0, 0, [], new Array(24).fill(0).map((_, h) => h === 7 ? 1800 : 0));
  const s = computeMotivation({
    daily: { [key(0)]: good, [key(1)]: day(80), [key(2)]: day(80) },
    cfg, now
  });
  assert.equal(s.todayInfo.missionsDone, 3);
  assert.equal(s.streak, 3);
  assert.equal(s.unlocked.perfect_day, true);
  assert.equal(s.unlocked.clean_day, true);
  assert.equal(s.unlocked.early_bird, true);
  assert.equal(s.unlocked.deep_work, false); // 150 < 240
  assert.equal(s.unlocked.streak_3, true);
  assert.equal(s.totalStudyMinutes, 310);
  assert.equal(s.nextMilestone.minutes, 600);
  assert.equal(s.nextMilestone.remain, 290);
}

// 5. 手机超限判定与累计里程碑推进
{
  const bad = day(90, 25 * 60, 3);
  const m = missionsFor(key(0), bad, cfg);
  assert.equal(m.length, 3);
  assert.equal(m.find((x) => x.id === 'phone').done, false);
  const s = computeMotivation({ daily: { [key(0)]: day(610) }, cfg, now });
  assert.equal(s.unlocked.study_600, true);
  assert.equal(s.nextMilestone.minutes, 1000);
}

// 6. 单日深度沉浸 + 累计徽章
{
  const daily = {};
  for (let i = 0; i < 20; i++) daily[key(i)] = day(250);
  const s = computeMotivation({ daily, cfg, now });
  assert.equal(s.unlocked.deep_work, true);
  assert.equal(s.unlocked.streak_14, true);
  assert.equal(s.unlocked.study_100, true);
  assert.equal(s.unlocked.study_1000, true);
  assert.equal(s.unlocked.study_3000, true);
  assert.equal(s.totalCheckDays, 20);
}

// 7. 唯一口径：传入任何旧计时器字段都不影响结果
{
  const input = { [key(0)]: day(70) };
  const a = computeMotivation({ daily: input, cfg, now });
  const b = computeMotivation({ daily: input, pomodoro: { [key(0)]: { count: 99, minutes: 2475 } }, cfg, now });
  assert.deepEqual(a, b);
}

// 8. MotivationEngine 静默里程碑只弹一次
{
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); }
  };
  let calls = [];
  const engine = new MotivationEngine({
    getSources: () => ({ daily: { [key(0)]: day(70) } }),
    getSettings: () => cfg,
    onMilestone: (m) => calls.push(m)
  });
  engine.refresh();
  assert.equal(calls.length, 1, '同一次里程碑合并为一条静默弹窗');
  assert.ok(/今日打卡完成/.test(calls[0].title));
  assert.ok(/第一步/.test(calls[0].message));
  calls = [];
  engine.refresh();
  assert.equal(calls.length, 0, '重复刷新不应重复弹里程碑');
  delete globalThis.localStorage;
}

assert.equal(BADGES.length, 14);
console.log('✓ 打卡激励核心逻辑全部通过：唯一摄像头口径、空数据、打卡门槛、连续天数、3 项任务、累计总专注、14 枚徽章、里程碑去重');
