/**
 * Helpers for farkash's site modules (not a module: no route names it).
 *
 * The site is a course catalogue, so most of it is one question: where does a row sit in a
 * year of learning? Every answer here reads fields, never a title:
 * - a Sefer HaMaamarim "book" is a `section` sid (`sec:sefer_hamaamarim_<rebbe>:<year>`, its
 *   URL key `ctx.sectionKey`: 5679) or, for the three volumes of Melukat, the work
 *   `work:sefer_hamaamarim_melukat` (key `melukat`);
 * - a maamar is a `piece_sid` (label and year from `pieces.json`); parts are ordered by
 *   `units[].ord` (the class order, build/derive `orderIn`) and labelled by `part_no`;
 * - the place in the year comes from `parsha` (chumash = the parsha subject's parent; order =
 *   the subjects' `ord`) and `cal` (a named day's month is its parent subject, see `calPos`);
 *   maamarim on one parsha or day follow the piece subject's `ord`;
 * - a book's Rebbe is its rows' `rebbe` (one per row: `rebbe_method` `piece_owner`), and "N of M"
 *   counts the pieces whose subject hangs under the book's year section;
 * - classes on one text in a playlist of many are a course of the data (`RecordingDetail.course`),
 *   named by `courses.json` `name`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_FILES, type Bilingual, type Course, type RecordingDetail, type Sid } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { orderIn } from '../../../build/derive';
import { calOrder, hebYear, MONTH_ORDER, yearNum } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;
export const params = (route: RouteConfig): Params => (route.params ?? {}) as Params;
export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

export const MELUKAT_WORK = 'work:sefer_hamaamarim_melukat';
/** A year of one Rebbe's Sefer HaMaamarim (each Rebbe's is a work of its own). */
const YEAR_SECTION = /^sec:sefer_hamaamarim_(?:maharash|rashab|rayatz|rebbe):/;
const MELUKAT_PREFIX = 'sec:sefer_hamaamarim_melukat:';

/** A course's name in the data (`courses.json` `name`), or null. */
export function courseName(ctx: SiteCtx, id: number): string | null {
  const names = ctx.cache('fk:courses', () => {
    const f = join(ctx.model.dir, DATA_FILES.courses);
    if (!existsSync(f)) throw new Error(`farkash: ${DATA_FILES.courses} is missing from the data build`);
    return new Map((JSON.parse(readFileSync(f, 'utf8')) as Course[]).map((c) => [c.id, c.name]));
  });
  return names.get(id) ?? null;
}

/** Prefix of a group key that is a course (`c-<id>`), beside the playlists' own ids. */
const COURSE = 'c-course-';
export const courseKey = (r: RecordingDetail): string | null => (r.course ? `${COURSE}${r.course.id}` : null);
export const courseIdOf = (key: string): number | null => (key.startsWith(COURSE) ? Number(key.slice(COURSE.length)) : null);

/** Rows in class order: grouped by their first class (units[0]), parts by `units[].ord`. */
export function inClassOrder(rows: RecordingDetail[]): RecordingDetail[] {
  const first = new Map<number, number>();
  for (const r of rows) {
    const u = r.units[0]?.uid;
    if (u !== undefined) first.set(u, Math.min(first.get(u) ?? Infinity, r.o));
  }
  const k = (r: RecordingDetail) => (r.units[0] ? (first.get(r.units[0].uid) ?? r.o) : r.o);
  return [...rows].sort((a, b) => k(a) - k(b) || orderIn(a, a.units[0]?.uid ?? null) - orderIn(b, b.units[0]?.uid ?? null) || a.o - b.o);
}

/** "Part 3" from `part_no` (null: no label). */
export function partX(r: RecordingDetail): [string, string] | null {
  return r.part_no !== null ? [`Part ${r.part_no}`, `חלק ${r.part_no}`] : null;
}

// --- books ---------------------------------------------------------------------------------

export interface Book {
  /** URL key: the year (`5679`) or `melukat`. */
  key: string;
  /** The section sid, or the Melukat work sid. */
  sid: Sid;
  rebbe: Sid | null;
  year: number | null;
  rows: RecordingDetail[];
  /** Melukat: its volumes (section sids) in natural order. */
  vols: Sid[];
}

