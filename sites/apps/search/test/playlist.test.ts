import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import { entriesOf } from '@tlt/data/notes-search';
import type { RecordingNotes } from '@tlt/data/types';
import { handle, type Books, type Deps, type Env, type Written } from '../src/app';
import type { Finder } from '../src/catalog';
import { kept, vectorId } from '../src/embed';
import { Ledger } from '../src/ledger';
import { chosen, keyOf, more, next, partOf, type Pool } from '../src/playlist';

type Row = { s: number; e: number; kind?: string; gist?: boolean };
const notes = (id: string, lang: 'en' | 'he', rows: Row[], over: Partial<RecordingNotes> = {}): RecordingNotes => ({
  id, lang, langs: ['en', 'he'], map: false, rough: false, made: null, sessions: [0], title: null, line: null, summary: null,
  questions: [{ s: 1, q: ['Why?', null] }],
  outline: rows.map((r, k) => ({ s: r.s, e: r.e, kind: r.kind ?? 'explanation', title: [`${id} ${k}`, null], gist: r.gist === false ? null : [`On joy ${id} ${k}`, null] })) as RecordingNotes['outline'],
  moments: [], ...over,
});
const span = (n: RecordingNotes, i: number) => { const p = partOf(n, i)?.part; return p && [p.s, p.e]; };

describe('a part', () => {
  it('is played with a little around it, but not into one whose words are held back', () => {
    const n = notes('a', 'en', [{ s: 2, e: 100 }, { s: 100, e: 200 }, { s: 200, e: 300, gist: false }, { s: 300, e: 400 }]);
    expect(span(n, 1)).toEqual([0, 105]);
    expect(span(n, 2)).toEqual([95, 200]);
    expect(partOf(n, 3)).toBeNull();
    expect(span(n, 4)).toEqual([300, 405]);
    expect([partOf(n, 0), partOf(n, 5)]).toEqual([null, null]);
  });
  it('is left out when it is short, as long as a class, not teaching, or from a poor transcript', () => {
    const n = notes('a', 'en', [{ s: 0, e: 40 }, { s: 40, e: 1000 }, { s: 1000, e: 1100, kind: 'logistics' }]);
    expect([1, 2, 3].map((i) => partOf(n, i))).toEqual([null, null, null]);
    expect(partOf(notes('a', 'en', [{ s: 0, e: 100 }], { rough: true }), 1)).toBeNull();
  });
});

it('reads only the numbers it asked for', () => {
  expect(chosen('3, 1, 3, 9', 4)).toEqual([2, 0]);
  expect(chosen('[2], [1].', 4)).toEqual([1, 0]);
  expect(chosen('NONE', 4)).toEqual([]);
  expect(chosen('REFUSE', 4)).toBe('topic');
  expect(chosen('HELP', 4)).toBe('help');
  expect(chosen('I would keep 3 and 1', 4)).toBeNull();
  expect(chosen('', 4)).toBeNull();
});

describe('cutting playlists', () => {
  const pool = (rows: [id: string, by: number | null, seconds: number][]): Pool => ({ parts: rows.map(([id, by, d], k) => ({ id, i: k, s: 0, e: d, title: [id, null], lang: 'en', by })) });
  const ids = (p: Pool, not = new Set<string>()) => next(p, not).map((x) => x.id);

  it('takes one part of a class and two of a teacher, and stops at about half an hour', () => {
    const p = pool([['a', 1, 300], ['a', 1, 300], ['b', 1, 300], ['c', 1, 300], ['d', 2, 300], ['e', 3, 300], ['f', 4, 300], ['g', 5, 300], ['h', 6, 300]]);
    expect(ids(p)).toEqual(['a', 'b', 'd', 'e', 'f', 'g']);
    expect(next(p, new Set())[0]).not.toHaveProperty('by');
  });
  it('gives more of a teacher rather than very little', () => {
    expect(ids(pool([['a', 1, 200], ['b', 1, 200], ['c', 1, 200], ['c', 1, 200]]))).toEqual(['a', 'b', 'c']);
  });
  it('never repeats, and counts how many more there are', () => {
    const p = pool(Array.from({ length: 15 }, (_, k) => [`r${k}`, k, 300]));
    const first = new Set(next(p, new Set()).map(keyOf));
    expect(first.size).toBe(6);
    expect(more(p, new Set())).toBe(3);
    expect(more(p, first)).toBe(2);
    expect(next(p, first).some((x) => first.has(keyOf(x)))).toBe(false);
    expect(more(p, new Set(p.parts.map(keyOf)))).toBe(0);
  });
});

