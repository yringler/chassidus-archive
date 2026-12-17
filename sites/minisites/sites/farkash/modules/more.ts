/**
 * `/more/`: his classes that no other door of the site takes (the home's doors are by sefer, the Yiddish
 * talks, the weekly shiur and farbrengens), grouped by series (`series_id`: on video.chasidut.net, the
 * site's subcategory), each series' parts in class order. Today these are chasidut.net maamarim the
 * data gives no Sefer HaMaamarim work (Zachor 5680, Basi LeGani 5721, Hayoshev BaGanim 5711) and a
 * farbrengen the site filed under Torah Or (docs/minisites/chasidut-default.md).
 * params: where, intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { secId, sections, seriesName, sortInClass, type Sec } from '../../../framework/modules/util';
import { params } from './lib';

const more: ModuleDef = {
  name: 'site:more',
  pages: (route) => [{ path: route.path, vars: {}, title: route.title ?? { he: 'עוד שיעורים', en: 'More classes' } }],
  render(page, route, ctx) {
    const p = params(route);
    const rows = ctx.filter(ctx.rows, p['where']);
    const by = new Map<string, RecordingDetail[]>();
    for (const r of rows) by.set(r.series_id ?? '', [...(by.get(r.series_id ?? '') ?? []), r]);
    const secs: Sec[] = [...by.entries()]
      .sort((a, b) => (b[1].length - a[1].length) || a[0].localeCompare(b[0]))
      .map(([id, rs]) => ({
        id: secId('g-', id || 'other'), label: `<span dir="auto">${esc(id ? seriesName(ctx, id) : ctx.t('other'))}</span>`,
        count: rs.length, hours: ctx.stats(rs).h, body: ctx.list(sortInClass(rs), { toolbar: false }),
      }));
    const intro = p['intro'] as Bilingual | undefined;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro ? `<p class="fk-intro">${ctx.b(intro)}</p>` : ''}${sections(ctx, secs)}`;
  },
};
export default more;
