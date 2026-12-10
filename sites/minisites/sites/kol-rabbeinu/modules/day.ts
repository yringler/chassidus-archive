/**
 * kol-rabbeinu `site:day`.
 * With `:cal` (MM-DD): every year's recordings for one Hebrew date, newest year first
 * (kol-rabbeinu.md `/day/<MM-DD>/`). Page 1 opens with the years as a compact list of that
 * day's farbrengens, each linking to its event page where the parts play through
 * (`data-ms-today-content`, which the home page's "On this day" imports); below, the day's
 * other recordings (sichos, maamarim, yechidus) grouped by year, playable, paged at `page_size`.
 * (Farbrengen parts are not repeated here: they live on the event pages, which keeps the
 * site under its 30 MB budget.)
 * A row that is about this day but was said on another (a Purim maamar said on 11 Adar)
 * carries "said on …".
 * Without a var: the calendar, thirteen months of day cells with counts, each linking to its day.
 * params: page_size?: 75
 */
import type { RecordingDetail, Sid } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { chunkGroups, dayHtml, MONTH_ORDER, pagePath, pagerHtml, pageSize, pageTitle, sortInClass, type Chunk, type Paging } from '../../../framework/modules/util';
import { dayYearHref, kindCounts, dayPageOf, dayHref, dayKey, dayText, deliveredDay, durHtml, eventHref, eventMap, isFarbrengen, pair, rowsByDay, secs, yearHtml, yearOf, partsHtml, type Ev } from './_lib';

interface DayPage { sid: Sid; chunks: Chunk<number | null>[]; paging: Paging; all: RecordingDetail[] }

/** A day's other recordings (not farbrengen parts) by year, newest first (no year last). */
function yearGroups(rows: RecordingDetail[]): { group: number | null; rows: RecordingDetail[] }[] {
  const by = new Map<number | null, RecordingDetail[]>();
  for (const r of rows) if (!isFarbrengen(r)) by.set(yearOf(r), [...(by.get(yearOf(r)) ?? []), r]);
  return [...by.entries()].sort((a, b) => (b[0] ?? -1) - (a[0] ?? -1)).map(([y, rs]) => ({ group: y, rows: sortInClass(rs) }));
}

/** The farbrengens of a day sid (delivered that day), newest first, plus those delivered elsewhere but about it. */
function dayEvents(ctx: SiteCtx, sid: Sid, rows: RecordingDetail[]): Ev[] {
  const evs = eventMap(ctx);
  const keys = new Set<string>();
  for (const r of rows) {
    if (!isFarbrengen(r)) continue;
    const y = yearOf(r);
    const d = deliveredDay(r);
    if (y !== null && d) keys.add(`${y}-${dayKey(d)}`);
  }
  return [...keys].map((k) => evs.get(k)).filter((e): e is Ev => !!e).sort((a, b) => b.year - a.year || (a.cal === sid ? -1 : 1));
}

function summary(ctx: SiteCtx, sid: Sid, rows: RecordingDetail[]): string {
  // One entry per year, newest first: its farbrengen (said this day, or about it and said on
  // another), else what else is dated this day that year.
  const evs = dayEvents(ctx, sid, rows);
  const byYear = new Map<number | null, string[]>();
  const add = (y: number | null, html: string) => byYear.set(y, [...(byYear.get(y) ?? []), html]);
  for (const e of evs) {
    const h = eventHref(ctx, e.key);
    const away = e.cal !== sid ? ` <span class="kr-away">${pair('said on', 'נאמר ב')} ${dayHtml(ctx, e.cal)}</span>` : '';
    const inner = `${yearHtml(e.year)} <span class="kr-ev-n">${pair('Farbrengen', 'התוועדות')} · ${partsHtml(e.rows.length)}</span> ${durHtml(e.secs)}${away}`;
    add(e.year, `<li>${h ? `<a href="${esc(h)}">${inner}</a>` : inner}</li>`);
  }
  const others = new Map<number | null, RecordingDetail[]>();
  for (const r of rows) if (!isFarbrengen(r)) others.set(yearOf(r), [...(others.get(yearOf(r)) ?? []), r]);
  for (const [y, rs] of others) {
    if (byYear.has(y)) continue;
    const h = y !== null ? dayYearHref(ctx, sid, y) : null;
    const inner = `${y !== null ? yearHtml(y) : pair('Year unknown', 'שנה לא ידועה')} <span class="kr-ev-n">${kindCounts(rs)}</span> ${durHtml(secs(rs))}`;
    add(y, `<li class="kr-noev">${h ? `<a href="${esc(h)}">${inner}</a>` : `<span>${inner}</span>`}</li>`);
  }
  const items = [...byYear.entries()].sort((a, b) => (b[0] ?? -1) - (a[0] ?? -1)).flatMap(([, l]) => l);
  const years = new Set(rows.map(yearOf).filter((y) => y !== null)).size;
  const st = `${ctx.statsHtml(rows)} <span class="ms-sep" aria-hidden="true">·</span> <span>${num(years)} ${pair(years === 1 ? 'year' : 'years', 'שנים')}</span>`;
  const list = items.length
    ? `<section class="kr-onday"><h2>${pair('Every year on this date', 'כל השנים ביום זה')}</h2><ol class="kr-evlist">${items.join('')}</ol></section>`
    : '';
  return `<div class="kr-daysum" data-ms-today-content>${pageHead(ctx, dayHtml(ctx, sid), st)}${list}</div>`;
}

