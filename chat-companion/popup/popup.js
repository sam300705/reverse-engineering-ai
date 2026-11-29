const form = document.querySelector('#settings');
const fields = form.elements;
const status = document.querySelector('#status');
let history = {};
let activeTab;
let dashboardBusy = false;

const formatDuration = milliseconds => {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function showHistory() {
  let chats = 0;
  let duration = 0;
  const counts = new Map();
  for (const day of Object.values(history)) {
    chats += day.chats;
    duration += day.duration;
    for (const { country, count } of day.countries) {
      counts.set(country, (counts.get(country) || 0) + count);
    }
  }
  document.querySelector('#total').textContent = chats;
  document.querySelector('#average').textContent = formatDuration(chats ? duration / chats : 0);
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
  if (activeTab == null || dashboardBusy) return;
  dashboardBusy = true;
  try {
    const chat = await chrome.tabs.sendMessage(activeTab, { type: 'current-chat' }).catch(() => null);
    document.querySelector('#country').textContent = chat ? chat.country || 'Country unknown' : 'No active chat';
    document.querySelector('#timer').textContent = formatDuration(chat ? Math.max(0, Date.now() - chat.started) : 0);
  } finally {
    dashboardBusy = false;
  }
}

function saveSettings() {
  if (fields.next.value === fields.stop.value) {
    status.textContent = 'Choose different keys for Next and Stop.';
    return;
  }
  const countries = [...new Set(fields.countries.value.split(/[\n,]+/)
    .map(name => name.trim().slice(0, 80)).filter(Boolean))];
  return chrome.storage.local.set({
    settings: {
      next: fields.next.value, stop: fields.stop.value, mode: fields.mode.value,
      autoSkip: fields.autoSkip.checked, paused: fields.paused.checked, countries
    }
  }).then(() => { status.textContent = 'Controls saved.'; })
    .catch(() => { status.textContent = 'Could not save controls.'; });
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
fields.paused.addEventListener('change', async () => {
  const paused = fields.paused.checked;
  fields.paused.disabled = true;
  try {
    const saved = await chrome.storage.local.get('settings');
    await chrome.storage.local.set({
      settings: { ...companionDefaults, ...saved.settings, paused }
    });
    status.textContent = paused ? 'Auto-skip paused.' : 'Auto-skip pause removed.';
  } catch {
    fields.paused.checked = !paused;
    status.textContent = 'Could not update auto-skip.';
  } finally {
    fields.paused.disabled = false;
  }
});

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
  const settings = { ...companionDefaults, ...saved.settings };
  history = saved.history || {};
  for (const name of ['next', 'stop', 'mode']) fields[name].value = settings[name];
  for (const name of ['autoSkip', 'paused']) fields[name].checked = settings[name];
  fields.countries.value = settings.countries.join('\n');
  showHistory();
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
