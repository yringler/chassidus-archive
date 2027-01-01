/**
 * The catalog the MCP server looks classes up in: every recording once, with its speaker and what it is about, in one file of
 * the Worker's own (`dist/search/catalog.json`, written by build-catalog.ts from `dist/data/v1`). It holds only what a
 * lookup needs, because the sites' own index takes most of the memory a Worker has.
 */
import { matchLevel } from '@tlt/data-client';
import { normalize, queryWords } from '@tlt/data/normalize';
import type { FollowChapter, LangCode, NotesRatings, Rating, RecordingId, RecordingDetail, RecordingIndex, Speaker, Subject, TextPair, Unit } from '@tlt/data/types';

export interface Catalog {
  /** The data build. */
  build: string;
  /** `rebbe`: his own words, which stand apart from the teachers' classes. */
  speakers: { name: TextPair; rebbe?: true }[];
  /** `up`: the subject it is under. `also`: other names it goes by. */
  subjects: { sid: string; name: TextPair; up: number | null; also: string[] }[];
  /** One column a field, a place in each for every recording. */
  id: RecordingId[];
  title: string[];
  /** Places in `speakers` and `subjects`. */
  speaker: (number | null)[];
  about: number[][];
  seconds: (number | null)[];
  lang: (LangCode | null)[];
  /** 1: it has published notes. */
  notes: (0 | 1)[];
  /** How hard it is to follow (`NoteRatings`): background, complexity, kabbalah, explained. Null when nobody rated it. */
  hard: ([Rating, Rating, Rating, Rating] | null)[];
  /** 1: its notes, and so its ratings, were made from a poor transcript. */
  rough: (0 | 1)[];
  /** Which part of something longer it is, by the number its source gives; null when it is none, or the first with no others known. */
  part: (number | null)[];
  /** A place in `wholes`, when all the parts are known. */
  whole: (number | null)[];
  /** The places in these columns of all the parts of one class, in order. */
  wholes: number[][];
  /** 1: a part of a class whose other parts aren't all here, or can't be told apart: not a class to learn by itself. */
  torn: (0 | 1)[];
}
/** What makes one class of several recordings: a list of a source's, or `numbered`. */
export interface InParts {
  src: Unit['src'] | 'numbered';
  r: number[];
}

/** A class of several recordings whose order is known. A category of hm is one only when its recordings are numbered from 1 on: others just lie together. */
const inParts = (u: InParts, x: Pick<RecordingIndex, 'p'>): boolean => u.r.length > 1 && (u.src !== 'hm' || u.r.every((o, k) => x.p[o] === k + 1));

/**
 * The classes in parts that no source lists as one: what a teacher said on one chapter or maamar, in one round of it
 * (`ClassRound`) or else in one series, when the parts are numbered from 1 on with none missing and none twice. `torn`: the
 * parts of those that are not so. From fields alone: no title is read.
 */
export function numbered(x: RecordingIndex, details: Iterable<Pick<RecordingDetail, 'o' | 'speaker_id' | 'piece_sid' | 'section' | 'part_no' | 'series_id' | 'round'>>, units: readonly InParts[]): { wholes: InParts[]; torn: Set<number> } {
  const told = new Set(units.filter((u) => inParts(u, x)).flatMap((u) => u.r));
  const groups = new Map<string, { o: number; part: number | null }[]>();
  for (const d of details) {
    if (x.c[d.o] !== null || x.dup?.[d.o] || told.has(d.o) || d.speaker_id === null) continue;
    const text = d.round?.about ?? d.piece_sid ?? (d.section.length === 1 ? d.section[0]! : null);
    if (!text || text.startsWith('work:')) continue;
    const key = JSON.stringify([d.speaker_id, text, d.round ? ['round', d.round.key] : d.series_id]);
    groups.set(key, [...(groups.get(key) ?? []), { o: d.o, part: d.part_no }]);
  }
  const wholes: InParts[] = [];
  const torn = new Set<number>();
  for (const g of groups.values()) {
    // Nobody numbered them: each is a class by itself.
    if (g.every((d) => d.part === null) || (g.length === 1 && g[0]!.part === 1)) continue;
    g.sort((a, b) => (a.part ?? 0) - (b.part ?? 0));
    if (g.length > 1 && g.every((d, k) => d.part === k + 1)) wholes.push({ src: 'numbered', r: g.map((d) => d.o) });
    else g.forEach((d) => torn.add(d.o));
  }
  return { wholes, torn };
}

