/**
 * Class notes, the part every site shares (docs/transcript-features.md): the words the interface uses for them, and how
 * an outline is arranged. No markup and no DOM: the archive prints notes at build time, explore and the mini-sites draw
 * them in the browser. Pairs are [en, he], as `TextPair` in `@tlt/data/types`.
 */
import type { MomentKind, NoteMoment, NoteSection, RecordingNotes } from '@tlt/data/types';

export type Words = readonly [string, string];

export const MOMENT_KIND: Record<MomentKind, Words> = {
  story: ['Story', 'סיפור'], mashal: ['Mashal', 'משל'], example: ['Example', 'דוגמה'], question: ['Question', 'שאלה'], definition: ['Definition', 'הגדרה'],
  vort: ['Vort', 'ווארט'], custom: ['Custom', 'מנהג'], practical: ['To do', 'למעשה'], textual_note: ['On the wording', 'הערה בנוסח'],
};

export const NOTES_WORDS = {
  /** The line that goes with every text a computer wrote. */
  made: ['Written by computer from the recording. Tap a time to hear it.', 'נכתב על ידי מחשב מתוך ההקלטה. אפשר ללחוץ על זמן כדי לשמוע.'],
  onlyEn: ['In English only for now.', 'באנגלית בלבד לעת עתה.'],
  onlyHe: ['In Hebrew only for now.', 'בעברית בלבד לעת עתה.'],
  wrong: ['Something wrong?', 'מצאתם טעות?'],
  outline: ['Outline', 'תוכן השיעור'],
  map: ['Map of the recording', 'מפת ההקלטה'],
  inside: ['In this class', 'בשיעור זה'],
  answer: ['Answer', 'תשובה'],
  teaches: ['The lesson', 'ההוראה'],
  nimshal: ['It stands for', 'הנמשל'],
  playFrom: ['Play from', 'השמעה מ'],
} as const satisfies Record<string, Words>;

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