function calendarPage(ctx: SiteCtx): string {
  const byDay = rowsByDay(ctx);
  const months = MONTH_ORDER.filter((m) => [...byDay.keys()].some((s) => s.slice(4, 6) === m));
  const sections = months.map((m) => {
    const cells: string[] = [];
    for (let d = 1; d <= 30; d++) {
      const sid = `cal:${m}-${String(d).padStart(2, '0')}`;
      const rs = byDay.get(sid);
      const n = `<span class="ms-day-n"><span class="ui-en">${d}</span><span class="ui-he" lang="he" dir="rtl">${hebNum(d)}</span></span>`;
      const h = rs ? dayHref(ctx, sid) : null;
      if (!rs && d === 30) continue;
      cells.push(rs && h ? `<li class="ms-day has"><a href="${esc(h)}">${n}<span class="ms-day-c">${num(rs.length)}</span></a></li>` : `<li class="ms-day"><span>${n}</span></li>`);
    }
    const s = ctx.subject(`cal:${m}`);
    return `<section class="ms-month" id="m-${m}"><h2>${pair(s?.label_en ?? m, s?.label_he ?? m)}</h2><ol class="ms-month-grid">${cells.join('')}</ol></section>`;
  });
  const n = [...byDay.keys()].length;
  return `${pageHead(ctx, pair('Calendar', 'לוח השנה'), `<span>${num(n)} ${pair('dates with recordings; a date lists every year', 'תאריכים עם הקלטות; בכל תאריך כל השנים')}</span>`)}<div class="ms-calendar kr-cal">${sections.join('')}</div>`;
}

const day: ModuleDef = {
  name: 'site:day',
  pages(route, ctx) {
    if (!route.path.includes(':cal')) return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Calendar', he: 'לוח השנה' }, data: null }];
    const size = pageSize(route.params ?? {});
    const out: ReturnType<ModuleDef['pages']> = [];
    for (const [sid, rows] of rowsByDay(ctx)) {
      const base = route.path.replace(':cal', dayKey(sid));
      const groups = yearGroups(rows);
      const pages = groups.length ? chunkGroups(ctx, groups, size) : [[]];
      const [en, he] = dayText(ctx, sid);
      pages.forEach((chunks, i) => {
        for (const c of chunks) if (!c.cont && c.group !== null) dayPageOf(ctx).set(`${sid}|${c.group}`, pagePath(base, i + 1));
        const data: DayPage = { sid, chunks, paging: { base, page: i + 1, pages: pages.length, labels: pages.map((c) => { const y = c[0]?.group; return y ? String(y) : ''; }) }, all: rows };
        out.push({ path: pagePath(base, i + 1), vars: { cal: dayKey(sid) }, title: pageTitle({ en, he }, i + 1), data });
      });
    }
    return out;
  },
  render(page, _route, ctx) {
    if (page.data === null) return calendarPage(ctx);
    const { sid, chunks, paging, all } = page.data as DayPage;
    const groups = chunks.map((c) => {
      const y = c.group;
      const ev = y !== null ? eventMap(ctx).get(`${y}-${dayKey(sid)}`) : undefined;
      const h = ev ? eventHref(ctx, ev.key) : null;
      const link = h ? ` <a class="kr-evlink" href="${esc(h)}">${pair('The whole farbrengen', 'כל ההתוועדות')} →</a>` : '';
      const head = `<h2 id="${y !== null ? `y${y}` : 'y-none'}">${y !== null ? yearHtml(y) : pair('Year unknown', 'שנה לא ידועה')}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''} ${durHtml(secs(c.rows))}${link}</h2>`;
      const x = (r: RecordingDetail): [string, string] | null => {
        const d = deliveredDay(r);
        if (!d || d === sid) return null;
        const [en, he] = dayText(ctx, d);
        return [`said on ${en}`, `נאמר ב${he}`];
      };
      return `<section class="kr-yr">${head}${ctx.list(c.rows, { x, toolbar: false })}</section>`;
    }).join('');
    const playable = chunks.some((c) => c.rows.some((r) => r.play));
    const play = playable ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const top = paging.page === 1 ? summary(ctx, sid, all) : pageHead(ctx, dayHtml(ctx, sid));
    // Prev / next date with recordings.
    const keys = [...rowsByDay(ctx).keys()];
    const i = keys.indexOf(sid);
    const nb = (s: Sid | undefined) => { const h = s ? dayHref(ctx, s) : null; return s && h ? { href: h, label: dayHtml(ctx, s) } : null; };
    return `${top}<div class="kr-dayrows" data-ms-queue>${groups ? `<h2 class="kr-h2">${pair('Sichos, maamarim, yechidus and stories on this date', 'שיחות, מאמרים, יחידויות וסיפורים ביום זה')}</h2>` : ''}${play}${groups}</div>${pagerHtml(ctx, paging)}${prevNext(ctx, nb(keys[i - 1]), nb(keys[i + 1]))}`;
  },
};
export default day;
