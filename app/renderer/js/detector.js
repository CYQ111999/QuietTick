/**
 * 本地检测引擎（离席 + 手机版）：
 * FaceLandmarker 判断人是否在镜头前；ObjectDetector + EfficientDet-Lite0 检测手机。
 * 不判定坐姿（驼背/前倾/歪斜等已移除）。视频帧只在内存处理，不上传、不落盘。
 */
import { FaceLandmarker, ObjectDetector, FilesetResolver } from '@mediapipe/tasks-vision';
import { sleep, clamp } from './utils.js';
import { filterPhoneDetections, PhoneConfirmGate, modelScoreThreshold, isDeepLookDown } from './phone_vision.js';

export class FocusDetector {
  constructor({ video, canvas, settings, onFrame, onStatus }) {
    this.video = video;
    this.canvas = canvas;
    this.settings = settings;
    this.onFrame = onFrame || (() => {});
    this.onStatus = onStatus || (() => {});
    this.running = false;
    this.face = null;
    this.object = null;
    this.lastPhones = [];
    this.phoneConfirmed = false;
    this.phoneGate = new PhoneConfirmGate();
    this._frameNo = 0;
    this.stream = null;
    this.lastFeatures = null;
    this.lastState = 'normal';
    this.lastConfidence = 0;
    this.counters = {};
    this.pending = { state: 'normal', frames: 0 };
    this.fps = 0;
    this._lastTs = 0;
  }

