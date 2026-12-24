# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| 1.9.x | Yes |
| < 1.8 | No |

## Privacy Guarantees

- QuietTick makes **zero network requests at runtime**.
- Video frames are processed in renderer memory by MediaPipe WASM and never uploaded.
- Optional snapshots are stored only under the local `data/snapshots/` folder and auto-cleaned.

## Reporting a Vulnerability

Please report security issues privately through GitHub Security Advisories rather than opening a public issue. Include reproduction steps and affected version. We will acknowledge within 72 hours.
