/**
 * What the player offers beside a class (docs/ai-notes-ux.md A): AI notes, and the printed text to follow in. Pure and
 * fields only: the recording's `transcript`, `work` and `zichronos`, the parts index of the notes, and the collections'
 * `follow.json`.
 */
import type { RecordingDetail, RecordingId } from '@tlt/data/types';
import { chaptersOf } from './chapters';

/**
 * The collections' `/_shared/follow.json`, as `FollowIndex` in minisites/framework/shared/follow.ts: text pages, and
 * for each recording `[from second, index in pages]`, in order of time.
 */
export interface FollowIndex {
  pages: string[];
  at: Record<RecordingId, [number, number][]>;
}

/** The works whose text is there (`BOOKS`, packages/data/src/follow.ts). */
const WITH_TEXT: readonly string[] = ['work:tanya', 'work:torah_or', 'work:likkutei_torah', 'work:derech_mitzvosecha', 'work:rambam', 'work:tehillim', 'work:derech_chaim', 'work:shaar_hayichud_mitteler'];

/**
 * The parts in the notes of a recording: null when it has none, or when the bar already lists its chapters (never both);
 * 0 while the parts index is on its way, so that the line's place is known from the row alone.
 */
export function partsIn(d: Pick<RecordingDetail, 'id' | 'transcript' | 'zichronos'> | null, parts: Readonly<Record<RecordingId, number>> | null): number | null {
  return d?.transcript && !chaptersOf(d).length ? (parts?.[d.id] ?? 0) : null;
}

/** On a work with a text, so worth asking the collections whether the class can be followed. */
export const onText = (d: Pick<RecordingDetail, 'work'> | null): boolean => !!d?.work.some((w) => WITH_TEXT.includes(w));

/** Seconds the link's `t` moves by: it follows the class without a new address four times a second. */
const T_STEP = 10;

/** The text page of the chapter the class is in at `t` (before its first place, the one it comes to first), at that second. */
export function followHref(f: FollowIndex | null, id: RecordingId, t: number, origin: string): string | null {
  const at = f?.at[id];
  const place = at?.filter(([s]) => s <= t).pop() ?? at?.[0];
  const page = place && f?.pages[place[1]];
  return page ? `${origin}${page}?with=${encodeURIComponent(id)}&t=${Math.floor(t / T_STEP) * T_STEP}` : null;
}
