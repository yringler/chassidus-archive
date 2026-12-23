/**
 * "Follow along with the text": what the page (`site:text`) and its browser code (client/follow.ts) share: the shape of
 * the shards and the words. Kept out of i18n.ts, whose every string is in the bundle each page loads.
 */
import type { FollowRead } from '@tlt/data/types';
import type { RowData } from './row';

/** A class on the page: its row, what it covers here, its visits `[s, e, p, reads]`, and when it leaves for another chapter. */
export interface FollowClass {
  r: RowData;
  /** Year of the pass or the series, to tell a teacher's classes apart: [en, he]. */
  x: [string, string] | null;
  v: [s: number, e: number, p: number, reads: FollowRead[]][];
  /** `[second, index in `chapters`]`. */
  a: [number, number][];
}
export interface FollowShard {
  classes: FollowClass[];
  /** The other chapters the classes reach: page address (null when it has none), label [en, he]. */
  chapters: { h: string | null; l: [string, string] }[];
}
/** `/_/data/follow.json`: recording id → `[from second, index in `pages`]`, in order of time. */
export interface FollowIndex { pages: string[]; at: Record<string, [number, number][]> }

/** Seconds: words stay "being read" this long after their last; the line under them goes after this long. */
const HOLD = 6;
const FADE = 180;

export type Place =
  | { k: 'before'; first: number }
  | { k: 'away'; chapter: number }
  | { k: 'here'; p: number; read: FollowRead; how: 'reading' | 'recent' | 'old'; ago: number };

/** Where a class is at second `at`. */
export function placeAt(c: Pick<FollowClass, 'v' | 'a'>, at: number): Place {
  let v: FollowClass['v'][number] | undefined;
  for (const x of c.v) if (x[0] <= at) v = x;
  let away: [number, number] | undefined;
  for (const x of c.a) if (x[0] <= at) away = x;
  if (away && (!v || away[0] > v[0])) return { k: 'away', chapter: away[1] };
  if (!v) return { k: 'before', first: c.v[0]?.[0] ?? 0 };
  let read = v[3][0] as FollowRead;
  for (const r of v[3]) if (r[0] <= at) read = r;
  const ago = Math.max(0, at - read[1]);
  return { k: 'here', p: v[2], read, how: ago <= HOLD ? 'reading' : ago <= FADE ? 'recent' : 'old', ago };
}

/** [en, he] */
export const FOLLOW = {
  openText: ['Open the text', 'לטקסט הפרק'],
  text: ['Text', 'הטקסט'],
  choose: ['Choose a class', 'בחירת שיעור'],
  change: ['Change', 'החלפה'],
  paragraphs: ['Paragraphs', 'פסקאות'],
  paragraph: ['Paragraph', 'פסקה'],
  goTo: ['Go to paragraph', 'מעבר לפסקה'],
  reading: ['Reading here', 'קורא כאן'],
  lastRead: ['Last read here', 'כאן קרא לאחרונה'],
  ago: ['{} min ago', 'לפני {} דק׳'],
  notYet: ['Not reading yet · first reading at {}', 'עדיין לא קורא · קריאה ראשונה ב־{}'],
  nowIn: ['Now in {}', 'עכשיו ב{}'],
  open: ['Open it', 'מעבר לשם'],
  other: ['Another class is playing', 'מתנגן שיעור אחר'],
  back: ['Back to the place', 'חזרה למקום'],
  playFrom: ['Play from {}', 'ניגון מ־{}'],
  read: ['Read in this class', 'נקרא בשיעור זה'],
  notRead: ['Not read in this class', 'לא נקרא בשיעור זה'],
  others: ['Classes that read this paragraph', 'שיעורים שקוראים פסקה זו'],
  points: ['Vowel points', 'ניקוד'],
  size: ['Text size', 'גודל הטקסט'],
  // The owner's notice (2026-12-23), in the words of `notice()` in packages/ui/src/notes.ts, said of a place.
  noticeLead: ['The marked line was found by AI. Expect mistakes.', 'השורה המסומנת אותרה בידי בינה מלאכותית, וצפויות טעויות.'],
  notice: ['It is a best effort, made from a computer transcript that is sometimes poor, and is here in the hope that it helps. Its only purpose is to make the shiur easier to listen to; the spoken shiur is the authority.',
    'הסימון נעשה כמיטב היכולת על פי תמלול ממוחשב, שלעיתים איכותו ירודה, ומובא כאן בתקווה שיועיל. כל מטרתו להקל על ההאזנה לשיעור, והקובע הוא מה שנאמר בשיעור עצמו.'],
  credit: ['Text: Kehot Publication Society, via Sefaria', 'הטקסט: קה״ת, באמצעות ספריא'],
  close: ['Close', 'סגירה'],
  allLangs: ['All', 'הכל'],
  noTeacher: ['No name', 'ללא שם'],
  failed: ['The classes did not load. Reload the page to try again.', 'השיעורים לא נטענו. טענו את העמוד מחדש.'],
} as const satisfies Record<string, readonly [string, string]>;
export type FollowKey = keyof typeof FOLLOW;
