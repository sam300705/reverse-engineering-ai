(() => {
  const selectors = {
    messages: '.chat__messages',
    connected: '.connection-established-message',
    country: '.tr-country',
    searching: '[data-tr="searching"]',
    next: '.buttons__button.start-button, .btn.btn-main',
    stop: '.buttons__button.stop-button'
  };

  function visible(element) {
    return element && element.getClientRects().length &&
      getComputedStyle(element).visibility === 'visible';
  }

  function read() {
    const messages = document.querySelector(selectors.messages);
    if (!messages) return {};
    const latest = [...messages.querySelectorAll(
      `${selectors.connected}, ${selectors.searching}`
    )].filter(visible).at(-1);

    if (!latest?.matches(selectors.connected)) return {};
    const label = latest.querySelector(selectors.country);
    const name = visible(label) ? label.textContent.trim().replace(/^country[\s:_-]+/i, '') : '';
    const country = /^(unknown|loading|n\/a|[-—])?$/i.test(name) ? '' : name.slice(0, 80);
    return { marker: latest, country };
  }

  function findControl(action) {
    return [...document.querySelectorAll(selectors[action])].find(element =>
      visible(element) && !element.matches(':disabled, .disabled, [aria-disabled="true"]')
    );
  }

  function click(action) {
    const button = findControl(action);
    if (!button) return false;
    button.click();
    return true;
  }

  globalThis.ometvPage = { read, click, canClick: action => Boolean(findControl(action)) };
})();
