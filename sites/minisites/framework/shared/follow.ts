/**
 * "Follow along with the text": what the page (`site:text`) and its browser code (client/follow.ts) share: the shape of
 * the shards and the words. Kept out of i18n.ts, whose every string is in the bundle each page loads.
 */
import type { FollowRead, FollowRole, TextChapter } from '@tlt/data/types';
import type { RowData } from './row';

/** A class that reads here: its row, and when it leaves for another chapter. */
export interface FollowRow {
  r: RowData;
  /** Id of its shiur, what a reader chooses: one teacher's one time through the text (`shiurId` in modules/follow-text.ts). Kept on devices. */
  h: string;
  /** What tells its shiur from the teacher's others: [en, he]. Null when the data has nothing. */
  x: [string, string] | null;
  /** Its number among the parts of the chapter, where the data has one. */
  n: number | null;
  /** The Rebbe's own, which stands first and apart. */
  rb?: true;
  /** `[second, index in `chapters`]`. */
  a: [number, number][];
  /** What it does here, and unless that is `main` the chapter it is on (an index in `chapters`). */
  w: FollowRole;
  on: number | null;
  /** From which second to which it stays here. */
  t: [number, number][];
}
/** With its visits `[s, e, p, reads]`, which come with the text (`TextChapter`). */
export interface FollowClass extends FollowRow {
  v: [s: number, e: number, p: number, reads: FollowRead[]][];
}
/** `/_/data/text-<chapter>.json` of the site that has the page. */
export interface FollowShard {
  classes: FollowRow[];
  /** The other chapters the classes reach: page address (null when it has none), label [en, he]. */
  chapters: { h: string | null; l: [string, string] }[];
}
/** `/_shared/follow.json`: recording id → `[from second, index in `pages`]`, in order of time. */
export interface FollowIndex { pages: string[]; at: Record<string, [number, number][]> }

/** Seconds: words stay "being read" this long after their last; the line under them goes after this long. */
const HOLD = 6;
const FADE = 180;

export type Place =
  | { k: 'before'; first: number }
  | { k: 'away'; chapter: number; back: number | null }
  | { k: 'here'; p: number; read: FollowRead; how: 'reading' | 'recent' | 'old'; ago: number };

/** Where a class is at second `at`. */
export function placeAt(c: Pick<FollowClass, 'v' | 'a'>, at: number): Place {
  let v: FollowClass['v'][number] | undefined;
  for (const x of c.v) if (x[0] <= at) v = x;
  let away: [number, number] | undefined;
  for (const x of c.a) if (x[0] <= at) away = x;
  if (away && (!v || away[0] > v[0])) return { k: 'away', chapter: away[1], back: c.v.find((x) => x[0] > at)?.[0] ?? null };
  if (!v) return { k: 'before', first: c.v[0]?.[0] ?? 0 };
  let read = v[3][0] as FollowRead;
  for (const r of v[3]) if (r[0] <= at) read = r;
  const ago = Math.max(0, at - read[1]);
  return { k: 'here', p: v[2], read, how: ago <= HOLD ? 'reading' : ago <= FADE ? 'recent' : 'old', ago };
}

/** A class on this chapter that spends less than this in another one first is said to begin here, and starts at its beginning. */
const LEAD = 180;

/**
 * Where in a class this chapter is. `all`: from its beginning. `later`: after another chapter. `until`: only at first, and then another
 * chapter.
 */
export type Where = { k: 'all' } | { k: 'later'; chapter: number; at: number } | { k: 'until'; chapter: number; at: number };
export function whereIn(c: Pick<FollowRow, 'a' | 'w' | 'on' | 't'>): Where {
  const at = c.t[0]?.[0] ?? 0;
  const first = c.a.find(([s]) => s < at);
  if (c.w === 'main') return first && at - first[0] >= LEAD ? { k: 'later', chapter: first[1], at } : { k: 'all' };
  const chapter = c.on ?? c.a[0]?.[1] ?? 0;
  return first ? { k: 'later', chapter, at } : { k: 'until', chapter, at: c.t.at(-1)?.[1] ?? 0 };
}
/** The second to start a class at so that it is in this chapter, or null when it begins here. */
export const startIn = (w: Where): number | null => (w.k === 'later' ? w.at : null);

