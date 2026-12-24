<div align="center">

<img src="resources/icons/quiet-tick-256.png" width="140" alt="QuietTick Logo">

# QuietTick

**At work, you keep reaching for your phone.**

One quick scroll turns into fifteen minutes, and by the time you look up, half the day is gone — with no idea where it went. QuietTick helps you keep an eye on it: quietly counting every pickup and every minute in the background, so the time you didn't spend on your phone adds up to real focus.

[中文](README.md) · [English](README.en.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-2ea44f?style=for-the-badge)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-28-47848F?style=for-the-badge&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![MediaPipe](https://img.shields.io/badge/MediaPipe-Tasks%20Vision-009688?style=for-the-badge)](https://ai.google.dev/edge/mediapipe/solutions/vision)
[![Offline](https://img.shields.io/badge/Runtime-0%20Network%20Requests-E67E22?style=for-the-badge)](docs/README.md)
[![Silent](https://img.shields.io/badge/Mode-100%25%20Silent-6C5CE7?style=for-the-badge)](docs/README.md)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-ff69b4?style=for-the-badge)](docs/CONTRIBUTING.md)

</div>

> **One formula:** Effective study / work time = monitored time − phone time − away time.
> Video frames are processed **on-device in memory only**. Zero network requests, zero sound, zero system notifications.

---

## How It Helps

A timer tells you how long you sat at your desk, but not how many times you reached for your phone or how much of that time was real focus. QuietTick points the camera at your desk and hands, measures **phone use** and **absence**, and counts everything else as effective focus:

- **Stay quiet**: zero sound, zero system notifications, no focus-stealing popups — made for shared studios and libraries.
- **Stay in flow**: runs in the background; switching pages or hiding the window never interrupts tracking.
- **See it add up**: cumulative total focus is the one headline metric, settled with a game-like reward report when you stop.
- **Stay private**: video frames are processed in memory on this device only; zero runtime network requests.

<div align="center">
  <img src="docs/assets/app-preview-en.png" width="880" alt="QuietTick Live Monitor">
  <p align="center"><sub>Live monitor · dual modes · silent corner popups · 100% camera-driven</sub></p>
</div>

---

## Features

| Feature | Details |
| --- | --- |
| **Phone usage tracking** | Count, total duration, session log, 7-day trend; strong/weak confidence + geometry checks + non-phone overlap veto + multi-frame confirmation |
| **Two detection modes** | **Homework Mode** (default): keep hands visible, writing or thinking while looking down counts as study; **Work Mode**: sustained deep head-down ≥10s counts as suspected phone use |
| **Strictly silent** | `sendNotification()` always returns `false`; `playSound()` is a no-op; only non-focus-stealing bottom-right cards |
| **Cumulative focus** | One headline metric, 3 daily missions, 8-week calendar, 14 badges — all auto-settled from camera data |
| **Reward report** | On stop: S–D grade, focus energy & level, animated total focus counter, encouragement, new badges and next goal |
| **Background resident** | Background timer throttling disabled; tray-only close; single-instance lock prevents duplicates |
| **Bilingual UI** | Settings → Appearance → Language: 中文 / English, including tray and popups |
| **Privacy & tiered retention** | Zero runtime network; 7-day details → 365-day daily summaries → monthly averages, auto-cleaned |
| **Configurable** | Toggle away detection, popups, phone detection; tune confidence, hold/grace ms, sampling rate |

---

## Quick Start

### Binary release

Check [Releases](https://github.com/CYQ111999/QuietTick/releases) for Windows builds. The portable build runs `静刻 QuietTick.exe` directly and keeps all data in `data/` next to the executable (no AppData writes).

### From source (Node.js 18+)

```bash
git clone https://github.com/CYQ111999/QuietTick.git
cd QuietTick
npm install
npm start
```

Allow camera access on your first "Start Session" click, frame your desk and hands, and begin.

```bash
npm run check   # syntax check for 37 JS files
npm test        # 6 unit test suites
```

---

## How It Works

```text
Webcam frame (in-memory)
  ├── FaceLandmarker (478 pts)  ──────────────→ Away / Present
  └── ObjectDetector (EfficientDet-Lite0) ───→ Phone candidate
                                                 │
                  class whitelist + geometry + overlap veto + multi-frame gate
                                                 │
                                                 ▼
                       PhoneSessionTracker (count / duration / suspected)
                                                 │
                 Effective focus = monitored − phone − away
                                                 │
                 ┌───────────────┬───────────────┴──────────────┐
                 ▼               ▼                              ▼
          Live Monitor / Stats   Cumulative Focus + Missions   Reward Report
```

- No window titles, no screen scraping: watching a study video in a media app is never flagged.
- One single source of truth: every mission, streak, badge and report uses the same daily stats.

---

## License & Credits

[MIT](LICENSE) © 2026 QuietTick Contributors. Based on the upstream MIT project [WangZiming-dev/FocusGuard](https://github.com/WangZiming-dev/FocusGuard), redesigned as QuietTick. Powered by [Electron](https://www.electronjs.org/) and [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision). See [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md).
