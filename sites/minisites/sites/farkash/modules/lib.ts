/**
 * Helpers for farkash's site modules (not a module: no route names it).
 *
 * The site is a course catalogue, so most of it is one question: where does a row sit in a
 * year of learning? Every answer here reads fields, never a title:
 * - a Sefer HaMaamarim "book" is a `section` sid (`sec:sefer_hamaamarim:<rebbe>:<year>`, its
 *   URL key `ctx.sectionKey`: 5679) or, for the three volumes of Melukat, the work
 *   `work:sefer_hamaamarim_melukat` (key `melukat`);
 * - a maamar is a `piece_sid` (label and year from `pieces.json`); parts are ordered by
 *   `units[].ord` (the class order, build/derive `orderIn`) and labelled by `part_no`;
 * - the place in the year comes from `parsha` (chumash = the parsha subject's parent; order =
 *   the subjects' `ord`) and `cal`. A named day with no month in the subjects (`cal:shabbos_shuva`)
 *   takes the month of the first luach day that names it (`DayCopy.named`).
 */
import type { Bilingual, RecordingDetail, Sid } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { orderIn } from '../../../build/derive';
import { calOrder, hebYear, MONTH_ORDER, yearNum } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;
export const params = (route: RouteConfig): Params => (route.params ?? {}) as Params;
export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

export const MELUKAT_WORK = 'work:sefer_hamaamarim_melukat';
const SECTION_PREFIX = 'sec:sefer_hamaamarim:';
const MELUKAT_PREFIX = 'sec:sefer_hamaamarim_melukat:';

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
      for (const s of r.section) {
        let key: string;
        let sid: string;
        if (s.startsWith(SECTION_PREFIX)) {
          key = ctx.sectionKey(s);
          sid = s;
        } else if (s.startsWith(MELUKAT_PREFIX)) {
          key = 'melukat';
          sid = MELUKAT_WORK;
        } else continue;
        let b = by.get(key);
        if (!b) {
          b = { key, sid, rebbe: r.rebbe[0] ?? null, year: null, rows: [], vols: [] };
          by.set(key, b);
        } else if (b.sid !== sid) throw new Error(`farkash: book key ${key} for both ${b.sid} and ${sid}`);
        if (!b.rows.includes(r)) b.rows.push(r);
        if (key === 'melukat' && !b.vols.includes(s)) b.vols.push(s);
      }
    }
    // A book's Rebbe is the one every row of it carries (a row of תר"פ carries both the Rashab
    // and the Rayatz; `rebbe[0]` alone would file the Rayatz's year under the Rashab).
    for (const b of by.values()) {
      if (b.key === 'melukat') continue;
      const common = b.rows.reduce<string[] | null>((acc, r) => (acc === null ? [...r.rebbe] : acc.filter((x) => r.rebbe.includes(x))), null) ?? [];
      if (common.length === 1) b.rebbe = common[0] as Sid;
      else if (common.length > 1) {
        const n = new Map<string, number>();
        for (const r of b.rows) for (const x of r.rebbe) if (common.includes(x)) n.set(x, (n.get(x) ?? 0) + (r.rebbe.length === 1 ? 2 : 1));
        b.rebbe = ([...n.entries()].sort((a, c) => c[1] - a[1])[0]?.[0] ?? b.rebbe) as Sid;
      }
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
 * The maamarim of that year that the archive's catalogue knows (`pieces.json`: kind `maamar`, the
 * same `year`, owned by Sefer HaMaamarim or the book's Rebbe). An approximation: a piece has no
 * section field (see the spec's data gaps).
 */
export function catalogMaamarim(ctx: SiteCtx, b: Book): number | null {
  if (b.year === null) return null;
  const owners = new Set(['work:sefer_hamaamarim', b.rebbe ?? '']);
  let n = 0;
  for (const p of ctx.model.pieces.values()) if (p.kind === 'maamar' && p.year === b.year && p.owner && owners.has(p.owner)) n++;
  return n;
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

/** URL key of a maamar: the piece subject's slug folded to `[a-z0-9-]` (as the framework `piece` keys it). */
export function pieceKey(ctx: SiteCtx, sid: string): string {
  const s = ctx.subject(sid);
  return (s?.slug ?? sid).replace(/[^A-Za-z0-9_-]+/g, '-').toLowerCase();
}

// --- place in the year ---------------------------------------------------------------------

/** Position of a `cal` sid in the year (month order × 100 + day); named days by the luach; null if unknown. */
export function calPos(ctx: SiteCtx, sid: Sid): number | null {
  if (/^cal:\d\d-\d\d$/.test(sid)) return calOrder(sid);
  const mm = /^cal:(\d\d)$/.exec(sid);
  if (mm) return MONTH_ORDER.indexOf(mm[1] as string) * 100;
  const s = ctx.subject(sid);
  if (s?.parent !== null && s?.parent !== undefined) {
    const p = ctx.model.subjects[s.parent];
    if (p && /^cal:\d\d-\d\d$/.test(p.sid)) return calOrder(p.sid);
  }
  const day = ctx.days.find((d) => d.named.includes(sid) || d.cal === sid);
  return day ? calOrder(day.cal) : null;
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
  return bi('Not tied to a date', 'לא לפי זמן');
}

/** Items grouped by their place, groups and items in year order. */
export function byPlace<T>(ctx: SiteCtx, items: T[], rowsOf: (t: T) => RecordingDetail[]): { group: string; items: T[] }[] {
  const placed = items.map((t) => ({ t, p: placeOf(ctx, rowsOf(t)), o: Math.min(...rowsOf(t).map((r) => r.o)) }));
  placed.sort((a, b) => a.p.pos - b.p.pos || a.o - b.o);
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
