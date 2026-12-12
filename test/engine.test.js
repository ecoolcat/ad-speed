'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const content = require(path.join(__dirname, '..', 'content.js'));

let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('ok   ' + name);
  } catch (error) {
    console.error('FAIL ' + name);
    throw error;
  }
}

function setup(url) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url });
  global.window = dom.window;
  global.document = dom.window.document;
  global.location = new URL(url);

  // jsdom has no layout engine; pretend everything is laid out.
  dom.window.Element.prototype.getClientRects = function getClientRects() {
    return [{ width: 10, height: 10 }];
  };
  dom.window.Element.prototype.getBoundingClientRect =
    function getBoundingClientRect() {
      return {
        width: 640,
        height: 360,
        top: 0,
        left: 0,
        right: 640,
        bottom: 360
      };
    };
  return dom;
}

function makeEngine(settings) {
  const state = { ...content.DEFAULTS, ...settings };
  return {
    instance: content.createEngine({ getSettings: () => state }),
    state
  };
}

function youtubeFixture() {
  setup('https://www.youtube.com/watch?v=abcdefghijk');
  document.body.innerHTML =
    '<div id="movie_player" class="html5-video-player"><video></video></div>';
  const player = document.getElementById('movie_player');
  return { player, video: player.querySelector('video') };
}

function netflixFixture() {
  setup('https://www.netflix.com/watch/80100172');
  document.body.innerHTML = '<div class="watch-video"><video></video></div>';
  const player = document.querySelector('.watch-video');
  return { player, video: player.querySelector('video') };
}

test('normalizes invalid settings', () => {
  assert.deepEqual(content.normalizeSettings({ adRate: 99 }), {
    enabled: true,
    adRate: 2,
    afterAd: 'reset',
    debug: false
  });
  assert.equal(content.normalizeSettings({ adRate: '2.5' }).adRate, 2.5);
  assert.equal(
    content.normalizeSettings({ afterAd: 'previous' }).afterAd,
    'previous'
  );
  assert.equal(content.normalizeSettings({ enabled: false }).enabled, false);
});

test('youtube: speeds ads, survives resets, restores 1x', () => {
  const { player, video } = youtubeFixture();
  video.playbackRate = 1;

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 1, 'content untouched');

  player.classList.add('ad-showing');
  instance.tick();
  assert.equal(video.playbackRate, 2, 'ad sped up');

  video.playbackRate = 1; // site resets the rate mid-ad
  instance.onRateChange({ target: video });
  assert.equal(video.playbackRate, 2, 'rate re-applied');

  instance.tick();
  assert.equal(video.playbackRate, 2, 'still enforced');

  player.classList.remove('ad-showing');
  instance.tick();
  assert.equal(video.playbackRate, 1, 'content restored');
});

test('youtube: restores the previous content speed when configured', () => {
  const { player, video } = youtubeFixture();
  const { instance } = makeEngine({ adRate: 2, afterAd: 'previous' });

  video.playbackRate = 1.5;
  instance.tick();
  assert.equal(video.playbackRate, 1.5);

  player.classList.add('ad-showing');
  instance.tick();
  assert.equal(video.playbackRate, 2);

  player.classList.remove('ad-showing');
  instance.tick();
  assert.equal(video.playbackRate, 1.5, 'previous speed restored');
});

test('disabled: leaves ads alone and stops an ad already in progress', () => {
  const { player, video } = youtubeFixture();
  const { instance, state } = makeEngine({ adRate: 2 });

  player.classList.add('ad-showing');
  instance.tick();
  assert.equal(video.playbackRate, 2);

  state.enabled = false;
  instance.tick();
  assert.equal(video.playbackRate, 1, 'restored when disabled');

  state.enabled = true;
  instance.tick();
  assert.equal(video.playbackRate, 2, 'speeds again when re-enabled');
});

test('netflix: detects a visible "Ad 1 of 2" label', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="overlay"><span>Ad 1 of 2</span></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 2, 'ad sped up');

  document.querySelector('.overlay').remove();
  instance.tick();
  assert.equal(video.playbackRate, 1, 'content restored');
});

test('netflix: detects an "Ad · 0:15" label', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="overlay"><span>Ad · 0:15</span></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 2);

  document.querySelector('.overlay').remove();
  instance.tick();
  assert.equal(video.playbackRate, 1);
});

test('netflix: detects "Advertisement"', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="overlay"><div>Advertisement</div></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 2);
});

test('netflix: detects an ad class on the player', () => {
  const { player, video } = netflixFixture();
  const { instance } = makeEngine({ adRate: 2 });

  player.classList.add('watch-video--ad-playing');
  instance.tick();
  assert.equal(video.playbackRate, 2);

  player.classList.remove('watch-video--ad-playing');
  instance.tick();
  assert.equal(video.playbackRate, 1);
});

test('netflix: detects a data-uia ad badge', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div data-uia="ad-badge">Ad</div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 2);

  document.querySelector('[data-uia="ad-badge"]').remove();
  instance.tick();
  assert.equal(video.playbackRate, 1);
});

test('netflix: does not mistake "Ad Astra" for an ad', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="title"><span>Ad Astra</span></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 1, 'content untouched');
});

