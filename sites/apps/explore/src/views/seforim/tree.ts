/**
 * The seforim tree (concept-interactive.md §3): rebbe → work → part → section → piece, with
 * hours, recordings and distinct speakers per node computed from the index, canonical rows
 * only (as the archive's `hours` are).
 *
 * A row belongs to a node when it carries the node or anything below it (some rows carry a
 * chapter without its work: they still count in the work). Each row counts once per node, so
 * a node's hours are its distinct rows' hours. `rest` is the rows of a node that are in none
 * of its children ("the work as a whole"); `overlap` the hours of rows in two children at once
 * (zero almost everywhere, Tanya included), so children + rest − overlap = the node.
 *
 * Displayed hours are tenths. Where a node has no overlap they are apportioned top-down
 * (largest remainder), so the hours shown for the children and the rest always add up to the
 * hours shown for the node; elsewhere each is rounded on its own.
 */
import { isRebbe, type RecordingIndex, type Speaker, type Subject, type SubjectIndex } from '@tlt/data/types';

const TREE = new Set(['rebbe', 'work', 'section', 'piece']);
/** Chart colours of the rebbes with recordings, in order: lib/rebbe-colors.ts (CVD-checked). */
export { REBBE_TOKENS as REBBE_HUES, rebbeColor } from '../../lib/rebbe-colors';
import { REBBE_TOKENS as REBBE_HUES } from '../../lib/rebbe-colors';

export const ROOT = -1;
export const UNOWNED = -2;

export interface TNode {
  /** Subject index, or ROOT / UNOWNED (pieces with no rebbe or work). */
  key: number;
  s: Subject | null;
  parent: TNode | null;
  /** Children with recordings, in sibling order. */
  children: TNode[];
  depth: number;
  /** Seconds of the node's rows. */
  value: number;
  /** Seconds of its rows in none of its children. */
  rest: number;
  /** Children + rest − value, in seconds (rows in two children). */
  overlap: number;
  /** Canonical recordings. */
  n: number;
  /** Distinct teachers; the Rebbe is not one of them. */
  sp: number;
  /** Displayed hours, in tenths. */
  t: number;
  /** Displayed tenths of `rest`. */
  restT: number;
  /** Index into REBBE_HUES, or -1. */
  hue: number;
  /** The chapter number of a numbered section, else null. */
  num: number | null;
}

export interface Tree {
  root: TNode;
  byKey: Map<number, TNode>;
  bySlug: Map<string, TNode>;
  /** Tree parent of a subject index (ROOT / UNOWNED at the top). */
  up: (i: SubjectIndex) => number;
}

let cache: { index: RecordingIndex; subjects: Subject[]; speakers: readonly Speaker[]; tree: Tree } | null = null;

export function getTree(index: RecordingIndex, subjects: Subject[], speakers: readonly Speaker[]): Tree {
  if (cache && cache.index === index && cache.subjects === subjects && cache.speakers === speakers) return cache.tree;
  const tree = buildTree(index, subjects, speakers);
  cache = { index, subjects, speakers, tree };
  return tree;
}

