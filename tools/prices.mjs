/**
 * Keeps the prices on the site the same as in the App Store.
 *
 *   npm run prices            read the App Store, update the sources if a price changed
 *   npm run prices -- --dry   only say what would change
 *
 * .github/workflows/prices.yml runs it every day, then builds and publishes.
 *
 * The prices come from the "In-App Purchases" list on the app's public App
 * Store page, one page per language (STORES). Everything on /pricing/ that
 * follows from them is rewritten too: the per-person example and the time
 * Lifetime takes to pay for itself.
 *
 * When anything looks wrong (no list, an unknown name, another currency, a
 * price three times the old one), it writes nothing and exits with an error,
 * so the site keeps its last good prices and GitHub e-mails about the failure.
 *
 * i18n/app-store-prices.json:
 *   waiting   prices the App Store still shows although they were already
 *             changed in App Store Connect; ignored up to and including `until`
 *   checked   renewed every 30 days: GitHub stops the schedule of a repository
 *             that has had no commit for 60 days
 */
import fs from 'fs';

const APP = 'id6760232332';
const STRINGS = 'i18n/translations.json';
const PAGE = '_pages/pricing.html';
const STATE = 'i18n/app-store-prices.json';

/* The store each language reads, and the names its two purchases have there
   (the display names set in App Store Connect). There is no euro store in
   Russian, so that page follows France. */
const STORES = {
  en: { country: 'us', sign: '$', year: 'GoBag+ Yearly', once: 'Lifetime' },
  fr: { country: 'fr', sign: '€', year: 'GoBag+ Annuel', once: 'À vie' },
  de: { country: 'de', sign: '€', year: 'GoBag+ Jährlich', once: 'Lebenslang' },
  es: { country: 'es', sign: '€', year: 'GoBag+ Anual', once: 'De por vida' },
  it: { country: 'it', sign: '€', year: 'GoBag+ Annuale', once: 'A vita' },
  'pt-br': { country: 'br', sign: 'R$', year: 'GoBag+ Anual', once: 'Vitalício' },
  pt: { country: 'pt', sign: '€', year: 'GoBag+ Anual', once: 'Vitalício' },
  ru: { country: 'fr', sign: '€', year: 'GoBag+ Annuel', once: 'À vie' },
  /* Yen has no cents. The names are the English ones until Japanese ones are
     added in App Store Connect; both are known here so that nothing breaks then. */
  ja: { country: 'jp', sign: '¥', year: ['GoBag+ Yearly', 'GoBag+ 年額プラン'], once: ['Lifetime', '買い切り'] },
  /* Kronor are written without öre when there are none: "299 kr". The names are the
     English ones until Swedish ones are added in App Store Connect; both are known. */
  sv: { country: 'se', sign: 'kr', locale: 'sv-SE', year: ['GoBag+ Yearly', 'GoBag+ per år'], once: ['Lifetime', 'För alltid'] },
  /* The same goes for Norwegian, Danish and Finnish. */
  no: { country: 'no', sign: 'kr', locale: 'nb-NO', year: ['GoBag+ Yearly', 'GoBag+ Årlig'], once: ['Lifetime', 'Livstid'] },
  da: { country: 'dk', sign: 'kr', locale: 'da-DK', year: ['GoBag+ Yearly', 'GoBag+ årligt'], once: ['Lifetime', 'Livstidsadgang'] },
  fi: { country: 'fi', sign: '€', year: ['GoBag+ Yearly', 'GoBag+ Vuositilaus'], once: ['Lifetime', 'Elinikäinen'] },
  /* Złote are written with their grosze: "99,99 zł". */
  pl: { country: 'pl', sign: 'zł', year: ['GoBag+ Yearly', 'GoBag+ Subskrypcja roczna'], once: ['Lifetime', 'Dożywotni dostęp'] },
  /* And for Dutch. One page for the Netherlands and Belgium, with the Dutch store's prices,
     which it writes with the sign first: "€ 24,99". */
  nl: { country: 'nl', sign: '€', year: ['GoBag+ Yearly', 'GoBag+ per jaar'], once: ['Lifetime', 'GoBag+ voor altijd'] },
  /* And for Turkish, whose lira stands before the figure: "₺1.499,99". */
  tr: { country: 'tr', sign: '₺', year: ['GoBag+ Yearly', 'GoBag+ Yıllık'], once: ['Lifetime', 'Ömür Boyu'] },
  /* Taiwan's store writes « $2,290.00 »; the site says NT$, for its readers in Hong Kong. */
  'zh-hant': { country: 'tw', sign: 'NT$', year: ['GoBag+ Yearly', 'GoBag+ 年繳方案'], once: ['Lifetime', '終身版'] },
};

