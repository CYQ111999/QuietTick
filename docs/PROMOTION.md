# QuietTick 宣传素材包

仓库地址：https://github.com/CYQ111999/QuietTick
主视觉：`docs/assets/app-preview.png`、`docs/assets/banner.svg`

## 一句话卖点

> 静刻 QuietTick：一个只在后台默默统计「手机次数 / 时长」的静音桌面应用。有效专注 = 监测总时长 − 手机 − 离开；摄像头画面从不出本机，结束监测像领游戏奖励一样结算累计总专注时长。

## 三条核心钩子

1. **不评价坐姿，只管手机**：写作业露出手部，低头书写与思考都算学习；工作模式持续高度低头 ≥10 秒才算疑似用手机。
2. **工作室绝对静音**：零声音、零系统通知、不抢焦点，仅右下角静默卡片；运行时零联网。
3. **游戏式结算**：结束监测弹出战报，累计总专注时长数字跳动增长，S–D 评级 + 专注能量 + 徽章。

## CSDN / 掘金文章标题候选

- 《写了款只管手机不管坐姿的静音专注软件：Electron + MediaPipe，运行时零联网》
- 《别再靠番茄钟自欺了：用摄像头只统计手机使用与离开，我把累计专注做成了游戏战报》
- 《工作室绝对安静怎么做专注统计？开源一个纯本地手机检测桌面应用》

## 社区短帖（V2EX / 知乎 / 小红书）

```text
做学习时总忍不住刷手机，但坐姿并不重要，番茄钟也没法证明自己真的没碰手机。
所以写了「静刻 QuietTick」：

· 摄像头本地识别手机与离开，不读窗口标题、不录屏，B 站看学习视频不会误判
· 有效专注 = 监测总时长 − 手机时长 − 离开时长
· 写作业模式：露出手部，低头书写/思考都算学习；工作模式：持续低头 ≥10 秒疑似用手机
· 绝对静音：无声音、无系统通知、不抢焦点，适合工作室/图书馆
· 结束监测像领奖励一样弹战报，累计总专注时长数字跳动增长，3 项任务 + 14 枚徽章
· 纯本地、中英双语、MIT 开源

GitHub：https://github.com/CYQ111999/QuietTick
欢迎提 Issue 反馈手机漏判/误判场景，也欢迎 Star 和 PR。
```

## X / Twitter 英文短帖

```text
QuietTick — a silent, local-first focus tracker.

Effective focus = monitored time − phone time − away time.
On-device webcam detection (MediaPipe), zero network requests, zero sound, zero notifications.
Homework Mode & Work Mode, 3 daily missions, cumulative focus, and a game-like reward report when you stop.

MIT · Electron · Bilingual
https://github.com/CYQ111999/QuietTick
```

## GitHub Release 说明模板

```markdown
## 静刻 QuietTick v1.9.0

- 新增中英文双语：设置 → 外观 → 语言，一键切换并持久化
- 累计总专注时长主视觉 + 结束领取式战报（数字跳动增长 / S–D 评级 / 专注能量与等级）
- 只关心手机使用与离开：写作业模式 / 工作模式，双模式可切换
- 绝对静音红线 + 运行时零联网 + 单实例锁 + 分层存储自动清理
- 37 个 JS 语法自检通过，6 套单元测试全部通过

下载 Windows 安装包后双击安装即可；源码运行见 README。
```

## 推荐标签

`#开源` `#Electron` `#MediaPipe` `#专注力` `#效率工具` `#隐私保护` `#本地优先` `#桌面应用` `#静音` `#GitHub`

## 发布检查清单

- [ ] README 首屏截图与仓库描述已更新
- [ ] Topics 已配置（见仓库设置）
- [ ] CI 徽章显示通过
- [ ] Release 附带安装包与更新日志
- [ ] 社交平台发布后把反馈链接汇总到 Issue
