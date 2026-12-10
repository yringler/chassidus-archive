/**
 * `/calendar`, `/calendar/<month>`, `/calendar/<month>/<day>`, `/calendar/<named day>`
 * (concept-static.md#calendar-and-parsha). A2.
 *
 * - `/calendar`: the thirteen months (Adar I before Adar) as grids of days; a day with
 *   recordings is a link with its count. Named days (Shabbos Shuva …) below.
 * - A month: its days, then the recordings tagged with the month itself, by year.
 * - A day: the days before and after that have recordings, its month, the named days that
 *   fell on it in the luach, then its recordings split into "About this day" (`occasion`)
 *   and "Said on this day" (`delivered`), each grouped by the year of the text.
 * - A named day: its recordings by year.
 */
import type { CalRole, Ordinal, Subject, SubjectIndex } from '@tlt/data/types';
import { definePage, type Ctx, type Model, type Route } from '../build/contract';
import { S } from '../build/strings';
import { deepest, grid, type Grouping, liveChildren, tot, type Paged, renderSubject, section, siblingNav, subjectRoutes, subjectsWithPages } from './a2/list';

type Data = Paged<SubjectIndex> | null;

const HEB_NUM = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י', 'יא', 'יב', 'יג', 'יד', 'טו', 'טז', 'יז', 'יח', 'יט', 'כ', 'כא', 'כב', 'כג', 'כד', 'כה', 'כו', 'כז', 'כח', 'כט', 'ל'];
/** Month order of the year: Adar I (`cal:13`) between Shvat and Adar. */
const MONTH_ORDER = ['01', '02', '03', '04', '05', '13', '06', '07', '08', '09', '10', '11', '12'];

const isMonth = (s: Subject) => /^cal:\d\d$/.test(s.sid);
const isDay = (s: Subject) => /^cal:\d\d-\d\d$/.test(s.sid);

function months(model: Model): Subject[] {
  return liveChildren(model, null, 'calendar')
    .filter(isMonth)
    .sort((a, b) => MONTH_ORDER.indexOf(a.sid.slice(4)) - MONTH_ORDER.indexOf(b.sid.slice(4)));
}
const named = (model: Model): Subject[] => liveChildren(model, null, 'calendar').filter((s) => !isMonth(s));
const allDays = (model: Model): Subject[] => months(model).flatMap((m) => liveChildren(model, m.i, 'calendar').filter((d) => d.recordings > 0));

function dayCell(ctx: Ctx, s: Subject): string {
  const n = Number(s.sid.slice(-2));
  return `<span title="${ctx.esc(s.label_en ?? s.label_he ?? '')}"><b>${ctx.ui(String(n), HEB_NUM[n] ?? String(n))}</b></span>`;
}

function dayGrid(ctx: Ctx, model: Model, m: Subject): string {
  return grid(ctx, liveChildren(model, m.i, 'calendar').filter((d) => d.recordings > 0), (s) => dayCell(ctx, s), true);
}

function index(model: Model, ctx: Ctx, path: string): string {
  const main =
    `<h1>${ctx.ui(...S.calendar)}</h1>` +
    `<p class="intro">${ctx.ui('Shiurim for, or said on, each day of the Jewish year. The number beside a day is its recordings.', 'שיעורים לכל יום בשנה, או שנאמרו בו. המספר שליד היום הוא מספר ההקלטות.')} <a href="/parsha">${ctx.ui('By parsha', 'לפי פרשה')}</a></p>` +
    `<div class="cols">` +
    months(model)
      .map((m) => `<section><h2>${ctx.link(m)} <span class="count">${ctx.count(tot(m))}</span></h2>${dayGrid(ctx, model, m)}</section>`)
      .join('') +
    `</div>` +
    section(ctx.ui('Named days and seasons', 'ימים ותקופות'), grid(ctx, named(model)));
  return ctx.layout({
    title: 'Calendar',
    path,
    main,
    crumbs: [{ label: ctx.ui(...S.calendar), name: S.calendar[0] }],
    description: 'Recorded shiurim in Chassidus for each day of the Jewish year.',
    explore: '/today',
    bodyClass: 'page-calendar',
  });
}

