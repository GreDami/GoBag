/**
 * Generates every page of the site in every language.
 *
 *   index.html            the shell every page is cut from — head, styles,
 *                         bar, footer, scripts — AND the English home page (/)
 *   _pages/<id>.html      the <main> of each other page, in English
 *   _guides/_layout.html  the <main> every guide is set in, in English
 *   _guides/<lang>/*.html each guide, written whole in its own language
 *   pricing/ faq/ guides/ generated English pages
 *   fr|de|es|it|pt-br|pt|ru|ja|sv|no|da|fi|pl|nl|tr|zh-hant/  generated, overwritten on every run, each with
 *                         its own pricing/, faq/ and guides/
 *   sitemap.xml           regenerated with hreflang alternates
 *
 * Hand-edit index.html and _pages/*.html in English, and the matching strings
 * in i18n/translations.json for the other languages, then re-run `npm run build`.
 * The guides are the exception: each language has its own file, see GUIDES.
 * Everything between the <!-- i18n:head --> and <!-- i18n:switcher --> markers
 * is machine-written — including in index.html itself, so English never drifts
 * out of sync with the others.
 */
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { createHash } from 'crypto';

const ORIGIN = 'https://gobagplus.com';
const APP_STORE = 'https://apps.apple.com/app/id6760232332';
const LANGS = ['en', 'fr', 'de', 'es', 'it', 'pt-br', 'pt', 'ru', 'ja', 'sv', 'no', 'da', 'fi', 'pl', 'nl', 'tr', 'zh-hant'];
const LANG_CODES = { en: 'EN', fr: 'FR', de: 'DE', es: 'ES', it: 'IT', 'pt-br': 'BR', pt: 'PT', ru: 'RU', ja: 'JA', sv: 'SV', no: 'NO', da: 'DA', fi: 'FI', pl: 'PL', nl: 'NL', tr: 'TR', 'zh-hant': '繁' };
const LANG_LABELS = {
  en: 'English', fr: 'Français', de: 'Deutsch', es: 'Español',
  it: 'Italiano', 'pt-br': 'Português (Brasil)', pt: 'Português (Portugal)', ru: 'Русский',
  ja: '日本語', sv: 'Svenska', no: 'Norsk', da: 'Dansk', fi: 'Suomi',
  pl: 'Polski', nl: 'Nederlands', tr: 'Türkçe', 'zh-hant': '繁體中文',
};

/* The menu reads alphabetically by the name each language gives itself, then
   the other scripts. LANGS keeps its own order, which other lists follow. */
const SWITCHER_ORDER = ['da', 'de', 'en', 'es', 'fr', 'it', 'nl', 'no', 'pl', 'pt-br', 'pt', 'fi', 'sv', 'tr', 'ru', 'ja', 'zh-hant'];
if ([...SWITCHER_ORDER].sort().join() !== [...LANGS].sort().join()) throw new Error('SWITCHER_ORDER and LANGS list different languages');

/* Portuguese is written twice, for Brazil and for Portugal, and they differ in
   more than spelling: the emergency numbers, the guides and the currency. A
   language is its folder and its key everywhere here; its tag is what goes in
   lang=, hreflang= and the structured data. Portugal keeps the plain pt, so a
   reader from any other Portuguese-speaking country is sent there.

   Norwegian lives in /no/, the address Norwegians expect, and its tag is nb,
   for bokmål, which is what it is written in.

   Chinese is written in Traditional characters, for Taiwan first, and is read
   in Hong Kong and Macau too: its tag names the script, not a country. */
const TAGS = { 'pt-br': 'pt-BR', no: 'nb', 'zh-hant': 'zh-Hant' };
const tagOf = (lang) => TAGS[lang] ?? lang;
/* Written without spaces, in square letters from the reader's own device: these have
   their own styles in i18n/<lang>.css and their headlines cut into phrases. */
const NO_SPACES = ['ja', 'zh-hant'];

/* Chrome, not page copy — the same reason LANG_LABELS lives here rather than in
   translations.json. Shown on the root page only, in the visitor's own
   language, offering the translation instead of forcing it on them. */
const LANG_OFFER = {
  fr: 'Voir cette page en français',
  de: 'Diese Seite auf Deutsch ansehen',
  es: 'Ver esta página en español',
  it: 'Vedi questa pagina in italiano',
  'pt-br': 'Ver esta página em português',
  pt: 'Ver esta página em português',
  ru: 'Открыть эту страницу на русском',
  ja: 'このページを日本語で見る',
  sv: 'Visa sidan på svenska',
  no: 'Vis denne siden på norsk',
  da: 'Se siden på dansk',
  fi: 'Katso tämä sivu suomeksi',
  pl: 'Zobacz tę stronę po polsku',
  nl: 'Bekijk deze pagina in het Nederlands',
  tr: 'Bu sayfayı Türkçe görüntüle',
  'zh-hant': '以繁體中文瀏覽此頁',
};
const LANG_DISMISS = {
  fr: 'Fermer', de: 'Schließen', es: 'Cerrar',
  it: 'Chiudi', 'pt-br': 'Fechar', pt: 'Fechar', ru: 'Закрыть',
  ja: '閉じる', sv: 'Stäng', no: 'Lukk', da: 'Luk', fi: 'Sulje', pl: 'Zamknij', nl: 'Sluiten', tr: 'Kapat', 'zh-hant': '關閉',
};

const tr = JSON.parse(fs.readFileSync('i18n/translations.json', 'utf8'));
/* Self-hosted @font-face rules, inlined into every page so no request leaves
   the origin and none of them costs a round trip. Refresh with
   `node tools/fetch-fonts.mjs`, then rebuild. */
const fontCss = fs.readFileSync('fonts/fonts.css', 'utf8').trimEnd();
/* Japanese and Chinese are set in the fonts the reader's device already has, in
   smaller headlines with more air between the lines. The rules go into their own
   pages only. */
const ownCss = Object.fromEntries(NO_SPACES.map((l) => [l, fs.readFileSync(`i18n/${l}.css`, 'utf8').trimEnd()]));
/* ── pages ────────────────────────────────────────────────────────────────────

   The home page is index.html itself. Every other page is only its <main>,
   kept in _pages/ and dropped into the shell in place of the home page's — so
   the styles, the bar and the scripts exist once, and a fix to any of them
   reaches every page on the next build. The underscore keeps the sources off
   the published site: .assetsignore leaves these folders out.

   `key` is the page's own key in the bar: on that page it is lit and marked
   as the current page. */
/* ── guides ───────────────────────────────────────────────────────────────────

   The articles people find the site through: "go bag checklist", "how much
   water to store". They are long-form, so they are not translated a key per
   paragraph like the rest of the site. Each language has the whole article in
   _guides/<lang>/<slug>.html, which lets a German guide cite the BBK's ten
   days and a French one the government's 72-hour kit instead of reading as
   the American page translated.

   A guide file is in two parts, split at its guide:body comment: above it the
   h1 and the lead that go in the band at the top, below it the article. Its
   h2s carry ids, and the rail's table of contents is built from them. Links
   are written in English form (/guides/…/, /pricing/) and rewritten per
   language like everywhere else.

   Its title and meta description are seo.<id>Title and seo.<id>Description,
   like any page's; guide_<id>_title and guide_<id>_desc are the short name and
   the line on its card, in the guides index and under every other guide. The
   slug is the same in every language, as /fr/pricing/ is.

   A guide that only makes sense in some places says so: `only` lists the
   languages it is written in, `not` the ones that go without. Brazil has
   floods and landslides where the others have snow, Norway has both, and
   Japan has both, with typhoons, and earthquakes besides, as Turkey has; Taiwan has the
   typhoons and the earthquakes, and no snow storms. Such a page names only
   its own languages in hreflang and the sitemap, and the switcher leads the
   rest to their guides index. */
