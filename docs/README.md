<p align="center">
  <img src="resources/icons/quiet-tick-256.png" width="180" alt="静刻 QuietTick 图标">
</p>

<h1 align="center">静刻 QuietTick · 安静专注统计</h1>

<p align="center"><strong>工作的时候，总会忍不住想拿手机。</strong><br>静刻 QuietTick 在后台安静记下每次拿手机的次数与时长，把没被手机打断的时间累计成真正属于你的专注。</p>

> **v1.9.0 新增**：中英文双语（设置 → 外观 → 语言），覆盖界面、托盘、静默弹窗与战报。
>
> **本分支改造说明（v1.8.0-quiet-tick，基于上游 MIT 版）**
> - **产品更名（v1.8.0）**：正式更名为「静刻 QuietTick」——静（绝对静音、远离手机干扰）+ 刻（每一刻累计为有效专注时长）。窗口、托盘、桌面快捷方式与品牌图标统一。
> - **累计专注与 3 项任务（v1.8.0）**：激励页以「累计总专注时长」为主视觉与下一里程碑进度；每日任务精简为 3 项（今日打卡 / 今日深耕 / 手机自控），彻底移除「两次拿手机之间不被打断」等易误判的间隔任务。
> - **战报数字跳动增长（v1.8.0）**：结束监测领取战报时，累计总专注时长、本段有效专注、专注占比与专注能量以游戏战力式数字跳动增长呈现，段位提升时给出升级横幅；尊重系统「减少动态效果」设置。
> - **结束战报奖励（v1.7.0）**：每次点「停止监测」弹出「领取战报」卡片，用本段开始/结束的日统计差值结算有效学习、手机次数/时长与专注占比，给出 S/A/B/C/D 评级、激励话语、下一段目标与「专注能量」；能量累计升级（每 300 能量 1 级，存 `focusguard_reward_v1`），本段新解锁徽章一并展示。纯奖励反馈，不改变摄像头统计口径。
> - **产品定位（v1.6.0）**：只关心手机使用与离开。核心口径：**学习 / 工作时长 = 监测总时长 − 手机时长 − 离开时长**。默认「写作业模式」：引导露出手部，低头书写与思考都算学习，只有画面里露出手机并使用才计入；切到「工作模式」：应持续看电脑，高度低头持续 ≥10 秒即使没拍到手机也按「疑似看手机」计入次数与时长。离席检测、静默弹窗、手机检测均可在设置里单独关闭。
> - **手机判定增强（v1.6.0）**：`app/renderer/js/phone_vision.js` 实现「类别白名单 + 几何合理性 + 重叠非手机否决 + 弱命中多帧确认」，物体检测输入阈值降到 0.19、`maxResults: 20`、逐帧采样；强命中 0.35 立即判定，0.22～0.35 需连续两帧同位置确认；`holdMs=350`、`graceMs=3500`，提高持机召回同时压住遥控器/书本/笔记本误报。
> - **静音红线**：主进程 `sendNotification()` 恒返回 false，渲染层 `playSound()` 为空操作；全程零声音、零系统通知，仅右下角静默弹窗（`showInactive`，不抢焦点）。
> - **手机检测**：新增 `efficientdet_lite0.tflite`（COCO 含 `cell phone`），与 FaceLandmarker 共用 MediaPipe WASM 管线；`app/renderer/js/phone_tracker.js` 将命中聚合成「拿起手机」事件，统计次数与累计时长，记录同时写入 `records.json`（历史记录 / 时间线 / CSV 共用）。
> - **统计口径**：有效学习时长 = 监测中扣除手机与离席的秒数；按天持久化在 `localStorage`（`focusguard_daily_v2`）。统计页提供每日目标、7 天学习/手机趋势、今日时段对比、手机明细。
> - **唯一时间口径**（v1.5.0）：彻底移除独立番茄钟计时器；所有任务、打卡、连续天数、成就徽章与界面进度只由摄像头计算的有效学习时长与手机数据驱动，杜绝「计时在走但摄像头未监测」的口径分裂。
> - **分层存储与定期清理**（v1.4.0）：明细层默认 7 天（`data/records.json`、`data/snapshots/`、每日 `events` 与时段分布）→ 日摘要层默认 365 天（每日汇总数值，支撑连续打卡 / 日历 / 趋势）→ 超期折叠为月度平均（`focusguard_monthly_v1`）。启动及每 6 小时自动清理，设置页可查看占用与手动清理；训练样本与模型不自动删除。
> - **打卡激励**（v1.3.0 / v1.5.0 / v1.8.0）：「打卡激励」页与 `app/renderer/js/motivation.js` 自动结算累计总专注时长、每日打卡、连续天数、3 项每日任务、近 8 周坚持日历与 14 枚成就徽章；里程碑仅以静默弹窗提示，不改动摄像头检测逻辑。
> - **后台常驻**：已禁用 Chromium 后台定时器节流（`backgroundThrottling: false` + 3 个启动开关），隐藏/最小化后检测与统计照常运行；`closeToTray` 默认开启，点右上角 X 只收进托盘不退出；托盘可「查看今日统计」，需彻底停止时右键托盘「退出（停止监测）」。
> - **启动与图标**：全程序只有一个入口 `bin/QuietTick.cmd`（桌面快捷方式「静刻 QuietTick」指向它），主进程启用 `requestSingleInstanceLock()` 单实例锁，重复双击只会唤起已有窗口，不会多开托盘图标或检测进程；窗口、托盘与快捷方式统一使用 `resources/icons/quiet-tick.ico` / `quiet-tick-64.png`（白底圆角方形 + 黑色圆环与中心点）。数据目录固定到项目内 `data/`，依赖与运行时全在 `runtime/`，均不写 C 盘。开发调试 `npm start`，测试 `npm test`。

