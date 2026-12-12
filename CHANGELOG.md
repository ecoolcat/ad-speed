# Changelog

All notable changes to Ad Speed are recorded here. The version in
`package.json` and `manifest.json` is the single source of truth.

## [1.0.7] — 2026-12-12

Re-release with no code changes. 1.0.6 was accidentally uploaded to AMO as an
unlisted version, and AMO reserves a version number per add-on across channels,
so a listed 1.0.6 could no longer be uploaded.

## [1.0.6] — 2026-12-12

First public release.

- Plays in-stream ads on YouTube and Netflix at 2× by default.
- Restores 1× when an ad ends, or the previous content speed if selected.
- Adjustable ad speed from 1× to 3×.
- Supports YouTube embeds, YouTube Music, and Netflix modular ad overlays.
- Live status, recent activity, and a diagnostics button in the popup.
- Local-only settings with no analytics, network requests, or data collection.
- Store packages for Firefox, Chrome, and Microsoft Edge built from one source.
