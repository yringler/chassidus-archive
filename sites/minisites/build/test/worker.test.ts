import { describe, expect, it } from 'vitest';
import worker, { effectiveDate, localParts, movedTargets, targetFor } from '../../src/worker';

const today = { from: '2026-12-01', to: '2026-12-03', p: ['/yomi/d/a/', '/yomi/d/b/', '/yomi/d/c/'] };

describe('worker date logic', () => {
  it('rolls over at 18:00 local', () => {
    expect(effectiveDate('2026-12-01', 17)).toBe('2026-12-01');
    expect(effectiveDate('2026-12-01', 18)).toBe('2026-12-02');
    expect(effectiveDate('2026-12-31', 23)).toBe('2027-01-01');
  });
  it('reads the local date in the visitor zone', () => {
    const t = new Date('2026-12-02T04:00:00Z'); // 23:00 in New York on the 1st, 06:00 in Jerusalem on the 2nd
    expect(localParts(t, 'America/New_York')).toEqual({ date: '2026-12-01', hour: 23 });
    expect(localParts(t, 'Asia/Jerusalem')).toEqual({ date: '2026-12-02', hour: 6 });
    expect(localParts(t, 'Not/AZone').date).toBe('2026-12-02');
    const ny = localParts(t, 'America/New_York');
    expect(targetFor(today, effectiveDate(ny.date, ny.hour))).toBe('/yomi/d/b/');
  });
  it('returns null outside the file', () => {
    expect(targetFor(today, '2026-11-30')).toBeNull();
    expect(targetFor(today, '2026-12-04')).toBeNull();
  });
  it('redirects /<slug>/today and serves themed 404s', async () => {
    const assets = {
      fetch: async (r: Request | string) => {
        const p = new URL(typeof r === 'string' ? r : r.url).pathname;
        if (p === '/yomi/_/data/today.json') return new Response(JSON.stringify(today));
        if (p === '/yomi/404.html') return new Response('themed');
        return new Response('', { status: 404 });
      },
    };
    const env = { ASSETS: assets };
    const r = await worker.fetch(new Request('https://x.test/yomi/today?date=2026-12-02&hour=19'), env);
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('https://x.test/yomi/d/c/');
    const t = await worker.fetch(new Request('https://x.test/today?date=2026-12-01&hour=9'), env);
    expect(t.headers.get('location')).toBe('https://x.test/yomi/d/a/');
    const nf = await worker.fetch(new Request('https://x.test/yomi/nope/'), env);
    expect(nf.status).toBe(404);
    expect(await nf.text()).toBe('themed');
  });
  it('sends the address of a removed page to where its content is now', async () => {
    const moved = { exact: { '/e/5784-03-19-8/': '/day/03-19/5780s/#r12' }, patterns: [['^/e/\\d+-(\\d\\d-\\d\\d)-', '/day/$1/'], ['^/e/', '/days/']] as [string, string][] };
    expect(movedTargets(moved, '/e/5784-03-19-8/')).toEqual(['/day/03-19/5780s/#r12', '/day/03-19/', '/days/']);
    expect(movedTargets(moved, '/who/8/')).toEqual([]);
    expect(movedTargets(moved, 'constructor')).toEqual([]);
    const pages = ['/fb/day/03-19/', '/fb/day/03-19/5780s/', '/fb/days/'];
    const assets = {
      fetch: async (r: Request | string) => {
        const p = new URL(typeof r === 'string' ? r : r.url).pathname;
        if (p === '/fb/_/data/moved.json') return new Response(JSON.stringify(moved));
        if (p === '/fb/404.html' || pages.includes(p)) return new Response('page');
        return new Response('', { status: 404 });
      },
    };
    const get = (p: string) => worker.fetch(new Request(`https://x.test${p}`), { ASSETS: assets });
    const to = async (p: string) => (await get(p)).headers.get('location');
    expect((await get('/fb/e/5784-03-19-8/')).status).toBe(302);
    expect(await to('/fb/e/5784-03-19-8/')).toBe('https://x.test/fb/day/03-19/5780s/#r12');
    // Without the trailing slash, with a query, by pattern, and past a pattern target that has no page.
    expect(await to('/fb/e/5784-03-19-8')).toBe('https://x.test/fb/day/03-19/5780s/#r12');
    expect(await to('/fb/e/5784-03-19-8/?lang=he')).toBe('https://x.test/fb/day/03-19/5780s/?lang=he#r12');
    expect(await to('/fb/e/5712-03-19-44-2/')).toBe('https://x.test/fb/day/03-19/');
    expect(await to('/fb/e/5712-06-30-44/')).toBe('https://x.test/fb/days/');
    expect((await get('/fb/who/nope/')).status).toBe(404);
    expect((await get('/other/e/5784-03-19-8/')).status).toBe(404);
  });
});