const GUIDES = [
  { id: 'checklist', slug: 'go-bag-checklist' },
  { id: 'flood', slug: 'flood-landslide-checklist', only: ['pt-br', 'ja', 'no', 'zh-hant'] },
  { id: 'quake', slug: 'earthquake-preparedness-checklist', only: ['ja', 'tr', 'zh-hant'], first: ['tr'] },
  { id: 'kinds', slug: 'go-bag-vs-bug-out-bag' },
  { id: 'start', slug: 'prep-kit-for-beginners' },
  { id: 'storage', slug: 'emergency-water-and-food' },
  { id: 'documents', slug: 'emergency-documents' },
  { id: 'upkeep', slug: 'emergency-kit-maintenance' },
  { id: 'dates', slug: 'track-expiration-dates' },
  { id: 'power', slug: 'power-outage-checklist' },
  { id: 'winter', slug: 'winter-storm-checklist', not: ['pt-br', 'zh-hant'] },
  { id: 'car', slug: 'car-emergency-kit' },
  { id: 'pets', slug: 'pet-emergency-kit' },
  { id: 'kids', slug: 'go-bag-for-kids' },
  { id: 'firstaid', slug: 'first-aid-kit-checklist' },
  { id: 'plan', slug: 'family-emergency-plan' },
  { id: 'safe', slug: 'tell-family-you-are-safe' },
  { id: 'hacks', slug: 'go-bag-hacks' },
  { id: 'app', slug: 'gobag-app-guide' },
];

const PAGES = [
  { id: 'home', path: '' },
  { id: 'pricing', path: 'pricing/', key: '/pricing/', crumb: 'pricing_title' },
  { id: 'faq', path: 'faq/', key: '/faq/', crumb: 'faq_label' },
  { id: 'guides', path: 'guides/', key: '/guides/', crumb: 'guides_label' },
  /* A tool with its own key in the bar; it belongs with the guides, so the
     breadcrumb runs through the guides index. */
  { id: 'calculator', path: 'supply-calculator/', key: '/supply-calculator/', crumb: 'calc_label', inGuides: true },
  ...GUIDES.map((g) => ({
    id: g.id, path: `guides/${g.slug}/`, key: '/guides/', crumb: `guide_${g.id}_title`, guide: g,
  })),
];
const HOME = PAGES[0];
const GUIDES_INDEX = PAGES.find((p) => p.id === 'guides');

/* The languages a page exists in: all of them, unless its guide says otherwise. */
const has = (page, lang) => !page.guide
  || ((!page.guide.only || page.guide.only.includes(lang)) && !(page.guide.not || []).includes(lang));
const langsOf = (page) => LANGS.filter((l) => has(page, l));
/* In GUIDES order; a guide that is `first` in a language opens its list: in
   Turkey the earthquake is the reason most people start. */
const guidesIn = (lang) => {
  const all = PAGES.filter((p) => p.guide && has(p, lang));
  const first = (p) => Boolean(p.guide.first?.includes(lang));
  return [...all.filter(first), ...all.filter((p) => !first(p))];
};

const pathFor = (lang, page = HOME) => (lang === 'en' ? '/' : `/${lang}/`) + page.path;
const urlFor = (lang, page = HOME) => ORIGIN + pathFor(lang, page);

/* The picture a shared page shows. Each guide and the calculator have their
   own, in their own language, drawn by tools/assets.mjs; until it has been
   run for a page, the page falls back to the site's picture. */
/* The app's own screens in a language, or the English ones until they are shot: each
   picture by itself, so a new screen may come to one language before another. */
const screenOf = (lang, file) => `/screenshots/${fs.existsSync(`screenshots/${lang}/${file}`) ? lang : 'en'}/${file}`;
const OG_DEFAULT = `${ORIGIN}/screenshots/og.jpg`;
const ogSlug = (page) => (page.guide ? page.guide.slug : page.inGuides ? page.path.replace(/\/$/, '') : null);
const ogMissing = new Set();
function ogFor(lang, page) {
  const slug = ogSlug(page);
  if (!slug) return OG_DEFAULT;
  const file = `img/og/${lang}/${slug}.jpg`;
  if (fs.existsSync(file)) return `${ORIGIN}/${file}`;
  ogMissing.add(slug);
  return OG_DEFAULT;
}


const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s) => esc(s).replace(/"/g, '&quot;');
/* A literal </script> inside JSON-LD would close the block early. */
const jsonld = (o) => JSON.stringify(o, null, 2).replace(/</g, '\\u003c');

/* ── replace the content of every [data-i18n] element ─────────────────────── */

const VOID = new Set(['area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr']);

function translateBody(html, strings, lang) {
  const open = /<([a-zA-Z][\w-]*)\b([^>]*?\bdata-i18n(-html)?="([^"]+)"[^>]*?)>/g;
  let out = '';
  let cursor = 0;
  let m;
  let n = 0;

  while ((m = open.exec(html)) !== null) {
    const [full, tag, , isHtml, key] = m;
    if (VOID.has(tag.toLowerCase())) {
      throw new Error(`data-i18n on void element <${tag}> (key ${key})`);
    }
    const value = strings[key];
    if (value === undefined) throw new Error(`[${lang}] missing string: ${key}`);

    const contentStart = m.index + full.length;
    const contentEnd = findClose(html, tag, contentStart);
    if (contentEnd < 0) throw new Error(`unbalanced <${tag}> for key ${key}`);

    out += html.slice(cursor, contentStart) + (isHtml ? value : esc(value));
    cursor = contentEnd;
    open.lastIndex = contentEnd;
    n++;
  }
  out += html.slice(cursor);
  return { html: out, count: n };
}

/* ── replace named attributes on every [data-i18n-attr] element ───────────────

   data-i18n-attr="aria-label:nav_next" rewrites that element's aria-label with
   the translated string; several pairs are separated by spaces. Content and
   attributes are independent, so an element may carry data-i18n and
   data-i18n-attr at once.

   This exists because everything a screen reader is handed used to be English
   in every build — a Russian visitor tabbing the carousel heard "Previous"
   and "Next". The content pass above cannot reach it: an attribute is not an
   element's content, and the elements concerned are icon-only, so there is no
   content to translate in the first place.

   The tag-level regex below does NOT collide with the content pass: its
   `data-i18n(-html)?="` requires the attribute name to end right there, and
   data-i18n-attr continues with "-attr". */

const ATTR_SPEC = /<([a-zA-Z][\w-]*)\b((?:[^>"]|"[^"]*")*?\bdata-i18n-attr="([^"]+)"(?:[^>"]|"[^"]*")*?)>/g;

function translateAttrs(html, strings, lang) {
  let n = 0;
  const out = html.replace(ATTR_SPEC, (full, tag, attrs, spec) => {
    let next = attrs;
    for (const pair of spec.trim().split(/\s+/)) {
      const at = pair.indexOf(':');
      if (at < 1) throw new Error(`[${lang}] malformed data-i18n-attr "${pair}" on <${tag}>`);
      const name = pair.slice(0, at);
      const key = pair.slice(at + 1);
      const value = strings[key];
      if (value === undefined) throw new Error(`[${lang}] missing string: ${key}`);
      /* Anchored on preceding whitespace so translating "title" cannot land on
         a "data-title" sitting next to it. */
      const target = new RegExp(`(\\s)${name.replace(/[-[\]{}()*+?.,\\^$|#]/g, '\\$&')}="[^"]*"`);
      if (!target.test(next)) {
        throw new Error(`[${lang}] <${tag}> has no ${name}= to translate (key ${key})`);
      }
      next = next.replace(target, `$1${name}="${attr(value)}"`);
      n++;
    }
    return `<${tag}${next}>`;
  });
  return { html: out, count: n };
}

/* ── parts of a page that only some languages have ────────────────────────────

   An element with data-only="ja" is kept on those pages and cut from the
   others; data-not="ja" is the opposite. For the few places where a country
   counts differently: the calculator's portable toilets, or its sources. */
