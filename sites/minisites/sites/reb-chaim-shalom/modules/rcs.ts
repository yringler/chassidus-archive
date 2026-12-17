/**
 * Helpers for the rebuilt reb-chaim-shalom site (docs/minisites/reb-chaim-shalom.md "Built 2026-12").
 * Not a module: no route names it.
 *
 * Everything here reads fields, never a title (AGENTS.md "Data first"):
 * - a row's program (door) is the first of the home route's `programs` whose `where` (select DSL) matches, or whose
 *   `categories` list holds the row's `chasidut.category` (video.chasidut.net's own category); the last program,
 *   with neither, takes the rest;
 * - a row's year is `pass.year` (the pass through a work, chasidut archive_ids `pass_*`), else
 *   `class_date.taught_year` (a year a source states); never the upload day (`class_date.ceiling`, an upper bound);
 * - a row's day is `class_date.recorded_cal` (a `cal:MM-DD` sid), its part `part_no`;
 * - order inside a pass is `pass.pos`; elsewhere the class day, then `series_pos`, then `part_no`.
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type Crumb, type PageSpec, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { compile, type Expr } from '../../../build/select';
import { chunkGroups, dayName, hebYear, monthName, MONTH_ORDER, PAGE_SIZE, pagePath, pagerHtml, pageTitle, partLabel, sections, type Chunk, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

export type R = RecordingDetail;
export type Params = Record<string, unknown>;
export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

// --- programs (the home page's doors) ------------------------------------------------------------

export interface Program {
  key: string;
  href: string;
  label: Bilingual;
  sub?: Bilingual;
  /** Select DSL: rows of this program (first match wins, in list order). */
  where?: unknown;
  /** chasidut.net categories (`chasidut.category`) also filed here when no earlier program took the row. */
  categories?: string[];
}

export function programs(ctx: SiteCtx): Program[] {
  return ctx.cache('rcs:programs', () => {
    const r = ctx.routes.find((x) => x.module === 'site:home');
    const ps = (r?.params?.['programs'] ?? []) as Program[];
    if (!ps.length) throw new Error('reb-chaim-shalom: the home route needs params.programs');
    return ps;
  });
}

/** Each row's program key. */
export function doorMap(ctx: SiteCtx): Map<string, string> {
  return ctx.cache('rcs:doors', () => {
    const ps = programs(ctx).map((p) => ({ p, f: p.where !== undefined ? compile(p.where as Expr, ctx.env) : null, cats: new Set(p.categories ?? []) }));
    const out = new Map<string, string>();
    for (const r of ctx.rows) {
      const cat = r.chasidut?.category ?? null;
      const hit = ps.find((x) => (x.f !== null && x.f(r)) || (cat !== null && x.cats.has(cat))) ?? ps.find((x) => x.f === null && !x.cats.size);
      if (hit) out.set(r.id, hit.p.key);
    }
    return out;
  });
}

export function doorOf(ctx: SiteCtx, r: R): string | null {
  return doorMap(ctx).get(r.id) ?? null;
}

export function doorRows(ctx: SiteCtx, key: string): R[] {
  return ctx.cache(`rcs:door:${key}`, () => ctx.rows.filter((r) => doorOf(ctx, r) === key));
}

export function program(ctx: SiteCtx, key: string): Program | undefined {
  return programs(ctx).find((p) => p.key === key);
}

/** Whether subject `sid` lies under subject `anc` (`Subject.parent` chain). */
export function isUnder(ctx: SiteCtx, sid: string, anc: string): boolean {
  const a = ctx.subject(anc);
  let s = ctx.subject(sid);
  for (let g = 0; s && a && g < 20; g++) {
    if (s.parent === a.i) return true;
    s = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  }
  return false;
}

/** The child of `anc` that `sid` lies under (or is), or null. */
export function topUnder(ctx: SiteCtx, sid: string, anc: string): string | null {
  const a = ctx.subject(anc);
  let s = ctx.subject(sid);
  for (let g = 0; s && a && g < 20; g++) {
    if (s.parent === a.i) return s.sid;
    s = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  }
  return null;
}

// --- years, days, order --------------------------------------------------------------------------

/** The Hebrew year of the class: its pass's year, else the year a source states. Null when neither is known. */
export function yearOf(r: R): number | null {
  return r.pass?.year ?? r.class_date?.taught_year ?? null;
}

export function yearBi(y: number): Bilingual {
  return { en: String(y), he: hebYear(y) };
}

