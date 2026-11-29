const form = document.querySelector('#settings');
const fields = form.elements;
const status = document.querySelector('#status');
const period = document.querySelector('#period');
const pause = document.querySelector('[name=paused]');
const nextButton = document.querySelector('#next-chat');
const stopButton = document.querySelector('#stop-chat');
let savedSettings = { ...companionDefaults };
let history = {};
let activeTab;
let dashboardBusy = false;
let commandInProgress = false;
let settingsBusy = false;

const formatDuration = milliseconds => {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function recentDayKey(daysAgo) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-');
}

function showHistory() {
  let chats = 0;
  let duration = 0;
  const counts = new Map();
  const firstDay = recentDayKey(period.value === 'week' ? 6 : 0);
  const today = recentDayKey(0);
  for (const [date, day] of Object.entries(history)) {
    if (period.value !== 'all' && (date < firstDay || date > today)) continue;
    chats += day.chats;
    duration += day.duration;
    for (const { country, count } of day.countries) {
      counts.set(country, (counts.get(country) || 0) + count);
    }
  }
  document.querySelector('#total').textContent = chats;
  document.querySelector('#average').textContent = formatDuration(chats ? duration / chats : 0);
  document.querySelector('#duration').textContent = formatDuration(duration);
  const rows = [...counts].sort((a, b) => b[1] - a[1])
    .map(([country, count]) => `${country} · ${count}`);
  document.querySelector('#counts').replaceChildren(
    ...(rows.length ? rows : ['No completed chats']).map(text => {
      const row = document.createElement('li');
      row.textContent = text;
      return row;
    })
  );
}

async function showCurrent() {
  if (dashboardBusy || commandInProgress) return;
  dashboardBusy = true;
  try {
    const state = activeTab == null ? null :
      await chrome.tabs.sendMessage(activeTab, { type: 'current-chat' }).catch(() => null);
    const chat = state?.chat;
    const connection = document.querySelector('#connection');
    connection.textContent = state ? (chat ? 'Chat active' : 'OmeTV ready') : 'Open OmeTV';
    connection.dataset.live = Boolean(chat);
    document.querySelector('#country').textContent = chat ? chat.country || 'Country unknown' : 'No active chat';
    document.querySelector('#timer').textContent = formatDuration(chat ? Math.max(0, Date.now() - chat.started) : 0);
    nextButton.disabled = commandInProgress || !state?.canNext;
    stopButton.disabled = commandInProgress || !state?.canStop;
  } finally {
    dashboardBusy = false;
  }
}

async function sendControl(action) {
  if (activeTab == null || commandInProgress) return;
  commandInProgress = true;
  nextButton.disabled = true;
  stopButton.disabled = true;
  try {
    const result = await chrome.tabs.sendMessage(activeTab, { type: 'popup-control', action }).catch(() => null);
    status.textContent = result?.ok ? (action === 'next' ? 'Next requested.' : 'Stop requested.') :
      'That control is unavailable on this page.';
  } finally {
    commandInProgress = false;
    await showCurrent();
  }
}

function refreshFilter() {
  pause.checked = savedSettings.paused;
  const label = !savedSettings.autoSkip ? 'Auto-skip is off' :
    savedSettings.paused ? 'Auto-skip is paused' :
    !savedSettings.countries.length ? 'Add countries to activate your rule' :
    savedSettings.mode === 'allow' ? 'Only allowing listed countries' : 'Skipping listed countries';
  document.querySelector('#filter-status').textContent = label;
}

async function writeSettings(nextSettings, confirmation) {
  if (settingsBusy) return;
  settingsBusy = true;
  pause.disabled = true;
  try {
    await chrome.storage.local.set({settings: nextSettings});
    savedSettings = nextSettings;
    status.textContent = confirmation;
  } catch {
    status.textContent = 'Could not save controls.';
  } finally {
    settingsBusy = false;
    pause.disabled = false;
    refreshFilter();
  }
}

