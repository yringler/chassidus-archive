/** Search by meaning and answers, with the Worker that gives them (apps/search) stood in for. */
import { expect, test, type Page } from '@playwright/test';

const HOST = 'https://search.shiurim.torahlearningtools.com';
const cors = { 'access-control-allow-origin': 'http://127.0.0.1:' + (process.env['TLT_EXPLORE_PORT'] ?? 8794), 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type' };

interface Hit { id: string; i: number }
/** Three classes of the build, with their last entry: a part of the class. */
async function near(page: Page): Promise<Hit[]> {
  const x = (await (await page.request.get('/notes/v1/search/index.json')).json()) as { ids: string[]; n: number[] };
  return [100, 200, 300].map((k) => ({ id: x.ids[k]!, i: x.n[k]! - 1 }));
}
async function worker(page: Page, o: { hits: Hit[] | null; status?: object; answer?: { status: number; body: object } }): Promise<void> {
  await page.route(`${HOST}/v1/search**`, (r) => (o.hits ? r.fulfill({ json: { hits: o.hits }, headers: { 'access-control-allow-origin': '*' } }) : r.abort()));
  await page.route(`${HOST}/v1/answers`, (r) =>
    r.request().method() === 'POST' ? r.fulfill({ status: o.answer?.status ?? 503, json: o.answer?.body ?? { error: 'failed' }, headers: cors })
    : r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors })
    : o.status ? r.fulfill({ json: o.status, headers: cors }) : r.fulfill({ status: 503, json: { error: 'off' }, headers: cors }));
}
const Q = '/search?q=' + encodeURIComponent('how can a person be happy when things go badly');

test('what is near in meaning comes first, and an answer plays its sources', async ({ page }) => {
  const hits = await near(page);
  await worker(page, {
    hits, status: { why: null, signed_in: true, left: { day: 5, month: 30 } },
    answer: { status: 200, body: { paragraphs: [['Joy comes from what lies deeper than the trouble', 1, ', and it can be worked on', 2, '.'], ['A second thought', 1, '.']], sources: hits.slice(0, 2).map((h, k) => ({ n: k + 1, id: h.id, s: 65 * (k + 1), title: [`Source ${k + 1}`, `מקור ${k + 1}`] })), key: 'k1', left: { day: 4, month: 29 } } },
  });
  await page.goto(Q);
  await expect(page.locator('li.cls').first()).toHaveAttribute('data-id', hits[0]!.id);
  await expect(page.getByText('Nearest in meaning first')).toBeVisible();
  const box = page.getByTestId('answer');
  await box.getByRole('button', { name: 'Answer with AI' }).click();
  await expect(box.getByText('Written by AI')).toBeVisible();
  if (process.env['SHOTS']) await page.screenshot({ path: `${process.env['SHOTS']}/answer.png` });
  const asked = page.waitForRequest((r) => r.resourceType() === 'media');
  await box.getByRole('button', { name: /^Source 2/ }).first().click();
  await asked;
  const sent: unknown[] = [];
  await page.route(`${HOST}/v1/reports`, (r) => {
    if (r.request().method() === 'POST') sent.push(r.request().postDataJSON());
    return r.fulfill({ json: { ok: true }, headers: cors });
  });
  await expect(box.getByText('Notice anything off')).toBeVisible();
  await expect(box.getByRole('link', { name: 'admin@torahlearningtools.com' })).toHaveAttribute('href', /^mailto:admin@.*happy/);
  if (process.env['SHOTS']) await box.screenshot({ path: `${process.env['SHOTS']}/report.png` });
  await box.getByRole('button', { name: 'Report this answer' }).click();
  await expect(box.getByText('Reported. Thank you.')).toBeVisible();
  expect(sent).toEqual([{ q: expect.stringContaining('happy'), key: 'k1' }]);
  // Another question does not keep the answer to this one.
  await page.getByRole('searchbox').fill('teshuvah');
  await expect(box.getByRole('button', { name: 'Answer with AI' })).toBeVisible();
});

test('signed out: a way to sign in that comes back to the search', async ({ page }) => {
  await worker(page, { hits: await near(page), status: { why: null, signed_in: false } });
  await page.goto(Q);
  const href = await page.getByRole('link', { name: 'Sign in for an answer with AI' }).getAttribute('href');
  expect(new URL(new URL(href!).searchParams.get('to')!).searchParams.get('q')).toContain('happy');
});

for (const [why, says] of [
  ['day', /^Today’s AI answers are used up.*everyone together/],
  ['month', /^This month’s AI answers are used up.*everyone together/],
  ['user_day', /^You have used all your AI answers for today/],
  ['user_month', /^You have used all your AI answers for this month/],
] as const)
  test(`used up (${why}): says why and until when, points to one's own AI, and the search goes on`, async ({ page }) => {
    await worker(page, { hits: await near(page), status: { why, signed_in: true, left: { day: 0, month: 0 } } });
    await page.goto(Q);
    const box = page.getByTestId('answer');
    await expect(box.getByText(says)).toBeVisible();
    await expect(box.getByText(/There will be more from \w+ \d+.* at \d+:00/)).toBeVisible();
    await expect(box.getByRole('link', { name: 'How to connect it' })).toHaveAttribute('href', /\/ai$/);
    // Only a budget that everyone shares is something that support pays for.
    const help = box.getByRole('link', { name: 'Help pay for more' });
    if (why === 'day' || why === 'month') await expect(help).toHaveAttribute('href', /\/support$/);
    else await expect(help).toHaveCount(0);
    await expect(page.locator('li.cls').first()).toBeVisible();
    if (process.env['SHOTS']) await box.screenshot({ path: `${process.env['SHOTS']}/out-${why}.png` });
    // The family app opens no AI's site, and asks for no money.
    await page.evaluate(() => document.documentElement.classList.add('tlt-family'));
    await expect(box.getByRole('link')).toHaveCount(0);
  });

test('without the Worker the search is by words, with no answers and no error', async ({ page }) => {
  await worker(page, { hits: null });
  await page.goto(Q);
  await expect(page.locator('li.cls').first()).toBeVisible();
  await expect(page.getByText('Nearest in meaning first')).toHaveCount(0);
  await expect(page.getByTestId('answer')).toHaveCount(0);
});

test('says how much can be searched inside so far, and how to help', async ({ page }) => {
  await page.route('**/notes/v1/search/index.json**', async (r) => {
    const x = (await (await r.fetch()).json()) as { ids: string[] };
    await r.fulfill({ json: { ...x, of: x.ids.length * 4 } });
  });
  await worker(page, { hits: await near(page) });
  await page.goto('/search');
  const box = page.getByTestId('search-cover');
  await expect(box).toContainText('recordings so far (25%)');
  await expect(box.getByRole('link', { name: 'admin@torahlearningtools.com' })).toHaveAttribute('href', 'mailto:admin@torahlearningtools.com');
  await expect(box.getByRole('link', { name: 'Help it go faster' })).toBeVisible();
  if (process.env['SHOTS']) await page.screenshot({ path: `${process.env['SHOTS']}/cover.png` });
  // With a search on the page, one line of it is enough.
  await page.goto(Q);
  await expect(box).toContainText('(25%)');
  await expect(box.getByRole('link')).toHaveCount(0);
});
