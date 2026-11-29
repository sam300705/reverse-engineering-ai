(async () => {
  const defaults = companionDefaults;
  let settings = { ...defaults };
  let chat;
  let scheduled = false;

  function finish() {
    if (!chat) return;
    const completed = chat;
    chat = undefined;
    chrome.runtime.sendMessage({
      type: 'record-chat',
      country: completed.country,
      duration: Date.now() - completed.started
    }).catch(() => {});
  }

  function refresh() {
    const { marker, country } = ometvPage.read();
    if (!marker) {
      finish();
      return;
    }
    if (chat?.marker !== marker) {
      finish();
      chat = { marker, started: Date.now(), country, advanced: false };
    }
    if (country) chat.country = country;
    if (!country || !settings.autoSkip || settings.paused || chat.advanced || !settings.countries.length) return;
    const listed = settings.countries.some(name => name.toLowerCase() === country.toLowerCase());
    if (settings.mode === 'allow' ? !listed : listed) advance('next');
  }

  function advance(action) {
    const current = chat;
    const clicked = ometvPage.click(action);
    if (clicked && current) current.advanced = true;
    return clicked;
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      refresh();
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings) {
      settings = { ...defaults, ...changes.settings.newValue };
      schedule();
    }
  });
  const saved = await chrome.storage.local.get('settings');
  settings = { ...defaults, ...saved.settings };

  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.isComposing ||
        event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (event.composedPath().some(node =>
      node.isContentEditable || node.matches?.('input, textarea, select, [role="textbox"]')
    )) return;
    const action = event.key === settings.next ? 'next' : event.key === settings.stop ? 'stop' : '';
    if (action && advance(action)) event.preventDefault();
  });

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message.type === 'current-chat') {
      respond({
        chat: chat ? { country: chat.country, started: chat.started } : null,
        canNext: Boolean(chat) && ometvPage.canClick('next'),
        canStop: ometvPage.canClick('stop')
      });
    }
    if (message.type === 'popup-control' && sender.url === chrome.runtime.getURL('popup/index.html')) {
      const canAct = message.action === 'stop' || (message.action === 'next' && chat);
      respond({ ok: Boolean(canAct && advance(message.action)) });
    }
  });
  new MutationObserver(schedule).observe(document.documentElement, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ['class', 'hidden', 'style', 'disabled', 'aria-disabled']
  });
  addEventListener('pagehide', finish);
  addEventListener('pageshow', schedule);
  refresh();
})();