/** Copies are left out, except one that is itself the recording with the notes. */
export function makeCatalog(build: string, x: RecordingIndex, speakers: readonly Speaker[], subjects: readonly Subject[], units: readonly InParts[] = [], ratings: NotesRatings['ratings'] = {}, rough: ReadonlySet<RecordingId> = new Set(), torn: ReadonlySet<number> = new Set()): Catalog {
  const place = new Map(speakers.map((s, k) => [s.id, k]));
  const c: Catalog = {
    build,
    speakers: speakers.map((s) => ({ name: [s.name_en, s.name_he], ...(s.role === 'rebbe' || s.role === 'rebbe_collection' ? { rebbe: true as const } : {}) })),
    subjects: subjects.map((s) => ({ sid: s.sid, name: [s.label_en, s.label_he], up: s.parent, also: s.aliases })),
    id: [], title: [], speaker: [], about: [], seconds: [], lang: [], notes: [], hard: [], rough: [], part: [], whole: [], wholes: [], torn: [],
  };
  const rows = new Map<number, number>();
  for (let o = 0; o < x.n; o++) {
    if ((x.c[o] !== null || x.dup?.[o]) && !x.tr[o]) continue;
    const sp = x.sp[o];
    const r = ratings[x.id[o]!];
    const p = x.p[o] ?? null;
    rows.set(o, c.id.length);
    c.id.push(x.id[o]!);
    c.title.push(x.t[o]!);
    c.speaker.push(sp == null ? null : place.get(sp) ?? null);
    c.about.push(x.f[o]!);
    c.seconds.push(x.d[o] ?? null);
    c.lang.push(x.l[o] ?? null);
    c.notes.push(x.tr[o]!);
    c.hard.push(r ? [r.background, r.complexity, r.kabbalah, r.explained] : null);
    c.rough.push(rough.has(x.id[o]!) ? 1 : 0);
    c.part.push(p !== null && p > 1 ? p : null);
    c.whole.push(null);
    c.torn.push(torn.has(o) ? 1 : 0);
  }
  for (const u of units) {
    if (!inParts(u, x)) continue;
    // A copy's place is taken by the recording it is a copy of. With a part missing it would not be the whole class.
    const all = u.r.map((o) => rows.get(o) ?? rows.get(x.c[o] ?? -1));
    if (all.some((row) => row === undefined || c.whole[row] !== null) || new Set(all).size < all.length) continue;
    const whole = c.wholes.push(all as number[]) - 1;
    (all as number[]).forEach((row, k) => {
      c.whole[row] = whole;
      c.part[row] = k + 1;
    });
  }
  return c;
}

/** `dist/search/texts.json`: the chapters and maamarim that may be handed on, in the order of their books. */
export interface Texts {
  books: { book: string; name: TextPair; texts: TextAt[] }[];
  /** Where the words are from, and their terms: a book can be of more than one. */
  editions: { name: string; copyright: string; license: string }[];
}
export interface TextAt {
  /** `<work>:<section>`. */
  sec: string;
  name: TextPair;
  /** Its page on the mini-sites' host. */
  page: string | null;
  /** Its path on the texts' Worker, and under `dist/search/texts/` for who teaches it (`Taught`). */
  file: string;
  /** A place in `editions`. */
  edition: number;
  classes: number;
}
/** The classes on a text: `at` is where each comes to a paragraph, as [paragraph, second]. Those on this very text first. */
export type Taught = { id: RecordingId; at: [number, number][] }[];