export function yearHtml(ctx: SiteCtx, y: number | null): string {
  return y === null ? ctx.b({ en: 'Year not known', he: 'שנה לא ידועה' }) : `<span class="rcs-y">${ctx.b(yearBi(y))}</span>`;
}

/** URL key of a year (`5774`), `no-year` for none. */
export function yearKey(y: number | null): string {
  return y === null ? 'no-year' : String(y);
}

/** "5770–5782" over rows, or ''. */
export function yearSpan(ctx: SiteCtx, rows: R[]): string {
  const ys = rows.map(yearOf).filter((y): y is number => y !== null);
  if (!ys.length) return '';
  const a = Math.min(...ys);
  const z = Math.max(...ys);
  return `<span class="rcs-span">${ctx.b(a === z ? yearBi(a) : { en: `${a}–${z}`, he: `${hebYear(a)}–${hebYear(z)}` })}</span>`;
}

/** The class's Hebrew month (`07`) from its day (`class_date.recorded_cal`), or null. */
export function monthOf(r: R): string | null {
  const c = r.class_date?.recorded_cal ?? null;
  const m = c ? /^cal:(\d\d)-\d\d$/.exec(c) : null;
  return m ? (m[1] as string) : null;
}

/** A row's extra label: its part, then its day and year ("Part 2 · 3 Tammuz 5774"). */
export function rowX(ctx: SiteCtx): (r: R) => [string, string] | null {
  return (r) => {
    const en: string[] = [];
    const he: string[] = [];
    if (r.part_no) {
      const p = partLabel(r.part_no);
      en.push(p[0]);
      he.push(p[1]);
    }
    const y = yearOf(r);
    const day = r.class_date?.recorded_cal && r.class_date.taught_year === y ? dayName(ctx, r.class_date.recorded_cal) : null;
    if (y !== null) {
      en.push(day ? `${day.en} ${y}` : String(y));
      he.push(day ? `${day.he} ${hebYear(y)}` : hebYear(y));
    }
    return en.length ? [en.join(' · '), he.join(' · ')] : null;
  };
}

const big = 1e9;
/** By year, then class day, then place in its series, then part. */
export function chron(rows: R[]): R[] {
  return [...rows].sort((a, b) => (yearOf(a) ?? big) - (yearOf(b) ?? big)
    || (a.class_date?.recorded_date ?? '~').localeCompare(b.class_date?.recorded_date ?? '~')
    || (a.pass?.pos ?? big) - (b.pass?.pos ?? big)
    || (a.series_id ?? '').localeCompare(b.series_id ?? '')
    || (a.series_pos ?? big) - (b.series_pos ?? big)
    || (a.part_no ?? 0) - (b.part_no ?? 0) || a.o - b.o);
}

/** In pass order (`pass.pos`), rows with no pass after them by class day. */
export function passOrder(rows: R[]): R[] {
  return [...rows].sort((a, b) => (a.pass ? 0 : 1) - (b.pass ? 0 : 1) || (a.pass?.pos ?? big) - (b.pass?.pos ?? big)
    || (a.class_date?.recorded_date ?? '~').localeCompare(b.class_date?.recorded_date ?? '~')
    || (a.part_no ?? 0) - (b.part_no ?? 0) || a.o - b.o);
}

/** Months of the class days of rows in the order first reached (by class day), as month keys. */
export function monthsTaught(rows: R[]): string[] {
  const out: string[] = [];
  for (const r of [...rows].filter((x) => x.class_date?.recorded_date).sort((a, b) => (a.class_date?.recorded_date ?? '').localeCompare(b.class_date?.recorded_date ?? ''))) {
    const m = monthOf(r);
    if (m && !out.includes(m)) out.push(m);
  }
  return out;
}

export function monthsHtml(ctx: SiteCtx, ms: string[]): string {
  if (!ms.length) return '';
  const a = monthName(ctx, ms[0] as string);
  const z = monthName(ctx, ms[ms.length - 1] as string);
  return `<span class="rcs-months">${ctx.b(ms.length === 1 ? a : { en: `${a.en} – ${z.en}`, he: `${a.he} – ${z.he}` })}</span>`;
}

export function monthRank(mm: string): number {
  const i = MONTH_ORDER.indexOf(mm);
  return i < 0 ? 99 : i;
}

// --- occasions (cal sids with role occasion) -----------------------------------------------------