/* How long Lifetime takes to pay for itself: [just over n years, under n years]. */
const PAYBACK = {
  en: [(n) => `Pays for itself in just over ${n} years`, (n) => `Pays for itself in under ${n} years`],
  fr: [(n) => `Rentabilisé en un peu plus de ${n} ans`, (n) => `Rentabilisé en moins de ${n} ans`],
  de: [(n) => `Rechnet sich nach gut ${n} Jahren`, (n) => `Rechnet sich in unter ${n} Jahren`],
  es: [(n) => `Se amortiza en poco más de ${n} años`, (n) => `Se amortiza en menos de ${n} años`],
  it: [(n) => `Si ripaga in poco più di ${n} anni`, (n) => `Si ripaga in meno di ${n} anni`],
  'pt-br': [(n) => `Se paga em pouco mais de ${n} anos`, (n) => `Se paga em menos de ${n} anos`],
  pt: [(n) => `Paga-se em pouco mais de ${n} anos`, (n) => `Paga-se em menos de ${n} anos`],
  ru: [
    (n) => `Окупается чуть больше чем за ${n} ${n < 5 ? 'года' : 'лет'}`,
    (n) => `Окупается меньше чем за ${n} ${n < 5 ? 'года' : 'лет'}`,
  ],
  ja: [(n) => `${n}年あまりで元が取れます`, (n) => `${n}年以内に元が取れます`],
  sv: [(n) => `Betalar sig på drygt ${n} år`, (n) => `Betalar sig på mindre än ${n} år`],
  no: [(n) => `Lønner seg etter drøyt ${n} år`, (n) => `Lønner seg på under ${n} år`],
  da: [(n) => `Tjent hjem på godt ${n} år`, (n) => `Tjent hjem på under ${n} år`],
  fi: [(n) => `Maksaa itsensä takaisin reilussa ${n} vuodessa`, (n) => `Maksaa itsensä takaisin alle ${n} vuodessa`],
  pl: [(n) => `Zwraca się po nieco ponad ${n} latach`, (n) => `Zwraca się w niecałe ${n} ${n < 5 ? 'lata' : 'lat'}`],
  nl: [(n) => `Terugverdiend na ruim ${n} jaar`, (n) => `Terugverdiend binnen ${n} jaar`],
  tr: [(n) => `${n} yıldan biraz uzun sürede kendini amorti eder`, (n) => `${n} yıldan kısa sürede kendini amorti eder`],
  'zh-hant': [(n) => `${n}年多就能回本`, (n) => `不到${n}年就能回本`],
};

const dry = process.argv.includes('--dry');
const today = new Date().toISOString().slice(0, 10);

async function storePage(country) {
  const url = `https://apps.apple.com/${country}/app/${APP}`;
  let problem;
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (attempt > 1) await new Promise((r) => setTimeout(r, 10000 * (attempt - 1)));
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15' },
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok) return await res.text();
      problem = `HTTP ${res.status}`;
    } catch (e) {
      problem = e.message;
    }
  }
  throw new Error(`${url}: ${problem}`);
}

