/**
 * A3 acceptance in a real browser (Chromium), on the test site of site.ts:
 * - audio keeps playing across three link clicks and the back button (nav.js);
 * - `תניא פרק כז` and `tanya 27` put Likkutei Amarim chapter 27 first (search.js + worker);
 * - with scripts blocked, every page still navigates;
 * - filter.js, sorting, today.js and the header suggestions work; no CSP violation.
 */
import { expect, test, type Page } from '@playwright/test';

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