/** The Worker with the real ledger. Eight classes in English and one in Hebrew, each by a teacher of its own. */
function setup(over: { written?: Written | string; env?: Partial<Env>; classes?: RecordingNotes[] } = {}) {
  const db = new DatabaseSync(':memory:');
  const ledger = new Ledger({ exec: (q, ...a) => db.prepare(q).all(...(a as SQLInputValue[])) });
  const books = new Proxy({}, { get: (_, k) => async (...a: unknown[]) => (ledger[k as keyof Ledger] as (...a: unknown[]) => unknown).apply(ledger, a) }) as Books;
  const all = new Map([...Array.from({ length: 8 }, (_, k) => notes(`e${k}`, 'en', [{ s: 0, e: 400 }])), notes('h0', 'he', [{ s: 0, e: 400 }]), ...(over.classes ?? [])].map((n) => [n.id, n]));
  const rows = [...all.keys(), 'rebbe'];
  const write = vi.fn(async (_s: string, _u: string): Promise<Written> =>
    typeof over.written === 'object' ? over.written : { ok: true, text: over.written ?? '1,2,3,4,5,6,7,8,9', usage: { input_tokens: 1000, output_tokens: 100 }, end: 'end_turn' });
  const deps: Deps = {
    books, write,
    embed: async () => [1],
    file: async (url) => new Response(JSON.stringify(all.get(url.split('/').pop()!.replace('.json', '')))),
    cache: { get: async () => undefined, put: async () => {} },
    finder: async () => ({ at: (id: string) => (rows.includes(id) ? rows.indexOf(id) : undefined), rebbe: (r: number) => rows[r] === 'rebbe', c: { speaker: rows.map((_, k) => k) } }) as unknown as Finder,
    texts: async () => { throw new Error('not here'); },
    // Two weeks from the day it is: Bo, then Beshalach, on which there are two classes.
    luach: async () => ({ from: '2027-01-15', days: Array.from({ length: 14 }, (_, k) => ({ cal: '', parsha: [k < 2 ? 'parsha:bo' : 'parsha:beshalach'] })), names: { 'parsha:bo': ['Bo', 'בא'], 'parsha:beshalach': ['Beshalach', 'בשלח'] }, about: { 'parsha:beshalach': ['e7', 'h0'] } }),
    taught: async () => [],
    waitUntil: () => {},
    now: () => Date.parse('2027-01-15T12:00:00Z'),
  };
  const query = vi.fn(async (_: number[], o: { filter?: { lang?: string | { $in: string[] }; rec?: { $in: string[] } | { $nin: string[] } } }) => ({
    matches: [...all.values()].filter((n) => n.lang === o.filter?.lang && (!o.filter.rec || ('$in' in o.filter.rec ? o.filter.rec.$in.includes(n.id) : !o.filter.rec.$nin.includes(n.id)))).map((n, k) => ({ id: vectorId(n.id, 1, 0, 'x', n.lang), score: 0.9 - k / 100, metadata: kept(entriesOf(n)[1]!, n) })),
  }));
  const tellUs = vi.fn(async (_: { subject: string; text: string }) => {});
  const env: Env = {
    INDEX: { query }, RATE: { limit: async () => ({ success: true }) }, MCP_RATE: { limit: async () => ({ success: true }) }, MCP_SEARCHES_DAY: '1',
    TEXTS_BASE: '', SHARED_BASE: 'https://x/a/', PLAYLIST_BASE: 'https://x/p/', MCP_GUIDE: '', NOTES_BASE: 'https://x/notes/',
    ACCOUNTS: { whoIs: async (by) => ('authorization' in by ? { id: by.authorization, email: `${by.authorization}@example.org` } : null), tellUs },
    ANSWERS: 'on', MONTH_USD: '9', DAY_USD: '1', USER_DAY: '2', USER_MONTH: '30', OPENROUTER_API_KEY: 'k', ANTHROPIC_API_KEY: 'k', ...over.env,
  };
  type Told = { id: number; topic: string; langs: string[]; more: number | null; playlists: { id: number; n: number; link: string | null; parts: { id: string; i: number }[] }[] };
  const call = async (method: string, path: string, body?: unknown, user: string | null = 'u') => {
    const r = await handle(new Request(`https://s/v1/${path}`, { method, ...(user ? { headers: { authorization: user } } : {}), ...(body ? { body: JSON.stringify(body) } : {}) }), env, deps);
    return { status: r.status, headers: r.headers, body: (await r.json()) as { error?: string; id?: number | null; left?: { day: number }; topic?: Told | null; topics?: Told[]; link?: string; parts?: unknown[] } };
  };
  const make = (topic: string, langs = ['en'], more: object = {}, user: string | null = 'u') => call('POST', 'playlists', { topic, langs, ...more }, user);
  const mine = async (user = 'u') => (await call('GET', 'playlists', undefined, user)).body.topics!;
  return { call, make, mine, write, query, tellUs, ledger, env };
}
const partsOf = (r: { body: { topic?: { playlists: { parts: { id: string }[] }[] } | null } }) => r.body.topic!.playlists[0]!.parts.map((p) => p.id);

