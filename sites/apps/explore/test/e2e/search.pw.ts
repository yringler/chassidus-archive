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
async function worker(page: Page, o: { hits: Hit[] | null; meant?: object; status?: object; answer?: { status: number; body: object }; saved?: object[] }): Promise<void> {
  await page.route(`${HOST}/v1/saved`, (r) => r.fulfill({ json: { saved: o.saved ?? [] }, headers: cors }));
  await page.route(`${HOST}/v1/search**`, (r) => (o.hits ? r.fulfill({ json: { hits: o.hits, ...(o.meant ? { meant: o.meant } : {}) }, headers: { 'access-control-allow-origin': '*' } }) : r.abort()));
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
    // Who used up their own is asked instead whether they would pay for more.
    const more = box.getByTestId('want-more').getByRole('link');
    if (why === 'user_day' || why === 'user_month') await expect(more).toHaveAttribute('href', 'mailto:admin@torahlearningtools.com?subject=More%20AI');
    else await expect(more).toHaveCount(0);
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

const DAY = 86_400_000;
const saved = (id: number, q: string, hits: Hit[], over: object = {}) => ({
  id, q, key: `k${id}`, at: Date.parse('2026-12-28T17:00:00Z') - (100 - id) * DAY / 100, reported: false,
  paragraphs: [[`What was said about: ${q}`, 1, '.']], sources: [{ n: 1, id: hits[0]!.id, s: 65, title: ['Source 1', 'מקור 1'] }], ...over,
});
const FOUR = ['how can a person be happy when things go badly', 'מהי עבודת התפילה לפי החסידות?', 'what is bittul', 'who was the Tzemach Tzedek'];
const STATUS = { why: null, signed_in: true, left: { day: 3, month: 20 } };

test('what was asked before is listed under the empty box, and opens with its answer at no cost', async ({ page }) => {
  const hits = await near(page);
  let asks = 0;
  page.on('request', (r) => void (r.url() === `${HOST}/v1/answers` && r.method() === 'POST' && asks++));
  await worker(page, { hits, status: STATUS, saved: FOUR.map((q, k) => saved(9 - k, q, hits)) });
  await page.goto('/search');
  const list = page.getByTestId('history');
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await expect(list.getByRole('button', { name: 'Delete all' })).toHaveCount(0);
  if (process.env['SHOTS']) await page.screenshot({ path: `${process.env['SHOTS']}/history.png` });
  await list.getByRole('button', { name: 'All 4 questions' }).click();
  const last = list.getByRole('link', { name: 'Tzemach Tzedek' });
  await last.click();
  const box = page.getByTestId('answer');
  await expect(box.getByText('Your saved answer from December 27. Kept until January 26.')).toBeFocused();
  await expect(box.getByText('What was said about: who was the Tzemach Tzedek')).toBeVisible();
  await expect(box.getByRole('button', { name: 'Answer with AI' })).toHaveCount(0);
  await expect(page).toHaveURL(/q=who/);
  if (process.env['SHOTS']) await page.screenshot({ path: `${process.env['SHOTS']}/saved.png` });
  // Back to the list as it was, at the question.
  await page.goBack();
  await expect(last).toBeFocused();
  // Typed, and in quotation marks, which searches by words alone: it is the same question.
  await page.getByRole('searchbox').fill('"What is Bittul?"');
  await expect(box.getByText('What was said about: what is bittul')).toBeVisible();
  await page.getByRole('searchbox').fill('What is Bittul? And joy');
  await expect(box.getByText('What was said about')).toHaveCount(0);
  expect(asks).toBe(0);
});

test('a question is deleted once it is confirmed and the server has done it', async ({ page }) => {
  const hits = await near(page);
  await worker(page, { hits, status: STATUS, saved: FOUR.slice(0, 3).map((q, k) => saved(9 - k, q, hits)) });
  const calls: string[] = [];
  let ok = false;
  await page.route(`${HOST}/v1/saved?*`, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, DELETE' } });
    calls.push(new URL(r.request().url()).search);
    return r.fulfill({ status: ok ? 200 : 503, json: {}, headers: cors });
  });
  await page.goto('/search');
  const list = page.getByTestId('history');
  await list.getByRole('button', { name: `Delete the question: ${FOUR[0]}` }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete this question' });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  if (process.env['SHOTS']) await page.screenshot({ path: `${process.env['SHOTS']}/delete.png` });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(calls).toEqual([]);
  await list.getByRole('button', { name: `Delete the question: ${FOUR[0]}` }).click();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(/Not deleted/);
  await expect(list.getByRole('listitem')).toHaveCount(3);
  ok = true;
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByRole('link').first()).toBeFocused();
  await expect(list.getByRole('status')).toHaveText('Deleted.');
  await list.getByRole('button', { name: 'Delete all' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(list.getByRole('heading')).toHaveCount(0);
  await expect(page.getByRole('searchbox')).toBeFocused();
  expect(calls).toEqual(['?id=9', '?id=9', '?all=1']);
});

test('a new answer is saved; a reported one stays, marked, and can be asked again', async ({ page }) => {
  const hits = await near(page);
  const body = { ...saved(20, FOUR[0]!, hits), left: { day: 2, month: 19 } };
  await worker(page, { hits, status: STATUS, answer: { status: 200, body } });
  await page.route(`${HOST}/v1/reports`, (r) => r.fulfill({ json: { ok: true }, headers: cors }));
  await page.goto('/search');
  const search = page.getByRole('searchbox');
  await expect(search).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Your recent questions' })).toHaveCount(0);
  await search.fill(FOUR[0]!);
  const box = page.getByTestId('answer');
  await expect(box.getByText('saved for you for 30 days')).toBeVisible();
  await box.getByRole('button', { name: 'Answer with AI' }).click();
  await box.getByRole('button', { name: 'Report this answer' }).click();
  await expect(box.getByText('Your own copy stays')).toBeVisible();
  await search.fill('');
  await page.getByTestId('history').getByRole('link', { name: 'happy' }).click();
  await expect(box.getByText('Your own copy stays')).toBeVisible();
  if (process.env['SHOTS']) await page.screenshot({ path: `${process.env['SHOTS']}/reported.png` });
  await box.getByRole('button', { name: 'Ask again' }).click();
  await expect(box.getByRole('button', { name: 'Report this answer' })).toBeVisible();
  await expect(box.getByText('Your own copy stays')).toHaveCount(0);
});

test('a search for this week’s parsha says which one it was, and shows the answer saved under its name', async ({ page }) => {
  const hits = await near(page);
  const name = 'What is said in Parshas Shemos?';
  await worker(page, {
    hits, status: { why: null, signed_in: true, left: { day: 5, month: 30 } }, meant: { q: name, name: ['Parshas Shemos', 'פרשת שמות'], sids: ['parsha:shemos'], israel: false },
    saved: [{ id: 3, key: 'k3', at: Date.now(), q: name, reported: false, link: null, paragraphs: [['It begins with the names', 1, '.']], sources: [{ n: 1, id: hits[0]!.id, s: 65, title: ['Source', 'מקור'] }] }],
  });
  await page.goto('/search?q=' + encodeURIComponent('What is said in this week’s parsha?'));
  const line = page.getByTestId('meant');
  await expect(line).toContainText(`Searched for: ${name} (as read outside Israel)`);
  await expect(line.getByRole('link', { name: /^All \d+ recordings on Shemos$/ })).toHaveAttribute('href', '/browse?parsha=shemos');
  await expect(page.getByText('It begins with the names')).toBeVisible();
  if (process.env['SHOTS']) await page.screenshot({ path: `${process.env['SHOTS']}/meant.png` });
});