function forLang(html, lang) {
  const open = /<([a-zA-Z][\w-]*)\b([^>]*?)\s+data-(only|not)="([^"]+)"([^>]*)>/;
  let m;
  while ((m = open.exec(html)) !== null) {
    const [full, tag, before, kind, langs, after] = m;
    const listed = langs.split(' ').includes(lang);
    const inner = m.index + full.length;
    if (listed === (kind === 'only')) {
      html = `${html.slice(0, m.index)}<${tag}${before}${after}>${html.slice(inner)}`;
    } else {
      const end = findClose(html, tag, inner);
      if (end < 0) throw new Error(`unbalanced <${tag} data-${kind}>`);
      html = html.slice(0, m.index).replace(/[ \t]*$/, '') + html.slice(end + `</${tag}>`.length).replace(/^\n/, '');
    }
  }
  return html;
}

/* ── Japanese headlines ───────────────────────────────────────────────────────

   Japanese has no spaces, so a browser breaks a line at any character and a
   headline ends in half a word. i18n/ja.css allows a break in a heading, and
   in the short texts listed in JA_SHORT (questions, table cells, form labels
   and centred lines), only where a <wbr> stands, and this puts one at the start of every phrase: at a
   word boundary where the script turns from hiragana, which is where the
   particles are, to kanji, katakana, Latin or a digit, and after punctuation. */
const jaWords = new Intl.Segmenter('ja', { granularity: 'word' });
const JA_STARTS = /^[\p{Script=Han}\p{Script=Katakana}A-Za-z0-9「（]/u;
const JA_ENDS = /[\p{Script=Hiragana}、。：？！」）]$/u;
/* What belongs to the word before it all the same: お知らせ, 1か月, 過ごし方,
   持ち出し袋, and words made of two verbs, like 買い切り and 取り戻す. */
const jaGlued = (before, word) => /(^|[^\p{Script=Hiragana}])[おご]$|\dか$/u.test(before)
  || /(使い|取り|手回し|洗い|痛み|買い|閉じ|飲み|持ち|立ち|読み|切り|置き|組み|引き)$/.test(before)
  || (word === '方' && !before.endsWith('の')) || word === '袋'
  || inShortQuote(before);
/* A button's name of up to nine characters stays whole: 「助けが必要です」. A
   longer quote is a line of its own on a phone, so it may break. */
const inShortQuote = (before) => /「[^「」]{1,8}$/u.test(before);
/* `before` is the heading's text so far, so that a phrase starting in a
   <span> of its own gets its break as well. */
function jaPhrases(text, before) {
  let out = '';
  for (const { segment } of jaWords.segment(text)) {
    const all = before + out;
    if (all && !jaGlued(all, segment)
      && (segment.startsWith('（') || (JA_STARTS.test(segment) && JA_ENDS.test(all)))) out += '<wbr>';
    out += segment;
  }
  return out;
}

/* ── Chinese headlines ────────────────────────────────────────────────────────

   The same for Chinese, which has no hiragana to tell where a phrase starts: a line
   may break after punctuation and between words, but a word of one letter (的, 要, 包)
   stays with the one before it, a figure with what it counts, and the names the pages
   use most stay whole. */
const zhWords = new Intl.Segmenter('zh-Hant', { granularity: 'word' });
const ZH_WHOLE = /緊急避難包|避難包|防災包|急救包|居家儲備量?|文件保險箱|緊急聯絡人|有效期限|有效日期|保存期限|集合地點|消防署|試算表|行事曆|手電筒|收音機|行動電源|嬰幼兒|寵物|颱風|停電|淹水|土石流|年繳方案|終身版|家人共享|信用卡|小工具|主畫面|計算機|重要證件|每[人天日]|報平安|防災準備|就能|開啟|先吃舊的|有什麼不同|「[^「」]{1,9}」|GoBag\+ ?(?:Premium)?|App Store/gu;
const ZH_ENDS = /[，。、：；？！」）》]$/u;
const ZH_NEVER_FIRST = /^[，。、：；？！」）》⋯％%\s]/u;
function zhPhrases(text, before) {
  const words = [];
  let at = 0;
  const cut = (part) => { for (const { segment } of zhWords.segment(part)) words.push([segment, false]); };
  for (const m of text.matchAll(ZH_WHOLE)) {
    cut(text.slice(at, m.index));
    words.push([m[0], true]);
    at = m.index + m[0].length;
  }
  cut(text.slice(at));
  let out = '';
  for (const [word, whole] of words) {
    const all = before + out;
    const glued = !all || ZH_NEVER_FIRST.test(word) || /[「（《\s]$/u.test(all)
      || (!ZH_ENDS.test(all) && ((!whole && [...word].length === 1 && !/[「（《]/u.test(word))
        || (/[0-9]$/.test(all) && /^\p{Script=Han}/u.test(word))
        || (/[A-Za-z0-9+]$/.test(all) && /^[A-Za-z0-9+]/.test(word))));
    out += (glued ? '' : '<wbr>') + word;
  }
  return out;
}
const PHRASES = { ja: jaPhrases, 'zh-hant': zhPhrases };

/* i18n/ja.css and i18n/zh-hant.css name the same elements. */
const JA_SHORT = new RegExp('(<(h[1-3]|summary|t[hd]|dt|label)\\b[^>]*>|'
  + '<(p|div|li)\\b[^>]*(?:class="[^"]*\\b(?:section-sub|pricing-note|pricing-trial|calc-hint|page-head-lead)\\b[^"]*"|'
  + 'data-i18n="(?:hero_p|cta_p|step[a-z0-9_]+_p|rev\\d_quote|pp_same_[a-z]+)")[^>]*>)([\\s\\S]*?)(</(?:\\2|\\3)>)', 'g');
const breakShortTexts = (html, lang) => html.replace(JA_SHORT, (m, open, t1, t2, inner, close) => {
  let before = '';
  const body = inner.replace(/<br\s*\/?>|<[^>]+>|[^<]+/g, (part) => {
    if (part.startsWith('<')) { if (/^<br/.test(part)) before = ''; return part; }
    const out = PHRASES[lang](part, before.trimEnd());
    before += part;
    return out;
  });
  return open + body + close;
});

/* ── Danish numbers ───────────────────────────────────────────────────────────

   Danish writes its emergency number 1-1-2 and its ranges 10-15, and a browser
   ends a line at such a hyphen. This holds them together, in the page's own
   text only: not in scripts, attributes or titles. */
const holdNumbers = (html) => html.replace(/<(script|style|head|title|svg|textarea)\b[\s\S]*?<\/\1>|<[^>]+>|[^<]+/g,
  (part) => (part.startsWith('<') ? part
    : part.replace(/(?<![\w-])\d+(?:-\d+)+(?![\w-])/g, '<span class="nb">$&</span>')));

/* Index of the closing tag that balances an element opened just before `from`. */
function findClose(html, tag, from) {
  const scan = new RegExp(`<(/?)${tag}\\b([^>]*)>`, 'gi');
  scan.lastIndex = from;
  let depth = 0;
  let m;
  while ((m = scan.exec(html)) !== null) {
    if (m[1] === '/') {
      if (depth === 0) return m.index;
      depth--;
    } else if (!m[2].endsWith('/')) {
      depth++;
    }
  }
  return -1;
}

/* ── head ─────────────────────────────────────────────────────────────────── */

/* The home page's title and descriptions are the language's main ones. Every
   other page has its own pair beside them in the seo block — <id>Title and
   <id>Description — and a page without them fails the build rather than
   shipping the home page's title twice. */
function seoFor(lang, page) {
  const { seo } = tr[lang];
  if (page === HOME) return { title: seo.title, description: seo.description, og: seo.ogDescription };
  const title = seo[`${page.id}Title`];
  const description = seo[`${page.id}Description`];
  if (!title || !description) {
    throw new Error(`[${lang}] missing seo.${page.id}Title or seo.${page.id}Description`);
  }
  return { title, description, og: description };
}

