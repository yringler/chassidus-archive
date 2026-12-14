/**
 * His year (`cal`, `cal_role`, `genre`). `/year/`: the farbrengens by year (`class_date.taught_year`
 * of the farbrengen's rows, the year it was held), the festival talks
 * (`genre:ideas`) by day, and the months as tiles. `/year/:month/`: that month's classes by day,
 * each course once with the count of its sessions on that day.
 */
import { esc, pageHead, type ModuleDef, type PageSpec } from '../../../build/context';
import { calOrder, dayHtml, hebYear, monthName, MONTH_ORDER, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { courseItem, courseOf, courses, dayOf, ideas, monthsOf, sessionList, t2, taughtYears, type Course, type Row } from './lib';

interface MonthPage { mm: string }

function monthRows(ctx: Parameters<ModuleDef['render']>[2], mm: string): Row[] {
  return ctx.rows.filter((r) => monthsOf(r).includes(mm));
}

/** The festival talks under their day (`cal`), each day heading linking to that day on its month page. */
function talkDays(ctx: Parameters<ModuleDef['render']>[2], talks: Row[]): string {
  const days = new Map<string, Row[]>();
  for (const r of talks) {
    const d = dayOf(r) ?? '';
    days.set(d, [...(days.get(d) ?? []), r]);
  }
  return [...days.entries()].map(([d, rs]) => {
    const label = d ? dayHtml(ctx, d) : t2('Other', 'שונות');
    const head = d ? `<a href="${esc(`${ctx.base}/year/${d.slice(4, 6)}/#d-${d.slice(4)}`)}">${label}</a>` : label;
    return `<h3 class="kp-day">${head} <span class="kp-h-n">${ctx.statsHtml(rs)}</span></h3>${sessionList(ctx, rs, { toolbar: false })}`;
  }).join('');
}

const year: ModuleDef = {
  name: 'site:year',
  pages(route, ctx) {
    if (!route.path.includes(':month')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'השנה', en: 'Year' } }];
    return MONTH_ORDER.filter((mm) => monthRows(ctx, mm).length).map((mm): PageSpec => ({
      path: route.path.replace(':month', mm), vars: { month: mm }, title: monthName(ctx, mm), data: { mm } satisfies MonthPage,
    }));
  },
  render(page, route, ctx) {
    const co = courseOf(ctx);
    if (!route.path.includes(':month')) {
      const farb = courses(ctx).filter((c) => c.farbrengen);
      const byYear = new Map<number, Course[]>();
      for (const c of farb) {
        const y = taughtYears(c.rows)[0] ?? 0;
        byYear.set(y, [...(byYear.get(y) ?? []), c]);
      }
      const farbHtml = [...byYear.entries()].sort((a, b) => a[0] - b[0]).map(([y, cs]) =>
        `<li class="kp-yr"><span class="kp-yr-t"><span class="ui-en">${y || '?'}</span><span class="ui-he" lang="he" dir="rtl">${y ? hebYear(y) : '?'}</span></span><ol class="kp-courses">${cs.map((c) => courseItem(ctx, c, { lang: false })).join('')}</ol></li>`).join('');
      const talks = [...ideas(ctx)].sort((a, b) => calOrder(dayOf(a) ?? '') - calOrder(dayOf(b) ?? '') || a.o - b.o);
      const tiles = MONTH_ORDER.map((mm) => {
        const n = monthRows(ctx, mm).length;
        const name = ctx.b(monthName(ctx, mm));
        return n ? `<li class="kp-cell"><a href="${esc(`${ctx.base}/year/${mm}/`)}">${name}<span class="kp-cell-n">${num(n)}</span></a></li>` : `<li class="kp-cell is-empty"><span>${name}</span></li>`;
      }).join('');
      const onDay = ctx.rows.filter((r) => r.cal.length);
      const farbRows = farb.flatMap((c) => c.rows);
      const ty = taughtYears(talks);
      const span = ty.length ? (ty[0] === ty[ty.length - 1] ? [`${ty[0]}`, hebYear(ty[0] as number)] : [`${ty[0]}–${ty[ty.length - 1]}`, `${hebYear(ty[0] as number)}–${hebYear(ty[ty.length - 1] as number)}`]) : null;
      const taughtHref = ctx.href('site:taught', () => true);
      const dated = ctx.rows.filter((r) => r.class_date?.taught_year).length;
      const secs: Sec[] = [
        { id: 'farbrengens', label: t2('Farbrengens, by year', 'התוועדויות, לפי שנה'), count: farbRows.length, body: `<ol class="kp-years">${farbHtml}</ol>` },
        { id: 'talks', label: t2('Talks for the festivals', 'שיחות למועדים'), count: talks.length, body: `<p class="kp-intro">${span ? t2(`Single talks, each filed under its festival, given ${span[0]}.`, `שיחות בודדות, כל אחת לפי המועד, משנות ${span[1]}.`) : t2('Single talks, each filed under its festival.', 'שיחות בודדות, כל אחת לפי המועד.')}</p>${talkDays(ctx, talks)}` },
      ];
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(onDay))}
<section class="kp-months-s"><h2>${t2('Month by month', 'חודש בחודשו')}</h2><p class="kp-intro">${t2('Every class tied to a day or a month of the year: farbrengens, festival talks, maamarim and sichos for the day. The number is the count of sessions.', 'כל שיעור השייך ליום או לחודש בשנה: התוועדויות, שיחות למועדים, מאמרים ושיחות ליום. המספר הוא מספר השיעורים.')}</p><nav data-sec-index data-grid="months" aria-label="Months"><ol class="kp-grid kp-months">${tiles}</ol></nav></section>
${sections(ctx, secs, { index: 'none', closed: true })}
${taughtHref && dated ? `<p class="kp-others"><a href="${esc(taughtHref)}">${t2(`By the year he taught: ${num(dated)} of ${num(ctx.rows.length)} sessions are dated`, `לפי שנת הלימוד: ${num(dated)} מתוך ${num(ctx.rows.length)} שיעורים מתוארכים`)} <span class="kp-arr" aria-hidden="true">→</span></a></p>` : ''}`;
    }
    const { mm } = page.data as MonthPage;
    const rows = monthRows(ctx, mm);
    const days = new Map<string, Row[]>();
    for (const r of rows) {
      const d = dayOf(r);
      const k = d && d.startsWith(`cal:${mm}-`) ? d : '';
      days.set(k, [...(days.get(k) ?? []), r]);
    }
    const keys = [...days.keys()].sort((a, b) => (a ? calOrder(a) : 1e7) - (b ? calOrder(b) : 1e7));
    const body = keys.map((k) => {
      const rs = days.get(k) ?? [];
      const loose = rs.filter((r) => !co.get(r.id));
      const cs: Course[] = [];
      for (const r of rs) {
        const c = co.get(r.id);
        if (c && !cs.includes(c)) cs.push(c);
      }
      const items = cs.map((c) => courseItem(ctx, c, { rows: rs.filter((r) => co.get(r.id) === c) })).join('');
      const label = k ? dayHtml(ctx, k) : t2('During the month', 'במשך החודש');
      return `<section class="kp-group" id="d-${esc(k ? k.slice(4) : 'month')}"><h2>${label} <span class="kp-h-n">${ctx.statsHtml(rs)}</span></h2>${items ? `<ol class="kp-courses">${items}</ol>` : ''}${sessionList(ctx, loose)}</section>`;
    }).join('');
    const i = MONTH_ORDER.filter((m) => monthRows(ctx, m).length);
    const at = i.indexOf(mm);
    const pn = (m: string | undefined, rel: string) => (m ? `<a class="ms-${rel}" rel="${rel}" href="${esc(`${ctx.base}/year/${m}/`)}">${ctx.b(monthName(ctx, m))}</a>` : '<span aria-hidden="true"></span>');
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${body}<nav class="ms-prevnext">${pn(i[at - 1], 'prev')}${pn(i[at + 1], 'next')}</nav>`;
  },
};
export default year;
