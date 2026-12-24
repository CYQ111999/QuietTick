/** 全局常量：状态定义、默认设置（只关注离开与手机） */
const STATES = {
  normal: { label: '正常学习', labelEn: 'Focused', color: '#0E7C5A', desc: '人在座位前，未检测到手机' },
  away: { label: '离开', labelEn: 'Away', color: '#5B6B7A', desc: '摄像头前检测不到人' },
  phone: { label: '看手机', labelEn: 'Phone Use', color: '#D92D20', desc: '检测到手机，已计入使用时长' }
};

const CLASS_LIST = ['normal', 'away', 'phone'];

const DEFAULT_SETTINGS = {
  general: {
    startMinimized: false,
    closeToTray: true,
    retentionDays: 7,          // 兼容旧字段：明细保留天数
    detailRetentionDays: 7,    // 明细层（事件记录、快照、时段分布）保留天数
    summaryRetentionDays: 365, // 日摘要层保留天数，超期折叠为月度平均
    autoCleanup: true,
    autoStart: false,
    language: 'zh', // zh | en
    maxRecords: 3000
  },
  appearance: {
    theme: 'system' // system | light | dark
  },
  camera: {
    deviceId: '',
    width: 640,
    height: 480,
    fps: 15,
    mirror: true,
    showLandmarks: false
  },
  privacy: {
    blurPreview: false
  },
  homeworkMode: true, // 写作业模式：书写、思考都算学习，只扣手机与离开
  detection: {
    minFrames: 3,
    awayEnabled: true, // 可在设置里关闭离席检测，此时学习时长 = 总时长 − 手机
    deepLookSeconds: 10, // 工作模式下持续高度低头，视为疑似用手机
    thresholds: {
      awaySeconds: 4,
      homeworkAwaySeconds: 10
    }
  },
  // 静音红线：声音与系统通知在渲染层与主进程均被硬禁用，仅保留右下角静默弹窗
  alerts: {
    popup: true,
    sound: false,
    notification: false,
    silentMode: true,
    cooldownSeconds: 20,
    maxPerHour: 20,
    snoozeMinutes: 5,
    soundType: 'chime'
  },
  phone: {
    enabled: true,
    minConfidence: 0.35,   // 强命中阈值：达到即立即判定为手机
    weakConfidence: 0.22,  // 弱命中阈值：需连续多帧同位置确认，兼顾召回与防误报
    holdMs: 350,           // 手机在画面中连续出现多久才记为一次使用
    graceMs: 3500,         // 手机离开画面多久才结束本次使用（防止短暂遮挡断段）
    sampleEvery: 1,        // 每 N 帧跑一次物体检测，默认每帧检测以提高召回
    popupOnStart: true
  },
  goals: {
    focusRatio: 80,
    studyMinutes: 120 // 每日有效学习时长目标（分钟）
  },
  motivation: {
    checkInMinutes: 60, // 每日打卡门槛（有效学习分钟）
    phoneLimitMin: 20,  // 每日手机时长上限（分钟）
    popup: true         // 里程碑静默弹窗
  }
};

module.exports = { STATES, CLASS_LIST, DEFAULT_SETTINGS };
