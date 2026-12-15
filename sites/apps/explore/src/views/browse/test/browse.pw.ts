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
 * every row against every selected group, independent of the bitsets of @tlt/data-client. Like
 * the default view it skips copies (`c`) and teacher-file duplicates (`dup`).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type Page } from '@playwright/test';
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
  // Browse lists only counted rows by default, as the engine's `canonical` group does: cluster
  // copies fold away, and so do teacher-file duplicates (`dup`), which no headline total counts.
  if (index.c[o] != null || index.dup?.[o]) return false;
  for (const [g, sel] of Object.entries(f)) if (g !== except && !values(o, g).some((v) => sel.includes(v))) return false;
  return true;
}
/** A zichronos piece (index `pc`) is left out where its full recording is listed too: for a value, where the full recording passes and has it. */
const pieceOf = (o: number): number | null => index.pc?.[o] ?? null;
function brute(f: F, g: string): Map<V, number> {
  const out = new Map<V, number>();
  for (let o = 0; o < index.n; o++) {
    if (!passes(o, f, g)) continue;
    const full = pieceOf(o);
    const fv = full !== null && passes(full, f, g) ? values(full, g) : [];
    for (const v of values(o, g)) if (!fv.includes(v)) out.set(v, (out.get(v) ?? 0) + 1);
  }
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
    for (let o = 0; o < index.n; o++) if (passes(o, f, null) && !(pieceOf(o) !== null && passes(pieceOf(o)!, f, null))) total++;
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

// ---- the dock and the floating button (controls reachable from anywhere in a long list) ----

const DESKTOP = { width: 1280, height: 900 };
const PHONE = { width: 390, height: 844 };
const dock = (page: Page) => page.getByTestId('browse-dock');
async function open(browser: Browser, viewport: { width: number; height: number }, url: string): Promise<{ page: Page; close: () => Promise<void> }> {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  await page.goto(url);
  await ready(page);
  await page.waitForTimeout(200);
  return { page, close: () => ctx.close() };
}
/** Scrolls (instantly, as a script) so that row `n` of the list is near the top of the screen. */
async function toRow(page: Page, n: number) {
  await page.evaluate((n) => {
    const l = document.querySelector('[data-testid=browse-rows]')!;
    window.scrollTo({ top: l.getBoundingClientRect().top + window.scrollY + n * 60 - 200, behavior: 'instant' });
  }, n);
  await page.waitForTimeout(700); // past the quiet window of the programmatic scroll
}
/** The list's top in page coordinates (must not move when the dock pins). */
const listTop = (page: Page) => page.evaluate(() => document.querySelector('[data-testid=browse-rows]')!.getBoundingClientRect().top + window.scrollY);
/** Records every value the dock's data-dock takes from now on. */
async function watchDock(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { dockLog: string[] };
    w.dockLog = [];
    const el = document.querySelector('[data-testid=browse-dock]')!;
    new MutationObserver(() => w.dockLog.push(el.getAttribute('data-dock')!)).observe(el, { attributes: true, attributeFilter: ['data-dock'] });
  });
}
const dockLog = (page: Page) => page.evaluate(() => (window as unknown as { dockLog: string[] }).dockLog);

test('dock: at the top nothing changes, in English and Hebrew', async ({ browser }) => {
  for (const viewport of [DESKTOP, PHONE])
    for (const lang of ['en', 'he']) {
      const { page, close } = await open(browser, viewport, `/browse?language=yi&lang=${lang}`);
      await expect(dock(page)).toHaveAttribute('data-dock', 'off');
      await expect(page.getByTestId('browse-fab')).toHaveCount(0);
      await expect(page.getByTestId('browse-top')).toBeHidden();
      expect(await dock(page).evaluate((e) => getComputedStyle(e).position)).toBe('static');
      await close();
    }
});

