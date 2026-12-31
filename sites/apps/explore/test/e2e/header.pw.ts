/**
 * The header on phones and tablets: one row of brand, queue and menu (at most 56 px at 390×844), the
 * destinations and the tools in the menu sheet (a modal dialog: Escape closes it and returns focus
 * to its button). In the family app (window.TLTFamily set) the brand goes on phones, so the row is
 * about 48 px. Desktop keeps the full row (86 px at 1280×800; the menu button stays hidden).
 */
import { expect, test, type Page } from '@playwright/test';

const FAMILY = 'window.TLTFamily = { contract: 1, shell: { platform: "android", version: "test" }, tool: "shiurimexplore", settings: {}, time: null, post() {} };';

async function headerHeight(page: Page): Promise<number> {
  const box = await page.locator('header.xp-head').boundingBox();
  expect(box).not.toBeNull();
  return box!.height;
}

test.describe('phone (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the header is one row of at most 56 px; the links are not in it', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('header.xp-head')).toBeVisible();
    expect(await headerHeight(page)).toBeLessThanOrEqual(56);
    await expect(page.locator('header nav')).toBeHidden();
    await expect(page.getByTestId('head-queue')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
    // Every tap target in the row is at least 44 px.
    for (const el of [page.getByTestId('head-queue'), page.getByRole('button', { name: 'Menu', exact: true })]) {
      const b = await el.boundingBox();
      expect(Math.min(b!.width, b!.height)).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('the menu opens, Escape closes it and returns focus to the menu button', async ({ page }) => {
    await page.goto('/');
    const menuBtn = page.getByRole('button', { name: 'Menu', exact: true });
    const sheet = page.getByRole('dialog', { name: 'Menu' });
    await expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
    await menuBtn.click();
    await expect(sheet).toBeVisible();
    await expect(menuBtn).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
    await expect(menuBtn).toBeFocused();
  });

  test('every destination is one tap away in the menu; a link closes the sheet and navigates', async ({ page }) => {
    await page.goto('/');
    const sheet = page.getByRole('dialog', { name: 'Menu' });
    for (const [name, path] of [
      ['Browse', '/browse'],
      ['Seforim', '/seforim'],
      ['Speakers', '/speakers'],
      ['Timeline', '/timeline'],
      ['Stories', '/stories'],
      ['Ask', '/ask'],
      ['Today', '/'],
    ] as const) {
      await page.getByRole('button', { name: 'Menu', exact: true }).click();
      await expect(sheet).toBeVisible();
      await sheet.getByRole('link', { name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(path === '/' ? '/$' : path + '$'));
      await expect(sheet).toBeHidden();
    }
  });

  test('the sheet holds the theme toggle and the archive link', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Menu' });
    await expect(sheet.getByRole('button', { name: 'Light theme' })).toBeVisible();
    await expect(sheet.getByRole('link', { name: /Archive/ })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'עברית' })).toBeVisible();
    // The sheet's own rows are tall enough to tap.
    const row = await sheet.getByRole('link', { name: 'Speakers', exact: true }).boundingBox();
    expect(row!.height).toBeGreaterThanOrEqual(44);
  });
});

test.describe('tablet (768x1024)', () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test('one row of at most 64 px; the menu replaces the link row', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('header.xp-head')).toBeVisible();
    expect(await headerHeight(page)).toBeLessThanOrEqual(64);
    await expect(page.locator('header nav')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
  });
});

test.describe('family app (390x844, window.TLTFamily set)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the brand is hidden on the phone; the queue and menu stay; the row is about 48 px', async ({ page }) => {
    await page.addInitScript(FAMILY);
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/tlt-family/);
    await expect(page.locator('.xp-brand')).toBeHidden();
    await expect(page.getByTestId('head-queue')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
    expect(await headerHeight(page)).toBeLessThanOrEqual(50);
  });
});

test.describe('desktop (1280x800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('the full row is unchanged: links and tools inline, no menu button, about 86 px', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('header nav')).toBeVisible();
    await expect(page.locator('header nav a')).toHaveCount(8);
    await expect(page.getByTestId('lang')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeHidden();
    await expect(page.locator('#xp-menu')).toBeHidden(); // the closed sheet is not drawn below the row
    const h = await headerHeight(page);
    expect(h).toBeGreaterThanOrEqual(85);
    expect(h).toBeLessThanOrEqual(88);
  });
});