/** The Sefer HaMaamarim books of the selection (`where`), in Rebbe order (`rebbes`) then year; Melukat last. */
export function books(ctx: SiteCtx, where: unknown, rebbes: string[] = []): Book[] {
  return ctx.cache(`fk:books:${JSON.stringify(where ?? null)}`, () => {
    const by = new Map<string, Book>();
    for (const r of ctx.filter(ctx.rows, where)) {
      // A Melukat maamar whose volume the data does not give yet is in the Melukat book too, in no volume.
      const secs = r.work.includes(MELUKAT_WORK) && !r.section.some((s) => s.startsWith(MELUKAT_PREFIX)) ? [...r.section, `${MELUKAT_PREFIX}?`] : r.section;
      for (const s of secs) {
        let key: string;
        let sid: string;
        if (YEAR_SECTION.test(s)) {
          key = ctx.sectionKey(s);
          sid = s;
        } else if (s.startsWith(MELUKAT_PREFIX)) {
          key = 'melukat';
          sid = MELUKAT_WORK;
        } else continue;
        let b = by.get(key);
        if (!b) {
          b = { key, sid, rebbe: null, year: null, rows: [], vols: [] };
          by.set(key, b);
        } else if (b.sid !== sid) throw new Error(`farkash: book key ${key} for both ${b.sid} and ${sid}`);
        if (!b.rows.includes(r)) b.rows.push(r);
        if (key === 'melukat' && !s.endsWith(':?') && !b.vols.includes(s)) b.vols.push(s);
      }
    }
    // A book's Rebbe: its rows' `rebbe`, one Rebbe per row since the data cut a row that named two
    // to its piece's owner (`rebbe_method` `piece_owner`: the Rayatz's תר"פ). Two would be a data error.
    for (const b of by.values()) {
      if (b.key === 'melukat') continue;
      const rebbes = new Set(b.rows.flatMap((r) => r.rebbe));
      if (rebbes.size > 1) throw new Error(`farkash: book ${b.key} has rows of ${[...rebbes].join(', ')}`);
      b.rebbe = ([...rebbes][0] ?? null) as Sid | null;
    }
    // A book's year is its section's year: the year its rows carry most often.
    for (const b of by.values()) {
      if (b.key === 'melukat') continue;
      const n = new Map<string, number>();
      for (const r of b.rows) for (const y of r.year) n.set(y, (n.get(y) ?? 0) + 1);
      const best = [...n.entries()].sort((a, c) => c[1] - a[1])[0];
      b.year = best ? yearNum(best[0]) : null;
    }
    for (const b of by.values()) b.vols.sort((a, c) => a.localeCompare(c, 'en', { numeric: true }));
    const rank = (b: Book) => (b.key === 'melukat' ? 1e9 : (rebbes.includes(b.rebbe ?? '') ? rebbes.indexOf(b.rebbe ?? '') : 99) * 1e5 + (b.year ?? 0));
    return [...by.values()].sort((a, b) => rank(a) - rank(b));
  });
}

/** The book's title: the section's short label (`תרע"ט` / `5679`), or the Melukat work's name. */
export function bookTitle(ctx: SiteCtx, b: Book): Bilingual {
  const s = ctx.subject(b.sid);
  if (b.key === 'melukat') return { he: s?.label_he ?? 'ספר המאמרים מלוקט', en: s?.label_en ?? 'Sefer HaMaamarim Melukat' };
  return { he: s?.short?.he ?? s?.label_he ?? b.key, en: s?.short?.en ?? s?.label_en ?? b.key };
}

/** The book's full title: the section's label (`ספר המאמרים תרע"ט`), or the Melukat work's name. */
export function bookFullTitle(ctx: SiteCtx, b: Book): Bilingual {
  const s = ctx.subject(b.sid);
  return { he: s?.label_he ?? b.key, en: s?.label_en ?? s?.label_he ?? b.key };
}

/** The big numeral of a year book (`תרע"ט` in Hebrew, 5679 in English). */
export function yearNumeral(b: Book): string {
  if (b.year === null) return '';
  return `<span class="ui-en">${b.year}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(b.year)}</span>`;
}

