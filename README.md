# Ad Speed for YouTube & Netflix

[![CI](https://github.com/ecoolcat/ad-speed/actions/workflows/ci.yml/badge.svg)](https://github.com/ecoolcat/ad-speed/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-e5484d.svg)](LICENSE)

A cross-browser extension for **Firefox, Chrome, and Edge** that plays ads at
**2× speed by default** and returns to normal playback when the ad ends. You can
pick any speed from 1× to 3× and choose whether playback returns to 1× or to the
speed you were watching at.

Ads are **not blocked, skipped, or removed** — they still play in full, just
faster. The extension only changes the HTML5 video playback rate.

- **Source and issues:** <https://github.com/ecoolcat/ad-speed>
- **Support:** <https://github.com/ecoolcat/ad-speed/issues>
- **Release:** <https://github.com/ecoolcat/ad-speed/releases/tag/v1.0.7>
- **Privacy policy:** <https://ecoolcat.github.io/ad-speed/privacy.html>

## Features

- Speeds up in-stream ads on **YouTube** (including embeds and YouTube Music)
  and **Netflix**.
- Restores **1×** when the ad ends, or optionally the previous content speed.
- Re-applies the ad speed if the site resets it mid-ad.
- Applies settings instantly to open tabs; no page reload needed.
- Preserves audio pitch, so 2× does not sound like chipmunks.
- Local-only: no analytics, no network requests, settings stay in extension
  storage on your device.

## Install

Store listings are being prepared. The first public release is **1.0.7** on all
three stores.

- **Firefox 140+** — install from [addons.mozilla.org](https://addons.mozilla.org/)
  once the listed 1.0.7 release is approved. The signed 1.0.5 build installed
  from file keeps working; install the 1.0.7 XPI from AMO to update.
- **Chrome** — install from the Chrome Web Store once 1.0.7 is approved.
- **Edge** — install from Microsoft Edge Add-ons once 1.0.7 is approved.

Store links will be added to this README when the listings go live. See
[PUBLISHING.md](PUBLISHING.md) for the release process and current status.
Release packages are built locally with `npm run build` and uploaded by hand;
they are not committed to the repository.

### Development install

```sh
git clone https://github.com/ecoolcat/ad-speed.git
cd ad-speed
npm install
npm run build
```

- **Firefox:** open `about:debugging#/runtime/this-firefox`, click
  **Load Temporary Add-on…**, and select `dist/firefox/manifest.json`. Or run
  `npm run start` for a disposable development profile.
- **Chrome:** open `chrome://extensions`, enable **Developer mode**, click
  **Load unpacked**, and select `dist/chrome`.
- **Edge:** open `edge://extensions`, enable **Developer mode**, click
  **Load unpacked**, and select `dist/edge`.

Development builds loaded this way disappear when the browser restarts. They
are only for testing; use the store builds for daily use.

## Usage

Click the toolbar icon to open the popup:

- **Toggle** — turn the extension on/off.
- **Play ads at** — 1×, 1.25×, 1.5×, 1.75×, 2× (default), 2.5×, or 3×.
- **After each ad** — **Back to 1×** (default) or **Previous speed**.
- **Debug logging** — prints why an ad was detected to the developer console
  (info level).

Settings are saved automatically and pushed to every open YouTube/Netflix tab.

The small line under the on/off status shows live diagnostics for the active
tab: extension version, site, current playback rate, whether an ad is detected,
the signal that matched, and whether the watchdog is holding 1×. It does not
require debug logging. Below it, **Recent activity** keeps the last few events
in memory, so you can watch an ad, then open the popup and see exactly which
signal matched. The line refreshes every second while the popup is open.

If an ad is playing but the status still says **no ad detected**, open the
popup during the ad and click **Ad playing but not detected? Copy diagnostics**.
It copies a snapshot of the player markup (player and video details, ad-like
class names, `data-uia` values, visible labels) so the detection rules can be
updated. The snapshot is only created when you click and is never saved.

## How it works

A content script runs at `document_start` on YouTube, YouTube nocookie embeds,
and Netflix. It checks the player every 250 ms and also listens for media
events, which keeps overhead negligible.

**YouTube** is straightforward: the player element has the class `ad-showing`
for the entire ad. When the class appears the ad video's `playbackRate` is set,
and when it disappears the content rate is restored.

**Netflix** does not expose one stable public marker. The extension combines
several independent signals, all required to be genuinely visible (layout,
non-zero opacity, and on-screen):

1. Ad classes such as `watch-video--ad-playing`, `ad-badge`, or Netflix's
   modular overlay `watch-video--modular-ads-container`.
2. Ad-specific `data-uia` values such as `ad-badge`, `ad-countdown`,
   `ad-timer`, `ad-banner`, or `ads-info-container` / `ads-info-text`.
3. Visible labels that include a counter or phrase: `Ad 1 of 2`,
   `Ad · 0:15`, `Advertisement`, `Ad ends in 10s`, or localized labels such as
   Korean `광고`.

A bare `Ad` is trusted only when a visible countdown sits in the same small
overlay, so a split title such as *Ad Astra* does not match. The all-caps `AD`
label is intentionally ignored: Netflix uses **AD** for audio description.
Audio-description markers (all-caps `AD`, or an `aria-label` of "Audio
Description") are ignored even when their class looks like an ad badge. Caption
and timeline-progress subtrees are ignored as well.

As a final backstop, if a Netflix ad signal stays active for more than three
minutes, the extension assumes it is a false positive, restores 1×, and leaves
detection off until that signal clears.

When an ad starts, the script remembers the current content rate. If the site
resets the rate during the ad, the `ratechange` listener and the polling loop
put it back. At ad end, the rate returns to 1× (or the remembered speed if
configured).

## Limitations

- **Netflix detection is best-effort.** Netflix can rename its internal
  classes at any time. The combined heuristics are chosen to survive small
  changes, but a major player rewrite may need an update. A false signal is
  capped at three minutes by the watchdog.
- **YouTube Shorts ads** and other non-player ad formats are not covered.
- Sites can technically clamp or reset `playbackRate`; the extension keeps
  retrying, but a future player could refuse rate changes entirely.
- The extension cannot speed up ads delivered as server-side stitched video if
  the player forces a rate of 1 (rare; it still retries).
- Changing speed may affect how the site counts watch time or ad completion.
  Ads still play; nothing is bypassed.

## Troubleshooting

The popup's **live status line** is the quickest diagnostic: it reports the
running content-script version, the current rate, and the exact signal matched
for an ad. If it says **“No content script on this tab”**, reload the page. If
you just updated the extension, also reload the extension itself, then reload
the tab; a stale version number means the tab is still running an old build.

For a textual log, enable **Debug logging**:

- **Firefox:** open **Tools → Browser Console** (`Ctrl+Shift+J`). Content-script
  messages appear there, not in the page console.
- **Chrome / Edge:** open DevTools on the YouTube or Netflix tab (`F12`) and
  look in the Console. Content-script logs appear in the page's console.

Look for `[Ad Speed]` info messages. Each detection reports the signal that
matched, e.g. `Ad detected on netflix (ad text "Ad 1 of 2")`.

- **No `[Ad Speed]` line:** debug logging is off, the console is hiding
  info-level messages, or the content script is not loaded. The popup's live
  status and **Recent activity** list work without the console.
- **An ad was not sped up:** the log usually shows no detection. Inspect the ad
  overlay in DevTools, then add a matching selector to
  `NF_AD_ELEMENT_SELECTORS` or the class/text patterns in `content.js`.
- **Normal playback was sped up:** the log names the false-positive signal.
  Tighten or remove that signal and reload the page. On Netflix the watchdog
  restores 1× automatically after three minutes if the signal never clears.
  Toggle Ad Speed off to recover immediately.
- **Playback freezes after right-clicking the video once or twice:** look for a
  second ad-speed or playback-rate add-on. Two extensions driving
  `video.playbackRate` on the same player fight over it, and the player can
  wedge until the page reloads. Disable the other add-on and reload the tab. Ad
  Speed has no `contextmenu` handler and never pauses or resumes playback, so it
  cannot cause that freeze on its own.

After loading an updated build, reload any open YouTube or Netflix tab so the
new content script is used.

The 250 ms tick means an ad may play for a fraction of a second at normal speed
before speeding up.

## Development

```
manifest.json        Firefox manifest (MV3)
content.js           Content script: detection, speed engine, settings sync
popup/               Toolbar popup (HTML/CSS/JS)
icons/               PNG icons
scripts/build.mjs    Builds Firefox, Chrome, and Edge packages from one version
test/engine.test.js  jsdom tests for detection and speed restoration
store/               Listing copy, privacy policy source, and store assets
docs/                GitHub Pages site (landing page and public privacy policy)
.github/workflows/   CI: tests, build, Firefox lint, and package artifacts
dist/                Generated packages (gitignored)
```

```sh
npm ci                   # install the locked dependencies
npm test                 # jsdom unit tests (28)
npm run lint             # Mozilla web-ext lint on the source manifest
npm run build            # dist packages for Firefox, Chrome, and Edge
npm run verify           # tests + build + Firefox lint
npm run start            # launch a disposable Firefox profile
```

`package.json` is the single version source. The build fails if
`manifest.json` does not match it, and writes that same version into all three
packages. See [PUBLISHING.md](PUBLISHING.md) for store submission steps.

CI runs `npm run verify` on every push to `main` and uploads the three ZIPs as a
workflow artifact. The build is deterministic; the same source produces the same
ZIP bytes.

## Privacy

Ad Speed has no accounts, analytics, telemetry, or network requests. Settings are
stored locally by the browser. The full policy is at
<https://ecoolcat.github.io/ad-speed/privacy.html>; its source is
[`store/PRIVACY.md`](store/PRIVACY.md), with the public HTML in
[`docs/privacy.html`](docs/privacy.html).

## License

MIT. See [LICENSE](LICENSE).
