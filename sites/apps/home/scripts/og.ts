/**
 * Renders static/og.jpg (1200 × 630), the Open Graph picture (JPEG, to stay well under the repo's 256 KB file rule), with the preinstalled
 * Chromium. Run once by hand when the design changes; the build copies the PNG.
 *   tsx scripts/og.ts [--chromium <path>]  (default: $CHROME_PATH, else the preinstalled /opt/pw-browsers Chromium)
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { fontFiles } from '@tlt/ui/node';
import { HOME_ROOT } from '../src/build';

const faces = fontFiles()
  .map((f) => `@font-face{font-family:"${f.family}";font-weight:300 900;src:url(data:font/woff2;base64,${readFileSync(f.from).toString('base64')}) format("woff2");unicode-range:${f.range}}`)
  .join('');
const mark = readFileSync(join(HOME_ROOT, 'static/favicon.svg'), 'utf8');
const html = `<!doctype html><html><head><style>${faces}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;overflow:hidden;font-family:Rubik,sans-serif;color:#16191f;position:relative;
background:radial-gradient(900px 520px at 100% 0%,rgba(31,95,214,.20),transparent 70%),radial-gradient(700px 420px at 0% 100%,rgba(240,180,40,.20),transparent 72%),#fff}
.w{position:absolute;right:-150px;top:-40px;width:720px;color:#1f5fd6;opacity:.28}
.in{position:absolute;left:80px;top:72px;right:80px}
.b{display:flex;align-items:center;gap:18px;font-weight:600;font-size:30px}
.b svg{width:56px;height:56px}
h1{font-family:"Frank Ruhl Libre",serif;font-weight:500;font-size:92px;line-height:1.02;letter-spacing:-.02em;margin-top:70px;max-width:820px}
.he{font-family:"Frank Ruhl Libre",serif;font-size:46px;margin-top:26px;color:#555c68;direction:rtl;text-align:left}
</style></head><body>
<svg class="w" viewBox="0 0 400 400"><circle cx="200" cy="200" r="190" fill="none" stroke="currentColor" stroke-width=".75"/><circle cx="200" cy="200" r="168" fill="none" stroke="currentColor" stroke-width="16" stroke-dasharray="1.2 1.67"/><circle cx="200" cy="200" r="140" fill="none" stroke="currentColor" stroke-width=".75" stroke-dasharray="2 6"/><rect x="197" y="16" width="6" height="40" rx="3" fill="#e0a21b"/></svg>
<div class="in"><div class="b">${mark}Chassidus Shiurim Archive</div>
<h1>Every shiur in Chassidus, in one place.</h1><p class="he">ארכיון שיעורי חסידות</p></div></body></html>`;

const i = process.argv.indexOf('--chromium');
const browser = await chromium.launch({ executablePath: (i > 0 ? process.argv[i + 1] : undefined) ?? (process.env['CHROME_PATH'] ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'), args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(HOME_ROOT, 'static/og.jpg'), type: 'jpeg', quality: 86 });
await browser.close();
console.log('wrote static/og.jpg');
