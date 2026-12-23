/**
 * Search inside classes (docs/transcript-features.md#search): every question, part and stand-alone moment of the class
 * notes, found by its words, at its second. The data build writes the index and the browser reads it with the same code
 * here, so an entry's number means the same thing on both sides. No Node APIs.
 *
 * Files, in `dist/notes/v1/search/`:
 * - `index.json` (`NotesSearchIndex`): the recordings, how many entries each has, and the first word of every shard.
 * - `<n>.json` (`NotesSearchShard`): the words from one shard's first word to the next one's, with where each is found.
 *   A place is a number, the entry's distance from the one before times 32, plus its kind times 2, plus 1 when the word is
 *   in the title.
 */
import { normalize } from './normalize';
import type { MomentKind, RecordingId, RecordingNotes, TextPair } from './types';

/** `part` a section of the outline, `ask` a question the class answers, `class` the class as a whole (when it has no outline). The order is in the files: add at the end. */
export const ENTRY_KINDS = ['part', 'ask', 'class', 'story', 'mashal', 'example', 'question', 'definition', 'vort', 'custom', 'practical', 'textual_note'] as const satisfies readonly ('part' | 'ask' | 'class' | MomentKind)[];
export type EntryKind = (typeof ENTRY_KINDS)[number];

/** One thing a search can find. */
export interface NoteEntry {
  kind: EntryKind;
  /** The second it starts. */
  s: number;
  title: TextPair;
  gist: TextPair | null;
  /** Other texts it is found by: a moment's lesson or answer, and the moments of a part that make no sense outside it. */
  more: TextPair[];
}

const has = (t: TextPair | null): t is TextPair => !!t && (!!t[0] || !!t[1]);

/** The entries of a recording, always in the same order. */
export function entriesOf(n: Pick<RecordingNotes, 'title' | 'line' | 'summary' | 'questions' | 'outline' | 'moments'>): NoteEntry[] {
  const out: NoteEntry[] = n.questions.map((q) => ({ kind: 'ask', s: q.s, title: q.q, gist: null, more: [] }));
  const parts: NoteEntry[] = n.outline.map((o) => ({ kind: 'part', s: o.s, title: o.title, gist: o.gist, more: [] }));
  const whole: NoteEntry | null = !parts.length && has(n.title ?? n.line)
    ? { kind: 'class', s: 0, title: (n.title ?? n.line)!, gist: n.line, more: [n.summary].filter(has) }
    : null;
  for (const m of n.moments) {
    const more = [m.teaches, m.answer].filter(has);
    if (m.alone) out.push({ kind: m.kind, s: m.s, title: m.title, gist: m.gist, more });
    else (parts.filter((p) => p.s <= m.s).pop() ?? parts[0] ?? whole)?.more.push(...[m.title, m.gist].filter(has), ...more);
  }
  return [...out, ...parts, ...(whole ? [whole] : [])];
}

/** The words of a text, as the index has them. One letter alone finds nothing useful, so it is left out. */
export function searchWords(text: string): string[] {
  return [...new Set(normalize(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1))];
}

export interface NotesSearchIndex {
  build: string;
  /** The recordings, and the number of entries in each. A copy of another recording that has notes is left out. */
  ids: RecordingId[];
  n: number[];
  /** The first word of each shard. */
  first: string[];
  /** Words in so many entries that they tell nothing apart; a search passes over them. */
  common: string[];
}
export interface NotesSearchShard {
  words: string[];
  at: number[][];
}

/** A word in more than this share of the entries is `common`. */
const COMMON = 0.25;
/** Below this many entries nothing is common. */
const FEW = 1000;
/** Characters of a shard, about; a word with more than that has its own. */
const SHARD = 200_000;
const PROCLITIC = /^[ובכלמשה]/;

/**
 * The index of these notes. A Hebrew word with one or two letters joined in front (`הביטול`, `שבתפילה`) is also found by
 * the word without them, when that stands alone somewhere and has at least three letters.
 */
export function buildNotesSearch(build: string, notes: Iterable<RecordingNotes>): { index: NotesSearchIndex; shards: NotesSearchShard[] } {
  const ids: RecordingId[] = [];
  const n: number[] = [];
  const found = new Map<string, number[]>();
  let base = 0;
  for (const r of notes) {
    const es = entriesOf(r);
    if (!es.length) continue;
    ids.push(r.id);
    n.push(es.length);
    es.forEach((e, k) => {
      const title = new Set(searchWords(e.title.filter(Boolean).join(' ')));
      const all = new Set([...title, ...searchWords([...(e.gist ?? []), ...e.more.flat()].filter(Boolean).join(' '))]);
      for (const w of all) {
        const v = (base + k) * 32 + ENTRY_KINDS.indexOf(e.kind) * 2 + (title.has(w) ? 1 : 0);
        const l = found.get(w);
        if (l) l.push(v);
        else found.set(w, [v]);
      }
    });
    base += es.length;
  }
  const joined = new Map<string, number[][]>();
  for (const [w, at] of found) {
    for (let i = 1, rest = w; i <= 2 && PROCLITIC.test(rest); i++) {
      rest = rest.slice(1);
      if (rest.length >= 3 && found.has(rest)) joined.set(rest, [...(joined.get(rest) ?? []), at]);
    }
  }
  for (const [w, more] of joined) {
    const by = new Map<number, number>();
    for (const v of [...found.get(w)!, ...more.flat()]) by.set(v >> 1, (by.get(v >> 1) ?? 0) | (v & 1));
    joined.set(w, [[...by].map(([k, t]) => k * 2 + t).sort((a, b) => a - b)]);
  }
  const common: string[] = [];
  const shards: NotesSearchShard[] = [];
  let size = Infinity;
  for (const w of [...found.keys()].sort()) {
    const at = joined.get(w)?.[0] ?? found.get(w)!;
    if (base > FEW && at.length > base * COMMON) {
      common.push(w);
      continue;
    }
    let prev = 0;
    const deltas = at.map((v) => {
      const e = Math.floor(v / 32);
      const d = (e - prev) * 32 + (v % 32);
      prev = e;
      return d;
    });
    const len = w.length + 6 + deltas.reduce((x, d) => x + String(d).length + 1, 0);
    if (size + len > SHARD) {
      shards.push({ words: [], at: [] });
      size = 0;
    }
    shards.at(-1)!.words.push(w);
    shards.at(-1)!.at.push(deltas);
    size += len;
  }
  return { index: { build, ids, n, first: shards.map((s) => s.words[0]!), common }, shards };
}

