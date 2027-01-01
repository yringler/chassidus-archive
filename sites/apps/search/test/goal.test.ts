import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import { entriesOf } from '@tlt/data/notes-search';
import type { RecordingIndex, RecordingNotes } from '@tlt/data/types';
import { handle, type Books, type Deps, type Env, type Written } from '../src/app';
import { numbered, type Catalog, type Finder } from '../src/catalog';
import { kept, vectorId } from '../src/embed';
import { CLASSES, keepTo, shortlist, suits, textsOf, wholeOf, type Hit } from '../src/goal';
import { Ledger } from '../src/ledger';

/** A recording: its language, `background`, length in minutes and the text it teaches. */
interface Rec { id: string; lang?: 'en' | 'he'; hard?: 0 | 1 | 2 | 3; min?: number; text?: number; whole?: number; torn?: true; rebbe?: true }

const SUBJECTS = [['work:tanya', null], ['sec:26', 0], ['sec:31', 0], ['sec:32', 0], ['piece:basi', null]] as const;
function catalog(recs: Rec[]): { c: Catalog; f: Finder } {
  const wholes: number[][] = [];
  recs.forEach((r, k) => { if (r.whole !== undefined) (wholes[r.whole] ??= []).push(k); });
  const c = {
    id: recs.map((r) => r.id), lang: recs.map((r) => r.lang ?? 'en'), seconds: recs.map((r) => (r.min ?? 40) * 60),
    hard: recs.map((r) => (r.hard === 0 ? null : [r.hard ?? 1, 1, 1, 2])), whole: recs.map((r) => r.whole ?? null), wholes,
    torn: recs.map((r) => (r.torn ? 1 : 0)), part: recs.map(() => null), about: recs.map((r) => (r.text === undefined ? [] : [r.text, ...(r.text < 4 ? [0] : [])])),
    subjects: SUBJECTS.map(([sid, up]) => ({ sid, name: [up === null ? null : sid, null], up, also: [] })),
  } as unknown as Catalog;
  const at = new Map(recs.map((r, k) => [r.id, k]));
  return { c, f: { c, at: (id: string) => at.get(id), rebbe: (k: number) => !!recs[k]!.rebbe } as unknown as Finder };
}

describe('the level', () => {
  it('is by what a class takes as known, and a class in parts is as hard as its hardest', () => {
    const { c } = catalog([{ id: 'a', hard: 1 }, { id: 'b', hard: 2 }, { id: 'c', hard: 3 }, { id: 'd', hard: 0 }]);
    expect(([1, 2, 3] as const).map((l) => [0, 1, 2].map((r) => suits(c, [r], l)))).toEqual([[true, false, false], [true, true, false], [false, true, true]]);
    expect(suits(c, [0, 2], 2)).toBe(false);
    expect(suits(c, [3], 2)).toBeNull();
  });
});

describe('a whole class', () => {
  const { f } = catalog([{ id: 'p1', whole: 0 }, { id: 'p2', whole: 0 }, { id: 'torn', torn: true }, { id: 'short', min: 3 }, { id: 'long', min: 400 }, { id: 'he', lang: 'he' }, { id: 'rebbe', rebbe: true }, { id: 'one' }]);
  const of = (row: number, done: string[] = []) => wholeOf(f, row, ['en'], new Set(done));
  it('is all of its parts, from whichever of them was found', () => {
    expect(of(1)).toEqual([0, 1]);
    expect(of(1, ['p1'])).toEqual([0, 1]);
    expect(of(1, ['p1', 'p2'])).toBeNull();
  });
  it('is one part, when the others are missing or make a course', () => {
    expect([of(2), of(7)]).toEqual([[2], [7]]);
    const course = catalog(Array.from({ length: 12 }, (_, k) => ({ id: `${k}`, whole: 0 })));
    expect(wholeOf(course.f, 4, ['en'], new Set())).toEqual([4]);
  });
  it('is not a few words, a day of them, another language or the Rebbe', () => expect([3, 4, 5, 6].map((r) => of(r))).toEqual([null, null, null, null]));
});

