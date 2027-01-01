/**
 * Class notes, the part every site shares (docs/transcript-features.md): the words the interface uses for them, and how
 * an outline is arranged. No markup and no DOM: the archive prints notes at build time, explore and the mini-sites draw
 * them in the browser. Pairs are [en, he], as `TextPair` in `@tlt/data/types`.
 */
import type { MomentKind, NoteMoment, NoteSection, RecordingNotes, TextPair } from '@tlt/data/types';

export type Words = readonly [string, string];

export const MOMENT_KIND: Record<MomentKind, Words> = {
  story: ['Story', 'סיפור'], mashal: ['Mashal', 'משל'], example: ['Example', 'דוגמה'], question: ['Question', 'שאלה'], definition: ['Definition', 'הגדרה'],
  vort: ['Vort', 'ווארט'], custom: ['Custom', 'מנהג'], practical: ['To do', 'למעשה'], textual_note: ['On the wording', 'הערה בנוסח'],
};

export const NOTES_WORDS = {
  /** The notice's link to the archive's About page, and that section's heading (`/about#ai-notes`). */
  about: ['About these notes', 'על הסיכומים'],
  aboutHead: ['About the AI notes', 'על הסיכומים שנכתבו בבינה מלאכותית'],
  /** The label of a line of these texts shown away from the notice, as read aloud; on screen it is "AI". */
  /** The title and the line of a class's notes, on a day's card. */
  brief: ['The class in brief', 'השיעור בקצרה'],
  hear: ['Hear the class', 'לשמיעת השיעור'],
  hearPortion: ['Hear the class on this portion', 'לשמיעת השיעור על הקטע הזה'],
  hebrew: ['A class in Hebrew', 'שיעור בעברית'],
  /** Other teachers' classes on the day's portion (`portion.classes`), and what is said under it. */
  others: ['Learn it with another teacher', 'ללמוד את הקטע עם עוד מגידי שיעור'],
  othersNote: ["Each one starts where the day's portion begins and stops where it ends. The places were found by computer, so they can be a little off.", 'כל שיעור מתחיל במקום שבו מתחיל הקטע של היום ונעצר בסופו. המקומות נמצאו בידי מחשב, וייתכנו סטיות קטנות.'],
  onPortion: ['on the portion', 'על הקטע'],
  ai: ['Written by AI', 'נכתב בידי בינה מלאכותית'],
  /** Over a short list of moments, a time and a title each, where `notice()` would be more than they are. */
  titles: ['AI wrote these titles and times, so some may be off.', 'הכותרות והזמנים נכתבו בידי AI, וייתכנו בהם אי־דיוקים.'],
  onlyEn: ['In English only for now.', 'באנגלית בלבד לעת עתה.'],
  onlyHe: ['In Hebrew only for now.', 'בעברית בלבד לעת עתה.'],
  wrong: ['Something wrong?', 'מצאתם טעות?'],
  /** The name of the feature, on every button and heading. */
  name: ['AI notes', 'סיכום AI'],
  hide: ['Hide', 'הסתרה'],
  close: ['Close', 'סגירה'],
  now: ['Now', 'עכשיו'],
  playThis: ['Play this class', 'השמעת השיעור'],
  loading: ['Loading…', 'טוען…'],
  fail: ['The notes could not be loaded.', 'לא ניתן לטעון את הסיכום.'],
  page: ["The class's page", 'דף השיעור'],
  /** The Tanya text pages (the printed text; AI marks the place). */
  follow: ['Follow in the text', 'לעקוב בפנים'],
  followShort: ['Text', 'בפנים'],
  outline: ['Outline', 'תוכן השיעור'],
  map: ['Map of the recording', 'מפת ההקלטה'],
  inside: ['In this class', 'בשיעור זה'],
  answer: ['Answer', 'תשובה'],
  teaches: ['The lesson', 'ההוראה'],
  nimshal: ['It stands for', 'הנמשל'],
  playFrom: ['Play from', 'השמעה מ'],
} as const satisfies Record<string, Words>;

/**
 * The notice that goes with every text made from a transcript, shown before the text and never dismissible (owner,
 * 2026-12-23: a best effort by AI on transcripts that are sometimes poor, here to make listening easier; expect mistakes,
 * and the spoken shiur is the authority). `lead` is bold. `full` is for a page or panel of notes, `short` for a tight
 * place, with a link to `/about#ai-notes`. No argument: the words of the About page.
 */
