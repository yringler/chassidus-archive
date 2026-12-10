/**
 * Search (docs/data-layer.md#search, concept-static.md#search). A linear scan: query words
 * are normalized and ANDed. Each word scores by its best match in a string:
 *   3 the whole word, 2 the start of a word (prefix matching; also after one or two Hebrew
 *   proclitic letters ו ה ב כ ל מ ש: `תניא` in `בתניא`), 1 inside a word.
 * Entities: matches in the entity's own labels count double; a word may instead match an
 * ancestor's labels (`tanya 27` finds Likkutei Amarim chapter 27), and a label all of whose
 * words were typed gets a bonus. Ties go to the larger entity. Recordings: ties go to
 * canonical rows before copies, then part order, then ordinal.
 */
import type { RecordingIndex, SearchEntity } from '@tlt/data/types';
import type { Bitset } from './bitset';
import { normalize, queryWords } from './normalize';

const PROCLITIC = 'ובכלמשה';
/** Separates the strings of one haystack; counts as a word boundary. */
const SEP = '\n';

function boundary(s: string, i: number): boolean {
  if (i < 0 || i >= s.length) return true;
  const c = s.charCodeAt(i);
  return c === 32 || c === 10;
}

/** 0 no match, 1 inside a word, 2 word start, 3 whole word. */
export function matchLevel(hay: string, w: string): number {
  let best = 0;
  for (let i = hay.indexOf(w); i !== -1; i = hay.indexOf(w, i + 1)) {
    let lv = 1;
    if (boundary(hay, i - 1)) lv = boundary(hay, i + w.length) ? 3 : 2;
    else if (
      PROCLITIC.includes(hay[i - 1]!) &&
      (boundary(hay, i - 2) || (PROCLITIC.includes(hay[i - 2]!) && boundary(hay, i - 3)))
    )
      lv = 2;
    if (lv > best && (best = lv) === 3) break;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------

export interface EntitySearch {
  entities: readonly SearchEntity[];
  /** Own normalized labels joined by SEP, per entity. */
  own: string[];
  /** Ancestors' labels joined by SEP, per entity ('' when none). */
  anc: string[];
}

export interface EntityHit {
  entity: SearchEntity;
  score: number;
}

/**
 * Prepare `search/entities.json` for `searchEntities`. Ancestors of a subject come from
 * `parents` (subject index → parent index, i.e. `subjects.json`'s `parent` column) when given,
 * else from its archive path: a section `/seforim/s/a/b/27` sits under the works
 * `/seforim/w/a/b` and `/seforim/w/a`, a parsha under its chumash, a calendar day under its month.
 */
export function prepareEntities(
  entities: readonly SearchEntity[],
  parents?: readonly (number | null)[],
): EntitySearch {
  const own = entities.map((e) => e.n.join(SEP));
  const byPath = new Map<string, number>();
  const bySubject = new Map<number, number>();
  entities.forEach((e, i) => {
    byPath.set(e.path, i);
    if (e.k === 'subject') bySubject.set(e.id, i);
  });
  const anc = entities.map((e) => {
    if (e.k !== 'subject') return '';
    const found: number[] = [];
    if (parents) {
      for (let p = parents[e.id], guard = 0; p != null && guard < 50; p = parents[p], guard++) {
        const j = bySubject.get(p);
        if (j !== undefined) found.push(j);
      }
    } else {
      const parts = e.path.replace(/^\/seforim\/s\//, '/seforim/w/').split('/');
      for (let k = parts.length - 1; k > 2; k--) {
        const j = byPath.get(parts.slice(0, k).join('/'));
        if (j !== undefined) found.push(j);
      }
    }
    return found.map((j) => own[j]).join(SEP);
  });
  return { entities, own, anc };
}

export function searchEntities(es: EntitySearch, q: string, limit = 20): EntityHit[] {
  const words = queryWords(q);
  if (!words.length) return [];
  const hits: EntityHit[] = [];
  for (let i = 0; i < es.own.length; i++) {
    const own = es.own[i]!;
    let score = 0;
    for (const w of words) {
      const lv = matchLevel(own, w);
      const s = lv ? 2 * lv : matchLevel(es.anc[i]!, w);
      if (!s) {
        score = 0;
        break;
      }
      score += s;
    }
    if (!score) continue;
    // Bonus: one of the entity's own labels consists only of whole query words.
    if (own.split(SEP).some((label) => label.split(' ').every((x) => words.includes(x)))) score += 3;
    hits.push({ entity: es.entities[i]!, score });
  }
  hits.sort((a, b) => b.score - a.score || b.entity.r - a.entity.r);
  return hits.slice(0, limit);
}

// ---------------------------------------------------------------------------
// Recordings
// ---------------------------------------------------------------------------

/** Normalized titles by ordinal: computed once when the index loads (a few ms for 36,000). */
export function prepareTitles(index: RecordingIndex): string[] {
  return index.t.map(normalize);
}

export interface RecordingSearchOptions {
  /** Only these rows (a facet selection). */
  filter?: Bitset | null;
  /** At most this many ordinals (default 200). `total` still counts every match. */
  limit?: number;
}

export interface RecordingHits {
  /** Ordinals, best first. */
  ordinals: number[];
  total: number;
}

export function searchRecordings(
  index: RecordingIndex,
  titles: readonly string[],
  q: string,
  opts: RecordingSearchOptions = {},
): RecordingHits {
  const words = queryWords(q);
  const { filter, limit = 200 } = opts;
  const os: number[] = [];
  const sc = new Uint16Array(titles.length);
  if (words.length) {
    // Longest word first: it rejects the most rows.
    words.sort((a, b) => b.length - a.length);
    rows: for (let o = 0; o < titles.length; o++) {
      if (filter && !filter.has(o)) continue;
      const t = titles[o]!;
      let s = 0;
      for (const w of words) {
        const lv = matchLevel(t, w);
        if (!lv) continue rows;
        s += lv;
      }
      os.push(o);
      sc[o] = s;
    }
  }
  const copy = (o: number) => (index.c[o] == null ? 0 : 1);
  const part = (o: number) => index.p[o] ?? Infinity;
  os.sort((a, b) => sc[b]! - sc[a]! || copy(a) - copy(b) || part(a) - part(b) || a - b);
  return { ordinals: os.slice(0, limit), total: os.length };
}
