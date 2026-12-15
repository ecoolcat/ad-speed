# Publishing Ad Speed

This is the release guide for **Ad Speed for YouTube & Netflix**. The extension
is built once and packaged per store; the store listings, account setup, and
review are the remaining manual work.

## Source repository

- Repository: <https://github.com/ecoolcat/ad-speed>
- Issues and support: <https://github.com/ecoolcat/ad-speed/issues>
- Public privacy policy: <https://ecoolcat.github.io/ad-speed/privacy.html>
- CI: <https://github.com/ecoolcat/ad-speed/actions/workflows/ci.yml>
- Release: <https://github.com/ecoolcat/ad-speed/releases/tag/v1.0.7>

GitHub Pages serves the site from the `docs/` directory on `main`. The extension
packages do not include the repository docs or store assets.

## Current release

| Store | Package | Version | Status |
| --- | --- | --- | --- |
| Firefox / AMO | `dist/ad-speed-firefox-1.0.7.zip` | 1.0.7 | Ready to submit as a **listed** version |
| Chrome Web Store | `dist/ad-speed-chrome-1.0.7.zip` | 1.0.7 | Ready to submit |
| Microsoft Edge Add-ons | `dist/ad-speed-edge-1.0.7.zip` | 1.0.7 | Ready to submit |

All three packages use **the same version, 1.0.7**. `package.json` is the single
source of truth. `scripts/build.mjs` refuses to build if `manifest.json` differs,
and writes the same version into every staged manifest. Chrome and Edge are
therefore always identical in version to AMO.

The GitHub repository, Pages site, and documentation were added after the 1.0.6
packages were built, which did not justify a bump by itself. **1.0.7** exists
because 1.0.6 was accidentally uploaded to AMO as an unlisted version: AMO
reserves a version number per add-on across channels, and even a deleted version
cannot be reused, so the listed upload needs a fresh number.

Build and validate:

```sh
npm install
npm run verify
```

This runs the 28 jsdom tests, builds all three packages, and runs
`web-ext lint` against the Firefox package. The current build reports:

- 28/28 tests passing
- `web-ext lint`: 0 errors, 0 notices, 0 warnings
- ZIP integrity verified with `unzip -t`
- Chromium manifests contain no `browser_specific_settings` or `gecko_android`
- Every `manifest.json` is at the ZIP root, as all three stores require
- 12/12 Chromium end-to-end checks passing against `dist/chrome`: ad plays at
  2×, content returns to 1×, previous-speed mode restores 1.5×, popup uses
  `chrome.storage.local` and `chrome.tabs.sendMessage`, status and diagnostics
  round-trip, and no extension console errors
- Full SHA-256 hashes are written to `dist/SHA256SUMS`

Verify the packages independently:

```sh
cd dist
sha256sum -c SHA256SUMS
unzip -t ad-speed-firefox-1.0.7.zip
```

## File permissions

`scripts/build.mjs` ignores the process umask for release output:

- `dist/` and its subdirectories are set to **0755**.
- Every staged file, ZIP, and `SHA256SUMS` is set to **0644**.
- ZIP entries are written with mode **0100644**, so no packaged file is
  executable and stores always see normally readable files.

`store/assets` is also kept at 0644, with directories at 0755. A restrictive
umask such as **0027** therefore cannot leave the artifacts themselves
unreadable.

This does not change the permissions of the home directory. On this machine
`/home/kham` is **0700**, so other local users still cannot traverse to the
artifacts even though `dist/` is 0755. That does not affect browser uploads or
store review; it only matters if you serve the files from a local web server or
share them with another account.

## Versioning: why 1.0.7 and not 1.0.0

The Firefox add-on already has the ID `ad-speed@kham.tools`, with **1.0.5**
signed as an unlisted/self-distributed build. AMO will not accept a lower or
reused version for the same add-on ID, so resetting Firefox to 1.0.0 is not
possible on this listing. The reset was dropped, and all stores use **1.0.7**.

If a 1.0.0 Firefox listing is ever mandatory, it requires a **new add-on ID, a
new AMO listing, and reinstalling the extension** — the existing signed 1.0.5
install will not update to a different ID. That is not recommended.

