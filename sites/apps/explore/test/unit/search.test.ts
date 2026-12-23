/** What the search page makes of a result: filters whose counts are what choosing them shows. */
import { describe, expect, it } from 'vitest';
import type { ClassHit, EntryKind } from '@tlt/data/notes-search';
import { entityHref, narrow, type Facts, type Narrow } from '../../src/views/search/model';

const hits = (...kinds: EntryKind[]): ClassHit['hits'] => kinds.map((kind, i) => ({ i, kind, title: true }));
const all: ClassHit[] = [
  { id: 'a', hits: hits('part', 'story', 'story') },
  { id: 'b', hits: hits('ask', 'question') },
  { id: 'c', hits: hits('mashal') },
  { id: 'gone', hits: hits('part') },
];
const facts: Record<string, Facts> = { a: { sp: 1, l: 'en', se: 's' }, b: { sp: 2, l: 'he', se: null }, c: { sp: 1, l: 'he', se: 's' } };
const by = (x: Partial<Narrow> = {}): Narrow => ({ kind: null, sp: null, l: null, se: null, ...x });
const run = (x?: Partial<Narrow>) => narrow(all, by(x), (id) => facts[id] ?? null);

describe('narrowing a search', () => {
  it('leaves out a recording this build does not have', () => {
    expect([run().classes.map((c) => c.id), run().moments]).toEqual([['a', 'b', 'c'], 6]);
  });
  it('counts each choice as choosing it shows', () => {
    for (const base of [{}, { sp: 1 }, { kind: 'story' as const }, { l: 'he' as const }]) {
      const r = run(base);
      for (const c of r.kinds) expect(run({ ...base, kind: c.v })).toMatchObject({ moments: c.moments });
      for (const c of r.speakers) expect(run({ ...base, sp: c.v })).toMatchObject({ moments: c.moments });
      for (const c of r.langs) expect(run({ ...base, l: c.v })).toMatchObject({ moments: c.moments });
      for (const c of r.series) expect(run({ ...base, se: c.v }).classes).toHaveLength(c.classes);
    }
  });
  it('takes a question asked in class and one the class answers together', () => {
    expect(run({ kind: 'ask' }).classes).toEqual([all[1]]);
  });
  it('links a name to its page here', () => {
    const e = { he: null, en: 'x', n: [], path: '/x', r: 1 };
    const subject = (i: number) => [{ facet: 'work', slug: 'tanya' }, { facet: 'piece', slug: 'm/1' }, { facet: 'rebbe', slug: 'a b' }][i];
    expect(entityHref({ ...e, k: 'speaker', id: 7 }, subject)).toBe('/speakers/7');
    expect([0, 1, 2].map((id) => entityHref({ ...e, k: 'subject', id, facet: 'work' }, subject))).toEqual(['/seforim/tanya', '/voices/m/1', '/browse?rebbe=a%20b']);
  });
});
