/** A public playlist's page `/p/<slug>`: heard by anyone, saved by who signs in, with the Worker that keeps them (apps/search) stood in for. */
import { expect, test, type Page } from '@playwright/test';

const HOST = 'https://search.shiurim.torahlearningtools.com';
const cors = { 'access-control-allow-origin': 'http://127.0.0.1:' + (process.env['TLT_EXPLORE_PORT'] ?? 8794), 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, DELETE' };
const shot = async (page: Page, name: string) => void (process.env['SHOTS'] && (await page.screenshot({ path: `${process.env['SHOTS']}/${name}.png`, fullPage: true })));

/** Five minutes of silence, for any recording. */
function silence(): Buffer {
  const rate = 3000;
  const n = rate * 300;
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate, 28); h.writeUInt16LE(1, 32); h.writeUInt16LE(8, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  return Buffer.concat([h, Buffer.alloc(n, 128)]);
}
const audio = (page: Page) => {
  const all = silence();
  return page.route((u) => /\.(mp3|m4a|ogg|opus|wav)$/i.test(u.pathname), (r) => {
    const from = Number(/bytes=(\d+)/.exec(r.request().headers()['range'] ?? '')?.[1] ?? 0);
    return r.fulfill({ status: 206, contentType: 'audio/wav', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${all.length - 1}/${all.length}` }, body: all.subarray(from) });
  });
};

/** What was sent, and who is signed in. */
async function open(page: Page, by: { signedIn: boolean; gone?: boolean }): Promise<unknown[]> {
  const { id } = (await (await page.request.get('/data/v1/recordings/index.json')).json()) as { id: string[] };
  const part = (id: string, i: number, s: number, title: [string | null, string | null], lang: string) => ({ id, i, s, e: s + 200, title, lang });
  const list = { topic: 'Joy', n: 1, at: Date.now(), langs: ['en', 'he'], parts: [part(id[0]!, 1, 65, ['Joy breaks walls', 'שמחה פורצת גדר'], 'en'), part('gone', 1, 5, ['Not here now', null], 'en'), part(id[1]!, 2, 10, [null, 'עבודה בשמחה'], 'he')] };
  const sent: unknown[] = [];
  await page.route(`${HOST}/v1/playlists/shared?slug=*`, (r) => r.fulfill({ ...(by.gone ? { status: 404, json: {} } : { json: list }), headers: { 'access-control-allow-origin': '*' } }));
  for (const path of ['playlists', 'reports'])
    await page.route(`${HOST}/v1/${path}`, (r) => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      sent.push(r.request().postDataJSON());
      return path === 'playlists' && !by.signedIn ? r.fulfill({ status: 401, json: { error: 'signin' }, headers: cors }) : r.fulfill({ json: { ok: true, id: 1 }, headers: cors });
    });
  return sent;
}

test('the link plays the parts for anyone, and can be reported', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const sent = await open(page, { signedIn: false });
  await audio(page);
  expect((await page.request.get('/p/abcdefgh2345')).headers()['x-robots-tag']).toBe('noindex');
  await page.goto('/p/abcdefgh2345');
  const box = page.getByTestId('playlist');
  await expect(box.getByRole('heading', { level: 1, name: 'Joy' })).toBeVisible();
  await expect(box.getByText('3 parts · 10 min · English, Hebrew')).toBeVisible();
  await expect(box.getByRole('note')).toContainText('AI chose these parts');
  await expect(box.getByText('This recording is no longer here.')).toHaveCount(1);
  await expect(box.getByRole('link', { name: 'Whole class' }).first()).toHaveAttribute('href', /\/r\/.+\?t=65$/);
  await shot(page, 'playlist-phone');
  await box.getByTestId('play-all').click();
  await expect(page.getByTestId('bar-title')).toHaveText('Joy breaks walls');
  await expect(page.getByTestId('bar-time')).toHaveText(/^0:0\d \/ 3:20$/);
  await expect(box.locator('li[aria-current]')).toHaveCount(1);
  await expect(page.getByText('Joy · part 1 of 3')).toBeVisible();
  await shot(page, 'playlist-playing');
  // At its end the next one, past the one that is gone.
  await page.getByRole('slider', { name: 'Position' }).fill('199');
  await expect(page.getByTestId('bar-title')).toHaveText('עבודה בשמחה');
  await expect(page.getByTestId('bar-time')).toHaveText(/^0:0\d \/ 3:20$/);
  await expect(page.getByText('Joy · part 3 of 3')).toBeVisible();
  await page.setViewportSize({ width: 1000, height: 844 });
  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(page.getByTestId('bar-title')).toHaveText('Joy breaks walls');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /^tlt:(pos|done):/.test(k)))).toEqual([]);
  await box.getByRole('button', { name: 'Report this playlist' }).click();
  await expect(box.getByText('Reported. Thank you.')).toBeVisible();
  expect(sent).toEqual([{ playlist: 'abcdefgh2345' }]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('/p/abcdefgh2345?lang=he');
  await expect(box.getByRole('button', { name: 'לשמור ולקבל עוד' })).toBeVisible();
  await shot(page, 'playlist-phone-he');
});

test('saving asks to sign in, and goes on by itself after that, once', async ({ page }) => {
  const by = { signedIn: false };
  const sent = await open(page, by);
  await page.route('https://accounts.torahlearningtools.com/**', (r) => r.fulfill({ contentType: 'text/html', body: 'sign in' }));
  await page.goto('/p/abcdefgh2345');
  await expect(page.getByRole('button', { name: 'Save and get more' })).toBeVisible();
  expect(sent).toEqual([]);
  await page.getByRole('button', { name: 'Save and get more' }).click();
  await page.waitForURL(/accounts\.torahlearningtools\.com\/sign-in\?to=.*%2Fp%2Fabcdefgh2345$/);
  by.signedIn = true;
  await page.goto('/p/abcdefgh2345');
  await expect(page.getByRole('link', { name: 'Open my playlists' })).toBeVisible();
  expect(sent).toEqual([{ from: 'abcdefgh2345' }, { from: 'abcdefgh2345' }]);
  await shot(page, 'playlist-saved');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Save and get more' })).toBeVisible();
  expect(sent).toHaveLength(2);
});

test('a link that leads to nothing says so', async ({ page }) => {
  await open(page, { signedIn: false, gone: true });
  await page.goto('/p/abcdefgh2345');
  await expect(page.getByRole('heading', { level: 1, name: 'This playlist isn’t here' })).toBeVisible();
});