Chrome and Edge are independent stores, but they intentionally use 1.0.7 too so
support, release notes, and bug reports always refer to one version number.

## Firefox — addons.mozilla.org (AMO)

The existing add-on is unlisted at 1.0.5. Mozilla's current guidance (confirmed
by an AMO moderator in December 2026) is that the same add-on can be moved to
the public listing by uploading a **new version** and choosing **On this site**
for distribution. A new add-on ID is not needed. Existing unlisted 1.0.5 users
keep working, and the listed 1.0.7 becomes the public version.

### The accidental unlisted 1.0.6

Uploading 1.0.6 from the first upload page without clicking **Change** created
an **unlisted** 1.0.6 version. AMO reserves version numbers per add-on across
channels, and its duplicate check includes deleted versions, so 1.0.6 cannot be
re-uploaded as listed even after deleting it. Delete or ignore the unlisted
1.0.6 from **Manage Status & Versions**, then submit 1.0.7 as listed.

### Submit the listed version

1. Sign in at <https://addons.mozilla.org/developers/>.
2. On **My Add-ons**, find **Ad Speed for YouTube & Netflix** and click
   **New Version** (or open **More** → **Manage Status & Versions** and click
   **Upload a New Version**).
3. The upload page opens under the heading **Where to Host Version**. Because
   1.0.5 was unlisted, it preselects **On your own**. Click the **Change**
   link immediately to the right of that text.
4. On the **How to Distribute this Version** page, select **On this site**
   (subtitle: "Your submission is publicly listed on addons.mozilla.org") and
   click **Continue**. This is the "On this site" switch. The upload page
   should now read **On this site** under **Where to Host Version**.
5. Upload:
   ```
   dist/ad-speed-firefox-1.0.7.zip
   ```
6. Keep the manifest version at **1.0.7**. AMO needs a version it has not seen.
7. Complete the listing details (AMO opens the listing form after the channel
   change):
   - **Name:** Ad Speed for YouTube & Netflix
   - **Summary:** Play YouTube and Netflix ads at up to 3× speed, then restore
     normal playback automatically.
   - **Description:** use the text in `store/listing.md`.
   - **Release notes:** use the 1.0.7 notes in `store/listing.md`.
   - **Category:** Productivity
   - **License:** MIT (the repository includes `LICENSE`)
   - **Privacy policy:** use
     <https://ecoolcat.github.io/ad-speed/privacy.html>.
   - **Screenshots:** use `store/assets/screenshot-popup.png` (1280×800);
     additional shots are optional.
   - **Tags:** YouTube, Netflix, ads, playback speed, video speed
   - **Support website:** <https://github.com/ecoolcat/ad-speed/issues>
   - **Support email:** use the developer account email if a separate email
     field is mandatory. Do not publish it in the repository.
8. Submit for review. Automated validation is usually quick; listed add-ons
   can take longer if they are selected for manual review.

### Review timing

A first public listing can be held for review before it appears; updates to an
existing listing often go live immediately and are reviewed afterward. A
submission made over a weekend may wait until reviewers pick it up on a business
day. Two calendar days (one business day) is not a delay.

- **Awaiting Review** is a normal queue status. Do not delete the version,
  re-upload it, or submit a duplicate listing. Deletion does not free the
  version number, so the replacement would have to be 1.0.8.
- If the public page already shows **Add to Firefox**, the listing is live and
  review is happening after publication. If it shows “not publicly listed” or
  404, it is still queued.
- If there is no change after **7–10 business days**, contact AMO support with
  the add-on ID (`ad-speed@kham.tools`), the version (`1.0.7`), and the
  submission date. Use the Developer Hub’s support link or
  <https://support.mozilla.org/>.

### If the "Change" link is missing or loops

If **Change** sends you to **Submit a New Add-on**, do **not** continue: that
flow rejects the package with “Duplicate add-on ID found.” Go back to the
existing add-on instead. You can open the distribution page directly (replace
`<slug>` with the slug shown in the Manage page URL):

```
https://addons.mozilla.org/en-US/developers/addon/<slug>/versions/submit/distribution
```

