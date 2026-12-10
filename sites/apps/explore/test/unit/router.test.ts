import { describe, expect, it } from 'vitest';
import { applyPatch, href, matchPattern, resolve } from '../../src/lib/router.svelte';
import { ROUTES, SAMPLE_URLS } from '../../src/routes';

describe('router', () => {
  it('matches params and rest segments', () => {
    expect(matchPattern('/speakers/:id', '/speakers/73')).toEqual({ id: '73' });
    expect(matchPattern('/seforim/*path', '/seforim/tanya/likkutei_amarim')).toEqual({ path: 'tanya/likkutei_amarim' });
    expect(matchPattern('/seforim/*path', '/seforim')).toBeNull();
    expect(matchPattern('/', '/x')).toBeNull();
  });
  it('resolves every sample URL to a view, and unknown paths to null', () => {
    for (const u of SAMPLE_URLS) {
      const [p, q] = u.split('?');
      expect(resolve(p!, q ?? ''), u).not.toBeNull();
    }
    expect(resolve('/nope')).toBeNull();
    expect(resolve('/speakers/')?.view).toBe('speaker');
    const views = new Set(ROUTES.map((r) => r.view));
    for (const v of views) expect(SAMPLE_URLS.some((u) => resolve(u.split('?')[0]!)?.view === v), v).toBe(true);
  });
  it('decodes Hebrew paths', () => {
    expect(resolve('/voices/' + encodeURIComponent('תניא'))?.params['slug']).toBe('תניא');
  });
  it('builds query strings', () => {
    expect(href('/browse', { work: ['a', 'b'], q: '', sp: 73, copies: true })).toBe('/browse?work=a&work=b&sp=73&copies=1');
    expect(applyPatch(new URLSearchParams('a=1&b=2'), { a: null }).toString()).toBe('b=2');
  });
});