/**
 * Texts whose terms let others use them, with credit. One that has all rights reserved, or whose terms nobody stated, is for our own
 * pages only.
 */
export const mayPass = (license: string): boolean => /^(CC|Public Domain)/.test(license);

export function makeTexts(chapters: readonly FollowChapter[], c: Pick<Catalog, 'subjects'>, ids: readonly RecordingId[]): { texts: Texts; taught: Map<string, Taught> } {
  const place = new Map(c.subjects.map((s, k) => [s.sid, k]));
  const named = (sid: string): TextPair | null => {
    const k = place.get(sid);
    return k === undefined ? null : c.subjects[k]!.name;
  };
  const books = new Map<string, Texts['books'][number]>();
  const taught = new Map<string, Taught>();
  const editions: Texts['editions'] = [];
  for (const f of [...chapters].sort((a, b) => a.n - b.n)) {
    if (!mayPass(f.license)) continue;
    const book = books.get(f.book) ?? { book: f.book, name: named(`work:${f.book}`) ?? [f.book, null], texts: [] };
    books.set(f.book, book);
    const same = editions.findIndex((e) => e.name === f.edition.en && e.copyright === f.copyright && e.license === f.license);
    const edition = same >= 0 ? same : editions.push({ name: f.edition.en, copyright: f.copyright, license: f.license }) - 1;
    // What it is under, then its own name: "Likkutei Amarim, Chapter 4".
    const work = named(`work:${f.sec.slice(0, f.sec.lastIndexOf(':'))}`);
    const own = f.sids[0] === undefined ? null : named(f.sids[0]);
    const join = (l: 0 | 1, self: string | null): string | null => (self === null ? null : [...new Set([f.part?.[l ? 'he' : 'en'] ?? work?.[l], self])].filter(Boolean).join(', '));
    book.texts.push({ sec: f.sec, name: [join(0, own?.[0] ?? null), join(1, f.title_he ?? own?.[1] ?? null)], page: f.page, file: f.file, edition, classes: f.classes.length });
    const main = (r: string): number => Number(r !== 'main');
    taught.set(f.file, [...f.classes].sort((a, b) => main(a.role) - main(b.role)).map((x) => {
      const at = new Map<number, number>();
      for (const v of x.visits) if (!at.has(v.p)) at.set(v.p, Math.floor(v.s));
      return { id: ids[x.o]!, at: [...at] };
    }));
  }
  return { texts: { books: [...books.values()], editions }, taught };
}

export interface Lookup {
  query?: string | undefined;
  /** In any of these languages. */
  langs?: readonly LangCode[] | undefined;
  /** Only classes rated to take no more than this as known (`NoteRatings.background`). One that nobody rated is left out. */
  background?: number | undefined;
  /** Only on one of these subjects, whose names are in the query: a parsha or a day (when.ts). */
  on?: { sids: readonly string[]; name: TextPair } | undefined;
}
export interface Looked {
  /** Places in the catalog, best first. */
  rows: number[];
  /** None has every word: these have the most of them, the rarer ones counting for more. */
  partial: boolean;
}

/** Words around a name that no class is told apart by. */
const LITTLE = new Set('a an and the of on by in to from about class classes lecture lectures shiur shiurim recording recordings rabbi rav reb של על את עם שיעור שיעורים הרב רב ר'.split(' '));

/** How well a word is in a text: 3 the word itself, 2 a word it begins, 0 not. Numbers and very short words only whole: "1" is not chapter 10. */
function level(text: string, w: string): number {
  const l = matchLevel(text, w);
  return l === 3 || (l === 2 && w.length > 2 && !/^\d+$/.test(w)) ? l : 0;
}

export class Finder {
  readonly #titles: string[];
  readonly #speakers: string[];
  readonly #subjects: string[];
  readonly #place = new Map<RecordingId, number>();