/** One teacher's one time through the text, as far as it is on this chapter. */
export interface Shiur<T = FollowClass> {
  id: string;
  /** The classes that are on the chapter, in their order. Empty when it only runs over into it. */
  parts: T[];
  /** Those on another chapter that run over into this one. */
  over: T[];
}
type Classed = Pick<FollowClass, 'h' | 'n' | 'w' | 'v'>;

/** The shiurim of a chapter, in the order the data first names them. */
export function shiurimOf<T extends Classed>(all: readonly T[]): Shiur<T>[] {
  const by = new Map<string, Shiur<T>>();
  for (const c of all) {
    let s = by.get(c.h);
    if (!s) by.set(c.h, (s = { id: c.h, parts: [], over: [] }));
    (c.w === 'main' ? s.parts : s.over).push(c);
  }
  const first = (c: T): number => c.v[0]?.[2] ?? Infinity;
  for (const s of by.values()) {
    // By number where each part has one of its own, else by where in the text it begins.
    const numbered = new Set(s.parts.map((c) => c.n).filter((n) => n !== null)).size === s.parts.length;
    s.parts.sort((a, b) => (numbered ? (a.n as number) - (b.n as number) : first(a) - first(b)));
  }
  return [...by.values()];
}

/** What each part of a shiur is called: its number, or its place where the numbers are missing or repeat. */
export function partNames(s: Pick<Shiur<Pick<FollowRow, 'n'>>, 'parts'>): number[] {
  const ns = s.parts.map((c) => c.n);
  return ns.every((n) => n !== null) && new Set(ns).size === ns.length ? (ns as number[]) : ns.map((_, i) => i + 1);
}

/** How much of the text (0 to 1) a shiur's own classes read. `unit`: what a paragraph counts as (a verse with its comments is one). */
export function coverOf(s: Pick<Shiur<Pick<FollowClass, 'v'>>, 'parts'>, units: ReadonlyMap<number, number>): number {
  const all = new Set(units.values()).size;
  return all ? new Set(s.parts.flatMap((c) => c.v.map((v) => units.get(v[2]) ?? 0))).size / all : 0;
}
/** Under this a shiur is said not to be on the whole text. */
export const WHOLE = 0.8;

/** The shiur chosen before (its id and its teacher), here: itself, or else the teacher's fullest here, or else the fullest, which is never the Rebbe's unless he is alone. */
export function shiurHere<T extends Classed & Pick<FollowRow, 'r' | 'rb'>>(all: readonly Shiur<T>[], units: ReadonlyMap<number, number>, before: { h: string; sp: number | null } | null): Shiur<T> | undefined {
  const same = all.find((s) => s.id === before?.h);
  if (same) return same;
  const full = [...all].sort((a, b) => coverOf(b, units) - coverOf(a, units));
  const has = (s: Shiur<T>): T | undefined => s.parts[0] ?? s.over[0];
  return (before?.sp != null ? full.find((s) => has(s)?.r.sp === before.sp) : undefined) ?? full.find((s) => s.parts.length && !has(s)?.rb) ?? full[0];
}

/** What plays on after a class: the parts of its shiur on this chapter, without those that only run over into it. */
export function queueOf<T extends Classed & Pick<FollowRow, 'r'>>(all: readonly T[], c: T): T[] {
  const s = shiurimOf(all.filter((x) => x.h === c.h))[0];
  const parts = (s?.parts ?? []).filter((x) => x === c || !!x.r.p);
  return parts.includes(c) ? parts : [c, ...parts];
}

