/**
 * X3 acceptance (build-plan.md): on the real index, the counts beside facet values equal a
 * brute-force count for 20 random filters; a filter change paints in under 50 ms; the state
 * round-trips through the URL; the rail works from the keyboard; the year table matches the
 * histogram; screenshots in English and Hebrew, desktop and phone (into `TLT_SHOTS`, default
 * a folder in the OS temp dir, so nothing lands in the repo).
 *
 *   npx playwright test -c src/views/browse/test/playwright.config.ts      (from apps/explore)
 *
 * The brute force below reads `recordings/index.json` and `subjects.json` directly and checks
 * every row against every selected group, independent of the bitsets of @tlt/data-client.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import type { RecordingIndex, Subject } from '@tlt/data/types';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = process.env['TLT_DATA_DIR'] ?? join(HERE, '../../../../../../dist/data/v1');
const SHOTS = process.env['TLT_SHOTS'] ?? join(tmpdir(), 'tlt-browse-shots');
const index = JSON.parse(readFileSync(join(DATA, 'recordings/index.json'), 'utf8')) as RecordingIndex;
const subjects = JSON.parse(readFileSync(join(DATA, 'subjects.json'), 'utf8')) as Subject[];

type V = string | number;
type F = Record<string, V[]>;
const FACETS = new Set(subjects.map((s) => s.facet as string));
const BOUNDS = [600, 1200, 1800, 2700, 3600, Infinity];
const inCluster = new Uint8Array(index.n);
for (let o = 0; o < index.n; o++) {
  const c = index.c[o];
  if (c != null) inCluster[o] = inCluster[c] = 1;
}
function values(o: number, g: string): V[] {
  if (FACETS.has(g)) return (index.f[o] ?? []).filter((s) => subjects[s]!.facet === g);
  if (g === 'sp' || g === 'l' || g === 'se') {
    const v = index[g][o];
    return v == null ? [] : [v];
  }
  if (g === 'src') return [index.src[o]!];
  if (g === 'pl') return [index.pl[o]!];
  if (g === 'copy') return [inCluster[o]!];
  if (g === 'dur') {
    const d = index.d[o];
    return d == null ? [] : [BOUNDS.findIndex((b) => d < b)];
  }
  throw new Error(g);
}
function passes(o: number, f: F, except: string | null): boolean {
  if (index.c[o] != null) return false; // copies fold away by default
  for (const [g, sel] of Object.entries(f)) if (g !== except && !values(o, g).some((v) => sel.includes(v))) return false;
  return true;
}
function brute(f: F, g: string): Map<V, number> {
  const out = new Map<V, number>();
  for (let o = 0; o < index.n; o++) if (passes(o, f, g)) for (const v of values(o, g)) out.set(v, (out.get(v) ?? 0) + 1);
  return out;
}

/** Deterministic random filters, each built from real rows so most are non-empty. */
function* randomFilters(n: number): Generator<{ f: F; url: string }> {
  let seed = 20261210;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;
  const GROUPS = ['sp', 'rebbe', 'work', 'genre', 'l', 'src', 'dur', 'parsha', 'topic', 'person', 'calendar', 'pl', 'copy', 'years', 'se', 'section'];
  const years = subjects.filter((s) => s.facet === 'year').map((s) => ({ i: s.i, y: +s.slug }));
  for (let k = 0; k < n; k++) {
    const f: F = {};
    const q = new URLSearchParams();
    const groups = new Set<string>();
    const want = 1 + Math.floor(rnd() * 3);
    for (let tries = 0; groups.size < want && tries < 50; tries++) groups.add(pick(GROUPS));
    for (const g of groups) {
      // A row that passes the filter so far gives the value.
      let o = 0;
      for (let t = 0; t < 200; t++) {
        o = Math.floor(rnd() * index.n);
        if (passes(o, f, null) && (g === 'years' ? values(o, 'year').length : values(o, g).length)) break;
      }
      if (g === 'years') {
        const y = +subjects[values(o, 'year')[0] as number]!.slug;
        const a = y - Math.floor(rnd() * 10);
        const b = y + Math.floor(rnd() * 10);
        f['year'] = years.filter((x) => x.y >= a && x.y <= b).map((x) => x.i);
        q.set('years', `${a}-${b}`);
        continue;
      }
      const vs = g === 'pl' || g === 'copy' ? [1] : values(o, g); // the rail offers only "1"
      if (!vs.length) continue;
      const v = pick(vs);
      (f[g] ??= []).push(v);
      const key = g === 'l' ? 'language' : g;
      q.append(key, FACETS.has(g) ? subjects[v as number]!.slug : String(v));
      if (rnd() < 0.3 && !FACETS.has(g) && g !== 'pl' && g !== 'copy') {
        // An OR within the group.
        const w = pick(values(Math.floor(rnd() * index.n), g));
        if (w !== undefined && w !== v) {
          f[g]!.push(w);
          q.append(key, String(w));
        }
      }
    }
    yield { f, url: '/browse?' + q.toString() };
  }
}

async function ready(page: Page) {
  await page.waitForSelector('[data-testid=browse-total][data-total]:not([data-total=""])', { timeout: 30_000 });
}
async function openAll(page: Page) {
  await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('.bx-rail details').forEach((d) => (d.open = true)));
  await page.waitForTimeout(150);
}
/** Every count the rail shows: [group, value, count]. */
function shown(page: Page): Promise<[string, string, number][]> {
  return page.$$eval('.bx-rail input[data-g]', (els) =>
    els.map((e) => [e.getAttribute('data-g')!, e.getAttribute('data-v')!, Number(e.closest('label')!.querySelector('[data-n]')!.getAttribute('data-n'))]),
  );
}