/** Group by the year of the text, earliest first, rows with no year last. */
function byYear(ctx: Ctx, model: Model, role?: (o: Ordinal) => number, roleHead?: (r: number) => string): Grouping {
  const year = (o: Ordinal) => deepest(model, o, 'year');
  return {
    key: (o) => `${role ? role(o) : 0}|${year(o)?.i ?? ''}`,
    head: (k) => {
      const [r, y] = k.split('|');
      const ys = y ? ctx.link(model.subjects[Number(y)]!) : ctx.ui('Year not known', 'שנה לא ידועה');
      const yh = y ? `${ctx.ui('Text of ', 'טקסט משנת ')}${ys}` : ys;
      return roleHead ? `${roleHead(Number(r))} · ${yh}` : yh;
    },
    rank: (k) => {
      const [r, y] = k.split('|');
      return Number(r) * 1e6 + (y ? model.subjects[Number(y)]!.ord : 9e5);
    },
  };
}

const ROLE_RANK: Record<CalRole, number> = { occasion: 0, both: 1, delivered: 2 };

function dayPage(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>): string {
  const s = model.subjects[route.data.item]!;
  const days = allDays(model);
  const k = days.findIndex((d) => d.i === s.i);
  const month = model.subject(s.parent ?? undefined);
  const namedHere = new Set<string>();
  for (const d of model.luach.days) if (d.cal === s.sid) for (const n of d.named) namedHere.add(n);
  const namedSubj = [...namedHere].sort().map((sid) => model.subject(sid)).filter((x): x is Subject => !!x && x.recordings > 0);
  const roleHeads: Record<number, string> = {
    0: ctx.ui('About this day', 'על היום'),
    1: ctx.ui('About this day and said on it', 'על היום ונאמר בו'),
    2: ctx.ui('Said on this day', 'נאמר ביום זה'),
  };
  const role = (o: Ordinal) => ROLE_RANK[model.rows[o]!.cal_role[s.sid] ?? 'occasion'];
  const c = model.calendarCounts.cal[s.sid];
  const roleLede = c
    ? [
        c.occasion ? ctx.ui(`${ctx.count(c.occasion)} about this day`, `${ctx.count(c.occasion)} על היום`) : '',
        c.delivered ? ctx.ui(`${ctx.count(c.delivered)} said on it`, `${ctx.count(c.delivered)} נאמרו בו`) : '',
      ].filter(Boolean)
    : [];
  return renderSubject(model, ctx, route, {
    nav: siblingNav(ctx, days[k - 1], days[k + 1]),
    lede: [...(month ? [ctx.link(month)] : []), ...roleLede],
    top: section(ctx.ui('Named days on this date', 'ימים מיוחדים בתאריך זה'), namedSubj.length ? `<ul class="chips">${namedSubj.map((x) => `<li>${ctx.link(x)}</li>`).join('')}</ul>` : ''),
    grouping: byYear(ctx, model, role, (r) => roleHeads[r] ?? ''),
  });
}

export default definePage<Data>({
  routes: (model) => [{ path: '/calendar', data: null }, ...subjectRoutes(model, subjectsWithPages(model, ['calendar']))],
  render: (route, model, ctx) => {
    if (!route.data) return index(model, ctx, route.path);
    const r = route as Route<Paged<SubjectIndex>>;
    const s = model.subjects[r.data.item]!;
    if (isDay(s)) return dayPage(model, ctx, r);
    if (isMonth(s))
      return renderSubject(model, ctx, r, {
        top: section(ctx.ui('Days', 'ימים'), dayGrid(ctx, model, s)),
        grouping: byYear(ctx, model),
        listHead: ctx.ui('Recordings for the month', 'הקלטות לחודש'),
      });
    return renderSubject(model, ctx, r, { grouping: byYear(ctx, model) });
  },
});
