import { describe, expect, it, vi } from 'vitest';
import { entriesOf } from '@tlt/data/notes-search';
import type { RecordingNotes } from '@tlt/data/types';
import { cite, cost, mostCost, type Passage } from '../src/answer';
import { handle, type Books, type Deps, type Env, type Written } from '../src/app';
import { cut, DIMS, kept, parseVectorId, sectionText, vectorId } from '../src/embed';
import { doubt, plan, sections } from '../src/sync';

const notes = (id: string, over: Partial<RecordingNotes> = {}): RecordingNotes => ({
  id, lang: 'he', langs: ['en', 'he'], map: false, rough: false, made: '2026-12-01', sessions: [0], title: ['T', null], line: null, summary: null,
  questions: [{ s: 5, q: ['Why?', null] }],
  outline: [
    { s: 10, e: 60, kind: 'x', title: ['Joy', 'שמחה'], gist: ['Joy breaks walls.', 'שמחה פורצת גדר.'] },
    { s: 60, e: 90, kind: 'x', title: ['Times only', null], gist: null },
  ] as unknown as RecordingNotes['outline'],
  moments: [], ...over,
});
const passage = (n: number): Passage => ({ id: `r${n}`, i: 1, s: n * 10, title: [`T${n}`, null], text: `text ${n}` });

describe('sections', () => {
  const n = notes('yt:5');
  const want = sections([n]);
  const [id, { text, kept: beside }] = [...want][0]!;

  it('are the parts that have a text, in both languages, numbered as the word search numbers them', () => {
    expect(want.size).toBe(1);
    expect(text).toBe('Joy. Joy breaks walls.\nשמחה. שמחה פורצת גדר.');
    expect(parseVectorId(id)).toEqual({ id: 'yt:5', i: 1 });
    expect(beside).toEqual({ s: 10, lang: 'he', rec: 'yt:5', en: 'Joy', he: 'שמחה' });
    expect(sectionText({ kind: 'ask', s: 0, title: ['a', null], gist: ['b', null], more: [] })).toBeNull();
  });

  it('get another id when the text changes, so the old one goes', () => {
    const other = vectorId('yt:5', 1, 10, text + '!', 'he');
    expect(vectorId('yt:5', 1, 11, text, 'he')).not.toBe(id);
    expect(vectorId('yt:5', 1, 10, text, 'en')).not.toBe(id);
    expect(plan(want, new Set([id]))).toEqual({ add: [], drop: [] });
    expect(plan(want, new Set([other]))).toEqual({ add: [id], drop: [other] });
  });

  it('that went missing do not empty the index', () => {
    expect(doubt(new Map(), new Set())).toMatch(/no notes/);
    expect(doubt(want, new Set(['a', 'b', 'c']))).toMatch(/1 sections and the index 3/);
    // One section, there under its old id too, and one that is gone.
    const both = [...want].flatMap(([id, x]) => [id, x.was]);
    expect(doubt(want, new Set([...both, 'a']))).toBeNull();
    expect(doubt(want, new Set())).toBeNull();
  });

  it('are cut to the length of the index', () => {
    const v = cut(Array.from({ length: 3072 }, (_, k) => k % 7));
    expect(v.length).toBe(DIMS);
    expect(Math.hypot(...v)).toBeCloseTo(1);
    expect(() => cut([1, 2])).toThrow();
  });
});

describe('cite', () => {
  const ps = [1, 2, 3, 4].map(passage);
  it('numbers the sources by where they first stand', () => {
    const a = cite('**One** [3]. Two [3, 1].\n\nThree.\n', ps);
    expect(a.paragraphs).toEqual([['One', 1, '. Two', 1, 2, '.'], ['Three.']]);
    expect(a.sources.map((s) => [s.n, s.id, s.s])).toEqual([[1, 'r3', 30], [2, 'r1', 10]]);
  });
  it('takes out numbers that were not given', () => {
    expect(cite('A [9]. B [0]. C [2-99999].', ps)).toMatchObject({ paragraphs: [['A. B. C', 1, 2, 3, '.']] });
  });
});

