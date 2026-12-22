/**
 * Helpers shared by klyne's site modules (not a module: no route names it).
 *
 * Fields read, never a title or a label's text (AGENTS.md "Data first"):
 * - which page a row is on: the `where` of the four list routes (farbrengens, maamarim, Derech Mitzvosecha,
 *   shiurim), over `genre` and `work`; `partition` fails the build when a row is on two pages or none;
 * - a row's occasion: its `cal` sids with role "occasion", a month dropped when one of its days is there, the
 *   first in the order of the year (`calRank`) when it has several (12–13 Tammuz → 12 Tammuz);
 * - the year he gave a class: `class_date.taught_year` (methods `title_hebrew_year`, `hm_filename_year`);
 * - a part: `part_no`; a course: `piece_sid` (the maamar) or `series_id` (the YouTube playlist), in
 *   `series_pos` order;
 * - whose maamar: the `rebbe` field; "newest": `ytchassidus.upload_date`, else `class_date.ceiling`.
 */
import { createHash } from 'node:crypto';
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { esc, type SiteCtx } from '../../../build/context';
import { hebYear, partLabel } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

/** Two-span chrome (English and Hebrew). */
export function t2(en: string, he: string): string {
  return `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
}

// --- the four list pages ---------------------------------------------------------------------------------

export interface Door { label: Bilingual; sub?: Bilingual }
export interface Part { route: RouteConfig; href: string; door: Door | null; rows: RecordingDetail[] }

/** The list routes (a `where` in params) and their rows; every row of the site on exactly one. */
export function partition(ctx: SiteCtx): Part[] {
  return ctx.cache('kl:parts', () => {
    const parts: Part[] = ctx.routes
      .filter((r) => !r.path.includes(':') && params(r)['where'] !== undefined)
      .map((r) => ({ route: r, href: ctx.base + r.path, door: (params(r)['door'] as Door | undefined) ?? null, rows: ctx.filter(ctx.rows, params(r)['where']) }));
    const seen = new Map<string, string>();
    for (const p of parts) for (const r of p.rows) {
      const at = seen.get(r.id);
      if (at) throw new Error(`klyne: row ${r.id} is on ${at} and ${p.route.path}`);
      seen.set(r.id, p.route.path);
    }
    const lost = ctx.rows.filter((r) => !seen.has(r.id));
    if (lost.length) throw new Error(`klyne: rows on no page: ${lost.map((r) => r.id).join(', ')}`);
    return parts;
  });
}

export function partRows(ctx: SiteCtx, route: RouteConfig): RecordingDetail[] {
  return partition(ctx).find((p) => p.route === route)?.rows ?? [];
}

// --- occasions --------------------------------------------------------------------------------------------

/** The occasion sids of a row: `cal` with role "occasion", a month dropped when one of its days is there. */
export function occasionsOf(ctx: SiteCtx, r: RecordingDetail): string[] {
  const cal = r.cal.filter((c) => (r.cal_role[c] ?? 'occasion') === 'occasion');
  const parents = new Set(cal.map((c) => ctx.subject(c)?.parent).filter((p): p is number => p !== null && p !== undefined));
  return cal.filter((c) => {
    const s = ctx.subject(c);
    return !(s && parents.has(s.i));
  });
}

/** Calendar order of an occasion sid: month (`Subject.ord` of the month, Tishrei first), then day; seasons last. */
export function calRank(ctx: SiteCtx, sid: string): number {
  const s = ctx.subject(sid);
  if (!s) return 1e9;
  const parent = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  if (parent) return parent.ord * 100 + s.ord;
  if (s.cal_kind === 'month') return s.ord * 100;
  return 1e6 + s.ord;
}

/** The row's occasion: the first of its occasions in the order of the year, or null. */
export function occasionOf(ctx: SiteCtx, r: RecordingDetail): string | null {
  const o = occasionsOf(ctx, r).sort((a, b) => calRank(ctx, a) - calRank(ctx, b));
  return o[0] ?? null;
}

/** The month key of an occasion (`03`): itself when a month, else its parent month. Null for a season. */
export function monthKey(ctx: SiteCtx, sid: string): string | null {
  const s = ctx.subject(sid);
  if (!s) return null;
  if (s.cal_kind === 'month') return ctx.sectionKey(sid);
  const p = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return p && p.cal_kind === 'month' ? ctx.sectionKey(p.sid) : null;
}

/** Rows by occasion, in the order of the year; rows with none are left out. */
export function byOccasion(ctx: SiteCtx, rows: RecordingDetail[]): [string, RecordingDetail[]][] {
  const m = new Map<string, RecordingDetail[]>();
  for (const r of rows) {
    const o = occasionOf(ctx, r);
    if (o) m.set(o, [...(m.get(o) ?? []), r]);
  }
  return [...m].sort((a, b) => calRank(ctx, a[0]) - calRank(ctx, b[0]));
}

/** The fragment id of an occasion's group (the same on every page that groups by occasion). */
export function occId(ctx: SiteCtx, sid: string): string {
  return `o-${ctx.sectionKey(sid)}`;
}

// --- years, parts, order ------------------------------------------------------------------------------------

export function taughtYear(r: RecordingDetail): number | null {
  return r.class_date?.taught_year ?? null;
}

/** "5786" / "תשפ״ו". */
export function yearPair(y: number): [string, string] {
  return [String(y), hebYear(y)];
}

/** A row's extra label: its part (`part_no`), then the year he gave it (`class_date.taught_year`). */
export function rowX(r: RecordingDetail): [string, string] | null {
  const y = taughtYear(r);
  const p = r.part_no ? partLabel(r.part_no) : null;
  if (!p && !y) return null;
  if (!y) return p;
  const yp = yearPair(y);
  if (!p) return yp;
  return [`${p[0]} · ${yp[0]}`, `${p[1]} · ${yp[1]}`];
}

/** Newest year first, then the order of the year's parts (`part_no`), then ordinal. */
export function newestYearFirst(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => (taughtYear(b) ?? 0) - (taughtYear(a) ?? 0) || (a.part_no ?? 0) - (b.part_no ?? 0) || a.o - b.o);
}

/** The day a row went up: `ytchassidus.upload_date`, else `class_date.ceiling`. */
export function upDay(r: RecordingDetail): string {
  return r.ytchassidus?.upload_date ?? r.class_date?.ceiling ?? '';
}

/** Newest upload first, then the later place in its playlist. */
export function newest(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => upDay(b).localeCompare(upDay(a)) || (b.series_pos ?? 0) - (a.series_pos ?? 0) || b.o - a.o);
}

/** Course order: place in the playlist (`series_pos`, else `part_no`), then upload day, then ordinal. */
export function inCourse(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => (a.series_pos ?? a.part_no ?? 0) - (b.series_pos ?? b.part_no ?? 0) || upDay(a).localeCompare(upDay(b)) || a.o - b.o);
}

/** The series' name as the source gives it (the YouTube playlist's title, or the site's category path). */
export function seriesLabel(ctx: SiteCtx, id: string): string {
  const s = ctx.model.series.get(id);
  const t = s ? (s.name ?? s.label ?? id) : id;
  return `<span lang="he" dir="auto">${esc(t)}</span>`;
}

/** A site with one teacher: drop the framework's "· 1 teachers" from stats lines. */
export function oneTeacher(ctx: SiteCtx, html: string): string {
  return html.split(`${SEP}1 ${ctx.t('speakers')}`).join('');
}

/** An intro paragraph from params. */
export function intro(ctx: SiteCtx, p: Params): string {
  return p['intro'] ? `<p class="kl-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
}

