/**
 * His year (`cal`, any `cal_role`). `/year/`: the year as a grid of days (each day with recordings
 * links to it on its month's page), the months with their counts, and the rows on a season that has
 * no month in the data (Bein HaMetzarim, Sefiras HaOmer) under their own headings.
 * `/year/:month/`: that month's recordings under their day (lib.headIn), farbrengens first, each row
 * labelled with the year it was given (`class_date.taught_year`). A row on two months is on both pages.
 * params: intro?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec } from '../../../build/context';
import { monthName, MONTH_ORDER, sections, sortInClass, yearCalGrid, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { calRank, calsOf, headId, headIn, isFarb, monthOf, monthsOf, params, SEP, t2, taught, yearRows, yearX, type Row } from './lib';

function monthRows(ctx: Parameters<ModuleDef['render']>[2], mm: string): Row[] {
  return yearRows(ctx).filter((r) => monthsOf(ctx, r).includes(mm));
}

/** Rows on no month: only a season the data gives no month. */
function seasonOnly(ctx: Parameters<ModuleDef['render']>[2]): Row[] {
  return yearRows(ctx).filter((r) => monthsOf(ctx, r).length === 0);
}

/** Farbrengens first, then classes; each by the year given, then class order. */
function ordered(rows: Row[]): Row[] {
  const by = (rs: Row[]) => sortInClass(rs).sort((a, b) => (taught(a) ?? 1e5) - (taught(b) ?? 1e5));
  return [...by(rows.filter(isFarb)), ...by(rows.filter((r) => !isFarb(r)))];
}

function dayList(ctx: Parameters<ModuleDef['render']>[2], rows: Row[]): string {
  const f = rows.filter(isFarb);
  const c = rows.filter((r) => !isFarb(r));
  const part = (title: string, rs: Row[]) => (rs.length ? `<h3 class="rn-kind">${title} <span class="ms-n">${num(rs.length)}</span></h3>${ctx.list(ordered(rs), { x: yearX, toolbar: rs.length > 1 })}` : '');
  if (!f.length || !c.length) return ctx.list(ordered(rows), { x: yearX });
  return part(t2('Farbrengens', 'התוועדויות'), f) + part(t2('Classes', 'שיעורים'), c);
}

const year: ModuleDef = {
  name: 'site:year',
  pages(route, ctx) {
    if (!route.path.includes(':month')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'השנה', en: 'The year' } }];
    return MONTH_ORDER.filter((mm) => monthRows(ctx, mm).length).map((mm): PageSpec => ({
      path: route.path.replace(':month', mm), vars: { month: mm }, title: monthName(ctx, mm), data: mm,
    }));
  },
  render(page, route, ctx) {
    const p = params(route);
    const monthHref = (mm: string) => `${ctx.base}${route.path.replace(':month/', '')}${mm}/`;
    if (typeof page.data !== 'string') {
      const all = yearRows(ctx);
      const base = `${ctx.base}${route.path}`;
      const days = new Map<string, { n: number; href: string }>();
      // A day's count is the rows under that day's heading on its month's page (lib.headIn), so the cell opens what it counts.
      for (const r of all) {
        for (const mm of monthsOf(ctx, r)) {
          const c = headIn(ctx, r, mm);
          const m = /^cal:(\d\d-\d\d)$/.exec(c);
          if (!m) continue;
          const k = m[1] as string;
          days.set(k, { n: (days.get(k)?.n ?? 0) + 1, href: `${base}${mm}/#${headId(c, mm)}` });
        }
      }
      const months = MONTH_ORDER.filter((mm) => monthRows(ctx, mm).length);
      const tiles = months.map((mm) => {
        const rs = monthRows(ctx, mm);
        const nf = rs.filter(isFarb).length;
        const farb = nf ? `${SEP}${t2(`${num(nf)} at farbrengens`, `${num(nf)} מהתוועדויות`)}` : '';
        return `<li><a href="${esc(monthHref(mm))}"><span class="rn-month-t">${ctx.b(monthName(ctx, mm))}</span> <span class="ms-n">${ctx.statsHtml(rs)}${farb}</span></a></li>`;
      }).join('');
      const so = seasonOnly(ctx);
      const seasons = new Map<string, Row[]>();
      for (const r of so) {
        const s = calsOf(ctx, r).find((c) => monthOf(ctx, c) === null) as string;
        seasons.set(s, [...(seasons.get(s) ?? []), r]);
      }
      const secs: Sec[] = [...seasons].sort((a, b) => calRank(ctx, a[0]) - calRank(ctx, b[0])).map(([sid, rs]) => ({
        id: `s-${sid.slice(4).replace(/_/g, '-')}`, label: ctx.subjectHtml(sid), count: rs.length, hours: ctx.stats(rs).h, body: dayList(ctx, rs),
      }));
      const seasonHtml = secs.length
        ? `<section class="rn-sec"><h2>${t2('Seasons', 'תקופות')}</h2><p class="rn-intro">${t2('Classes the data ties to a season but to no month.', 'שיעורים שהנתונים קושרים לתקופה ולא לחודש.')}</p>${sections(ctx, secs, { index: 'none', closed: true })}</section>`
        : '';
      const intro = p['intro'] ? `<p class="rn-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro}
<section class="rn-sec"><h2>${t2('Month by month', 'חודש בחודשו')}</h2><ol class="rn-months">${tiles}</ol></section>
<section class="rn-sec rn-yeargrid"><h2>${t2('Day by day', 'יום ביומו')}</h2><p class="rn-intro">${t2('Every day with recordings; the number counts them.', 'כל יום שיש בו הקלטות; המספר סופר אותן.')}</p>${yearCalGrid(ctx, days, monthHref)}</section>
${seasonHtml}`;
    }
    const mm = page.data;
    const rows = monthRows(ctx, mm);
    const heads = new Map<string, Row[]>();
    for (const r of rows) {
      const h = headIn(ctx, r, mm);
      heads.set(h, [...(heads.get(h) ?? []), r]);
    }
    const order = [...heads.keys()].sort((a, b) => (a === `cal:${mm}` ? 1e12 : calRank(ctx, a)) - (b === `cal:${mm}` ? 1e12 : calRank(ctx, b)));
    const secs: Sec[] = order.map((h) => {
      const rs = heads.get(h) ?? [];
      const label = h === `cal:${mm}` ? t2('During the month', 'במשך החודש') : ctx.subjectHtml(h);
      return { id: headId(h, mm), label, count: rs.length, hours: ctx.stats(rs).h, body: dayList(ctx, rs) };
    });
    const months = MONTH_ORDER.filter((m) => monthRows(ctx, m).length);
    const at = months.indexOf(mm);
    const pn = (m: string | undefined, rel: string) => (m ? `<a class="ms-${rel}" rel="${rel}" href="${esc(monthHref(m))}">${ctx.b(monthName(ctx, m))}</a>` : '<span aria-hidden="true"></span>');
    const note = `<p class="rn-intro">${t2('Farbrengens first, then classes; the number beside a recording is the year it was given, where the data states one.', 'קודם התוועדויות, אחר כך שיעורים; המספר ליד הקלטה הוא השנה שבה נאמרה, כשהנתונים מציינים אותה.')}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${note}${sections(ctx, secs)}<nav class="ms-prevnext">${pn(months[at - 1], 'prev')}${pn(months[at + 1], 'next')}</nav>`;
  },
};
export default year;
