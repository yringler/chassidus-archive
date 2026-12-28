/** tanya: a chapter's text page (`site:text`) exists only where a class has places, and links go only there. */
import { describe, expect, it } from 'vitest';
import type { FollowChapter } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { SiteCtx } from '../../../build/context';
import { loadModel, type Model } from '../../../build/data';
import { FIXTURE_DATA } from '../../../build/paths';
import text, { textHref } from '../modules/text';

const base = loadModel(FIXTURE_DATA);
const LA27 = 'sec:tanya/likkutei_amarim:27';
const rows = base.rows.filter((r) => r.section.includes(LA27));
const route = { path: '/likkutei-amarim/:n/text/', module: 'site:text', params: { work: 'work:tanya/likkutei_amarim' } } as unknown as RouteConfig;
const chapter = (...os: number[]): FollowChapter => ({
  sec: 'tanya/likkutei_amarim:27', book: 'tanya', n: 0, sids: [LA27], title_he: null, part: null, page: '/tanya/likkutei-amarim/27/text/', file: '/tanya/likkutei_amarim.27.json', edition: { en: 'E', he: 'א' }, copyright: 'C & D', license: 'L', paras: 2,
  classes: os.map((o) => ({ o, role: 'main' as const, stays: [[5, 9]] as [number, number][], visits: [{ s: 5, e: 9, p: 2 }], away: [] })),
});
const site = (follow?: Map<string, FollowChapter>): SiteCtx => {
  const m: Model = { ...base, ...(follow ? { follow } : {}) };
  return new SiteCtx({ slug: 'tanya' } as never, m, rows, { cycle: new Map() }, [], [route], { contentDir: '.' });
};

describe('tanya: the text page', () => {
  it('is not there while no language is open', () => {
    const ctx = site();
    expect(text.pages(route, ctx)).toEqual([]);
    expect(textHref(ctx, LA27)).toBeNull();
    expect([...ctx.shards.keys()]).toEqual([]);
  });

  it('is not there for a chapter that no class reads from', () => {
    expect(text.pages(route, site(new Map([['27', chapter()]])))).toEqual([]);
  });

  it('has a link to every paragraph, the credit, the notice, its classes, and where the text is', () => {
    const r = rows[0]!;
    const ctx = site(new Map([['27', chapter(r.o)]]));
    const [page] = text.pages(route, ctx);
    expect(page?.path).toBe('/likkutei-amarim/27/text/');
    expect(page?.vars).toEqual({ n: '27' });
    expect(textHref(ctx, LA27)).toBe('/tanya/likkutei-amarim/27/text/');
    const html = text.render(page!, route, ctx);
    expect(html.match(/href="#p\d"/g)).toHaveLength(2);
    expect(html.match(/id="p\d"/g)).toHaveLength(2);
    expect(html).toContain('data-ms-text="https://texts.shiurim.torahlearningtools.com/tanya/likkutei_amarim.27.json"');
    expect(html).toContain('C &amp; D');
    expect(html).toContain('Expect mistakes');
    expect(JSON.stringify(ctx.shards.get('text-likkutei-amarim-27.json'))).toContain(r.id);
  });
});
