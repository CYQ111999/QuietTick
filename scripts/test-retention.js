/** 分层存储与月度平均压缩测试（纯 Node） */
import assert from 'node:assert/strict';
import { compactStorage, ageDays, DEFAULT_RETENTION } from '../app/renderer/js/retention.js';
import { computeMotivation } from '../app/renderer/js/motivation.js';
import { dayKey } from '../app/renderer/js/utils.js';

const now = new Date(2026, 11, 24, 18, 0, 0).getTime();
const key = (offset) => dayKey(now - offset * 86400000);
const cfg = { checkInMinutes: 60, phoneLimitMin: 20, dailyGoalMinutes: 120 };

function mkDay(studyMin, phoneMin, events = []) {
  return {
    monitoredSec: (studyMin + phoneMin) * 60,
    studySec: studyMin * 60,
    phoneSec: phoneMin * 60,
    phoneCount: events.length,
    studyByHour: new Array(24).fill(0).map((_, h) => h === 7 ? 600 : 0),
    events
  };
}

// 1. 自然日差
assert.equal(ageDays(key(0), now), 0);
assert.equal(ageDays(key(7), now), 7);
assert.equal(ageDays(key(400), now), 400);

// 2. 三层压缩
{
  const daily = {
    [key(0)]: mkDay(90, 2, [{ startedAt: now - 3600000 }]),       // 明细层
    [key(6)]: mkDay(80, 3, [{ startedAt: now - 7 * 86400000 }]),  // 明细层边界
    [key(7)]: mkDay(75, 5, [{ startedAt: now - 8 * 86400000 }]),  // 日摘要层
    [key(30)]: mkDay(120, 0, []),                                  // 日摘要层（零手机 + 早鸟）
    [key(400)]: mkDay(100, 10, [])                                 // 月度平均层
  };
  const frameDaily = { [key(0)]: { monitored: 10, normal: 9 }, [key(20)]: { monitored: 10, normal: 9 } };
  const r = compactStorage({ daily, frameDaily, cfg, now });

  // 明细层完整保留
  assert.equal(r.daily[key(0)].events.length, 1);
  assert.equal(r.daily[key(6)].events.length, 1);
  assert.equal(r.daily[key(0)].studyByHour[7], 600);
  // 摘要层去掉明细但保留聚合与结算标记
  assert.equal(r.daily[key(7)].compact, true);
  assert.deepEqual(r.daily[key(7)].events, []);
  assert.deepEqual(r.daily[key(7)].studyByHour, []);
  assert.equal(r.daily[key(7)].studySec, 75 * 60);
  assert.equal(r.daily[key(7)].checkedIn, true);
  assert.equal(r.daily[key(30)].clean, true);
  assert.equal(r.daily[key(30)].earlyBird, true);
  // 超期折叠月度平均
  assert.equal(r.daily[key(400)], undefined);
  assert.equal(r.frameDaily[key(20)], undefined);
  assert.equal(r.frameDaily[key(0)].normal, 9);
  const m = Object.values(r.monthly)[0];
  assert.equal(m.days, 1);
  assert.equal(m.avgStudyMin, 100);
  assert.equal(m.avgPhoneMin, 10);
  assert.equal(m.avgPhoneCount, 0);
  assert.equal(m.checkInDays, 1);
  assert.equal(r.stats.compactedDays, 2);
  assert.equal(r.stats.archivedDays, 1);
}

// 3. 压缩前后激励结果一致（连续天数、累计、徽章）
{
  const daily = {};
  for (let i = 0; i < 20; i++) {
    const events = i === 0 ? [{ startedAt: now - 5 * 3600000 }, { startedAt: now - 4 * 3600000 }] : [];
    daily[key(i)] = mkDay(90, 0, events);
  }
  const before = computeMotivation({ daily, cfg, now });
  const r = compactStorage({ daily, cfg, now });
  const after = computeMotivation({ daily: r.daily, cfg, now });
  assert.equal(after.streak, before.streak);
  assert.equal(after.longest, before.longest);
  assert.equal(after.totalCheckDays, before.totalCheckDays);
  assert.equal(after.totalStudyMinutes, before.totalStudyMinutes);
  for (const id of Object.keys(before.unlocked)) {
    assert.equal(after.unlocked[id], before.unlocked[id], `徽章 ${id} 压缩后应保持一致`);
  }
}

// 4. 默认参数
assert.equal(DEFAULT_RETENTION.detailDays, 7);
assert.equal(DEFAULT_RETENTION.summaryDays, 365);
console.log('✓ 分层存储测试全部通过：三层压缩、月度平均、激励结果兼容');
