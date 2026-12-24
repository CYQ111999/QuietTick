/**
 * 静音学习统计核心逻辑测试：node scripts/test-quiet.js
 * 覆盖手机事件聚合、次数/时长统计、有效学习时长累计、静音红线。
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

async function main() {
  const { PhoneSessionTracker } = await import('../app/renderer/js/phone_tracker.js');
  const { dayKey } = await import('../app/renderer/js/utils.js');
  const starts = [];
  const ends = [];
  const t = new PhoneSessionTracker({
    holdMs: 600,
    graceMs: 2500,
    onEventStart: (ev) => starts.push(ev),
    onEventEnd: (ev) => ends.push(ev)
  });

  // t=0 开始监测；手机在 t=1000 出现，每 200ms 采样一次，其中隔帧 sampled=false
  let now = 1000;
  for (let i = 0; i < 5; i++) {
    t.onFrame(true, now, true);
    now += 100;
    t.onFrame(false, now, false); // 隔帧不重置 seenSince
    now += 100;
  }
  assert.strictEqual(starts.length, 1, '连续持机 600ms 应记为 1 次');
  assert.strictEqual(t.using, true);

  // 手机持续到 t=6000，然后移出；宽限 2500ms 内不结束
  t.onFrame(true, 6000, true);
  t.onFrame(false, 7000, true);
  t.onFrame(false, 8000, false);
  assert.strictEqual(ends.length, 0, '宽限期内不应结束事件');
  t.onFrame(false, 9500, true);
  assert.strictEqual(ends.length, 1, '宽限期结束应闭合事件');
  assert.strictEqual(ends[0].duration, 5, '事件时长应为 1000→6000 = 5 秒');

  // 第二次拿手机
  t.onFrame(true, 20000, true);
  t.onFrame(true, 20600, true);
  assert.strictEqual(starts.length, 2);
  t.onFrame(true, 22000, true);
  t.onFrame(false, 23000, true);
  t.onFrame(false, 25500, true);
  assert.strictEqual(ends.length, 2);

  const day = t.day(dayKey(1000));
  assert.strictEqual(day.phoneCount, 2, '今日手机次数 = 2');
  assert.strictEqual(day.phoneSec, 5 + 2, '今日手机总时长 = 7 秒');

  // 有效学习时长累计：正常 10 秒 + 手机 7 秒 + 离席 3 秒
  for (let i = 0; i < 10; i++) t.tick('normal', false, 1, 1000 + i * 1000);
  for (let i = 0; i < 7; i++) t.tick('phone', true, 1, 20000 + i * 1000);
  for (let i = 0; i < 3; i++) t.tick('away', false, 1, 30000 + i * 1000);
  assert.strictEqual(day.studySec, 10, '有效学习时长应扣除手机与离席');
  assert.strictEqual(day.monitoredSec, 20);
  assert.strictEqual(day.studyByHour.reduce((a, b) => a + b, 0), 10);

  // 工作模式「高度低头疑似用手机」与真实手机同样计入次数与时长，并标注来源
  const suspect = new PhoneSessionTracker({ holdMs: 350, graceMs: 3500 });
  suspect.suspectMode = true;
  suspect.onFrame(true, 40000, true);
  suspect.onFrame(true, 40400, true);
  assert.strictEqual(suspect.using, true, '疑似低头持续超 holdMs 应记一次');
  assert.strictEqual(suspect.current.label, '疑似看手机');
  suspect.onFrame(true, 41000, true);
  suspect.onFrame(false, 42000, true);
  suspect.onFrame(false, 46000, true);
  assert.strictEqual(suspect.using, false);
  assert.strictEqual(suspect.day(dayKey(40000)).phoneCount, 1);
  assert.strictEqual(suspect.day(dayKey(40000)).phoneSec, 1);

  // 静音红线静态核查
  const rendererAlerts = fs.readFileSync(path.join(ROOT, 'app/renderer/js/alerts.js'), 'utf8');
  const mainIndex = fs.readFileSync(path.join(ROOT, 'app/main/index.js'), 'utf8');
  assert.ok(!/new Notification/.test(mainIndex), '主进程不得发送系统通知');
  assert.ok(!/api\.notification\(/.test(rendererAlerts), '渲染层不得调用系统通知');
  assert.ok(!/playSound\(cfg\.soundType\)/.test(rendererAlerts), '渲染层不得播放提示音');
  assert.ok(/export function playSound\(\) \{ \/\* 静音/.test(rendererAlerts), 'playSound 必须为空操作');

  console.log('✓ 手机事件聚合、次数/时长统计、有效学习时长、静音红线全部通过');
}

main().catch((e) => { console.error(e); process.exit(1); });
