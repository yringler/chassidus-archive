/** tanya: a chapter's text page (`site:text`) exists only where a class of the site has places, and links go only there. */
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
const other = base.rows.find((r) => !rows.includes(r))!;
const route = { path: '/likkutei-amarim/:n/text/', module: 'site:text', params: { work: 'work:tanya/likkutei_amarim' } } as unknown as RouteConfig;
const chapter = (...os: number[]): FollowChapter => ({
  sid: LA27, source: 'S', copyright: 'C & D', license: 'L', paras: [{ p: 1, text: 'א <ב>' }, { p: 2, text: 'ג' }],
  classes: os.map((o) => ({ o, visits: [{ s: 5, e: 9, p: 2, reads: [[5, 9, 0, 1]] }], away: [] })),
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

  it('is not there for a class that the site does not show', () => {
    expect(text.pages(route, site(new Map([[LA27, chapter(other.o)]])))).toEqual([]);
  });

  it('has every paragraph, the credit and the notice, and the player finds it by recording', () => {
    const r = rows[0]!;
    const ctx = site(new Map([[LA27, chapter(r.o, other.o)]]));
    const [page] = text.pages(route, ctx);
    expect(page?.path).toBe('/likkutei-amarim/27/text/');
    expect(textHref(ctx, LA27)).toBe('/tanya/likkutei-amarim/27/text/');
    const html = text.render(page!, route, ctx);
    expect(html.match(/class="tn-p"/g)).toHaveLength(2);
    expect(html).toContain('א &lt;ב&gt;');
    expect(html).toContain('C &amp; D');
    expect(html).toContain('Places found by computer');
    expect(JSON.stringify([...ctx.shards.values()])).toContain(r.id);
  });
});