it('books more than an answer costs', () => {
  expect(mostCost(9000)).toBeGreaterThan(cost({ input_tokens: 9000, output_tokens: 2500 }));
  expect(cost({ input_tokens: 4000, output_tokens: 500 })).toBe(13_000);
});

function setup(over: { env?: Partial<Env>; written?: Written; refuse?: 'month'; matches?: { id: string; score: number }[] } = {}) {
  const n = notes('r1');
  const [id] = [...sections([n]).keys()];
  const metadata = kept(entriesOf(n)[1]!, n);
  const stored = new Map<string, string>();
  let mine: { user: string; id: number; key: string; at: number; question: string; body: string; reported: boolean; slug: string | null }[] = [];
  const books = {
    status: vi.fn(async () => ({ why: null, left: { day: 5, month: 30 } })),
    reserve: vi.fn(async () => (over.refuse ? { ok: false as const, why: over.refuse } : { ok: true as const, use: 7, left: { day: 4, month: 29 } })),
    settle: vi.fn(async () => {}),
    release: vi.fn(async () => {}),
    answer: async (k: string) => stored.get(k) ?? null,
    keep: async (k: string, _: number, b: string) => void stored.set(k, b),
    report: vi.fn(async (k: string) => {
      const body = stored.get(k) ?? null;
      stored.delete(k);
      return body;
    }),
    save: vi.fn(async (user: string, _same: string, key: string, at: number, question: string, body: string) => mine.unshift({ user, id: mine.length + 1, key, at, question, body, reported: false, slug: null })),
    saved: async (user: string) => mine.filter((x) => x.user === user),
    drop: vi.fn(async (user: string, id: number | null) => void (mine = mine.filter((x) => x.user !== user || (id !== null && x.id !== id)))),
    share: vi.fn(async (user: string, id: number, _: number, slug: string) => {
      const x = mine.find((m) => m.user === user && m.id === id);
      return x ? (x.slug ??= slug) : null;
    }),
    unshare: vi.fn(async (user: string, id: number) => mine.forEach((m) => void (m.user === user && m.id === id && (m.slug = null)))),
    shared: vi.fn(async (slug: string) => mine.find((m) => m.slug === slug) ?? null),
    slugs: async (key: string) => mine.flatMap((m) => (m.key === key && m.slug ? [m.slug] : [])),
    reportShared: vi.fn(async (slug: string) => mine.find((m) => m.slug === slug) ?? null),
    take: vi.fn(async () => true),
    // Their tests are in playlist.test.ts.
    topic: async () => null,
    give: async () => null,
    playlists: async () => ({ topics: [], playlists: [] }),
    dropPlaylists: async () => {},
    sharePlaylist: async () => null,
    unsharePlaylist: async () => {},
    sharedPlaylist: async () => null,
    reportPlaylist: async () => null,
    reportOwn: async () => null,
  } satisfies Books;
  const cached = new Map<string, Response>();
  const deps = {
    books,
    embed: vi.fn(async () => [1]),
    write: vi.fn(async (): Promise<Written> => over.written ?? { ok: true, text: 'Joy breaks walls [1].', usage: { input_tokens: 100, output_tokens: 20 }, end: 'end_turn' }),
    file: vi.fn(async () => new Response(JSON.stringify(n))),
    cache: { get: async (k: string) => cached.get(k)?.clone(), put: async (k: string, r: Response) => void cached.set(k, r) },
    finder: async () => { throw new Error('not here'); },
    texts: async () => { throw new Error('not here'); },
    luach: async () => ({ from: '2000-01-01', days: [], names: {}, about: {} }),
    taught: async () => [],
    waitUntil: () => {},
    now: () => 0,
  } satisfies Deps;
  const tellUs = vi.fn(async (_: { subject: string; text: string }): Promise<void> => {});
  const query = vi.fn(async (_v: number[], _o: unknown) => ({ matches: (over.matches ?? [{ id: id!, score: 0.8 }]).map((m) => ({ ...m, metadata })) }));
  const env: Env = {
    INDEX: { query },
    RATE: { limit: async () => ({ success: true }) },
    MCP_RATE: { limit: async () => ({ success: true }) }, MCP_SEARCHES_DAY: '10', TEXTS_BASE: 'https://x/texts', SHARED_BASE: 'https://x/a/', PLAYLIST_BASE: 'https://x/p/', MCP_GUIDE: 'https://x/ai',
    ACCOUNTS: { whoIs: async (by) => ('cookie' in by ? by.cookie === 's=1' : by.authorization === 'Bearer t') ? { id: 'u', email: 'U@example.org' } : null, tellUs },
    NOTES_BASE: 'https://x/notes/', ANSWERS: 'on', MONTH_USD: '9', DAY_USD: '1', USER_DAY: '5', USER_MONTH: '30', OPENROUTER_API_KEY: 'k', ANTHROPIC_API_KEY: 'k',
    ...over.env,
  };
  const call = async (path: string, init: RequestInit = {}) => {
    const r = await handle(new Request(`https://s${path}`, init), env, deps);
    return { status: r.status, headers: r.headers, body: (await r.json().catch(() => null)) as Record<string, unknown> };
  };
  const ask = (q: string, headers: Record<string, string> = { authorization: 'Bearer t' }) => call('/v1/answers', { method: 'POST', headers, body: JSON.stringify({ q }) });
  return { deps, books, query, tellUs, call, ask, id: id! };
}

