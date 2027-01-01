/** Public answers: making one, its page `/a/<slug>` and taking it down, with the Worker that keeps them (apps/search) stood in for. */
import { expect, test, type Page } from '@playwright/test';

const HOST = 'https://search.shiurim.torahlearningtools.com';
const cors = { 'access-control-allow-origin': 'http://127.0.0.1:' + (process.env['TLT_EXPLORE_PORT'] ?? 8794), 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, DELETE' };
const LINK = 'https://explore.shiurim.torahlearningtools.com/a/abcdefgh2345';
const Q = 'How can a person be happy when things are hard?';
const shot = async (page: Page, name: string) => void (process.env['SHOTS'] && (await page.screenshot({ path: `${process.env['SHOTS']}/${name}.png`, fullPage: true })));

async function answer(page: Page): Promise<object> {
  const { id } = (await (await page.request.get('/data/v1/recordings/index.json')).json()) as { id: string[] };
  return {
    q: Q, at: Date.now(), paragraphs: [['Joy comes from what lies deeper than the trouble', 1, '. It can be worked on', 2, '.']],
    sources: [{ n: 1, id: id[0], s: 65, title: ['Joy breaks walls', 'שמחה פורצת גדר'] }, { n: 2, id: 'gone', s: 5, title: ['Another class', null] }],
  };
}
async function open(page: Page, r: { status: number; json: object }): Promise<object[]> {
  const reports: object[] = [];
  await page.route(`${HOST}/v1/shared?slug=*`, (x) => x.fulfill({ ...r, headers: { 'access-control-allow-origin': '*' } }));
  await page.route(`${HOST}/v1/reports`, (x) => {
    if (x.request().method() === 'OPTIONS') return x.fulfill({ status: 204, headers: cors });
    reports.push(x.request().postDataJSON() as object);
    return x.fulfill({ json: { ok: true }, headers: cors });
  });
  return reports;
}

test('the link opens the answer for anyone, plays its classes, and can be reported', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 844 });
  const reports = await open(page, { status: 200, json: await answer(page) });
  // The Worker's script answers for these pages, and only for these.
  expect((await page.request.get('/a/abcdefgh2345')).headers()['x-robots-tag']).toBe('noindex');
  expect((await page.request.get('/ask')).headers()['x-robots-tag']).toBeUndefined();
  await page.goto('/a/abcdefgh2345');
  const box = page.getByTestId('shared');
  await expect(box.getByRole('heading', { level: 1, name: Q })).toBeVisible();
  await expect(box.getByRole('note')).toContainText('Written by AI');
  await expect(box.getByText('This recording is no longer here.')).toHaveCount(1);
  await shot(page, 'shared-phone');
  const hear = box.getByRole('button', { name: 'Listen from 1:05' });
  await expect(hear).toHaveCount(1);
  await hear.click();
  await expect(page.getByTestId('bar-title')).toBeVisible();
  // At the top, in one row, over what AI wrote; and again after the classes.
  const own = box.getByRole('link', { name: 'Ask your own question' });
  await expect(own).toHaveCount(2);
  for (const k of [0, 1]) await expect(own.nth(k)).toHaveAttribute('href', '/ask');
  const [ask, browse, note] = await Promise.all([own.first(), box.getByRole('link', { name: 'Browse classes' }), box.getByRole('note')].map(async (x) => (await x.boundingBox())!));
  expect(browse!.y).toBe(ask!.y);
  expect(ask!.y).toBeLessThan(note!.y);
  await box.getByRole('button', { name: 'Report this answer' }).click();
  await expect(box.getByText('Reported. Thank you.')).toBeVisible();
  expect(reports).toEqual([{ slug: 'abcdefgh2345' }]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('/a/abcdefgh2345?lang=he');
  await expect(box.getByRole('heading', { name: 'לשמוע את זה בשיעורים' })).toBeVisible();
  await shot(page, 'shared-phone-he');
});

test('a link that leads to nothing says so; one that does not load can be tried again', async ({ page }) => {
  await open(page, { status: 404, json: { error: 'not_found' } });
  await page.goto('/a/abcdefgh2345');
  await expect(page.getByRole('heading', { level: 1, name: 'This answer isn’t here' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Report this answer' })).toHaveCount(0);
  await shot(page, 'shared-gone');
  await page.unrouteAll();
  await open(page, { status: 503, json: {} });
  await page.goto('/a/abcdefgh2345');
  await expect(page.getByText('The answer didn’t load.')).toBeVisible();
  await page.unrouteAll();
  await open(page, { status: 200, json: await answer(page) });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 1, name: Q })).toBeVisible();
});