If the direct URL also fails, contact AMO support with the add-on ID
(`ad-speed@kham.tools`) and the exact steps. The moderator guidance is explicit
that a new add-on is not required.

### Data collection

The manifest declares:

```json
"data_collection_permissions": {
  "required": ["none"]
}
```

The extension makes no network requests and stores settings locally. Use that
answer consistently in the AMO privacy section.

### Self-distributed XPI

The previously signed 1.0.5 `.xpi` remains valid. Once the listed 1.0.7 is
approved, AMO hosts the signed 1.0.7 XPI on the public listing; users can
install it from AMO or download the file from the version page. A separate
unlisted 1.0.7 signing is not required for the store release.

## Chrome Web Store

### Account requirements (one-time)

1. Register as a Chrome Web Store developer at
   <https://chrome.google.com/webstore/devconsole/>.
2. Pay the **one-time US$5 registration fee**.
3. Verify the developer contact email and enable 2-Step Verification if
   prompted. The account email cannot be changed later.
4. Complete any **trader / non-trader** declaration shown for your region (EU
   Digital Services Act requirements).

New developer accounts can face longer review. The code itself is ready.

### Submit the item

1. Open the developer dashboard → **New item**.
2. Upload:
   ```
   dist/ad-speed-chrome-1.0.7.zip
   ```