<p align="center">
  <img src="https://img.shields.io/badge/Electron-28-47848F?logo=electron&logoColor=white" alt="Electron 28">
  <img src="https://img.shields.io/badge/MediaPipe-Tasks%20Vision-009688" alt="MediaPipe">
  <img src="https://img.shields.io/badge/许可证-MIT-green" alt="MIT License">
  <img src="https://img.shields.io/badge/联网-运行时零联网-orange" alt="离线运行">
</p>

<p align="center">
  纯本地运行的手机使用统计桌面应用。摄像头 + MediaPipe 人脸与物体检测，<br>
  <strong>运行时零联网</strong>，图像、模型、记录全部只存在你自己电脑里。
</p>

---

## 为什么做这个

工作的时候，总会忍不住想拿手机；一刷就是十几分钟，回过神来却说不清时间花在哪。真正需要被量化的是「拿了几次、用了多久、累计专注了多久」。

静刻 QuietTick 用摄像头只做两件事：检测手机、检测是否离开。学习 / 工作时长由总监测时长扣除手机与离开得出，并持续累计为「累计总专注时长」。写作业模式引导露出手部，低头书写与思考都不算玩手机；工作模式则把持续高度低头 ≥10 秒视为疑似用手机。画面只在内存里过一遍，从不出本机。

## 功能

| 能力 | 说明 |
| ---- | ---- |
| 手机统计（核心） | 使用次数、累计时长、逐次明细、今日与近 7 天趋势 |
| 双模式切换 | 写作业模式（露出手部，低头书写/思考不算玩手机）／工作模式（高度低头 ≥10 秒按疑似用手机计入） |
| 离席检测 | 可在设置里关闭；写作业模式默认 10 秒容忍，工作模式 4 秒 |
| 防误报判定 | 类别白名单 + 几何约束 + 重叠非手机否决 + 弱命中连续帧确认 |
| 静音提醒 | 仅右下角静默卡片，不发声、不弹系统通知、不抢焦点；弹窗可关 |
| 今日有效学习 | 环形进度 + 手机次数/时长 + 连续打卡与任务进度，全部由摄像头数据计算 |
| 累计专注与激励 | 累计总专注时长、3 项每日任务、8 周坚持日历、14 枚成就徽章，自动结算 |
| 结束战报 | 停止监测领取战报，累计时长与专注能量数字跳动增长、S~D 评级、段位升级 |
| 结束战报 | 停止监测即弹出领取式报告：S～D 评级、专注能量与等级、激励话语、新徽章、下段目标 |
| 今日时间线 | 把当天离开与手机记录按时间画成彩色条 |
| 每日目标 | 有效学习目标进度 + 连续达标天数 + 近 7 天周小结 |
| 可配置 | 强/弱置信度、计时判定、结束宽限、采样频率、冷却与上限，均可按需关闭 |
| 数据管理 | 历史记录、抓拍缩略图、搜索、备注、CSV 导出、按天清理 |
| 外观 | 浅色 / 深色 / 跟随系统，命令面板（⌘K），预览画面可模糊 |
| 完全离线 | 运行时不请求任何外部服务，数据只在项目 `data/` 目录 |

## 快速开始

需要 Node.js 18+。

```bash
git clone https://github.com/CYQ111999/QuietTick.git
cd QuietTick
npm install       # 自动准备 MediaPipe WASM 与本地模型
npm start
```

首次点「开始监测」时允许摄像头权限 → 保持摄像头能拍到桌面与手部 → 完成。

- 语法自检：`npm run check`
- 单元测试：`npm test`
- 资源重新准备：`npm run setup:assets`（模型下载失败时用）

> 模型下载走 Google Storage。如果网络不通，手动把 `face_landmarker.task` 和 `efficientdet_lite0.tflite` 放进 `resources/models/` 即可，应用会正常启动。

### 桌面 APP

