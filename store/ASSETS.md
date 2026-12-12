# Store assets

The extension package already contains the 48, 96, and 128 px icons. Stores
also ask for listing images that are uploaded separately.

## Required and optional images

| Asset | AMO | Chrome Web Store | Edge Add-ons |
| --- | --- | --- | --- |
| Extension icon | In package (128 px) | In package (128 px) | In package (128 px) |
| Store logo | — | Pulled from package | **Required**, 1:1, 300×300 recommended, 128×128 minimum |
| Screenshots | Recommended | **At least 1 required**, max 5 | Optional, max 6 |
| Screenshot size | Any; 1280×800 recommended | 1280×800 or 640×400 | 1280×800 or 640×480 |
| Small promo tile | — | Optional, 440×280 | Optional, 440×280 |
| Large promo tile | — | Optional (marquee), 1400×560 | Optional, 1400×560 |

A single set of **1280×800** screenshots works for all three stores.

## Generated assets

| File | Size | Use |
| --- | --- | --- |
| `store/assets/icon-300.png` | 300×300 | Edge store logo (required) |
| `store/assets/screenshot-popup.png` | 1280×800 | Chrome (required), Edge, AMO screenshot |
| `store/assets/small-promo-440x280.png` | 440×280 | Chrome/Edge small promotional tile (optional) |
| `store/assets/marquee-1400x560.png` | 1400×560 | Chrome marquee / Edge large tile (optional) |

The screenshot is composed from the **real popup UI captured from the Chrome
build**, with the live status line reporting an actual detected YouTube ad
(`v1.0.7 · YouTube · 2× · ad detected — player has .ad-showing`). It is not a
mockup of the popup, and it contains no account names or personal data.

If you regenerate any of these files under a restrictive umask, restore normal
read access:

```sh
chmod 644 store/assets/*.png
```

## Generate the Edge logo

From the project root:

```sh
mkdir -p store/assets
magick icons/icon-128.png -filter Lanczos -resize 300x300 store/assets/icon-300.png
```

The 128 px icon is also acceptable to Edge; the 300 px version is simply the
recommended size. Do not stretch the icon to a non-square aspect ratio.

## Screenshots to capture

One 1280×800 screenshot is already included at
`store/assets/screenshot-popup.png`; Chrome requires at least one, so this
satisfies the requirement. Additional shots are optional and can show a
full-window view.

To capture a full-window replacement or an extra shot, use a clean browser
profile with the store build installed, set the ad speed to
2×, and capture the browser window while an ad is playing.

1. **YouTube ad + popup** — the popup's status line says `ad detected` and the
   current rate is 2×.
2. **Netflix ad + popup** — the same, showing the Netflix detection signal.
3. **Popup settings** — the speed selector and “After each ad” options, ideally
   on a neutral background.

Guidelines:

- Use 1280×800 (preferred) or 640×400 for Chrome; 1280×800 or 640×480 for Edge.
- PNG or JPEG; keep text legible at half size.
- Do not include personal recommendations, account names, email addresses, or
  anything else private. Use a fresh profile or blur it.
- Show the real extension UI. Do not mock up ad detection that did not happen.
- Chrome allows 5 screenshots; Edge allows 6. Three good ones are enough.

On a Hyprland/Ryoku desktop, `grim` or `flameshot` can capture a region. Crop to
the exact store dimensions afterward:

```sh
magick capture.png -resize 1280x800^ -gravity center -extent 1280x800 store/assets/screenshot-1.png
```

## Optional promotional tiles

- Small: 440×280 PNG/JPEG
- Marquee / large: 1400×560 PNG/JPEG
- Prefer the brand mark and a short phrase over a screenshot. Avoid tiny text.

## Privacy policy URL

The policy is published at:

```
https://ecoolcat.github.io/ad-speed/privacy.html
```

The source text is `store/PRIVACY.md`; the public HTML is `docs/privacy.html`.
Update both together if the policy changes. Chrome and Edge only require a
privacy policy URL when the extension collects personal data. Ad Speed collects
none, but the hosted policy is provided for all three listings.
