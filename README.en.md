<div align="center">

<img src="resources/icons/quiet-tick-256.png" width="140" alt="QuietTick Logo">

# QuietTick

**Silent Focus Tracking · Only Phone Use & Absence**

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

## Why QuietTick

What actually breaks a study session is not posture — it is picking up your phone. QuietTick uses your webcam to measure **phone use** and **absence** only; everything else counts as effective focus. Stop a session and claim a reward report with animated cumulative focus growth.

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
- No posture scoring: slouching or looking down to write is never penalized.
- One single source of truth: every mission, streak, badge and report uses the same daily stats.

---

## License & Credits

[MIT](LICENSE) © 2026 QuietTick Contributors. Based on the upstream MIT project [WangZiming-dev/FocusGuard](https://github.com/WangZiming-dev/FocusGuard), redesigned as QuietTick. Powered by [Electron](https://www.electronjs.org/) and [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision). See [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md).