test('dock, desktop: pinned once its slot scrolls away, and stays pinned', async ({ browser }) => {
  for (const lang of ['en', 'he']) {
    const { page, close } = await open(browser, DESKTOP, `/browse?lang=${lang}`);
    const before = await listTop(page);
    await toRow(page, 500);
    await expect(dock(page)).toHaveAttribute('data-dock', 'in');
    expect(Math.abs((await listTop(page)) - before)).toBeLessThan(1); // no layout shift
    await page.mouse.move(800, 600);
    await page.mouse.wheel(0, 1500);
    await page.waitForTimeout(500);
    await expect(dock(page)).toHaveAttribute('data-dock', 'in');
    const q = page.getByTestId('browse-q');
    await expect(q).toBeInViewport();
    await q.click();
    await expect(q).toBeFocused();
    await expect(page.locator('#bx-rail')).toBeInViewport();
    await expect(page.getByTestId('browse-fab')).toHaveCount(0);
    // The rail sits below the dock.
    const [d, r] = await Promise.all([dock(page).boundingBox(), page.locator('#bx-rail').boundingBox()]);
    expect(r!.y).toBeGreaterThanOrEqual(d!.y + d!.height - 1);
    await close();
  }
});

test('dock, desktop: Top goes to the top and focuses the search', async ({ browser }) => {
  const { page, close } = await open(browser, DESKTOP, '/browse');
  await toRow(page, 500);
  await page.getByTestId('browse-top').click();
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 3000 }).toBe(0);
  await expect(page.getByTestId('browse-q')).toBeFocused();
  await expect(dock(page)).toHaveAttribute('data-dock', 'off');
  await close();
});

test('dock, phone: a scroll up reveals it, a scroll down hides it; the floating button clears the player', async ({ browser }) => {
  for (const lang of ['en', 'he']) {
    const { page, close } = await open(browser, PHONE, `/browse?lang=${lang}`);
    await page.getByTestId('queue-all').click(); // the player bar appears
    await expect(page.locator('.xp-bar')).toBeVisible();
    const before = await listTop(page);
    await toRow(page, 500);
    const fab = page.getByTestId('browse-fab');
    await expect(fab).toBeVisible();
    await expect(dock(page)).not.toHaveAttribute('data-dock', 'in');
    const [f, b] = await Promise.all([fab.boundingBox(), page.locator('.xp-bar .tlt-p').boundingBox()]);
    expect(f!.y + f!.height).toBeLessThanOrEqual(b!.y);
    await page.mouse.move(195, 450);
    await page.mouse.wheel(0, -100);
    await expect(dock(page)).toHaveAttribute('data-dock', 'in', { timeout: 400 });
    await expect(page.getByTestId('browse-q')).toBeInViewport();
    await expect(page.locator('.bx-filters')).toBeInViewport();
    expect(Math.abs((await listTop(page)) - before)).toBeLessThan(1);
    await page.mouse.wheel(0, 200);
    await expect(dock(page)).toHaveAttribute('data-dock', /out|off/);
    await close();
  }
});

test('dock, phone: the floating button opens Filters; Escape closes and returns focus', async ({ browser }) => {
  const { page, close } = await open(browser, PHONE, '/browse');
  await toRow(page, 500);
  const fab = page.getByTestId('browse-fab');
  await fab.click();
  await expect(fab).toHaveAttribute('aria-expanded', 'true');
  const menu = page.getByTestId('browse-fab-menu');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(fab).toBeFocused();
  await fab.click();
  await menu.getByRole('button', { name: 'Filters' }).click();
  await expect(page.locator('#bx-rail.open')).toBeVisible();
  await expect(fab).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#bx-rail.open')).toHaveCount(0);
  await expect(page.getByTestId('browse-fab')).toBeFocused();
  // Search reveals the dock and focuses the box.
  await page.getByTestId('browse-fab').click();
  await menu.getByRole('button', { name: 'Search' }).click();
  await expect(dock(page)).toHaveAttribute('data-dock', 'in');
  await expect(page.getByTestId('browse-q')).toBeFocused();
  await close();
});