/** The row's occasion sids: `cal` with role occasion, a month dropped when one of its days is there. */
export function occasionsOf(ctx: SiteCtx, r: R): string[] {
  const cal = r.cal.filter((c) => (r.cal_role[c] ?? 'occasion') === 'occasion');
  const parents = new Set(cal.map((c) => ctx.subject(c)?.parent).filter((p): p is number => p !== null && p !== undefined));
  return cal.filter((c) => {
    const s = ctx.subject(c);
    return !(s && parents.has(s.i));
  });
}

/** The Hebrew month (`03`) of an occasion sid: itself if a month, else its parent month; null for a season. */
export function occMonth(ctx: SiteCtx, sid: string): string | null {
  const s = ctx.subject(sid);
  if (!s) return null;
  if (s.cal_kind === 'month') return sid.slice(4);
  const p = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return p && p.cal_kind === 'month' ? p.sid.slice(4) : null;
}

/** Calendar order of an occasion sid: its month (Tishrei first), then the day; a month before its days; seasons last. */
export function occRank(ctx: SiteCtx, sid: string): number {
  const mm = occMonth(ctx, sid);
  if (mm === null) return 1e5 + (ctx.subject(sid)?.ord ?? 0);
  const d = /^cal:\d\d-(\d\d)$/.exec(sid);
  return monthRank(mm) * 100 + (d ? Number(d[1]) : 0);
}

// --- grouped lists, paged at 200 rows ------------------------------------------------------------

export interface Sub { label: string | null; rows: R[] }
export interface Group { id: string; label: string; subs: Sub[]; links?: string }
export interface GPage { groups: { id: string; label: string; cont: boolean; subs: Sub[]; links?: string }[]; paging: { base: string; page: number; pages: number }; total: number; all: R[] }

export function grp(id: string, label: string, rows: R[], links?: string): Group {
  return { id, label, subs: [{ label: null, rows }], ...(links ? { links } : {}) };
}

/**
 * Pages of a grouped list: one page when it holds at most 200 rows, else pages of 200 (util.chunkGroups: groups run on,
 * marked continued). `extra` is merged into each page's data.
 */
export function gpages(ctx: SiteCtx, path: string, vars: Record<string, string>, title: Bilingual, groups: Group[], extra: Record<string, unknown> = {}, more: Partial<PageSpec> = {}): PageSpec[] {
  const units = groups.flatMap((g) => g.subs.filter((s) => s.rows.length).map((s) => ({ group: { g, s }, rows: s.rows })));
  const all = units.flatMap((u) => u.rows);
  const pages: Chunk<{ g: Group; s: Sub }>[][] = all.length <= PAGE_SIZE ? [units.map((u) => ({ group: u.group, rows: u.rows, cont: false, start: 0 }))] : chunkGroups(ctx, units, PAGE_SIZE);
  return pages.map((chunks, i) => {
    const gs: GPage['groups'] = [];
    for (const c of chunks) {
      let cur = gs[gs.length - 1];
      if (!cur || cur.id !== c.group.g.id) {
        const startedBefore = c.cont || pages.slice(0, i).some((pg) => pg.some((x) => x.group.g.id === c.group.g.id));
        cur = { id: c.group.g.id, label: c.group.g.label, cont: startedBefore, subs: [], ...(c.group.g.links && !startedBefore ? { links: c.group.g.links } : {}) };
        gs.push(cur);
      }
      cur.subs.push({ label: c.group.s.label, rows: c.rows });
    }
    const data: GPage & Record<string, unknown> = { ...extra, groups: gs, paging: { base: path, page: i + 1, pages: pages.length }, total: all.length, all };
    return { path: pagePath(path, i + 1), vars, title: pageTitle(title, i + 1), data, ...more };
  });
}

/** The page (path) of a paged list that holds group `id` first. */
export function groupPage(pages: PageSpec[], id: string): string | null {
  for (const p of pages) if ((p.data as GPage).groups.some((g) => g.id === id)) return p.path;
  return null;
}