describe('the shortlist', () => {
  const hit = (row: number, score: number, over: Partial<Hit> = {}): Hit => ({ rows: [row], row, score, parts: [], on: false, ...over });
  it('knows a class by the chapter, not by the whole sefer', () => {
    const { c } = catalog([{ id: 'a', text: 1 }, { id: 'b', text: 4 }, { id: 'c' }]);
    expect([0, 1, 2].map((r) => [...textsOf(c, [r])])).toEqual([[1], [4], []]);
  });
  it('takes three classes at most on one chapter', () => {
    const { c } = catalog([1, 1, 1, 1, 2].map((text, k) => ({ id: `${k}`, text })));
    expect(shortlist(c, [0, 1, 2, 3, 4].map((r) => hit(r, 0.9 - r / 100)), ['en'], 2).map((h) => h.row)).toEqual([0, 1, 2, 4]);
  });
  it('gives each language its share', () => {
    const { c } = catalog([...Array.from({ length: 40 }, (_, k) => ({ id: `h${k}`, lang: 'he' as const })), { id: 'e' }]);
    const got = shortlist(c, c.id.map((_, r) => hit(r, 0.9 - r / 100)), ['en', 'he'], 2);
    expect(got).toHaveLength(30);
    expect(got.at(-1)!.row).toBe(40);
  });
  it('puts the day that was asked for first, and in depth the harder ones', () => {
    const { c } = catalog([{ id: 'a', hard: 2 }, { id: 'b', hard: 3 }, { id: 'c', hard: 2 }]);
    const hits = [hit(0, 0.8), hit(1, 0.79), hit(2, 0.5, { on: true })];
    expect(shortlist(c, hits, ['en'], 3).map((h) => h.row)).toEqual([2, 1, 0]);
  });
});

it('a goal has one class on a text, and eight at most', () => {
  const on = (...t: number[]) => ({ texts: new Set(t) });
  expect(keepTo([on(1, 2), on(2), on(3), on()])).toEqual([on(1, 2), on(3), on()]);
  expect(keepTo(Array.from({ length: 12 }, () => on()))).toHaveLength(CLASSES);
});

describe('classes in parts that no source lists', () => {
  type D = Parameters<typeof numbered>[1] extends Iterable<infer T> ? T : never;
  const d = (o: number, part_no: number | null, over: Partial<D> = {}): D => ({ o, speaker_id: 1, piece_sid: 'piece:x', section: [], part_no, series_id: null, ...over });
  const run = (details: D[], units: Parameters<typeof numbered>[2] = []) => {
    const n = Math.max(...details.map((x) => x.o)) + 1;
    const x = { n, c: Array(n).fill(null), p: details.map((y) => y.part_no) } as unknown as RecordingIndex;
    const r = numbered(x, details, units);
    return { wholes: r.wholes.map((w) => w.r), torn: [...r.torn] };
  };
  it('are found by their numbers, in order', () => expect(run([d(0, 2), d(1, 1), d(2, 3)])).toEqual({ wholes: [[1, 0, 2]], torn: [] }));
  it('are torn when one is missing or there twice', () => {
    expect(run([d(0, 1), d(1, 3)])).toEqual({ wholes: [], torn: [0, 1] });
    expect(run([d(0, 1), d(1, 1), d(2, 2)])).toEqual({ wholes: [], torn: [0, 1, 2] });
    expect(run([d(0, 2)])).toEqual({ wholes: [], torn: [0] });
  });
  it('are of one teacher, text and series, and a recording nobody numbered is a class', () => {
    expect(run([d(0, 1), d(1, 2, { speaker_id: 2 })]).wholes).toEqual([]);
    expect(run([d(0, null), d(1, null)])).toEqual({ wholes: [], torn: [] });
    expect(run([d(0, 1, { piece_sid: null }), d(1, 2, { piece_sid: null })])).toEqual({ wholes: [], torn: [] });
  });
  it('leave alone what a source lists as one class', () => expect(run([d(0, 1), d(1, 2)], [{ src: 'otzer', r: [0, 1] }])).toEqual({ wholes: [], torn: [] }));
});

const notes = (r: Rec): RecordingNotes => ({
  id: r.id, lang: r.lang ?? 'en', langs: ['en', 'he'], map: false, rough: false, made: null, sessions: [0], title: [`Title ${r.id}`, null], line: [`Line ${r.id}`, null], summary: [`Summary ${r.id}`, null],
  questions: [{ s: 1, q: ['Why?', null] }], outline: [{ s: 0, e: 400, kind: 'explanation', title: [`Part of ${r.id}`, null], gist: ['On joy', null] }] as unknown as RecordingNotes['outline'], moments: [],
});

