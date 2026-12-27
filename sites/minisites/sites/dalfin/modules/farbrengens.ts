/**
 * `/farbrengens/`: his farbrengens by the day of the year (`cal`), under the months from Tishrei; an evening in several
 * videos (`event.key`) is one entry with its parts in order; the ones with no day in the data last, by the year posted.
 * params: intro: {he,en}
 */
import type { RecordingDetail } from '@tlt/data/types';
import { pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { monthHtml, MONTH_ORDER, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { byPosted, calRank, checkReach, dayOf, farbrengenRows, groupBy, intro, list, monthOf, params, postedYear, yearHtml } from './lib';

/** One day's farbrengens: an evening of several parts under its own line, single videos together, earliest first. */
function day(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const evs = [...groupBy(rows, (r) => r.event?.key ?? '')];
  const many = evs.filter(([k, rs]) => k && rs.length > 1).sort((a, b) => byPosted(a[1][0] as RecordingDetail, b[1][0] as RecordingDetail));
  const single = evs.filter(([k, rs]) => !(k && rs.length > 1)).flatMap(([, rs]) => rs).sort(byPosted);
  const one = many.map(([, rs]) => {
    const y = rs.map((r) => r.class_date?.taught_year).find((x) => x != null);
    const head = `${y ? `${yearHtml(y)}, ` : ''}${ctx.b({ en: 'one evening in', he: 'ערב אחד ב־' })} ${num(rs.length)} ${ctx.b({ en: 'videos', he: 'סרטונים' })}`;
    return `<h4 class="df-ev">${head}</h4>${list(ctx, [...rs].sort((a, b) => (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || byPosted(a, b)))}`;
  }).join('');
  return one + (single.length ? `${many.length ? `<h4 class="df-ev">${ctx.b({ en: 'Single videos', he: 'סרטונים בודדים' })}</h4>` : ''}${list(ctx, single)}` : '');
}

const mod: ModuleDef = {
  name: 'site:farbrengens',
  pages(route, ctx) {
    checkReach(ctx);
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const rows = farbrengenRows(ctx);
    const days = groupBy(rows, (r) => dayOf(ctx, r) ?? '');
    const byMonth = new Map<string, string[]>();
    for (const d of [...days.keys()].filter((k) => k).sort((a, b) => calRank(ctx, a) - calRank(ctx, b))) {
      const m = monthOf(ctx, d) ?? '';
      byMonth.set(m, [...(byMonth.get(m) ?? []), d]);
    }
    const secs: Sec[] = [...MONTH_ORDER, ''].filter((m) => byMonth.has(m)).map((m) => {
      const ds = byMonth.get(m) as string[];
      const rs = ds.flatMap((d) => days.get(d) as RecordingDetail[]);
      const body = ds.map((d) => `<h3 class="df-day">${ctx.subjectHtml(d)} <span class="ms-n">${num((days.get(d) as RecordingDetail[]).length)}</span></h3>${day(ctx, days.get(d) as RecordingDetail[])}`).join('');
      return { id: `m-${m || 'other'}`, label: m ? monthHtml(ctx, m) : ctx.b({ en: 'Seasons', he: 'תקופות' }), count: rs.length, hours: ctx.stats(rs).h, body };
    });
    const none = days.get('') ?? [];
    if (none.length) {
      const ys = [...groupBy(none, postedYear)].sort((a, b) => a[0].localeCompare(b[0]));
      secs.push({ id: 'm-none', label: ctx.b({ en: 'Day not given in the data', he: 'היום לא מצוין בנתונים' }), count: none.length, hours: ctx.stats(none).h, body: ys.map(([y, rs]) => `<h3 class="df-day">${ctx.b({ en: `Posted in ${y}`, he: `פורסם ב־${y}` })} <span class="ms-n">${num(rs.length)}</span></h3>${list(ctx, [...rs].sort(byPosted))}`).join('') });
    }
    const n = secs.reduce((a, s) => a + s.count, 0);
    if (n !== rows.length) throw new Error(`dalfin /farbrengens/: groups hold ${n} of ${rows.length}`);
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro(ctx, params(route))}<div data-ms-queue>${sections(ctx, secs, { closed: true })}</div>`;
  },
};
export default mod;
