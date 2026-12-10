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
import type { Ordinal, RecordingIndex, SpeakerId, Subject, SubjectIndex } from '@tlt/data/types';

/** The year axis of the concept: 5547–5787. */
export const Y0 = 5547;
export const Y1 = 5787;
/** "No rebbe" / "no work" bucket. */
export const NONE = -1;

/** Hues for the seven rebbes in `ord` order (stack.md), then the untagged bucket. */
const HUES = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple'];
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
  rebbes.forEach((r, k) => color.set(r.i, `var(--wa-color-${HUES[k] ?? 'gray'}-60)`));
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

/** Canonical rows, optionally one speaker's (`sp`), in ordinal order. */
export function facts(x: RecordingIndex, look: Look, sp?: SpeakerId): Fact[] {
  const out: Fact[] = [];
  for (let o = 0; o < x.n; o++) {
    if (x.c[o] != null) continue;
    if (sp !== undefined && x.sp[o] !== sp) continue;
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
    out.push({
      o,
      sp: x.sp[o] ?? null,
      h: (x.d[o] ?? 0) / 3600,
      r: r.size ? [...r] : [NONE],
      w: w.size ? [...w] : [NONE],
      y,
    });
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
