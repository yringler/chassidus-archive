/**
 * Aggregations for the Speaker and Timeline views (package X5), over `recordings/index.json`
 * and `subjects.json` only (concept-interactive.md: "nothing precomputed").
 *
 * The data has no recording dates. A row's `year` is the year of the text it teaches, so
 * every label here speaks of "the year of the text", never of when a class was given.
 *
 * Counts are over canonical rows (copies on the other site are folded into their canonical
 * recording), the same rule as `Speaker.hours` and Browse's default.
 */
import { rebbeColor } from '../../lib/rebbe-colors';
import type { Ordinal, RecordingIndex, SpeakerId, Subject, SubjectIndex } from '@tlt/data/types';

/** The year axis of the concept: 5547–5787. */
export const Y0 = 5547;
export const Y1 = 5787;
/** "No rebbe" / "no work" bucket. */
export const NONE = -1;

export const SELECT = 'var(--wa-color-pink-60)';
export const NONE_COLOR = 'var(--wa-color-gray-60)';

export interface Look {
  subjects: readonly Subject[];
  /** subject → the rebbe above it (itself for a rebbe), or NONE. */
  rebbeOf: Int32Array;
  /** work subject → its top-level work, or NONE for other facets. */
  topWork: Int32Array;
  /** year subject → the year, else 0. */
  yearOf: Int32Array;
  /** Rebbes with recordings, in `ord` order (the colour order). */
  rebbes: Subject[];
  color: Map<SubjectIndex, string>;
  bySlug: Map<string, Subject>;
}

export function buildLook(subjects: readonly Subject[]): Look {
  const n = subjects.length;
  const rebbeOf = new Int32Array(n).fill(NONE);
  const topWork = new Int32Array(n).fill(NONE);
  const yearOf = new Int32Array(n);
  for (const s of subjects) {
    let p: Subject | undefined = s;
    for (let g = 0; p && g < 12; g++) {
      if (p.facet === 'rebbe') {
        rebbeOf[s.i] = p.i;
        break;
      }
      p = p.parent == null ? undefined : subjects[p.parent];
    }
    if (s.facet === 'work') {
      let w = s;
      while (w.parent != null && subjects[w.parent]?.facet === 'work') w = subjects[w.parent]!;
      topWork[s.i] = w.i;
    }
    if (s.facet === 'year') yearOf[s.i] = Number(s.slug) || 0;
  }
  const rebbes = subjects.filter((s) => s.facet === 'rebbe' && s.recordings > 0).sort((a, b) => a.ord - b.ord);
  const color = new Map<SubjectIndex, string>();
  rebbes.forEach((r, k) => color.set(r.i, rebbeColor(k))); // lib/rebbe-colors.ts: the CVD-safe order
  color.set(NONE, NONE_COLOR);
  const bySlug = new Map(subjects.map((s) => [`${s.facet}:${s.slug}`, s]));
  return { subjects, rebbeOf, topWork, yearOf, rebbes, color, bySlug };
}

/** One canonical row, reduced to what the charts need. */
export interface Fact {
  o: Ordinal;
  sp: SpeakerId | null;
  h: number;
  /** Rebbes (derived through the subject tree); [NONE] when none. */
  r: number[];
  /** Top-level works; [NONE] when none. */
  w: number[];
  /** Years of the text (may be empty). */
  y: number[];
}

/** One row's fact (its rebbes, top-level works and years through the subject tree). */
export function factOf(x: RecordingIndex, look: Look, o: Ordinal): Fact {
  const r = new Set<number>();
  const w = new Set<number>();
  const y: number[] = [];
  for (const i of x.f[o] ?? []) {
    const rb = look.rebbeOf[i]!;
    if (rb !== NONE) r.add(rb);
    const tw = look.topWork[i]!;
    if (tw !== NONE) w.add(tw);
    const yy = look.yearOf[i]!;
    if (yy) y.push(yy);
  }
  return { o, sp: x.sp[o] ?? null, h: (x.d[o] ?? 0) / 3600, r: r.size ? [...r] : [NONE], w: w.size ? [...w] : [NONE], y };
}

