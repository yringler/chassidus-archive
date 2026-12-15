/**
 * X1 acceptance in a browser: every route resolves on a hard reload (SPA fallback); the shell
 * is interactive before the index has loaded; the queue and positions survive a reload; at
 * the end of a class part the next part plays (class order); screenshots in both languages.
 * Audio requests are answered with a local silent WAV, so nothing leaves the machine.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { SAMPLE_URLS } from '../../src/routes';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = join(HERE, '../../../../dist/explore');
const index = JSON.parse(readFileSync(join(DIST, 'data/v1/recordings/index.json'), 'utf8')) as { id: string[]; t: string[] };
const title = (id: string) => index.t[index.id.indexOf(id)]!;
const SHOTS = join(HERE, 'shots');

/** A silent mono 8 kHz WAV of `seconds`. */
function wav(seconds: number): Buffer {
  const n = 8000 * seconds;
  const b = Buffer.alloc(44 + n);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write('data', 36);
  b.writeUInt32LE(n, 40);
  b.fill(128, 44);
  return b;
}
const AUDIO = wav(30);

async function stubAudio(page: Page) {
  const external: string[] = [];
  await page.route(/^https:\/\//, (route) => {
    const u = route.request().url();
    if (/\.(mp3|wav|m4a)(\?|$)/i.test(u) || route.request().resourceType() === 'media') {
      // Answer ranges as the real hosts do, so seeking works.
      const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] ?? '');
      const start = m ? Number(m[1]) : 0;
      const end = m && m[2] ? Math.min(Number(m[2]), AUDIO.length - 1) : AUDIO.length - 1;
      return route.fulfill({
        status: m ? 206 : 200,
        contentType: 'audio/wav',
        body: AUDIO.subarray(start, end + 1),
        headers: { 'accept-ranges': 'bytes', ...(m && { 'content-range': `bytes ${start}-${end}/${AUDIO.length}` }) },
      });
    }
    external.push(u);
    return route.abort();
  });
  return external;
}

test('every route in the table resolves on a hard reload', async ({ page }) => {
  for (const u of SAMPLE_URLS) {
    const res = await page.goto(u);
    expect(res?.status(), u).toBe(200);
    await expect(page.locator('header.xp-head'), u).toBeVisible();
    await expect(page.locator('main h1').first(), u).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Not found' }), u).toHaveCount(0);
  }
  await page.goto('/no/such/page');
  await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
});

test('the shell is interactive before the index has loaded', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/data/v1/recordings/index.json*', async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto('/');
  await expect(page.getByText('Loading the catalog…').first()).toBeVisible();
  await expect(page.getByTestId('today-date')).toBeVisible(); // luach drawn without the index
  await page.getByRole('link', { name: 'Browse' }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await page.getByTestId('lang').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByTestId('lang').click();
  await page.getByTestId('head-queue').click();
  await expect(page.getByTestId('queue-drawer')).toBeVisible();
  await page.keyboard.press('Escape');
  release();
  await expect(page.getByTestId('browse-total')).toContainText(/\d+ recordings/, { timeout: 20_000 });
});

test('queue and positions survive a reload; the end of a part plays the next class part', async ({ page }) => {
  const external = await stubAudio(page);
  const first = '1003412'; // otzer class 1003412: class order 1003412, 1003415, 1003413 …
  await page.goto('/browse?q=' + encodeURIComponent('יביאו לבוש מלכות'));
  const rows = page.getByTestId('browse-rows');
  // The parts of a class are folded under one row: open each fold.
  await expect(rows.locator('[data-testid=browse-fold]').first()).toBeVisible({ timeout: 20_000 });
  const closed = rows.locator('.bx-fold-btn[aria-expanded=false]');
  while (await closed.count()) await closed.first().click();
  await expect(rows.locator(`[data-id="${first}"]`)).toBeVisible();
  // Queue two other recordings, then play the first part now.
  const others = await rows.locator('[data-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')!).filter(Boolean));
  const queued = others.filter((x) => x !== first).slice(0, 2);
  for (const id of queued) await rows.locator(`[data-id="${id}"] .xp-row-q`).click();
  await rows.locator(`[data-id="${first}"] .xp-row-play`).click();
  await expect(page.getByTestId('bar-title')).toHaveText(title(first));
  await expect(page.locator('.xp-bar')).toHaveAttribute('data-state', 'playing', { timeout: 15_000 });
  // Seek to 0:20, pause: the core saves the position.
  await page.locator('.tlt-p-seek').fill('20');
  await page.getByTestId('bar-play').click();
  await expect(page.locator('.xp-bar')).toHaveAttribute('data-state', 'paused');
  const before = await page.evaluate(() => ({ q: localStorage.getItem('tlt:queue'), pos: localStorage.getItem('tlt:pos:1003412') }));
  expect(Number(before.pos)).toBeGreaterThanOrEqual(19);

  await page.reload();
  await expect(page.getByTestId('bar-title')).toHaveText(title(first));
  await expect(page.getByTestId('bar-time')).toContainText(/^0:(19|2\d) \//, { timeout: 15_000 });
  expect(await page.evaluate(() => localStorage.getItem('tlt:queue'))).toBe(before.q);
  await page.getByTestId('bar-queue').click();
  const list = page.getByTestId('queue-list').locator('li');
  await expect(list).toHaveCount(3);
  expect(await list.evaluateAll((els) => els.map((e) => e.getAttribute('data-id')))).toEqual([queued[0], first, queued[1]]); // the first queued became current; "play now" goes after it
  await page.keyboard.press('Escape');

  // Clear the rest, play to the end: the next part of the class follows (1003415, not 1003413).
  await page.evaluate(() => {
    const q = JSON.parse(localStorage.getItem('tlt:queue')!);
    q.items = q.items.slice(q.at, q.at + 1);
    q.at = 0;
    localStorage.setItem('tlt:queue', JSON.stringify(q));
  });
  await page.reload();
  await page.getByTestId('bar-play').click();
  await expect(page.locator('.xp-bar')).toHaveAttribute('data-state', 'playing', { timeout: 15_000 });
  await page.locator('.tlt-p-seek').fill('28');
  await expect(page.getByTestId('bar-title')).toHaveText(title('1003415'), { timeout: 20_000 });
  await expect(page.locator('.tlt-p-msg')).toContainText('Next part of the class');
  expect(await page.evaluate(() => localStorage.getItem('tlt:done:1003412'))).toBe('1');
  expect(external).toEqual([]);
});