export function buildTree(index: RecordingIndex, subjects: Subject[], people: readonly Speaker[]): Tree {
  const rebbe = new Set(people.filter((s) => isRebbe(s)).map((s) => s.id));
  // Only maamarim and sichos are pieces here: `PieceKind` 'category' (`piece:none:…`, HM leaf
  // categories: sicha topics, niggun albums, dates) and 'label' (a mis-parsed series name or chapter
  // range, such as "ר' יואל כהן - Series #1" under Derech Mitzvosecha) are left out. `kind` is on
  // piece subjects from pipeline d1-4; the sid prefix covers older builds.
  const isTree = (i: number) => {
    const s = subjects[i]!;
    if (!TREE.has(s.facet)) return false;
    if (s.facet !== 'piece') return true;
    return s.kind ? s.kind === 'maamar' || s.kind === 'sicha' : !s.sid.startsWith('piece:none:');
  };
  const up = (i: number): number => {
    const s = subjects[i]!;
    if (s.parent != null && isTree(s.parent)) return s.parent;
    return s.facet === 'piece' ? UNOWNED : ROOT;
  };
  const parentOf = (k: number) => (k === ROOT ? null : k === UNOWNED ? ROOT : up(k));
  const byKey = new Map<number, TNode>();
  const node = (k: number): TNode => {
    let x = byKey.get(k);
    if (!x) {
      x = { key: k, s: k >= 0 ? subjects[k]! : null, parent: null, children: [], depth: 0, value: 0, rest: 0, overlap: 0, n: 0, sp: 0, t: 0, restT: 0, hue: -1, num: null };
      byKey.set(k, x);
    }
    return x;
  };
  const speakers = new Map<number, Set<number>>();
  const closure = new Set<number>();
  const inner = new Set<number>();
  for (let o = 0; o < index.n; o++) {
    if (index.c[o] != null || index.dup?.[o]) continue; // copies and teacher-file duplicates
    closure.clear();
    inner.clear();
    for (const t of index.f[o] ?? []) {
      if (!isTree(t)) continue;
      for (let k: number | null = t; k != null && !closure.has(k); k = parentOf(k)) closure.add(k);
    }
    if (!closure.size) continue;
    for (const k of closure) {
      const p = parentOf(k);
      if (p != null) inner.add(p);
    }
    const d = index.d[o] ?? 0;
    const sp = index.sp[o];
    for (const k of closure) {
      const x = node(k);
      x.value += d;
      x.n++;
      if (!inner.has(k)) x.rest += d;
      if (sp != null && !rebbe.has(sp)) {
        let set = speakers.get(k);
        if (!set) speakers.set(k, (set = new Set()));
        set.add(sp);
      }
    }
  }
  const root = node(ROOT);
  for (const x of byKey.values()) {
    x.sp = speakers.get(x.key)?.size ?? 0;
    const p = parentOf(x.key);
    if (p == null) continue;
    x.parent = byKey.get(p)!;
    x.parent.children.push(x);
  }
  // Rebbes, then works with no rebbe (and a work's sections), then pieces, then the ownerless pieces.
  const rank = (x: TNode) => (x.key === UNOWNED ? 3 : x.s!.facet === 'rebbe' ? 0 : x.s!.facet === 'piece' ? 2 : 1);
  const ordOf = (x: TNode) => x.s?.ord ?? 0;
  const visit = (x: TNode, depth: number): void => {
    x.depth = depth;
    x.children.sort((a, b) => rank(a) - rank(b) || ordOf(a) - ordOf(b) || a.key - b.key);
    if (x.s?.facet === 'section') {
      const last = x.s.slug.split('/').pop() ?? '';
      if (/^\d+$/.test(last)) x.num = Number(last);
    }
    x.overlap = x.children.reduce((a, c) => a + c.value, 0) + x.rest - x.value;
    for (const c of x.children) visit(c, depth + 1);
  };
  visit(root, 0);
  root.children.filter((c) => c.s?.facet === 'rebbe').forEach((r, i) => setHue(r, i < REBBE_HUES.length ? i : -1)); // never cycled: an eighth would be gray
  apportion(root, Math.round(root.value / 360));
  const bySlug = new Map<string, TNode>();
  for (const x of byKey.values()) if (x.s) bySlug.set(x.s.slug, x);
  return { root, byKey, bySlug, up };
}

function setHue(x: TNode, h: number): void {
  x.hue = h;
  for (const c of x.children) setHue(c, h);
}

/** Gives `x` the displayed tenths `t` and splits them over its children and its rest. */
function apportion(x: TNode, t: number): void {
  x.t = t;
  const parts = [...x.children.map((c) => c.value), x.rest];
  let shares: number[];
  if (x.overlap > 1 || !x.value) {
    shares = parts.map((v) => Math.round(v / 360));
  } else {
    const exact = parts.map((v) => (v / x.value) * t);
    shares = exact.map(Math.floor);
    let left = t - shares.reduce((a, b) => a + b, 0);
    const order = exact.map((e, i) => [e - shares[i]!, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (const [, i] of order) {
      if (left <= 0) break;
      shares[i]!++;
      left--;
    }
  }
  x.children.forEach((c, i) => apportion(c, shares[i]!));
  x.restT = shares[shares.length - 1]!;
}

/** From the root down to `x` (inclusive). */
export function pathTo(x: TNode): TNode[] {
  const r: TNode[] = [];
  for (let k: TNode | null = x; k; k = k.parent) r.unshift(k);
  return r;
}

/** Every subject index in the subtree of `x`. */
export function subtreeKeys(x: TNode, out = new Set<SubjectIndex>()): Set<SubjectIndex> {
  if (x.key >= 0) out.add(x.key);
  for (const c of x.children) subtreeKeys(c, out);
  return out;
}

/** Tenths → "1,234.5" in the interface language. */
export function hoursText(t: number, lang: 'en' | 'he'): string {
  return new Intl.NumberFormat(lang === 'he' ? 'he-IL' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(t / 10);
}

/** Hebrew numeral (1–999) for a chapter number: 27 → כז, 15 → טו. */
export function hebNum(n: number): string {
  const H = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];
  const T = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const U = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const rest = n % 100;
  const tail = rest === 15 ? 'טו' : rest === 16 ? 'טז' : T[Math.floor(rest / 10)]! + U[rest % 10]!;
  return H[Math.floor(n / 100) % 10]! + tail;
}
