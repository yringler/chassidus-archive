/**
 * The Continue shelf (concept-interactive.md, Queue and Continue): every class or series the
 * user has started and not finished, with progress and the next unfinished part, most
 * recently listened first. Pure: listening state comes in as functions over recording ids
 * (`tlt:pos:<id>`, `tlt:done:<id>` through the player's position store, and the `tlt:recent`
 * list kept by the player).
 *
 * A part counts as finished when it or its canonical recording (a tier-A copy) is marked
 * done, so a series heard partly on each site still adds up.
 */
import type { Ordinal, RecordingId, RecordingIndex, Series, SeriesId, Unit, UnitId } from '@tlt/data/types';

export interface Listening {
  /** Ids most recently played first. */
  recent: readonly RecordingId[];
  isDone: (id: RecordingId) => boolean;
  /** Saved position in seconds (0 when none). */
  position: (id: RecordingId) => number;
}

export interface ContinueItem {
  kind: 'unit' | 'series';
  /** `uid` or series id. */
  id: UnitId | SeriesId;
  title: string;
  /** Members in order. */
  members: readonly Ordinal[];
  done: number;
  total: number;
  /** The next unfinished member after the last one listened to (or the first unfinished). */
  next: Ordinal;
  /** Saved position of `next`, seconds. */
  at: number;
  /** The member most recently listened to. */
  last: Ordinal;
}

export interface ContinueContext {
  index: RecordingIndex;
  byId: (id: RecordingId) => Ordinal | undefined;
  unit: (uid: UnitId) => Unit | undefined;
  series: (id: SeriesId) => Series | undefined;
}

export function continueItems(ctx: ContinueContext, l: Listening, max = 12): ContinueItem[] {
  const { index } = ctx;
  const out: ContinueItem[] = [];
  const seen = new Set<string>();
  const finished = (o: Ordinal) => l.isDone(index.id[o]!) || (index.c[o] != null && l.isDone(index.id[index.c[o]!]!));
  for (const id of l.recent) {
    const o = ctx.byId(id);
    if (o === undefined) continue;
    const groups: { kind: 'unit' | 'series'; id: UnitId | SeriesId; title: string; r: readonly Ordinal[] }[] = [];
    const uid = index.u[o];
    const u = uid != null ? ctx.unit(uid) : undefined;
    if (u) groups.push({ kind: 'unit', id: u.uid, title: u.title, r: u.r });
    const sid = index.se[o];
    const s = sid != null ? ctx.series(sid) : undefined;
    if (s && s.r.length > 1) groups.push({ kind: 'series', id: s.id, title: s.label_parts.at(-1) ?? s.label, r: s.r });
    // A class inside a series shows once, as the class.
    const g = groups[0];
    if (!g) continue;
    const key = `${g.kind}:${g.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (g.r.length < 2) continue;
    const done = g.r.filter(finished).length;
    if (done === g.r.length) continue;
    const pos = g.r.indexOf(o);
    const rest = [...g.r.slice(pos), ...g.r.slice(0, pos)];
    // The one just listened to, if unfinished, else the next unfinished in order.
    const next = rest.find((x) => !finished(x)) ?? g.r[0]!;
    out.push({ kind: g.kind, id: g.id, title: g.title, members: g.r, done, total: g.r.length, next, at: l.position(index.id[next]!), last: o });
    if (out.length >= max) break;
  }
  return out;
}