test('dock, phone: stays while the search has focus', async ({ browser }) => {
  const { page, close } = await open(browser, PHONE, '/browse');
  await toRow(page, 60);
  await page.mouse.move(195, 450);
  await page.mouse.wheel(0, -100);
  await expect(dock(page)).toHaveAttribute('data-dock', 'in');
  await page.getByTestId('browse-q').focus();
  await page.keyboard.type('תניא');
  await expect(page).toHaveURL(/q=/);
  await page.waitForTimeout(300);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(400);
  await expect(dock(page)).toHaveAttribute('data-dock', 'in');
  await close();
});

test('dock, phone: a filter change that moves the page does not reveal it', async ({ browser }) => {
  // A speaker with a few dozen rows: the page shrinks and the browser scrolls up on its own.
  const counts = new Map<number, number>();
  for (let o = 0; o < index.n; o++) if (index.c[o] == null && index.sp[o] != null) counts.set(index.sp[o]!, (counts.get(index.sp[o]!) ?? 0) + 1);
  const sp = [...counts].find(([, n]) => n >= 30 && n <= 60)![0];
  const { page, close } = await open(browser, PHONE, '/browse');
  await toRow(page, 500);
  await watchDock(page);
  await page.evaluate((sp) => {
    history.pushState(null, '', `/browse?sp=${sp}`);
    dispatchEvent(new PopStateEvent('popstate'));
  }, sp);
  await expect(page.getByTestId('browse-total')).toHaveAttribute('data-total', String(counts.get(sp)));
  await page.waitForTimeout(600);
  expect(await dockLog(page)).not.toContain('in');
  await close();
});

// ---- grouping: an outline of the groups, each showing only its rows -------------------------

const entries = (page: Page) => page.getByTestId('browse-outline-entry');
const listHeight = (page: Page) => page.getByTestId('browse-rows').evaluate((e) => e.getBoundingClientRect().height);
async function scrollToItem(page: Page, at: number): Promise<void> {
  await page.getByTestId('browse-rows').evaluate((e, at) => scrollTo(0, e.getBoundingClientRect().top + scrollY + at * 60 - 200), at);
  await page.locator(`.bx-it[data-at="${at}"]`).waitFor();
}
/**
 * Every item of the (virtual) list, read by scrolling through it: its kind and how many
 * recordings it stands for (a row 1, a closed series or set of parts its data-n, a heading 0).
 */
async function listed(page: Page): Promise<{ at: number; kind: string; n: number; nest: boolean }[]> {
  const total = Math.round((await listHeight(page)) / 60);
  const seen = new Map<number, { at: number; kind: string; n: number; nest: boolean }>();
  for (let at = 0; at < total; at += 5) {
    await scrollToItem(page, at);
    await expect(page.locator('.bx-it .bx-ph')).toHaveCount(0);
    const got = await page.locator('.bx-it[data-at]').evaluateAll((els) =>
      els.map((e) => {
        const at = Number(e.getAttribute('data-at'));
        // Inside an opened series (indented under it).
        const nest = !!e.querySelector(':scope > .bx-nest');
        const f = e.querySelector('[data-testid="browse-series"], [data-testid="browse-fold"]');
        if (f) return { at, nest, kind: f.getAttribute('data-testid') === 'browse-series' ? 'series' : 'fold', n: f.classList.contains('open') ? 0 : Number(f.getAttribute('data-n')) };
        if (e.querySelector('.bx-gh')) return { at, nest, kind: 'heading', n: 0 };
        if (e.querySelector('.bx-ph')) return { at, nest, kind: 'placeholder', n: NaN };
        return { at, nest, kind: 'row', n: 1 };
      }),
    );
    for (const x of got) if (x.kind !== 'placeholder') seen.set(x.at, x);
  }
  expect(seen.size, 'every item of the list was drawn').toBe(total);
  return [...seen.values()].sort((a, b) => a.at - b.at);
}

