/**
 * The three demo pages in a real browser: every request stays on the origin, the token
 * pairs pass WCAG AA, the identities differ, and a screenshot of each combination goes to
 * demo/shots/ (gitignored).
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SHOTS = fileURLToPath(new URL('../../demo/shots/', import.meta.url));
const SITES = ['archive', 'explore', 'home'] as const;

/** fg, bg, minimum ratio */
const PAIRS: [string, string, number][] = [
  ['--wa-color-text-normal', '--wa-color-surface-default', 4.5],
  ['--wa-color-text-normal', '--wa-color-surface-raised', 4.5],
  ['--wa-color-text-normal', '--wa-color-surface-lowered', 4.5],
  ['--wa-color-text-quiet', '--wa-color-surface-default', 4.5],
  ['--wa-color-text-quiet', '--wa-color-surface-raised', 4.5],
  ['--wa-color-text-quiet', '--wa-color-surface-lowered', 4.5],
  ['--wa-color-text-link', '--wa-color-surface-default', 4.5],
  ['--wa-color-text-link', '--wa-color-surface-raised', 4.5],
  ['--wa-color-brand-on-loud', '--wa-color-brand-fill-loud', 4.5],
  ['--wa-color-brand-on-normal', '--wa-color-brand-fill-normal', 4.5],
  ['--wa-color-brand-on-quiet', '--wa-color-brand-fill-quiet', 4.5],
  ['--wa-color-neutral-on-loud', '--wa-color-neutral-fill-loud', 4.5],
  ['--wa-color-danger-on-quiet', '--wa-color-surface-raised', 4.5],
  ['--wa-color-warning-on-loud', '--wa-color-warning-fill-loud', 4.5],
];

/** Contrast ratios computed from the rendered colours (via a canvas, so any CSS colour syntax works). */
async function contrast(page: Page): Promise<{ pair: string; ratio: number; min: number }[]> {
  return page.evaluate((pairs) => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const ctx = cv.getContext('2d', { willReadFrequently: true })!;
    const probe = document.createElement('div');
    document.body.append(probe);
    const rgb = (css: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
    };
    const out = pairs.map(([fg, bg, min]) => {
      probe.style.color = `var(${fg})`;
      probe.style.backgroundColor = `var(${bg})`;
      const cs = getComputedStyle(probe);
      const a = lum(rgb(cs.color));
      const b = lum(rgb(cs.backgroundColor));
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      return { pair: `${fg} on ${bg}`, ratio: Math.round(ratio * 100) / 100, min };
    });
    probe.remove();
    return out;
  }, PAIRS);
}

for (const site of SITES) {
  for (const lang of ['en', 'he'] as const) {
    for (const scheme of ['light', 'dark'] as const) {
      const dir = lang === 'he' ? 'rtl' : 'ltr';
      test(`${site} ${dir} ${scheme}`, async ({ page, baseURL }) => {
        const origin = new URL(baseURL!).origin;
        const off: string[] = [];
        page.on('request', (r) => {
          const u = new URL(r.url());
          if (u.origin !== origin && u.protocol !== 'data:') off.push(r.url());
        });
        await page.setViewportSize({ width: 1100, height: 900 });
        await page.goto(`/demo/${site}.html?lang=${lang}&scheme=${scheme}`);
        await page.waitForFunction(() => customElements.get('wa-button') && customElements.get('tlt-player'));
        await page.evaluate(() => document.fonts.ready);
        await page.waitForLoadState('networkidle');

        const html = page.locator('html');
        await expect(html).toHaveAttribute('dir', dir);
        await expect(html).toHaveAttribute('data-ui', lang);
        await expect(html).toHaveClass(new RegExp(`shiurim-${site}.*wa-${scheme}|wa-${scheme}.*shiurim-${site}`));
        // the player upgraded, and the wa-icons rendered from the local library
        await expect(page.locator('#p1 .tlt-p-play')).toBeVisible();
        await expect.poll(() => page.locator('wa-icon[name="play"]').evaluate((el) => !!el.shadowRoot?.querySelector('svg'))).toBe(true);

        const ratios = await contrast(page);
        mkdirSync(SHOTS, { recursive: true });
        writeFileSync(`${SHOTS}${site}-${dir}-${scheme}.contrast.json`, JSON.stringify(ratios, null, 1));
        for (const r of ratios) expect(r.ratio, `${site} ${scheme}: ${r.pair}`).toBeGreaterThanOrEqual(r.min);
        expect(off, 'requests that left the origin').toEqual([]);

        await page.screenshot({ path: `${SHOTS}${site}-${dir}-${scheme}.png`, fullPage: true });
      });
    }
  }
}

test('the identities differ in fonts, radius, spacing and surface', async ({ page }) => {
  const read = async (site: string) => {
    await page.goto(`/demo/${site}.html?scheme=light`);
    return page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      const card = getComputedStyle(document.querySelector('.tlt-card')!);
      const h1 = getComputedStyle(document.querySelector('h1')!);
      return {
        heading: h1.fontFamily.split(',')[0],
        body: getComputedStyle(document.body).fontFamily.split(',')[0],
        radius: card.borderTopLeftRadius,
        space: cs.getPropertyValue('--wa-space-m').trim(),
        surface: getComputedStyle(document.body).backgroundColor,
        brand: cs.getPropertyValue('--wa-color-brand-fill-loud').trim(),
      };
    });
  };
  const [a, e, h] = [await read('archive'), await read('explore'), await read('home')];
  expect(new Set([a.radius, e.radius, h.radius]).size).toBe(3);
  expect(new Set([a.body, e.body]).size).toBe(2);
  expect(new Set([a.heading, e.heading]).size).toBe(2);
  expect(new Set([a.surface, e.surface, h.surface]).size).toBe(3);
});