/** The Worker with the real ledger. */
function setup(recs: Rec[], over: { written?: Written | string; env?: Partial<Env>; page?: number } = {}) {
  const db = new DatabaseSync(':memory:');
  const ledger = new Ledger({ exec: (q, ...a) => db.prepare(q).all(...(a as SQLInputValue[])) });
  const books = new Proxy({}, { get: (_, k) => async (...a: unknown[]) => (ledger[k as keyof Ledger] as (...a: unknown[]) => unknown).apply(ledger, a) }) as Books;
  const all = new Map(recs.map((r) => [r.id, notes(r)]));
  const write = vi.fn(async (_s: string, _u: string): Promise<Written> =>
    typeof over.written === 'object' ? over.written : { ok: true, text: over.written ?? '2, 1', usage: { input_tokens: 1000, output_tokens: 10 }, end: 'end_turn' });
  const waits: Promise<unknown>[] = [];
  const deps: Deps = {
    books, write, embed: async () => [1],
    file: async (url) => new Response(JSON.stringify(all.get(url.split('/').pop()!.replace('.json', '')))),
    cache: { get: async () => undefined, put: async () => {} },
    finder: async () => catalog(recs).f,
    texts: async () => { throw new Error('not here'); },
    luach: async () => ({ from: '2027-01-15', days: [], names: {}, about: {} }),
    taught: async () => [], waitUntil: (p) => { waits.push(p); }, now: () => Date.parse('2027-01-15T12:00:00Z'),
  };
  const query = vi.fn(async (_: number[], o: { filter?: { lang?: string | { $in: string[] }; rec?: { $in: string[] } | { $nin: string[] } } }) => {
    const not = o.filter?.rec && '$nin' in o.filter.rec ? o.filter.rec.$nin : [];
    return { matches: [...all.values()].filter((n) => n.lang === o.filter?.lang && !not.includes(n.id)).slice(0, over.page ?? 50).map((n, k) => ({ id: vectorId(n.id, 1, 0, 'x', n.lang), score: 0.9 - k / 100, metadata: kept(entriesOf(n)[1]!, n) })) };
  });
  const tellUs = vi.fn(async (_: { subject: string; text: string }) => {});
  const env: Env = {
    INDEX: { query }, RATE: { limit: async () => ({ success: true }) }, MCP_RATE: { limit: async () => ({ success: true }) }, MCP_SEARCHES_DAY: '1',
    TEXTS_BASE: '', SHARED_BASE: '', PLAYLIST_BASE: '', MCP_GUIDE: '', NOTES_BASE: 'https://x/notes/',
    ACCOUNTS: { whoIs: async (by) => ('authorization' in by ? { id: by.authorization, email: `${by.authorization}@example.org` } : null), tellUs },
    ANSWERS: 'on', MONTH_USD: '9', DAY_USD: '1', USER_DAY: '2', USER_MONTH: '30', OPENROUTER_API_KEY: 'k', ANTHROPIC_API_KEY: 'k', ...over.env,
  };
  type Told = { error?: string; topic: string; level: number; langs: string[]; items: { ids: string[]; line: string[]; seconds: number }[]; outside: number; key?: string; left?: { day: number } };
  const call = async (body: unknown, user: string | null = 'u') => {
    const r = await handle(new Request('https://s/v1/goals', { method: 'POST', body: JSON.stringify(body), ...(user ? { headers: { authorization: user } } : {}) }), env, deps);
    await Promise.all(waits);
    return { status: r.status, body: (await r.json()) as Told };
  };
  const make = (over: object = {}, user?: string | null) => call({ topic: 'Joy', level: 2, langs: ['en'], ...over }, user);
  return { call, make, write, query, tellUs };
}
const ids = (r: { body: { items: { ids: string[] }[] } }) => r.body.items.map((c) => c.ids);