/** The groups of one page as sections (closed when the page is long, an index over 8 groups), then the pager. */
export function gbody(ctx: SiteCtx, d: GPage, o: { closed?: boolean; index?: 'auto' | 'list' | 'none'; why?: Bilingual; x?: (r: R) => [string, string] | null } = {}): string {
  const x = o.x ?? rowX(ctx);
  const secs: Sec[] = d.groups.map((g) => {
    const rows = g.subs.flatMap((s) => s.rows);
    const body = g.subs.map((s) => `${s.label ? `<h3 class="ms-subhead">${s.label}</h3>` : ''}${ctx.list(s.rows, { x })}`).join('');
    const cont = g.cont ? ` <span class="rcs-cont">${ctx.b({ en: '(continued)', he: '(המשך)' })}</span>` : '';
    return { id: g.id, label: g.label + cont, count: rows.length, hours: ctx.stats(rows).h, body, ...(g.links ? { links: g.links } : {}) };
  });
  const single = secs.length === 1 && !d.groups[0]?.label;
  const g0 = d.groups[0];
  let list: string;
  if (d.groups.length === 1 && g0 && g0.subs.filter((s) => s.label).length >= 2 && g0.subs.reduce((a, s) => a + s.rows.length, 0) > 20) {
    // One group on the page with labelled parts: the parts become the sections, under the group's heading.
    const parts: Sec[] = g0.subs.map((s, i) => ({ id: `${g0.id}-${i + 1}`, label: s.label ?? '', count: s.rows.length, hours: ctx.stats(s.rows).h, body: ctx.list(s.rows, { x }) }));
    const cont = g0.cont ? ` <span class="rcs-cont">${ctx.b({ en: '(continued)', he: '(המשך)' })}</span>` : '';
    list = `${g0.label ? `<h2 class="rcs-h2" id="${esc(g0.id)}">${g0.label}${cont}</h2>` : ''}${g0.links ? `<p class="ms-sec-links">${g0.links}</p>` : ''}${sections(ctx, parts, { closed: true })}`;
  } else list = single ? (secs[0]?.body ?? '') : sections(ctx, secs, { ...(o.index ? { index: o.index } : {}), ...(o.closed ? { closed: true } : {}) });
  const pg = d.paging;
  const why = pg.pages > 1 && pg.page === 1
    ? `<p class="ms-note" data-paged-why>${ctx.b(o.why ?? { en: `${num(d.total)} recordings, 200 a page: the groups run on across pages.`, he: `${num(d.total)} הקלטות, 200 בעמוד: הקבוצות ממשיכות מעמוד לעמוד.` })}</p>`
    : '';
  return `${why}${list}${pagerHtml(ctx, pg)}`;
}

// --- small pieces of chrome ----------------------------------------------------------------------

export function nOf(ctx: SiteCtx, rows: R[]): string {
  return `<span class="ms-n" data-n="${rows.length}">${ctx.statsHtml(rows)}</span>`;
}

/** A line of links (site-relative hrefs) under a page head. */
export function linkLine(ctx: SiteCtx, links: { href: string | null; label: string }[]): string {
  const ls = links.filter((l) => l.href).map((l) => `<a class="rcs-chip" href="${esc(l.href as string)}">${l.label}</a>`);
  return ls.length ? `<p class="rcs-links">${ls.join(' ')}</p>` : '';
}

/** Prev / next between sibling pages (absolute hrefs). */
export function sibs(ctx: SiteCtx, prev: { href: string; label: string } | null, next: { href: string; label: string } | null): string {
  if (!prev && !next) return '';
  const a = (x: { href: string; label: string } | null, cls: string, en: string, he: string) =>
    x ? `<a class="${cls}" href="${esc(x.href)}" rel="${cls === 'ms-prev' ? 'prev' : 'next'}"><span class="ms-pn-k">${ctx.b({ en, he })}</span> <span class="ms-pn-l">${x.label}</span></a>` : '<span aria-hidden="true"></span>';
  return `<nav class="ms-prevnext">${a(prev, 'ms-prev', 'Previous', 'הקודם')}${a(next, 'ms-next', 'Next', 'הבא')}</nav>`;
}

export function home(ctx: SiteCtx): Crumb {
  return { href: `${ctx.base}/`, label: ctx.b(ctx.site.name) };
}

/** A site with one teacher: drop the framework's "· 1 teachers". */
export function oneTeacher(ctx: SiteCtx, html: string): string {
  return html
    .split(` <span class="ms-sep" aria-hidden="true">·</span> ${num(1)} ${ctx.t('speakers')}`).join('')
    .split(` <span class="ms-cell-sp">· ${num(1)} ${ctx.t('speakers')}</span>`).join('');
}

export function intro(ctx: SiteCtx, p: Params): string {
  return p['intro'] ? `<p class="rcs-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
}
