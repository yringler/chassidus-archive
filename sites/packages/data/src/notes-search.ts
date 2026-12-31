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
  /** The recordings the archive has in all, each once (`Totals`), of which `ids` can be searched inside so far. Absent in older builds. */
  of?: number;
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

/**
 * Words a question is asked with. A search passes over them while it has other words, so "how do I deal with foreign
 * thoughts" looks for what it is about. English, Hebrew and Yiddish, written as the index writes them.
 */
const LITTLE = new Set(searchWords(`
  a an and any are as at be been but by can could did do does for from get had has have how if in into is it its me my of
  on or our should so some that the their them then there these they this to up us was we were what when where which who
  vs whom whose why will with would you your
  אבל או אז איך אין איפה איזה איזו אל אם אני אנחנו את אתה בין גם האם הוא היא הם זאת זה זו יש כי כל כמו לא לי למה לפי מה מהו
  מהי מי מן מתי עד על עם של שלי שלנו
  א אויף און אונטער איז אזוי אין איך ביי דאס דאך די דעם דער האט האבן וואס וואו ווי ווען ווער ווערט ווייל זיינען זיך מיט מען נאר
  ניט נישט עס פאר פארוואס פון צו צווישן קען קומען
`));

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

/** Of the places that have only some of the words, those with less than this share of the best one's weight are left out. */
const NEAR = 0.6;

/** An entry a search found. */
export interface EntryHit {
  /** Its place in `entriesOf` of its recording. */
  i: number;
  kind: EntryKind;
  /** Every word is in the title; else in the title or the texts under it. */
  title: boolean;
  /** How good a find it is: how much of the search it has (`NotesFound.partial`), or its place in both searches (`NotesFound.meaning`). */
  score?: number;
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
  /** No entry has every word: these have the most, and the rarest, of them. */
  partial: boolean;
  /** Found by meaning too (`blend`): the order is by both, and an entry may have none of the words. */
  meaning: boolean;
  /** Best first: classes with an entry found by its title, then by how many were found. */
  classes: ClassHit[];
  /** Entries in all of them. */
  total: number;
  /** Recordings the index covers. */
  covered: number;
  /** The search depended on the day ("this week's parsha"), and this is what was looked for. */
  meant?: Meant;
}

/** What the Worker took a search to mean (apps/search `when.ts`). */
export interface Meant {
  /** The search with the name of the parsha or the day in it. */
  q: string;
  name: TextPair;
  /** The subjects it is about. */
  sids: string[];
  /** Whose parsha it is, in a week when Israel reads another one. */
  israel: boolean | null;
}

type Get = <T>(file: string) => Promise<T>;

/** A section near to the search in meaning, as `apps/search` answers, best first. */
export interface Near {
  id: RecordingId;
  /** Its place in `entriesOf` of its recording. */
  i: number;
}
/** How long the search by meaning is waited for. Without it the search goes on by words. */
const WAIT = 2500;
/** A search in quotation marks is by its words alone. */
const QUOTED = /^\s*["“”„״].*["“”„״]\s*$/;

/**
 * One list of the two searches. A place in either list is worth 1 / (60 + place), and meaning counts for three times
 * words: of the weights tried on real questions this one found the most (docs/transcript-features.md#meaning). Every
 * section near in meaning so stands before those that only have the words, and among them the words decide.
 */
export function blend(found: NotesFound, near: readonly Near[], n: ReadonlyMap<RecordingId, number>): NotesFound {
  const good = near.filter((x) => x.i < (n.get(x.id) ?? 0));
  if (!good.length) return found;
  const words = found.classes.flatMap((c) => c.hits.map((hit) => ({ id: c.id, hit })));
  words.sort((a, b) => (b.hit.score ?? 0) - (a.hit.score ?? 0) || Number(b.hit.title) - Number(a.hit.title));
  const by = new Map<RecordingId, Map<number, EntryHit>>();
  const add = (id: RecordingId, hit: EntryHit, score: number): void => {
    const c = by.get(id) ?? new Map<number, EntryHit>();
    by.set(id, c.set(hit.i, { ...hit, score: (c.get(hit.i)?.score ?? 0) + score }));
  };
  good.forEach((x, k) => add(x.id, { i: x.i, kind: 'part', title: false }, 3 / (60 + k)));
  // With meaning to go by, places that have only some of the words are worth no more than as many again.
  (found.partial ? words.slice(0, near.length) : words).forEach(({ id, hit }, k) => add(id, hit, 1 / (60 + k)));
  const classes = sortClasses([...by].map(([id, hits]) => ({ id, hits: [...hits.values()].sort((a, b) => b.score! - a.score!) })));
  return { ...found, partial: false, meaning: true, classes, total: classes.reduce((a, c) => a + c.hits.length, 0) };
}

