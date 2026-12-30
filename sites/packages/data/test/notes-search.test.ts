/** Search inside classes: what the index is built from, and what a search finds. The texts here are invented. */
import { describe, expect, it, vi } from 'vitest';
import { NotesSearch, blend, buildNotesSearch, entriesOf, searchWords, sortClasses } from '../src/notes-search';
import type { NoteMoment, RecordingNotes, TextPair } from '../src/types';

const moment = (s: number, title: TextPair, alone: boolean): NoteMoment =>
  ({ s, e: s + 9, kind: 'mashal', title, gist: null, teaches: ['A pot of soup', null], answer: null, extent: null, basis: null, alone, hedged: false });
const notes = (id: string, x: Partial<RecordingNotes>): RecordingNotes =>
  ({ id, lang: 'en', langs: ['en', 'he'], map: false, rough: false, made: '2026-12-23', sessions: [], title: null, line: null, summary: null, questions: [], outline: [], moments: [], ...x });
const part = (s: number, title: TextPair, gist: TextPair | null = null) => ({ s, e: s + 60, kind: 'explanation' as const, title, gist });

const lamp = notes('lamp', {
  questions: [{ s: 5, q: ['Why is a lamp lit?', 'למה מדליקים נר?'] }],
  outline: [part(0, ['The wick', 'הפתילה']), part(60, ['The oil', 'השמן'], ['Olives and lamps', 'זיתים'])],
  moments: [moment(70, ['A broken jug', 'כד שבור'], false), moment(80, ['A clean jug', 'כד נקי'], true)],
});
const short = notes('short', { title: ['A lamp in the window', 'נר בחלון'], summary: ['About a wick', 'על פתילה'] });

const open = (all: RecordingNotes[]) => {
  const { index, shards } = buildNotesSearch('b', all);
  const asked: string[] = [];
  const files: Record<string, unknown> = { 'index.json': index, ...Object.fromEntries(shards.map((s, i) => [`${i}.json`, s])) };
  return { index, asked, search: new NotesSearch(<T,>(f: string) => { asked.push(f); return f in files ? Promise.resolve(JSON.parse(JSON.stringify(files[f])) as T) : Promise.reject(new Error(f)); }) };
};