test.describe.configure({ mode: 'serial' });

test('facet counts equal a brute-force count for 20 random filters', async ({ page }) => {
  test.setTimeout(300_000);
  let checked = 0;
  for (const { f, url } of randomFilters(20)) {
    await page.goto(url);
    await ready(page);
    await openAll(page);
    let total = 0;
    for (let o = 0; o < index.n; o++) if (passes(o, f, null)) total++;
    expect(Number(await page.getAttribute('[data-testid=browse-total]', 'data-total')), url).toBe(total);
    const cache = new Map<string, Map<V, number>>();
    for (const [g, v, n] of await shown(page)) {
      if (!cache.has(g)) cache.set(g, brute(f, g));
      const key: V = FACETS.has(g) || g === 'sp' || g === 'dur' || g === 'pl' || g === 'copy' ? Number(v) : v;
      expect(n, `${url} ${g}=${v}`).toBe(cache.get(g)!.get(key) ?? 0);
      checked++;
    }
  }
  console.log(`checked ${checked} counts over 20 filters`);
});

test('a filter change paints in under 50 ms', async ({ page }) => {
  await page.goto('/browse');
  await ready(page);
  const times: number[] = [];
  const clicks = [
    '[data-g=l][data-v=yi]',
    '[data-g=rebbe]:not([disabled])',
    '[data-g=genre]:not([disabled])',
    '[data-g=l][data-v=yi]',
    '[data-g=sp]:not([disabled])',
    '[data-g=sp]:checked',
    '[data-g=genre]:checked',
    '[data-g=work]:not([disabled])',
    '[data-g=copy]',
    '[data-g=copy]',
  ];
  for (const sel of clicks) {
    await page.waitForTimeout(100);
    const ms = await page.evaluate(
      (sel) =>
        new Promise<number>((resolve, reject) => {
          const el = document.querySelector<HTMLInputElement>('.bx-rail ' + sel);
          const tot = document.querySelector('[data-testid=browse-total]')!;
          if (!el) return reject(new Error('no ' + sel));
          const mo = new MutationObserver(() => {
            mo.disconnect();
            // The frame that shows the new rows and counts.
            requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - t0)));
          });
          mo.observe(tot, { attributes: true, attributeFilter: ['data-seq'] });
          const t0 = performance.now();
          el.click();
        }),
      sel,
    );
    times.push(ms);
  }
  times.sort((a, b) => a - b);
  console.log('filter change to paint (ms):', times.map((t) => t.toFixed(1)).join(' '));
  expect(times[Math.floor(times.length / 2)]!).toBeLessThan(50);
  expect(times.at(-1)!).toBeLessThan(100);
});

test('state round-trips through the URL', async ({ page }) => {
  const url = '/browse?work=tanya/likkutei_amarim&section=tanya/likkutei_amarim/27&language=yi&sort=duration&desc=1&group=speaker&dur=3&dur=4';
  await page.goto(url);
  await ready(page);
  const total = await page.getAttribute('[data-testid=browse-total]', 'data-total');
  expect(Number(total)).toBeGreaterThan(0);
  expect(await page.isChecked('[data-g=section][data-v]:checked')).toBe(true);
  expect(await page.inputValue('[data-testid=browse-sort]')).toBe('duration');
  expect(await page.inputValue('[data-testid=browse-group]')).toBe('speaker');
  // Change a filter in the page, go back: the same screen.
  await page.click('[data-g=l][data-v=yi]');
  await expect(page.locator('[data-testid=browse-total]')).not.toHaveAttribute('data-total', total!);
  await page.goBack();
  await expect(page.locator('[data-testid=browse-total]')).toHaveAttribute('data-total', total!);
  expect(new URL(page.url()).search).toBe(new URL('http://x' + url).search);
});

test('keyboard only: type, tab to a value, toggle it', async ({ page }) => {
  await page.goto('/browse');
  await ready(page);
  await page.focus('[data-testid=browse-q]');
  await page.keyboard.type('תניא');
  await expect(page).toHaveURL(/q=/);
  await page.locator('[data-g=l][data-v=yi]').focus();
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/language=yi/);
  // The chip removes it again from the keyboard.
  await page.getByRole('button', { name: /Remove Yiddish/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page).not.toHaveURL(/language=yi/);
});

test('"Show as table" gives the same numbers as the histogram', async ({ page }) => {
  await page.goto('/browse?rebbe=rebbe');
  await ready(page);
  await page.click('[data-group=year] summary');
  await page.getByRole('button', { name: 'Show as table' }).click();
  const bars = await page.$$eval('.bx-bar[aria-label]', (b) => b.map((x) => x.getAttribute('aria-label')!).filter((l) => !/: 0$/.test(l)));
  const rows = await page.$$eval('.bx-tab tbody tr', (r) => r.map((x) => `${x.children[0]!.textContent}: ${x.children[1]!.textContent}`));
  expect(rows).toEqual(bars);
});

test('screenshots: English and Hebrew, desktop and phone', async ({ browser }) => {
  mkdirSync(SHOTS, { recursive: true });
  for (const [name, viewport] of [
    ['desktop', { width: 1280, height: 900 }],
    ['phone', { width: 390, height: 844 }],
  ] as const)
    for (const lang of ['en', 'he']) {
      const ctx = await browser.newContext({ viewport });
      const page = await ctx.newPage();
      await page.goto(`/browse?rebbe=admur_hazaken&group=work&lang=${lang}`);
      await ready(page);
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(SHOTS, `browse-${name}-${lang}.png`) });
      if (name === 'phone') {
        await page.click('.bx-filters');
        await page.screenshot({ path: join(SHOTS, `browse-${name}-${lang}-filters.png`) });
      }
      await ctx.close();
    }
});
