/**
 * Draws the files a browser has to make, which the build cannot:
 *
 *   img/og/<lang>/<slug>.jpg     the picture a shared guide (or the
 *                                calculator) shows in Messages, WhatsApp,
 *                                Facebook, Pinterest and search results:
 *                                1200 × 630, the page's own headline on the
 *                                storm picture, in the page's language
 *   checklists/<lang>/<slug>.pdf the printable checklist: each guide that has
 *                                a "Print this checklist" button, printed
 *                                through the site's own print stylesheet
 *   checklists/manifest.json     a hash of each guide's source when its PDF was
 *                                printed, so the build can say which are stale
 *
 * It reads the built pages, so run it after `npm run build`, then build again:
 * the build links the PDFs and points og:image at the pictures only once they
 * exist. Needs Playwright with Chromium; it is not a dependency of the site:
 *
 *   npm i --no-save playwright && npx playwright install chromium
 *   npm run build && npm run assets && npm run build
 *
 * ONLY=<slug> redoes one page in every language, LANG_ONLY=<lang> every page in
 * one language. PDF=0 or OG=0 skips a kind.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import crypto from 'crypto';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');

const LANGS = ['en', 'fr', 'de', 'es', 'it', 'pt-br', 'pt', 'ru', 'ja', 'sv', 'no', 'da', 'fi', 'pl', 'nl', 'tr', 'zh-hant'];
const prefix = (lang) => (lang === 'en' ? '' : `${lang}/`);
/* Not every guide is written in every language (see `only` and `not` in
   build-i18n.mjs): a guide is drawn in the languages that have its file. */
const guides = [...new Set(LANGS.flatMap((l) => fs.readdirSync(`_guides/${l}`))
  .filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)))];
const pages = [
  ...guides.map((slug) => ({ slug, dir: `guides/${slug}`, src: (l) => `_guides/${l}/${slug}.html` })),
  { slug: 'supply-calculator', dir: 'supply-calculator', src: null },
].filter((p) => !process.env.ONLY || p.slug === process.env.ONLY);

/* A static server over the working tree: the pages load /fonts and /img by
   absolute path, which file:// cannot resolve. */
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let file = path.join('.', decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (file.endsWith('/') || !path.extname(file)) file = path.join(file, 'index.html');
  fs.readFile(file, (err, body) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  });
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const origin = `http://127.0.0.1:${server.address().port}`;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* The headline as the page sets it: its span is the line in green. */
function headOf(html) {
  const h1 = html.match(/<section class="page-head">[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/);
  const label = html.match(/<p class="page-head-label">(?:<a[^>]*>)?([^<]*)/);
  if (!h1) throw new Error('no page-head h1');
  const clean = h1[1].replace(/<br\s*\/?>/g, ' ').replace(/<(?!\/?span\b|wbr\b)[^>]+>/g, '').trim();
  return { h1: clean, label: label ? label[1].trim() : '' };
}

/* Japanese and Chinese letters are square and come from the machine's own font; a line
   breaks only at the <wbr>s the build puts between phrases. */
const JA_OG = `h1 { font-family: 'Inter', 'Hiragino Sans', 'Noto Sans JP', sans-serif; font-size: 78px; line-height: 1.28;
    letter-spacing: 0; word-break: keep-all; }
  .copy { gap: 22px; } .label { font-family: 'Hiragino Sans', 'Noto Sans JP', sans-serif; letter-spacing: 2px; }`;

function ogPage({ h1, label }, lang) {
  const text = h1.replace(/<[^>]+>/g, '');
  const size = text.length > 44 ? 74 : text.length > 30 ? 86 : 100;
  return `<!doctype html><html lang="${lang === 'zh-hant' ? 'zh-Hant' : lang}"><head><meta charset="utf-8">
<link rel="stylesheet" href="/fonts/fonts.css">
<style>
  * { margin: 0; box-sizing: border-box; }
  body { width: 1200px; height: 630px; overflow: hidden; background: #0f1519; color: #fff;
    font-family: 'Inter', system-ui, sans-serif; position: relative; }
  .photo { position: absolute; top: 0; right: 0; bottom: 0; width: 700px;
    background: url(/img/hero-storm-1239.jpg) 50% 34% / cover no-repeat; }
  .shade { position: absolute; inset: 0;
    background: linear-gradient(90deg, #0f1519 0%, #0f1519 44%, rgba(15,21,25,0.82) 60%, rgba(15,21,25,0.15) 100%); }
  .copy { position: absolute; left: 72px; top: 0; bottom: 0; width: 680px;
    display: flex; flex-direction: column; justify-content: center; gap: 26px; }
  .brand { display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 800; letter-spacing: -0.3px; }
  .brand img { width: 52px; height: 52px; border-radius: 12px; }
  .label { font: 600 19px 'IBM Plex Mono', ui-monospace, monospace; letter-spacing: 4px; text-transform: uppercase;
    color: #79d9a0; display: flex; align-items: center; gap: 14px; }
  .label::before { content: ''; width: 34px; height: 2px; background: currentColor; }
  h1 { font-family: 'Alumni Sans', sans-serif; font-weight: 900; font-size: ${size}px; line-height: 0.98;
    letter-spacing: -0.5px; text-wrap: balance; }
  h1 span { color: #79d9a0; }
  .foot { font-size: 24px; color: rgba(255,255,255,0.78); }
  ${lang === 'ja' ? JA_OG : lang === 'zh-hant' ? JA_OG.replaceAll("'Hiragino Sans', 'Noto Sans JP'", "'PingFang TC', 'Noto Sans TC'") : ''}
</style></head><body>
  <div class="photo"></div><div class="shade"></div>
  <div class="copy">
    <div class="brand"><img src="/img/logo-64.png" alt="">GoBag+</div>
    ${label ? `<div class="label">${esc(label)}</div>` : ''}
    <h1>${h1}</h1>
    <div class="foot">gobagplus.com</div>
  </div>
</body></html>`;
}

const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 16);
const MANIFEST = 'checklists/manifest.json';
const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
/* No cookie banner or language offer in the pictures or the PDFs. */
await ctx.addInitScript(() => {
  try { localStorage.setItem('gobag_lang_offer', 'dismissed'); localStorage.setItem('gobag_consent', 'denied'); } catch (e) {}
});
const tab = await ctx.newPage();
let og = 0;
let pdf = 0;