describe('/v1/playlists', () => {
  it('makes one on a topic, in the languages asked for only', async () => {
    const { make, query, write } = setup();
    const r = await make(' Joy ');
    expect(r).toMatchObject({ status: 200, body: { id: 1, left: { day: 1 }, topic: { topic: 'Joy', langs: ['en'], more: 1, playlists: [{ id: 1, n: 1, link: null }] } } });
    expect(partsOf(r)).toEqual(['e0', 'e1', 'e2', 'e3', 'e4']);
    expect(query.mock.calls.map((c) => c[1].filter)).toEqual([{ lang: 'en' }]);
    expect(write.mock.calls[0]![1]).not.toContain('h0');
  });
  it('takes "next week\'s parsha" by its name, with the classes on it first', async () => {
    const { make, write } = setup();
    const r = await make('next week’s parsha');
    expect(r.body.topic).toMatchObject({ topic: 'Parshas Beshalach' });
    expect(partsOf(r)).toEqual(['e7', 'e0', 'e1', 'e2', 'e3']);
    expect(write.mock.calls[0]![1]).toContain('Parshas Beshalach');
    expect((await make('Parshas Beshalach')).body.topic!.playlists).toHaveLength(2);
  });
  it('keeps half the places for the classes on it when the topic has a subject of its own', async () => {
    const long = (id: string) => notes(id, 'en', Array.from({ length: 50 }, (_, k) => ({ s: k * 100, e: k * 100 + 100 })));
    const classes = [long('e7'), long('e0')];
    const given = async (topic: string) => {
      const { make, query, write } = setup({ classes });
      // Every part of the class on the parsha is less near than any of the other.
      query.mockImplementation(async (_, o) => {
        const [n, score] = o.filter?.rec ? [classes[0]!, 0.7] : [classes[1]!, 0.9];
        return { matches: n.outline.map((_, k) => ({ id: vectorId(n.id, k + 1, 0, 'x', 'en'), score, metadata: kept(entriesOf(n)[k + 1]!, n) })) };
      });
      await make(topic);
      return ['e7', 'e0'].map((id) => write.mock.calls[0]![1].split(`On joy ${id} `).length - 1);
    };
    expect(await given('next week’s parsha')).toEqual([50, 0]);
    expect(await given('humility in next week’s parsha')).toEqual([30, 20]);
  });
  it('makes another from what was found, at no cost, and says when there is no more', async () => {
    const { make, write, mine } = setup();
    const first = partsOf(await make('Joy'));
    const second = await make('joy!');
    expect(second.body.topic).toMatchObject({ topic: 'Joy', more: 0, playlists: [{ n: 2 }, { n: 1 }] });
    expect(partsOf(second)).toEqual(['e5', 'e6', 'e7']);
    expect(partsOf(second).some((x) => first.includes(x))).toBe(false);
    expect((await make('joy')).body).toMatchObject({ id: null, topic: { more: 0 } });
    expect(write).toHaveBeenCalledTimes(1);
    // With another language there is more.
    expect(partsOf(await make('joy', ['he', 'en']))).toEqual(['h0']);
    expect(await mine()).toMatchObject([{ langs: ['en', 'he'], playlists: [{ n: 3 }, {}, {}] }]);
  });
  it('leaves out what was heard, and what was given in a playlist that is deleted since', async () => {
    const { make, call } = setup();
    expect(partsOf(await make('Joy', ['en'], { heard: ['e0:1', 7] }))).toEqual(['e1', 'e2', 'e3', 'e4', 'e5']);
    await make('joy');
    await call('DELETE', 'playlists?id=1');
    expect((await make('joy', ['en'], { heard: ['e0:1'] })).body.id).toBeNull();
  });
  it('shares what was found between people, whose limits are their own', async () => {
    const { make, write, call } = setup();
    await make('Joy');
    await make('Trust');
    expect((await make('Humility')).body).toEqual({ error: 'user_day' });
    // Found before: free. Answers are counted apart.
    expect((await make('Joy', ['en'], {}, 'v')).status).toBe(200);
    expect((await call('GET', 'answers')).body.left!.day).toBe(2);
    expect(write).toHaveBeenCalledTimes(2);
  });
  it('is not made on a bad topic, of nothing, or by nobody', async () => {
    for (const [written, error] of [['REFUSE', 'topic'], ['HELP', 'help']]) {
      const { make, mine, write } = setup({ written: written! });
      expect(await make('x y')).toMatchObject({ status: 422, body: { error } });
      expect((await make('x y')).status).toBe(422);
      expect(write).toHaveBeenCalledTimes(1);
      expect(await mine()).toEqual([]);
    }
    expect((await setup({ written: 'NONE' }).make('football')).body).toMatchObject({ id: null, topic: null });
    const { make } = setup();
    expect((await make('Joy', ['en'], {}, null)).status).toBe(401);
    for (const [t, l] of [['?', ['en']], ['Joy', []], ['Joy', ['fr']]] as const) expect((await make(t, [...l])).status).toBe(400);
    expect((await make('Joy', ['yi'])).body).toMatchObject({ id: null, topic: null });
    expect((await setup({ env: { ANSWERS: 'off' } }).make('Joy')).status).toBe(503);
    expect((await setup({ written: 'Sure! 1, 2' }).make('Joy')).status).toBe(503);
  });
  it('is reported by whoever has it, and its topic is then chosen for anew', async () => {
    const { make, call, tellUs, write } = setup();
    await make('Joy');
    vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
    expect((await call('POST', 'playlists', { report: 1 }, 'v')).status).toBe(200);
    expect(tellUs).not.toHaveBeenCalled();
    for (let k = 0; k < 2; k++) expect((await call('POST', 'playlists', { report: 1 })).status).toBe(200);
    await vi.waitFor(() => expect(tellUs).toHaveBeenCalledTimes(1));
    expect(tellUs.mock.calls[0]![0].text).not.toContain('Data Studio');
    await make('Joy');
    expect(write).toHaveBeenCalledTimes(2);
  });
  it('is deleted alone, with its topic, or all together, by whoever has it', async () => {
    const { make, call, mine } = setup();
    await make('Joy');
    await make('Joy');
    await make('Trust');
    await call('DELETE', 'playlists?id=1', undefined, 'v');
    expect((await mine()).map((t) => t.playlists.length)).toEqual([1, 2]);
    expect((await call('DELETE', 'playlists')).status).toBe(400);
    await call('DELETE', `playlists?topic=${(await mine())[0]!.id}`);
    await call('DELETE', 'playlists?id=1');
    expect(await mine()).toMatchObject([{ topic: 'Joy', playlists: [{ n: 2 }] }]);
    await call('DELETE', 'playlists?all=1');
    expect(await mine()).toEqual([]);
  });
});

