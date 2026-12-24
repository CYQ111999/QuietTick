/** 渲染进程共享常量：只保留正常 / 离开 / 看手机 */
export const STATES = {
  normal: { label: '正常学习', color: '#0E7C5A', desc: '人在座位前，未检测到手机', advice: '保持住。' },
  away: { label: '离开', color: '#5B6B7A', desc: '摄像头前检测不到人', advice: '回到座位上继续学习。' },
  phone: { label: '看手机', color: '#D92D20', desc: '检测到手机，已计入使用时长', advice: '手机已计入今日使用时长。' }
};

export const CLASS_LIST = ['normal', 'away', 'phone'];

export const THRESHOLD_DEFS = [
  { key: 'awaySeconds', name: '离席判定秒数', min: 1, max: 30, unit: '秒', def: 4, tip: '普通模式下检测不到人的持续时间' },
  { key: 'homeworkAwaySeconds', name: '写作业模式离席秒数', min: 3, max: 60, unit: '秒', def: 10, tip: '书写/思考时低头或短暂离开镜头，超过该时长才计离开' },
  { key: 'deepLookSeconds', name: '工作模式疑似低头秒数', min: 3, max: 60, unit: '秒', def: 10, tip: '持续高度低头超过该时长，即使没拍到手机也按疑似用手机计入' }
];
