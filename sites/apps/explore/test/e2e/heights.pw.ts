/**
 * Every listed page fits about three screens on arrival (owner's screen rule, raised from 2 to 3 on
 * 2026-12-18, owner decision #16): at 1280×800 the document is at most 2,400 px tall once the data has loaded, in
 * English and in Hebrew; every page below Today has a breadcrumb whose last item is
 * `aria-current="page"`; and no series card reads "0 recordings".
 */
import { expect, test } from '@playwright/test';

const URLS = [
  '/speakers/8',
  '/speakers/87',
  '/speakers/73',
  '/voices/tanya?sp=8',
  '/voices/tanya',
  '/voices/tanya/igeres_hakodesh/26',
  '/voices/sefer_hamaamarim_melukat/v3?sp=8',
  '/day/03-19',
  '/day/06-14',
  '/day/03',
  '/timeline/5679',
  '/seforim/tanya/likkutei_amarim?v=tanya/likkutei_amarim/1',
  '/speakers/98',
  '/stories/topics',
];
const LIMIT = 2400;

test.use({ viewport: { width: 1280, height: 800 } });

for (const lang of ['en', 'he'] as const)
  for (const url of URLS)
    test(`${url} fits three screens (${lang})`, async ({ page }) => {
      await page.goto(url + (url.includes('?') ? '&' : '?') + `lang=${lang}`);
      const crumbs = page.locator('nav.xc');
      await expect(crumbs.locator('[aria-current="page"]')).toHaveCount(1, { timeout: 30_000 });
      await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
      // Let the late files (series, units, pieces) land and the layout settle.
      let h = 0;
      for (let k = 0, last = -1; k < 20; k++) {
        await page.waitForTimeout(400);
        h = await page.evaluate(() => document.documentElement.scrollHeight);
        if (h === last) break;
        last = h;
      }
      expect(h, `${url} is ${h} px tall`).toBeLessThanOrEqual(LIMIT);
      expect(await crumbs.locator('li').count()).toBeGreaterThanOrEqual(2);
      expect(await page.getByText(/^0 (recordings|הקלטות)/).count()).toBe(0);
    });
