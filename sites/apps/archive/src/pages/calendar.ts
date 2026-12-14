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
import type { Ordinal, Subject, SubjectIndex } from '@tlt/data/types';
import { definePage, type Ctx, type Model, type Route } from '../build/contract';
import { S } from '../build/strings';
import { bySpeaker, deepest, grid, type Grouping, liveChildren, tot, type Paged, renderSubject, section, siblingNav, subjectId, subjectOuter, subjectPlan, subjectRoutes, subjectsWithPages } from './a2/list';
import { dayText, yearCalGrid } from './a2/secs';
import { dayHref, zichronos } from './a2/zichronos';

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
  // The year as one grid (C4, year mode): a row per month, a cell per day opening the day's page.
  const rows = months(model).map((m) => {
    const days = new Map<number, { n: number; href: string; name: string; text: string }>();
    for (const d of liveChildren(model, m.i, 'calendar')) {
      if (!(d.recordings > 0) || !isDay(d)) continue;
      const n = Number(d.sid.slice(-2));
      days.set(n, { n: tot(d) || d.recordings, href: d.path, name: ctx.label(d), text: dayText(ctx, n) });
    }
    return { label: ctx.label(m), n: tot(m), href: m.path, days };
  });
  const main =
    `<h1>${ctx.ui(...S.calendar)}</h1>` +
    `<p class="intro">${ctx.ui('Shiurim for, or said on, each day of the Jewish year. The number in a day is its recordings.', 'שיעורים לכל יום בשנה, או שנאמרו בו. המספר שביום הוא מספר ההקלטות.')} <a href="/parsha">${ctx.ui('By parsha', 'לפי פרשה')}</a></p>` +
    yearCalGrid(ctx, rows, { label: 'The year, by day' }) +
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

/** Group by the year of the text, earliest first, rows with no year last; by decade over 12 years. */
function byYear(ctx: Ctx, model: Model, list: readonly Ordinal[]): Grouping {
  const year = (o: Ordinal) => deepest(model, o, 'year');
  const key = (o: Ordinal) => String(year(o)?.i ?? '');
  const outer = subjectOuter(ctx, model, [...new Set(list.map(key))]);
  return {
    key,
    head: (k) => (k ? `${ctx.ui('Text of ', 'טקסט משנת ')}${ctx.link(model.subjects[Number(k)]!)}` : ctx.ui('Year not known', 'שנה לא ידועה')),
    id: (k) => (k ? subjectId(model.subjects[Number(k)]) : 'y-none'),
    rank: (k) => (k ? model.subjects[Number(k)]!.ord : 9e5),
    ordered: true,
    ...(outer ? { outer } : {}),
  };
}

/**
 * The line to zichronos.app's own arrangement of this day or month (`a2/zichronos.ts`): its count is
 * the hub group it opens (the recordings zichronos.app files under the day; on a month, the hub's
 * month page). The same recordings are in this page's list too, under Rabbi Seligson's speaker group.
 */
function zichronosLine(ctx: Ctx, model: Model, s: Subject): string {
  const z = zichronos(model);
  const d = z.byCal.get(s.sid);
  const m = isMonth(s) ? z.byMonthSid.get(s.sid) : undefined;
  const href = d ? dayHref(d.month, d.day) : m?.path;
  const n = d ? d.day.rows.length : (m?.n ?? 0);
  if (!href || !n) return '';
  return (
    `<p class="z-line">${ctx.ui('Zichronos of the Rebbe', 'זכרונות פון רבי׳ן')}: ` +
    `<a href="${ctx.esc(href)}">${d ? ctx.ui(`the ${n === 1 ? 'recording' : `${n} recordings`} zichronos.app files under this day`, `${n === 1 ? 'ההקלטה' : `${n} הקלטות`} ש־zichronos.app מתייק תחת יום זה`) : ctx.ui(`the ${n} recordings zichronos.app files under this month`, `${n} הקלטות ש־zichronos.app מתייק תחת חודש זה`)}</a>` +
    ` <span class="count">${ctx.ui('Rabbi Seligson’s arrangement, with its parts', 'בסידור של הרב זעליגסאן, עם חלקיהן')}</span></p>`
  );
}

function dayPage(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>): string {
  const s = model.subjects[route.data.item]!;
  const days = allDays(model);
  const k = days.findIndex((d) => d.i === s.i);
  const month = model.subject(s.parent ?? undefined);
  const namedHere = new Set<string>();
  for (const d of model.luach.days) if (d.cal === s.sid) for (const n of d.named) namedHere.add(n);
  const namedSubj = [...namedHere].sort().map((sid) => model.subject(sid)).filter((x): x is Subject => !!x && x.recordings > 0);
  // Grouped by speaker (who teaches this day comes first); a recording said on the day, not about it, says so.
  const g = bySpeaker(ctx, model, s);
  const said = (o: Ordinal) => model.rows[o]!.cal_role[s.sid] === 'delivered';
  const c = model.calendarCounts.cal[s.sid];
  const roleLede = c
    ? [
        c.occasion ? ctx.ui(`${ctx.count(c.occasion)} about this day`, `${ctx.count(c.occasion)} על היום`) : '',
        c.delivered ? ctx.ui(`${ctx.count(c.delivered)} said on it`, `${ctx.count(c.delivered)} נאמרו בו`) : '',
      ].filter(Boolean)
    : [];
  return renderSubject(model, ctx, route, {
    nav: siblingNav(ctx, days[k - 1], days[k + 1], { label: 'Days', at: [k + 1, days.length] }),
    lede: [...(month ? [ctx.link(month)] : []), ...roleLede],
    top: (namedSubj.length ? `<p>${ctx.ui('Named days on this date', 'ימים מיוחדים בתאריך זה')}: ${namedSubj.map((x) => ctx.link(x)).join(', ')}</p>` : '') + zichronosLine(ctx, model, s),
    grouping: {
      ...g,
      row: (o) => ({ speaker: false, ...(said(o) ? { lead: ctx.ui('said on it', 'נאמר בו') } : {}) }),
      single: (o) => ({ speaker: true, ...(said(o) ? { lead: ctx.ui('said on it', 'נאמר בו') } : {}) }),
    },
    bySpeaker: true,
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
        top: section(ctx.ui('Days', 'ימים'), dayGrid(ctx, model, s)) + zichronosLine(ctx, model, s),
        grouping: byYear(ctx, model, subjectPlan(model, s).list),
        listHead: ctx.ui('Recordings for the month', 'הקלטות לחודש'),
      });
    return renderSubject(model, ctx, r, { grouping: byYear(ctx, model, subjectPlan(model, s).list) });
  },
});