/**
 * Where a shiur's button starts: at the part heard last and not finished, else after the last one finished, else at the first.
 * `left`: the second a class was left at, or 0. `recent`: ids of the classes heard, the last first.
 */
export function startOf<T extends Pick<FollowRow, 'r'>>(parts: readonly T[], left: (c: T) => number, isDone: (c: T) => boolean, recent: readonly string[]): { c: T; from: number } | undefined {
  const open = parts.filter((c) => left(c) > 0);
  const last = recent.map((id) => open.find((c) => c.r.id === id)).find((c) => c) ?? open.at(-1);
  if (last) return { c: last, from: left(last) };
  const done = parts.findLastIndex(isDone);
  const c = parts[done + 1] ?? parts[0];
  return c && { c, from: 0 };
}

/** The classes with their places: those of the page whose very file was timed. */
export function joinPlaces(rows: readonly FollowRow[], text: Pick<TextChapter, 'classes'>): FollowClass[] {
  const by = new Map(text.classes.map((c) => [c.audio_url, c.visits]));
  return rows.flatMap((c) => {
    const visits = c.r.p ? by.get(c.r.p.u) : undefined;
    return visits?.length ? [{ ...c, v: visits.map((v): FollowClass['v'][number] => [v.s, v.e, v.p, v.reads]) }] : [];
  });
}

/** A paragraph as printed: a line break in place of the space before each of `breaks`, so that every character keeps its place. */
export const printed = (t: Pick<TextChapter['lines'][number], 'text' | 'breaks'>): string => (t.breaks ?? []).reduce((s, b) => `${s.slice(0, b - 1)}\n${s.slice(b)}`, t.text);

type Line = Pick<TextChapter['lines'][number], 'p' | 'verse' | 'by'>;

/** What a line is called, in English (0) or Hebrew (1): `Paragraph 4`, or in a text of verses `Verse 2`, `Verse 2, Rashi`. */
export const lineName = (x: Line, lang: 0 | 1): string =>
  x.verse === undefined ? `${FOLLOW.paragraph[lang]} ${x.p}` : `${FOLLOW.verse[lang]} ${x.verse}${x.by ? `, ${FOLLOW[x.by][lang]}` : ''}`;

/** The lines of a chapter of verses, from where its verses are (`FollowChapter.verses`), as the text has them. */
export const verseLines = (verses: readonly number[], paras: number): Line[] =>
  verses.flatMap((p, i) => Array.from({ length: (verses[i + 1] ?? paras + 1) - p }, (_, k): Line => ({ p: p + k, verse: i + 1, ...(k ? { by: 'rashi' as const } : {}) })));

/** The sign in the margin: the number, and for a verse's comments the commentator's name on the first and a dot on the others. */
export const marginOf = (x: Line, before: Line | undefined): string => (x.by ? (before?.by === x.by ? '·' : FOLLOW[x.by][1]) : String(x.verse ?? x.p));