describe('GET /v1/search', () => {
  it('gives each near section once, and nothing that is far', async () => {
    const id = [...sections([notes('r1')]).keys()][0]!;
    const { call } = setup({ matches: [{ id, score: 0.8 }, { id: 'r1:1:00000000', score: 0.79 }, { id: 'r2:0:00000000', score: 0.5 }] });
    expect((await call('/v1/search?q=joy')).body).toEqual({ hits: [{ id: 'r1', i: 1, s: 10, title: ['Joy', 'שמחה'], score: 0.8 }] });
  });
  it('has the scores worked out exactly: the cutoff means nothing on an estimate', async () => {
    const { call, query } = setup();
    await call('/v1/search?q=joy');
    expect(query).toHaveBeenCalledWith([1], { topK: 50, returnValues: true, returnMetadata: 'all' });
  });
  it('keeps an empty list for minutes, not for a day', async () => {
    expect((await setup().call('/v1/search?q=joy')).headers.get('cache-control')).toContain('s-maxage=86400');
    expect((await setup({ matches: [] }).call('/v1/search?q=joy')).headers.get('cache-control')).toBe('public, max-age=60, s-maxage=600');
  });
  it('asks for the same words once', async () => {
    const { call, deps } = setup();
    await call('/v1/search?q=Joy%20%20now');
    expect((await call('/v1/search?q=joy%20now')).status).toBe(200);
    expect(deps.embed).toHaveBeenCalledTimes(1);
  });
  it('says so when it can not search', async () => {
    expect((await setup({ env: { OPENROUTER_API_KEY: '' } }).call('/v1/search?q=joy')).status).toBe(503);
    const { call, deps } = setup();
    deps.embed.mockRejectedValueOnce(new Error('down'));
    expect((await call('/v1/search?q=joy')).status).toBe(503);
  });
});

