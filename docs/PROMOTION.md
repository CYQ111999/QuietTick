# QuietTick 宣传素材包

仓库地址：https://github.com/CYQ111999/QuietTick
主视觉：`docs/assets/app-preview.png`、`docs/assets/banner.svg`

## 一句话卖点

> 工作的时候，总会忍不住想拿手机。静刻 QuietTick 在后台安静记下你「碰了几次、用了多久」，把没被手机打断的时间，累计成看得见的专注。

## 三条核心钩子

1. **「一刷手机，半天就没了」**：摄像头本地量化手机次数与时长，有效专注 = 监测总时长 − 手机 − 离开；写作业露出手部，书写与思考都算学习。
2. **「工作室里不能有任何声音」**：全程零声音、零系统通知、不抢焦点，运行时零联网，画面从不出本机。
3. **「一个人很难坚持」**：结束监测像领游戏奖励一样弹出战报，累计总专注时长数字跳动增长，S–D 评级 + 专注能量 + 徽章。

## CSDN / 掘金文章标题候选

- 《上班总忍不住摸手机？我做了个零声音、纯本地的专注统计工具》
- 《别再靠番茄钟自欺了：用摄像头只统计手机使用与离开，我把累计专注做成了游戏战报》
- 《工作室绝对安静怎么做专注统计？开源一个纯本地手机检测桌面应用》

## 社区短帖（V2EX / 知乎 / 小红书）

```text
工作的时候，总会忍不住想拿手机，番茄钟也没法证明自己真的没碰手机。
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

下载 Windows 便携包解压后直接运行 `静刻 QuietTick.exe` 即可；源码运行见 README。
```

## 推荐标签

`#开源` `#Electron` `#MediaPipe` `#专注力` `#效率工具` `#隐私保护` `#本地优先` `#桌面应用` `#静音` `#GitHub`

## 发布检查清单

- [ ] README 首屏截图与仓库描述已更新
- [ ] Topics 已配置（见仓库设置）
- [ ] CI 徽章显示通过
- [ ] Release 附带安装包与更新日志
- [ ] 社交平台发布后把反馈链接汇总到 Issue
