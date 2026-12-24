/**
 * 增强手机判定单测：node scripts/test-phone-vision.js
 * 覆盖：真机强/弱命中、桌面物品误报否决、几何约束、瞬时噪点、短暂遮挡。
 */
const assert = require('assert');

const det = (categoryName, score, box) => ({ categories: [{ categoryName, score }], boundingBox: box });
const box = (x, y, w, h) => ({ originX: x, originY: y, width: w, height: h });

async function main() {
  const { filterPhoneDetections, PhoneConfirmGate, isPlausiblePhoneBox, modelScoreThreshold, boxContains, isDeepLookDown } =
    await import('../app/renderer/js/phone_vision.js');

  const opts = { minScore: 0.35, weakScore: 0.22 };
  const handPhone = box(0.42, 0.52, 0.10, 0.20); // 手持竖屏手机

  // 1. 强命中：真手机直接通过
  let phones = filterPhoneDetections([det('cell phone', 0.55, handPhone)], opts);
  assert.strictEqual(phones.length, 1);
  assert.strictEqual(phones[0].tier, 'strong');
  let gate = new PhoneConfirmGate();
  assert.strictEqual(gate.push(phones).phoneDetected, true, '强命中应立刻确认');

  // 2. 弱命中：连续 2 帧同位置才确认，避免单帧误报
  const weak = filterPhoneDetections([det('cell phone', 0.29, handPhone)], opts);
  assert.strictEqual(weak[0].tier, 'weak');
  gate = new PhoneConfirmGate();
  assert.strictEqual(gate.push(weak).phoneDetected, false, '单帧弱命中不应确认');
  assert.strictEqual(gate.push(weak).phoneDetected, true, '连续两帧同位置弱命中应确认');

  // 3. 桌面常见物品不误报
  for (const [cat, score, b] of [
    ['remote', 0.88, handPhone],
    ['book', 0.82, box(0.3, 0.6, 0.22, 0.16)],
    ['laptop', 0.94, box(0.2, 0.4, 0.55, 0.32)],
    ['keyboard', 0.79, box(0.25, 0.65, 0.45, 0.10)],
    ['cup', 0.76, box(0.7, 0.55, 0.06, 0.10)],
    ['tv', 0.90, box(0.1, 0.1, 0.7, 0.45)]
  ]) {
    assert.strictEqual(filterPhoneDetections([det(cat, score, b)], opts).length, 0, `${cat} 不应被判为手机`);
  }

  // 4. 与更高置信度非手机框重叠（含大物体包住）时否决
  const laptopBox = box(0.30, 0.45, 0.45, 0.30);
  assert.strictEqual(boxContains(laptopBox, handPhone) >= 0.75, true);
  assert.strictEqual(filterPhoneDetections([
    det('cell phone', 0.40, handPhone),
    det('laptop', 0.87, laptopBox)
  ], opts).length, 0, '被笔记本高置信度框覆盖的手机误检应否决');

  // 5. 几何不合理（画面顶部噪点、超大、超小、畸长）否决
  assert.strictEqual(isPlausiblePhoneBox(box(0.3, 0.02, 0.08, 0.14)), false);
  assert.strictEqual(isPlausiblePhoneBox(box(0.1, 0.1, 0.85, 0.85)), false);
  assert.strictEqual(isPlausiblePhoneBox(box(0.5, 0.5, 0.005, 0.008)), false);
  assert.strictEqual(isPlausiblePhoneBox(box(0.1, 0.4, 0.02, 0.6)), false);

  // 6. 多目标 clutter：其余 20 个高置信物品在前，手机仍能筛出
  const clutter = Array.from({ length: 20 }, (_, i) => det('book', 0.9, box(0.02 + i * 0.04, 0.05, 0.03, 0.04)));
  phones = filterPhoneDetections([...clutter, det('cell phone', 0.32, handPhone)], opts);
  assert.strictEqual(phones.length, 1, '多物品场景下手机仍应被筛出');
  assert.strictEqual(phones[0].tier, 'weak');

  // 7. 瞬时噪点不会确认；已确认后允许 1 帧漏检、2 帧漏检清除
  gate = new PhoneConfirmGate();
  gate.push(weak);
  assert.strictEqual(gate.push([]).phoneDetected, false);
  gate = new PhoneConfirmGate();
  const strong = filterPhoneDetections([det('cell phone', 0.62, handPhone)], opts);
  gate.push(strong);
  assert.strictEqual(gate.push([]).phoneDetected, true, '1 帧漏检应桥接');
  assert.strictEqual(gate.push([]).phoneDetected, false, '连续 2 帧漏检应清除');

  // 8. 模型输入阈值必须低于弱命中阈值
  assert.ok(modelScoreThreshold(0.35, 0.22) < 0.22);

  // 9. 工作模式高度低头判定：普通看屏幕不算，深度低头才算；写作业模式由 detector 直接忽略
  assert.strictEqual(isDeepLookDown({ facePresent: true, pitch: 0.24, noseChin: 0.42 }), false, '正常看屏幕不应判低头');
  assert.strictEqual(isDeepLookDown({ facePresent: true, pitch: 0.31, noseChin: 0.55 }), false, '轻度低头不应判高度低头');
  assert.strictEqual(isDeepLookDown({ facePresent: true, pitch: 0.41, noseChin: 0.66 }), true, '高度低头应判疑似看手机');
  assert.strictEqual(isDeepLookDown({ facePresent: true, pitch: 0.30, noseChin: 0.78 }), true, '极端俯视应判疑似看手机');
  assert.strictEqual(isDeepLookDown(null), false);

  console.log('✓ 手机增强判定：强弱命中、物品否决、几何约束、时间确认、高度低头全部通过');
}

main().catch((e) => { console.error(e); process.exit(1); });