describe('search inside classes', () => {
  it('lists the entries of a class, and puts a moment that needs its place with its part', () => {
    expect(entriesOf(lamp).map((e) => [e.kind, e.s])).toEqual([['ask', 5], ['mashal', 80], ['part', 0], ['part', 60]]);
    expect(entriesOf(lamp)[3]!.more.map((t) => t[0])).toEqual(['A broken jug', 'A pot of soup']);
    expect(entriesOf(short).map((e) => e.kind)).toEqual(['class']);
  });

  it('finds an entry by all of the words, in either language, titles first', async () => {
    const { search } = open([lamp, short]);
    const ids = async (q: string) => (await search.find(q)).classes.map((c) => [c.id, c.hits.map((h) => h.i)]);
    expect(await ids('oil olives')).toEqual([['lamp', [3]]]);
    expect(await ids('jug broken')).toEqual([['lamp', [3]]]);
    expect(await ids('what is the oil')).toEqual(await ids('oil'));      // little words are passed over
    expect(await ids('window xylophone')).toEqual([['short', [0]]]);
    expect((await search.find('lamp')).total).toBe(3);                    // "lamps" too
    expect((await search.find('lamp')).classes.find((c) => c.id === 'lamp')!.hits).toEqual([{ i: 0, kind: 'ask', title: true }, { i: 3, kind: 'part', title: false }]);
    expect(await ids('שמן')).toEqual([]);                                  // "השמן" only: the bare word stands nowhere
    expect(await ids('פתילה')).toEqual([['lamp', [2]], ['short', [0]]]);   // "הפתילה" too
    expect((await search.find('a')).words).toEqual([]);
  });

  it('gives what has the most of the words when nothing has them all, a rare word first', async () => {
    const { search } = open([lamp, short]);
    const r = await search.find('lamp jug window');
    expect(r.partial).toBe(true);
    expect(r.classes.map((c) => c.id)).toEqual(['short']);                 // the others have too little of it
    expect((await search.find('oil window')).classes.map((c) => c.id).sort()).toEqual(['lamp', 'short']);
    expect(r.total).toBe(r.classes.reduce((a, c) => a + c.hits.length, 0));
    expect((await search.find('oil olives')).partial).toBe(false);
    expect((await search.find('xylophone zebra'))).toMatchObject({ classes: [], total: 0 });
  });

  it('gives the same as reading every entry, over many shards, and passes over common words', async () => {
    const w = (i: number) => `w${(i * 7919) % 6007}x`;
    const all = Array.from({ length: 900 }, (_, r) =>
      notes(`r${r}`, { outline: Array.from({ length: 5 }, (_, k) => part(k, [`everywhere ${w(r * 5 + k)}`, null], [Array.from({ length: 12 }, (_, j) => w((r * 5 + k) * 13 + j * 31)).join(' '), null])) }));
    const { index, search, asked } = open(all);
    expect(index.first.length).toBeGreaterThan(1);
    expect(index.common).toEqual(['everywhere']);
    for (const q of [w(3), `${w(12)} everywhere`, `${w(0)} ${w(31)}`]) {
      const words = searchWords(q).filter((x) => x !== 'everywhere');
      const want = all.flatMap((n) => entriesOf(n).flatMap((e, i) => {
        const text = searchWords(`${e.title[0]} ${e.gist?.[0]}`);
        return words.every((x) => text.some((t) => (x.length >= 4 ? t.startsWith(x) : t === x))) ? [`${n.id}:${i}`] : [];
      }));
      const got = await search.find(q);
      expect(got.classes.flatMap((c) => c.hits.map((h) => `${c.id}:${h.i}`)).sort()).toEqual(want.sort());
      expect(got.total).toBe(want.length);
    }
    expect(asked.length).toBeLessThanOrEqual(1 + index.first.length);
  });

  describe('blend', () => {
    const n = new Map([['a', 9], ['b', 9], ['c', 2]]);
    const hit = (i: number, title = false, score?: number) => ({ i, kind: 'part' as const, title, ...(score === undefined ? {} : { score }) });
    const found = (classes: { id: string; hits: ReturnType<typeof hit>[] }[], partial = false) =>
      ({ words: ['x'], common: [], partial, meaning: false, classes, total: classes.reduce((a, c) => a + c.hits.length, 0), covered: 3 });
    const list = (f: { classes: { id: string; hits: { i: number }[] }[] }) => f.classes.map((c) => [c.id, c.hits.map((h) => h.i)]);

    it('puts what is near in meaning first, words deciding among them, and keeps the rest that has all the words', () => {
      const r = blend(found([{ id: 'c', hits: [hit(0, true)] }, { id: 'b', hits: [hit(4)] }]), [{ id: 'a', i: 1 }, { id: 'b', i: 4 }, { id: 'a', i: 7 }], n);
      expect(list(r)).toEqual([['b', [4]], ['a', [1, 7]], ['c', [0]]]);
      expect(r).toMatchObject({ meaning: true, partial: false, total: 4 });
    });
    it('takes no more of those with only some of the words than there are near in meaning', () => {
      const r = blend(found([{ id: 'c', hits: [hit(0, false, 5)] }, { id: 'b', hits: [hit(4, false, 3)] }], true), [{ id: 'a', i: 1 }], n);
      expect(list(r)).toEqual([['a', [1]], ['c', [0]]]);
    });
    it('leaves the words as they are when nothing is near, or only what these notes do not have', () => {
      const f = found([{ id: 'c', hits: [hit(0)] }]);
      expect(blend(f, [], n)).toBe(f);
      expect(blend(f, [{ id: 'c', i: 2 }, { id: 'gone', i: 0 }], n)).toBe(f);
    });
  });

  it('searches by words when meaning can not be had, or is not wanted', async () => {
    const files = buildNotesSearch('b', [lamp, short]);
    const s = new NotesSearch(<T,>(f: string) => Promise.resolve((f === 'index.json' ? files.index : files.shards[parseInt(f)]) as T), 'https://near.example');
    const asked = vi.spyOn(globalThis, 'fetch');
    try {
      asked.mockImplementation(async () => new Response(JSON.stringify({ hits: [{ id: 'short', i: 0 }] })));
      expect((await s.find('oil olives')).classes.map((c) => c.id)).toEqual(['short', 'lamp']);
      expect((await s.find('"oil olives"')).meaning).toBe(false);
      expect(asked).toHaveBeenCalledTimes(1);
      asked.mockImplementation(async () => new Response('{}', { status: 503 }));
      expect((await s.find('oil olives')).classes.map((c) => c.id)).toEqual(['lamp']);
      asked.mockRejectedValue(new Error('offline'));
      expect((await s.find('oil olives')).meaning).toBe(false);
    } finally {
      asked.mockRestore();
    }
  });

  it('orders classes by what was found by title, then by how much', () => {
    const h = (title: boolean, i = 0) => ({ i, kind: 'part' as const, title });
    expect(sortClasses([{ id: 'many', hits: [h(false), h(false, 1), h(false, 2)] }, { id: 'title', hits: [h(true)] }, { id: 'two', hits: [h(true), h(true, 1)] }]).map((c) => c.id)).toEqual(['two', 'title', 'many']);
  });
});