/* The list is pairs of spans: <span>GoBag+ Yearly</span> <span>$24.99</span> */
function purchases(html) {
  return [...html.matchAll(/<span[^>]*>([^<]+)<\/span>\s*<span[^>]*>([^<]*\d[.,]\d\d[^<]*)<\/span>/g)]
    .map(([, name, price]) => ({ name: name.trim(), price: price.replace(/&nbsp;| | /g, ' ').trim() }));
}

function priceOf(list, names, store) {
  const where = `App Store ${store.country}`;
  const name = [names].flat().join('" or "');
  const found = [...new Set(list.filter((p) => [names].flat().includes(p.name)).map((p) => p.price))];
  if (found.length !== 1) {
    throw new Error(`${where}: expected one price for "${name}", the page has ${JSON.stringify(list)}`);
  }
  if (store.sign === '¥') {
    const yen = found[0].match(/^¥(\d{1,3}(?:,\d{3})*)$/);
    if (!yen) throw new Error(`${where}: "${name}" costs "${found[0]}", expected a price in ¥`);
    return yen[1].replace(/,/g, '');
  }
  if (store.sign === 'NT$') {
    const dollars = found[0].match(/^(?:NT)?\$ ?(\d{1,3}(?:,\d{3})*)(?:\.00)?$/);
    if (!dollars) throw new Error(`${where}: "${name}" costs "${found[0]}", expected a price in NT$`);
    return dollars[1].replace(/,/g, '');
  }
  if (store.sign === 'kr') {
    const kronor = found[0].match(/^(\d{1,3}(?:[. ]?\d{3})*),(\d\d) kr\.?$/);
    if (!kronor) throw new Error(`${where}: "${name}" costs "${found[0]}", expected a price in kr`);
    return `${kronor[1].replace(/[. ]/g, '')}.${kronor[2]}`;
  }
  if (store.sign === '₺') {
    const lira = found[0].match(/^₺ ?(\d{1,3}(?:\.\d{3})*),(\d\d)$/);
    if (!lira) throw new Error(`${where}: "${name}" costs "${found[0]}", expected a price in ₺`);
    return `${lira[1].replace(/\./g, '')}.${lira[2]}`;
  }
  if (store.sign === 'zł') {
    const zlote = found[0].match(/^(\d{1,3}(?: ?\d{3})*),(\d\d) zł$/);
    if (!zlote) throw new Error(`${where}: "${name}" costs "${found[0]}", expected a price in zł`);
    return `${zlote[1].replace(/ /g, '')}.${zlote[2]}`;
  }
  const m = found[0].match(/^((?:R?\$|€)?) ?(\d+)[.,](\d\d) ?(€?)$/);
  if (!m || (m[1] || m[4]) !== store.sign) {
    throw new Error(`${where}: "${name}" costs "${found[0]}", expected a price in ${store.sign}`);
  }
  return `${m[2]}.${m[3]}`;
}

const strings = JSON.parse(fs.readFileSync(STRINGS, 'utf8'));
const state = JSON.parse(fs.readFileSync(STATE, 'utf8'));
let page = fs.readFileSync(PAGE, 'utf8');
const lists = new Map();
const changes = [];
const stillWaiting = [];

/* Changes one string, and for English the same words in the page's source. */
function set(lang, key, value) {
  const old = strings[lang].strings[key];
  if (old === value) return;
  strings[lang].strings[key] = value;
  if (lang !== 'en') return;
  const attribute = { pp_year: 'data-year', pp_once: 'data-once' }[key];
  const [from, to] = attribute
    ? [`${attribute}="${old}"`, `${attribute}="${value}"`]
    : [`="${key}">${old}</`, `="${key}">${value}</`];
  if (page.split(from).length !== 2) throw new Error(`${PAGE}: expected exactly one ${from}`);
  page = page.replace(from, () => to);
}

