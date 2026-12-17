/**
 * The halacha shiur: `/halacha/` an outline of its areas (chasidut `area`, labels in params.areas), each with its
 * series; `/halacha/:area/` one area: its series (each its own page, `site:series`), then its newest classes.
 * Rows live on the series pages; an area page lists only the rows in no paged series ("Single classes") (AGENTS.md "Pagination and counts").
 * params (on `/halacha/`): areas: [{key, slug, label:{he,en}, sub?:{he,en}}], intro?: {he,en}
 *        (on `/halacha/:area/`): newest?: number (default 5)
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { areaHref, areaRows, areas, checkAreas, newest, pagedSeries, params, rowX, seriesLine, yearNote, type SeriesInfo } from './lib';

const LOOSE = 'rsb-loose';
const LOOSE_L = { en: 'Single classes', he: 'שיעורים בודדים' };

/** An area's series with their own page, and the rows in none of them (listed on the area page itself). */
function split(ctx: SiteCtx, key: string): { ss: SeriesInfo[]; loose: RecordingDetail[] } {
  const ss = pagedSeries(ctx).filter((s) => s.area === key);
  const inS = new Set(ss.flatMap((s) => s.rows.map((r) => r.id)));
  return { ss, loose: areaRows(ctx, key).filter((r) => !inS.has(r.id)) };
}

const halacha: ModuleDef = {
  name: 'site:halacha',
  pages(route, ctx) {
    checkAreas(ctx);
    if (!route.path.includes(':area')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'הלכה', en: 'Halacha' } }];
    return areas(ctx).filter((a) => areaRows(ctx, a.key).length).map((a) => ({
      path: route.path.replace(':area', a.slug), vars: { area: a.slug }, title: a.label, data: a.key,
    }));
  },
  render(page, route, ctx) {
    const all = areas(ctx);
    if (typeof page.data !== 'string') {
      const p = params(route);
      const intro = p['intro'] ? `<p class="rsb-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
      const rows = all.flatMap((a) => areaRows(ctx, a.key));
      const parts = all.map((a) => {
        const rs = areaRows(ctx, a.key);
        if (!rs.length) return '';
        const href = areaHref(ctx, a);
        const { ss, loose } = split(ctx, a.key);
        const t = href ? `<a href="${esc(href)}">${ctx.b(a.label)}</a>` : ctx.b(a.label);
        const lo = loose.length && href ? `<li class="rsb-sl"><a href="${esc(href)}#${LOOSE}">${ctx.b(LOOSE_L)}</a> <span class="ms-n" data-n="${loose.length}">${ctx.statsHtml(loose)}</span></li>` : '';
        return `<section class="rsb-area"><h2>${t} <span class="ms-n">${ctx.statsHtml(rs)}</span></h2>${a.sub ? `<p class="rsb-gsub">${ctx.b(a.sub)}</p>` : ''}<ol class="rsb-sl-l">${ss.map((s) => seriesLine(ctx, s)).join('')}${lo}</ol></section>`;
      }).join('');
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro}<div class="rsb-areas-g">${parts}</div>`;
    }
    const a = all.find((x) => x.key === page.data);
    if (!a) return '';
    const rows = areaRows(ctx, a.key);
    const { ss, loose } = split(ctx, a.key);
    const sub = a.sub ? `<p class="rsb-intro">${ctx.b(a.sub)}</p>` : '';
    const list = `<section class="rsb-sec"><h2>${ctx.b({ en: 'Subjects', he: 'נושאים' })} <span class="ms-n">${ss.length}</span></h2><p class="rsb-gsub">${ctx.b({ en: 'As chasidut.net files them; each opens in the order the classes went up.', he: 'כפי שהם מסודרים בחסידות.נט; כל אחד נפתח לפי סדר העלאת השיעורים.' })}</p><ol class="rsb-sl-l">${ss.map((s) => seriesLine(ctx, s)).join('')}</ol></section>`;
    const lo = loose.length ? `<section class="rsb-sec" id="${LOOSE}"><h2>${ctx.b(LOOSE_L)} <span class="ms-n">${loose.length}</span></h2>${ctx.list(newest(loose), { x: rowX })}</section>` : '';
    const n = typeof params(route)['newest'] === 'number' ? (params(route)['newest'] as number) : 5;
    const latest = newest(rows).slice(0, n);
    const nw = latest.length ? `<section class="rsb-sec"><h2>${ctx.b({ en: 'Newest in this area', he: 'האחרונים בתחום' })}</h2>${ctx.list(latest, { x: rowX })}</section>` : '';
    // the other areas, to move sideways
    const others = all.filter((x) => x.key !== a.key && areaRows(ctx, x.key).length).map((x) => {
      const h = areaHref(ctx, x);
      return h ? `<a class="rsb-chip" href="${esc(h)}">${ctx.b(x.label)}</a>` : '';
    }).join(' ');
    const side = others ? `<nav class="rsb-chips" aria-label="${esc(a.label.en)}">${others}</nav>` : '';
    return `${pageHead(ctx, ctx.b(a.label), ctx.statsHtml(rows))}${sub}${side}${list}${lo}${nw}${yearNote(ctx)}`;
  },
};
export default halacha;
