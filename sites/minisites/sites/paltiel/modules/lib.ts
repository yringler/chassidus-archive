/**
 * Helpers shared by paltiel's site modules (not a module: no route names it).
 *
 * Everything here reads fields of the data, never a title or a label's text (AGENTS.md "Data first"):
 * - a playlist is the row's `series_id` (`series.json`: `name`, the playlist's own title; `shape` from the
 *   channel's playlist map: course, occasion, recurring, topic, section, collection), its order `series_pos`;
 * - a day of the year is a `cal` sid with role "occasion" (a month dropped when one of its days is there),
 *   in calendar order by the subjects' `parent` and `ord`;
 * - a farbrengen is `genre:farbrengen`; one farbrengen in parts shares `event.key` (ytchassidus `event`:
 *   speaker, occasion and class year);
 * - a parsha is `parsha`, its chumash the parsha subject's `parent`;
 * - a maamar is `genre:maamar` (or `work:torah_or`), the year of the maamar its `year` sid;
 * - the year a class was given is `class_date.taught_year` (a stated date only); the upload day
 *   (`class_date.ceiling`) is an upper bound and is never shown as the class date.
 *
 * Rooms: a route of `site:room` selects its rows with `where`, plus every row of the playlists it names in
 * `series`; a route with `rest: true` holds the rows no other room holds. The home page's doors count the
 * rows of the page they open, from these same functions.
 */
import type { Bilingual, RecordingDetail, Series, Subject } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { hebYear, monthHtml, MONTH_ORDER } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;
export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

/** The name of his own website, as it calls itself. */
export const OWN_SITE_NAME = 'Inside Chassidus';

/**
 * His own website (owner decision 2026-12-21: link it prominently), for the home hero. The address is site.json
 * `footer_links[0].href`, the link the framework puts in the footer of every page, so the two never differ.
 */
export function ownSiteHtml(ctx: SiteCtx, cls = 'pt-own'): string {
  const href = ctx.site.footer_links?.[0]?.href;
  if (!href) throw new Error('paltiel: site.json footer_links[0] (his own site) is missing');
  const host = new URL(href).hostname.replace(/^www\./, '');
  return `<p class="${cls}"><a href="${esc(href)}" rel="noopener">${ctx.b({ en: 'His own site:', he: 'האתר שלו:' })} <strong>${esc(OWN_SITE_NAME)}</strong> <span class="pt-host">${esc(host)}</span> <span aria-hidden="true">↗</span></a></p>`;
}

// ---------------------------------------------------------------------------
// Rows and labels
// ---------------------------------------------------------------------------

export function taught(r: RecordingDetail): number | null {
  return r.class_date?.taught_year ?? null;
}

export function yearHtml(y: number): string {
  return `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>`;
}

/** A row's extra label: the year the class was given, where the data states one. */
export function rowX(r: RecordingDetail): [string, string] | null {
  const y = taught(r);
  return y ? [String(y), hebYear(y)] : null;
}

/** In playlist order (`series_pos`), then ordinal. */
export function inSeries(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => (a.series_id ?? '').localeCompare(b.series_id ?? '') || (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o);
}

/** Newest upload first (`class_date.ceiling`), then ordinal. */
export function newest(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => (b.class_date?.ceiling ?? '').localeCompare(a.class_date?.ceiling ?? '') || b.o - a.o);
}

export function list(ctx: SiteCtx, rows: RecordingDetail[], toolbar = true): string {
  return ctx.list(rows, { x: rowX, toolbar });
}

// ---------------------------------------------------------------------------
// Playlists (series)
// ---------------------------------------------------------------------------

export interface PL { id: string; s: Series | undefined; rows: RecordingDetail[] }

/** The selection's playlists, each with its rows in playlist order. */
export function playlists(ctx: SiteCtx): PL[] {
  return ctx.cache('pt:pl', () => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) if (r.series_id) m.set(r.series_id, [...(m.get(r.series_id) ?? []), r]);
    return [...m].map(([id, rows]) => ({ id, s: ctx.model.series.get(id), rows: inSeries(rows) }))
      .sort((a, b) => b.rows.length - a.rows.length || a.id.localeCompare(b.id));
  });
}

/** A playlist with its own page: two rows or more. */
export const PL_MIN = 2;

export function plHref(ctx: SiteCtx, id: string | null): string | null {
  if (!id) return null;
  const pl = playlists(ctx).find((x) => x.id === id);
  if (!pl || pl.rows.length < PL_MIN) return null;
  return ctx.href('site:series', () => true, { key: id });
}

/** The playlist's own name, as its source gives it. */
export function plName(ctx: SiteCtx, id: string): string {
  const s = ctx.model.series.get(id);
  return `<span dir="auto">${esc(s?.name || s?.label || id)}</span>`;
}

