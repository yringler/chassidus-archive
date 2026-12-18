/**
 * Before the Yom Tov: `/moadim/` the days and seasons his classes are tagged with (`cal` with role "occasion",
 * lib.occasionsOf), in calendar order, the visitor's month marked (site.json `local_date`, `data-month`);
 * `/moadim/:cal/` one occasion (`ctx.sectionKey`, the key the moadim site uses), its classes by series.
 * params: intro?: {he,en}; moadim?: "/moadim/:occ/", moadim_month?: "/moadim/month/:month/" (the same occasion with
 *   every teacher on the moadim site, keyed as moadim keys it: `ctx.sectionKey`)
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { inSeries, monthKey, occasions, occHref, onMoadim, params, rowX, seriesHref, seriesLabel, yearNote } from './lib';

const moadim: ModuleDef = {
  name: 'site:moadim',
  pages(route, ctx) {
    if (!route.path.includes(':cal')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'מועדים', en: 'Yom Tov' } }];
    return occasions(ctx).map(([sid]) => {
      const s = ctx.subject(sid);
      const slug = ctx.sectionKey(sid);
      return { path: route.path.replace(':cal', slug), vars: { cal: slug }, title: { he: s?.label_he ?? slug, en: s?.label_en ?? s?.label_he ?? slug }, data: sid };
    });
  },
  render(page, route, ctx) {
    const p = params(route);
    if (typeof page.data !== 'string') {
      const occ = occasions(ctx);
      const tagged = new Set(occ.flatMap(([, rs]) => rs));
      const intro = p['intro'] ? `<p class="rsb-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
      const items = occ.map(([sid, rows]) => {
        const href = occHref(ctx, sid);
        const mk = monthKey(ctx, sid);
        const t = `<span class="rsb-occ-t">${ctx.subjectHtml(sid)}</span>`;
        return `<li${mk ? ` data-month="${esc(mk)}"` : ''}>${href ? `<a href="${esc(href)}">${t}</a>` : t} <span class="ms-n">${ctx.statsHtml(rows)}</span><span class="rsb-now">${ctx.b({ en: 'this month', he: 'החודש' })}</span></li>`;
      }).join('');
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml([...tagged]))}${intro}<ol class="rsb-occ-l">${items}</ol>`;
    }
    const sid = page.data;
    const rows = occasions(ctx).find(([s]) => s === sid)?.[1] ?? [];
    const by = new Map<string, RecordingDetail[]>();
    for (const r of rows) by.set(r.series_id ?? '', [...(by.get(r.series_id ?? '') ?? []), r]);
    const groups = [...by].sort((a, b) => b[1].length - a[1].length);
    let body: string;
    if (groups.length === 1) body = ctx.list(inSeries(rows), { x: rowX });
    else {
      const secs: Sec[] = groups.map(([id, rs]) => {
        const href = id ? seriesHref(ctx, id) : null;
        const links = href ? `<a href="${esc(href)}">${ctx.b({ en: 'The whole series', he: 'כל הסדרה' })} <span aria-hidden="true">→</span></a>` : '';
        return { id: secId('s-', id || 'x'), label: id ? seriesLabel(ctx, id) : ctx.b({ en: 'Other classes', he: 'שיעורים נוספים' }), count: rs.length, hours: ctx.stats(rs).h, body: ctx.list(inSeries(rs), { x: rowX }), ...(links ? { links } : {}) };
      });
      body = sections(ctx, secs, {});
    }
    const s = ctx.subject(sid);
    const pat = s?.cal_kind === 'month' ? p['moadim_month'] : p['moadim'];
    const mo = typeof pat === 'string' && onMoadim(ctx, sid) ? pat.replace(/:[a-z]+/, encodeURIComponent(ctx.sectionKey(sid))) : null;
    const out = mo ? `<p class="rsb-chips"><a class="rsb-chip" href="${esc(mo)}">${ctx.b({ en: 'This day with every teacher, on Moadim', he: 'היום הזה אצל כל מגידי השיעור, באתר המועדים' })} <span aria-hidden="true">→</span></a></p>` : '';
    return `${pageHead(ctx, ctx.subjectHtml(sid), ctx.statsHtml(rows))}${out}${body}${yearNote(ctx)}`;
  },
};
export default moadim;