/**
 * A zichronos piece (index `pc`) whose full recording is in the same set (all rows, or the same
 * speaker's): the set shows the full recording and reaches the piece from it (data-layer.md#zichronos),
 * so the piece is not a fact of its own. A piece inside another speaker's recording (a clip of the
 * Rebbe's voice in one of Rabbi Seligson's) stays.
 */
export function foldedHere(x: RecordingIndex, o: Ordinal, sp?: SpeakerId): boolean {
  const full = x.pc?.[o];
  return full != null && (sp === undefined || x.sp[full] === sp);
}

/** Canonical rows, optionally one speaker's (`sp`), in ordinal order; pieces folded (`foldedHere`). */
export function facts(x: RecordingIndex, look: Look, sp?: SpeakerId): Fact[] {
  const out: Fact[] = [];
  for (let o = 0; o < x.n; o++) {
    if (x.c[o] != null || x.dup?.[o]) continue; // copies and duplicates (teacher files, zichronos copies)
    if (sp !== undefined && x.sp[o] !== sp) continue;
    if (foldedHere(x, o, sp)) continue;
    out.push(factOf(x, look, o));
  }
  return out;
}

/** A folded piece and its full recording, as facts (`foldedHere`). */
export interface Folded {
  f: Fact;
  full: Fact;
}

/** The pieces `facts` folded away for the same set (copies and duplicates left out). */
export function folded(x: RecordingIndex, look: Look, sp?: SpeakerId): Folded[] {
  const out: Folded[] = [];
  const pc = x.pc;
  if (!pc) return out;
  for (let o = 0; o < x.n; o++) {
    const full = pc[o];
    if (full == null || x.c[o] != null || x.dup?.[o]) continue;
    if (sp !== undefined && x.sp[o] !== sp) continue;
    if (foldedHere(x, o, sp)) out.push({ f: factOf(x, look, o), full: factOf(x, look, full) });
  }
  return out;
}

export interface Sel {
  rebbe: number | null;
  work: number | null;
  from: number | null;
  to: number | null;
}

export type Dim = 'rebbe' | 'work' | 'year';

/** Rows passing every selection except `skip` (the crossfilter rule). */
export function pass(f: Fact, s: Sel, skip: Dim | null = null): boolean {
  if (skip !== 'rebbe' && s.rebbe !== null && !f.r.includes(s.rebbe)) return false;
  if (skip !== 'work' && s.work !== null && !f.w.includes(s.work)) return false;
  if (skip !== 'year' && s.from !== null) {
    const a = s.from;
    const b = s.to ?? s.from;
    if (!f.y.some((y) => y >= a && y <= b)) return false;
  }
  return true;
}

export interface Agg {
  n: number;
  h: number;
}

function add(m: Map<number, Agg>, k: number, h: number): void {
  const a = m.get(k);
  if (a) {
    a.n++;
    a.h += h;
  } else m.set(k, { n: 1, h });
}

/** Hours and recordings by key; a row with two values counts in both. */
export function groupBy(rows: readonly Fact[], key: (f: Fact) => readonly number[]): Map<number, Agg> {
  const m = new Map<number, Agg>();
  for (const f of rows) for (const k of new Set(key(f))) add(m, k, f.h);
  return m;
}

/** Year → (rebbe → recordings), for the stacked year charts. */
export function yearStacks(rows: readonly Fact[]): Map<number, Map<number, number>> {
  const m = new Map<number, Map<number, number>>();
  for (const f of rows)
    for (const y of new Set(f.y)) {
      let s = m.get(y);
      if (!s) m.set(y, (s = new Map()));
      // A row tagged with two rebbes is drawn in the first (9 rows in the whole data).
      const r = f.r[0]!;
      s.set(r, (s.get(r) ?? 0) + 1);
    }
  return m;
}