function saveSettings() {
  if (fields.next.value === fields.stop.value) {
    status.textContent = 'Choose different keys for Next and Stop.';
    return;
  }
  const names = fields.countries.value.split(/[\n,]+/).map(name => name.trim()).filter(Boolean);
  const entries = names.map(name => ({ name, code: companionCountries.codeFor(name) }));
  const invalid = entries.find(entry => !entry.code);
  if (invalid) {
    status.textContent = `Country not recognized: ${invalid.name.slice(0, 80)}. Choose it from the list.`;
    return;
  }
  const countries = [...new Set(entries.map(entry => entry.code))];
  fields.countries.value = countries.map(companionCountries.nameFor).join('\n');
  return writeSettings({
    ...savedSettings,
    next: fields.next.value, stop: fields.stop.value, mode: fields.mode.value,
    autoSkip: fields.autoSkip.checked, countries
  }, 'Controls saved.');
}

for (const field of [fields.next, fields.stop]) {
  field.addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.key === 'Escape') return;
    event.preventDefault();
    if (!event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey &&
        !['Control', 'Alt', 'Meta', 'Shift', 'Dead', 'Unidentified'].includes(event.key)) {
      field.value = event.key;
    }
  });
}

form.addEventListener('submit', event => { event.preventDefault(); saveSettings(); });
pause.addEventListener('change', () => {
  const paused = pause.checked;
  writeSettings({ ...savedSettings, paused }, paused ? 'Auto-skip paused.' : 'Auto-skip pause removed.');
});

for (const [button, action] of [[nextButton, 'next'], [stopButton, 'stop']]) {
  button.addEventListener('click', () => sendControl(action));
}
period.addEventListener('change', showHistory);

const countryPicker = document.querySelector('#country-picker');
for (const { code, name } of companionCountries.options) countryPicker.add(new Option(name, code));
countryPicker.addEventListener('change', () => {
  const code = countryPicker.value;
  if (!code) return;
  const names = fields.countries.value.split(/[\n,]+/).map(name => name.trim()).filter(Boolean);
  if (!names.some(name => companionCountries.codeFor(name) === code)) {
    names.push(companionCountries.nameFor(code));
    fields.countries.value = names.join('\n');
  }
  countryPicker.value = '';
});

for (const id of ['overview', 'settings']) {
  document.querySelector(`#${id}-tab`).addEventListener('click', () => {
    const overview = id === 'overview';
    document.querySelector('#overview').hidden = !overview;
    document.querySelector('#controls').hidden = overview;
    document.querySelector('#overview-tab').setAttribute('aria-pressed', overview);
    document.querySelector('#settings-tab').setAttribute('aria-pressed', !overview);
    status.textContent = '';
  });
}

document.querySelector('#clear').addEventListener('click', async () => {
  if (!confirm('Clear all saved chat history?')) return;
  const result = await chrome.runtime.sendMessage({ type: 'clear-history' }).catch(() => null);
  status.textContent = result?.ok ? 'History cleared.' : 'Could not clear history.';
});

function csvCell(value) {
  const safe = /^[=+\-@\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

document.querySelector('#export').addEventListener('click', () => {
  const lines = ['date,completed_chats,total_duration_seconds,country_counts'];
  for (const [date, day] of Object.entries(history).sort()) {
    const counts = day.countries.map(item => `${item.country}: ${item.count}`).join(' | ');
    lines.push([date, day.chats, (day.duration / 1000).toFixed(1), csvCell(counts)].join(','));
  }
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'chat-companion-summary.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

(async () => {
  const saved = await chrome.storage.local.get(['settings', 'history']);
  savedSettings = { ...companionDefaults, ...saved.settings };
  history = saved.history || {};
  for (const name of ['next', 'stop', 'mode']) fields[name].value = savedSettings[name];
  fields.autoSkip.checked = savedSettings.autoSkip;
  fields.countries.value = savedSettings.countries.map(name => {
    const code = companionCountries.codeFor(name);
    return code ? companionCountries.nameFor(code) : name;
  }).join('\n');
  showHistory();
  refreshFilter();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.history) {
      history = changes.history.newValue || {};
      showHistory();
    }
  });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tab?.id;
  showCurrent();
  setInterval(showCurrent, 1000);
})();
