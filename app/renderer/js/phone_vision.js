/**
 * 手机视觉判定（纯逻辑，无 DOM / Electron 依赖，可直接单测）。
 *
 * 策略：放宽物体模型输入阈值提升召回，再用「类别白名单 + 几何合理性 +
 * 重叠非手机否决 + 弱命中多帧确认」压住误报，避免把遥控器、书本、笔记本、
 * 平板等桌面物品算成手机。
 */

export const PHONE_CATEGORY_RE = /cell\s*phone|mobile\s*phone|\bphone\b/i;

export const PHONE_GEOMETRY = {
  minWidth: 0.022,
  minHeight: 0.022,
  maxWidth: 0.62,
  maxHeight: 0.72,
  maxArea: 0.36,
  minAspect: 0.24,
  maxAspect: 4.2,
  minCenterY: 0.10
};

/** 工作模式下的「长时间高度低头」判定阈值（归一化到脸框，与距离无关） */
export const LOOKDOWN_DEFAULTS = {
  pitch: 0.36,     // (鼻尖.y − 双眼中点.y) / 脸高
  noseChin: 0.60   // (鼻尖.y − 双眼中点.y) / (下巴.y − 双眼中点.y)
};

export function isDeepLookDown(f, cfg = {}) {
  const t = { ...LOOKDOWN_DEFAULTS, ...cfg };
  if (!f || !f.facePresent || !Number.isFinite(f.pitch) || !Number.isFinite(f.noseChin)) return false;
  if (f.pitch >= t.pitch && f.noseChin >= t.noseChin) return true;
  return f.noseChin >= t.noseChin + 0.15; // 极端俯视：仅靠鼻-下巴投影比也能识别
}