/**
 * The maamarim of that year that the archive's catalogue knows: `pieces.json` pieces of kind
 * `maamar` whose subject hangs under the book's year section (unified pieces `section`, carried
 * as the piece subject's `parent`).
 */
export function catalogMaamarim(ctx: SiteCtx, b: Book): number | null {
  if (b.key === 'melukat') return null;
  const sec = ctx.subject(b.sid);
  if (!sec) return null;
  let n = 0;
  for (const p of ctx.model.pieces.values()) if (p.kind === 'maamar' && ctx.model.subjects[p.i]?.parent === sec.i) n++;
  return n || null;
}

export interface Maamar { sid: Sid; label: string; rows: RecordingDetail[] }

/** A book's rows by maamar (`piece_sid`), and the rows with none. */
export function maamarim(ctx: SiteCtx, rows: RecordingDetail[]): { pieces: Maamar[]; loose: RecordingDetail[] } {
  const m = new Map<string, RecordingDetail[]>();
  const loose: RecordingDetail[] = [];
  for (const r of rows) {
    if (r.piece_sid) m.set(r.piece_sid, [...(m.get(r.piece_sid) ?? []), r]);
    else loose.push(r);
  }
  const pieces = [...m.entries()].map(([sid, rs]) => ({ sid, label: ctx.model.pieces.get(sid)?.label_he ?? ctx.subject(sid)?.label_he ?? sid, rows: inClassOrder(rs) }));
  return { pieces, loose: inClassOrder(loose) };
}

/**
 * A maamar's place among its year's maamarim: its subject's `ord` (unified pieces `ord`, by the
 * occasion each maamar was said for), when unified ordered it by more than its label.
 */
export function pieceOrd(ctx: SiteCtx, m: Maamar): number {
  const s = ctx.subject(m.sid);
  return s && s.ord_method && s.ord_method !== 'label' ? s.ord : 1e6;
}

/** URL key of a maamar: the piece subject's slug folded to `[a-z0-9-]` (as the framework `piece` keys it). */
export function pieceKey(ctx: SiteCtx, sid: string): string {
  const s = ctx.subject(sid);
  return (s?.slug ?? sid).replace(/[^A-Za-z0-9_-]+/g, '-').toLowerCase();
}

// --- place in the year ---------------------------------------------------------------------

/**
 * Position of a `cal` sid in the year (month order × 100 + day); null if unknown. A named day sits
 * under its parent in the subjects: a day (its date) or a month (`vocab/calendar.json` `month`:
 * Shabbos Shuva in Tishrei, the four parshiyos in Adar). The data names the month, not the day, so
 * the day in that month is the luach's (`DayCopy.named`, the computed calendar), else after the
 * month's dated days by the named days' `ord`. A named day with no parent spans several months
 * (`cal:bein_hametzarim`): it takes the first luach day that names it.
 */
export function calPos(ctx: SiteCtx, sid: Sid): number | null {
  if (/^cal:\d\d-\d\d$/.test(sid)) return calOrder(sid);
  const mm = /^cal:(\d\d)$/.exec(sid);
  if (mm) return MONTH_ORDER.indexOf(mm[1] as string) * 100;
  const s = ctx.subject(sid);
  if (!s) return null;
  const p = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  if (p?.cal_kind === 'date') return calPos(ctx, p.sid);
  const days = ctx.days.filter((d) => d.named.includes(sid) || d.cal === sid).map((d) => calOrder(d.cal));
  if (p?.cal_kind === 'month') {
    const m = calPos(ctx, p.sid);
    if (m === null) return null;
    return days.find((x) => x > m && x < m + 100) ?? m + s.ord;
  }
  return days.length ? Math.min(...days) : null;
}

export interface Place {
  /** Group key: `chumash:…`, `moadim` (a `cal` day, no parsha) or `other`. */
  group: string;
  /** Sort key within the year. */
  pos: number;
}

function parshaPos(ctx: SiteCtx, sid: Sid): { chumash: string; pos: number } | null {
  const s = ctx.subject(sid);
  if (!s) return null;
  const c = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  if (!c) return null;
  return { chumash: c.sid, pos: c.ord * 100 + s.ord };
}