/** A group of rows from one or more playlists: a subheading per playlist (linking its page) when there are two or more. */
export function byPlaylist(ctx: SiteCtx, rows: RecordingDetail[], o: { level?: 3 | 4 } = {}): string {
  const m = new Map<string, RecordingDetail[]>();
  for (const r of inSeries(rows)) m.set(r.series_id ?? '', [...(m.get(r.series_id ?? '') ?? []), r]);
  if (m.size < 2) return list(ctx, inSeries(rows));
  const h = o.level ?? 3;
  const keys = [...m.keys()].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || (m.get(b)?.length ?? 0) - (m.get(a)?.length ?? 0));
  return keys.map((k) => {
    const rs = m.get(k) as RecordingDetail[];
    const href = plHref(ctx, k || null);
    const name = k ? plName(ctx, k) : ctx.b({ en: 'In no playlist', he: 'לא ברשימת השמעה' });
    const link = href ? ` <a class="pt-pl-all" href="${esc(href)}">${ctx.b({ en: 'the whole playlist', he: 'כל הרשימה' })} <span aria-hidden="true">→</span></a>` : '';
    return `<h${h} class="pt-sub">${name} <span class="ms-n">${num(rs.length)}</span>${link}</h${h}>${list(ctx, rs, false)}`;
  }).join('');
}

// ---------------------------------------------------------------------------
// Days of the year
// ---------------------------------------------------------------------------

/** The occasion sids of a row: `cal` with role occasion, a month dropped when one of its days is there. */
export function occasionsOf(ctx: SiteCtx, r: RecordingDetail): string[] {
  const cal = r.cal.filter((c) => (r.cal_role[c] ?? 'occasion') !== 'delivered');
  const parents = new Set(cal.map((c) => ctx.subject(c)?.parent).filter((p): p is number => p !== null && p !== undefined));
  return cal.filter((c) => {
    const s = ctx.subject(c);
    return !(s && parents.has(s.i));
  });
}

function parentOf(ctx: SiteCtx, s: Subject): Subject | undefined {
  return s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
}

/** The month key (`03`) of an occasion: its own (a month) or its parent's; Tishrei's named days (parent 0) too. */
export function monthOf(ctx: SiteCtx, sid: string): string | null {
  const s = ctx.subject(sid);
  if (!s) return null;
  if (s.cal_kind === 'month') return ctx.sectionKey(sid);
  const p = parentOf(ctx, s);
  return p && p.cal_kind === 'month' ? ctx.sectionKey(p.sid) : null;
}

/** Calendar order from Tishrei: month (MONTH_ORDER), then the day's `ord` (the month itself first); seasons last. */
export function calRank(ctx: SiteCtx, sid: string): number {
  const s = ctx.subject(sid);
  const mk = monthOf(ctx, sid);
  if (!s || mk === null) return 1e6 + (s?.ord ?? 0);
  const m = MONTH_ORDER.indexOf(mk);
  return (m < 0 ? 50 : m) * 1000 + (s.cal_kind === 'month' ? 0 : 1 + s.ord);
}

/** Occasions of the selection in calendar order: sid → rows. */
export function occasions(ctx: SiteCtx): [string, RecordingDetail[]][] {
  return ctx.cache('pt:occ', () => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) for (const c of occasionsOf(ctx, r)) m.set(c, [...(m.get(c) ?? []), r]);
    return [...m].sort((a, b) => calRank(ctx, a[0]) - calRank(ctx, b[0]) || a[0].localeCompare(b[0]));
  });
}

export function occRows(ctx: SiteCtx): RecordingDetail[] {
  return ctx.cache('pt:occrows', () => ctx.rows.filter((r) => occasionsOf(ctx, r).length > 0));
}

export function occHref(ctx: SiteCtx, sid: string): string | null {
  return ctx.subject(sid) ? ctx.href('site:year', () => true, { cal: ctx.sectionKey(sid) }) : null;
}

export function monthLabel(ctx: SiteCtx, mm: string | null): string {
  return mm === null ? ctx.b({ en: 'Seasons', he: 'תקופות' }) : monthHtml(ctx, mm);
}

// ---------------------------------------------------------------------------
// Farbrengens
// ---------------------------------------------------------------------------

export function isFarbrengen(r: RecordingDetail): boolean {
  return r.genre.includes('genre:farbrengen');
}

