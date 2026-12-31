/**
 * A3 acceptance in a real browser (Chromium), on the test site of site.ts:
 * - audio keeps playing across three link clicks and the back button (nav.js);
 * - `תניא פרק כז` and `tanya 27` put Likkutei Amarim chapter 27 first (search.js + worker);
 * - with scripts blocked, every page still navigates;
 * - filter.js, sorting, today.js and the header suggestions work; no CSP violation.
 */
import { expect, test, type Page } from '@playwright/test';
import { buildNotesSearch } from '@tlt/data/notes-search';
import type { RecordingNotes } from '@tlt/data/types';

const LA27 = '/seforim/s/tanya/likkutei_amarim/27';

/** Fails the test on any console error or CSP violation (missing fonts and pages excepted). */
function watch(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

const audioState = (page: Page) =>
  page.evaluate(() => {
    // The marked element (the one first played), else the first player's.
    const all = [...document.querySelectorAll('tlt-player audio')] as (HTMLAudioElement & { __mark?: number })[];
    const a = all.find((x) => x.__mark) ?? all[0] ?? null;
    return a && { paused: a.paused, t: a.currentTime, mark: a.__mark ?? null, inBar: !!a.closest('#tlt-bar') };
  });

test('audio keeps playing across three link clicks and the back button', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await page.click('#first');
  await expect(page.locator('tlt-player .tlt-p-play')).toBeVisible();
  await page.evaluate(() => ((window as unknown as { __page: number }).__page = 1));
  await page.click('tlt-player .tlt-p-play');
  await expect(page.locator('tlt-player')).toHaveAttribute('data-state', 'playing');
  await page.evaluate(() => ((document.querySelector('tlt-player audio') as HTMLAudioElement & { __mark: number }).__mark = 42));
  const titles: string[] = [await page.title()];

  for (const sel of ['#next', '#to-list', 'main a[href^="/speakers/"]']) {
    const before = page.url();
    await page.locator(sel).first().click();
    await expect.poll(() => page.url()).not.toBe(before);
    await expect.poll(() => page.title()).not.toBe(titles.at(-1));
    titles.push(await page.title());
    const t0 = (await audioState(page))!.t;
    await page.waitForTimeout(700);
    const s = (await audioState(page))!;
    expect(s.mark, 'the same <audio> element').toBe(42);
    expect(s.paused).toBe(false);
    expect(s.t).toBeGreaterThan(t0);
    expect(s.inBar).toBe(true);
  }
  // No full page load happened.
  expect(await page.evaluate(() => (window as unknown as { __page?: number }).__page)).toBe(1);
  // Breadcrumbs and the footer link were swapped with main.
  await expect(page.locator('#explore-link')).toHaveAttribute('href', new RegExp(new URL(page.url()).pathname + '$'));

  await page.goBack();
  await expect.poll(() => page.title()).toBe(titles[2]);
  await expect(page.locator('main h1')).toHaveText('All recordings');
  const t0 = (await audioState(page))!.t;
  await page.waitForTimeout(700);
  const s = (await audioState(page))!;
  expect(s.mark).toBe(42);
  expect(s.paused).toBe(false);
  expect(s.t).toBeGreaterThan(t0);
  expect(await page.evaluate(() => (window as unknown as { __page?: number }).__page)).toBe(1);

  // Back to the playing recording's own page: the bar's player returns into <main>.
  await page.goBack();
  await page.goBack();
  await expect.poll(() => page.title()).toBe(titles[0]);
  await expect.poll(async () => (await audioState(page))?.inBar).toBe(false);
  expect((await audioState(page))!.mark).toBe(42);
  expect(await page.locator('tlt-player').count()).toBe(1);

  // A ?lang=he link while playing: the language snippet runs again, the audio goes on.
  await page.click('header .ui-en');
  await expect(page.locator('html')).toHaveAttribute('data-ui', 'he');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  expect((await audioState(page))!.paused).toBe(false);
  expect(errors).toEqual([]);
});

test('when nothing plays, links are ordinary page loads', async ({ page }) => {
  await page.goto('/');
  await page.click('#first');
  await page.evaluate(() => ((window as unknown as { __page: number }).__page = 1));
  await page.click('#next');
  await page.waitForLoadState('load');
  expect(await page.evaluate(() => (window as unknown as { __page?: number }).__page)).toBeUndefined();
});

for (const q of ['תניא פרק כז', 'tanya 27']) {
  test(`search page: "${q}" puts Likkutei Amarim 27 first`, async ({ page }) => {
    const errors = watch(page);
    await page.goto('/search?q=' + encodeURIComponent(q));
    const first = page.locator('.tlt-ents li a').first();
    await expect(first).toHaveAttribute('href', LA27);
    await expect(page.locator('ol.recs li.rec').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-search-fallback]')).toBeHidden();
    expect(errors).toEqual([]);
  });
}