describe('answers', () => {
  it('are written for someone signed in, from the sections found, and paid for', async () => {
    const { ask, books } = setup();
    const r = await ask('How do I find joy?');
    expect(r.body).toEqual({ paragraphs: [['Joy breaks walls', 1, '.']], sources: [{ n: 1, id: 'r1', s: 10, title: ['Joy', 'שמחה'] }], key: expect.stringMatching(/^[0-9a-f]{64}$/), id: 1, at: 0, left: { day: 4, month: 29 } });
    expect(books.settle).toHaveBeenCalledWith(7, 400);
  });
  it('are not written twice for the same question', async () => {
    const { ask, books, deps } = setup();
    await ask('How do I find joy?');
    expect((await ask('how do I  find joy')).body['paragraphs']).toEqual([['Joy breaks walls', 1, '.']]);
    expect(deps.write).toHaveBeenCalledTimes(1);
    expect(books.reserve).toHaveBeenCalledTimes(1);
  });
  it('can be reported by someone signed in, and are then written anew', async () => {
    const { ask, call, books, deps, tellUs } = setup();
    const { key } = (await ask('How do I find joy?')).body;
    const report = (headers: Record<string, string>, body: unknown) => call('/v1/reports', { method: 'POST', headers, body: JSON.stringify(body) });
    expect((await report({}, { q: 'How do I find joy?', key })).status).toBe(401);
    expect((await report({ authorization: 'Bearer t' }, { q: 'How do I find joy?' })).status).toBe(400);
    expect((await call('/v1/reports')).status).toBe(405);
    expect(books.report).not.toHaveBeenCalled();
    vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
    expect(await report({ authorization: 'Bearer t' }, { q: 'How do I find joy?', key })).toMatchObject({ status: 200, body: { ok: true } });
    expect(books.report).toHaveBeenCalledWith(key, 0, 'How do I find joy?', 'u');
    // Emailed at once, with the question, the answer, its sources and the switch.
    await vi.waitFor(() => expect(tellUs).toHaveBeenCalledTimes(1));
    const mail = tellUs.mock.calls[0]![0];
    expect(mail.subject).toContain('How do I find joy?');
    for (const x of ['Question: How do I find joy?', 'Joy breaks walls [1]', '\n\n[1] ', 'ANSWERS to off']) expect(mail.text).toContain(x);
    // Reported again, it is no longer there: no second email.
    expect((await report({ authorization: 'Bearer t' }, { q: 'How do I find joy?', key })).status).toBe(200);
    expect(tellUs).toHaveBeenCalledTimes(1);
    await ask('How do I find joy?');
    expect(deps.write).toHaveBeenCalledTimes(2);
  });
  it('need a sign-in; a cookie counts only from our own pages', async () => {
    const { ask } = setup();
    expect((await ask('joy?', {})).status).toBe(401);
    expect((await ask('joy?', { cookie: 's=1', origin: 'https://evil.com' })).status).toBe(401);
    expect((await ask('joy?', { cookie: 's=1', origin: 'https://torahlearningtools.com.evil.com' })).status).toBe(401);
    const ok = await ask('joy?', { cookie: 's=1', origin: 'https://explore.shiurim.torahlearningtools.com' });
    expect(ok.status).toBe(200);
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://explore.shiurim.torahlearningtools.com');
  });
  it('stop at the limits before the model is called', async () => {
    const { ask, deps } = setup({ refuse: 'month' });
    expect(await ask('joy?')).toMatchObject({ status: 429, body: { error: 'month' } });
    expect(deps.write).not.toHaveBeenCalled();
  });
  it('cost nothing when nothing is near', async () => {
    const { ask, books } = setup({ matches: [] });
    expect((await ask('football?')).body).toEqual({ paragraphs: [], sources: [] });
    expect(books.reserve).not.toHaveBeenCalled();
  });
  it('that fail are given back only when nothing was charged', async () => {
    const no = setup({ written: { ok: false, unspent: true, limit: true, why: 'usage limits' } });
    expect((await no.ask('joy?')).body).toEqual({ error: 'month' });
    expect(no.books.release).toHaveBeenCalledWith(7);
    const cutOff = setup({ written: { ok: false, unspent: false, limit: false, why: 'timeout' } });
    expect((await cutOff.ask('joy?')).status).toBe(503);
    expect(cutOff.books.release).not.toHaveBeenCalled();
  });
  it('that were cut short or declined are paid for and not shown', async () => {
    const { ask, books } = setup({ written: { ok: true, text: 'Joy is', usage: { input_tokens: 1, output_tokens: 1 }, end: 'max_tokens' } });
    expect((await ask('joy?')).body).toEqual({ error: 'failed' });
    expect(books.settle).toHaveBeenCalled();
  });
  it('are off without a key or without the sign-in', async () => {
    expect((await setup({ env: { ANTHROPIC_API_KEY: '' } }).ask('joy?')).status).toBe(503);
    for (const ANSWERS of ['off', '', 'true']) {
      const { ask, call, deps } = setup({ env: { ANSWERS } });
      expect((await ask('joy?')).status).toBe(503);
      expect((await call('/v1/answers')).status).toBe(503);
      expect(deps.write).not.toHaveBeenCalled();
      expect((await call('/v1/search?q=joy')).status).toBe(200);
    }
    expect((await setup({ env: { ACCOUNTS: { whoIs: async () => { throw new Error('down'); }, tellUs: async () => {} } } }).ask('joy?')).status).toBe(503);
  });
  it('can be open to named accounts only, to try them', async () => {
    const status = (over: Partial<Env>, headers: Record<string, string> = {}) => setup({ env: over }).call('/v1/answers', { headers });
    const signedIn = { authorization: 'Bearer t' };
    expect((await status({ ANSWERS: 'x@example.org, u@example.org' }, signedIn)).status).toBe(200);
    expect((await setup({ env: { ANSWERS: 'u@example.org' } }).ask('How do I find joy?')).status).toBe(200);
    // Everyone else is told what they are told when there are none.
    expect(await status({ ANSWERS: 'u@example.org' })).toMatchObject({ status: 503, body: { error: 'off' } });
    expect((await status({ ANSWERS: 'x@example.org' }, signedIn)).status).toBe(503);
    expect((await setup({ env: { ANSWERS: 'x@example.org' } }).ask('How do I find joy?')).status).toBe(503);
  });
  it('tell whether there are any now', async () => {
    expect((await setup().call('/v1/answers')).body).toEqual({ why: null, signed_in: false });
    expect((await setup().call('/v1/answers', { headers: { authorization: 'Bearer t' } })).body).toEqual({ why: null, signed_in: true, left: { day: 5, month: 30 } });
  });
});

