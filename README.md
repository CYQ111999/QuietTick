<div align="center">

<img src="resources/icons/quiet-tick-256.png" width="140" alt="QuietTick Logo">

# 静刻 QuietTick

**工作的时候，总会忍不住想拿手机。**

一刷就是十几分钟，回过神来半天过去了，却说不清时间到底花在哪。QuietTick 帮你看住这件事：在后台安静记下每次拿手机的次数与时长，把没被手机打断的时间，累计成真正属于你的专注。

[中文](README.md) · [English](README.en.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-2ea44f?style=for-the-badge)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-28-47848F?style=for-the-badge&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![MediaPipe](https://img.shields.io/badge/MediaPipe-Tasks%20Vision-009688?style=for-the-badge)](https://ai.google.dev/edge/mediapipe/solutions/vision)
[![Offline](https://img.shields.io/badge/Runtime-0%20Network%20Requests-E67E22?style=for-the-badge)](docs/README.md)
[![Silent](https://img.shields.io/badge/Mode-100%25%20Silent-6C5CE7?style=for-the-badge)](docs/README.md)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-0F6CBD?style=for-the-badge)](docs/README.md)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-ff69b4?style=for-the-badge)](docs/CONTRIBUTING.md)

</div>

> **核心公式只有一条：** 有效学习 / 工作时长 = 监测总时长 − 手机时长 − 离开时长。
> 摄像头画面全部在本机内存中处理，运行时**零联网、零声音、零系统通知**。

---

## 它怎么帮上忙

计时器只能告诉你坐了多久，回答不了「今天到底碰了几次手机、用了多久、真正专注了多久」。QuietTick 把摄像头对准桌面与手部，自动识别**手机使用**与**离开**，其余时间全部计入有效专注：

- 想安静：**零声音、零系统通知**，不响警报、不抢焦点，适合工作室与自习室；
- 想不打断工作：**后台常驻**，切页面、隐藏窗口都不影响统计；
- 想看见积累：**累计总专注时长**是唯一主指标，结束监测像领游戏奖励一样结算战报；
- 想安心：**画面只在本机内存中处理**，运行时零联网，数据留在自己的电脑里。

<div align="center">
  <img src="docs/assets/app-preview.png" width="880" alt="QuietTick 实时监控界面">
  <p align="center"><sub>实时监控 · 双模式 · 静默状态卡片 · 全部由摄像头数据驱动</sub></p>
</div>

---

## 核心特性

| 特性 | 说明 |
| --- | --- |
| **手机使用统计** | 次数、累计时长、逐次明细、今日与 7 天趋势；强/弱置信度 + 几何约束 + 非手机类别否决 + 多帧确认，降低遥控器/书本误报 |
| **双模式判定** | **写作业模式**（默认）：露出手部，低头书写与思考都算学习，仅露出手机并使用才计入；**工作模式**：持续高度低头 ≥10 秒按「疑似看手机」计入 |
| **绝对静音红线** | `sendNotification()` 恒返回 `false`，`playSound()` 为空操作；只有右下角 `showInactive` 静默卡片，不抢焦点、不响警报 |
| **累计总专注** | 唯一主指标，配合 3 项每日任务（今日打卡 / 今日深耕 / 手机自控）、8 周坚持日历、14 枚成就徽章，全部自动结算 |
| **领取式战报** | 停止监测即弹出奖励卡片：S～D 评级、专注能量与等级、累计总专注时长数字跳动增长、鼓励话语、新徽章与下一段目标 |
| **后台常驻** | 禁用 Chromium 后台定时器节流；隐藏/最小化后检测照常运行；关闭窗口只收进托盘，单实例锁防止多开 |
| **中英双语** | 设置 → 外观 → 语言，一键切换 中文 / English，含托盘与静默弹窗 |
| **隐私与分层存储** | 运行时零网络请求；明细 7 天 → 日摘要 365 天 → 月度平均，启动及每 6 小时自动清理 |
| **完全可配置** | 离席检测、静默弹窗、手机检测可单独开关；置信度、计时判定、结束宽限、采样频率均可调 |

---

## 30 秒上手

### 方式一：下载安装包（推荐）

前往 [Releases](https://github.com/CYQ111999/QuietTick/releases) 查看 Windows 发布包；便携版解压后直接运行 `静刻 QuietTick.exe`，数据与缓存固定保存在程序所在目录的 `data/` 下（不写 C 盘 AppData）。

### 方式二：源码运行

需要 Node.js 18+：

```bash
git clone https://github.com/CYQ111999/QuietTick.git
cd QuietTick
npm install          # 自动准备 MediaPipe WASM 与本地模型
npm start            # Windows 使用 bin\QuietTick.cmd
```

首次点击「开始监测」时允许摄像头权限 → 把摄像头对准桌面与手部 → 开始累计专注。

```bash
npm run check        # 37 个 JS 文件语法自检
npm test             # 6 套单元测试（手机判定 / 统计 / 激励 / 存储 / 战报 / 双语）
```

> 模型资源默认从 Google Storage 下载。网络不通时可手动把 `face_landmarker.task` 与 `efficientdet_lite0.tflite` 放进 `resources/models/`，或运行 `npm run setup:assets` 重试。

---

## 工作原理

```text
摄像头帧（仅内存）──┬── FaceLandmarker (478 点) ──→ 离席 / 在位
                   └── ObjectDetector (EfficientDet-Lite0) ──→ 手机检测
                                                         │
                           类别白名单 + 几何约束 + 重叠否决 + 多帧确认
                                                         │
                                                         ▼
                          PhoneSessionTracker（次数 / 时长 / 疑似低头）
                                                         │
                   有效专注 = 监测总时长 − 手机时长 − 离开时长
                                                         │
                    ┌────────────────┬───────────────────┴──────────────┐
                    ▼                ▼                                  ▼
              实时监控 / 统计     累计总专注 + 3 项任务              结束战报 + 能量升级
```

- **不读窗口标题、不采集屏幕内容**：在 B 站看学习视频或打开娱乐软件但用于学习，都不会误判。
- **数据口径统一**：所有任务、打卡、徽章、战报都来自摄像头计算出的同一份日统计，没有独立番茄钟计时器。

完整技术细节见 [docs/README.md](docs/README.md)。

---

## 项目结构

```text
QuietTick/
├── bin/QuietTick.cmd            # 唯一程序入口（桌面快捷方式指向它）
├── app/
│   ├── main/                    # Electron 主进程：窗口 / 托盘 / IPC / 存储
│   ├── preload/preload.js       # contextBridge 安全 API 白名单
│   └── renderer/                # UI、双语词典、检测器、激励与战报引擎
├── resources/                   # 模型、WASM、图标（随程序分发）
├── docs/                        # 产品文档、排障、贡献指南、配图
├── scripts/                     # 资源准备、语法检查、6 套单元测试
├── .github/                     # CI、Issue / PR 模板
└── LICENSE
```

---

## 数据存在哪

默认固定在本项目 `data/` 目录（不写 C 盘 AppData）：

| 层级 | 内容 | 默认保留 |
| --- | --- | --- |
| 明细层 | `records.json`、`snapshots/`、逐次手机事件与时段分布 | 7 天 |
| 日摘要层 | 每日有效学习 / 手机 / 打卡汇总 | 365 天 |
| 月度平均 | 超期日摘要折叠为月度平均 | 长期 |

设置页可查看存储占用、调整保留天数、立即清理与「打开数据目录」。

---

## 路线图

见 [ROADMAP.md](ROADMAP.md)。当前 v1.9.0 已完成：中英双语、累计总专注主视觉、领取式战报动画、单实例锁、品牌图标与目录分层。

---

## 贡献

欢迎 Issue、PR、翻译与误报样本反馈。开始前请阅读 [CONTRIBUTING.md](docs/CONTRIBUTING.md) 与 [行为准则](CODE_OF_CONDUCT.md)。

## 致谢

本项目基于上游 MIT 开源项目 [WangZiming-dev/FocusGuard](https://github.com/WangZiming-dev/FocusGuard) 二次开发，产品定位与界面已重构为「静刻 QuietTick」。依赖与技术参考：[Electron](https://www.electronjs.org/)、[MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision)、[EfficientDet-Lite0](https://tfhub.dev/tensorflow/efficientdet/lite0/detection/1)。第三方许可见 [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md)。

## 许可

[MIT](LICENSE) © 2026 QuietTick Contributors

---

<div align="center">
  如果 QuietTick 帮你能多安静专注一会儿，点个 Star 就是最好的鼓励。
  <br><sub>Built for quiet workspaces. Silent by design.</sub>
</div>