  constructor(readonly c: Catalog) {
    const own = (names: readonly (string | null)[]): string => names.filter((n) => n !== null).map(normalize).join('\n');
    this.#titles = c.title.map(normalize);
    this.#speakers = c.speakers.map((s) => own(s.name));
    this.#subjects = c.subjects.map((s) => own([...s.name, ...s.also]));
    c.id.forEach((id, k) => this.#place.set(id, k));
  }

  /** The place of a recording; undefined when it is not here. */
  at(id: RecordingId): number | undefined {
    return this.#place.get(id);
  }

  rebbe(row: number): boolean {
    const s = this.c.speaker[row];
    return s != null && this.c.speakers[s]!.rebbe === true;
  }

  /** The subjects for which `is` holds, and everything under them. */
  #under(is: (k: number) => number): Uint8Array {
    const { subjects } = this.c;
    const out = new Uint8Array(subjects.length);
    for (let k = 0; k < out.length; k++)
      for (let p: number | null = k, depth = 0; p !== null && depth < 20; p = subjects[p]?.up ?? null, depth++) out[k] = Math.max(out[k]!, is(p));
    return out;
  }

  /** Whether it is in one of those languages and takes no more as known than that. */
  fits(row: number, { langs, background }: Pick<Lookup, 'langs' | 'background'>): boolean {
    const hard = this.c.hard[row];
    const lang = this.c.lang[row];
    return (!langs || (!!lang && langs.includes(lang))) && (background === undefined || (!!hard && hard[0] <= background));
  }

  /** Every word is in the title, the speaker's name or the name of something it is about. */
  find({ query = '', langs, background, on }: Lookup): Looked {
    const { c } = this;
    const named = new Set(on ? queryWords(on.name.filter(Boolean).join(' ')) : []);
    const all = queryWords(query).filter((w) => !named.has(w));
    const sids = on && new Set(c.subjects.flatMap((s, k) => (on.sids.includes(s.sid) ? [k] : [])));
    const telling = all.filter((w) => !LITTLE.has(w));
    const words = (telling.length ? telling : all).map((w) => {
      const own = this.#subjects.map((s) => level(s, w));
      return { w, speakers: this.#speakers.map((s) => level(s, w)), subjects: this.#under((k) => own[k]!) };
    });
    if (query.trim() && !words.length && !on) return { rows: [], partial: false };
    const got: { row: number; has: boolean[]; n: number; score: number }[] = [];
    /** How many classes have each word. */
    const times = words.map(() => 0);
    let most = 0;
    for (let row = 0; row < c.id.length; row++) {
      if (!this.fits(row, { langs, background })) continue;
      const about = c.about[row]!;
      if (sids && !about.some((f) => sids.has(f))) continue;
      const sp = c.speaker[row];
      let n = 0;
      let score = 0;
      const has = words.map(({ w, speakers, subjects }, k) => {
        let best = Math.max(level(this.#titles[row]!, w), sp == null ? 0 : speakers[sp]!);
        for (const f of about) if (subjects[f]! > best) best = subjects[f]!;
        if (!best) return false;
        n++;
        times[k]!++;
        score += best;
        return true;
      });
      if (words.length && !n) continue;
      most = Math.max(most, n);
      got.push({ row, has, n, score });
    }
    const partial = most < words.length;
    if (partial && most * 2 < words.length) return { rows: [], partial };
    // Of those that lack a word, the ones with the rarest: a speaker's name tells more than the name of a sefer many teach.
    const worth = (has: boolean[]): number => has.reduce((a, h, k) => a + (h ? Math.log(1 + c.id.length / times[k]!) : 0), 0);
    const best = partial ? got.reduce((m, g) => Math.max(m, worth(g.has)), 0) - 1e-9 : 0;
    const rows = got.filter((g) => (partial ? worth(g.has) >= best : g.n === most))
      .sort((x, y) => y.score - x.score || c.notes[y.row]! - c.notes[x.row]! || x.row - y.row)
      .map((g) => g.row);
    return { rows, partial };
  }
}