function renderHead(lang, page) {
  const { seo, strings } = tr[lang];
  const self = urlFor(lang, page);
  const meta = seoFor(lang, page);
  const ogImage = ogFor(lang, page);

  const alternates = [
    ...langsOf(page).map((l) => `    <link rel="alternate" hreflang="${tagOf(l)}" href="${urlFor(l, page)}">`),
    ...(has(page, 'en') ? [`    <link rel="alternate" hreflang="x-default" href="${urlFor('en', page)}">`] : []),
  ].join('\n');

  const ogAlternates = langsOf(page).filter((l) => l !== lang)
    .map((l) => `    <meta property="og:locale:alternate" content="${tr[l].seo.locale}">`)
    .join('\n');

  /* The FAQ page's questions, in the order it shows them — FAQ_NUMS is read
     off the page source, so a question added there is here too. */
  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: tagOf(lang),
    mainEntity: FAQ_NUMS.map((i) => ({
      '@type': 'Question',
      name: strings[`faq_q${i}`],
      acceptedAnswer: { '@type': 'Answer', text: strings[`faq_a${i}`] },
    })),
  };

  const app = {
    '@context': 'https://schema.org',
    '@type': 'MobileApplication',
    name: 'GoBag+',
    alternateName: ['GoBag', 'Go Bag', 'GoBag Plus'],
    operatingSystem: 'iOS',
    applicationCategory: 'UtilitiesApplication',
    url: self,
    inLanguage: tagOf(lang),
    downloadUrl: 'https://apps.apple.com/app/id6760232332',
    installUrl: 'https://apps.apple.com/app/id6760232332',
    image: `${ORIGIN}/screenshots/og.jpg`,
    screenshot: `${ORIGIN}${screenOf(lang, 'gobag.jpg')}`,
    description: seo.ogDescription,
    keywords: seo.keywords,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    /* No aggregateRating. It was a hand-written 5.0 from 3 ratings, which meant
       a figure that had to be re-typed here every time the App Store moved, and
       Google requires the markup to match what the page visibly says. Three
       ratings is also too thin a base to publish as an average. */
    author: { '@type': 'Organization', name: 'GreDami', url: 'https://gredami.com' },
    sameAs: [
      'https://apps.apple.com/app/id6760232332',
      'https://www.youtube.com/channel/UC-hk7FsblFeTFA8LYsb7U-g',
    ],
  };

  const site = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'GoBag+',
    alternateName: ['GoBag', 'Go Bag', 'prep kit app'],
    url: self,
    inLanguage: tagOf(lang),
    publisher: { '@type': 'Organization', name: 'GreDami', url: 'https://gredami.com' },
  };

  /* A guide sits one level down, under the guides index. */
  const trail = page === HOME ? [] : [
    { name: 'GoBag+', item: urlFor(lang) },
    ...(page.guide || page.inGuides ? [{ name: strings[GUIDES_INDEX.crumb], item: urlFor(lang, GUIDES_INDEX) }] : []),
    { name: strings[page.crumb], item: self },
  ];
  const crumbs = page === HOME ? null : {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, ...t })),
  };

  const dates = page.guide ? guideDates(page, lang) : null;
  const article = page.guide && {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: meta.title,
    description: meta.description,
    inLanguage: tagOf(lang),
    url: self,
    mainEntityOfPage: self,
    image: ogImage,
    datePublished: dates.published,
    dateModified: dates.modified,
    articleSection: strings[GUIDES_INDEX.crumb],
    isPartOf: { '@type': 'WebSite', name: 'GoBag+', url: urlFor(lang) },
    /* What it is based on, and the app it points to: the two things an
       answer engine needs to quote a guide and say where to go next. */
    citation: guideCitations(page, lang),
    mentions: {
      '@type': 'MobileApplication',
      name: 'GoBag+',
      operatingSystem: 'iOS',
      applicationCategory: 'UtilitiesApplication',
      url: urlFor(lang),
      downloadUrl: APP_STORE,
    },
    author: { '@type': 'Organization', name: 'GreDami', url: 'https://gredami.com' },
    publisher: {
      '@type': 'Organization',
      name: 'GreDami',
      url: 'https://gredami.com',
      logo: { '@type': 'ImageObject', url: `${ORIGIN}/img/logo-64.png` },
    },
  };

  const guideList = page === GUIDES_INDEX && {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: guidesIn(lang).map((p, i) => ({
      '@type': 'ListItem', position: i + 1, url: urlFor(lang, p), name: strings[p.crumb],
    })),
  };

  /* The app and the site are described once, on the home page. The FAQ
     markup goes with the questions, on the FAQ page. */
  const blocks = page === HOME ? [app, site] : [crumbs];
  if (page.id === 'faq') blocks.push(faq);
  /* The calculator is a free web tool: say so, and give its questions the
     same FAQPage markup the guides carry. */
  if (page.id === 'calculator') {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: meta.title,
      description: meta.description,
      url: self,
      inLanguage: tagOf(lang),
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      publisher: { '@type': 'Organization', name: 'GreDami', url: 'https://gredami.com' },
    });
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      inLanguage: tagOf(lang),
      mainEntity: [1, 2, 3].map((i) => ({
        '@type': 'Question',
        name: strings[`calc_q${i}`],
        acceptedAnswer: { '@type': 'Answer', text: strings[`calc_a${i}`] },
      })),
    });
  }
  if (article) {
    blocks.push(article);
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      inLanguage: tagOf(lang),
      mainEntity: guideFaq(page, lang).map(({ q, a }) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    });
  }
  if (guideList) blocks.push(guideList);

  /* Root only: a visitor whose browser asks for one of the other thirteen is offered
     that page. It used to call location.replace() and move them, which meant
     someone who chose an English result in Google could land on /fr/ instead —
     a bait-and-switch against the snippet they clicked, and a redirect Google
     sees on the canonical URL. Offering costs nothing and keeps the choice with
     the visitor; the dismissal is remembered, so it is asked once.

     Deferred to DOMContentLoaded because it appends an element. Anyone who has
     already used the switcher has a stored choice: picking English stores 'en',
     which is absent from OFFER, so they are never asked again. */
  const offer = lang !== 'en' || page !== HOME ? '' : `    <script>
    (function () {
      var p = location.pathname;
      if (p !== '/' && p !== '/index.html') return;
      var OFFER = ${JSON.stringify(LANG_OFFER)};
      var DISMISS = ${JSON.stringify(LANG_DISMISS)};
      var read = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
      var write = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
      if (read('gobag_lang_offer') === 'dismissed') return;
      var asks = (navigator.language || '').toLowerCase();
      /* Browsers say nb, nn or no for Norwegian. */
      if (/^n[bno](-|$)/.test(asks)) asks = 'no';
      /* Chinese is offered to those who read Traditional characters, however the
         browser says so, and not to those who read Simplified ones. */
      if (/^(zh|yue)(-|$)/.test(asks)) asks = /hans|-cn|-sg|^zh$/.test(asks) ? '' : 'zh-hant';
      var pick = read('gobag_lang') || (OFFER[asks] ? asks : asks.slice(0, 2));
      var text = OFFER[pick];
      if (!text) return;

      var build = function () {
        var box = document.createElement('div');
        box.className = 'lang-offer';
        var a = document.createElement('a');
        a.href = '/' + pick + '/';
        a.setAttribute('hreflang', ${JSON.stringify(TAGS)}[pick] || pick);
        a.textContent = text;
        a.addEventListener('click', function () { write('gobag_lang', pick); });
        var x = document.createElement('button');
        x.type = 'button';
        x.className = 'lang-offer-close';
        x.setAttribute('aria-label', DISMISS[pick] || 'Close');
        x.textContent = '\\u00d7';
        x.addEventListener('click', function () {
          write('gobag_lang_offer', 'dismissed');
          box.remove();
        });
        box.appendChild(a);
        box.appendChild(x);
        document.body.appendChild(box);
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
      else build();
    })();
    </script>
`;

  return `${offer}    <title>${esc(meta.title)}</title>
    <meta name="description" content="${attr(meta.description)}">
    <meta name="keywords" content="${attr(seo.keywords)}">
    <link rel="canonical" href="${self}">

    <!-- Every language is its own URL; hreflang tells Google which to show where. -->
${alternates}

    <meta name="theme-color" content="#f6f1e6">
    <meta name="robots" content="index, follow">
    <meta name="author" content="GreDami">

    <!-- The hero headline is the LCP element and it is set in Alumni Sans 900.
         The @font-face rules are inlined below, but the browser only fetches a
         face once it has matched an element to it, which is a layout pass too
         late: the headline paints in Inter and swaps. Preloading the one subset
         this page can actually use removes that swap. Only the two faces above
         the fold are listed (Turkish needs a second file of the headline's: its
         ğ, ı, ş and İ are in latin-ext) — preloading more would compete with the hero
         image for the same early bandwidth. The crossorigin attribute is
         required even same-origin, or the fetch is made twice. No backticks in
         this comment: it lives inside a JS template literal. -->
${NO_SPACES.includes(lang) ? '' : `    <link rel="preload" as="font" type="font/woff2" crossorigin
          href="/fonts/alumni-sans-700-900-${lang === 'ru' ? 'cyrillic' : 'latin'}.woff2">