test('search page: filters narrow the results and stay in the URL', async ({ page }) => {
  await page.goto('/search?q=tanya');
  await expect(page.locator('ol.recs li.rec').first()).toBeVisible({ timeout: 30_000 });
  const lang = page.locator('.tlt-filter select[aria-label="Language"]');
  const value = await lang.locator('option').nth(1).getAttribute('value');
  await lang.selectOption(value!);
  await expect(page).toHaveURL(new RegExp(`l=${value}`));
  await expect(page.locator('[role=status]')).toHaveText(/recordings/);
});

test('header box suggests entities and Enter opens the chosen one', async ({ page }) => {
  await page.goto('/list');
  const box = page.locator('header input[name=q]');
  await box.click();
  await box.fill('tanya 27');
  const first = page.locator('#tlt-sugg li a').first();
  await expect(first).toHaveAttribute('href', LA27);
  await box.press('ArrowDown');
  await expect(box).toHaveAttribute('aria-activedescendant', 'tlt-sugg-0');
  await box.press('Escape');
  await expect(page.locator('#tlt-sugg')).toBeHidden();
  await box.fill('tanya 27'); // Escape also clears a search field
  await box.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=tanya\+27/);
});

test('list filter and table sort', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/list');
  const rows = page.locator('[data-filter] .rec');
  const total = await rows.count();
  expect(total).toBeGreaterThan(50);
  const sp = page.locator('.tlt-filter select[aria-label="Speaker"]');
  await sp.selectOption({ index: 1 });
  const shown = await page.locator('[data-filter] .rec:visible').count();
  expect(shown).toBeLessThan(total);
  await expect(page.locator('.tlt-filter output')).toHaveText(`Showing ${shown} of ${total}`);
  // Groups with no visible row are hidden.
  expect(await page.locator('[data-group]:visible').count()).toBe(1);
  await sp.selectOption({ index: 0 });
  await page.fill('.tlt-filter input', 'zzzzqqq');
  await expect(page.locator('[data-filter] .rec:visible')).toHaveCount(0);

  await page.goto('/speakers');
  await page.click('th:nth-child(2) button');
  const nums = await page.locator('tbody td:nth-child(2)').allTextContents();
  expect(nums.map(Number)).toEqual([...nums.map(Number)].sort((a, b) => a - b));
  await expect(page.locator('th:nth-child(2)')).toHaveAttribute('aria-sort', 'ascending');
  expect(errors).toEqual([]);
});

test('narrow screen: filters open in a Web Awesome drawer', async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 380, height: 800 });
  await page.goto('/list');
  await page.click('.tlt-filter button');
  await expect(page.locator('wa-drawer')).toHaveAttribute('open', '');
  await expect(page.locator('wa-drawer select[aria-label="Speaker"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('home: today fills in from the luach', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00'));
  await page.goto('/');
  const box = page.locator('[data-today]');
  await expect(box).toContainText('30 Kislev 5787');
  await expect(box).toContainText('This week');
  await expect(box.locator('a[href^="/parsha/"]').first()).toBeVisible();
});

