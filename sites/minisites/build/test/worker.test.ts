import { describe, expect, it } from 'vitest';
import worker, { effectiveDate, localParts, targetFor } from '../../src/worker';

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
});