/** Reads `from`/`to` from a query string, clamped to the axis. */
export function readRange(q: URLSearchParams): { from: number | null; to: number | null } {
  const a = Number(q.get('from'));
  const b = Number(q.get('to') ?? q.get('from'));
  if (!a || a < Y0 || a > Y1) return { from: null, to: null };
  const to = b && b >= a && b <= Y1 ? b : a;
  return { from: a, to };
}

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];

/** A Hebrew year without the thousands, as the data writes it: 5729 → תשכט. */
export function hebYear(y: number): string {
  const n = y % 1000;
  const t = n % 100;
  const tail = t === 15 ? 'טו' : t === 16 ? 'טז' : TENS[Math.floor(t / 10)]! + ONES[t % 10]!;
  return HUNDREDS[Math.floor(n / 100)]! + tail;
}

export function yearLabel(y: number, lang: 'en' | 'he'): string {
  return lang === 'he' ? hebYear(y) : String(y);
}

/** A linear scale (the part of d3-scale the charts use, without its 9 KB). */
export interface Lin {
  (v: number): number;
  invert(p: number): number;
}
export function lin(d0: number, d1: number, r0: number, r1: number): Lin {
  const k = (r1 - r0) / (d1 - d0 || 1);
  const f = ((v: number) => r0 + (v - d0) * k) as Lin;
  f.invert = (p) => d0 + (p - r0) / k;
  return f;
}

/** Round ticks from 0 to just past `max`, about `n` steps (d3's `nice(n)` then `ticks(n)` on [0, max]). */
export function niceTicks(max: number, n: number): number[] {
  const raw = max / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const e = raw / p;
  const step = (e >= 7.07 ? 10 : e >= 3.16 ? 5 : e >= 1.41 ? 2 : 1) * p;
  const out: number[] = [];
  for (let t = 0; t < max + step; t += step) out.push(Math.round(t * 1e6) / 1e6);
  return out;
}

/** Hours with one decimal (the table and the chart readouts show the same string). */
export function h1(h: number): number {
  return Math.round(h * 10) / 10;
}

/** One bar, tile or legend entry: a key (subject index or NONE) with its totals. */
export interface Bar {
  k: number;
  label: string;
  h: number;
  n: number;
  color: string;
  /** Treemap only: the group (rebbe) key. */
  g?: number;
}

let cached: { subjects: readonly Subject[]; look: Look } | null = null;
/** `buildLook`, once per subjects file. */
export function getLook(subjects: readonly Subject[]): Look {
  if (cached?.subjects !== subjects) cached = { subjects, look: buildLook(subjects) };
  return cached.look;
}

const factCache = new Map<string, Fact[]>();
/** `facts`, memoized per index and speaker (the index object never changes within a build). */
let factIndex: RecordingIndex | null = null;
export function getFacts(x: RecordingIndex, look: Look, sp?: SpeakerId): Fact[] {
  if (factIndex !== x) {
    factCache.clear();
    factIndex = x;
  }
  const k = sp === undefined ? '*' : String(sp);
  let f = factCache.get(k);
  if (!f) {
    f = facts(x, look, sp);
    factCache.set(k, f);
  }
  return f;
}

const foldCache = new Map<string, Folded[]>();
let foldIndex: RecordingIndex | null = null;
/** `folded`, memoized like `getFacts`. */
export function getFolded(x: RecordingIndex, look: Look, sp?: SpeakerId): Folded[] {
  if (foldIndex !== x) {
    foldCache.clear();
    foldIndex = x;
  }
  const k = sp === undefined ? '*' : String(sp);
  let f = foldCache.get(k);
  if (!f) foldCache.set(k, (f = folded(x, look, sp)));
  return f;
}