test.describe('scripts blocked', () => {
  test.use({ javaScriptEnabled: false });
  test('every page still navigates', async ({ page, request }) => {
    await page.goto('/');
    await page.click('#first');
    await expect(page.locator('audio[controls]')).toBeVisible();
    await page.click('#to-list');
    await expect(page.locator('main h1')).toHaveText('All recordings');
    await page.goBack();
    await expect(page.locator('audio[controls]')).toBeVisible();
    await page.fill('header input[name=q]', 'tanya');
    await page.press('header input[name=q]', 'Enter');
    await expect(page).toHaveURL(/\/search\?q=tanya/);
    await expect(page.locator('[data-search-fallback] a').first()).toBeVisible();
    // Every internal link of the test site resolves.
    const seen = new Set<string>();
    const queue = ['/'];
    while (queue.length) {
      const p = queue.shift()!;
      if (seen.has(p)) continue;
      seen.add(p);
      const r = await request.get(p);
      expect(r.status(), p).toBe(200);
      if (!/html/.test(r.headers()['content-type'] ?? '')) continue;
      for (const [, href] of (await r.text()).matchAll(/href="(\/[^"#?]*)/g))
        if (!href!.startsWith('/seforim') && !href!.startsWith('/parsha') && !href!.startsWith('/calendar') && !href!.startsWith('/assets')) queue.push(href!);
    }
    expect(seen.size).toBeGreaterThan(20);
  });
});

/** The search page of a build with class notes: explore's index and the Worker's answers, made up. Returns the calls for a status. */
async function withInside(page: Page, o: { answers?: object | null; slow?: number; index?: boolean }): Promise<() => number> {
  const note = (id: string, title: string) => ({ id, rough: false, line: null, summary: null, questions: [], moments: [], title: null, outline: [{ s: 397, e: 500, title: [title, null], gist: null }] });
  const { index, shards } = buildNotesSearch('x', [note('c-1', 'Keeping Shabbos')] as unknown as RecordingNotes[]);
  let asked = 0;
  await page.route(/\/search(\?.*)?$/, async (r) => {
    if (r.request().resourceType() !== 'document') return r.fallback();
    const res = await r.fetch();
    const body = (await res.text()).replace('<div data-search-page>', '<div data-inside="/notes/v1/" data-near="" data-ai-part hidden></div><p data-ai-off hidden>off</p><div data-search-page>');
    // `near` is an origin, and the page's own is what its CSP allows here.
    await r.fulfill({ response: res, body: body.replace('data-near=""', `data-near="${new URL(r.request().url()).origin}"`).replace('data-inside="/', `data-inside="${new URL(r.request().url()).origin}/`) });
  });
  await page.route('**/notes/v1/**', async (r) => {
    const f = new URL(r.request().url()).pathname.replace('/notes/v1/', '');
    if (o.slow) await new Promise((x) => setTimeout(x, o.slow));
    if (o.index === false) return r.fulfill({ status: 404 });
    return r.fulfill({ json: f === 'search/index.json' ? index : f.startsWith('search/') ? shards[+f.slice(7, -5)] : note('c-1', 'Keeping Shabbos') });
  });
  await page.route('**/v1/search?*', (r) => r.fulfill({ json: { hits: r.request().url().includes('shabbos') ? [{ id: 'c-1', i: 0 }] : [] } }));
  await page.route('**/v1/answers', (r) => (asked++, o.answers ? r.fulfill({ json: o.answers }) : r.fulfill({ status: 503, json: { error: 'off' } })));
  return () => asked;
}
const Q = '/search?q=' + encodeURIComponent('zzqq keep shabbos?');
const none = 'No class titles or names match.';

test('search page: what is found inside classes is never under "Nothing found", and leads to an answer', async ({ page }) => {
  const errors = watch(page);
  await withInside(page, { answers: { why: null, signed_in: false }, slow: 400 });
  await page.goto(Q);
  const status = page.locator('[role=status]');
  await expect(status).toHaveText('Searching inside classes…');
  await expect(status).toHaveText(`${none} These moments inside classes may help.`);
  await expect(page.locator('[data-inside] .recs a')).toHaveText(/6:37 Keeping Shabbos/);
  const ask = page.getByRole('link', { name: 'Ask for an answer with AI' });
  expect(new URL((await ask.getAttribute('href'))!).search).toBe('?q=' + encodeURIComponent('zzqq keep shabbos?'));
  await expect(page.locator('.in-ask')).toContainText('sign in');
  // Nothing in either: now it may be said.
  await page.fill('[data-search-page] input', 'zzqq');
  await expect(status).toHaveText('Nothing found. Try fewer words, or another spelling.');
  await expect(page.locator('[data-inside]')).toBeHidden();
  expect(errors).toEqual([]);
});

test('search page: no offer of an answer where explore has none; no note about signing in for whoever is', async ({ page }) => {
  let asked = await withInside(page, { answers: null });
  await page.goto(Q);
  await expect(page.locator('[data-inside] .recs a')).toBeVisible();
  await expect.poll(asked).toBe(1);
  await expect(page.locator('.in-ask')).toHaveCount(0);
  await page.unrouteAll();
  asked = await withInside(page, { answers: { why: 'day', signed_in: true } });
  await page.goto(Q);
  await expect.poll(asked).toBe(1);
  await expect(page.locator('.in-ask')).toHaveCount(0);
  await page.unrouteAll();
  await withInside(page, { answers: { why: null, signed_in: true } });
  await page.goto(Q);
  await expect(page.locator('.in-ask a')).toBeVisible();
  await expect(page.locator('.in-ask')).not.toContainText('sign in');
});

test('search page: the notes switched off, or out of reach, are not "Nothing found"', async ({ page }) => {
  await withInside(page, { index: false });
  await page.goto(Q);
  await expect(page.locator('[role=status]')).toHaveText(`${none} Search inside classes is not available right now.`);
  await page.context().addCookies([{ name: 'tlt_notes', value: 'off', url: page.url() }]);
  await page.reload();
  await expect(page.locator('[role=status]')).toHaveText(none);
});
