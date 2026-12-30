# GoBag+ site

Static site for <https://gobagplus.com>, served from Cloudflare Workers: a push to `main` deploys it (see `wrangler.jsonc`).

## Pages and languages

Home, pricing, FAQ, the supply calculator and the guides — an index and seventeen to
nineteen articles — in seventeen languages, Brazil's Portuguese (`pt-br`) and Portugal's (`pt`) apart. Each language is its
own URL, with the copy already in the HTML — no runtime translation. That is
what lets Google index and rank them all separately; before, they shared
one URL and only English was ever indexed.

```
/            /pricing/        /faq/          /guides/      /guides/<slug>/      en
/fr/         /fr/pricing/     /fr/faq/       /fr/guides/   /fr/guides/<slug>/   … and de es it pt-br pt ru ja sv no da fi pl nl tr zh-hant
```

You edit, by hand, in English:

- `index.html` — the **shell** every page is cut from (head, styles, bar,
  footer, scripts) *and* the home page's own content.
- `_pages/pricing.html`, `_pages/faq.html` — only the `<main>` of each other
  page. The build drops it into the shell in place of the home page's, so a
  style, the bar or a script exists once and reaches every page. The
  underscore keeps these sources off the published site.

Everything else — `pricing/`, `faq/`, `guides/` and the sixteen language directories — is
generated and overwritten on every build. Never edit it.

Links between pages are written in English form (`/pricing/`, `/#features`,
`/`) and the build rewrites them per language (`/fr/pricing/`). In the bar,
Features is an anchor on the home page and becomes `/#features`
elsewhere; the key for the page being shown is lit and gets
`aria-current="page"`.

## Changing copy

1. Edit the English text in `index.html` or `_pages/*.html`.
2. Edit the matching key in `i18n/translations.json` — for the other sixteen, and
   for English too: the English block feeds the titles and the structured
   data, so the build fails if it says something different from the page.
   Elements are paired to keys by their `data-i18n` / `data-i18n-html`
   attribute; `data-i18n-html` values may contain markup, `data-i18n` may not.
   A bare `&` in a `data-i18n-html` value ships straight into the page, so
   write `&amp;`.
3. Titles, meta descriptions and keywords live under each language's `seo`
   block in the same file — `title`/`description` for the home page,
   `pricingTitle`/`pricingDescription` and `faqTitle`/`faqDescription` for the
   others. Keep titles under ~60 characters and descriptions between 120 and
   160 so Google does not truncate them.
4. Run the build and commit everything it touched.

Attributes are translated too, through `data-i18n-attr`:

```html
<button aria-label="Next" data-i18n-attr="aria-label:nav_next">
<img alt="…" data-i18n-attr="alt:hero_img_alt">
```

It takes `attribute:key` pairs separated by spaces, and an element may carry
`data-i18n` and `data-i18n-attr` at once. The attribute has to already exist on
the element — the build refuses rather than inventing one, so a typo cannot
silently ship an element with no accessible name. **The value written in
`index.html` is the English**, exactly as element content is; the build only
rewrites the other six. Proper nouns are left alone on purpose: the footer's
`aria-label="YouTube"` carries no `data-i18n-attr`.

```sh
npm run build
```

The build also rewrites the `<!-- i18n:head -->` and `<!-- i18n:switcher -->`
regions of `index.html` itself, so English can never drift out of sync with the
rest. It regenerates `sitemap.xml` too, with every page in every language.

The FAQ page's structured data (`FAQPage`) is built from the questions in
`_pages/faq.html`, in their order — add a question there, with its
`faq_qN`/`faq_aN` strings, and it is in the markup too. Answers are plain text:
the accordion's reveal rebuilds an answer from its text, so a link belongs
outside the answer, as the "in detail" link under the plans group is.

## The home hero's two seasons

The home page hero, and the page head of every other page (pricing, FAQ, the
guides index and each guide), change with the visitor's own date:

