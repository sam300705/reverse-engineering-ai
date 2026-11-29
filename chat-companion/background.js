let pending = Promise.resolve();

function dayKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-');
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const record = message.type === 'record-chat' && sender.tab &&
    Number.isFinite(message.duration) && message.duration >= 0 && typeof message.country === 'string';
  const clear = message.type === 'clear-history' && sender.url === chrome.runtime.getURL('popup/index.html');
  if (!record && !clear) return;

  const day = dayKey(new Date());
  const operation = pending.then(async () => {
    if (clear) {
      await chrome.storage.local.remove('history');
      return;
    }

    const { history = {} } = await chrome.storage.local.get('history');
    const daily = history[day] || { chats: 0, duration: 0, countries: [] };
    daily.chats += 1;
    daily.duration += message.duration;
    const country = message.country.slice(0, 80) || 'Unknown';
    const entry = daily.countries.find(item => item.country === country);
    if (entry) entry.count += 1;
    else daily.countries.push({ country, count: 1 });
    history[day] = daily;
    await chrome.storage.local.set({ history });
  });

  pending = operation.catch(() => {});
  operation.then(() => respond({ ok: true }), () => respond({ ok: false }));
  return true;
});
