// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { headOf, withHead, type Env } from '../../src/shared-worker';

const SHELL = '<head><title>Explore · סייר</title>\n<meta name="description" content="x" /></head><div id="app"></div>';
const env: Env = { ASSETS: { fetch: async () => new Response(SHELL, { headers: { etag: 'x', 'content-security-policy': "default-src 'self'" } }) }, SEARCH_HOST: 's.example', HOME_HOST: 'h.example', NAME_EN: 'Archive', NAME_HE: 'ארכיון' };
const get = (status: number, body: unknown = {}) => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
  return worker.fetch(new Request('https://e.example/a/abcdefgh2345'), env);
};
afterEach(() => vi.unstubAllGlobals());

describe('the head of a public answer', () => {
  it('has the question, and says first that AI wrote the answer', () => {
    const h = headOf({ q: 'What is joy?', paragraphs: [['Joy breaks walls', 1, '.'], ['And more.']] });
    expect(h).toEqual({ title: 'What is joy?', description: 'Written by AI, may be mistaken. Hear the classes it came from. Joy breaks walls. And more.', lang: 'en' });
    expect(headOf({ q: 'מהי שמחה?', paragraphs: [['שמחה']] })).toMatchObject({ lang: 'he', description: expect.stringMatching(/^תשובה שנכתבה בידי AI/) });
  });
  it('lets nothing of the question out as markup, nor as a pattern', () => {
    const html = withHead(SHELL, { q: '</title><script>x</script> $& "a"', paragraphs: [['<b>']] }, 'https://e/a/x', env);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>');
    expect(html).toContain('$&#38; &#34;a&#34;</title>');
  });
});

describe('the Worker', () => {
  it('gives the shell with the answer in its head, not for search engines', async () => {
    const r = await get(200, { q: 'What is joy?', paragraphs: [['Joy.']] });
    const html = await r.text();
    expect(r.status).toBe(200);
    expect(html).toContain('<meta property="og:title" content="What is joy?" />');
    expect(html).toContain('<div id="app">');
    expect([r.headers.get('x-robots-tag'), r.headers.get('etag'), r.headers.get('content-security-policy')]).toEqual(['noindex', null, "default-src 'self'"]);
  });
  it('says 404 for a link that leads to nothing, and leaves the page to the app when it is not known', async () => {
    const gone = await get(404);
    expect(gone.status).toBe(404);
    expect(await gone.text()).toContain('This answer isn’t here');
    const down = await get(503);
    expect(down.status).toBe(200);
    expect(await down.text()).toBe(SHELL);
  });
});