- **1 May – 30 September**: the wildfire picture, `img/hero-gobag-{620,900,1239}.{webp,jpg}`
- **1 October – 30 April**: the tornado and flood picture, `img/hero-storm-{620,900,1239}.{webp,jpg}`

A script in the head adds `season-fire` to `<html>` in the fire months. The CSS
hangs the ground colour and blurred backdrop of `.hero` and `.page-head` off
that class. The picture itself is written in its storm version inside a
`<noscript>`, followed by `<script>gobagSeasonArt();</script>` (defined in the
head), which writes it out with the right season's files. Only one season is
ever downloaded, and without JavaScript the storm picture shows. A new page
head has to follow the same pattern (see `_pages/pricing.html`). Both pictures
must stay 1239 × 1269, because the CSS crops assume that shape. All page heads share one crop, set in the `.page-head-art img` rules. The
home alts are `hero_img_alt` (fire) and `hero_img_alt_storm`; the page heads'
picture is decorative (`alt=""`).

## Guides

The articles people find the site through from search: a go bag checklist,
how much water and food to store, which documents to copy, and so on. They
are long-form, so unlike the rest of the site they are **not** translated a
key per paragraph. Each language has the whole article in its own file:

```
_guides/_layout.html          the <main> every guide is set in (English, data-i18n)
_guides/<lang>/<slug>.html    one article, written whole in that language
```

That is what lets each language be written for its readers rather than
translated from the American page: the German guides cite the BBK's ten days
and 2 litres, the French ones the government's *Tous responsables* kit, the
Russian ones the MChS.

A guide file is in two parts, split at its `guide:body` comment: above it
the `<h1>` and the `.page-head-lead` that go in the band at the top, below it
the article. Every `<h2>` carries an `id` — the rail's table of contents is
built from them, and the build fails on one without. Links to other pages are
written in English form (`/guides/<slug>/`, `/pricing/`) and rewritten per
language; a link to a page that does not exist fails the build. Plain `<ul>`
lists get bullets, `<ul class="checklist">` gets boxes to tick (and prints
that way), and `.guide-note.is-app` is the "In GoBag+" box. Anything the
article says the app does has to match what the FAQ says — expiry alerts and
the widget are Premium.

Every guide has the same parts, and the build fails on a guide without them:

- **A short answer first.** The article opens with
  `<div class="guide-answer">`: a label and two or three sentences that answer
  the title's question outright. It is what a search snippet or an AI answer
  quotes, so it carries the article's key figures. On a phone the build puts
  the app line (`guide_app` + `guide_cta`) right after it, since the rail's
  offer is hidden there.
- **Questions at the foot.** `<h2 id="faq">` followed by
  `<div class="guide-faq">` of `<h3>` question / one `<p>` answer pairs, at
  least three. The page's `FAQPage` structured data is built from them, so
  the markup is exactly what the reader sees.
- **At least one "In GoBag+" box** (`.guide-note.is-app`). The build adds the
  App Store button to every one of them; do not write the link by hand.
- **Sources** in `<ul class="guide-sources">`. They become the `citation`
  list of the `Article` markup, which also names the app (`mentions`).
- App screens go in `<figure class="guide-shot">` with an `<img>` from
  `/screenshots/` and a caption (see the GoBag+ guide).

Under each guide the cards show the next six guides in `GUIDES` order,
wrapping round, so every guide is linked from the same number of others; the
index shows all of them.

The build also writes `llms.txt` at the root, the llmstxt.org summary an AI
assistant can read in one request: what the app is, every guide with its
description, and the FAQ's answers.

After a push has been published, `npm run indexnow` tells Bing and the other
IndexNow engines which URLs changed (`-- --since YYYY-MM-DD` for only the
recent ones). The key is the `<32 hex>.txt` file at the root; keep it there.

The band's "Updated" date and the `Article` structured data come from git:
the date the file was first committed and last changed (today while it is
uncommitted).

