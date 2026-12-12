# Store listing copy

Copy and paste these fields into AMO, the Chrome Web Store, and Partner Center.
Keep the wording consistent across stores.

## Name

```
Ad Speed for YouTube & Netflix
```

## Short description (Chrome: max 132 characters)

```
Play YouTube and Netflix ads at up to 3× speed, then restore normal playback automatically.
```

91 characters.

## Detailed description

```
Ad Speed makes the ads you already watch take less time. It plays in-stream ads on YouTube and Netflix at 2× speed by default, then restores normal playback when the ad ends.

• Choose any ad speed from 1× to 3×
• Return to 1× or to the speed you were watching at
• Works on YouTube (including embeds and YouTube Music) and Netflix
• Applies settings instantly to open tabs
• Preserves audio pitch, so 2× does not sound like chipmunks
• Local-only: no analytics, no network requests, no data collection

Ads are not blocked, skipped, or removed. They still play in full — just faster. The extension only changes the HTML5 video playback rate.

The popup shows live status for the current tab, the exact signal that detected an ad, and a short recent-activity list. If an ad is not detected, a diagnostics button copies the player details so the detection rules can be improved.

Notes:
• Netflix detection is best-effort and may need updates when Netflix changes its player.
• YouTube Shorts ads and some server-side stitched ads are not covered.
• Changing speed may affect how the site counts watch time or ad completion. Nothing is bypassed.
```

## Category

- AMO: **Productivity**
- Chrome Web Store: **Productivity**
- Edge Add-ons: **Productivity**

## Tags / search terms

```
YouTube, Netflix, ads, ad speed, playback speed, video speed, 2x
```

## Single purpose statement (Chrome and Edge)

```
Speed up in-stream video ads on YouTube and Netflix and restore normal playback when the ad ends.
```

## Permission justifications

### `storage`

```
Stores the user's on/off choice, chosen ad speed, post-ad behavior, and debug preference locally. No data is transmitted.
```

### Host access / content scripts on YouTube and Netflix

```
A content script runs on YouTube, YouTube nocookie embeds, and Netflix to detect when an ad is playing and change the HTML5 video playbackRate. Page content is not collected, stored, or transmitted.
```

### Clipboard (diagnostics button)

```
When the user clicks the diagnostics button, the extension copies a text snapshot of the current player markup to the clipboard. The extension does not read the clipboard and does not transmit the snapshot.
```

## Remote code

```
No. All JavaScript is included in the extension package.
```

## Data collection

```
The extension collects no user data. Settings are stored locally with the storage API. There are no analytics, network requests, accounts, or third-party services.
```

## Support and homepage

Use these public URLs on all three listings:

```
Homepage:       https://github.com/ecoolcat/ad-speed
Support:        https://github.com/ecoolcat/ad-speed/issues
Privacy policy: https://ecoolcat.github.io/ad-speed/privacy.html
```

Use the developer account email only where a store form requires an email
address. Do not publish a personal email in the listing copy or the repository.

## Screenshot captions (optional)

1. “Ads play at 2× — then normal playback returns automatically.”
2. “Pick any ad speed from 1× to 3×.”
3. “Live status shows when an ad is detected and which signal matched.”

## Release notes — 1.0.6

```
First public release.

• Plays in-stream ads on YouTube and Netflix at 2× by default
• Restores 1× automatically, or the previous content speed if selected
• Adjustable ad speed from 1× to 3×
• Live status, recent activity, and a diagnostics button in the popup
• No analytics, no network requests, and no data collection
• Available for Firefox, Chrome, and Microsoft Edge
```