test('an answer is made public once that is confirmed, and is taken down', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const mine = { ...(await answer(page)), id: 7, key: 'k', reported: false, link: null };
  const calls: string[] = [];
  let ok = false;
  await page.route(`${HOST}/v1/saved`, (r) => r.fulfill({ json: { saved: [mine] }, headers: cors }));
  await page.route(`${HOST}/v1/answers`, (r) => r.fulfill({ json: { why: null, signed_in: true, left: { day: 5, month: 30 } }, headers: cors }));
  await page.route(`${HOST}/v1/shared**`, (r) => {
    const m = r.request().method();
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    calls.push(m === 'POST' ? r.request().postData()! : new URL(r.request().url()).search);
    return ok ? r.fulfill({ json: { link: LINK }, headers: cors }) : r.fulfill({ status: 503, json: {}, headers: cors });
  });
  await page.goto('/ask?q=' + encodeURIComponent(Q));
  const share = page.getByTestId('share');
  // Over the answer, so that it is seen.
  expect((await share.boundingBox())!.y).toBeLessThan((await page.getByText('Joy comes from').boundingBox())!.y);
  await share.getByRole('button', { name: 'Share' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Make this answer public?' })).toBeVisible();
  await expect(dialog.getByText(Q)).toBeVisible();
  await shot(page, 'share-confirm');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(calls).toEqual([]);
  await share.getByRole('button', { name: 'Share' }).click();
  await dialog.getByRole('button', { name: 'Create link' }).click();
  await expect(dialog.getByRole('alert')).toContainText('The link wasn’t made');
  ok = true;
  await dialog.getByRole('button', { name: 'Create link' }).click();
  await expect(dialog.getByLabel('The link')).toHaveValue(LINK);
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await expect(dialog.getByText('Copied.')).toBeVisible();
  await shot(page, 'share-ready');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(LINK);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(share.getByText('Public: anyone with the link')).toBeVisible();
  await expect(page.getByText('Kept while it’s public.')).toBeVisible();
  await shot(page, 'share-public');
  // Listed as public, with what deleting it does.
  await page.getByRole('link', { name: 'Ask another question' }).click();
  await expect(page.getByTestId('history')).toContainText('Public ones stay until you take them down.');
  await page.getByTestId('history').getByRole('button', { name: /^Delete the question/ }).click();
  await expect(dialog.getByText('The public link will stop working too.')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('history').getByRole('link', { name: Q }).click();
  await share.getByRole('button', { name: 'Take down' }).click();
  await dialog.getByRole('button', { name: 'Take down' }).click();
  await expect(share.getByText('Public: anyone')).toHaveCount(0);
  expect(calls).toEqual(['{"id":7}', '{"id":7}', '?id=7']);
});

test('a question asked before sharing was there is shared from the list too; one that was reported is not', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // As the Worker gave them then: with nothing about a link.
  const old = { ...(await answer(page)), id: 7, key: 'k', reported: false };
  await page.route(`${HOST}/v1/saved`, (r) => r.fulfill({ json: { saved: [old, { ...old, id: 6, q: 'Why was the world created?', reported: true }] }, headers: cors }));
  await page.route(`${HOST}/v1/answers`, (r) => r.fulfill({ json: { why: null, signed_in: true, left: { day: 5, month: 30 } }, headers: cors }));
  const calls: unknown[] = [];
  await page.route(`${HOST}/v1/shared`, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    calls.push(r.request().postDataJSON());
    return r.fulfill({ json: { link: LINK }, headers: cors });
  });
  for (const at of ['/ask', '/search']) {
    await page.goto(at);
    const list = page.getByTestId('history');
    await expect(list.getByRole('button', { name: /^Delete the question/ })).toHaveCount(2);
    const share = list.getByRole('button', { name: /^Share the answer to/ });
    await expect(share).toHaveCount(1);
    await shot(page, `share-list${at.replace('/', '-')}`);
    await share.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(Q)).toBeVisible();
    await dialog.getByRole('button', { name: 'Create link' }).click();
    await expect(dialog.getByLabel('The link')).toHaveValue(LINK);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(list.getByText('Public', { exact: false }).first()).toBeVisible();
    await share.click();
    await expect(dialog.getByLabel('The link')).toHaveValue(LINK);
    await dialog.getByRole('button', { name: 'Close' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(calls).toEqual([{ id: 7 }, { id: 7 }]);
  // Opened, it has the button too.
  await page.goto('/ask');
  await page.getByTestId('history').getByRole('link', { name: Q }).click();
  const top = page.getByTestId('share').getByRole('button', { name: 'Share this answer' });
  // On the screen at once, and not under the site's bar, wherever the list was scrolled to.
  await expect(top).toBeInViewport({ ratio: 1 });
  await top.click({ trial: true });
  const bar = (await page.getByRole('banner').boundingBox())!;
  expect((await top.boundingBox())!.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  await shot(page, 'share-old-open');
});