for (const p of pages) {
  for (const lang of LANGS) {
    if (process.env.LANG_ONLY && lang !== process.env.LANG_ONLY) continue;
    if (p.src && !fs.existsSync(p.src(lang))) continue;
    const built = path.join(prefix(lang), p.dir, 'index.html');
    const html = fs.readFileSync(built, 'utf8');

    if (process.env.OG !== '0') {
      const out = `img/og/${lang}/${p.slug}.jpg`;
      fs.mkdirSync(path.dirname(out), { recursive: true });
      await tab.route('**/__og', (r) => r.fulfill({ contentType: 'text/html', body: ogPage(headOf(html), lang) }));
      await tab.goto(`${origin}/__og`, { waitUntil: 'networkidle' });
      await tab.evaluate(() => document.fonts.ready);
      await tab.screenshot({ path: out, type: 'jpeg', quality: 82 });
      await tab.unroute('**/__og');
      og++;
    }

    if (process.env.PDF !== '0' && p.src && /class="[^"]*guide-print/.test(fs.readFileSync(p.src(lang), 'utf8'))) {
      const out = `checklists/${lang}/${p.slug}.pdf`;
      fs.mkdirSync(path.dirname(out), { recursive: true });
      await tab.goto(`${origin}/${prefix(lang)}${p.dir}/`, { waitUntil: 'networkidle' });
      await tab.emulateMedia({ media: 'print' });
      await tab.evaluate(() => document.fonts.ready);
      await tab.pdf({
        path: out,
        format: 'A4',
        margin: { top: '16mm', bottom: '18mm', left: '16mm', right: '16mm' },
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: `<div style="width:100%;font:8px Helvetica,Arial,sans-serif;color:#666;padding:0 16mm;display:flex;justify-content:space-between"><span>GoBag+ · gobagplus.com/${prefix(lang)}${p.dir}/</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
        printBackground: false,
      });
      await tab.emulateMedia({ media: 'screen' });
      manifest[`${lang}/${p.slug}`] = hash(p.src(lang));
      pdf++;
    }
  }
  console.log(`assets: ${p.slug}`);
}

if (pdf) fs.writeFileSync(MANIFEST, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 2) + '\n');
await browser.close();
server.close();
console.log(`assets: ${og} pictures, ${pdf} PDFs`);
