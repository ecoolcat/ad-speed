'use strict';

const DEFAULTS = {
  enabled: true,
  adRate: 2,
  afterAd: 'reset',
  debug: false
};

const $ = (id) => document.getElementById(id);
const api =
  typeof browser !== 'undefined' && browser.storage
    ? browser
    : typeof chrome !== 'undefined' && chrome.storage
      ? chrome
      : null;

const SITE_NAMES = { youtube: 'YouTube', netflix: 'Netflix' };

let current = { ...DEFAULTS };

function setTabStatus(text, warn) {
  const element = $('tabStatus');
  element.textContent = text;
  element.title = text;
  element.classList.toggle('warn', Boolean(warn));
}

function setActivity(events) {
  const box = $('activity');
  const list = $('activityList');
  if (!box || !list) {
    return;
  }

  if (!Array.isArray(events) || !events.length) {
    list.textContent = '';
    box.hidden = true;
    activityKey = '';
    return;
  }

  const shown = events.slice(-6);
  const key = shown.map((event) => event.at + '|' + event.text).join('\n');
  if (key === activityKey) {
    box.hidden = false;
    return;
  }
  activityKey = key;

  list.textContent = '';
  for (const event of shown) {
    const item = document.createElement('li');
    const when = new Date(Number(event.at) || Date.now());
    const stamp = when.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    item.textContent = stamp + ' · ' + String(event.text || '');
    list.appendChild(item);
  }
  box.hidden = false;
}

let activityKey = '';
let refreshInFlight = false;

async function refreshTabStatus() {
  if (refreshInFlight) {
    return;
  }
  refreshInFlight = true;
  try {
    await refreshTabStatusNow();
  } finally {
    refreshInFlight = false;
  }
}

async function refreshTabStatusNow() {
  if (!api || !api.tabs) {
    setActivity(null);
    setTabStatus('Preview mode — no live status');
    return;
  }

  let tabs;
  try {
    tabs = await api.tabs.query({ active: true, currentWindow: true });
  } catch (error) {
    setActivity(null);
    setTabStatus('Could not read the active tab', true);
    return;
  }

  const tab = tabs && tabs[0];
  if (!tab || typeof tab.id !== 'number') {
    setActivity(null);
    setTabStatus('No active tab', true);
    return;
  }

  let status;
  try {
    status = await api.tabs.sendMessage(
      tab.id,
      { type: 'ad-speed:status' },
      { frameId: 0 }
    );
  } catch (error) {
    setActivity(null);
    setTabStatus(
      'No content script on this tab — reload the page, or reload the extension if you just updated.',
      true
    );
    return;
  }

  if (!status || !status.site) {
    setActivity(null);
    setTabStatus('This tab is not YouTube or Netflix');
    return;
  }

  const site = SITE_NAMES[status.site] || status.site;
  let text = (status.version ? 'v' + status.version + ' · ' : '') + site;

  if (typeof status.rate === 'number') {
    text += ' · ' + status.rate + '×';
  } else {
    text += ' · no video found';
  }

  if (status.adActive) {
    text += ' · ad detected';
    if (status.reason) {
      text += ' — ' + status.reason;
    }
  } else if (status.adSuppressed) {
    text += ' · watchdog holding 1× (signal stuck)';
  } else {
    text += ' · no ad detected';
  }

  setTabStatus(text);
  setActivity(status.events);
}

async function copyDiagnostics() {
  const button = $('diagnose');
  const output = $('diagnostics');

  if (!api || !api.tabs) {
    setTabStatus('Load the extension to collect diagnostics', true);
    return;
  }

  button.disabled = true;
  button.textContent = 'Collecting page details…';

  try {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || typeof tab.id !== 'number') {
      throw new Error('No active tab');
    }

    const result = await api.tabs.sendMessage(
      tab.id,
      { type: 'ad-speed:diagnose' },
      { frameId: 0 }
    );
    const text = result && result.text ? result.text : '';
    if (!text) {
      throw new Error('Empty diagnostics');
    }

    output.textContent = text;
    output.hidden = false;

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied — paste it in the chat';
      } else {
        button.textContent = 'Select the text below and copy it';
      }
    } catch (error) {
      button.textContent = 'Select the text below and copy it';
    }
  } catch (error) {
    button.textContent = 'Could not collect — reload the YouTube or Netflix tab';
  } finally {
    button.disabled = false;
    setTimeout(() => {
      button.textContent = 'Ad playing but not detected? Copy diagnostics';
    }, 6000);
  }
}

function render(settings) {
  current = { ...DEFAULTS, ...settings };

  $('enabled').checked = current.enabled !== false;
  $('adRate').value = String(current.adRate);
  $('afterAd').value = current.afterAd === 'previous' ? 'previous' : 'reset';
  $('debug').checked = current.debug === true;

  updateEnabledState();
}

function updateEnabledState() {
  const enabled = $('enabled').checked;
  document.body.classList.toggle('is-off', !enabled);
  $('adRate').disabled = !enabled;
  $('afterAd').disabled = !enabled;
  $('status').textContent = enabled
    ? 'Watching YouTube & Netflix tabs'
    : 'Paused on YouTube & Netflix';
}

function persist(patch) {
  current = { ...current, ...patch };
  if (!api) {
    return;
  }
  try {
    const result = api.storage.local.set(patch);
    if (result && typeof result.catch === 'function') {
      result.catch(() => {
        $('status').textContent = 'Could not save settings';
      });
    }
  } catch (error) {
    $('status').textContent = 'Could not save settings';
  }
  setTimeout(refreshTabStatus, 400);
}

function bind() {
  $('enabled').addEventListener('change', (event) => {
    updateEnabledState();
    persist({ enabled: event.target.checked });
  });

  $('adRate').addEventListener('change', (event) => {
    const adRate = Number(event.target.value);
    persist({ adRate: Number.isFinite(adRate) ? adRate : DEFAULTS.adRate });
  });

  $('afterAd').addEventListener('change', (event) => {
    persist({
      afterAd: event.target.value === 'previous' ? 'previous' : 'reset'
    });
  });

  $('debug').addEventListener('change', (event) => {
    persist({ debug: event.target.checked });
  });

  $('diagnose').addEventListener('click', copyDiagnostics);
}

async function init() {
  let stored = {};
  if (api) {
    try {
      stored = await api.storage.local.get(DEFAULTS);
    } catch (error) {
      stored = {};
    }
  }
  render(stored);
  refreshTabStatus();
  setInterval(refreshTabStatus, 1000);
}

bind();
init();