/* Puts a new figure into a string, keeping the words and the sign around it. */
function setFigure(lang, key, figure) {
  const old = strings[lang].strings[key];
  if (['¥', 'NT$'].includes(STORES[lang].sign)) {
    if (!/\d[\d,]*/.test(old)) throw new Error(`${lang}.${key}: no price in "${old}"`);
    set(lang, key, old.replace(/\d[\d,]*/, Math.round(figure).toLocaleString('en-US')));
    return;
  }
  if (STORES[lang].sign === 'kr') {
    const kr = /\d[\d.\u00a0]*(?:,\d\d)?(?=\u00a0kr)/;
    if (!kr.test(old)) throw new Error(`${lang}.${key}: no price in "${old}"`);
    const text = Number(figure).toLocaleString(STORES[lang].locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/,00$/, '');
    set(lang, key, old.replace(kr, text));
    return;
  }
  if (STORES[lang].sign === '₺') {
    const lira = /₺\d[\d.]*,\d\d/;
    if (!lira.test(old)) throw new Error(`${lang}.${key}: no price in "${old}"`);
    set(lang, key, old.replace(lira, () => `₺${Number(figure).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`));
    return;
  }
  if (!/\d+[.,]\d\d/.test(old)) throw new Error(`${lang}.${key}: no price in "${old}"`);
  set(lang, key, old.replace(/\d+[.,]\d\d/, lang === 'en' ? figure : figure.replace('.', ',')));
}

for (const [lang, store] of Object.entries(STORES)) {
  if (!lists.has(store.country)) lists.set(store.country, purchases(await storePage(store.country)));
  const list = lists.get(store.country);
  const now = { year: strings[lang].strings.pp_year, once: strings[lang].strings.pp_once };
  const next = { ...now };

  for (const plan of ['year', 'once']) {
    const price = priceOf(list, store[plan], store);
    if (price === now[plan]) continue;
    const wait = state.waiting.find((w) => w.lang === lang && w.plan === plan && w.price === price && today <= w.until);
    if (wait) {
      stillWaiting.push(wait);
      console.log(`${lang} ${plan}: the App Store still shows ${price}, the site keeps ${now[plan]} (waiting until ${wait.until})`);
      continue;
    }
    const factor = price / now[plan];
    if (factor > 3 || factor < 1 / 3) {
      throw new Error(`${lang} ${plan}: ${now[plan]} → ${price} looks wrong; change it by hand if it is right`);
    }
    next[plan] = price;
    changes.push(`${lang} ${plan}: ${now[plan]} → ${price}`);
  }
  if (next.year === now.year && next.once === now.once) continue;

  const years = next.once / next.year;
  if (years < 4 / 3 || years > 10) {
    throw new Error(`${lang}: Lifetime at ${years.toFixed(1)} times the yearly price needs its own wording`);
  }
  const whole = Math.floor(years);
  const payback = years - whole < 1 / 3 ? PAYBACK[lang][0](whole) : PAYBACK[lang][1](whole + 1);

  setFigure(lang, 'yearly_price', next.year);
  setFigure(lang, 'lifetime_price', next.once);
  set(lang, 'lifetime_desc', strings[lang].strings.lifetime_desc.replace(/<br>.*$/, () => `<br>${payback}`));
  set(lang, 'pp_year', next.year);
  set(lang, 'pp_once', next.once);
  setFigure(lang, 'pp_each_now', (next.year / 12 / 4).toFixed(2)); // four people, a month
  setFigure(lang, 'pp_total_now', next.year);
}

console.log(changes.length ? changes.join('\n') : 'No price to change.');

if (!dry) {
  if (changes.length) {
    fs.writeFileSync(STRINGS, JSON.stringify(strings, null, 2) + '\n');
    fs.writeFileSync(PAGE, page);
  }
  const renew = (Date.parse(today) - Date.parse(state.checked)) / 864e5 >= 30;
  const checked = changes.length || renew ? today : state.checked;
  fs.writeFileSync(STATE, JSON.stringify({ checked, waiting: stillWaiting }, null, 2) + '\n');
}
