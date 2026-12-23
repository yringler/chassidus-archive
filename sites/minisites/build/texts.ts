/**
 * Where a class can be followed in the printed text of Tanya, for the rows of every collection (`RowData.f`). The page is on
 * the `tanya` site (`site:text`); its address comes from the ids of the part and the chapter, as in `aids.json`
 * (packages/data/src/aids.ts), and that site's build fails when it writes the page anywhere else (`writeIndex`).
 */
import type { Subject } from '@tlt/data/types';
import type { Model } from './data';

/** The site with the text pages, and its index of who is where (`FollowIndex`), which every collection and explore reads. */
const SITE = '/tanya';
export const FOLLOW_INDEX = `${SITE}/_/data/follow.json`;

/** `/tanya/likkutei-amarim/4/text/`, or null for a subject that is not a chapter of a part. */
export function textPage(model: Model, s: Subject): string | null {
  const part = s.parent === null ? undefined : model.subjects[s.parent]?.sid.split('/').pop();
  return part ? `${SITE}/${part.replace(/_/g, '-')}/${s.slug.split('/').pop() as string}/text/` : null;
}

const made = new WeakMap<Model, ReadonlyMap<number, string>>();

/** By ordinal: the page of the first chapter a class reads from. */
export function textPages(model: Model): ReadonlyMap<number, string> {
  const old = made.get(model);
  if (old) return old;
  const first = new Map<number, { at: number; page: string }>();
  for (const [sid, c] of model.follow ?? []) {
    const s = model.bySid.get(sid);
    const page = s ? textPage(model, s) : null;
    if (!page) continue;
    for (const k of c.classes) {
      const at = k.visits[0]?.s;
      if (at !== undefined && at < (first.get(k.o)?.at ?? Infinity)) first.set(k.o, { at, page });
    }
  }
  const out = new Map([...first].map(([o, x]) => [o, x.page]));
  made.set(model, out);
  return out;
}