  async init() {
    this.onStatus('正在加载本地模型…');
    const wasm = 'focusguard://local/assets/wasm';
    let fileset;
    try {
      fileset = await FilesetResolver.forVisionTasks(wasm);
    } catch (err) {
      throw new Error('WASM 资源不可用，请在项目目录运行 npm run setup-assets。' + err.message);
    }
    const faceOpts = { runningMode: 'VIDEO', numFaces: 1 };
    try {
      this.face = await FaceLandmarker.createFromOptions(fileset, {
        ...faceOpts,
        baseOptions: { modelAssetPath: 'focusguard://local/assets/models/face_landmarker.task', delegate: 'GPU' }
      });
    } catch {
      this.face = await FaceLandmarker.createFromOptions(fileset, {
        ...faceOpts,
        baseOptions: { modelAssetPath: 'focusguard://local/assets/models/face_landmarker.task', delegate: 'CPU' }
      });
    }

    // 手机检测：COCO 含 cell phone，本地 tflite；输入阈值放宽，由 phone_vision 做二次确认
    const phoneCfg = this.settings.phone || {};
    const scoreThreshold = modelScoreThreshold(phoneCfg.minConfidence, phoneCfg.weakConfidence);
    for (const delegate of ['GPU', 'CPU']) {
      try {
        this.object = await ObjectDetector.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: 'focusguard://local/assets/models/efficientdet_lite0.tflite', delegate },
          runningMode: 'VIDEO',
          scoreThreshold,
          maxResults: 20
        });
        break;
      } catch { /* 尝试下一后端 */ }
    }
    if (!this.object) this.onStatus('手机检测模型未加载，请运行 npm run setup:assets');
    this.onStatus('本地模型已就绪');
    await this.refreshCameras();
  }

  async refreshCameras() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((d) => d.kind === 'videoinput');
    } catch { return []; }
  }

  updateSettings(s) {
    this.settings = s;
  }

  async start() {
    if (this.running) return;
    if (!this.face || !this.object) await this.init();
    const cam = this.settings.camera || {};
    const constraints = {
      audio: false,
      video: {
        ...(cam.deviceId ? { deviceId: { exact: cam.deviceId } } : {}),
        width: { ideal: Number(cam.width) || 640 },
        height: { ideal: Number(cam.height) || 480 },
        frameRate: { ideal: Number(cam.fps) || 15 }
      }
    };
    this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    this.video.srcObject = this.stream;
    await this.video.play();
    this.running = true;
    this.counters = {};
    this.pending = { state: this.lastState, frames: 0 };
    this.phoneGate.reset();
    this.lastPhones = [];
    this.phoneConfirmed = false;
    this._loop();
  }

  stop() {
    this.running = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.video.srcObject = null;
    this.lastFeatures = null;
    this.lastPhones = [];
    this.phoneConfirmed = false;
    this.phoneGate.reset();
    this.lastState = 'normal';
    this.lastConfidence = 0;
    this.onStatus('已停止');
  }

  /** 抓拍当前帧（仅用于离席记录的本地快照） */
  captureFrame(w = 320, h = 240) {
    if (!this.stream || this.video.readyState < 2) return '';
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(this.video, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.72);
  }

  _extract(faceRes) {
    const fl = faceRes?.faceLandmarks?.[0];
    if (!fl || fl.length < 400) return null;
    const minX = Math.min(...fl.map((p) => p.x));
    const maxX = Math.max(...fl.map((p) => p.x));
    const minY = Math.min(...fl.map((p) => p.y));
    const maxY = Math.max(...fl.map((p) => p.y));
    const w = maxX - minX, h = maxY - minY;
    const eyeMid = { x: (fl[33].x + fl[263].x) / 2, y: (fl[33].y + fl[263].y) / 2 };
    const nose = fl[4] || fl[1];
    const chin = fl[152] || { x: eyeMid.x, y: maxY };
    const eyeToNose = nose.y - eyeMid.y;
    const eyeToChin = chin.y - eyeMid.y;
    return {
      facePresent: true,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      w, h, area: w * h,
      pitch: eyeToNose / Math.max(h, 1e-4),
      noseChin: eyeToNose / Math.max(eyeToChin, 1e-4)
    };
  }

  /** 只判「在 / 离席」，不再对坐姿做任何评价；写作业模式放宽离席容忍 */
  _evaluate(f) {
    const det = this.settings.detection || {};
    const th = det.thresholds || {};
    const fps = Math.max(1, this.settings.camera?.fps || 15);
    const awayEnabled = det.awayEnabled !== false;
    const homework = this.settings.homeworkMode !== false;
    const awaySeconds = Number(homework ? (th.homeworkAwaySeconds ?? 10) : (th.awaySeconds ?? 4)) || 4;
    let candidate = 'normal';
    let confidence = 0.98;

    if (awayEnabled && !f) {
      this.counters.away = (this.counters.away || 0) + 1;
      const need = Math.max(2, Math.round(awaySeconds * fps));
      if (this.counters.away >= need) {
        candidate = 'away';
        confidence = clamp(0.7 + this.counters.away / (need * 3), 0.7, 0.99);
      }
    } else {
      this.counters.away = 0;
    }

    const needFrames = Math.max(1, Number(this.settings.detection?.minFrames) || 3);
    if (candidate === this.pending.state) this.pending.frames++;
    else this.pending = { state: candidate, frames: 1 };
    if (this.pending.frames >= needFrames) {
      this.lastState = candidate;
      this.lastConfidence = confidence;
      return { state: candidate, confidence };
    }
    return { state: this.lastState, confidence: this.lastConfidence };
  }

  _extractPhones(objRes) {
    const cfg = this.settings.phone || {};
    return filterPhoneDetections(objRes?.detections, {
      minScore: Number(cfg.minConfidence) || 0.35,
      weakScore: Number(cfg.weakConfidence) || 0.22
    });
  }

  _drawOverlay(faceRes, phones = []) {
    const c = this.canvas;
    if (!c) return;
    const ctx = c.getContext('2d');
    const vw = this.video.videoWidth || 640, vh = this.video.videoHeight || 480;
    if (c.width !== vw || c.height !== vh) { c.width = vw; c.height = vh; }
    ctx.clearRect(0, 0, vw, vh);
    if (!this.settings.camera?.showLandmarks) return;
    for (const p of phones) {
      const b = p.box;
      if (!b) continue;
      const color = p.tier === 'strong' ? '#D92D20' : '#D97706';
      ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, vw / 240);
      ctx.strokeRect(b.originX * vw, b.originY * vh, b.width * vw, b.height * vh);
      ctx.fillStyle = color;
      ctx.font = '600 12px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(`手机 ${Math.round(p.score * 100)}%`, b.originX * vw, Math.max(14, b.originY * vh - 5));
    }
    const fl = faceRes?.faceLandmarks?.[0];
    if (fl) {
      ctx.strokeStyle = '#38bdf8'; ctx.fillStyle = '#0ea5e9'; ctx.lineWidth = Math.max(1, vw / 500);
      ctx.beginPath();
      ctx.moveTo(fl[33].x * vw, fl[33].y * vh);
      ctx.lineTo(fl[263].x * vw, fl[263].y * vh);
      ctx.stroke();
      [33, 263, 4].forEach((i) => {
        ctx.beginPath(); ctx.arc(fl[i].x * vw, fl[i].y * vh, Math.max(2, vw / 260), 0, Math.PI * 2); ctx.fill();
      });
    }
  }

  async _loop() {
    // MediaPipe VIDEO 模式要求时间戳严格递增，且 landmarker 实例在 stop/start 之间复用，
    // 时间戳必须存在实例上持续累加，否则重启监测后会收到 Packet timestamp mismatch。
    while (this.running) {
      const t0 = performance.now();
      this._frameNo++;
      if (this.video.readyState >= 2 && this.face) {
        this._lastTs += 1;
        try {
          const faceRes = this.face.detectForVideo(this.video, this._lastTs);
          const phoneCfg = this.settings.phone || {};
          const every = Math.max(1, Number(phoneCfg.sampleEvery) || 1);
          const phoneSampled = phoneCfg.enabled !== false && !!this.object && this._frameNo % every === 0;
          if (phoneSampled) {
            const raw = this._extractPhones(this.object.detectForVideo(this.video, this._lastTs));
            const judged = this.phoneGate.push(raw, { bridgeSamples: every >= 3 ? 2 : 1 });
            this.lastPhones = judged.phones;
            this.phoneConfirmed = judged.phoneDetected;
          } else if (phoneCfg.enabled === false || !this.object) {
            this.lastPhones = [];
            this.phoneConfirmed = false;
            this.phoneGate.reset();
          }
          const f = this._extract(faceRes);
          this.lastFeatures = f;
          const fps = Math.max(1, Number(this.settings.camera?.fps) || 15);
          const deepLookSec = Number(this.settings.detection?.deepLookSeconds) || 10;
          let suspectedPhone = false;
          // 工作模式（写作业模式关闭）：持续高度低头 ≥10 秒视为疑似用手机；
          // 写作业模式：低头书写/思考一律不算，只认画面里真实出现的手机。
          if (this.settings.homeworkMode === false && phoneCfg.enabled !== false && f && isDeepLookDown(f)) {
            this.counters.deepLook = (this.counters.deepLook || 0) + 1;
            if (this.counters.deepLook >= Math.max(2, Math.round(deepLookSec * fps))) {
              suspectedPhone = !this.phoneConfirmed;
            }
          } else {
            this.counters.deepLook = 0;
          }
          const judged = this._evaluate(f);
          let state = judged?.state || this.lastState;
          let confidence = judged?.confidence || this.lastConfidence;
          if (suspectedPhone) {
            state = 'phone';
            confidence = clamp(0.65 + this.counters.deepLook / (deepLookSec * fps * 4), 0.65, 0.9);
          }
          this.lastState = state;
          this.lastConfidence = confidence;
          this._drawOverlay(faceRes, this.lastPhones);
          this.onFrame({
            features: f,
            state,
            confidence,
            phones: suspectedPhone ? [] : this.lastPhones,
            phoneDetected: this.phoneConfirmed || suspectedPhone,
            suspectedPhone,
            phoneSampled
          });
        } catch (err) {
          this.onStatus('检测异常：' + err.message);
        }
      }
      const inst = 1000 / Math.max(5, this.settings.camera?.fps || 15);
      const elapsed = performance.now() - t0;
      this.fps = this.fps ? this.fps * 0.85 + (1000 / Math.max(elapsed, 1)) * 0.15 : 1000 / Math.max(elapsed, 1);
      await sleep(Math.max(4, inst - elapsed));
    }
  }

  destroy() {
    this.stop();
    try { this.face?.close(); } catch {}
    try { this.object?.close(); } catch {}
  }
}