describe('/v1/goals', () => {
  const some: Rec[] = [{ id: 'a1', whole: 0, text: 1 }, { id: 'a2', whole: 0, text: 1 }, { id: 'b', hard: 2 }, { id: 'hard', hard: 3 }, { id: 'unrated', hard: 0 }, { id: 'h', lang: 'he' }];

  it('gives whole classes at the level, in the order that was chosen', async () => {
    const { make, write } = setup(some);
    const r = await make({ topic: ' Joy ' });
    expect(r).toMatchObject({ status: 200, body: { topic: 'Joy', level: 2, langs: ['en'], outside: 1, left: { day: 1 } } });
    expect(r.body.items).toEqual([{ ids: ['b'], line: ['Line b', null], seconds: 2400 }, { ids: ['a1', 'a2'], name: ['sec:26', null], line: ['Line a1', null], seconds: 4800 }]);
    const read = write.mock.calls[0]![1];
    expect(read).toContain('80 min in 2 parts; background 1');
    for (const x of ['Line hard', 'Line unrated', 'Line h.']) expect(read).not.toContain(x);
  });
  it('looks in several languages', async () => {
    const { make, query } = setup(some, { written: '1,2,3' });
    const r = await make({ langs: ['he', 'en', 'xx'] });
    expect(r.body.langs).toHaveLength(2);
    expect(ids(r).flat().sort()).toEqual(['a1', 'a2', 'b', 'h']);
    expect(new Set(query.mock.calls.map((c) => c[1].filter!.lang))).toEqual(new Set(['en', 'he']));
  });
  it('looks further, past the classes it has seen', async () => {
    const { make, query } = setup(some, { page: 2 });
    expect(ids(await make())).toHaveLength(2);
    expect(query.mock.calls.map((c) => c[1].filter!.rec)).toEqual([undefined, { $nin: ['a1', 'a2'] }, { $nin: ['a1', 'a2', 'b', 'hard'] }]);
  });
  it('leaves out what was heard to the end', async () => {
    const { make } = setup(some, { written: '1' });
    expect(ids(await make({ done: ['a1', 'a2'] }))).toEqual([['b']]);
  });
  it('asks the model once for the same', async () => {
    const { make, write } = setup(some);
    const first = await make();
    const again = await make({ topic: 'joy' }, 'another');
    expect(ids(again)).toEqual(ids(first));
    expect(again.body.left).toBeUndefined();
    expect(write).toHaveBeenCalledTimes(1);
    await make({ level: 3 });
    expect(write).toHaveBeenCalledTimes(2);
  });
  it('says when there is nothing, without asking the model when nothing was found', async () => {
    const none = setup([{ id: 'hard', hard: 3 }]);
    expect((await none.make({ level: 1 })).body).toMatchObject({ items: [], outside: 1 });
    expect(none.write).not.toHaveBeenCalled();
    expect((await setup(some, { written: 'NONE' }).make()).body).toMatchObject({ items: [], outside: 1 });
  });
  it('refuses', async () => {
    const { make } = setup(some);
    expect(await make({}, null)).toMatchObject({ status: 401, body: { error: 'signin' } });
    for (const x of [{ topic: 'a' }, { level: 4 }, { level: undefined }, { langs: [] }]) expect(await make(x)).toMatchObject({ status: 400, body: { error: 'short' } });
    expect(await setup(some, { env: { ANSWERS: 'off' } }).make()).toMatchObject({ status: 503, body: { error: 'off' } });
    expect(await setup(some, { written: 'Sure! Here you go' }).make()).toMatchObject({ status: 503, body: { error: 'failed' } });
    const two = setup(some);
    for (const topic of ['one', 'two']) await two.make({ topic });
    expect(await two.make({ topic: 'three' })).toMatchObject({ status: 429, body: { error: 'user_day' } });
  });
  it('takes a report of a goal, and then chooses anew', async () => {
    const { make, call, write, tellUs } = setup(some);
    const { key } = (await make()).body;
    expect((await call({ report: key, topic: 'Joy' })).status).toBe(200);
    expect(tellUs.mock.calls[0]![0].subject).toBe('AI goal reported: Joy');
    expect(tellUs.mock.calls[0]![0].text).toContain('a1, a2');
    await call({ report: 'playlist:abc', topic: 'x' });
    expect(tellUs).toHaveBeenCalledTimes(1);
    await make();
    expect(write).toHaveBeenCalledTimes(2);
  });
});