test('grouped: an outline of the groups; an entry shows exactly its count', async ({ browser }) => {
  const { page, close } = await open(browser, DESKTOP, '/browse?group=speaker');
  await expect(page.getByTestId('browse-outline')).toBeVisible();
  const ns = (await entries(page).evaluateAll((es) => es.map((e) => Number(e.getAttribute('data-n'))))) as number[];
  expect(ns.length).toBeGreaterThan(1);
  expect(ns).toEqual([...ns].sort((a, b) => b - a));
  expect(Math.min(...ns)).toBeGreaterThanOrEqual(10);
  // Speakers with under 10 rows, and rows with no speaker (no filter selects them), are below
  // the outline: here over 400, so the small ones are a second outline and the rest is paged.
  await expect(page.getByTestId('browse-smaller')).toBeAttached();
  await expect(page.getByTestId('browse-paged')).toBeVisible();
  expect(await page.getByTestId('browse-rows').evaluate((e) => e.getBoundingClientRect().height)).toBeLessThanOrEqual(201 * 60);
  await expect(page.getByTestId('browse-page')).toContainText('Page 1 of');
  // An entry opens exactly its rows.
  const second = entries(page).nth(1);
  const n = await second.getAttribute('data-n');
  await second.click();
  await expect(page).toHaveURL(/[?&]sp=\d+/);
  await expect(page.getByTestId('browse-total')).toHaveAttribute('data-total', n!);
  await expect(page.getByTestId('browse-outline')).toHaveCount(0);
  await expect(page.getByTestId('browse-group-pick')).not.toHaveValue('');
  // What the list draws accounts for exactly n recordings: a row is one, a collapsed series
  // (Series order) or a folded set of parts counts its own rows, a heading none.
  const drawn = await listed(page);
  expect(drawn.reduce((a, x) => a + x.n, 0)).toBe(Number(n));
  // A collapsed series opens to exactly the rows it counts.
  const sec = drawn.find((x) => x.kind === 'series');
  if (sec) {
    const before = await listHeight(page);
    await scrollToItem(page, sec.at);
    await page.locator(`.bx-it[data-at="${sec.at}"] [data-testid="browse-series"] .bx-fold-btn`).click();
    await expect.poll(() => listHeight(page)).toBeGreaterThan(before);
    const open = await listed(page);
    expect(open.reduce((a, x) => a + x.n, 0)).toBe(Number(n));
    let inside = 0;
    for (let i = open.findIndex((x) => x.at === sec.at) + 1; i < open.length && open[i]!.nest; i++) inside += open[i]!.n;
    expect(inside).toBe(sec.n);
    await scrollToItem(page, sec.at);
    await page.locator(`.bx-it[data-at="${sec.at}"] [data-testid="browse-series"] .bx-fold-btn`).click();
    await expect.poll(() => listHeight(page)).toBe(before);
  }
  // Removing its chip returns to the outline.
  await page.locator('.bx-chips .bx-chip').first().click();
  await expect(page.getByTestId('browse-outline')).toBeVisible();
  await close();
});

test('grouped: the Group menu picks a group from the keyboard', async ({ browser }) => {
  const { page, close } = await open(browser, DESKTOP, '/browse?group=series');
  const pickEl = page.getByTestId('browse-group-pick');
  await expect(pickEl).toHaveValue('');
  const label = await pickEl.locator('option').nth(1).textContent();
  const n = label!.match(/\(([\d,]+)\)$/)![1]!.replace(/,/g, '');
  await pickEl.selectOption({ index: 1 });
  await expect(page).toHaveURL(/[?&]se=/);
  await expect(page.getByTestId('browse-total')).toHaveAttribute('data-total', n);
  await pickEl.selectOption('');
  await expect(page).not.toHaveURL(/[?&]se=/);
  await expect(page.getByTestId('browse-outline')).toBeVisible();
  await close();
});

