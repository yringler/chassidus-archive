/**
 * Showing each recording once (data-layer.md#totals, #zichronos): the archive's `canonical()`
 * rule for a plain list of ordinals, for views that aggregate the index without the facet engine.
 */
import type { Ordinal, RecordingIndex } from '@tlt/data/types';

/**
 * The rows of `list` a list shows: not a cluster copy (`c`), not a duplicate (`dup`: a teacher-file
 * duplicate or a zichronos copy), and not a zichronos piece (`pc`) whose full recording `list` also
 * holds. Order is kept.
 */
export function listOnce(index: Pick<RecordingIndex, 'c' | 'dup' | 'pc'>, list: readonly Ordinal[]): Ordinal[] {
  const pc = index.pc;
  const has = pc ? new Set(list) : null;
  return list.filter((o) => {
    if (index.c[o] != null || index.dup?.[o]) return false;
    const full = pc?.[o];
    return full == null || !has!.has(full);
  });
}
