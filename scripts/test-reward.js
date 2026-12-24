/** 结束监测战报奖励引擎单元测试 */
import assert from 'node:assert/strict';
import { buildSessionReward, gradeFor, praiseFor, levelInfo, RewardVault, badgesUnlockedSince, XP_PER_LEVEL } from '../app/renderer/js/reward.js';

const snap = (s, p, c, m) => ({ studySec: s, phoneSec: p, phoneCount: c, monitoredSec: m });

// 1. 差值计算：本段只算起止快照之差，不含今日累计
const r1 = buildSessionReward({
  start: snap(600, 60, 2, 700),
  end: snap(1800, 120, 3, 2050),
  startedAt: 1000, endedAt: 1000 + 1350 * 1000,
  motivation: { streak: 4, remainToCheckIn: 0, todayInfo: { checkedIn: true } }
});
assert.equal(r1.studySec, 1200);
assert.equal(r1.phoneSec, 60);
assert.equal(r1.phoneCount, 1);
assert.equal(r1.monitoredSec, 1350);
assert.equal(r1.awaySec, 90);
assert.equal(r1.quality, 1200 / 1350);
assert.equal(r1.totalGainMin, 20);
assert.equal(r1.totalStudyBefore, null); // 未传累计时由 motivation 推导
assert.equal(r1.grade, 'A');
assert.ok(r1.xp > 0 && r1.headline.length > 0 && r1.next.includes('已打卡'));

// 2. 评级门槛
assert.equal(gradeFor({ studySec: 30 * 60, monitoredSec: 30 * 60, quality: 1, phoneCount: 0 }), 'S');
assert.equal(gradeFor({ studySec: 30 * 60, monitoredSec: 42 * 60, quality: 30 / 42, phoneCount: 1 }), 'B');
assert.equal(gradeFor({ studySec: 20 * 60, monitoredSec: 25 * 60, quality: 0.8, phoneCount: 0 }), 'A');
assert.equal(gradeFor({ studySec: 200, monitoredSec: 500, quality: 0.4, phoneCount: 3 }), 'C');
assert.equal(gradeFor({ studySec: 10, monitoredSec: 30, quality: 0.33, phoneCount: 0 }), 'D');

// 3. S 级零手机加成 + 徽章 chip
const r2 = buildSessionReward({
  start: {}, end: snap(1800, 0, 0, 1800),
  motivation: { streak: 3, remainToCheckIn: 12, todayInfo: { checkedIn: false } },
  recentBadges: [{ id: 'clean_day', name: '零手机一日' }]
});
assert.equal(r2.grade, 'S');
assert.equal(r2.xp, 30 * 10 + 40 + 30 + 15);
assert.ok(r2.chips.includes('零手机加成 +30'));
assert.ok(r2.chips.includes('解锁「零手机一日」'));
assert.ok(praiseFor({ grade: 'S', studySec: 1800, phoneCount: 0, quality: 1, motivation: { streak: 3, remainToCheckIn: 12 } }).next.includes('12 分钟'));

// 4. 空段不产生 XP
const r3 = buildSessionReward({ start: {}, end: {} });
assert.equal(r3.grade, 'D');
assert.equal(r3.xp, 0);

// 5. 等级与升级
assert.equal(levelInfo(0).level, 1);
assert.equal(levelInfo(XP_PER_LEVEL - 1).level, 1);
assert.equal(levelInfo(XP_PER_LEVEL).level, 2);
assert.equal(levelInfo(XP_PER_LEVEL * 5 + 50).name, '深度探索者');
const store = new Map();
const vault = new RewardVault({
  get: (k) => store.get(k) || null,
  set: (k, v) => store.set(k, v)
});
assert.equal(vault.claim(r2).leveledUp, true);
assert.equal(vault.state().level, 2);
assert.equal(vault.claim(r3).gained, 0);
assert.equal(vault.state().claims, 2);

// 6. 本段新解锁徽章筛选
assert.equal(badgesUnlockedSince({ unlocked: { clean_day: true, first_check: true } },
  { clean_day: 2000, first_check: 500 }, 1000, 3000).map((b) => b.id).join(','), 'clean_day');

// 7. 累计总专注起止值用于跳动增长动画
const r4 = buildSessionReward({
  start: {}, end: snap(1500, 0, 0, 1500),
  totalStudyBefore: 610, totalStudyAfter: 635
});
assert.equal(r4.totalStudyBefore, 610);
assert.equal(r4.totalStudyAfter, 635);
assert.equal(r4.totalGainMin, 25);

console.log('✓ 结束战报奖励：差值口径、评级、累计专注增长、能量、等级、徽章全部通过');