test('browse folds the parts of a class into one row that opens on its own', async ({ page }) => {
  // otzer class 1006067: המשך תרס"ו ד"ה החודש, five parts. In series order (placements.series_pos,
  // pipeline d1-12) it is 71st, past the first screen of rows; by title it is second.
  await page.goto('/browse?se=1006046&group=work&sort=title');
  const rows = page.getByTestId('browse-rows');
  const fold = rows.locator('[data-testid=browse-fold]').filter({ hasText: 'ד"ה החודש' });
  await expect(fold).toBeVisible({ timeout: 20_000 });
  await expect(fold).toHaveAttribute('data-n', '5');
  await expect(fold.locator('.bx-fold-title')).toHaveText('המשך תרס"ו ד"ה החודש');
  await expect(rows.locator('[data-id="1006068"]')).toHaveCount(0);
  await fold.locator('.bx-fold-btn').click();
  await expect(fold.locator('.bx-fold-btn')).toHaveAttribute('aria-expanded', 'true');
  await expect(rows.locator('.bx-nest [data-id="1006068"]')).toBeVisible();
  // The other folds stay closed.
  await expect(rows.locator('.bx-fold-btn[aria-expanded=true]')).toHaveCount(1);
});

test('screenshots of the shell in English and Hebrew', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await stubAudio(page);
  await page.setViewportSize({ width: 1280, height: 860 });
  for (const lang of ['en', 'he'] as const) {
    await page.goto(`/browse?q=${encodeURIComponent('תניא')}&lang=${lang}`);
    await expect(page.locator('html')).toHaveAttribute('data-ui', lang);
    await expect(page).toHaveURL(/\/browse\?q=/); // the lang parameter is dropped once applied
    expect(page.url()).not.toContain('lang=');
    await expect(page.getByTestId('browse-rows').locator('[data-id]').first()).toBeVisible({ timeout: 20_000 });
    await page.getByTestId('browse-rows').locator('.xp-row-q:not([disabled])').first().click();
    await page.screenshot({ path: join(SHOTS, `browse-${lang}.png`) });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-ui', lang); // the cookie carries it
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(SHOTS, `today-${lang}.png`) });
  }
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/browse?q=' + encodeURIComponent('תניא'));
  await expect(page.getByTestId('browse-rows').locator('[data-id]').first()).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: join(SHOTS, 'browse-he-phone.png') });
});

for (const viewport of [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`Play on the home page shows the player bar at the bottom at once, without scrolling (${viewport.width}px)`, async ({ page }) => {
    await stubAudio(page);
    await page.setViewportSize(viewport);
    await page.goto('/');
    const bar = page.locator('.xp-bar');
    // Before anything plays the bar is out of sight and out of the tab order.
    await expect(bar).toBeHidden();
    const play = page.locator('.xp-row-play').first();
    await expect(play).toBeVisible({ timeout: 20_000 });
    await play.click();
    await expect(bar).toBeVisible();
    // Settled at the bottom edge of the viewport (not below it), with no scroll needed.
    await expect
      .poll(async () => {
        const b = await page.locator('.xp-bar .tlt-p').boundingBox();
        const gap = b ? viewport.height - (b.y + b.height) : -1;
        return gap >= 0 && gap < 40;
      })
      .toBe(true);
    await expect(bar).toHaveCSS('transform', 'none');
    const hit = await page.evaluate(() => {
      const r = document.querySelector('.xp-bar .tlt-p')!.getBoundingClientRect();
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!el?.closest('.xp-bar');
    });
    expect(hit).toBe(true);
  });
}