不想装 Node，直接去 [Releases](../../releases) 下载打包好的版本：

- **macOS Apple 芯片（M1/M2/M3/M4/M5）**：`*-arm64.dmg`（推荐），或 `*-arm64-mac.zip`
- **macOS Intel**：`*-x64.dmg`（推荐），或 `*-x64-mac.zip`
- **Windows**：`.exe` 安装包

macOS 首次打开提示「来自身份不明的开发者」时，**右键图标 → 打开 → 再点打开**。项目没有购买 Apple 开发者签名。

## 怎么用

1. 打开「实时监控」，确认「写作业模式」已开启，点开始监测并允许摄像头权限。
2. 写作业模式默认开启：让摄像头拍到桌面与手部，低头书写、思考都算学习；需要按「看电脑」标准统计时切到工作模式（高度低头 ≥10 秒按疑似用手机计入）。
3. 在「设置 · 模式开关」按需关闭离席检测或静默弹窗；在「设置 · 手机检测」调强/弱置信度与计时判定。
4. 「数据统计」和「历史记录」看手机次数、时长与趋势。

快捷键：`⌘K / Ctrl+K` 命令面板，`Ctrl/Cmd + 1~6` 切页面，`S` 稍后提醒。

## 技术架构

**画面处理**：`getUserMedia` 的视频帧送进 MediaPipe FaceLandmarker（478 点，只用于判断是否离席）与 ObjectDetector（EfficientDet-Lite0，COCO `cell phone`）。原始帧不落盘、不上传。

**手机判定（`phone_vision.js`）**：模型输入阈值放到 0.19 提升召回，再用类别白名单、框几何合理性、与更高置信度非手机框的重叠否决、弱命中连续两帧同位置确认来抑制误报；`PhoneSessionTracker` 把命中聚合成「拿起手机」事件并统计次数与时长。

**稳定性**：离席按秒数累计（写作业模式 10 秒、普通模式 4 秒）；手机命中 `holdMs=350`、`graceMs=3500`；离席提醒有冷却和每小时上限。

**打包**：`extraResources` 把模型和 WASM 放到 `Resources/fg-assets/`，主进程用 `focusguard://` 自定义协议映射给渲染进程，asar 打包后照样能加载。

## 项目结构（桌面软件分层）

```
QuietTick/
├── bin/                          # 唯一程序入口
│   └── QuietTick.cmd             # 启动器（桌面快捷方式指向此文件）
├── app/                          # 应用代码
│   ├── main/                     # Electron 主进程：窗口 / 协议 / IPC / 存储 / 托盘
│   ├── preload/preload.js        # contextBridge 安全 API 白名单
│   └── renderer/                 # 渲染层：index.html / css / vendor / js
├── resources/                    # 静态资源（只读，随程序分发）
│   ├── models/                   # MediaPipe 人脸 / 手机检测模型
│   ├── wasm/                     # MediaPipe WASM 运行时
│   └── icons/                    # 托盘 / 快捷方式 / 打包图标
├── runtime/                      # 运行时依赖（Electron + npm 依赖）
│   └── node_modules/
├── data/                         # 用户数据（配置 / 记录 / 快照 / 训练样本）
├── docs/                         # 产品与开源文档
├── scripts/                      # 资源准备 / 语法检查 / 单元测试
├── package.json                  # 元数据与打包配置
└── LICENSE
```

## 数据存在哪

所有文件在 Electron 的 `userData` 目录：

- 当前版本固定为项目内 `data/`（不写 C 盘 AppData）

```
data/electron/    # Electron 用户数据
data/records.json # 离席与手机事件记录
data/snapshots/   # 离席抓拍
data/config/      # 设置（写作业模式、离席、手机判定阈值）
```

设置页有「打开数据目录」按钮。卸载应用不会自动删这些文件，需要你自己处理。

## 打包

```bash
npm run dist        # 全平台
npm run dist:mac    # macOS dmg + zip
npm run dist:win    # Windows nsis + zip
npm run dist:linux  # Linux AppImage
```

图标改完重新生成：`python3 scripts/make-icons.py`（需要 Pillow，macOS 还需要 `iconutil`）。

## 边界说明

- 手机识别依赖光线与摄像头取景（需拍到桌面与手部）；漏判或误判时在「设置 · 手机检测」微调强/弱置信度。
- 离席依赖人脸是否在画面内；写作业模式默认 10 秒容忍，也可在设置里直接关闭离席检测。
- 「在位率」与连续在位时长基于当前会话逐帧累计，退出程序后从零开始。
- 这是学习习惯辅助工具，所有统计口径仅来自摄像头对手机使用与离开的识别。

## 贡献

看 [CONTRIBUTING.md](CONTRIBUTING.md)。issue 和 PR 都欢迎。

## 许可

MIT © 2026 小码同学。第三方组件见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