describe('/v1/saved', () => {
  const signedIn = { authorization: 'Bearer t' };
  it('has what a person asked, with the answers whole, and nothing for anybody else', async () => {
    const { ask, call } = setup();
    const { key } = (await ask('How do I find joy?')).body;
    expect((await call('/v1/saved', { headers: signedIn })).body).toEqual({
      saved: [{ id: 1, key, at: 0, q: 'How do I find joy?', reported: false, link: null, paragraphs: [['Joy breaks walls', 1, '.']], sources: [{ n: 1, id: 'r1', s: 10, title: ['Joy', 'שמחה'] }] }],
    });
    expect((await call('/v1/saved')).body).toEqual({ saved: [] });
    expect((await call('/v1/saved', { headers: { cookie: 's=1', origin: 'https://evil.com' } })).body).toEqual({ saved: [] });
  });
  it('knows a question by its words, and saves one that was answered before', async () => {
    const { ask, books } = setup();
    await ask('How do I find joy?');
    expect((await ask('how do I  find JOY')).body).toMatchObject({ id: 2, at: 0 });
    expect(books.save.mock.calls.map((c) => [c[1], c[4]])).toEqual([['how do i find joy', 'How do I find joy?'], ['how do i find joy', 'how do I find JOY']]);
  });
  it('has no question that nothing was written about', async () => {
    const { ask, books } = setup({ matches: [] });
    await ask('football?');
    expect(books.save).not.toHaveBeenCalled();
  });
  it('is deleted one at a time or all together, never by a call that says neither', async () => {
    const { ask, call, books } = setup();
    await ask('How do I find joy?');
    const del = (q: string, headers: Record<string, string> = signedIn) => call(`/v1/saved${q}`, { method: 'DELETE', headers });
    expect((await del('?id=1', {})).status).toBe(401);
    for (const q of ['', '?id=', '?id=x', '?all=0']) expect((await del(q)).status).toBe(400);
    expect(books.drop).not.toHaveBeenCalled();
    expect((await del('?id=1')).status).toBe(200);
    expect(books.drop).toHaveBeenLastCalledWith('u', 1);
    expect((await call('/v1/saved', { headers: signedIn })).body).toEqual({ saved: [] });
    expect((await del('?all=1')).status).toBe(200);
    expect(books.drop).toHaveBeenLastCalledWith('u', null);
  });
  it('can be read and deleted while answers are switched off', async () => {
    const { call } = setup({ env: { ANSWERS: 'off' } });
    expect((await call('/v1/saved', { headers: signedIn })).status).toBe(200);
    expect((await call('/v1/saved?all=1', { method: 'DELETE', headers: signedIn })).status).toBe(200);
  });
  it('lets our pages delete with the cookie', async () => {
    const r = await setup().call('/v1/saved?id=1', { method: 'OPTIONS', headers: { origin: 'https://explore.shiurim.torahlearningtools.com' } });
    expect(r.headers.get('access-control-allow-methods')).toContain('DELETE');
    expect(r.headers.get('access-control-allow-credentials')).toBe('true');
  });
});

