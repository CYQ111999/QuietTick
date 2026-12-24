# 贡献指南

欢迎来改静刻 QuietTick。Issue、PR、翻译、误报样本都算贡献。

## 开发前

1. Node.js 18+（推荐 20/22）
2. `git clone https://github.com/CYQ111999/QuietTick.git` 然后 `cd QuietTick`
3. `npm install` —— 自动准备 MediaPipe WASM 与本地模型
4. `npm run check` 语法自检，`npm test` 运行 6 套单元测试
5. `npm start`（Windows 使用 `bin\QuietTick.cmd`）启动

模型下载失败就手动跑 `npm run setup:assets`。

## 代码怎么放

```
app/main/             主进程：窗口、IPC、托盘、本地协议、分层存储
app/preload/          安全 API 白名单（contextBridge）
app/renderer/js/      渲染进程：检测、双语、激励、战报、页面逻辑
  i18n-core.js        纯函数双语词典（可在 Node 中独立单测）
  i18n.js             DOM 自动翻译与语言持久化
  phone_vision.js     手机判定：强弱置信度、几何约束、重叠否决
  phone_tracker.js    手机次数 / 时长聚合
  detector.js         FaceLandmarker + ObjectDetector 管线
  motivation.js       3 项任务、累计总专注、14 枚徽章
  reward.js           结束战报、评级、能量与等级
  pages/              六个页面各一个文件
```

改主进程要同步看 `app/preload/preload.js`，新增 IPC 必须走白名单，别在渲染进程直接摸 Node API。

## 提交规范

```
feat: 新功能
fix: 修 bug
docs: 文档
style: 样式调整
refactor: 重构
test: 测试
chore: 杂项
```

例子：`fix: 修正离屏判定的冷却时间计算`

## PR 检查清单

- [ ] `npm run check` 与 `npm test` 全部通过
- [ ] 没有把本地绝对路径、个人信息、抓拍画面写进代码
- [ ] 保持绝对静音红线：不添加声音、系统通知或抢焦点弹窗
- [ ] 保持纯本地红线：不引入运行时网络请求
- [ ] 新增界面文案已同步 `app/renderer/js/i18n-core.js` 中英文词典
- [ ] 改动涉及检测逻辑时，说明用什么场景验证的，且未改变「有效学习 = 总时长 − 手机 − 离开」口径
- [ ] 一个 PR 做一件事，别把重构和功能混一起

## 报告问题

issue 里带上：系统版本、Node 版本、复现步骤、控制台报错（Help 页面可以复制诊断信息）。涉及摄像头权限的问题，先确认系统设置里已经给 Electron 授权。

## 隐私底线

这是给普通人用的本地工具。任何改动都不能把摄像头画面、特征数据、训练样本偷偷发到外部。新增网络请求一律要写清楚用途，并且默认关闭。