3. **Store listing:**
   - **Name:** Ad Speed for YouTube & Netflix
   - **Short description:** use the short description in `store/listing.md`
     (91 characters; Chrome's limit is 132).
   - **Detailed description:** use `store/listing.md`.
   - **Category:** Productivity
   - **Language:** English (United States)
   - **Store icon:** comes from the 128×128 icon in the package.
   - **Screenshots:** at least **1 required**, up to **5**. Upload
     `store/assets/screenshot-popup.png` (1280×800). The same image works for
     all three stores.
   - **Small promotional tile:** optional, 440×280
     (`store/assets/small-promo-440x280.png`).
   - **Marquee:** optional, 1400×560
     (`store/assets/marquee-1400x560.png`).
4. **Privacy practices:**
   - **Single purpose:** “Speed up in-stream video ads on YouTube and Netflix
     and restore normal playback when the ad ends.”
   - **Permission justification — `storage`:** “Stores the user's on/off
     choice, ad speed, post-ad behavior, and debug preference locally. No data
     is transmitted.”
   - **Host access justification:** “A content script runs on YouTube and
     Netflix to detect ad playback and change the HTML5 video `playbackRate`.
     Page content is not collected or transmitted.”
   - **Remote code:** No.
   - **Data usage:** disclose that the extension collects **no** user data;
     certify the limited-use statements.
   - **Privacy policy URL:** use
     <https://ecoolcat.github.io/ad-speed/privacy.html>.
   - **Support URL:** <https://github.com/ecoolcat/ad-speed/issues>.
5. **Distribution:** public, all regions, free.
6. Submit for review. Expect several business days; new accounts can take
   longer.

## Microsoft Edge Add-ons

### Account requirements (free)

1. Join the **Microsoft Partner Center** at
   <https://partner.microsoft.com/dashboard/microsoftedge/> with a Microsoft
   account.
2. Register as an Edge extension developer. Partner Center may ask for identity
   verification (individual or company); this can take time.
3. No registration fee.

### Submit the extension

1. In Partner Center, create a new extension submission.
2. Upload:
   ```
   dist/ad-speed-edge-1.0.7.zip
   ```
3. **Store listing** (per language, e.g. `en-US`):
   - **Extension name:** Ad Speed for YouTube & Netflix
   - **Short description:** use `store/listing.md`.
   - **Detailed description:** use `store/listing.md`.
   - **Extension logo:** required, 1:1. Use the generated
     `store/assets/icon-300.png` (300×300).
   - **Screenshots:** optional, up to 6. Upload
     `store/assets/screenshot-popup.png` (1280×800, accepted size).
   - **Small promotional tile:** optional, 440×280
     (`store/assets/small-promo-440x280.png`).
   - **Large promotional tile:** optional, 1400×560
     (`store/assets/marquee-1400x560.png`).
   - **Search terms:** YouTube, Netflix, ad speed, playback speed, video speed.
4. **Privacy:**
   - **Single purpose:** same statement as Chrome.
   - **Permission justification:** same `storage` and host-access text as
     Chrome.
   - **Remote code:** No.
   - **Data usage:** no collection, no transmission, no sale.
   - **Privacy policy URL:** use
     <https://ecoolcat.github.io/ad-speed/privacy.html>.
   - **Support URL:** <https://github.com/ecoolcat/ad-speed/issues>.
5. Submit for certification. Microsoft’s published guidance allows up to
   **7 business days**.

## What still needs a human

The code, packages, public repository, and privacy site are done. These account
and submission steps remain:

- [ ] **AMO:** 1.0.7 submitted as **On this site**; awaiting review as of
      2026-12-14.
- [ ] **Chrome:** register/pay the US$5 fee, complete the trader declaration,
      upload the ZIP, fill the listing and privacy practices, submit.
- [ ] **Edge:** create/verify the Partner Center developer account, upload the
      ZIP, fill the listing and privacy sections, submit.
- [x] **Screenshots:** `store/assets/screenshot-popup.png` is a real 1280×800
      capture of the Chrome build's popup with a detected YouTube ad. Chrome
      requires one; this satisfies it. Additional shots (Netflix, settings) are
      optional.
- [x] **Edge logo:** `store/assets/icon-300.png` (300×300) generated from
      `icons/icon-128.png`.
- [x] **Promotional tiles:** `store/assets/small-promo-440x280.png` and
      `store/assets/marquee-1400x560.png` are optional uploads for Chrome and
      Edge.
- [x] **Privacy policy URL:** published at
      <https://ecoolcat.github.io/ad-speed/privacy.html>.
- [x] **Support contact:** GitHub Issues at
      <https://github.com/ecoolcat/ad-speed/issues>. Use the developer account
      email only in store forms that require one.
- [x] **GitHub release:** `v1.0.7` is tagged and published at
      <https://github.com/ecoolcat/ad-speed/releases/tag/v1.0.7>. Store ZIPs
      are intentionally not attached because the Firefox package is signed by
      AMO during submission.
- [ ] **Post-approval:** install each store build on a clean profile and verify
      ads at 2× and normal playback restored to 1×.

## Known non-issues

Reports that look like Ad Speed bugs but are not:

- **Playback freezes after right-clicking a video twice.** Traced on 2026-12-14
  to a second add-on that also drives `video.playbackRate`
  (*YouTube Ad Accelerator & Easy Speed Drag*). Disabling that add-on fixes the
  freeze. Ad Speed adds no `contextmenu` listener and never calls `pause()` or
  `play()`, so it cannot wedge the player this way. Verified by reproducing the
  right-click sequence in Chromium and Firefox with and without Ad Speed, and by
  confirming that a second click outside YouTube's menu never stalls playback.
  This does **not** justify a version bump.

## Updating after release

1. Bump `version` in **both** `package.json` and `manifest.json`.
2. Update the user-facing copy if behavior changed.
3. Run:
   ```sh
   npm run verify
   ```
4. Upload the new `dist/ad-speed-*.zip` to each store. AMO must keep the same
   add-on ID; Chrome and Edge must keep the same store item.
5. Keep all three stores on the same version number.

Never upload a lower version to an existing store item. AMO, Chrome, and Edge
all reject or ignore version downgrades.

## Shared references

- Listing copy: `store/listing.md`
- Privacy policy text: `store/PRIVACY.md`
- Public site: `docs/index.html`, `docs/privacy.html`
- CI workflow: `.github/workflows/ci.yml`
- Asset checklist and logo command: `store/ASSETS.md`
- License: `LICENSE` (MIT)
- AMO submission guide:
  <https://extensionworkshop.com/documentation/publish/submitting-an-add-on/>
- Chrome preparation guide:
  <https://developer.chrome.com/docs/webstore/prepare>
- Edge publishing guide:
  <https://learn.microsoft.com/microsoft-edge/extensions/publish/publish-extension>