// ---------------------------------------------------------------------------------------------
// The list under the charts (AGENTS.md "Pagination and counts"): at most FULL rows are listed in
// full; above that, outlines whose entries open the matching Browse filter, with the count Browse
// will show, and only the rows no outline entry holds are listed.
// ---------------------------------------------------------------------------------------------

/** Rows listed in full; above this the list becomes an outline. */
export const FULL = 400;

/** Levels an outline may split by, in order of preference: the work, the series, then subject facets. */
export const LEVELS = ['work', 'se', 'genre', 'calendar', 'parsha', 'year', 'topic', 'person'] as const;
export type Level = (typeof LEVELS)[number];

export interface OutlineEntry {
  /** Subject index (subject levels), series id (`se`), or year (`page`). */
  v: number | string;
  /** Rows the target shows: Browse's count for its filter, or this page's for a year. */
  n: number;
}

export interface OutlineSection {
  /** `page`: years of the text, opened on this page (`from`/`to`), used when Browse cannot express the selection. */
  level: Level | 'page';
  entries: OutlineEntry[];
}

export interface ListPlan {
  /** Empty when the rows are listed in full. */
  sections: OutlineSection[];
  /** The rows listed on the page: all of them, or the ones no entry holds. */
  rest: Fact[];
}

/** Each subject's depth within its facet (0 = top level). */
function depthOf(look: Look): Int8Array {
  const ss = look.subjects;
  const d = new Int8Array(ss.length);
  for (const s of ss) for (let p = s; p.parent != null && ss[p.parent]?.facet === s.facet && d[s.i]! < 20; p = ss[p.parent]!) d[s.i] = d[s.i]! + 1;
  return d;
}

function isUnder(look: Look, i: number, top: number): boolean {
  for (let p = look.subjects[i]; p && p.parent != null; p = look.subjects[p.parent]) if (p.parent === top) return true;
  return false;
}

/**
 * The values of `level` one row carries at `depth` within the facet (below `under` when given),
 * as Browse matches them: `f` holds the subject itself, so Browse's `<facet>=<slug>` returns
 * exactly the rows counted here.
 */
export function valuesOf(x: RecordingIndex, look: Look, dep: Int8Array, o: Ordinal, level: Level, depth = 0, under: number | null = null): (number | string)[] {
  if (level === 'se') return x.se[o] != null ? [x.se[o]!] : [];
  const out: number[] = [];
  for (const i of x.f[o] ?? []) {
    if (look.subjects[i]?.facet !== level || dep[i] !== depth) continue;
    if (under !== null && !isUnder(look, i, under)) continue;
    out.push(i);
  }
  return out;
}

/**
 * Plans the list for `listed` (the rows passing `sel`). A row counts in an entry only when Browse
 * would return it for the speaker, the selection and that value: Browse matches a rebbe by the
 * subject on the row, where the charts also derive it through the subject tree, and it has no
 * "none" value. Each level splits at the shallowest depth giving two or more entries (a speaker
 * whose rows are all on one sefer is split by its parts; a value holding 95% of the rows does not
 * count as a split, so "The Rebbe's voice" on the Rebbe's own page gives way to the year). Under a selected work the entries are
 * its parts, which replace it in the Browse filter (a part implies its work). Rows Browse cannot
 * reach stay on the page, or, when still more than FULL, are split by year of the text on this
 * page.
 */