The sitemap's `lastmod` comes from `i18n/lastmod.json`, which the build keeps:
for every URL, a hash of what the page says (title, description, the text and
links of its `<main>`) and the day that last changed. A change to the shell's
styles or scripts moves no hash, so it no longer dates all 140 pages today.
A new URL starts from its git date. Commit the file with the build.

## Prices

The prices on `/pricing/` follow the App Store: change them in App Store
Connect only. Every day `.github/workflows/prices.yml` runs `npm run prices`
(tools/prices.mjs), which reads the app's public App Store page for each
language, and rebuilds and publishes the site if a price changed. The
per-person example and "Pays for itself in…" are worked out from the prices.

If the page cannot be read or a price looks wrong, the run fails, the site keeps
its prices and GitHub sends an e-mail. The usual cause would be a purchase
renamed in App Store Connect (the names are in `STORES`) or a new App Store
layout. To run it at once: Actions → App Store prices → Run workflow.

## Supply calculator

`/supply-calculator/` (`_pages/calculator.html`) works out water, food and
gear for a household and a number of days. It is a page like pricing, with
its words in `calc_*` strings; the script at its foot does the arithmetic with
the rates the guides use (Ready.gov's gallon with hygiene, 2 L for drinking
and cooking, 2,000 / 1,400 kcal). English leads with gallons, the others with
the 2-litre minimum; the German page opens on BBK's ten days, the Finnish
one counts Suomi.fi's 3 litres and opens on three days, the Polish one counts
gov.pl's 3 litres and opens on three days, as the Dutch one does, the Turkish one
counts AFAD's 2 litres (4 with hygiene) and opens on three days, and the Chinese one
counts the fire agency's 3 litres in 2-litre bottles and opens on a week. Units that take
a plural carry their forms in `calc_days_forms` (`день|дня|дней` in Russian,
one form per plural category). The bar lights Guides on it, and its
structured data is a `WebApplication` plus the `FAQPage` of its three
questions.

## PDF checklists and share pictures

`npm run assets` (tools/assets.mjs) draws what only a browser can:

- `img/og/<lang>/<slug>.jpg`: the picture each guide and the calculator show
  when shared and in their `og:image` / `Article` markup, with the page's own
  headline in its own language.
- `checklists/<lang>/<slug>.pdf`: every guide with a "Print this checklist"
  button, printed through the site's print stylesheet. The build adds a
  "Download the PDF" button beside the print one once the file exists.
  `checklists/manifest.json` records the source each PDF was printed from;
  the build lists the PDFs older than their guide.

It reads the built pages and needs Playwright with Chromium (not a
dependency): `npm run build && npm run assets && npm run build`. After
editing a guide, redo its files with `ONLY=<slug> npm run assets`; a whole
language with `LANG_ONLY=pt-br npm run assets`. Until a
page has its picture, it falls back to `screenshots/og.jpg` and the build says
so.

Titles and meta descriptions are `seo.<id>Title` / `seo.<id>Description` in
`i18n/translations.json`, as for any page; `guide_<id>_title` and
`guide_<id>_desc` are the card in the guides index and under every other
guide. To add a guide, add `{ id, slug }` to `GUIDES` in
`tools/build-i18n.mjs`, write `_guides/<lang>/<slug>.html` for all seventeen
languages, add those four strings to every language, and build. The slug is
the same in every language, as `/fr/pricing/` is.

A guide that only makes sense in some countries takes `only: ['pt-br']` or
`not: ['pt-br']` in `GUIDES`: Brazil has floods and landslides
(`flood-landslide-checklist`) where the others have the winter storm, Norway has both,
and Japan has `earthquake-preparedness-checklist` besides. Turkey has the
earthquake one too, and `first: ['tr']` puts it at the head of the Turkish list. The build
then leaves it out of the other languages' index, cards, `hreflang` and
sitemap, and the language switcher on it leads to their guides index.