/** The "this month" stamp, shown by theme.css on the visitor's month (site.json `local_date`). */
export function nowStamp(ctx: SiteCtx): string {
  return `<span class="kl-now">${ctx.b({ en: 'this month', he: 'החודש' })}</span>`;
}

// --- courses: one maamar, or one playlist ------------------------------------------------------------------

export interface Course { key: string; piece: string | null; series: string | null; rows: RecordingDetail[] }

/** A row's course: its maamar (`piece_sid`) whatever playlist holds it, else its playlist (`series_id`), else itself. */
export function courseKeyOf(r: RecordingDetail): string {
  return r.piece_sid ? `p:${r.piece_sid}` : r.series_id ? `s:${r.series_id}` : `r:${r.id}`;
}

/** The maamar's year: the piece's `year`, else the rows' `year` sid (the maamar's year, not the class's). */
export function courseYear(ctx: SiteCtx, c: Course): number {
  const py = c.piece ? ctx.model.pieces.get(c.piece)?.year : null;
  if (py) return py;
  const ys = c.rows.flatMap((r) => r.year.map((s) => (/^year:(\d+)$/.exec(s) ? Number(s.slice(5)) : null))).filter((y): y is number => y !== null);
  return ys.length ? Math.min(...ys) : 1e5;
}

