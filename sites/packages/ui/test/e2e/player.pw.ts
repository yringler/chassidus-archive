/**
 * <tlt-player> in Chromium against the local test tones (dist/demo/audio/, 60 s and 30 s
 * WAV): play, seek, speed, saved position, ?t=, the next part, fallback and the error state.
 */
import { expect, test, type Page } from '@playwright/test';

const PAGE = '/demo/archive.html';
const ID = 'demo-archive-1';

const audio = (page: Page, sel = '#p1') =>
  page.locator(sel).evaluate((el) => {
    const c = (el as HTMLElement & { core: { audio: HTMLAudioElement; state: string } }).core;
    return { t: c.audio.currentTime, rate: c.audio.playbackRate, src: c.audio.currentSrc, paused: c.audio.paused, state: c.state };
  });

async function ready(page: Page, url = PAGE) {
  await page.goto(url);
  await page.waitForFunction(() => customElements.get('tlt-player'));
  await expect(page.locator('#p1 .tlt-p-play')).toBeVisible();
}

test('play and pause', async ({ page }) => {
  await ready(page);
  await page.click('#p1 .tlt-p-play');
  await expect.poll(async () => (await audio(page)).t, { timeout: 10_000 }).toBeGreaterThan(0.5);
  await expect(page.locator('#p1')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#p1 .tlt-p-play')).toHaveAttribute('aria-label', 'Pause');
  await page.click('#p1 .tlt-p-play');
  await expect(page.locator('#p1')).toHaveAttribute('data-state', 'paused');
  expect((await audio(page)).paused).toBe(true);
});

test('seek: forward 30, back 15, and the seek bar', async ({ page }) => {
  await ready(page);
  await page.click('#p1 .tlt-p-play');
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.2);
  await page.click('#p1 .tlt-p-play');
  const t0 = (await audio(page)).t;
  await page.click('#p1 .tlt-p-fwd');
  expect((await audio(page)).t).toBeCloseTo(t0 + 30, 0);
  await page.click('#p1 .tlt-p-skip:not(.tlt-p-fwd)');
  expect((await audio(page)).t).toBeCloseTo(t0 + 15, 0);
  await page.locator('#p1 .tlt-p-seek').evaluate((el: HTMLInputElement) => {
    el.value = '40';
    el.dispatchEvent(new Event('change'));
  });
  expect((await audio(page)).t).toBeCloseTo(40, 0);
  await expect(page.locator('#p1 .tlt-p-time')).toHaveText('0:40 / 1:00');
});

test('speed is applied and remembered', async ({ page }) => {
  await ready(page);
  await page.selectOption('#p1 .tlt-p-speed', '1.5');
  expect((await audio(page)).rate).toBe(1.5);
  expect(await page.evaluate(() => localStorage.getItem('tlt:speed'))).toBe('1.5');
  await page.reload();
  await expect(page.locator('#p1 .tlt-p-speed')).toHaveValue('1.5');
  await page.click('#p1 .tlt-p-play');
  await expect.poll(async () => (await audio(page)).rate).toBe(1.5);
});

test('the position is saved and restored after a reload', async ({ page }) => {
  await ready(page);
  await page.click('#p1 .tlt-p-play');
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.2);
  await page.locator('#p1 .tlt-p-seek').evaluate((el: HTMLInputElement) => {
    el.value = '20';
    el.dispatchEvent(new Event('change'));
  });
  await page.click('#p1 .tlt-p-play'); // pause saves
  expect(Number(await page.evaluate((id) => localStorage.getItem(`tlt:pos:${id}`), ID))).toBeGreaterThanOrEqual(20);
  await page.reload();
  await expect(page.locator('#p1 .tlt-p-time')).toHaveText(/^0:2\d \/ 1:00$/);
  await page.click('#p1 .tlt-p-play');
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(20);
});

test('?t= starts at that second, over a saved position', async ({ page }) => {
  await ready(page);
  await page.evaluate((id) => localStorage.setItem(`tlt:pos:${id}`, '10'), ID);
  await ready(page, `${PAGE}?t=0:42`);
  await expect(page.locator('#p1 .tlt-p-time')).toHaveText('0:42 / 1:00');
  await page.click('#p1 .tlt-p-play');
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(42);
  expect((await audio(page)).t).toBeLessThan(46);
});

test('announces, then plays the next part (tlt-next event)', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    (window as unknown as { nextSeen: string[] }).nextSeen = [];
    document.addEventListener('tlt-next', (e) => (window as unknown as { nextSeen: string[] }).nextSeen.push((e as CustomEvent<{ id: string }>).detail.id));
  });
  await page.selectOption('#p1 .tlt-p-speed', '2');
  await page.click('#p1 .tlt-p-play');
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.2);
  await page.locator('#p1 .tlt-p-seek').evaluate((el: HTMLInputElement) => {
    el.value = '52';
    el.dispatchEvent(new Event('change'));
  });
  await expect(page.locator('#p1 .tlt-p-msg')).toHaveText('Next: להבין הטעם - ג: - #2', { timeout: 10_000 });
  await expect.poll(() => page.evaluate(() => (window as unknown as { nextSeen: string[] }).nextSeen), { timeout: 15_000 }).toEqual(['demo-archive-2']);
  await expect(page.locator('#p1 .tlt-p-title')).toHaveText('להבין הטעם - ג: - #2');
  await expect.poll(async () => (await audio(page)).src).toMatch(/part2\.wav$/);
  await expect(page.locator('#p1')).toHaveAttribute('data-state', 'playing');
  expect(await page.evaluate(() => localStorage.getItem('tlt:done:demo-archive-1'))).toBe('1');
});

test('falls back to an alt and keeps the position', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    const el = document.createElement('tlt-player');
    el.id = 'p3';
    el.dataset['noUrlTime'] = '';
    el.dataset['track'] = JSON.stringify({
      id: 'fallback',
      sources: [{ url: '/demo/audio/missing.mp3', src: 'hm' }, { url: '/demo/audio/part2.wav', src: 'r2' }],
    });
    document.querySelector('main')!.append(el);
    (el as HTMLElement & { core: { seek(s: number): void } }).core.seek(12);
  });
  await page.click('#p3 .tlt-p-play');
  await expect.poll(async () => (await audio(page, '#p3')).src, { timeout: 10_000 }).toMatch(/part2\.wav$/);
  await expect.poll(async () => (await audio(page, '#p3')).t).toBeGreaterThan(12);
  await expect(page.locator('#p3')).toHaveAttribute('data-state', 'playing');
});

test('error state: no file plays, the source link is offered', async ({ page }) => {
  await ready(page);
  await page.click('#p2 .tlt-p-play');
  await expect(page.locator('#p2')).toHaveAttribute('data-state', 'error', { timeout: 10_000 });
  await expect(page.locator('#p2 .tlt-p-msg')).toContainText('This file is not available from Otzer HaChassidus.');
  await expect(page.locator('#p2 .tlt-p-msg a')).toHaveAttribute('href', 'https://chassidus-content.com/en/player/9');
});

test('Hebrew chrome under ?lang=he', async ({ page }) => {
  await ready(page, `${PAGE}?lang=he`);
  await expect(page.locator('#p1 .tlt-p-play')).toHaveAttribute('aria-label', 'נגן');
  await expect(page.locator('#p1 .tlt-p')).toHaveAttribute('aria-label', 'נגן שמע');
});