test('netflix: ignores "Audio Description" labels', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<button><span>Audio Description</span></button>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 1, 'content untouched');
});

test('netflix: ignores hidden ad badges', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div data-uia="ad-badge" style="display: none">Ad</div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 1, 'hidden badge ignored');
});

test('netflix: ignores the "AD" audio-description badge', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="badge"><span>AD</span></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 1, 'audio-description badge ignored');
});

test('netflix: ignores a bare "Ad" title fragment', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="title"><span>Ad</span> <span>Astra</span></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 1, 'bare Ad is not enough');
});

test('netflix: ignores "ad-free" data-uia markers', () => {
  const { video } = netflixFixture();
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div data-uia="ad-free">Ad-free</div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 1, 'plan label ignored');
});

test('netflix: ignores transparent ad elements', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div data-uia="ad-badge" style="opacity: 0">Ad</div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 1, 'opacity-0 badge ignored');
});

test('netflix: ignores an "AD" badge even with an ad-badge class', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="ad-badge" data-uia="ad-badge"><span>AD</span></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 1, 'audio description wins over ad class');
});

test('netflix: still detects an ad badge labelled "Ad"', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="ad-badge" data-uia="ad-badge"><span>Ad</span></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 2, 'real ad badge detected');
});

test('netflix: detects a bare "Ad" badge next to a countdown', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="overlay"><span>Ad</span><span>0:15</span></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 2, 'badge with timer detected');
});

test('netflix: detects an "Ad" aria-label next to a countdown', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="overlay"><button aria-label="Ad"></button><span>0:30</span></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 2, 'aria-label with timer detected');
});

test('netflix: ignores an "Ad" aria-label without a countdown', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<button aria-label="Ad"></button>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 1, 'bare aria-label ignored');
});

test('netflix: detects the Korean modular-ads label "광고"', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="overlay"><span>광고</span><span>0</span></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 2, 'localized ad label detected');
});

test('netflix: detects the ads-info-container markup', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div data-uia="ads-info-container">' +
      '<span data-uia="ads-info-text">Ad</span>' +
      '<span data-uia="ads-info-time">0</span>' +
      '</div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 2, 'ads-info markup detected');
});

test('netflix: detects the modular-ads container class', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="watch-video--modular-ads-container"></div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 2, 'modular ads class detected');
});

test('netflix: ignores a hidden ads-info-container', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div data-uia="ads-info-container" style="display: none">' +
      '<span data-uia="ads-info-text">광고</span>' +
      '</div>'
  );

  const { instance } = makeEngine({ adRate: 2 });
  instance.tick();
  assert.equal(video.playbackRate, 1, 'hidden ad markup ignored');
});

test('diagnostics describe the player, video, and ad-like markers', () => {
  const { player } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div class="ad-overlay"><span>Ad</span><span>0:15</span></div>'
  );
  document.body.insertAdjacentHTML(
    'beforeend',
    '<span data-uia="ad-badge">Ad</span>'
  );

  const text = content.collectDiagnostics('1.0.4');
  assert.match(text, /^Ad Speed diagnostics/m);
  assert.match(text, /version: 1\.0\.4/);
  assert.match(text, /player: div\.watch-video/);
  assert.match(text, /videos in page: 1/);
  assert.match(text, /ad-badge/);
  assert.match(text, /ad-overlay/);
});

test('reports status for the popup diagnostics', () => {
  const { player, video } = youtubeFixture();
  const { instance } = makeEngine({ adRate: 2 });

  video.playbackRate = 1.5;
  instance.tick();
  let status = instance.getStatus();
  assert.equal(status.site, 'youtube');
  assert.equal(status.adActive, false);
  assert.equal(status.rate, 1.5);

  player.classList.add('ad-showing');
  instance.tick();
  status = instance.getStatus();
  assert.equal(status.adActive, true);
  assert.equal(status.rate, 2);
  assert.match(status.reason, /ad-showing/);
});

test('netflix: times out a stuck ad signal and re-arms', () => {
  const { player, video } = netflixFixture();
  player.insertAdjacentHTML(
    'beforeend',
    '<div data-uia="ad-badge">Ad</div>'
  );

  const realNow = Date.now;
  let clock = realNow();
  Date.now = () => clock;
  try {
    const { instance } = makeEngine({ adRate: 2 });
    instance.tick();
    assert.equal(video.playbackRate, 2, 'ad detected');

    clock += 181000; // more than the 3 minute Netflix backstop
    instance.tick();
    assert.equal(video.playbackRate, 1, 'false positive timed out');

    clock += 1000;
    instance.tick();
    assert.equal(video.playbackRate, 1, 'stays at 1x while signal persists');

    document.querySelector('[data-uia="ad-badge"]').remove();
    instance.tick();

    player.insertAdjacentHTML(
      'beforeend',
      '<div data-uia="ad-badge">Ad</div>'
    );
    instance.tick();
    assert.equal(video.playbackRate, 2, 'detection re-armed after clearing');
  } finally {
    Date.now = realNow;
  }
});

console.log('\n' + passed + ' tests passed');