/** Rows as courses (each in course order), by the maamar's year, then size. */
export function coursesOf(ctx: SiteCtx, rows: RecordingDetail[]): Course[] {
  const m = new Map<string, Course>();
  for (const r of rows) {
    const key = courseKeyOf(r);
    const c = m.get(key) ?? { key, piece: r.piece_sid, series: r.piece_sid ? null : r.series_id, rows: [] };
    c.rows.push(r);
    m.set(key, c);
  }
  return [...m.values()].map((c) => ({ ...c, rows: inCourse(c.rows) }))
    .sort((a, b) => courseYear(ctx, a) - courseYear(ctx, b) || b.rows.length - a.rows.length || a.key.localeCompare(b.key));
}

/** The URL segment of a course: the playlist's id, or `m-` and the maamar's key in the maamarim collection. */
export function courseSlug(c: Course): string {
  return c.piece ? `m-${maamarKey(c.piece)}` : (c.series ?? c.key.slice(2));
}

/** The maamarim collection's key of a piece (`/maamarim/m/<key>/`). */
export function maamarKey(sid: string): string {
  return createHash('sha256').update(sid).digest('hex').slice(0, 10);
}

/** The course's name: the maamar's label (pieces.json `label_he`, with its year when the label lacks it), else the playlist's. */
export function courseName(ctx: SiteCtx, c: Course): string {
  const pc = c.piece ? ctx.model.pieces.get(c.piece) : undefined;
  if (pc) return `<span lang="he" dir="rtl">${esc(pc.label_he)}${pc.year && !pc.label_year ? ` ${hebYear(pc.year)}` : ''}</span>`;
  return c.series ? seriesLabel(ctx, c.series) : '';
}

/** "5782–5784" (the years he gave its classes, `class_date.taught_year`), or ''. */
export function yearSpan(rows: RecordingDetail[]): [string, string] | null {
  const ys = rows.map(taughtYear).filter((y): y is number => y !== null);
  if (!ys.length) return null;
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  return lo === hi ? yearPair(lo) : [`${lo}–${hi}`, `${hebYear(lo)}–${hebYear(hi)}`];
}

/** One line of an index of courses: name (linked to its page when it has one), classes, hours, years. */
export function courseLine(ctx: SiteCtx, c: Course, href: string | null): string {
  const st = ctx.stats(c.rows);
  const ys = yearSpan(c.rows);
  const meta = `<span class="ms-n" data-n="${st.n}">${num(st.n)}${SEP}${num(st.h)} ${ctx.t('hours')}${ys ? `${SEP}${t2(ys[0], ys[1])}` : ''}</span>`;
  const name = courseName(ctx, c);
  return `<li>${href ? `<a href="${esc(href)}">${name}</a>` : name} ${meta}</li>`;
}

/** A course of this many classes or more has its own page (site:coursepage). */
export const COURSE_MIN = 2;