const partOrder = (a: RecordingDetail, b: RecordingDetail) => (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o;

/** Farbrengen rows as farbrengens: one per `event.key`, its parts in order; rows with no event each alone. Earliest year first. */
export function farbrengens(ctx: SiteCtx, rows: RecordingDetail[]): { key: string; year: number | null; rows: RecordingDetail[]; event: boolean }[] {
  const m = new Map<string, RecordingDetail[]>();
  for (const r of rows) {
    const k = r.event?.key ? `e:${r.event.key}` : `r:${r.id}`;
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m].map(([key, rs]) => {
    const ys = rs.map(taught).filter((y): y is number => y !== null);
    return { key, year: ys.length ? Math.min(...ys) : null, rows: [...rs].sort(partOrder), event: key.startsWith('e:') };
  }).sort((a, b) => (a.year ?? 1e9) - (b.year ?? 1e9) || (a.rows[0]?.o ?? 0) - (b.rows[0]?.o ?? 0));
}

/** One occasion's farbrengens: each event a subheading (its year and parts), the single rows after under one heading. */
export function farbList(ctx: SiteCtx, rows: RecordingDetail[], h: 3 | 4 = 3): string {
  const fs = farbrengens(ctx, rows);
  const events = fs.filter((f) => f.event && f.rows.length > 1);
  const singles = fs.filter((f) => !(f.event && f.rows.length > 1)).flatMap((f) => f.rows);
  const head = (f: (typeof fs)[number]) => `<h${h} class="pt-sub">${f.year ? yearHtml(f.year) : ctx.b({ en: 'Year not given', he: 'בלי שנה' })} <span class="ms-n">${num(f.rows.length)} ${ctx.b({ en: 'parts', he: 'חלקים' })}</span></h${h}>`;
  const ev = events.map((f) => `${head(f)}${list(ctx, f.rows, false)}`).join('');
  const sg = singles.length ? `${events.length ? `<h${h} class="pt-sub">${ctx.b({ en: 'Single talks', he: 'שיחות בודדות' })} <span class="ms-n">${num(singles.length)}</span></h${h}>` : ''}${list(ctx, [...singles].sort((a, b) => (taught(a) ?? 1e9) - (taught(b) ?? 1e9) || a.o - b.o), false)}` : '';
  return ev + sg;
}

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------

export function roomRoutes(ctx: SiteCtx): RouteConfig[] {
  return ctx.routes.filter((r) => r.module === 'site:room');
}

/** The rows of one room route (not the rest room). */
function ownRows(ctx: SiteCtx, route: RouteConfig): RecordingDetail[] {
  const p = params(route);
  const series = new Set(Array.isArray(p['series']) ? (p['series'] as string[]) : []);
  const hit = new Set(p['where'] !== undefined ? ctx.filter(ctx.rows, p['where']) : []);
  return ctx.rows.filter((r) => hit.has(r) || (r.series_id !== null && series.has(r.series_id)));
}

/** The rows a room's page holds: its own, or for `rest: true` every row no other room and not the year page holds. */
export function roomRows(ctx: SiteCtx, route: RouteConfig): RecordingDetail[] {
  return ctx.cache(`pt:room:${route.path}`, () => {
    if (params(route)['rest'] !== true) return ownRows(ctx, route);
    const taken = new Set<RecordingDetail>(occRows(ctx));
    for (const r of roomRoutes(ctx)) if (params(r)['rest'] !== true) for (const x of ownRows(ctx, r)) taken.add(x);
    return ctx.rows.filter((r) => !taken.has(r));
  });
}

/** The rows of the page at a site path, for a door's count: a room, the year page, or the playlists index. */
export function pageRows(ctx: SiteCtx, path: string): RecordingDetail[] | null {
  const route = ctx.routes.find((r) => r.path === path);
  if (!route) return null;
  if (route.module === 'site:room') return roomRows(ctx, route);
  if (route.module === 'site:year') return occRows(ctx);
  if (route.module === 'site:series') return playlists(ctx).flatMap((x) => x.rows);
  return null;
}

/** Every row is on a room page, the year page, or a playlist page: the build fails otherwise. */
export function checkReach(ctx: SiteCtx): void {
  ctx.cache('pt:reach', () => {
    const on = new Set<RecordingDetail>(occRows(ctx));
    for (const r of roomRoutes(ctx)) for (const x of roomRows(ctx, r)) on.add(x);
    for (const pl of playlists(ctx)) if (pl.rows.length >= PL_MIN) for (const x of pl.rows) on.add(x);
    const lost = ctx.rows.filter((r) => !on.has(r));
    if (lost.length) throw new Error(`paltiel: ${lost.length} rows on no page (${lost.slice(0, 5).map((r) => r.id).join(', ')})`);
    return true;
  });
}

export function statsLine(ctx: SiteCtx, rows: RecordingDetail[]): string {
  return ctx.statsHtml(rows);
}

export function intro(ctx: SiteCtx, p: Params): string {
  return p['intro'] ? `<p class="pt-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
}

export { bi };