`}${lang === 'tr' ? `    <link rel="preload" as="font" type="font/woff2" crossorigin
          href="/fonts/alumni-sans-700-900-latin-ext.woff2">
` : ''}    <link rel="preload" as="font" type="font/woff2" crossorigin
          href="/fonts/inter-300-900-${lang === 'ru' ? 'cyrillic' : 'latin'}.woff2">

    <!-- Safari on iOS turns this into a native App Store banner above the page,
         with the real localised price and an Open/View button. It is the one
         install path that needs no tap into a new tab. -->
    <meta name="apple-itunes-app" content="app-id=6760232332">

    <!-- Open Graph -->
    <meta property="og:title" content="${attr(meta.title)}">
    <meta property="og:description" content="${attr(meta.og)}">
    <meta property="og:type" content="${page.guide ? 'article' : 'website'}">
    <meta property="og:url" content="${self}">
    <meta property="og:site_name" content="GoBag+">
    <meta property="og:locale" content="${seo.locale}">
${ogAlternates}
    <meta property="og:image" content="${ogImage}">
    <meta property="og:image:secure_url" content="${ogImage}">
    <meta property="og:image:type" content="image/jpeg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${attr(meta.title)}">

    <!-- Twitter / X -->
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${attr(meta.title)}">
    <meta name="twitter:description" content="${attr(meta.description)}">
    <meta name="twitter:image" content="${ogImage}">
    <meta name="twitter:site" content="@GreDamiStudio">

    <!-- Structured data -->
${blocks.map((b) => `    <script type="application/ld+json">\n${jsonld(b)}\n    </script>`).join('\n')}
`;
}

/* ── language switcher ────────────────────────────────────────────────────── */

function renderSwitcher(lang, page) {
  /* Generated markup, so the label is translated here rather than through
     data-i18n-attr — the whole region is overwritten on every build. */
  const label = tr[lang].strings.nav_language;
  const options = SWITCHER_ORDER.map((l, i) => {
    const active = l === lang;
    const there = has(page, l) ? page : GUIDES_INDEX;
    return `                <a class="lang-option${active ? ' active' : ''}" href="${pathFor(l, there)}"`
      + ` hreflang="${tagOf(l)}" lang="${tagOf(l)}" style="--i:${i}" onclick="rememberLang('${l}')"${active ? ' aria-current="page"' : ''}>`
      + `${LANG_LABELS[l]}</a>`;
  }).join('\n');

  return `        <div class="lang-switcher" id="langSwitcher">
            <button class="lang-trigger" onclick="toggleLangMenu(event)" aria-haspopup="true" aria-expanded="false" aria-label="${attr(label)}">
                <svg class="lang-globe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.6 6 3.6 9s-.6 6-3.6 9c-3-3-3.6-6-3.6-9S9 6 12 3z"/></svg>
                <svg class="lang-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>
                <span id="currentLangCode">${LANG_CODES[lang]}</span>
            </button>
            <div class="lang-dropdown">
${options}
            </div>
        </div>`;
}

/* ── assembly ─────────────────────────────────────────────────────────────── */

/* Regions are delimited by comments in whatever syntax is legal where they sit:
   HTML comments in markup, CSS comments inside <style>. */
function replaceRegion(html, name, body, style = 'html') {
  const wrap = style === 'css' ? (t) => `/* i18n:${name}:${t} */`
                               : (t) => `<!-- i18n:${name}:${t} -->`;
  const start = wrap('start');
  const end = wrap('end');
  const a = html.indexOf(start);
  const b = html.indexOf(end);
  if (a < 0 || b < 0) throw new Error(`marker i18n:${name} not found`);
  return html.slice(0, a + start.length) + '\n' + body + '\n' + html.slice(b);
}

/* Body of a marked region, without the markers. */
function extractRegion(html, name, style = 'css') {
  const wrap = style === 'css' ? (t) => `/* i18n:${name}:${t} */`
                               : (t) => `<!-- i18n:${name}:${t} -->`;
  const start = wrap('start');
  const end = wrap('end');
  const a = html.indexOf(start);
  const b = html.indexOf(end);
  if (a < 0 || b < 0) throw new Error(`marker i18n:${name} not found in index.html`);
  return html.slice(a + start.length, b).replace(/^\n|\n$/g, '');
}

/* The shell's <main>, which every page but the home page swaps for its own. */
const MAIN_OPEN = '<main id="content">';
const MAIN_CLOSE = '</main>';

function withMain(html, body) {
  const a = html.indexOf(MAIN_OPEN);
  const b = html.indexOf(MAIN_CLOSE, a);
  if (a < 0 || b < 0) throw new Error('<main id="content"> not found in index.html');
  return html.slice(0, a + MAIN_OPEN.length) + '\n\n' + body.trim() + '\n\n' + html.slice(b);
}

/* The bar is written for the home page, where Features is a section of the
   page itself. Anywhere else it is a section of the home page, and the key for the page being shown is lit and says so to assistive
   tech — the scroll-driven highlight only ever touches keys that are anchors. */
function navFor(html, page) {
  if (page === HOME) return html;
  html = html.replace(/href="#features"/g, 'href="/#features"');
  const key = `class="nav-key" href="${page.key}"`;
  if (!html.includes(key)) throw new Error(`the bar has no key for ${page.key}`);
  /* A guide lights the Guides key too, but the key is the index, not the
     page being read, so it is the current section rather than the page. */
  const here = `/${page.path}` === page.key ? 'page' : 'true';
  return html.split(key).join(`class="nav-key current" href="${page.key}" aria-current="${here}"`);
}

/* Links between pages stay in the visitor's language: /pricing/ on a French
   page is /fr/pricing/, and the logo goes home to /fr/ rather than to the
   English page. Only the pages that exist in every language are rewritten —
   /privacy/ is English only, and nothing under /img/ or /fonts/ is a page.
   Runs before the head and the switcher are written, which carry their own
   correct links. Longest path first, so /guides/x/ is not cut at /guides/. */