/** Reads the index through `get`, a file at a time, as a search needs them. */
export class NotesSearch {
  readonly #get: Get;
  readonly #near: string | undefined;
  #index: Promise<NotesSearchIndex & { base: number[] }> | null = null;
  readonly #shards = new Map<number, Promise<NotesSearchShard>>();

  /** `near`: the origin of the Worker that searches by meaning (`config/site.json` `search`). */
  constructor(get: Get, near?: string) {
    this.#get = get;
    this.#near = near;
  }

  /** Null when it can't be had: that is never an error of the search. */
  async #meaning(text: string): Promise<{ hits: Near[]; meant?: Meant } | null> {
    if (!this.#near || QUOTED.test(text)) return null;
    try {
      const r = await fetch(`${this.#near}/v1/search?q=${encodeURIComponent(text.trim().slice(0, 300))}`, { signal: AbortSignal.timeout(WAIT) });
      return r.ok ? ((await r.json()) as { hits: Near[]; meant?: Meant }) : null;
    } catch {
      return null;
    }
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

  /** What is found by words and, where there is a Worker for it, by meaning. */
  async find(text: string): Promise<NotesFound> {
    const [asked, near, x] = await Promise.all([this.#words(text), this.#meaning(text), this.index()]);
    if (!near) return asked;
    const { hits, meant } = near;
    // By words too it is the parsha's name that is looked for, not "week".
    const found = meant ? await this.#words(meant.q) : asked;
    return { ...blend(found, hits, new Map(x.ids.map((id, k) => [id, x.n[k]!]))), ...(meant ? { meant } : {}) };
  }

  /**
   * Entries that have every word of the text; when there is none, those that have most of it, a rare word counting for
   * more than a frequent one. Little words (`LITTLE`) are looked for only when there are no others.
   */
  async #words(text: string): Promise<NotesFound> {
    const x = await this.index();
    const skip = new Set(x.common);
    const all = searchWords(text);
    const known = all.filter((w) => !skip.has(w));
    const telling = known.filter((w) => !LITTLE.has(w));
    const words = telling.length ? telling : known;
    const res: NotesFound = { words, common: all.filter((w) => skip.has(w) && !LITTLE.has(w)), partial: false, meaning: false, classes: [], total: 0, covered: x.ids.length };
    if (!words.length || !x.first.length) return res;
    const places = (await Promise.all(words.map((w) => this.#word(x.first, w)))).sort((a, b) => a.size - b.size);
    const [head, ...rest] = places;
    const by = new Map<number, EntryHit[]>();
    const add = (key: number, title: boolean, score?: number): void => {
      const e = Math.floor(key / 16);
      const r = last(x.base, e);
      const hit: EntryHit = { i: e - x.base[r]!, kind: ENTRY_KINDS[key % 16]!, title, ...(score === undefined ? {} : { score }) };
      const l = by.get(r);
      if (l) l.push(hit);
      else by.set(r, [hit]);
      res.total++;
    };
    for (const [key, t] of [...head!].sort((a, b) => a[0] - b[0])) if (rest.every((m) => m.has(key))) add(key, t && rest.every((m) => m.get(key)));
    if (!res.total && rest.length) {
      res.partial = true;
      const entries = x.n.reduce((a, b) => a + b, 0);
      const scores = new Map<number, number>();
      for (const m of places) {
        const weight = Math.log(1 + entries / (m.size || 1));
        for (const [key, t] of m) scores.set(key, (scores.get(key) ?? 0) + weight * (t ? 1.5 : 1));
      }
      let best = 0;
      for (const v of scores.values()) best = Math.max(best, v);
      for (const [key, v] of [...scores].sort((a, b) => a[0] - b[0])) if (v >= best * NEAR) add(key, places.some((m) => m.get(key)), v);
    }
    res.classes = [...by].map(([r, hits]) => ({ id: x.ids[r]!, hits: hits.sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || Number(b.title) - Number(a.title) || a.i - b.i) }));
    sortClasses(res.classes);
    return res;
  }
}

/** Best first, as `NotesFound.classes`; for a list whose hits were narrowed. With scores, by the best one in the class. */
export function sortClasses(list: ClassHit[]): ClassHit[] {
  const score = (c: ClassHit): number => c.hits.reduce((m, h) => Math.max(m, h.score ?? 0), 0);
  const titles = (c: ClassHit): number => c.hits.filter((h) => h.title).length;
  return list.sort((a, b) => score(b) - score(a) || Math.sign(titles(b)) - Math.sign(titles(a)) || titles(b) - titles(a) || b.hits.length - a.hits.length);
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