The directory is `pt-br`, while `<html lang>`, `hreflang` and dates say
`pt-BR` (`tagOf` in the build). `/pt/` keeps plain `pt`, for Portugal and the
countries that write as it does. The Brazilian guides are written for Brazil
(Defesa Civil, 190/192/193/199, Brazilian sources), not translated: a change in
the English ones is carried over by hand.

## Japanese

The Japanese guides are written for Japan too, from Japanese official sources
(the Prime Minister's Office, the ministries, the fire and weather agencies):
3 litres of water a day, a week of supplies, 119/110/171, warning levels 1 to 5.
No native reader has checked them yet.

- **Fonts.** Japanese letters come from the reader's device; `i18n/ja.css`
  (inlined into `/ja/` only) sets the font list and smaller headlines.
- **Line breaks.** Japanese has no spaces, so the build puts a `<wbr>` between
  phrases in headings and short texts (`JA_SHORT`, `jaPhrases` in
  `tools/build-i18n.mjs`). Write the text without them. If a word is cut in two,
  add its first half to `jaGlued`.
- **Calculator.** `data-only="ja"` and `data-not="ja"` keep a part of a page for
  some languages: Japan counts water in 2-litre bottles and adds portable
  toilets and gas canisters.
- **Prices** are in yen, without decimals. `STORES` in `tools/prices.mjs` knows
  both the English purchase names the Japanese App Store shows today and the
  Japanese ones, for when they are added in App Store Connect.

## Swedish

The Swedish guides are written for Sweden, from Swedish official sources (MCF,
Krisinformation.se, Livsmedelsverket, Energimyndigheten, SMHI, Trafikverket,
1177, Röda Korset, Svenska Blå Stjärnan): a week of supplies, 3–5 litres of
water a day, 112/113 13, Radio Sweden's P4. No native reader has checked them
yet, and like the app they never speak of war: many of the official pages do.

- **Words.** The go bag is `krisväska`, the household supplies `förråd`, the
  emergency contacts `nödkontakter` (« SOS » would read as SOS Alarm, which
  answers 112).
- **Calculator.** Starts on one week and 3 litres a person a day, with its own
  list of sources (`data-only="sv"`).
- **Prices** are in kronor (`299 kr`), exact only in Sweden's time zone.
  `STORES` knows the English purchase names the Swedish App Store shows today
  and the Swedish ones, for when they are added in App Store Connect.
- **Screens.** Until the app is photographed in Swedish, `/sv/` shows the
  English set. Add `screenshots/sv/` and the build picks it up (`screensOf`).

## Norwegian

The folder and the key are `no`, the tag is `nb` (`TAGS` in the build), and a
browser that asks for `nb`, `nn` or `no` is offered the page.

The guides are written for Norway from Norwegian official sources, DSB first:
20 litres of water per person and food for a week, 110/112/113, yellow, orange
and red danger warnings, iodine tablets at home only and only when the
authorities say so. No guide says that a go bag should hold them. No native
reader has checked the texts yet.

- **Calculator.** Its own water block (`data-only="no"`), DSB's 20 litres a week
  per person, and it opens on one week.
- **Prices** are in kroner, "299 kr" where the App Store writes "299,00 kr".
  `STORES` knows the English purchase names and the Norwegian ones, `GoBag+
  Årlig` and `Livstid`.
- **Screenshots.** `/no/` shows the English ones until `screenshots/no/` exists.

## Danish

The Danish guides are written for Denmark, from Danish official sources
(kriseinformation.dk and its booklet "Forberedt på kriser", the food, weather and
emergency agencies): 3 litres of water a day, three days of supplies, 1-1-2 and
1-1-4, S!RENEN, DMI's three warning categories. No native reader has checked
them yet.

- **Words.** The go bag is *nødtaske*, Household Supplies *hjemmeberedskab* (the
  authorities' word), the reader *du*, quotes “…”, no space before %.
- **Numbers.** `holdNumbers` in `tools/build-i18n.mjs` keeps 1-1-2 and 10-15 on
  one line. Write them with plain hyphens.
- **Calculator.** Counts 3 litres a day and opens on three days (`data-only="da"`).
- **Prices** are in kroner. `STORES` in `tools/prices.mjs` knows both the English
  purchase names the Danish App Store shows today and the Danish ones.
- **Screenshots.** Until there are Danish ones, the pages show the English set
  (`screensOf`).

## Finnish

The Finnish guides are written for Finland, from Finnish sources (Suomi.fi,
72tuntia.fi, Martat, the Red Cross, the weather institute, Liikenneturva):
3 litres of water a day, three days at least, one number (112), iodine tablets
at home only and only when the authorities say so. No native reader has checked
them yet.

- **Words.** Go bag *hätäreppu*, home supplies *kotivara*, document vault
  *asiakirjaholvi*, emergency contacts *hätäyhteystiedot*, the same as in the app.
- **Typing.** Quotes are ”…” on both sides, times 14.32, prices 24,99 €, a space
  before %.
- **The 72 tuntia advice** is due to be renewed in February 2027: check the
  figures in the guides and the calculator again then.

## Polish

The Polish guides are written for Poland, from Polish sources: the government's
« Poradnik bezpieczeństwa » on gov.pl, the Government Centre for Security (RCB),
IMGW for the weather warnings, the city of Warsaw for household quantities, EFSA
for food in a power cut. 3 litres of water a day at least, three days at least,
112. No iodine tablets: they are not on the Polish lists. No native reader has
checked them yet.

- **Words.** Go bag *plecak ewakuacyjny*, home supplies *zapasy domowe*, document
  vault *sejf na dokumenty*, emergency contacts *kontakty alarmowe*, rescue
  services *służby ratownicze*, the same as in the app. The reader is *ty*.
- **Typing.** Quotes are „…”, times 14:32, prices 24,99 zł. One-letter words
  (a, i, o, u, w, z) and numbers with their unit are held to the next word by a
  no-break space, so none is left alone at the end of a line.
- **Siri** speaks no Polish, so no page promises it: `kfeat6_siri` is empty and the
  row on the home page hides itself.
- **Calculator.** Counts 3 to 5 litres a day and opens on three days
  (`data-only="pl"`).
- **Prices** are in złoty. `STORES` in `tools/prices.mjs` knows both the English
  purchase names the Polish App Store shows today and the Polish ones.
- **Screenshots.** Until there are Polish ones, the pages show the English set
  (`screensOf`).

## Dutch

One version for the Netherlands and Belgium. The guides are written from both countries'
official sources (Denk vooruit, Rijksoverheid, the Voedingscentrum, the Crisiscentrum,
nucleairrisico.be, the Red Cross): 3 litres of water a day and three days at least. Where
the two differ, the text names the country: iodine tablets (at home only, and only when the
authorities say so), 101 for the Belgian police, how much cash. No native reader has
checked them yet, and they never speak of war.

- **Words.** Go bag *noodrugzak*, home supplies *noodvoorraad*, the kit as a whole
  *noodpakket* (the word people search for), document vault *documentenkluis*, emergency
  contacts *noodcontacten*, the same as in the app. Never *vluchttas*: that is the bag for
  the maternity ward.
- **Typing.** The reader is *je*; quotes ‘…’ with a straight apostrophe inside words
  (*foto's*); times 14.30 uur; prices `€ 24,99`, the sign first.
- **Calculator.** Counts 3 litres a day and opens on three days (`data-only="nl"`).
- **Prices** are the Dutch store's. `STORES` knows the English purchase names it shows today
  and the Dutch ones, `GoBag+ per jaar` and `GoBag+ voor altijd`.
- **Screens.** Until the app is photographed in Dutch, `/nl/` shows the English set.

## Turkish

The Turkish guides are written for Turkey, the earthquake first, from Turkish
sources (AFAD and its provinces, HASUDER, Hacettepe University, the weather and
road authorities, DASK): the first 72 hours, 2 litres of water a day or 4 with
hygiene, 7 days of medicine, a check every six months, one number (112). Where no
Turkish figure was found (food in a fridge without power, first aid kit amounts)
the guide says whose it is. No native reader has checked them yet.

- **Words.** Go bag *afet çantası* (people also say *deprem çantası*), home
  supplies *ev stoğu*, document vault *belge kasası*, emergency contacts *acil
  durum kişileri*, the same as in the app. The reader is *siz*.
- **Typing.** The percent sign comes first (%50), the noun stays singular after a
  number (3 gün), prices are ₺1.499,99, times 14.30. An ending on a name takes ’
  (AFAD’ın); GoBag+ takes none (GoBag+ uygulaması).
- **İ and i, I and ı** are two letters. `lang="tr"` makes the capitals of
  `text-transform` right for Turkish and wrong for English words (WİDGET): keep
  those out of the labels set in capitals.
- **Prices** are in lira, with the sign first (`₺` in `tools/prices.mjs`).

## Traditional Chinese

`/zh-hant/` is written for Taiwan and offered in Hong Kong too: `hreflang` is
`zh-Hant`, and a browser that asks for Simplified characters is not offered it.
The guides come from Taiwanese sources (the National Fire Agency, NCDR, the
Central Weather Administration, the Water Resources Agency): 3 litres a day,
three days at least, 119 and 110, the typhoon and the earthquake guides and no
winter storm. No native reader has checked them yet.

- **Words.** Go bag *緊急避難包* (short: *避難包*), home supplies *居家儲備*,
  document vault *文件保險箱*, emergency contacts *緊急聯絡人*, the same as in
  the app. The reader is *你*.
- **Typing.** Full-width punctuation, quotes 「」, no space between Chinese and
  Latin letters or digits, prices NT$790.
- **Line breaks.** `zhPhrases` puts a `<wbr>` between the words of headings and
  short texts, as for Japanese; `ZH_WHOLE` lists the words it must not cut, and
  `i18n/zh-hant.css` holds the fonts and the rest.
- **1991**, the message line, is named by its number only: its website did not
  answer when the guides were written (December 2026).
- Never quote the Defence Ministry's household guide: it speaks of war.

## Adding a page

1. Write its `<main>` as `_pages/<id>.html`, opening on a `.page-head` band
   like the other two.
2. Add `{ id, path, key, crumb }` to `PAGES` in `tools/build-i18n.mjs`, and a
   key in the bar (and the drawer) whose `href` is the page's path.
3. Add `<id>Title` and `<id>Description` to every language's `seo` block, and
   the page's strings to every `strings` block, then build.

## Fonts

Self-hosted in `fonts/`, not linked from Google. A `<link>` to
fonts.googleapis.com hands the visitor's IP to Google before the consent banner
has been answered — the same leak the analytics gate closes, and the one
LG München I ruled on (3 O 17493/20). Self-hosting also drops two DNS + TLS
round trips before first paint.

```sh
node tools/fetch-fonts.mjs   # re-download woff2 + regenerate fonts/fonts.css
npm run build                # inline it into all 22 pages
```

`fonts/fonts.css` is generated — edit `FAMILIES` in `tools/fetch-fonts.mjs`
instead. Only latin, latin-ext, cyrillic and cyrillic-ext are fetched, and each
face keeps its `unicode-range`, so a German visitor never downloads Cyrillic.

The display face is **Alumni Sans**, not Big Shoulders Display: Big Shoulders
ships no Cyrillic subset, so the Russian headline silently fell back to Inter
and looked nothing like the other six. Alumni Sans is the condensed face that
keeps weight 900 *and* covers Cyrillic.

## Adding a language

Add it to `LANGS`, `LANG_CODES` and `LANG_LABELS` in `tools/build-i18n.mjs`,
add a full block (`seo` + all the strings of the English one) to `i18n/translations.json`, then
build. The build fails loudly on any missing string rather than shipping a
half-translated page.
