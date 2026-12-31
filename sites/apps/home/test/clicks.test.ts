/** Every link of the home page takes the click made on it: the hero's glow once lay over the band under it. */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { afterAll, expect, it } from 'vitest';
import { buildHome, SITES_ROOT } from '../src/build';

const FIX = join(SITES_ROOT, 'packages/data/fixtures');
const out = mkdtempSync(join(tmpdir(), 'tlt-home-clicks-'));
afterAll(() => rmSync(out, { recursive: true, force: true }));
const TYPES: Record<string, string> = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

it('has nothing over a link, wide and on a phone, in both languages', async () => {
  await buildHome({ data: join(FIX, 'v1'), registry: join(FIX, 'mini/sites.json'), out, config: join(SITES_ROOT, 'config/site.json'), wrangler: null });
  const browser = await chromium.launch(process.env['TLT_CHROMIUM'] ? { executablePath: process.env['TLT_CHROMIUM'] } : {});
  try {
    for (const width of [1366, 390]) {
      for (const lang of ['en', 'he']) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await page.route('**/*', (r) => {
          const p = new URL(r.request().url()).pathname;
          const file = join(out, p === '/' ? 'index.html' : p);
          return existsSync(file) ? r.fulfill({ body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' }) : r.fulfill({ status: 404 });
        });
        await page.goto(`http://home.test/?lang=${lang}`);
        const { seen, covered } = await page.evaluate(() => {
          const links = [...document.querySelectorAll<HTMLAnchorElement>('main a[href]')].filter((a) => a.offsetParent);
          const under = links.filter((a) => {
            a.scrollIntoView({ block: 'center', behavior: 'instant' });
            const r = a.getClientRects()[0]!;
            return !a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
          });
          return { seen: links.filter((a) => a.closest('.ask')).length, covered: under.map((a) => a.textContent) };
        });
        expect(seen).toBe(3);
        expect(covered).toEqual([]);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}, 60_000);