describe('/v1/shared', () => {
  const signedIn = { authorization: 'Bearer t' };
  const shared = async () => {
    const x = setup();
    await x.ask('How do I find joy?');
    const share = (body: unknown, headers: Record<string, string> = signedIn) => x.call('/v1/shared', { method: 'POST', headers, body: JSON.stringify(body) });
    const link = (await share({ id: 1 })).body['link'] as string;
    return { ...x, share, link, read: () => x.call(`/v1/shared?slug=${link.split('/').pop()}`) };
  };
  it('makes an answer public for whoever asked it, and gives the same link again', async () => {
    const { share, link, read, call } = await shared();
    expect(link).toMatch(/^https:\/\/x\/a\/[a-z2-9]{12}$/);
    expect((await share({ id: 1 })).body).toEqual({ link });
    // Neither who asked nor what the answer is known by is told.
    expect(await read()).toMatchObject({ status: 200, body: { q: 'How do I find joy?', at: 0, paragraphs: [['Joy breaks walls', 1, '.']] } });
    expect(Object.keys((await read()).body).sort()).toEqual(['at', 'paragraphs', 'q', 'sources']);
    expect((await read()).headers.get('access-control-allow-origin')).toBe('*');
    expect((await call('/v1/saved', { headers: signedIn })).body).toMatchObject({ saved: [{ id: 1, link }] });
  });
  it('is not for others, nor for an answer that is not there', async () => {
    const { share, call } = await shared();
    expect((await share({ id: 1 }, {})).status).toBe(401);
    expect((await share({ id: 1 }, { cookie: 's=1', origin: 'https://evil.com' })).status).toBe(401);
    expect((await share({ id: 2 })).status).toBe(404);
    for (const id of ['1', null, 1.5]) expect((await share({ id })).status).toBe(400);
    for (const slug of ['', 'abcdefgh2345', "x' OR 1=1"]) expect((await call(`/v1/shared?slug=${encodeURIComponent(slug)}`)).status).toBe(404);
  });
  it('is taken down by whoever made it', async () => {
    const { read, call } = await shared();
    expect((await call('/v1/shared?id=1', { method: 'DELETE' })).status).toBe(401);
    expect((await call('/v1/shared', { method: 'DELETE', headers: signedIn })).status).toBe(400);
    expect((await read()).status).toBe(200);
    expect((await call('/v1/shared?id=1', { method: 'DELETE', headers: signedIn })).status).toBe(200);
    expect((await read()).status).toBe(404);
  });
  it('stays as it is when its question is asked again', async () => {
    const { ask, books, link } = await shared();
    books.save.mockClear();
    expect((await ask('how do I find JOY')).body).toMatchObject({ id: 1, link });
    expect(books.save).not.toHaveBeenCalled();
  });
  it('can be reported by anyone, with how to take it down in the email', async () => {
    const { call, link, tellUs, read } = await shared();
    vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
    const slug = link.split('/').pop();
    expect(await call('/v1/reports', { method: 'POST', body: JSON.stringify({ slug }) })).toMatchObject({ status: 200, body: { ok: true } });
    await vi.waitFor(() => expect(tellUs).toHaveBeenCalledTimes(1));
    for (const x of [link, `WHERE slug IN ('${slug}')`, 'Nothing was changed']) expect(tellUs.mock.calls[0]![0].text).toContain(x);
    expect((await read()).status).toBe(200);
  });
});

