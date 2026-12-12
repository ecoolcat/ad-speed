/*
 * Ad Speed for YouTube & Netflix
 * -----------------------------
 * Speeds up ad playback and restores the normal rate when the ad ends.
 *
 * Detection is deliberately split per site:
 *   - YouTube: the player element gets `.ad-showing` while an ad is playing.
 *   - Netflix: no stable public marker is guaranteed, so we combine several
 *     independent signals (ad classes, `data-uia`, visible "Ad" overlays).
 *
 * Licensed under the MIT License.
 */

(function (root) {
  'use strict';

  const DEFAULTS = Object.freeze({
    enabled: true,
    adRate: 2,
    // 'reset'    -> return to 1× after every ad
    // 'previous' -> return to the speed the content was playing at before the ad
    afterAd: 'reset',
    debug: false
  });

  const SUPPORTED_RATES = [1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const TICK_MS = 250;
  const MIN_RATE = 0.25;
  const MAX_RATE = 16;

  /* ------------------------------------------------------------------ */
  /* Helpers                                                             */
  /* ------------------------------------------------------------------ */

  function saneRate(value, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num) || num < MIN_RATE || num > MAX_RATE) {
      return fallback;
    }
    return num;
  }

  function matchesHost(host, domain) {
    return host === domain || host.endsWith('.' + domain);
  }

  function isVisible(element) {
    if (!element || typeof element.getClientRects !== 'function') {
      return false;
    }
    const rects = element.getClientRects();
    if (rects.length === 0) {
      return false;
    }
    let area = 0;
    for (const rect of rects) {
      const width = Number(rect.width) || 0;
      const height = Number(rect.height) || 0;
      if (width > 0 && height > 0) {
        area = Math.max(area, width * height);
      }
    }
    if (area <= 0) {
      return false;
    }
    const view = element.ownerDocument && element.ownerDocument.defaultView;
    if (!view) {
      return true;
    }
    const style = view.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return false;
    }
    const opacity = Number(style.opacity);
    if (Number.isFinite(opacity) && opacity <= 0.01) {
      return false;
    }
    // A visible child inside a `display: none` or transparent wrapper is still
    // hidden. Browsers usually report empty client rects for it, but checking
    // the immediate parent also guards animation/cache layers.
    const parent = element.parentElement;
    if (parent) {
      const parentStyle = view.getComputedStyle(parent);
      if (parentStyle.display === 'none') {
        return false;
      }
      const parentOpacity = Number(parentStyle.opacity);
      if (Number.isFinite(parentOpacity) && parentOpacity <= 0.01) {
        return false;
      }
    }
    // Ignore elements parked off-screen (common trick for hidden ad slots).
    try {
      const box = element.getBoundingClientRect();
      if (
        box.width > 0 &&
        box.height > 0 &&
        (box.bottom <= 0 ||
          box.right <= 0 ||
          box.top >= view.innerHeight ||
          box.left >= view.innerWidth)
      ) {
        return false;
      }
    } catch (error) {
      /* keep the rect-based result */
    }
    return true;
  }

  function setRate(video, rate) {
    const target = saneRate(rate, 1);
    try {
      if (Math.abs(video.playbackRate - target) > 0.001) {
        video.playbackRate = target;
      }
    } catch (error) {
      /* A detached or restricted media element — try again next tick. */
    }
    try {
      // Keep the audio from turning into chipmunks at higher speeds.
      if ('preservesPitch' in video) {
        video.preservesPitch = true;
      } else if ('mozPreservesPitch' in video) {
        video.mozPreservesPitch = true;
      }
    } catch (error) {
      /* Not supported — harmless. */
    }
  }

  /** Pick the most prominent video inside a player (skips previews). */
  function pickVideo(player) {
    if (!player) {
      return null;
    }
    let best = null;
    let bestScore = -Infinity;
    for (const video of player.querySelectorAll('video')) {
      let area = 0;
      try {
        const rect = video.getBoundingClientRect();
        area = Math.max(0, rect.width) * Math.max(0, rect.height);
      } catch (error) {
        /* no layout yet */
      }
      // A playing video wins over paused ones, then the largest one wins.
      const score = area + (video.paused === false ? 100000 : 0);
      if (score > bestScore) {
        best = video;
        bestScore = score;
      }
    }
    return best;
  }

  function hasAdClassToken(element) {
    if (!element || typeof element.getAttribute !== 'function') {
      return false;
    }
    const classes = element.getAttribute('class') || '';
    return classes.length > 0 && NF_AD_CLASS_RE.test(classes);
  }

  /* ------------------------------------------------------------------ */
  /* YouTube                                                             */
  /* ------------------------------------------------------------------ */

  const YOUTUBE = {
    id: 'youtube',
    adTimeoutMs: 15 * 60 * 1000,

    matches(host) {
      return (
        matchesHost(host, 'youtube.com') ||
        matchesHost(host, 'youtube-nocookie.com')
      );
    },

    player() {
      return (
        document.getElementById('movie_player') ||
        document.querySelector('.html5-video-player')
      );
    },

    video(player) {
      return pickVideo(player);
    },

    adReason(player) {
      return player.classList.contains('ad-showing')
        ? 'player has .ad-showing'
        : '';
    }
  };

  /* ------------------------------------------------------------------ */
  /* Netflix                                                             */
  /* ------------------------------------------------------------------ */

  const NF_AD_ELEMENT_SELECTORS = [
    '[data-uia="ad-badge"]',
    '[data-uia="ad-countdown"]',
    '[data-uia="ad-timer"]',
    '[data-uia="ad-banner"]',
    '[data-uia="ad-ui"]',
    '[data-uia="ads-info-container"]',
    '[data-uia="ads-info-text"]',
    '[data-uia="ads-info-time"]',
    '.watch-video--ad-badge',
    '.watch-video--ad-countdown',
    '.watch-video--ad-timer',
    '.watch-video--modular-ads-container'
  ];

  // Class names such as `watch-video--ad-playing`, `ad-badge`, or Netflix's
  // modular ad overlay (`watch-video--modular-ads-container`).
  const NF_AD_CLASS_RE =
    /(^|[-_])(?:ads?[-_](?:playing|active|visible|showing|interrupting|badge|countdown|timer|banner|indicator|ui|pod|info|container|text|time)|modular[-_]ads|advert(?:isement)?)([-_]|$)/i;

  // `data-uia` values such as `ad-badge`, `ad-timer`, `player-ad-badge`…
  // A bare "ad" token is intentionally not enough: Netflix also uses "AD" for
  // audio description, and `ad-free` style plan labels exist.
  const NF_AD_UIA_RE =
    /(^|[-_])(?:ads?|advert(?:isement)?)[-_](?:playing|active|visible|showing|interrupting|badge|countdown|timer|banner|indicator|ui|pod|break|info|container|text|time)([-_]|$)/i;

  // Small visible labels: "Advertisement", "Ad 1 of 2", "Ad · 0:15",
  // "Ad ends in 10s", or the localized equivalents Netflix uses. A bare
  // "Ad"/"AD" is deliberately ignored: it collides with audio-description
  // badges and titles split into separate spans.
  const NF_AD_TEXT_PATTERNS = [
    /^advertisement\b/i,
    /^ads?\s*[·•:|–—-]?\s*\d{1,3}(?::\d{2})?(?:\s*(?:of|\/)\s*\d{1,3})?(?:\s*(?:s|sec|secs|seconds?))?$/i,
    /^ads?\s+\d{1,2}:\d{2}(?:\s*(?:left|remaining))?$/i,
    /^ads?\s+(?:break|pod|ends?|ending|resumes?|returns?|remaining|left|in)\b/i,
    /^(?:광고|広告|廣告|广告|anuncio|publicité|werbung|anúncio|pubblicità|реклама|advertentie|reklama|reklam|annons)$/i
  ];

  function isInsideCaption(element, player) {
    for (let node = element; node && node !== player; node = node.parentElement) {
      const classes = node.getAttribute && node.getAttribute('class');
      if (classes && /timedtext|subtitle|caption/i.test(classes)) {
        return true;
      }
      const uia = node.getAttribute && node.getAttribute('data-uia');
      if (uia && /caption|subtitle/i.test(uia)) {
        return true;
      }
    }
    return false;
  }

  function isInsideTimeline(element, player) {
    for (let node = element; node && node !== player; node = node.parentElement) {
      const classes = node.getAttribute && node.getAttribute('class');
      if (classes && /timeline|progress-bar|scrubber|seek-?bar/i.test(classes)) {
        return true;
      }
      const uia = node.getAttribute && node.getAttribute('data-uia');
      if (uia && /timeline|progress|scrubber|seek-?bar/i.test(uia)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Netflix uses "AD" (audio description) in the player too, sometimes on an
   * element whose class contains "ad-badge". An uppercase AD badge or an
   * "Audio Description" label is accessibility UI, not an advertisement.
   */
  function isAudioDescriptionMarker(element, player) {
    const text = (element.textContent || '').replace(/\s+/g, ' ').trim();
    if (/^ad$/i.test(text) && text === text.toUpperCase()) {
      return true;
    }
    for (let node = element; node && node !== player; node = node.parentElement) {
      const label =
        node.getAttribute &&
        (node.getAttribute('aria-label') || node.getAttribute('title'));
      if (label && /audio\s*description/i.test(label)) {
        return true;
      }
    }
    return false;
  }

  function isAdTimerText(text) {
    return /^\d{1,2}:\d{2}$/.test(text);
  }

  /**
   * A bare "Ad" is only trusted when a countdown sits in the same small
   * overlay. That keeps split movie titles ("Ad" + "Astra") from matching
   * while still catching Netflix's badge/timer pair.
   */
  function hasAdTimerNear(element, player) {
    let node = element;
    for (let depth = 0; node && depth < 4; depth += 1) {
      if (node !== element) {
        const scope =
          node === player
            ? node.children
            : node.querySelectorAll('span, div, p, strong, b');
        for (const candidate of scope) {
          if (candidate.childElementCount !== 0) {
            continue;
          }
          const text = (candidate.textContent || '')
            .replace(/\s+/g, ' ')
            .trim();
          if (!isAdTimerText(text)) {
            continue;
          }
          if (isInsideTimeline(candidate, player) || !isVisible(candidate)) {
            continue;
          }
          return true;
        }
      }
      if (node === player) {
        break;
      }
      node = node.parentElement;
    }
    return false;
  }

  function netflixTextSignal(player) {
    // Some badges expose the label through aria-label instead of text.
    for (const element of player.querySelectorAll('[aria-label]')) {
      const label = (element.getAttribute('aria-label') || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!/^ad(?:vertisement)?$/i.test(label)) {
        continue;
      }
      if (isInsideCaption(element, player) || isInsideTimeline(element, player)) {
        continue;
      }
      if (isAudioDescriptionMarker(element, player) || !isVisible(element)) {
        continue;
      }
      if (label.length <= 3 && !hasAdTimerNear(element, player)) {
        continue;
      }
      return 'ad aria-label "' + label + '"';
    }

    for (const element of player.querySelectorAll('span, div, p, strong, b')) {
      // Only leaf nodes, so a big overlay containing an ad label elsewhere
      // does not make the whole overlay count as an ad.
      if (element.childElementCount !== 0) {
        continue;
      }
      const raw = element.textContent || '';
      if (!raw || raw.length > 40) {
        continue;
      }
      const text = raw.replace(/\s+/g, ' ').trim();
      if (!text || text.length > 34) {
        continue;
      }
      if (isInsideCaption(element, player) || isInsideTimeline(element, player)) {
        continue;
      }
      if (isAudioDescriptionMarker(element, player)) {
        continue;
      }
      if (!isVisible(element)) {
        continue;
      }
      if (/^ad$/i.test(text)) {
        if (hasAdTimerNear(element, player)) {
          return 'ad text "' + text + '" next to a countdown';
        }
        continue;
      }
      for (const pattern of NF_AD_TEXT_PATTERNS) {
        if (pattern.test(text)) {
          return 'ad text "' + text + '"';
        }
      }
    }
    return '';
  }

  const NETFLIX = {
    id: 'netflix',
    // Backstop against a stale/incorrect ad signal: no real ad lasts this long.
    adTimeoutMs: 3 * 60 * 1000,

    matches(host) {
      return matchesHost(host, 'netflix.com');
    },

    player() {
      return (
        document.querySelector('.watch-video') ||
        document.querySelector('[data-uia="player"]')
      );
    },

    video(player) {
      return pickVideo(player);
    },

    adReason(player) {
      if (hasAdClassToken(player)) {
        return 'player has an ad class';
      }

      for (const selector of NF_AD_ELEMENT_SELECTORS) {
        const element = document.querySelector(selector);
        if (
          element &&
          !isAudioDescriptionMarker(element, player) &&
          isVisible(element)
        ) {
          return 'ad element (' + selector + ')';
        }
      }

      for (const element of document.querySelectorAll('[data-uia]')) {
        const uia = element.getAttribute('data-uia') || '';
        if (
          (NF_AD_UIA_RE.test(uia) || /^ads?$/i.test(uia)) &&
          !isAudioDescriptionMarker(element, player) &&
          isVisible(element)
        ) {
          return 'ad data-uia "' + uia + '"';
        }
      }

      for (const element of player.querySelectorAll('[class]')) {
        const classes = element.getAttribute('class') || '';
        if (
          classes.length <= 240 &&
          NF_AD_CLASS_RE.test(classes) &&
          !isAudioDescriptionMarker(element, player) &&
          isVisible(element)
        ) {
          return 'ad class "' + classes.slice(0, 80) + '"';
        }
      }

      return netflixTextSignal(player);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Diagnostics                                                         */
  /* ------------------------------------------------------------------ */

  function elementLabel(element) {
    if (!element || !element.tagName) {
      return '(none)';
    }
    let label = element.tagName.toLowerCase();
    if (element.id) {
      label += '#' + element.id;
    }
    const classes = (element.getAttribute('class') || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3);
    if (classes.length) {
      label += '.' + classes.join('.');
    }
    const uia = element.getAttribute('data-uia');
    if (uia) {
      label += '[data-uia="' + uia + '"]';
    }
    return label;
  }

  function shortText(element, limit) {
    const text = (element.textContent || '').replace(/\s+/g, ' ').trim();
    if (text.length <= limit) {
      return text;
    }
    return text.slice(0, limit) + '…';
  }

  function rectSize(element) {
    try {
      const rect = element.getBoundingClientRect();
      return Math.round(rect.width) + 'x' + Math.round(rect.height);
    } catch (error) {
      return '?';
    }
  }

  function formatNumber(value) {
    return Number.isFinite(value)
      ? String(Math.round(value * 100) / 100)
      : '?';
  }

  function visibilityLabel(element) {
    return isVisible(element) ? 'visible' : 'hidden';
  }

  /**
   * A compact snapshot of everything that could identify an ad. It is only
   * produced when the user asks for it from the popup and is never stored.
   */
  function collectDiagnostics(version) {
    const adapter = ADAPTERS.find((candidate) =>
      candidate.matches(location.hostname)
    );
    const player = adapter ? adapter.player() : null;
    const video = player ? adapter.video(player) : null;
    const lines = [];

    lines.push('Ad Speed diagnostics');
    lines.push('version: ' + (version || '?'));
    lines.push('url: ' + location.origin + location.pathname);
    lines.push(
      'player: ' +
        (player
          ? elementLabel(player) + ' | ' + rectSize(player)
          : '(not found)')
    );
    lines.push(
      'selected video: ' +
        (video
          ? 'duration=' +
            formatNumber(video.duration) +
            ' t=' +
            formatNumber(video.currentTime) +
            ' ' +
            (video.paused ? 'paused' : 'playing') +
            ' rate=' +
            formatNumber(video.playbackRate) +
            ' size=' +
            rectSize(video) +
            ' src=' +
            String(video.currentSrc || video.src || '').slice(0, 120)
          : '(not found)')
    );

    const allVideos = Array.from(document.querySelectorAll('video'));
    lines.push('videos in page: ' + allVideos.length);
    allVideos.slice(0, 8).forEach((item, index) => {
      lines.push(
        '  [' +
          index +
          '] ' +
          elementLabel(item) +
          ' duration=' +
          formatNumber(item.duration) +
          ' t=' +
          formatNumber(item.currentTime) +
          ' ' +
          (item.paused ? 'paused' : 'playing') +
          ' rate=' +
          formatNumber(item.playbackRate) +
          ' size=' +
          rectSize(item)
      );
    });

    const frames = Array.from(document.querySelectorAll('iframe'));
    lines.push(
      'iframes in page: ' +
        frames.length +
        ' | viewport: ' +
        window.innerWidth +
        'x' +
        window.innerHeight
    );
    frames.slice(0, 6).forEach((frame, index) => {
      lines.push(
        '  [' +
          index +
          '] ' +
          elementLabel(frame) +
          ' | ' +
          visibilityLabel(frame) +
          ' | ' +
          String(frame.getAttribute('src') || '').slice(0, 120)
      );
    });

    const uiaLines = [];
    for (const element of document.querySelectorAll('[data-uia]')) {
      const uia = element.getAttribute('data-uia') || '';
      if (!/ad|sponsor|promo|break|countdown|timer|skip/i.test(uia)) {
        continue;
      }
      const text = shortText(element, 40);
      uiaLines.push(
        '  ' +
          uia +
          ' | ' +
          elementLabel(element) +
          ' | ' +
          visibilityLabel(element) +
          (text ? ' | "' + text + '"' : '')
      );
      if (uiaLines.length >= 40) {
        break;
      }
    }
    lines.push('ad-like data-uia: ' + uiaLines.length);
    lines.push(...uiaLines);

    const texts = [];
    if (player) {
      for (const element of player.querySelectorAll(
        'span, div, p, strong, b, button'
      )) {
        if (element.childElementCount !== 0) {
          continue;
        }
        const text = shortText(element, 60);
        if (!text) {
          continue;
        }
        if (isInsideCaption(element, player)) {
          continue;
        }
        if (!isVisible(element)) {
          continue;
        }
        texts.push({ text, label: elementLabel(element) });
        if (texts.length >= 300) {
          break;
        }
      }
    }

    const looksAdish = (item) =>
      /ad|sponsor|promo|break|skip|countdown|^\d{1,2}:\d{2}$/i.test(item.text);
    const ordered = texts
      .filter(looksAdish)
      .concat(texts.filter((item) => !looksAdish(item)));
    lines.push('visible texts in player (ad-like first):');
    for (const item of ordered.slice(0, 50)) {
      lines.push('  "' + item.text + '" | ' + item.label);
    }

    const classLines = [];
    const seen = new Set();
    for (const element of document.querySelectorAll('[class]')) {
      const classes = element.getAttribute('class') || '';
      if (classes.length > 180) {
        continue;
      }
      if (
        !/(^|[\s_-])(?:ads?|advert\w*|sponsor\w*|promo\w*)([\s_-]|$)/i.test(
          classes
        )
      ) {
        continue;
      }
      const label = elementLabel(element);
      const text = shortText(element, 30);
      const key = label + '|' + text;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      classLines.push(
        '  ' +
          label +
          ' | ' +
          visibilityLabel(element) +
          (text ? ' | "' + text + '"' : '')
      );
      if (classLines.length >= 40) {
        break;
      }
    }
    lines.push('ad-like classes: ' + classLines.length);
    lines.push(...classLines);

    if (player) {
      const outline = [];
      const visit = (element, depth) => {
        if (outline.length >= 60 || !isVisible(element)) {
          return;
        }
        const text = shortText(element, 40);
        outline.push(
          '  '.repeat(depth) +
            elementLabel(element) +
            ' | ' +
            rectSize(element) +
            (text ? ' | "' + text + '"' : '')
        );
        if (depth >= 2) {
          return;
        }
        for (const child of element.children) {
          visit(child, depth + 1);
          if (outline.length >= 60) {
            return;
          }
        }
      };
      for (const child of player.children) {
        visit(child, 0);
        if (outline.length >= 60) {
          break;
        }
      }
      lines.push('visible player outline:');
      lines.push(...outline);
    }

    return lines.join('\n');
  }

  const ADAPTERS = [YOUTUBE, NETFLIX];

  /* ------------------------------------------------------------------ */
  /* Settings                                                            */
  /* ------------------------------------------------------------------ */

  function normalizeSettings(input) {
    const merged = Object.assign({}, DEFAULTS, input || {});
    const rate = Number(merged.adRate);
    return {
      enabled: merged.enabled !== false,
      adRate: SUPPORTED_RATES.includes(rate) ? rate : DEFAULTS.adRate,
      afterAd: merged.afterAd === 'previous' ? 'previous' : 'reset',
      debug: merged.debug === true
    };
  }

  /* ------------------------------------------------------------------ */
  /* Engine                                                              */
  /* ------------------------------------------------------------------ */

  function createEngine(options) {
    const getSettings = (options && options.getSettings) || (() => DEFAULTS);
    const log = (options && options.log) || (() => {});

    let adActive = false;
    let adSuppressed = false;
    let adStartedAt = 0;
    let preAdRate = 1;
    let contentRate = 1;
    let activeVideo = null;
    let lastReason = '';

    function finishAd(video, settings) {
      adActive = false;
      const target = settings.afterAd === 'previous' ? preAdRate : 1;
      if (video) {
        setRate(video, target);
      }
      log(
        'Ad finished after ' +
          ((Date.now() - adStartedAt) / 1000).toFixed(1) +
          's; speed set to ' +
          target +
          '×'
      );
    }

    function tick() {
      const settings = getSettings();
      const adapter = ADAPTERS.find((candidate) =>
        candidate.matches(location.hostname)
      );
      if (!adapter) {
        return;
      }

      const player = adapter.player();
      const video = player ? adapter.video(player) : null;

      if (!player || !video) {
        lastReason = '';
        if (adActive) {
          finishAd(video, settings);
        }
        return;
      }
      activeVideo = video;

      const reason = settings.enabled ? adapter.adReason(player, video) : '';
      lastReason = reason;
      if (reason) {
        if (adSuppressed) {
          return;
        }

        if (!adActive) {
          // Remember the speed the content was playing at, not the ad's rate.
          adActive = true;
          adStartedAt = Date.now();
          preAdRate = saneRate(contentRate, saneRate(video.playbackRate, 1));
          log(
            'Ad detected on ' +
              adapter.id +
              ' (' +
              reason +
              '); playback at ' +
              settings.adRate +
              '×'
          );
        }

        const timeoutMs = adapter.adTimeoutMs || 15 * 60 * 1000;
        if (Date.now() - adStartedAt > timeoutMs) {
          adSuppressed = true;
          log(
            'Ad signal on ' +
              adapter.id +
              ' has been active for over ' +
              Math.round(timeoutMs / 60000) +
              ' min; assuming a false positive and restoring 1× until it clears.'
          );
          finishAd(video, settings);
          contentRate = saneRate(video.playbackRate, contentRate);
          return;
        }

        setRate(video, settings.adRate);
        return;
      }

      if (adSuppressed) {
        adSuppressed = false;
        log('Ad signal cleared; detection re-armed.');
      }

      if (adActive) {
        finishAd(video, settings);
      }

      // While no ad is showing, remember the user's content speed so an ad
      // can restore it later if "previous speed" is enabled.
      const current = saneRate(video.playbackRate, 0);
      if (current) {
        contentRate = current;
      }
    }

    /** Re-apply the ad rate immediately if the site resets it. */
    function onRateChange(event) {
      if (!adActive) {
        return;
      }
      const settings = getSettings();
      if (!settings.enabled) {
        return;
      }
      const video = event && event.target;
      if (video && video === activeVideo) {
        setRate(video, settings.adRate);
      }
    }

    /** Snapshot for the popup's live diagnostics. */
    function getStatus() {
      const adapter = ADAPTERS.find((candidate) =>
        candidate.matches(location.hostname)
      );
      const player = adapter ? adapter.player() : null;
      const video = player ? adapter.video(player) : null;
      return {
        site: adapter ? adapter.id : null,
        rate: video ? video.playbackRate : null,
        adActive,
        adSuppressed,
        reason: lastReason
      };
    }

    return {
      tick,
      onRateChange,
      getStatus,
      isAdActive: () => adActive
    };
  }

  /* ------------------------------------------------------------------ */
  /* Bootstrap                                                           */
  /* ------------------------------------------------------------------ */

  function extensionApi() {
    if (typeof browser !== 'undefined' && browser && browser.storage) {
      return browser;
    }
    if (typeof chrome !== 'undefined' && chrome && chrome.storage) {
      return chrome;
    }
    return null;
  }

  let started = false;

  function start() {
    if (started) {
      return;
    }
    started = true;

    let settings = Object.assign({}, DEFAULTS);

    // Rolling in-memory log so the popup can show what happened during the
    // last ad without opening the browser console. It is never persisted.
    const recent = [];
    const log = (...args) => {
      const text = args
        .map((part) => (typeof part === 'string' ? part : String(part)))
        .join(' ');

      if (!recent.length || recent[recent.length - 1].text !== text) {
        recent.push({ at: Date.now(), text });
        if (recent.length > 12) {
          recent.shift();
        }
      }

      if (settings.debug) {
        // console.info, not console.debug: Firefox's console may hide
        // debug-level messages behind its own filter.
        console.info('[Ad Speed]', ...args);
      }
    };
    const engine = createEngine({ getSettings: () => settings, log });

    const api = extensionApi();
    if (api && api.storage && api.storage.local) {
      try {
        Promise.resolve(api.storage.local.get(DEFAULTS))
          .then((stored) => {
            settings = normalizeSettings(stored);
            log('Content script ready on ' + location.hostname);
            engine.tick();
          })
          .catch(() => {});
      } catch (error) {
        /* Storage unavailable — keep defaults. */
      }

      if (api.storage.onChanged && api.storage.onChanged.addListener) {
        api.storage.onChanged.addListener((changes, areaName) => {
          if (areaName && areaName !== 'local') {
            return;
          }
          const wasDebug = settings.debug;
          const next = Object.assign({}, settings);
          for (const [key, change] of Object.entries(changes || {})) {
            if (change && 'newValue' in change) {
              next[key] = change.newValue;
            }
          }
          settings = normalizeSettings(next);
          if (settings.debug && !wasDebug) {
            log('Debug logging enabled on ' + location.hostname);
          }
          engine.tick();
        });
      }
    }

    // The popup asks for this to show live per-tab diagnostics without
    // requiring the browser console.
    if (api && api.runtime && api.runtime.onMessage && api.runtime.getManifest) {
      api.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (!message) {
          return;
        }

        const manifest = api.runtime.getManifest();
        const version = manifest ? manifest.version : '';

        if (message.type === 'ad-speed:status') {
          // Respond synchronously with sendResponse so the same listener works
          // in Firefox and Chromium.
          sendResponse(
            Object.assign({}, engine.getStatus(), {
              version,
              events: recent.slice(-8)
            })
          );
          return;
        }

        if (message.type === 'ad-speed:diagnose') {
          let text;
          try {
            text = collectDiagnostics(version);
          } catch (error) {
            text = 'Diagnostics failed: ' + String(error);
          }
          sendResponse({ text });
          return;
        }
      });
    }

    const safeTick = () => {
      try {
        engine.tick();
      } catch (error) {
        log('tick failed', error);
      }
    };

    setInterval(safeTick, TICK_MS);

    for (const type of [
      'play',
      'playing',
      'loadedmetadata',
      'durationchange',
      'ended',
      'seeked'
    ]) {
      document.addEventListener(type, safeTick, true);
    }

    document.addEventListener(
      'ratechange',
      (event) => {
        // Media events do not bubble, but capture catches them.
        engine.onRateChange(event);
        safeTick();
      },
      true
    );

    document.addEventListener('visibilitychange', safeTick);
    safeTick();
  }

  /* ------------------------------------------------------------------ */
  /* Exports (Node test harness) / auto-start (content script)            */
  /* ------------------------------------------------------------------ */

  const internals = {
    DEFAULTS,
    SUPPORTED_RATES,
    normalizeSettings,
    createEngine,
    adapters: ADAPTERS,
    pickVideo,
    setRate,
    collectDiagnostics
  };

  if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = internals;
  } else {
    start();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