test('grouped by work: one level at a time, each count exact', async ({ browser }) => {
  const { page, close } = await open(browser, DESKTOP, '/browse?group=work');
  const tanya = subjects.find((s) => s.facet === 'work' && s.slug === 'tanya')!;
  const entry = entries(page).filter({ hasText: tanya.label_en ?? tanya.label_he ?? 'Tanya' }).first();
  const n = await entry.getAttribute('data-n');
  await entry.click();
  await expect(page).toHaveURL(/work=tanya(&|$)/);
  await expect(page.getByTestId('browse-total')).toHaveAttribute('data-total', n!);
  // Now Tanya's parts; a part replaces Tanya in the filter.
  await expect(page.getByTestId('browse-outline')).toBeVisible();
  const part = entries(page).first();
  const m = await part.getAttribute('data-n');
  await part.click();
  await expect(page).toHaveURL(/work=tanya%2F/);
  expect(new URL(page.url()).searchParams.getAll('work')).toHaveLength(1);
  await expect(page.getByTestId('browse-total')).toHaveAttribute('data-total', m!);
  await close();
});

test('grouped: small groups and unselectable rows are listed under the outline', async ({ browser }) => {
  // A work whose speakers include both large (10+) and small groups, with at most 400 rows outside the large ones.
  const works = subjects.filter((s) => s.facet === 'work' && s.recordings > 50);
  let url = '';
  for (const w of works) {
    const c = new Map<number | null, number>();
    for (let o = 0; o < index.n; o++) if (passes(o, { work: [w.i] }, null)) c.set(index.sp[o] ?? null, (c.get(index.sp[o] ?? null) ?? 0) + 1);
    const big = [...c].filter(([k, n]) => k !== null && n >= 10).length;
    const inline = [...c].filter(([k, n]) => k === null || n < 10).reduce((s, [, n]) => s + n, 0);
    if (big >= 2 && inline > 0 && inline <= 400) {
      url = `/browse?work=${w.slug}&group=speaker`;
      break;
    }
  }
  expect(url).not.toBe('');
  const { page, close } = await open(browser, DESKTOP, url);
  await expect(page.getByTestId('browse-outline')).toBeVisible();
  await expect(page.getByTestId('browse-paged')).toHaveCount(0);
  await expect(page.getByText('Not in the groups above')).toBeVisible();
  await expect(page.locator('.bx-gh').first()).toBeVisible();
  await close();
});

