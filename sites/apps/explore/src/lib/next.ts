/**
 * "What comes next" (concept-interactive.md, Queue and Continue): in order, the next part of
 * the same class; the next recording of the series (`series.json` `r` order, which follows the
 * series' `order`: by section, or by `part_no`); the next section of the same work by the same speaker; otherwise nothing (the
 * series is complete). Pure functions over the loaded files, so they are unit-tested in Node.
 */
import type { Ordinal, RecordingIndex, Series, SeriesId, Subject, SubjectIndex, Unit, UnitId } from '@tlt/data/types';

export interface NextContext {
  index: RecordingIndex;
  unit: (uid: UnitId) => Unit | undefined;
  series: (id: SeriesId) => Series | undefined;
  /** `subjects.json`; without it the section step is skipped. */
  subjects?: readonly Subject[] | null;
}

export type NextReason = 'class' | 'series' | 'section';

export interface NextStep {
  o: Ordinal;
  why: NextReason;
}

function after(list: readonly Ordinal[], o: Ordinal): Ordinal | null {
  const i = list.indexOf(o);
  return i >= 0 && i + 1 < list.length ? list[i + 1]! : null;
}

/** The recording after `o`, and why; null when the class, series and section run out. */
export function nextAfter(ctx: NextContext, o: Ordinal): NextStep | null {
  const { index } = ctx;
  const uid = index.u[o];
  if (uid != null) {
    const u = ctx.unit(uid);
    const n = u ? after(u.r, o) : null;
    if (n !== null) return { o: n, why: 'class' };
  }
  const sid = index.se[o];
  if (sid != null) {
    const s = ctx.series(sid);
    const n = s ? after(s.r, o) : null;
    if (n !== null) return { o: n, why: 'series' };
  }
  const n = nextSection(ctx, o);
  return n === null ? null : { o: n, why: 'section' };
}

/**
 * The first recording, by the same speaker, of the section that follows one of `o`'s sections among
 * its siblings (`ord` + 1 under the same parent). Canonical rows only; the lowest part number,
 * then the lowest ordinal.
 */
export function nextSection(ctx: NextContext, o: Ordinal): Ordinal | null {
  const { index, subjects } = ctx;
  const sp = index.sp[o];
  if (!subjects || sp == null) return null;
  // The row's sections in subject order; the first one whose next sibling this speaker teaches.
  for (const i of index.f[o] ?? []) {
    const sec = subjects[i];
    if (sec?.facet !== 'section') continue;
    const sib = subjects.find((s) => s.facet === 'section' && s.parent === sec.parent && s.ord === sec.ord + 1);
    const r = sib ? firstBy(index, sib.i, sp, o) : null;
    if (r !== null) return r;
  }
  return null;
}

function firstBy(index: RecordingIndex, subject: SubjectIndex, sp: number, not: Ordinal): Ordinal | null {
  let best: Ordinal | null = null;
  let bestPart = Infinity;
  for (let r = 0; r < index.n; r++) {
    if (r === not || index.sp[r] !== sp || index.c[r] != null || index.dup?.[r]) continue;
    if (!(index.f[r] ?? []).includes(subject)) continue;
    const p = index.p[r] ?? Infinity;
    if (best === null || p < bestPart) {
      best = r;
      bestPart = p;
    }
  }
  return best;
}
