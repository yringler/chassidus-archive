/** "Ask the classes" (/ask), with the Worker that gives the answers (apps/search) stood in for. */
import { expect, test, type Page } from '@playwright/test';
import { SOURCES } from '../../src/views/ask/sample';

const HOST = 'https://search.shiurim.torahlearningtools.com';
const cors = { 'access-control-allow-origin': 'http://127.0.0.1:' + (process.env['TLT_EXPLORE_PORT'] ?? 8794), 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type' };
const LEFT = { day: 5, month: 30 };
const Q = 'How can a person be happy?';
const shot = async (page: Page, name: string) => void (process.env['SHOTS'] && (await page.screenshot({ path: `${process.env['SHOTS']}/${name}.png`, fullPage: true })));

/** Stands in for the Worker; returns the questions that were sent to be answered. */
async function worker(page: Page, o: { status: object | null; answer?: { status: number; body: object }; saved?: object[] }): Promise<string[]> {
  const sent: string[] = [];
  await page.route(`${HOST}/v1/saved`, (r) => r.fulfill({ json: { saved: o.saved ?? [] }, headers: cors }));
  await page.route(`${HOST}/v1/answers`, (r) => {
    const m = r.request().method();
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (m === 'GET') return o.status ? r.fulfill({ json: o.status, headers: cors }) : r.fulfill({ status: 503, json: { error: 'off' }, headers: cors });
    sent.push((r.request().postDataJSON() as { q: string }).q);
    return r.fulfill({ status: o.answer?.status ?? 503, json: o.answer?.body ?? { error: 'failed' }, headers: cors });
  });
  return sent;
}
async function body(page: Page): Promise<object> {
  const { id } = (await (await page.request.get('/data/v1/recordings/index.json')).json()) as { id: string[] };
  return { paragraphs: [['Joy comes from what lies deeper than the trouble', 1, '.']], sources: [{ n: 1, id: id[0], s: 65, title: ['Source 1', 'מקור 1'] }], key: 'k1', id: 7, at: Date.now(), left: { day: 4, month: 29 } };
}

test('signed in: a question is written, sent once, and answered under the box, which takes the next one', async ({ page }) => {
  const sent = await worker(page, { status: { why: null, signed_in: true, left: LEFT }, answer: { status: 200, body: await body(page) } });
  await page.goto('/ask');
  const box = page.getByLabel('Your question');
  await expect(page.getByText('5 AI answers left today')).toBeVisible();
  await shot(page, 'ask-in');
  await page.getByRole('button', { name: 'Get an answer' }).click();
  await expect(page.getByText('Ask in a few words more.')).toBeVisible();
  await box.fill(Q);
  await box.press('Enter');
  await expect(page.getByText('Written by AI')).toBeVisible();
  await expect(box).toHaveValue(Q);
  await expect(page.getByRole('link', { name: 'Search the classes for this' })).toHaveAttribute('href', '/search?q=' + encodeURIComponent(Q));
  await expect(page).toHaveURL(/\/ask\?q=How/);
  expect(sent).toEqual([Q]);
  await shot(page, 'ask-answered');
  await page.getByRole('link', { name: 'Ask another question' }).click();
  await expect(box).toHaveValue('');
  await expect(box).toBeFocused();
  // It is listed now, and opens here at no cost.
  await page.getByTestId('history').getByRole('link', { name: Q }).click();
  await expect(page.getByText('Joy comes from')).toBeVisible();
  // Another question over the answer: the answer goes, and nothing is sent before it is asked for.
  await box.fill('What is joy?');
  await expect(page.getByText('Joy comes from')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Get an answer' })).toBeVisible();
  expect(sent).toEqual([Q]);
});

test('without AI: the question goes to the search, sends nothing, and is still in the box on the way back', async ({ page }) => {
  for (const signed_in of [true, false]) {
    const sent = await worker(page, { status: { why: null, signed_in, left: LEFT } });
    await page.goto('/ask');
    await page.getByLabel('Your question').fill(Q);
    await page.getByRole('link', { name: 'Search without AI answer' }).click();
    await expect(page).toHaveURL(/\/search\?q=How/);
    await page.goBack();
    await expect(page.getByLabel('Your question')).toHaveValue(Q);
    expect(sent).toEqual([]);
    await page.unrouteAll();
  }
});

test('signed out: a question in the address is filled in and never sent; signing in comes back to it', async ({ page }) => {
  const sent = await worker(page, { status: { why: null, signed_in: false } });
  await page.goto('/ask');
  await page.getByRole('link', { name: 'Why was the world created?' }).click();
  await expect(page.getByLabel('Your question')).toHaveValue('Why was the world created?');
  const go = page.getByRole('link', { name: 'Sign in to get an answer' });
  const to = new URL(new URL((await go.getAttribute('href'))!).searchParams.get('to')!);
  expect(to.pathname + to.search).toBe('/ask?q=' + encodeURIComponent('Why was the world created?'));
  await shot(page, 'ask-out');
  expect(sent).toEqual([]);
});

test('used up: said at once, and an answer that was written already can still be had', async ({ page }) => {
  const sent = await worker(page, { status: { why: 'day', signed_in: true, left: LEFT }, answer: { status: 429, body: { error: 'day' } } });
  await page.goto('/ask');
  await expect(page.getByText('Today’s AI answers are used up')).toBeVisible();
  await expect(page.getByRole('button', { name: 'See if it was answered' })).toHaveCount(0);
  await page.getByLabel('Your question').fill(Q);
  await page.getByRole('button', { name: 'See if it was answered' }).click();
  await expect(page.getByText('This question has no answer written yet.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Search inside the classes' })).toHaveAttribute('href', '/search?q=' + encodeURIComponent(Q));
  await shot(page, 'ask-used');
  expect(sent).toEqual([Q]);
  await page.unrouteAll();
  await worker(page, { status: { why: 'day', signed_in: true, left: LEFT }, answer: { status: 200, body: await body(page) } });
  await page.goto('/ask?q=' + encodeURIComponent(Q));
  await page.getByRole('button', { name: 'See if it was answered' }).click();
  await expect(page.getByText('Joy comes from')).toBeVisible();
});

test('nothing near, and answers switched off: each says so, and leads to the search', async ({ page }) => {
  await worker(page, { status: { why: null, signed_in: true, left: LEFT }, answer: { status: 200, body: { paragraphs: [], sources: [] } } });
  await page.goto('/ask?q=' + encodeURIComponent('Who won the match?'));
  await page.getByRole('button', { name: 'Get an answer' }).click();
  await expect(page.getByText('Nothing in the classes is close enough')).toBeVisible();
  await expect(page.getByRole('link', { name: 'search titles and teachers' })).toBeVisible();
  await page.unrouteAll();
  await worker(page, { status: null });
  await page.goto('/ask');
  await expect(page.getByText('Answers are off right now.')).toBeVisible();
});

test('Hebrew on a phone: right to left, nothing wider than the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await worker(page, { status: { why: null, signed_in: false } });
  await page.goto('/ask?lang=he');
  await expect(page.getByRole('heading', { level: 1, name: 'שאלו את השיעורים' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'להתחבר כדי לקבל תשובה' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await shot(page, 'ask-he-phone');
});

test('the example of an answer is there when all of its classes are, and its numbers are its sources', async ({ page }) => {
  await worker(page, { status: { why: null, signed_in: false } });
  const ids = [...new Set(SOURCES.map((s) => s.id))];
  let gone = 0;
  await page.route('**/data/v1/recordings/index.json**', async (r) => {
    const x = (await (await r.fetch()).json()) as { id: string[] };
    const all = ids.slice(gone);
    await r.fulfill({ json: { ...x, id: x.id.map((id, k) => (x.id.includes(all[k] ?? '') ? id : (all[k] ?? id))) } });
  });
  await page.goto('/ask');
  const box = page.getByTestId('ask-example');
  await expect(box.getByRole('listitem')).toHaveCount(SOURCES.length);
  await expect(box.getByText('Written by AI')).toBeVisible();
  await shot(page, 'ask-example');
  await page.goto('/ask?lang=he');
  await expect(box.getByText('למה אני מרגיש רחוק')).toBeVisible();
  await shot(page, 'ask-example-he');
  gone = 1;
  await page.goto('/ask?lang=en');
  await expect(page.getByRole('link', { name: 'Sign in to get an answer' })).toBeVisible();
  await expect(box).toHaveCount(0);
});

test('an answer about this week’s parsha says which one, and is listed under its name', async ({ page }) => {
  const name = 'What is said in Parshas Shemos?';
  await worker(page, { status: { why: null, signed_in: true, left: LEFT }, answer: { status: 200, body: { ...(await body(page)), q: name } } });
  await page.goto('/ask');
  const box = page.getByLabel('Your question');
  await box.fill('What is said in this week’s parsha?');
  await box.press('Enter');
  await expect(page.getByTestId('meant')).toHaveText(`Answered for: ${name}`);
  await page.getByRole('link', { name: 'Ask another question' }).click();
  await expect(page.getByTestId('history').getByRole('link', { name })).toBeVisible();
});