test('grouped, phone: the outline fits the screen', async ({ browser }) => {
  for (const lang of ['en', 'he'])
    for (const g of ['speaker', 'work', 'series']) {
      const { page, close } = await open(browser, PHONE, `/browse?group=${g}&lang=${lang}`);
      await expect(page.getByTestId('browse-outline')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${g} ${lang}`).toBeLessThanOrEqual(PHONE.width);
      await close();
    }
});

// ---- review fixes ---------------------------------------------------------------------------

/** Fails the test on any page error or console error (a Svelte each_key_duplicate, say). */
function noErrors(page: Page): string[] {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  return errs;
}

test('grouped by work: a row under two small works does not break the list', async ({ browser }) => {
  // A speaker with a row carrying two top-level works that each have under 10 of the speaker's rows.
  const top = (s: number) => subjects[s]!.facet === 'work' && (subjects[s]!.parent === null || subjects[subjects[s]!.parent!]!.facet !== 'work');
  const per = new Map<number, Map<number, number>>();
  for (let o = 0; o < index.n; o++) {
    const sp = index.sp[o];
    if (index.c[o] != null || sp == null) continue;
    const m = per.get(sp) ?? per.set(sp, new Map()).get(sp)!;
    for (const s of index.f[o] ?? []) if (top(s)) m.set(s, (m.get(s) ?? 0) + 1);
  }
  let sp = -1;
  for (let o = 0; o < index.n && sp < 0; o++) {
    const s = index.sp[o];
    if (index.c[o] != null || s == null) continue;
    const ws = (index.f[o] ?? []).filter(top);
    const m = per.get(s)!;
    if (ws.length >= 2 && ws.every((w) => m.get(w)! < 10) && m.size >= 2) sp = s;
  }
  expect(sp).toBeGreaterThanOrEqual(0);
  const ctx = await browser.newContext({ viewport: DESKTOP });
  const page = await ctx.newPage();
  const errs = noErrors(page);
  await page.goto(`/browse?sp=${sp}&group=work`);
  await ready(page);
  await page.waitForTimeout(300);
  expect(errs).toEqual([]);
  expect(await page.locator('[data-testid=browse-rows] .bx-it').count()).toBeGreaterThan(0);
  await ctx.close();
});

test('grouped: no large groups, small ones and a paged remainder are all reachable', async ({ browser }) => {
  // A filter whose series are all under 10 rows, with over 400 rows in no series.
  const bySubj = new Map<number, number[]>();
  for (let o = 0; o < index.n; o++) if (index.c[o] == null) for (const s of index.f[o] ?? []) (bySubj.get(s) ?? bySubj.set(s, []).get(s)!).push(o);
  let url = '';
  for (const [s, rows] of bySubj) {
    const c = new Map<string | number | null, number>();
    for (const o of rows) c.set(index.se[o] ?? null, (c.get(index.se[o] ?? null) ?? 0) + 1);
    const non = [...c].filter(([k]) => k !== null);
    if (non.length >= 2 && non.every(([, n]) => n < 10) && (c.get(null) ?? 0) > 400 && subjects[s]!.facet !== 'year') {
      url = `/browse?${subjects[s]!.facet}=${encodeURIComponent(subjects[s]!.slug)}&group=series`;
      break;
    }
  }
  test.skip(!url, 'no such filter in this data');
  const { page, close } = await open(browser, DESKTOP, url);
  await expect(page.getByTestId('browse-outline')).toBeVisible();
  await expect(entries(page)).toHaveCount(0);
  await expect(page.getByTestId('browse-smaller')).toHaveAttribute('open', '');
  await expect(page.getByTestId('browse-paged')).toBeVisible();
  await expect(page.getByTestId('browse-page')).toContainText('Page 1 of');
  await expect(page.getByTestId('browse-page-end')).toBeAttached();
  // Next from the end of the list: page 2, and the page goes back up to the top pager.
  await page.getByTestId('browse-page-end').scrollIntoViewIfNeeded();
  await page.locator('.bx-pager').last().getByRole('button', { name: 'Next' }).click();
  await expect(page.getByTestId('browse-page')).toContainText('Page 2 of');
  await expect(page.getByTestId('browse-page')).toBeInViewport();
  await close();
});

test('grouped: the page of the remainder survives opening a rail group', async ({ browser }) => {
  const { page, close } = await open(browser, DESKTOP, '/browse?group=speaker');
  await page.locator('.bx-pager').first().getByRole('button', { name: 'Next' }).click();
  await expect(page.getByTestId('browse-page')).toContainText('Page 2 of');
  const seq = await page.getByTestId('browse-total').getAttribute('data-seq');
  await page.locator('.bx-rail details:not([open]) > summary').first().click();
  await expect(page.getByTestId('browse-total')).not.toHaveAttribute('data-seq', seq!);
  await expect(page.getByTestId('browse-page')).toContainText('Page 2 of');
  await close();
});

test('grouped: outline entries are links that open exactly their rows', async ({ browser }) => {
  const { page, close } = await open(browser, DESKTOP, '/browse?group=speaker');
  const e = entries(page).first();
  expect(await e.evaluate((x) => x.tagName)).toBe('A');
  expect(await e.getAttribute('href')).toMatch(/^\/browse\?.*sp=\d+/);
  expect(await e.getAttribute('aria-label')).toMatch(/, [\d,]+ recordings$/);
  await close();
});

test('series order: a heading per series, a series over 3 rows collapsed until opened', async ({ browser }) => {
  const { page, close } = await open(browser, DESKTOP, '/browse?sp=8&work=tanya/likkutei_amarim');
  expect(await page.inputValue('[data-testid=browse-sort]')).toBe('series');
  const secs = page.getByTestId('browse-series');
  await expect(secs.first()).toBeVisible();
  const ns = (await secs.evaluateAll((es) => es.map((e) => Number(e.getAttribute('data-n'))))) as number[];
  expect(ns.length).toBeGreaterThan(1);
  expect(Math.min(...ns)).toBeGreaterThan(3);
  // Collapsed, the list is short; one series opened adds its rows (parts of a class stay folded).
  const rows = page.getByTestId('browse-rows');
  const before = await rows.evaluate((e) => e.getBoundingClientRect().height);
  const sec = secs.nth(1);
  await sec.locator('.bx-fold-btn').click();
  await expect(sec.locator('.bx-fold-btn')).toHaveAttribute('aria-expanded', 'true');
  const after = await rows.evaluate((e) => e.getBoundingClientRect().height);
  expect(after).toBeGreaterThan(before);
  expect(after - before).toBeLessThanOrEqual(ns[1]! * 60);
  // "Only this" opens exactly that series.
  await sec.locator('.bx-sec-only').click();
  await expect(page).toHaveURL(/[?&]se=\d+/);
  await expect(page.getByTestId('browse-total')).toHaveAttribute('data-total', String(ns[1]));
  await close();
});

test('grouped by series: the outline is by speaker and fits about two screens', async ({ browser }) => {
  const { page, close } = await open(browser, DESKTOP, '/browse?group=series');
  await expect(page.locator('.bx-spk').first()).toBeVisible();
  const h = await page.getByTestId('browse-outline').evaluate((e) => e.getBoundingClientRect().height);
  expect(h).toBeLessThanOrEqual(2 * DESKTOP.height);
  await expect(page.getByTestId('browse-group-pick').locator('optgroup').first()).toBeAttached();
  await page.locator('.bx-spk > summary').first().click();
  await expect(page.locator('.bx-spk[open] [data-testid=browse-outline-entry]').first()).toBeVisible();
  await close();
});

test('dock, wide but short screen: the floating button opens a real drawer', async ({ browser }) => {
  const { page, close } = await open(browser, { width: 1280, height: 560 }, '/browse');
  await toRow(page, 500);
  await page.getByTestId('browse-fab').click();
  await page.getByTestId('browse-fab-menu').getByRole('button', { name: 'Filters' }).click();
  const rail = page.locator('#bx-rail.open');
  await expect(rail).toBeVisible();
  expect(await rail.evaluate((e) => getComputedStyle(e).position)).toBe('fixed');
  await expect(page.locator('#bx-rail .bx-rail-head .bx-btn')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('browse-fab')).toBeFocused();
  await close();
});

test('dock, phone: scrolling back to the top never makes it jump', async ({ browser }) => {
  const { page, close } = await open(browser, PHONE, '/browse');
  await toRow(page, 10);
  await page.mouse.move(195, 450);
  await page.mouse.wheel(0, -100);
  await expect(dock(page)).toHaveAttribute('data-dock', 'in');
  await page.waitForTimeout(300);
  const q = page.getByTestId('browse-q');
  let prev = (await q.boundingBox())!.y;
  for (let i = 0; i < 80; i++) {
    const y = await page.evaluate(() => window.scrollY);
    if (y <= 0) break;
    await page.mouse.wheel(0, -10);
    await page.waitForTimeout(40);
    const now = (await q.boundingBox())!.y;
    expect(Math.abs(now - prev), `at scrollY ${y}`).toBeLessThanOrEqual(12);
    prev = now;
  }
  await close();
});

test('dock, desktop: a filter added while pinned does not move the list when it unpins', async ({ browser }) => {
  const { page, close } = await open(browser, DESKTOP, '/browse');
  await toRow(page, 500);
  await expect(dock(page)).toHaveAttribute('data-dock', 'in');
  const seq = await page.getByTestId('browse-total').getAttribute('data-seq');
  await page.locator('.bx-rail input[data-g]').first().check();
  await expect(page.getByTestId('browse-total')).not.toHaveAttribute('data-seq', seq!);
  await page.waitForTimeout(300);
  const pinned = await listTop(page);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(dock(page)).toHaveAttribute('data-dock', 'off');
  await page.waitForTimeout(300);
  expect(Math.abs((await listTop(page)) - pinned)).toBeLessThan(1);
  await close();
});