/** [en, he] */
export const FOLLOW = {
  text: ['Text', 'הטקסט'],
  classes: ['Classes on this maamar', 'השיעורים על המאמר'],
  choose: ['Choose a shiur', 'בחירת שיעור'],
  startShiur: ['Start', 'התחלה'],
  startPart: ['Start part {}', 'התחלה מחלק {}'],
  goOn: ['Continue from {}', 'המשך מ־{}'],
  parts: ['Parts of this shiur', 'חלקי השיעור'],
  part: ['Part {}', 'חלק {}'],
  nParts: ['{} parts', '{} חלקים'],
  twoParts: ['2 parts', 'שני חלקים'],
  notWhole: ['Not the whole text', 'לא כל הטקסט'],
  change: ['Change', 'החלפה'],
  paragraphs: ['Paragraphs', 'פסקאות'],
  paragraph: ['Paragraph', 'פסקה'],
  goTo: ['Go to paragraph', 'מעבר לפסקה'],
  verses: ['Verses', 'פסוקים'],
  verse: ['Verse', 'פסוק'],
  rashi: ['Rashi', 'רש״י'],
  goToVerse: ['Go to verse', 'מעבר לפסוק'],
  reading: ['Reading here', 'קורא כאן'],
  lastRead: ['Last read here', 'כאן קרא לאחרונה'],
  ago: ['{} min ago', 'לפני {} דק׳'],
  notYet: ['Not reading yet · first reading at {}', 'עדיין לא קורא · קריאה ראשונה ב־{}'],
  nowIn: ['Now in {}', 'עכשיו ב{}'],
  open: ['Open it', 'מעבר לשם'],
  // Where in a class this chapter is ({c}: the other chapter): in a row of the list, and over the text.
  elsewhere: ['Shiurim on what comes before or after, that go on into this', 'שיעורים על מה שלפני או אחרי, שנכנסים גם לכאן'],
  later: ['{c}, then here from {}', '{c}, וכאן מ־{}'],
  until: ['Here until {}, then {c}', 'כאן עד {}, ואחר כך {c}'],
  laterLine: ['This class reads {c} first, and reaches this text at {}.', 'השיעור קורא תחילה {c}, ומגיע לכאן ב־{}.'],
  untilLine: ['This class reads here until {}, and then {c}.', 'השיעור קורא כאן עד {}, ואחר כך {c}.'],
  start: ['From the beginning', 'מתחילת השיעור'],
  backAt: ['here at {}', 'כאן ב־{}'],
  other: ['Another shiur is playing', 'מתנגן שיעור אחר'],
  back: ['Back to the place', 'חזרה למקום'],
  playFrom: ['Play from {}', 'ניגון מ־{}'],
  read: ['Read in this shiur', 'נקרא בשיעור זה'],
  notRead: ['Not read in this shiur', 'לא נקרא בשיעור זה'],
  others: ['Shiurim that read this paragraph', 'שיעורים שקוראים פסקה זו'],
  othersVerse: ['Shiurim that read this', 'שיעורים שקוראים את זה'],
  points: ['Vowel points', 'ניקוד'],
  size: ['Text size', 'גודל הטקסט'],
  // The owner's notice (2026-12-23), in the words of `notice()` in packages/ui/src/notes.ts, said of a place.
  noticeLead: ['The marked line was found by AI. Expect mistakes.', 'השורה המסומנת אותרה בידי בינה מלאכותית, וצפויות טעויות.'],
  notice: ['It is a best effort, made from a computer transcript that is sometimes poor, and is here in the hope that it helps. Its only purpose is to make the shiur easier to listen to; the spoken shiur is the authority.',
    'הסימון נעשה כמיטב היכולת על פי תמלול ממוחשב, שלעיתים איכותו ירודה, ומובא כאן בתקווה שיועיל. כל מטרתו להקל על ההאזנה לשיעור, והקובע הוא מה שנאמר בשיעור עצמו.'],
  credit: ['Text: {}, via Sefaria', 'הטקסט: {}, באמצעות ספריא'],
  creditScan: ['Text: {}, read from a scan by computer, so some words may be wrong', 'הטקסט: {}, נקרא מסריקה בידי מחשב, וייתכנו בו טעויות'],
  close: ['Close', 'סגירה'],
  allLangs: ['All', 'הכל'],
  noTeacher: ['No name', 'ללא שם'],
  loading: ['Loading the text', 'הטקסט נטען'],
  failed: ['The text did not load.', 'הטקסט לא נטען.'],
  again: ['Try again', 'לנסות שוב'],
  noscript: ['The text is loaded by a script, so this page needs JavaScript.', 'הטקסט נטען באמצעות סקריפט, ולכן העמוד זקוק ל־JavaScript.'],
} as const satisfies Record<string, readonly [string, string]>;
export type FollowKey = keyof typeof FOLLOW;