/** An entry a search found. */
export interface EntryHit {
  /** Its place in `entriesOf` of its recording. */
  i: number;
  kind: EntryKind;
  /** Every word is in the title; else in the title or the texts under it. */
  title: boolean;
}
export interface ClassHit {
  id: RecordingId;
  /** Best first: found by title before found by text, then by place in the class. */
  hits: EntryHit[];
}
export interface NotesFound {
  /** The words looked for, and those passed over as too common. */
  words: string[];
  common: string[];
  /** Best first: classes with an entry found by its title, then by how many were found. */
  classes: ClassHit[];
  /** Entries in all of them. */
  total: number;
  /** Recordings the index covers. */
  covered: number;
}

type Get = <T>(file: string) => Promise<T>;

/** Reads the index through `get`, a file at a time, as a search needs them. */
export class NotesSearch {
  readonly #get: Get;
  #index: Promise<NotesSearchIndex & { base: number[] }> | null = null;
  readonly #shards = new Map<number, Promise<NotesSearchShard>>();

  constructor(get: Get) {
    this.#get = get;
  }

  /** The index file. Rejects when there is none. */
  index(): Promise<NotesSearchIndex & { base: number[] }> {
    this.#index ??= this.#get<NotesSearchIndex>('index.json').then((x) => {
      let at = 0;
      return { ...x, base: x.n.map((k) => (at += k) - k) };
    });
    this.#index.catch(() => (this.#index = null));
    return this.#index;
  }

  #shard(i: number): Promise<NotesSearchShard> {
    let p = this.#shards.get(i);
    if (!p) {
      p = this.#get<NotesSearchShard>(`${i}.json`);
      p.catch(() => this.#shards.delete(i));
      this.#shards.set(i, p);
    }
    return p;
  }

  /** Every entry that has a word: the word itself, and from four letters on any word it begins. Entry and kind → in a title. */
  async #word(first: readonly string[], w: string): Promise<Map<number, boolean>> {
    const end = w.length >= 4 ? w + '\uffff' : w;
    const from = Math.max(0, last(first, w));
    const list = await Promise.all(Array.from({ length: Math.max(0, last(first, end) - from + 1) }, (_, k) => this.#shard(from + k)));
    const out = new Map<number, boolean>();
    for (const s of list)
      s.words.forEach((x, k) => {
        if (x < w || x > end) return;
        let e = 0;
        for (const v of s.at[k]!) {
          e += Math.floor(v / 32);
          const key = e * 16 + ((v % 32) >> 1);
          out.set(key, (out.get(key) ?? false) || v % 2 === 1);
        }
      });
    return out;
  }

  /** Entries that have every word of the text. */
  async find(text: string): Promise<NotesFound> {
    const x = await this.index();
    const skip = new Set(x.common);
    const all = searchWords(text);
    const words = all.filter((w) => !skip.has(w));
    const res: NotesFound = { words, common: all.filter((w) => skip.has(w)), classes: [], total: 0, covered: x.ids.length };
    if (!words.length || !x.first.length) return res;
    const [head, ...rest] = (await Promise.all(words.map((w) => this.#word(x.first, w)))).sort((a, b) => a.size - b.size);
    const by = new Map<number, EntryHit[]>();
    for (const [key, t] of [...head!].sort((a, b) => a[0] - b[0])) {
      if (!rest.every((m) => m.has(key))) continue;
      const e = Math.floor(key / 16);
      const r = last(x.base, e);
      const hit: EntryHit = { i: e - x.base[r]!, kind: ENTRY_KINDS[key % 16]!, title: t && rest.every((m) => m.get(key)) };
      by.set(r, [...(by.get(r) ?? []), hit]);
      res.total++;
    }
    res.classes = [...by].map(([r, hits]) => ({ id: x.ids[r]!, hits: hits.sort((a, b) => Number(b.title) - Number(a.title) || a.i - b.i) }));
    sortClasses(res.classes);
    return res;
  }
}

/** Best first, as `NotesFound.classes`; for a list whose hits were narrowed. */
export function sortClasses(list: ClassHit[]): ClassHit[] {
  const titles = (c: ClassHit): number => c.hits.filter((h) => h.title).length;
  return list.sort((a, b) => Math.sign(titles(b)) - Math.sign(titles(a)) || titles(b) - titles(a) || b.hits.length - a.hits.length);
}

/** The place of the last item that is not after `v`; -1 when every one is. */
function last<T extends string | number>(list: readonly T[], v: T): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]! <= v) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}