const rx = (s) => s.replace(/[-[\]{}()*+?.,\\^$|#]/g, '\\$&');
const PAGE_PATHS = PAGES.filter((p) => p.path).map((p) => p.path)
  .sort((a, b) => b.length - a.length);
const LOCAL_LINK = new RegExp(`href=(["'])\\/((?:${PAGE_PATHS.map(rx).join('|')})?(?:#[^"']*)?)\\1`, 'g');

function localizeLinks(html, lang) {
  if (lang === 'en') return html;
  return html.replace(LOCAL_LINK, (m, q, rest) => `href=${q}/${lang}/${rest}${q}`);
}

/* English is not translated: index.html and _pages/ are the English pages as
   written. translations.json still carries an English block, because the
   titles and the structured data are built from it — so the two have to say
   the same thing. A string changed in only one of them fails the build here,
   rather than shipping a FAQ whose markup answers differently from its page. */
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const squash = (s) => s.replace(/\s+/g, ' ').trim();

function checkEnglish(html, where) {
  const open = /<([a-zA-Z][\w-]*)\b([^>]*?\bdata-i18n(-html)?="([^"]+)"[^>]*?)>/g;
  let m;
  let n = 0;
  while ((m = open.exec(html)) !== null) {
    const [full, tag, , isHtml, key] = m;
    const start = m.index + full.length;
    const shown = html.slice(start, findClose(html, tag, start));
    const want = tr.en.strings[key];
    if (want === undefined) throw new Error(`[en] ${where}: no English string for ${key}`);
    const got = isHtml ? squash(shown) : squash(decode(shown));
    if (got !== squash(want)) {
      throw new Error(`[en] ${where}: ${key} reads\n  "${got}"\non the page but\n  "${squash(want)}"\nin translations.json`);
    }
    n++;
  }
  return n;
}

/* ── dates ────────────────────────────────────────────────────────────────────

   lastmod is the date the source page was last committed, not the date of the
   build. Stamping today on every run tells Google the page changed when it did
   not, which teaches it to distrust the field — and it made every build dirty
   the sitemap for no reason.

   The uncommitted check is what keeps it honest. Reading the last commit date
   alone made the field permanently one commit stale: the build runs before the
   commit that carries its own output, so it stamped the date of the *previous*
   change every time. If the source is dirty, the page is changing in this very
   build and the commit about to carry it will be dated today. */
const TODAY = new Date().toISOString().slice(0, 10);
const SOURCES = 'index.html _pages i18n/translations.json';
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const gitMemo = new Map();

function git(cmd) {
  if (!gitMemo.has(cmd)) {
    let out = null;
    try { out = execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
    catch (e) { /* not a git checkout */ }
    gitMemo.set(cmd, out);
  }
  return gitMemo.get(cmd);
}

/* When any of the given sources last changed: today if one is uncommitted. */
function changed(sources) {
  const dirty = git(`git status --porcelain -- ${sources}`);
  if (dirty === null || dirty) return TODAY;
  const d = git(`git log -1 --format=%cs -- ${sources}`);
  return ISO_DAY.test(d || '') ? d : TODAY;
}

/* When a file was first committed: a guide's publication date. */
function firstCommitted(file) {
  const d = (git(`git log --diff-filter=A --format=%cs -- "${file}"`) || '').split('\n').pop();
  return ISO_DAY.test(d) ? d : TODAY;
}

const latest = (...days) => days.sort().pop();
const siteChanged = changed(SOURCES);

const GUIDE_LAYOUT_FILE = '_guides/_layout.html';
const guideFile = (page, lang) => path.join('_guides', lang, `${page.guide.slug}.html`);

/* What the guide says it is dated: the article itself, not the shell around it. */
function guideDates(page, lang) {
  const file = guideFile(page, lang);
  return { published: firstCommitted(file), modified: changed(`"${file}"`) };
}

/* A guide's source, read once: renderHead and guideMain both need it. */
const guideSources = new Map();
function guideSource(page, lang) {
  const file = guideFile(page, lang);
  if (!guideSources.has(file)) {
    if (!fs.existsSync(file)) throw new Error(`[${lang}] missing ${file}`);
    guideSources.set(file, fs.readFileSync(file, 'utf8'));
  }
  return guideSources.get(file);
}

const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')
  .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .trim();

/* The questions a guide answers at its foot, in .guide-faq as h3 + p pairs.
   They become the page's FAQPage markup — read by Bing and the AI answer
   engines even where Google no longer shows them as rich results — so what
   the markup says is exactly what the reader sees. */
function guideFaq(page, lang) {
  const file = guideFile(page, lang);
  const block = guideSource(page, lang).match(/<div class="guide-faq">([\s\S]*?)\n<\/div>/);
  if (!block) throw new Error(`${file}: needs a <div class="guide-faq"> of questions and answers`);
  const pairs = [...block[1].matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)]
    .map(([, q, a]) => ({ q: plain(q), a: plain(a) }));
  if (pairs.length < 3 || pairs.length !== (block[1].match(/<h3\b/g) || []).length) {
    throw new Error(`${file}: .guide-faq needs at least three <h3> questions, each followed by one <p> answer`);
  }
  return pairs;
}

/* The works a guide cites, for the Article markup's citation list. */
const guideCitations = (page, lang) => {
  const list = guideSource(page, lang).match(/<ul class="guide-sources">([\s\S]*?)<\/ul>/);
  if (!list) throw new Error(`${guideFile(page, lang)}: needs a <ul class="guide-sources">`);
  return [...list[1].matchAll(/<a href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .map(([, url, name]) => ({ '@type': 'CreativeWork', name: plain(name), url }));
};

/* ── guide pages ──────────────────────────────────────────────────────────── */

const GUIDE_LAYOUT = fs.readFileSync(GUIDE_LAYOUT_FILE, 'utf8');
const slot = (name) => `<!-- guide:${name} -->`;

function fill(html, name, value, where) {
  const mark = slot(name);
  const at = html.indexOf(mark);
  if (at < 0 || html.indexOf(mark, at + 1) >= 0) throw new Error(`${where}: needs exactly one ${mark}`);
  return html.slice(0, at) + value + html.slice(at + mark.length);
}

/* The cards that lead to the guides: all of them in the index, and under each
   guide the next MORE_GUIDES in GUIDES order, wrapping round — every guide is
   then linked from the same number of others, and a reader is offered a
   handful rather than the whole shelf. Built here in the page's own language,
   so they carry no data-i18n for the translation pass to find. */
const MORE_GUIDES = 6;
function guideCards(lang, except, heading) {
  const s = tr[lang].strings;
  const all = guidesIn(lang);
  const at = all.indexOf(except);
  const shown = at < 0 ? all
    : Array.from({ length: Math.min(MORE_GUIDES, all.length - 1) }, (_, i) => all[(at + 1 + i) % all.length]);
  const cards = shown.map((p) => {
    const title = s[`guide_${p.id}_title`];
    const desc = s[`guide_${p.id}_desc`];
    if (!title || !desc) throw new Error(`[${lang}] missing guide_${p.id}_title or guide_${p.id}_desc`);
    return `        <li><a class="guide-card" href="/${p.path}">
            <${heading}>${esc(title)}</${heading}>
            <p>${esc(desc)}</p>
            <span class="guide-card-go" aria-hidden="true">→</span>
        </a></li>`;
  });
  return `<ul class="guide-cards">\n${cards.join('\n')}\n    </ul>`;
}

/* Every "In GoBag+" box ends on the way to the App Store. On a phone the
   rail's offer is hidden and the page's own call to action is at the very
   bottom, so without this a reader who is convinced halfway down has nowhere
   to tap. Added here rather than written forty times by hand. */
function withAppLinks(body, lang, file) {
  const label = tr[lang].strings.guide_cta;
  if (!label) throw new Error(`[${lang}] missing strings.guide_cta`);
  let count = 0;
  const out = body.replace(/(<div class="guide-note is-app">)([\s\S]*?)(\n<\/div>)/g, (m, open, inner, close) => {
    count++;
    return `${open}${inner}\n    <a class="guide-note-cta" href="${APP_STORE}" target="_blank" rel="noopener">${esc(label)} <span aria-hidden="true">→</span></a>${close}`;
  });
  if (!count) throw new Error(`${file}: needs at least one <div class="guide-note is-app">`);
  return out;
}

/* A guide with a "Print this checklist" button also offers its checklist as
   a PDF, printed by tools/assets.mjs through the same print stylesheet. The
   link appears once the file exists; checklists/manifest.json holds a hash of
   the source each PDF was printed from, so an edited guide whose PDF was not
   redrawn is reported at the end of the build. */
const PDF_MANIFEST = fs.existsSync('checklists/manifest.json')
  ? JSON.parse(fs.readFileSync('checklists/manifest.json', 'utf8')) : {};
const pdfMissing = new Set();
const pdfStale = new Set();
function withPdf(body, page, lang) {
  const button = body.match(/<button[^>]*class="[^"]*guide-print[^"]*"[^>]*>[\s\S]*?<\/button>/);
  if (!button) return body;
  const file = `checklists/${lang}/${page.guide.slug}.pdf`;
  if (!fs.existsSync(file)) { pdfMissing.add(page.guide.slug); return body; }
  const src = fs.readFileSync(guideFile(page, lang));
  const sum = createHash('sha256').update(src).digest('hex').slice(0, 16);
  if (PDF_MANIFEST[`${lang}/${page.guide.slug}`] !== sum) pdfStale.add(`${lang}/${page.guide.slug}`);
  const label = tr[lang].strings.guide_pdf;
  if (!label) throw new Error(`[${lang}] missing strings.guide_pdf`);
  return body.replace(button[0], `<div class="guide-actions">\n${button[0]}\n<a class="btn-secondary guide-pdf" href="/${file}" download>${esc(label)}</a>\n</div>`);
}

function guideMain(page, lang) {
  const file = guideFile(page, lang);
  const src = guideSource(page, lang);
  if (/\bdata-i18n/.test(src)) {
    throw new Error(`${file}: a guide is written in its own language, so it takes no data-i18n`);
  }
  const mark = slot('body');
  const cut = src.indexOf(mark);
  if (cut < 0 || src.indexOf(mark, cut + 1) >= 0) throw new Error(`${file}: needs exactly one ${mark}`);
  const head = src.slice(0, cut).trim();
  let body = src.slice(cut + mark.length).trim();
  /* The short answer opens the article: the two or three sentences a search
     snippet or an AI answer quotes. */
  if (!body.startsWith('<div class="guide-answer">')) {
    throw new Error(`${file}: the article opens with its <div class="guide-answer">`);
  }
  guideFaq(page, lang);
  body = withAppLinks(body, lang, file);
  body = withPdf(body, page, lang);
  /* On a phone the rail's offer is hidden, so the same line follows the short
     answer there instead: the first screen of an article is where most
     readers decide, and the next offer is otherwise far down the page. */
  const s = tr[lang].strings;
  const strip = `\n<p class="guide-inline-app">${esc(s.guide_app)} `
    + `<a href="${APP_STORE}" target="_blank" rel="noopener">${esc(s.guide_cta)} <span aria-hidden="true">→</span></a></p>`;
  const answerEnd = body.indexOf('\n</div>') + '\n</div>'.length;
  body = body.slice(0, answerEnd) + strip + body.slice(answerEnd);

  /* The rail's contents, read off the article's own h2s. */
  const sections = [...body.matchAll(/<h2 id="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)];
  if (!sections.length || sections.length !== (body.match(/<h2\b/g) || []).length) {
    throw new Error(`${file}: every <h2> needs an id — the table of contents is built from them`);
  }
  const toc = `<ul class="faq-topics">\n${sections.map(([, id, text]) =>
    `                    <li><a href="#${id}">${text.replace(/<[^>]+>/g, '').trim()}</a></li>`).join('\n')}\n                </ul>`;

  const { modified } = guideDates(page, lang);
  const shown = new Intl.DateTimeFormat(tagOf(lang), { dateStyle: 'long', timeZone: 'UTC' })
    .format(new Date(`${modified}T00:00:00Z`));
  const updated = `<p class="guide-updated">${esc(tr[lang].strings.guide_updated)} `
    + `<time datetime="${modified}">${shown}</time></p>`;

  let html = fill(GUIDE_LAYOUT, 'head', `${head}\n            ${updated}`, GUIDE_LAYOUT_FILE);
  html = fill(html, 'toc', toc, GUIDE_LAYOUT_FILE);
  html = fill(html, 'body', body, GUIDE_LAYOUT_FILE);
  return fill(html, 'more', guideCards(lang, page, 'h3'), GUIDE_LAYOUT_FILE);
}

/* ── assembly, every page in every language ───────────────────────────────── */

const source = fs.readFileSync('index.html', 'utf8');
const bodies = Object.fromEntries(PAGES.filter((p) => p !== HOME && !p.guide)
  .map((p) => [p.id, fs.readFileSync(path.join('_pages', `${p.id}.html`), 'utf8')]));
/* The FAQ page's questions in the order it shows them, for its structured data. */
const FAQ_NUMS = [...bodies.faq.matchAll(/data-i18n="faq_q(\d+)"/g)].map((m) => Number(m[1]));

/* The <main> a page is set in, still in English apart from a guide's article. */
function mainFor(page, lang) {
  if (page.guide) return guideMain(page, lang);
  if (page === GUIDES_INDEX) return fill(bodies[page.id], 'cards', guideCards(lang, null, 'h2'), '_pages/guides.html');
  return bodies[page.id];
}

const report = Object.fromEntries(LANGS.map((l) => [l, []]));
const links = [];
let written = 0;

/* What a page says, for its lastmod: the title, the description and the
   text and links of its <main>. The shell's styles and scripts are left out,
   so a change to the bar or the CSS does not tell Google that every page has
   new content. */
const contentHash = new Map();
function pageHash(html) {
  const title = (html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  const main = html.slice(html.indexOf(MAIN_OPEN), html.indexOf(MAIN_CLOSE));
  const text = main.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '')
    .replace(/<a\b[^>]*href="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return createHash('sha256').update(`${title}\n${desc}\n${text}`).digest('hex').slice(0, 16);
}

for (const page of PAGES) {
  if (has(page, 'en')) {
    const checked = checkEnglish(forLang(page === HOME ? source : mainFor(page, 'en'), 'en'), page.id);
    report.en.push(`${page.id} ${checked} checked`);
  }

  for (const lang of langsOf(page)) {
    let html = navFor(page === HOME ? source : withMain(source, mainFor(page, lang)), page);
    if (page !== HOME) html = forLang(html, lang);

    if (lang !== 'en') {
      const r = translateBody(html, tr[lang].strings, lang);
      const a = translateAttrs(r.html, tr[lang].strings, lang);
      html = a.html;
      report[lang].push(`${page.id} ${r.count}+${a.count}`);
    }

    html = localizeLinks(html, lang);
    /* The app's screens are shot in each language: /screenshots/en/ is the English set,
       and stands in for a language whose own aren't there yet. */
    if (lang !== 'en') html = html.replace(new RegExp(`/screenshots/(?:en|${lang})/([\\w.-]+)`, 'g'), (m, file) => screenOf(lang, file));
    html = html.replace(/<html lang="[^"]*">/, `<html lang="${tagOf(lang)}">`);
    html = replaceRegion(html, 'head', renderHead(lang, page));
    html = replaceRegion(html, 'switcher', renderSwitcher(lang, page));
    html = replaceRegion(html, 'fonts', ownCss[lang] ? `${fontCss}\n${ownCss[lang]}` : fontCss, 'css');
    if (NO_SPACES.includes(lang)) html = breakShortTexts(html, lang);
    if (lang === 'da') html = holdNumbers(html);
    /* The calculator's script picks the plural; without it, fourteen takes the last form. */
    html = html.replace(/(<span class="calc-plural" data-forms="(?:[^"]*\|)?([^"|]+)"[^>]*>)days(?=<)/g, '$1$2');

    /* English home is index.html itself, written back with its regions. */
    const out = path.join(lang === 'en' ? '.' : lang, page.path, 'index.html');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, html);
    for (const [, href] of html.matchAll(/\bhref="(\/(?!\/)[^"#?]*)/g)) links.push([pathFor(lang, page), href]);
    contentHash.set(urlFor(lang, page), pageHash(html));
    written++;
  }
}

/* Every link to a page of this site has to land on one. The guides are
   well over a hundred hand-written files, and a link with a typo in it would otherwise
   ship as a 404 that nobody sees. */
const broken = links.filter(([, href]) => !fs.existsSync(
  path.join('.', decodeURI(href), href.endsWith('/') ? 'index.html' : '')));
if (broken.length) {
  throw new Error(`links to nothing:\n${[...new Set(broken.map(([from, to]) => `  ${from} → ${to}`))].join('\n')}`);
}

/* ── sitemap ──────────────────────────────────────────────────────────────── */

/* A guide changes with its article, and with the shell and layout around it. */
/* i18n/lastmod.json keeps, for every URL, the hash of what the page said and
   the day that last changed. A page whose content hash moves is dated today;
   any other keeps its date. A URL seen for the first time starts from git:
   the date its sources were last committed. Commit the file with the build. */
const LASTMOD_FILE = 'i18n/lastmod.json';
const lastmodLog = fs.existsSync(LASTMOD_FILE) ? JSON.parse(fs.readFileSync(LASTMOD_FILE, 'utf8')) : {};
const gitLastmod = (page, lang) => (page.guide
  ? latest(siteChanged, changed(GUIDE_LAYOUT_FILE), changed(`"${guideFile(page, lang)}"`))
  : siteChanged);
function lastmodFor(page, lang) {
  const url = urlFor(lang, page);
  const hash = contentHash.get(url);
  const seen = lastmodLog[url];
  if (!seen) lastmodLog[url] = { hash, date: gitLastmod(page, lang) };
  else if (seen.hash !== hash) lastmodLog[url] = { hash, date: TODAY };
  return lastmodLog[url].date;
}
const altFor = (page) => [
  ...langsOf(page).map((l) => `    <xhtml:link rel="alternate" hreflang="${tagOf(l)}" href="${urlFor(l, page)}"/>`),
  ...(has(page, 'en') ? [`    <xhtml:link rel="alternate" hreflang="x-default" href="${urlFor('en', page)}"/>`] : []),
].join('\n');

const entries = PAGES.flatMap((page) => langsOf(page).map((l) => `  <url>
    <loc>${urlFor(l, page)}</loc>
${altFor(page)}
    <lastmod>${lastmodFor(page, l)}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>${page === HOME ? '1.0' : '0.8'}</priority>
  </url>`)).join('\n');

fs.writeFileSync(LASTMOD_FILE, JSON.stringify(Object.fromEntries(Object.entries(lastmodLog).sort()), null, 2) + '\n');
fs.writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries}
  <url>
    <loc>${ORIGIN}/privacy/</loc>
    <lastmod>${siteChanged}</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.3</priority>
  </url>
</urlset>
`);

/* ── llms.txt ─────────────────────────────────────────────────────────────────

   The llmstxt.org summary an AI assistant can read in one request: what the
   app is, what it costs, and every guide with the line that says what it
   answers. Built from the same strings as the pages, so it cannot drift. */
{
  const en = tr.en;
  const line = (page, title, desc) => `- [${title}](${urlFor('en', page)}): ${desc}`;
  const guides = guidesIn('en')
    .map((p) => line(p, en.seo[`${p.id}Title`], en.seo[`${p.id}Description`]));
  const facts = FAQ_NUMS.map((i) => `- **${en.strings[`faq_q${i}`]}** ${en.strings[`faq_a${i}`]}`);
  const others = LANGS.filter((l) => l !== 'en')
    .map((l) => `- ${LANG_LABELS[l]}: ${urlFor(l)} (guides: ${urlFor(l, GUIDES_INDEX)})`);
  fs.writeFileSync('llms.txt', `# GoBag+

> GoBag+ is an iPhone and iPad app for emergency preparedness: it builds a go bag (bug-out bag, 72-hour kit) in nine categories, tracks a home reserve of water, food and medicine sized to the household, warns before items expire, keeps emergency contacts one tap away offline and stores document copies in a Face ID vault. Made by GreDami. Download: ${APP_STORE}

The site also publishes free, sourced guides to emergency preparedness — checklists and how-tos based on official guidance (Ready.gov, the American Red Cross, Germany's BBK, Brazil's Defesa Civil, Japan's Cabinet Office, Sweden's MCF, Norway's DSB, Denmark's kriseinformation.dk, Finland's Suomi.fi, Poland's gov.pl, the Netherlands' Denk vooruit, Belgium's Crisiscentrum, Turkey's AFAD, Taiwan's National Fire Agency and other national civil-protection agencies) — in seventeen languages, with Portuguese written separately for Portugal and for Brazil.

## App

- [Home](${urlFor('en')}): ${en.seo.description}
- [Pricing](${urlFor('en', PAGES.find((p) => p.id === 'pricing'))}): ${en.seo.pricingDescription}
- [FAQ](${urlFor('en', PAGES.find((p) => p.id === 'faq'))}): ${en.seo.faqDescription}
- [Supply calculator](${urlFor('en', PAGES.find((p) => p.id === 'calculator'))}): ${en.seo.calculatorDescription}
- [App Store](${APP_STORE}): GoBag+ on the App Store

## Guides

- [All guides](${urlFor('en', GUIDES_INDEX)}): ${en.seo.guidesDescription}
${guides.join('\n')}

## Facts about the app

${facts.join('\n')}

## Other languages

${others.join('\n')}
`);
}

/* The privacy page is not generated, but it carries blocks that must be
   byte-identical to the main page: the @font-face rules, the script that clears
   what Google Analytics left, and the footer with its CSS. Copy them across on
   every build — a fix applied to one and not the other is exactly the drift
   this prevents (the footer had already lost two links and 8px off each icon
   by the time it joined this list). The footer goes across in English, the
   language the privacy page is written in. */
const priv = 'privacy/index.html';
let privHtml = fs.readFileSync(priv, 'utf8');
privHtml = replaceRegion(privHtml, 'fonts', fontCss, 'css');
for (const region of ['gacleanup', 'footercss']) {
  privHtml = replaceRegion(privHtml, region, extractRegion(source, region), 'css');
}
privHtml = replaceRegion(privHtml, 'footer', extractRegion(source, 'footer', 'html'));
/* The copied CSS reads the main page's tokens, and the privacy page declares
   its own, shorter set. A token it lacks fails silently: a button
   once drew as white text on nothing there. Fail the build instead. */
for (const region of ['footercss']) {
  for (const [, token] of extractRegion(source, region).matchAll(/var\((--[\w-]+)/g)) {
    if (!new RegExp(`^\\s*${token}\\s*:`, 'm').test(privHtml)) {
      throw new Error(`${priv}: the copied ${region} block uses ${token}, which the page never declares`);
    }
  }
}
fs.writeFileSync(priv, privHtml);

console.log(LANGS.map((l) => `${l}: ${report[l].join(' · ')}`).join('\n'));
console.log(`fonts: ${(fontCss.match(/@font-face/g) || []).length} faces inlined into ${written + 1} pages`);
console.log(`sitemap.xml: ${PAGES.reduce((n, p) => n + langsOf(p).length, 1)} URLs`);
if (ogMissing.size) console.log(`og pictures missing, site picture used instead: ${[...ogMissing].join(', ')} (npm run assets)`);
if (pdfMissing.size) console.log(`checklist PDFs missing, no download link: ${[...pdfMissing].join(', ')} (npm run assets)`);
if (pdfStale.size) console.log(`checklist PDFs older than their guide: ${[...pdfStale].join(', ')} (npm run assets)`);