export function boxIou(a, b) {
  if (!a || !b) return 0;
  const x1 = Math.max(a.originX, b.originX);
  const y1 = Math.max(a.originY, b.originY);
  const x2 = Math.min(a.originX + a.width, b.originX + b.width);
  const y2 = Math.min(a.originY + a.height, b.originY + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const areaA = Math.max(0, a.width) * Math.max(0, a.height);
  const areaB = Math.max(0, b.width) * Math.max(0, b.height);
  const union = areaA + areaB - inter;
  return union > 0 ? inter / union : 0;
}

/** inner 的面积有多少落在 outer 内，用于「大物体包住小误检框」的否决 */
export function boxContains(outer, inner) {
  if (!outer || !inner) return 0;
  const x1 = Math.max(outer.originX, inner.originX);
  const y1 = Math.max(outer.originY, inner.originY);
  const x2 = Math.min(outer.originX + outer.width, inner.originX + inner.width);
  const y2 = Math.min(outer.originY + outer.height, inner.originY + inner.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const area = Math.max(0, inner.width) * Math.max(0, inner.height);
  return area > 0 ? inter / area : 0;
}

function boxCenter(b) {
  return { x: b.originX + b.width / 2, y: b.originY + b.height / 2 };
}

export function isPlausiblePhoneBox(box, opts = {}) {
  const g = { ...PHONE_GEOMETRY, ...opts };
  if (!box || !Number.isFinite(box.width) || !Number.isFinite(box.height) ||
      !Number.isFinite(box.originX) || !Number.isFinite(box.originY)) return false;
  const w = box.width, h = box.height;
  if (w <= 0 || h <= 0) return false;
  const c = boxCenter(box);
  if (c.x < 0 || c.x > 1 || c.y < g.minCenterY || c.y > 1) return false;
  if (w < g.minWidth || h < g.minHeight || w > g.maxWidth || h > g.maxHeight) return false;
  if (w * h > g.maxArea) return false;
  const aspect = w / h;
  return aspect >= g.minAspect && aspect <= g.maxAspect;
}

/** 物体检测器理想的 scoreThreshold：低于弱命中阈值，避免模型提前丢弃候选框 */
export function modelScoreThreshold(minScore, weakScore) {
  const base = Math.min(Number(minScore) || 0.35, Number(weakScore) || 0.22);
  return Math.max(0.12, base - 0.03);
}

/**
 * 把 MediaPipe ObjectDetector 的原始 detections 过滤成手机候选。
 * 返回 [{ score, box, tier: 'strong'|'weak' }]
 */
export function filterPhoneDetections(detections = [], opts = {}) {
  const strongScore = Number(opts.minScore) || 0.35;
  const weakScore = Math.min(strongScore, Number(opts.weakScore) || 0.22);
  const geo = opts.geometry || {};
  const list = Array.isArray(detections) ? detections : [];
  const entries = list.map((d) => ({
    category: String(d?.categories?.[0]?.categoryName || ''),
    score: Number(d?.categories?.[0]?.score) || 0,
    box: d?.boundingBox
  }));
  const others = entries.filter((e) => !PHONE_CATEGORY_RE.test(e.category) && e.score >= weakScore && e.box);
  const out = [];
  for (const e of entries) {
    if (!PHONE_CATEGORY_RE.test(e.category)) continue;
    if (e.score < weakScore) continue;
    if (!isPlausiblePhoneBox(e.box, geo)) continue;
    const veto = others.some((o) => {
      if (o.score < e.score - 0.08) return false;
      return boxIou(e.box, o.box) >= 0.35 || boxContains(o.box, e.box) >= 0.75;
    });
    if (veto) continue;
    out.push({ score: e.score, box: e.box, tier: e.score >= strongScore ? 'strong' : 'weak' });
  }
  return out.sort((a, b) => b.score - a.score);
}

function sameObject(a, b, minIou = 0.18) {
  if (!a || !b) return false;
  if (boxIou(a, b) >= minIou) return true;
  const ca = boxCenter(a), cb = boxCenter(b);
  return Math.hypot(ca.x - cb.x, ca.y - cb.y) <= 0.12;
}

/**
 * 时间确认门：强命中立即通过；弱命中需连续若干帧出现在同一位置；
 * 允许 1 帧漏检桥接，避免手抖/遮挡把一段持机切成多次。
 */
export class PhoneConfirmGate {
  constructor(opts = {}) {
    this.weakFrames = Number(opts.weakFrames) || 2;
    this.bridgeSamples = opts.bridgeSamples ?? 1;
    this.overlap = opts.overlap ?? 0.18;
    this.reset();
  }

  reset() {
    this.confirmed = [];
    this.weakStreak = 0;
    this.miss = 0;
    this.lastWeak = null;
  }

  push(candidates = [], opts = {}) {
    const list = Array.isArray(candidates) ? candidates : [];
    const strong = list.filter((c) => c.tier === 'strong');
    const weak = list.filter((c) => c.tier === 'weak');
    const weakFrames = Number(opts.weakFrames) || this.weakFrames;
    const bridge = Number.isFinite(opts.bridgeSamples) ? opts.bridgeSamples : this.bridgeSamples;

    if (strong.length) {
      this.confirmed = strong;
      this.weakStreak = 0;
      this.miss = 0;
      this.lastWeak = null;
      return { phones: strong, phoneDetected: true, strong: true };
    }

    const prevBox = this.lastWeak?.box || this.confirmed[0]?.box || null;
    const nearPrev = weak.some((w) => sameObject(w.box, prevBox, this.overlap));
    this.weakStreak = nearPrev ? this.weakStreak + 1 : (weak.length ? 1 : 0);
    this.lastWeak = weak[0] || null;

    if (weak.length && this.weakStreak >= weakFrames) {
      this.confirmed = weak;
      this.miss = 0;
      return { phones: weak, phoneDetected: true, strong: false };
    }

    if (this.confirmed.length && this.miss < bridge) {
      this.miss++;
      return { phones: this.confirmed, phoneDetected: true, strong: false };
    }

    this.miss = 0;
    this.confirmed = [];
    return { phones: [], phoneDetected: false, strong: false };
  }
}