describe('a shared playlist', () => {
  const shared = async () => {
    const x = setup();
    await x.make('Joy');
    const link = (await x.call('POST', 'playlists/shared', { id: 1 })).body.link!;
    const slug = link.split('/').pop()!;
    return { ...x, link, slug, read: () => x.call('GET', `playlists/shared?slug=${slug}`, undefined, null) };
  };
  it('is open to whoever has the link, and doesn’t say whose it is', async () => {
    const { link, read, call, mine } = await shared();
    expect(link).toMatch(/^https:\/\/x\/p\/[a-z2-9]{12}$/);
    const r = await read();
    expect(r.headers.get('access-control-allow-origin')).toBe('*');
    expect(Object.keys(r.body).sort()).toEqual(['at', 'langs', 'n', 'parts', 'topic']);
    expect(r.body.parts).toHaveLength(5);
    expect((await mine())[0]!.playlists[0]!.link).toBe(link);
    expect((await call('POST', 'playlists/shared', { id: 1 }, 'v')).status).toBe(404);
    expect((await call('POST', 'playlists/shared', { id: 1 }, null)).status).toBe(401);
    expect((await call('GET', 'playlists/shared?slug=abcdefgh2345')).status).toBe(404);
  });
  it('is saved by somebody else as their own, once, and goes on from there at no cost', async () => {
    const { slug, call, make, mine, write } = await shared();
    const save = () => call('POST', 'playlists', { from: slug }, 'v');
    expect(await save()).toMatchObject({ status: 200, body: { id: 2, topic: { topic: 'Joy', more: 1, playlists: [{ n: 1, link: null }] } } });
    expect((await save()).body.id).toBe(2);
    expect(partsOf(await make('Joy', ['en'], {}, 'v'))).toEqual(['e5', 'e6', 'e7']);
    expect(write).toHaveBeenCalledTimes(1);
    expect((await mine())[0]!.playlists).toHaveLength(1);
    expect((await call('POST', 'playlists', { from: slug }, null)).status).toBe(401);
    expect((await call('POST', 'playlists', { from: 'abcdefgh2345' })).status).toBe(404);
  });
  it('goes when it is taken down, deleted, or its maker’s account is closed', async () => {
    for (const end of [(x: Awaited<ReturnType<typeof shared>>) => x.call('DELETE', 'playlists/shared?id=1'), (x: Awaited<ReturnType<typeof shared>>) => x.call('DELETE', 'playlists?id=1'), async (x: Awaited<ReturnType<typeof shared>>) => x.ledger.forget(['u'])]) {
      const x = await shared();
      expect((await x.read()).status).toBe(200);
      await end(x);
      expect((await x.read()).status).toBe(404);
    }
  });
  it('is reported by anyone, and emailed once with how to take it down', async () => {
    const { slug, call, tellUs, read } = await shared();
    vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
    for (let k = 0; k < 2; k++) expect((await call('POST', 'reports', { playlist: slug }, null)).status).toBe(200);
    await vi.waitFor(() => expect(tellUs).toHaveBeenCalledTimes(1));
    expect(tellUs.mock.calls[0]![0].text).toContain(`barred = 1 WHERE slug = '${slug}'`);
    expect((await read()).status).toBe(200);
  });
});
