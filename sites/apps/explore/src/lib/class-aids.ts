/**
 * What the player offers beside a class (docs/ai-notes-ux.md A): AI notes, and the printed Tanya to follow in. Pure and
 * fields only: the recording's `transcript`, `work` and `zichronos`, the parts index of the notes, and the collections'
 * `follow.json`.
 */
import type { RecordingDetail, RecordingId } from '@tlt/data/types';
import { chaptersOf } from './chapters';

/**
 * The collections' `/tanya/_/data/follow.json`, as `FollowIndex` in minisites/framework/shared/follow.ts: text pages, and
 * for each recording `[from second, index in pages]`, in order of time.
 */
export interface FollowIndex {
  pages: string[];
  at: Record<RecordingId, [number, number][]>;
}

export const WORK_TANYA = 'work:tanya';

/**
 * The parts in the notes of a recording: null when it has none, or when the bar already lists its chapters (never both);
 * 0 while the parts index is on its way, so that the line's place is known from the row alone.
 */
export function partsIn(d: Pick<RecordingDetail, 'id' | 'transcript' | 'zichronos'> | null, parts: Readonly<Record<RecordingId, number>> | null): number | null {
  return d?.transcript && !chaptersOf(d).length ? (parts?.[d.id] ?? 0) : null;
}

/** On Tanya, so worth asking the collections whether its text can be followed. */
export const onTanya = (d: Pick<RecordingDetail, 'work'> | null): boolean => !!d?.work.includes(WORK_TANYA);

/** Seconds the link's `t` moves by: it follows the class without a new address four times a second. */
const T_STEP = 10;

/** The text page of the chapter the class is in at `t` (before its first place, the one it comes to first), at that second. */
export function followHref(f: FollowIndex | null, id: RecordingId, t: number, origin: string): string | null {
  const at = f?.at[id];
  const place = at?.filter(([s]) => s <= t).pop() ?? at?.[0];
  const page = place && f?.pages[place[1]];
  return page ? `${origin}${page}?with=${encodeURIComponent(id)}&t=${Math.floor(t / T_STEP) * T_STEP}` : null;
}