export function planList(x: RecordingIndex, look: Look, listed: readonly Fact[], sel: Sel, full = FULL, fold: readonly Folded[] = []): ListPlan {
  if (listed.length <= full) return { sections: [], rest: [...listed] };
  const expressible = sel.rebbe !== NONE && sel.work !== NONE;
  const reach = (f: Fact) =>
    expressible && (sel.rebbe === null || (x.f[f.o] ?? []).includes(sel.rebbe)) && (sel.work === null || (x.f[f.o] ?? []).includes(sel.work));
  const reachable = listed.filter(reach);
  const dep = depthOf(look);
  const sections: OutlineSection[] = [];
  let rest = [...listed];
  // A selected year range would join a year entry in one Browse group (an OR), so that level is skipped.
  const left = new Set<Level>(LEVELS.filter((l) => !(l === 'year' && sel.from !== null)));
  while (rest.length > full && reachable.length) {
    let best: { level: Level; values: (o: Ordinal) => (number | string)[]; counts: Map<number | string, number>; covered: Set<Ordinal> } | null = null;
    for (const level of LEVELS) {
      if (!left.has(level)) continue;
      const under = level === 'work' && sel.work !== null ? sel.work : null;
      let found: { values: (o: Ordinal) => (number | string)[]; counts: Map<number | string, number> } | null = null;
      for (let d = under === null ? 0 : dep[under]! + 1, k = 0; k < 4 && !found; d++, k++) {
        const values = (o: Ordinal) => valuesOf(x, look, dep, o, level, d, under);
        const counts = new Map<number | string, number>();
        for (const f of reachable) for (const v of values(f.o)) counts.set(v, (counts.get(v) ?? 0) + 1);
        // A folded piece is in Browse's result for a value its full recording does not reach (the
        // full lacks the value, or the selection): it counts there, as Browse lists it.
        for (const p of fold) {
          if (!reach(p.f) || !pass(p.f, sel)) continue;
          const fv = reach(p.full) && pass(p.full, sel) ? values(p.full.o) : [];
          for (const v of values(p.f.o)) if (!fv.includes(v) && counts.has(v)) counts.set(v, counts.get(v)! + 1);
        }
        // A level whose one value holds (nearly) every row is no split: look a level deeper, or skip it.
        if (counts.size >= 2 && Math.max(...counts.values()) < 0.95 * reachable.length) found = { values, counts };
        else if (level === 'se' || counts.size === 0) break;
      }
      if (!found) {
        left.delete(level);
        continue;
      }
      const covered = new Set<Ordinal>();
      for (const f of rest) if (reach(f) && found.values(f.o).length) covered.add(f.o);
      if (!best || covered.size > best.covered.size) best = { level, ...found, covered };
    }
    if (!best || !best.covered.size) break;
    left.delete(best.level);
    const entries = [...best.counts].map(([v, n]) => ({ v, n }));
    // Years in order, the rest largest first.
    entries.sort((a, b) => (best.level === 'year' ? look.yearOf[a.v as number]! - look.yearOf[b.v as number]! : b.n - a.n));
    sections.push({ level: best.level, entries });
    const cov = best.covered;
    rest = rest.filter((f) => !cov.has(f.o));
  }
  if (rest.length > full) {
    // Browse cannot hold these (a "none" selection): split them by year of the text on this page,
    // whose own `from`/`to` selection lists exactly the counted rows.
    const counts = new Map<number, number>();
    for (const f of listed) for (const y of new Set(f.y)) counts.set(y, (counts.get(y) ?? 0) + 1);
    // Only when some of them carry a year (a year level above may already hold every row with one).
    if (counts.size >= 2 && rest.some((f) => f.y.length)) {
      sections.push({ level: 'page', entries: [...counts].sort((a, b) => a[0] - b[0]).map(([v, n]) => ({ v, n })) });
      rest = rest.filter((f) => !f.y.length);
    }
  }
  return { sections, rest };
}

/** Rows grouped by series in order of first appearance, rows in no series last. */
export function bySeries<T extends { o: Ordinal }>(x: RecordingIndex, rows: readonly T[]): { se: string | null; rows: T[] }[] {
  const m = new Map<string | null, T[]>();
  for (const f of rows) {
    const k = x.se[f.o] ?? null;
    let l = m.get(k);
    if (!l) m.set(k, (l = []));
    l.push(f);
  }
  const out = [...m].filter(([k]) => k !== null).map(([se, rows]) => ({ se, rows }));
  if (m.has(null)) out.push({ se: null, rows: m.get(null)! });
  return out;
}
