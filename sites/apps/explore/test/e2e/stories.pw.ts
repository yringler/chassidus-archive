/**
 * zichronos.app in explore (pipeline d1-11): the Stories view (this week, Rabbi Seligson's index by
 * kind, a subject with its chapters), a chapter playing its recording from `at_sec` with the
 * player's chapter list, a piece's "inside the full recording" link, and counts equal to what their
 * links open in Browse. Screenshots go to test/e2e/shots/ (deviceScaleFactor 1).
 * Audio is answered with a local silent WAV, so nothing leaves the machine.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import type { RecordingIndex, ZichronosSubject } from '@tlt/data/types';

const HERE = dirname(fileURLToPath(import.meta.url));
const V1 = join(HERE, '../../../../dist/explore/data/v1');
const SHOTS = join(HERE, 'shots');
mkdirSync(SHOTS, { recursive: true });
const zs = JSON.parse(readFileSync(join(V1, 'sources/zichronos-subjects.json'), 'utf8')) as ZichronosSubject[];
const index = JSON.parse(readFileSync(join(V1, 'recordings/index.json'), 'utf8')) as RecordingIndex;
/** A subject whose first reference the index notes as told in parts (`label_parts`): its recording has chapters. */
const inParts = zs.find((z) => z.kind === 'date' && (z.refs[0]?.label_parts[0] ?? 0) > 2)!;
/** A subject one of whose references is a piece (index `pc`). */
const withPiece = zs.find((z) => z.refs.some((r) => index.pc?.[r.o] != null))!;
const KIND_SLUG = { date: 'dates', occasion: 'occasions', month: 'months', year: 'years', topic: 'topics' } as const;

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
const AUDIO = wav(3600);
async function stubAudio(page: Page) {
  await page.route(/^https:\/\//, (route) => {
    const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] ?? '');
    const start = m ? Number(m[1]) : 0;
    const end = m && m[2] ? Math.min(Number(m[2]), AUDIO.length - 1) : AUDIO.length - 1;
    return route.fulfill({
      status: m ? 206 : 200,
      contentType: 'audio/wav',
      body: AUDIO.subarray(start, end + 1),
      headers: { 'accept-ranges': 'bytes', ...(m && { 'content-range': `bytes ${start}-${end}/${AUDIO.length}` }) },
    });
  });
}
const num = (s: string | null) => Number((s ?? '').replace(/[^\d]/g, ''));
/** Browse's result count for a URL. */
async function browseTotal(page: Page, href: string): Promise<number> {
  await page.goto(href);
  const t = page.getByTestId('browse-total');
  await expect(t).toHaveAttribute('data-total', /\d/, { timeout: 30_000 });
  await page.waitForTimeout(500);
  return Number(await t.getAttribute('data-total'));
}

test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });

test('stories home: this week, the index by kind, counts equal Browse', async ({ page }) => {
  await page.goto('/stories');
  await expect(page.getByTestId('stories-kinds').locator('li')).toHaveCount(5, { timeout: 30_000 });
  await expect(page.getByTestId('stories-week').locator('details, .empty')).not.toHaveCount(0);
  await expect(page.getByTestId('stories-week').getByText('…')).toHaveCount(0, { timeout: 30_000 });
  await page.screenshot({ path: join(SHOTS, 'stories-home.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(1600);
  const all = page.getByTestId('stories-all');
  const n = num(await all.textContent());
  const allHref = (await all.getAttribute('href'))!;
  const days = await page.getByTestId('stories-week').locator('summary a.n').evaluateAll((as) => as.map((a) => [a.getAttribute('href')!, a.textContent!] as const));
  expect(await browseTotal(page, allHref)).toBe(n);
  for (const [h, t] of days.slice(0, 3)) expect(await browseTotal(page, h), h).toBe(num(t));
});

test('a kind lists its subjects; topics fit two screens', async ({ page }) => {
  for (const k of ['dates', 'topics']) {
    await page.goto(`/stories/${k}`);
    await expect(page.getByTestId('stories-list').locator('li').first()).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: join(SHOTS, `stories-${k}.png`), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(1600);
    await expect(page.locator('nav.xc [aria-current="page"]')).toHaveCount(1);
  }
  await page.goto('/stories/topics?lang=he');
  await expect(page.getByTestId('stories-list').locator('li').first()).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: join(SHOTS, 'stories-topics-he.png'), fullPage: true });
});

test('a chapter plays its recording from its start; the bar lists the chapters', async ({ page }) => {
  await stubAudio(page);
  await page.goto(`/stories/dates/${inParts.key}`);
  await expect(page.getByTestId('stories-refs').locator('li').first()).toBeVisible({ timeout: 30_000 });
  const ch = page.getByTestId('stories-chapters').first();
  await expect(ch).toBeVisible({ timeout: 30_000 });
  await ch.locator('summary').click();
  await page.screenshot({ path: join(SHOTS, 'stories-subject.png'), fullPage: true });
  const third = ch.locator('li button').nth(2);
  const at = Number(await third.getAttribute('data-at'));
  expect(at).toBeGreaterThan(0);
  await third.click();
  await expect(page.getByTestId('bar-chapters')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('bar-chapters').locator('summary')).toContainText('3/');
  const t = page.getByTestId('bar-time');
  await expect.poll(async () => {
    const m = /^(\d+):(\d\d)(?::(\d\d))?/.exec((await t.textContent()) ?? '');
    return m ? (m[3] ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2])) : -1;
  }, { timeout: 15_000 }).toBeGreaterThanOrEqual(at);
  // The bar's list seeks within the recording.
  await page.getByTestId('bar-chapters').locator('summary').click();
  await page.screenshot({ path: join(SHOTS, 'stories-bar-chapters.png') });
  await page.getByTestId('bar-chapters').locator('li button').first().click();
  await expect(page.getByTestId('bar-chapters').locator('summary')).toContainText('1/');
});

test('a piece links to its place inside the full recording', async ({ page }) => {
  await stubAudio(page);
  const ref = withPiece.refs.find((r) => index.pc?.[r.o] != null)!;
  const full = index.pc![ref.o]!;
  await page.goto(`/stories/${KIND_SLUG[withPiece.kind]}/${withPiece.key}`);
  await expect(page.getByTestId('stories-refs').locator('li').first()).toBeVisible({ timeout: 30_000 });
  await page.locator(`.xp-row[data-id="${ref.id}"] .xp-row-play`).click();
  const inFull = page.getByTestId('bar-infull');
  await expect(inFull).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: join(SHOTS, 'stories-piece-bar.png') });
  await inFull.locator('button').click();
  await expect(page.getByTestId('bar-title')).toHaveText(index.t[full]!, { timeout: 30_000 });
});

test('Today names the day’s stories with the count Browse shows', async ({ page }) => {
  await page.goto('/day/03-19');
  const a = page.getByTestId('day-stories');
  await expect(a).toBeVisible({ timeout: 30_000 });
  const n = num(await a.textContent());
  expect(n).toBeGreaterThan(0);
  expect(await browseTotal(page, (await a.getAttribute('href'))!)).toBe(n);
});

test('screens of the views zichronos changed', async ({ page }) => {
  for (const [name, url, ready] of [
    ['today-day', '/day/03-19', 'day-stories'],
    ['browse-zichronos', '/browse?src=zichronos&group=speaker', 'browse-total'],
    ['speaker-98', '/speakers/98', null],
    ['timeline-5741', '/timeline/5741', 'timeline-stories'],
    ['stories-home-he', '/stories?lang=he', 'stories-kinds'],
  ] as const) {
    await page.goto(url);
    if (ready) await expect(page.getByTestId(ready)).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(SHOTS, `zichronos-${name}.png`), fullPage: true });
  }
});
