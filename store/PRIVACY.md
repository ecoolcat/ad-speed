# Privacy Policy — Ad Speed for YouTube & Netflix

**Last updated:** 12 December 2026

Ad Speed for YouTube & Netflix (“Ad Speed”, “the extension”) does not collect,
transmit, sell, or share personal data. This policy applies to the Firefox,
Chrome, and Microsoft Edge versions of the extension.

This policy is published at
<https://ecoolcat.github.io/ad-speed/privacy.html>. The same text is maintained
in `docs/privacy.html` for the public site.

## What the extension stores

Ad Speed saves your preferences locally using the browser's extension storage
API:

- whether the extension is enabled;
- the playback speed used for ads (1× to 3×);
- whether playback returns to 1× or to the previous speed after an ad;
- whether debug logging is enabled.

These settings stay on your device. They are not sent to the developer or to any
third party. Removing the extension removes its stored settings.

## Network requests

The extension makes no network requests. It has no analytics, telemetry,
advertising, accounts, or third-party services.

## Page access

A content script runs only on:

- `youtube.com` and `youtube-nocookie.com`
- `netflix.com`

The content script reads the page's video element and visible ad-related player
markup to decide when an ad is playing, then changes the video's `playbackRate`.
Page content is not collected, stored, or transmitted for any other purpose.

## Diagnostics

If you click **“Ad playing but not detected? Copy diagnostics”**, the extension
builds a text snapshot of the current player and video details and copies it to
your clipboard. The extension does not read your clipboard, save the snapshot,
or send it anywhere. You choose whether to share the copied text.

## Permissions

- **Storage:** saves the preferences listed above locally.
- **Host access on YouTube and Netflix:** required to detect ads and adjust
  playback speed on those sites.

The extension requests no other permissions.

## Children's privacy

The extension does not collect personal data from anyone, including children.

## Changes to this policy

If this policy changes, the updated version will be published at the same URL
with a new “Last updated” date. Material changes will also be noted in the
extension's release notes.

## Contact

Questions about this policy or the extension? Open an issue at
<https://github.com/ecoolcat/ad-speed/issues>.