/** Where rows sit in the year: by their earliest parsha (its chumash), else their earliest `cal` day (yom tov, from Tishrei on). */
export function placeOf(ctx: SiteCtx, rows: RecordingDetail[]): Place {
  let best: { chumash: string; pos: number } | null = null;
  for (const r of rows) for (const p of r.parsha) {
    const x = parshaPos(ctx, p);
    if (x && (!best || x.pos < best.pos)) best = x;
  }
  if (best) return { group: best.chumash, pos: 10000 + best.pos };
  let c: number | null = null;
  for (const r of rows) for (const s of r.cal) {
    const x = calPos(ctx, s);
    if (x !== null && (c === null || x < c)) c = x;
  }
  if (c === null) return { group: 'other', pos: 1e7 };
  return { group: 'moadim', pos: 100000 + c };
}

/** Group label: the chumash's name, or "Yom tov". */
export function placeLabel(ctx: SiteCtx, group: string): string {
  if (group.startsWith('chumash:')) return ctx.subjectHtml(group);
  if (group === 'moadim') return bi('Yom tov and special days', 'מועדים וימים מיוחדים');
  return bi('The parsha or day is not given', 'הפרשה או היום לא צוינו');
}

/**
 * Items grouped by their place, groups and items in year order. `ordOf` breaks ties between items
 * on the same parsha or day (a maamar's place in its year: `pieceOrd`); then upload order.
 */
export function byPlace<T>(ctx: SiteCtx, items: T[], rowsOf: (t: T) => RecordingDetail[], ordOf: (t: T) => number = () => 0): { group: string; items: T[] }[] {
  const placed = items.map((t) => ({ t, p: placeOf(ctx, rowsOf(t)), k: ordOf(t), o: Math.min(...rowsOf(t).map((r) => r.o)) }));
  placed.sort((a, b) => a.p.pos - b.p.pos || a.k - b.k || a.o - b.o);
  const out = new Map<string, { group: string; items: T[]; pos: number }>();
  for (const x of placed) {
    const g = out.get(x.p.group) ?? { group: x.p.group, items: [], pos: x.p.pos };
    g.items.push(x.t);
    out.set(x.p.group, g);
  }
  return [...out.values()].sort((a, b) => (a.group.startsWith('chumash:') && b.group.startsWith('chumash:') ? (ctx.subject(a.group)?.ord ?? 0) - (ctx.subject(b.group)?.ord ?? 0) : a.pos - b.pos));
}

/** The first parsha or dated day of the rows, as a short tag (`[en, he]`) for a row's meta line. */
export function placeTag(ctx: SiteCtx, rows: RecordingDetail[]): [string, string] | null {
  const r = rows[0];
  if (!r) return null;
  const sid = r.parsha[0] ?? r.cal.find((s) => calPos(ctx, s) !== null) ?? null;
  const s = sid ? ctx.subject(sid) : undefined;
  if (!s) return null;
  const he = s.label_he ?? s.label_en ?? '';
  return [s.label_en ?? he, he];
}

/** "5786" / `תשפ"ו` where the data states the year the class was given. */
export function taughtTag(r: RecordingDetail): [string, string] | null {
  const y = r.class_date?.taught_year;
  return y ? [String(y), hebYear(y)] : null;
}

// --- small markup --------------------------------------------------------------------------

/** "12 · 3.5" with the units drawn by CSS (a long mafteach line has no room for words). */
export function nh(ctx: SiteCtx, rows: RecordingDetail[], parts = false): string {
  const st = ctx.stats(rows);
  return `<span class="fk-nh"><span class="${parts ? 'fk-p' : 'fk-n'}${st.n === 1 ? '1' : ''}">${num(st.n)}</span>${st.h > 0 ? ` <span class="fk-h">${num(st.h)}</span>` : ''}</span>`;
}

/** Local progress over a set of rows (the framework's `[data-ms-course]` counter on an id shard). */
export function progress(ctx: SiteCtx, name: string, rows: RecordingDetail[]): string {
  const ids = ctx.shard(`ids-${name}`, rows.map((r) => r.id));
  return `<div class="fk-progress" data-ms-course><div class="ms-progress" data-ms-progress data-ms-ids="${esc(ids)}"><progress max="${rows.length}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(rows.length)} ${ctx.t('heard')}</span></div></div>`;
}
