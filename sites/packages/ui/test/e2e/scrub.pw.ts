/**
 * The progress bar under a finger, in Chromium with real touch input: a swipe up or down that starts on it scrolls the
 * page and leaves the audio alone; a tap and a sideways drag seek. `<tlt-player>` (a range input) and `<wa-slider>`
 * (the mini-sites' player).
 */
import { expect, test, type CDPSession, type Page } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 700 } });

const time = (page: Page) => page.locator('#p1').evaluate((el) => (el as HTMLElement & { core: { time: number } }).core.time);

/** Moves a finger from `x` of the way along the bar through `steps` (offsets in px from where it came down). */
async function touch(page: Page, cdp: CDPSession, sel: string, x: number, steps: [number, number][], hold = 0) {
  const b = (await page.locator(sel).boundingBox())!;
  const at = ([dx, dy]: [number, number]) => [{ x: b.x + b.width * x + dx, y: b.y + b.height / 2 + dy }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at([0, 0]) });
  await page.waitForTimeout(hold);
  for (const s of steps) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(s) });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(250);
}
const line = (dx: number, dy: number, n = 10) => Array.from({ length: n }, (_, i): [number, number] => [(dx * (i + 1)) / n, (dy * (i + 1)) / n]);

test('<tlt-player>: a swipe over the bar scrolls, a tap and a sideways drag seek', async ({ page }) => {
  await page.goto('/demo/archive.html');
  await page.waitForFunction(() => customElements.get('tlt-player'));
  await page.click('#p1 .tlt-p-play');
  await expect.poll(() => time(page)).toBeGreaterThan(0.2);
  await page.click('#p1 .tlt-p-play');
  const t0 = await time(page);
  const cdp = await page.context().newCDPSession(page);
  const bar = '#p1 .tlt-p-seek';

  for (const hold of [0, 250]) {
    await page.evaluate(() => scrollTo(0, 0));
    await touch(page, cdp, bar, 0.7, line(20, -150), hold);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(50);
    expect(await time(page)).toBe(t0);
    await expect(page.locator(bar)).toHaveValue('' + Math.floor(t0));
    await expect(page.locator('#p1 .tlt-p-time')).toHaveText('0:00 / 1:00');
  }
  // Where nothing is left to scroll the browser doesn't take the touch, and it is still no seek.
  await page.evaluate(() => scrollTo(0, 0));
  await touch(page, cdp, bar, 0.7, line(10, 60));
  expect(await time(page)).toBe(t0);

  // A change with no pointer or key before it (a screen reader's) is a seek, right after a scroll too.
  await page.locator(bar).fill('12');
  expect(await time(page)).toBe(12);

  await touch(page, cdp, bar, 0.5, []);
  expect(await time(page)).toBeGreaterThan(25);
  expect(await time(page)).toBeLessThan(35);
  // Sideways first: wandering up afterwards doesn't undo it.
  await touch(page, cdp, bar, 0.5, [...line(-60, 0), ...line(0, -100).map(([, dy]): [number, number] => [-60, dy])]);
  expect(await time(page)).toBeLessThan(25);
  expect(await time(page)).toBeGreaterThan(1);

  await page.locator(bar).focus();
  const t1 = await time(page);
  await page.keyboard.press('ArrowRight');
  expect(await time(page)).toBe(t1 + 1);
});

test('<wa-slider>: the same', async ({ page }) => {
  await page.goto('/demo/scrub.html');
  await page.waitForFunction(() => customElements.get('wa-slider') && document.querySelector('wa-slider')?.shadowRoot?.querySelector('#slider'));
  const seeks = () => page.evaluate(() => (window as unknown as { seeks: number[] }).seeks.splice(0));
  const cdp = await page.context().newCDPSession(page);

  await touch(page, cdp, 'wa-slider', 0.7, line(20, -150));
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(50);
  expect(await seeks()).toEqual([]);
  expect(await page.locator('wa-slider').evaluate((el) => (el as HTMLElement & { value: number }).value)).toBe(10);

  await page.evaluate(() => scrollTo(0, 0));
  await touch(page, cdp, 'wa-slider', 0.5, []);
  expect(await seeks()).toEqual([50]);
  await touch(page, cdp, 'wa-slider', 0.5, line(-90, 0));
  const [s, ...more] = await seeks();
  expect(more).toEqual([]);
  expect(s).toBeLessThan(40);
  await page.locator('wa-slider').evaluate((el) => (el as HTMLElement).focus());
  await page.keyboard.press('ArrowRight');
  expect(await seeks()).toEqual([s! + 1]);
});
