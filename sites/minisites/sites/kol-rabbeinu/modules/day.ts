/**
 * kol-rabbeinu `site:day`.
 * With `:cal` (MM-DD): every year's recordings for one Hebrew date, newest year first
 * (kol-rabbeinu.md `/day/<MM-DD>/`). Page 1 opens with the years as a compact list of that
 * day's farbrengens, each linking to its event page where the parts play through
 * (`data-ms-today-content`, which the home page's "On this day" imports); below, the day's
 * other recordings (sichos, maamarim, yechidus), playable, paged at 200 rows: up to six years as a
 * closed group each, more as closed decade groups with a subhead a year (`#y<year>`).
 * (Farbrengen parts are not repeated here: they live on the event pages, which keeps the
 * site under its 30 MB budget.)
 * A row that is about this day but was said on another (a Purim maamar said on 11 Adar)
 * carries "said on …".
 * Without a var: the calendar, the framework's year-mode grid (C4), each date linking to its day.
 * params: none
 */
import type { RecordingDetail, Sid } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { chunkGroups, dayHtml, group, yearCalGrid, hebYear as hebYearOf, secAllButton, MONTH_ORDER, pagePath, pagerHtml, PAGE_SIZE, pageTitle, sortInClass, type Chunk, type Paging } from '../../../framework/modules/util';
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

/** `/calendar/`: the year-mode calendar grid (C4), every date with recordings linking to its day. */
function calendarPage(ctx: SiteCtx): string {
  const byDay = rowsByDay(ctx);
  const cells = new Map<string, { n: number; href: string }>();
  for (const [sid, rs] of byDay) {
    const h = dayHref(ctx, sid);
    if (h) cells.set(sid.slice(4), { n: rs.length, href: h });
  }
  const n = [...byDay.keys()].length;
  return `${pageHead(ctx, pair('Calendar', 'לוח השנה'), `<span>${num(n)} ${pair('dates with recordings; a date lists every year', 'תאריכים עם הקלטות; בכל תאריך כל השנים')}</span>`)}<div class="kr-cal">${yearCalGrid(ctx, cells)}</div>`;
}

const day: ModuleDef = {
  name: 'site:day',
  pages(route, ctx) {
    if (!route.path.includes(':cal')) return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Calendar', he: 'לוח השנה' }, data: null }];
    const size = PAGE_SIZE;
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
    const yearBody = (c: Chunk<number | null>, lv: 2 | 3 | 4) => {
      const y = c.group;
      const ev = y !== null ? eventMap(ctx).get(`${y}-${dayKey(sid)}`) : undefined;
      const h = ev ? eventHref(ctx, ev.key) : null;
      const link = h ? ` <a class="kr-evlink" href="${esc(h)}">${pair('The whole farbrengen', 'כל ההתוועדות')} →</a>` : '';
      const x = (r: RecordingDetail): [string, string] | null => {
        const d = deliveredDay(r);
        if (!d || d === sid) return null;
        const [en, he] = dayText(ctx, d);
        return [`said on ${en}`, `נאמר ב${he}`];
      };
      const list = ctx.list(c.rows, { x, toolbar: false, cls: 'ms-list-c' });
      const label = `${y !== null ? yearHtml(y) : pair('Year unknown', 'שנה לא ידועה')}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`;
      return { label, link, list, id: y !== null ? `y${y}` : 'y-none', h: `<h${lv} class="ms-subhead" id="${y !== null ? `y${y}` : 'y-none'}">${label} ${durHtml(secs(c.rows))}${link}</h${lv}>` };
    };
    // Few years: a closed group a year (`y<year>`). More: closed decade groups (`y-5730s`, C2)
    // with a subhead a year carrying its `y<year>` anchor.
    let groups: string;
    if (chunks.length <= 6) {
      groups = chunks.map((c) => {
        const b = yearBody(c, 3);
        return group(b.label, `${b.link ? `<p class="kr-yr-link">${b.link}</p>` : ''}${b.list}`, { id: b.id, count: c.rows.length, level: 3, open: chunks.length === 1 && c.rows.length <= 10 });
      }).join('');
    } else {
      const dec = new Map<string, Chunk<number | null>[]>();
      for (const c of chunks) {
        const k = c.group === null ? 'none' : `${Math.floor(c.group / 10) * 10}s`;
        dec.set(k, [...(dec.get(k) ?? []), c]);
      }
      groups = [...dec.entries()].map(([k, cs]) => {
        const d = k === 'none' ? null : Number(k.slice(0, -1));
        const label = d === null ? pair('Year unknown', 'שנה לא ידועה') : `<span class="ui-en">${d}s</span><span class="ui-he" lang="he" dir="rtl">${hebYearOf(d)}</span>`;
        return group(label, cs.map((c) => { const b = yearBody(c, 4); return `${b.h}${b.list}`; }).join(''), { id: `y-${k}`, count: cs.reduce((n, c) => n + c.rows.length, 0), level: 3, open: false });
      }).join('');
    }
    if (chunks.length > 1) groups = `<p class="ms-secs-bar">${secAllButton(ctx)}</p>${groups}`;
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
