/**
 * Where a class can be followed in a printed text, for the rows of every collection (`RowData.f`) and for the player here and in
 * explore. The pages are the `site:text` modules of the sites that have a book (`tanya`, `likkutei-torah`); their addresses are
 * the data's (`FollowChapter.page`).
 */
import type { RecordingDetail } from '@tlt/data/types';
import type { FollowIndex } from '../framework/shared/follow';
import type { Model } from './data';

/** The index of who is where, over all the books. */
export const FOLLOW_INDEX = '/_shared/follow.json';

const made = new WeakMap<Model, ReadonlyMap<number, string>>();

/** By ordinal: the page of the first chapter a class reads from; of a class with no place, the chapter it is filed under. */
export function textPages(model: Model): ReadonlyMap<number, string> {
  const old = made.get(model);
  if (old) return old;
  const first = new Map<number, { at: number; page: string }>();
  for (const c of model.follow?.values() ?? []) {
    if (!c.page) continue;
    for (const k of c.classes) {
      const at = k.visits[0]?.s;
      if (at !== undefined && at < (first.get(k.o)?.at ?? Infinity)) first.set(k.o, { at, page: c.page });
    }
  }
  for (const c of model.follow?.values() ?? []) if (c.page && c.classes.length) for (const o of c.unmarked ?? []) if (!first.has(o)) first.set(o, { at: 0, page: c.page });
  const out = new Map([...first].map(([o, x]) => [o, x.page]));
  made.set(model, out);
  return out;
}

/** Every recording's chapters in order of time. */
export function followIndex(model: Model): FollowIndex {
  const pages: string[] = [];
  const at: FollowIndex['at'] = {};
  for (const c of model.follow?.values() ?? []) {
    if (!c.page || !c.classes.length) continue;
    const n = pages.push(c.page) - 1;
    for (const k of c.classes) {
      // where he enters this chapter: the first visit, and each first visit after he was elsewhere
      let left = -1;
      const l = (at[(model.rows[k.o] as RecordingDetail).id] ??= []);
      k.visits.forEach((v, i) => {
        const away = k.away.filter(([s]) => s < v.s).length;
        if (i === 0 || away !== left) l.push([v.s, n]);
        left = away;
      });
    }
  }
  // A class with no place anywhere: its chapter, from the start.
  for (const c of model.follow?.values() ?? []) {
    const n = c.page ? pages.indexOf(c.page) : -1;
    if (n >= 0) for (const o of c.unmarked ?? []) at[(model.rows[o] as RecordingDetail).id] ??= [[0, n]];
  }
  for (const l of Object.values(at)) l.sort((a, b) => a[0] - b[0]);
  return { pages, at };
}
