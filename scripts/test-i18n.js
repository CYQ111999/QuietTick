/** 中英文双语词典单元测试 */
import assert from 'node:assert/strict';
import { tr, EXACT, RULES, PHRASES } from '../app/renderer/js/i18n-core.js';

assert.equal(tr('今日有效学习', 'zh'), '今日有效学习');
assert.equal(tr('今日有效学习', 'en'), 'Effective Study Today');
assert.equal(tr('开始监测', 'en'), 'Start Session');
assert.equal(tr('停止监测', 'en'), 'Stop Session');
assert.equal(tr('累计总专注时长', 'en'), 'Total Focus Time');
assert.equal(tr('写作业模式', 'en'), 'Homework Mode');
assert.equal(tr('工作模式', 'en'), 'Work Mode');

const rendered = [
  '今日手机 3 次 · 12 秒',
  '今日手机 2 次 · 1 分 30 秒',
  '连续打卡 5 天 · 今日任务 2/6',
  '今日已打卡 ✓ · 连续 5 天 · 任务 2/6',
  '0 / 14 解锁',
  '本段 +12 分 · 每一刻都算数',
  '监测中 · 正常学习',
  '近 7 天日均有效学习 45 分钟，比上一周多 5 分钟',
  'Lv.2 专注学徒',
  '解锁 3 枚成就',
  '距 Lv.3 还差 120 能量 · 累计 480',
  '今日 45 分钟 / 目标 120 分钟 · 摄像头有效时长',
  '有效学习 25 分钟，专注占比 92%，离 S 级只差一点克制。',
  '已连续 7 天达到 120 分钟目标。'
];
for (const s of rendered) {
  const en = tr(s, 'en');
  assert.ok(!/[\u4e00-\u9fff]/.test(en), `残留中文: ${s} => ${en}`);
}
assert.ok(Object.keys(EXACT).length > 250);
assert.ok(RULES.length > 20 && PHRASES.length > 100);
console.log('✓ 中英文双语：精确词条、动态规则、渲染文案零残留中文全部通过');