export function notice(n?: Pick<RecordingNotes, 'map' | 'rough'>): { lead: Words; full: Words; short: Words } {
  if (n?.map) {
    const lead: Words = ['The parts and times were marked by AI. Expect mistakes.', 'החלוקה והזמנים סומנו בידי בינה מלאכותית, וצפויות בהם טעויות.'];
    const rest: Words = ['The recording itself is the authority.', 'הקובע הוא ההקלטה עצמה.'];
    return { lead, full: rest, short: [`${lead[0]} ${rest[0]}`, `${lead[1]} ${rest[1]}`] };
  }
  const rough: Words = n?.rough
    ? ['The transcript of this class is poor, so rely on these notes even less than usual. ', 'התמלול של שיעור זה באיכות ירודה, ולכן יש להסתמך על הדברים עוד פחות מהרגיל. ']
    : ['', ''];
  const poor: Words = n?.rough ? ['', ''] : [' that is sometimes poor', ', שלעיתים איכותו ירודה'];
  const tap: Words = n ? [' Tap a time to hear it.', ' לחצו על זמן כדי לשמוע.'] : ['', ''];
  return {
    lead: ['These notes were written by AI. Expect mistakes.', 'הדברים שלהלן נכתבו בידי בינה מלאכותית, וצפויות בהם טעויות.'],
    full: [
      `${rough[0]}They are a best effort, made from a computer transcript${poor[0]}, and are here in the hope that they help. Their only purpose is to make the shiur easier to listen to; the spoken shiur is the authority.${tap[0]}`,
      `${rough[1]}הם נכתבו כמיטב היכולת על פי תמלול ממוחשב${poor[1]}, ומובאים כאן בתקווה שיועילו. כל מטרתם להקל על ההאזנה לשיעור, והקובע הוא מה שנאמר בשיעור עצמו.${tap[1]}`,
    ],
    short: [
      `Written by AI; expect mistakes. ${rough[0]}The spoken shiur is the authority.`,
      `נכתב בידי בינה מלאכותית, וצפויות טעויות. ${rough[1]}הקובע הוא השיעור עצמו.`,
    ],
  };
}

/** Which languages the notes are missing, as a sentence; null when both are there. */
export function onlyIn(n: Pick<RecordingNotes, 'langs'>): Words | null {
  return n.langs.length !== 1 ? null : n.langs[0] === 'en' ? NOTES_WORDS.onlyEn : NOTES_WORDS.onlyHe;
}

/** Each moment in the section it starts in, or, when it starts between two, the one before. `loose` when there is no outline. */
export function placeMoments(n: Pick<RecordingNotes, 'outline' | 'moments'>): { inside: Map<NoteSection, NoteMoment[]>; loose: NoteMoment[] } {
  const inside = new Map<NoteSection, NoteMoment[]>();
  const loose: NoteMoment[] = [];
  for (const m of n.moments) {
    const o = n.outline.filter((x) => x.s <= m.s).pop() ?? n.outline[0];
    if (!o) loose.push(m);
    else inside.set(o, [...(inside.get(o) ?? []), m]);
  }
  return { inside, loose };
}

/** A longer outline is shown as closed groups. */
export const GROUP_OVER = 20;

/** The outline in one group with no heading, or, when long, by the classes the recording holds, else by its hours. */
export function groupOutline(n: Pick<RecordingNotes, 'outline' | 'sessions'>): { head: Words | null; list: NoteSection[] }[] {
  if (n.outline.length <= GROUP_OVER) return [{ head: null, list: n.outline }];
  const starts = n.sessions.length > 1 ? [...n.sessions].sort((a, b) => a - b) : null;
  const by = new Map<number, NoteSection[]>();
  for (const o of n.outline) {
    const k = starts ? Math.max(0, starts.filter((s) => s <= o.s + 1).length - 1) : Math.floor(o.s / 3600);
    by.set(k, [...(by.get(k) ?? []), o]);
  }
  return [...by].map(([k, list]) => ({ head: starts ? [`Class ${k + 1}`, `שיעור ${k + 1}`] : [`Hour ${k + 1}`, `שעה ${k + 1}`], list }));
}

/** The section heard at a second: the last that has started. */
export function sectionAt<T extends { s: number }>(outline: readonly T[], t: number): T | null {
  let on: T | null = null;
  for (const o of outline) if (o.s <= t + 0.5) on = o;
  return on;
}

/** "11 parts". */
export const partsOf = (n: number): Words => (n === 1 ? ['1 part', 'חלק אחד'] : [`${n} parts`, `${n} חלקים`]);

/**
 * A class in a title and one line: its own, or, when only part of it (`on`, seconds) is what the reader came for and that is less
 * than half of it (`length`), those of the part of its outline that is most in those seconds. Null when the notes don't have both.
 */
export function briefOf(n: Pick<RecordingNotes, 'title' | 'line' | 'outline'>, on?: { s: number; e: number }, length?: number | null): { title: TextPair; line: TextPair } | null {
  if (on && length && on.e - on.s < length / 2) {
    const inside = (o: NoteSection): number => Math.min(o.e, on.e) - Math.max(o.s, on.s);
    const part = [...n.outline].filter((o) => inside(o) > 0 && o.title && o.gist).sort((a, b) => inside(b) - inside(a))[0];
    return part?.gist ? { title: part.title, line: part.gist } : null;
  }
  return n.title && n.line ? { title: n.title, line: n.line } : null;
}
