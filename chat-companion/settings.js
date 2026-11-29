globalThis.companionDefaults = {
  next: 'ArrowRight',
  stop: 'ArrowLeft',
  autoSkip: false,
  paused: false,
  mode: 'block',
  countries: []
};

// ISO 3166-1 alpha-2 codes. Display names are supplied by Chromium's Intl data.
globalThis.companionCountries = (() => {
  const codes = `
    AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ
    BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM
    DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS
    GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN
    KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ
    MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM
    PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV
    SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI
    VN VU WF WS YE YT ZA ZM ZW
  `.trim().split(/\s+/);
  const valid = new Set(codes);
  const english = new Intl.DisplayNames('en', { type: 'region' });

  function key(value) {
    return value.normalize('NFKD').toLowerCase().replace(/[\p{M}\u200e\u200f]/gu, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^country /, '');
  }

  const names = new Map();
  const locales = ['en', document.documentElement?.lang, ...navigator.languages].filter(Boolean);
  for (const locale of new Set(locales)) {
    let regions;
    try {
      regions = new Intl.DisplayNames(locale, { type: 'region' });
    } catch {
      continue;
    }
    for (const code of codes) {
      const name = key(regions.of(code));
      if (!names.has(name)) names.set(name, code);
    }
  }
  for (const [name, code] of Object.entries({
    usa: 'US', 'united states of america': 'US', 'u s': 'US', 'u s a': 'US',
    uk: 'GB', 'u k': 'GB', 'great britain': 'GB', 'united kingdom': 'GB',
    uae: 'AE', turkey: 'TR', 'czech republic': 'CZ', vietnam: 'VN',
    'ivory coast': 'CI', russia: 'RU', 'republic of korea': 'KR'
  })) names.set(name, code);

  function codeFor(value) {
    if (typeof value !== 'string') return '';
    const code = /^\s*(?:country[\s:_-]*)?([a-z]{2})\s*$/i.exec(value)?.[1]?.toUpperCase();
    if (code === 'UK') return 'GB';
    if (valid.has(code)) return code;
    return names.get(key(value)) || '';
  }

  function fromLabel(label) {
    if (!label) return '';
    const text = label.textContent || '';
    const flag = text.match(/[\u{1f1e6}-\u{1f1ff}]{2}/u)?.[0];
    const flagCode = flag ? [...flag].map(letter =>
      String.fromCharCode(letter.codePointAt(0) - 0x1f1e6 + 65)).join('') : '';
    return codeFor(label.getAttribute('data-tr')) || codeFor(text) ||
      (valid.has(flagCode) ? flagCode : '');
  }

  const nameFor = code => english.of(code);
  const options = codes.map(code => ({ code, name: nameFor(code) }))
    .sort((first, second) => first.name.localeCompare(second.name, 'en'));
  return { codeFor, fromLabel, nameFor, options };
})();