describe('a question that depends on the day', () => {
  const luach = {
    from: '1969-12-25', names: { 'parsha:shemos': ['Shemos', 'שמות'] as [string, string], 'parsha:vaera': ['Vaera', 'וארא'] as [string, string] },
    days: Array.from({ length: 20 }, (_, k) => ({ cal: 'cal:04-01', parsha: [k < 10 ? 'parsha:shemos' : 'parsha:vaera'] })), about: { 'parsha:shemos': ['r1'] },
  };
  const later = 5 * 86_400_000;
  function dated() {
    const s = setup();
    const other = 'r2:1:00000000';
    // The class on the parsha is less near than another, and under the line that holds for all.
    s.query.mockImplementation((async (_: number[], o: { filter?: unknown }) => ({ matches: o.filter ? [{ id: s.id, score: 0.62, metadata: { s: 10, en: 'Joy' } }] : [{ id: other, score: 0.9, metadata: { s: 1, en: 'Other' } }] })) as never);
    s.deps.luach = (async () => luach) as never;
    return { ...s, other };
  }
  const Q = "What's said in this week's parsha?";

  it('is searched by the name of the parsha, the classes on it first', async () => {
    const s = dated();
    const r = await s.call(`/v1/search?q=${encodeURIComponent(Q)}`);
    expect(r.body['meant']).toEqual({ q: "What's said in Parshas Shemos?", name: ['Parshas Shemos', 'פרשת שמות'], sids: ['parsha:shemos'], israel: null });
    expect((r.body['hits'] as { id: string }[]).map((h) => h.id)).toEqual(['r1', 'r2']);
    expect(s.deps.embed).toHaveBeenCalledWith("what's said in parshas shemos?");
    expect(s.query.mock.calls.map((c) => (c[1] as { filter?: unknown }).filter)).toEqual([{ rec: { $in: ['r1'] } }, undefined]);
    expect(r.headers.get('cache-control')).toBe('private, max-age=300');
  });
  it('shares the places with the nearest of all when it has a subject of its own', async () => {
    const s = dated();
    const part = (id: string, score: number) => ({ id: `${id}:1:00000000`, score, metadata: { s: 1, en: id } });
    s.query.mockImplementation((async (_: number[], o: { filter?: unknown }) => ({ matches: o.filter ? [part('p1', 0.7), part('p2', 0.65)] : [part('h1', 0.9), part('p1', 0.7), part('h2', 0.68)] })) as never);
    const ids = async (q: string) => ((await s.call(`/v1/search?q=${encodeURIComponent(q)}`)).body['hits'] as { id: string }[]).map((h) => h.id);
    expect(await ids("What does this week's parsha teach about humility?")).toEqual(['p1', 'h1', 'p2', 'h2']);
    expect(await ids(Q)).toEqual(['p1', 'p2', 'h1', 'h2']);
  });
  it('is not answered from what was kept a week before', async () => {
    const s = dated();
    const ask = async () => (await s.call(`/v1/search?q=${encodeURIComponent(Q)}`)).body['meant'] as { name: string[] };
    expect((await ask()).name[0]).toBe('Parshas Shemos');
    await ask();
    expect(s.deps.embed).toHaveBeenCalledTimes(1);
    s.deps.now = () => later;
    expect((await ask()).name[0]).toBe('Parshas Vaera');
    expect(s.deps.embed).toHaveBeenCalledTimes(2);
  });
  it('is asked of the model, saved and given back under the parsha’s name', async () => {
    const s = dated();
    expect((await s.ask(Q)).body).toMatchObject({ q: "What's said in Parshas Shemos?" });
    expect((s.deps.write.mock.calls as unknown as string[][])[0]![1]).toContain("Question: What's said in Parshas Shemos?");
    expect((await s.books.saved('u'))[0]!.question).toBe("What's said in Parshas Shemos?");
    s.deps.now = () => later;
    await s.ask(Q);
    expect((await s.books.saved('u')).map((x) => x.question)).toEqual(["What's said in Parshas Vaera?", "What's said in Parshas Shemos?"]);
  });
  it('is searched as it stands when the luach can’t be had', async () => {
    const s = dated();
    s.deps.luach = async () => { throw new Error('gone'); };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await s.call(`/v1/search?q=${encodeURIComponent(Q)}`);
    expect(r.status).toBe(200);
    expect(r.body).not.toHaveProperty('meant');
    vi.restoreAllMocks();
  });
});
