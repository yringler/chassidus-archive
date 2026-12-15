/**
 * Chapters of a recording in the player (concept-interactive.md §7): a zichronos recording's
 * installments (`RecordingDetail.zichronos.installments`, each with `at_sec` and `end_sec`), and
 * where a zichronos piece sits in its full recording (`zichronos.piece_of`). Fields only: nothing
 * here reads a title.
 */
import type { RecordingDetail, ZichronosInstallment } from '@tlt/data/types';

/** The recording's chapters in order; empty when it has none. */
export function chaptersOf(d: Pick<RecordingDetail, 'zichronos'> | null | undefined): readonly ZichronosInstallment[] {
  return d?.zichronos?.installments ?? [];
}

/** The index of the chapter playing at second `t` (the last one starting at or before it), or -1 before the first. */
export function chapterAt(ch: readonly Pick<ZichronosInstallment, 'at_sec'>[], t: number): number {
  let k = -1;
  for (let i = 0; i < ch.length; i++) if (ch[i]!.at_sec <= t + 0.5) k = i;
  return k;
}

/** A piece's place in its full recording, when the data gives one (`piece_of` with `at_sec`). */
export function pieceStart(d: Pick<RecordingDetail, 'zichronos'> | null | undefined): { id: string; at: number; installment: number | null } | null {
  const p = d?.zichronos?.piece_of;
  return p && p.at_sec != null ? { id: p.id, at: p.at_sec, installment: p.installment } : null;
}
