import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildNotesSearch } from '@tlt/data/notes-search';
import type { FollowChapter, LangCode, RecordingIndex, RecordingNotes, Speaker, Subject, TextChapter } from '@tlt/data/types';
import { handle, type Deps, type Env } from '../src/app';
import { Finder, makeCatalog, makeTexts, mayPass } from '../src/catalog';
import { kept, sectionText, vectorId } from '../src/embed';
import { entriesOf } from '@tlt/data/notes-search';
import { clock, FAIRLY, INSTRUCTIONS, parseRef } from '../src/mcp';

const speakers = [
  { id: 5, name_en: 'Reb Yossi Cohen', name_he: "ר' יוסי כהן", role: 'teacher' },
  { id: 87, name_en: 'The Rebbe', name_he: 'הרבי', role: 'rebbe' },
] as unknown as Speaker[];
const subject = (sid: string, en: string | null, he: string, parent: number | null, aliases: string[] = []) => ({ sid, label_en: en, label_he: he, parent, aliases }) as unknown as Subject;
const subjects = [
  subject('work:tanya', 'Tanya', 'תניא', null),
  subject('work:tanya/likkutei_amarim', 'Likkutei Amarim', 'לקוטי אמרים', 0),
  subject('sec:tanya/likkutei_amarim:1', 'Chapter 1', 'פרק א', 1),
  subject('sec:tanya/likkutei_amarim:10', 'Chapter 10', 'פרק י', 1),
];
const index = {
  n: 6, id: ['a', 'b', 'copy', 'r', 'copy-with-notes', 'dup'], t: ['פתיחה', 'שמחה', 'שמחה', 'שיחת קודש שמחה', 'עוד שמחה', 'x'],
  sp: [5, 5, 5, 87, 5, 5], d: [61, 3700, 1, 1, 1, 1], l: ['he', 'yi', 'yi', 'yi', 'en', 'en'], f: [[2], [3], [3], [], [], []],
  c: [null, null, 1, null, 1, null], tr: [1, 0, 0, 0, 1, 0], p: [null, null, null, null, 7, null], dup: [0, 0, 0, 0, 0, 1],
} as unknown as RecordingIndex;
const ratings = { a: { background: 1, complexity: 2, kabbalah: 1, explained: 3, from: 'notes' }, b: { background: 3, complexity: 3, kabbalah: 2, explained: 1, from: 'transcript' } } as const;
const catalog = makeCatalog('b1', index, speakers, subjects, [{ src: 'otzer', r: [0, 1] }, { src: 'hm', r: [3, 4] }], ratings, new Set(['a']));

const notes: RecordingNotes = {
  id: 'a', lang: 'he', langs: ['en', 'he'], map: false, rough: true, made: '2026-12-01', sessions: [0], title: ['Joy that breaks walls', 'שמחה פורצת גדר'],
  line: null, summary: ['What joy does.', 'מה עושה השמחה.'], questions: [{ s: 12, q: ['Why be glad?', 'למה לשמוח?'] }],
  outline: [{ s: 10, e: 60, kind: 'x', title: ['Joy', 'שמחה'], gist: ['Joy breaks walls.', 'שמחה פורצת גדר.'] }] as unknown as RecordingNotes['outline'],
  moments: [],
};
const chapter = (over: Partial<FollowChapter> = {}): FollowChapter => ({
  sec: 'tanya/likkutei_amarim:1', book: 'tanya', n: 0, sids: ['sec:tanya/likkutei_amarim:1'], title_he: null, part: null, page: '/tanya/1/text/', file: '/tanya/1.json',
  edition: { en: 'Kehot', he: 'קהת' }, copyright: '© Kehot', license: 'CC-BY-NC', paras: 3,
  classes: [
    { o: 3, role: 'runs_on', visits: [{ s: 3, e: 4, p: 1 }], stays: [], away: [] },
    { o: 0, role: 'main', visits: [{ s: 20.7, e: 30, p: 1 }, { s: 40, e: 50, p: 3 }, { s: 55, e: 56, p: 1 }], stays: [], away: [] },
  ],
  ...over,
} as FollowChapter);
const { texts, taught } = makeTexts([chapter(), chapter({ sec: 'derech_chaim:1', book: 'derech_chaim', license: 'All rights reserved', file: '/dc/1.json' })], catalog, index.id);
const text = { lines: [{ id: 'x', p: 1, text: 'א'.repeat(15_000) }, { id: 'y', p: 2, text: 'ב'.repeat(15_000) }, { id: 'z', p: 3, text: 'סוף' }] } as unknown as TextChapter;

const built = buildNotesSearch('b1', [notes]);
const files = new Map<string, unknown>([
  ['https://n/a.json', notes], ['https://n/search/index.json', built.index], ['https://t/tanya/1.json', text],
  ...built.shards.map((s, k): [string, unknown] => [`https://n/search/${k}.json`, s]),
]);
const part = entriesOf(notes)[1]!;

function setup(over: Partial<Env> = {}) {
  const cached = new Map<string, Response>();
  const take = vi.fn(async (..._: [string, number, number]) => true);
  const deps = {
    books: { take } as unknown as Deps['books'],
    embed: vi.fn(async () => [1]),
    write: vi.fn(),
    file: vi.fn(async (u: string) => (files.has(u) ? Response.json(files.get(u)) : new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }))),
    finder: vi.fn(async () => new Finder(catalog)),
    texts: async () => texts,
    luach: async () => ({ from: '1969-12-01', days: Array.from({ length: 60 }, () => ({ cal: 'cal:04-01', parsha: ['parsha:shemos'] })), names: { 'parsha:shemos': ['Shemos', 'שמות'] }, about: {} }),
    taught: async (f: string) => taught.get(f)!,
    cache: { get: async (k: string) => cached.get(k)?.clone(), put: async (k: string, r: Response) => void cached.set(k, r) },
    waitUntil: () => {},
    now: () => 0,
  };
  const env = {
    INDEX: { query: async () => ({ matches: [{ id: vectorId('a', 1, 10, sectionText(part)!, 'he'), score: 0.8, metadata: kept(part, { id: 'a', lang: 'he' }) }] }) },
    RATE: { limit: async () => ({ success: true }) }, MCP_RATE: { limit: async () => ({ success: true }) },
    MCP_SEARCHES_DAY: '7', NOTES_BASE: 'https://n/', TEXTS_BASE: 'https://t', MCP_GUIDE: 'https://home/ai', OPENROUTER_API_KEY: 'k', ...over,
  } as unknown as Env;
  const ask = (url: string | URL, init?: RequestInit) => handle(new Request(url, init), env, deps as unknown as Deps);
  return { deps, take, ask };
}
const open: Client[] = [];
afterEach(async () => { await Promise.all(open.splice(0).map((c) => c.close())); vi.restoreAllMocks(); });
async function connect(s = setup()) {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://mcp/mcp'), { fetch: s.ask }));
  open.push(client);
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args });
    const said = (r.content as { text: string }[])[0]!.text;
    if (!r.isError) expect(JSON.parse(said)).toEqual(r.structuredContent);
    return { error: r.isError ? said : null, body: r.structuredContent as never as Record<string, any> };
  };
  return { ...s, client, call };
}

describe('the catalog', () => {
  const f = new Finder(catalog);
  const ids = (query: string, ...langs: LangCode[]) => f.find({ query, langs: langs.length ? langs : undefined }).rows.map((r) => catalog.id[r]);

  it('has every recording once, and a copy only when the notes are on it', () => {
    expect(catalog.id).toEqual(['a', 'b', 'r', 'copy-with-notes']);
  });
  it('finds by the speaker, the title and what a class is on, also by what that is under', () => {
    expect(ids('Cohen Tanya chapter 1')).toEqual(['a']);
    expect(ids('תניא פרק י')).toEqual(['b']);
    expect(ids('classes by Rabbi Cohen on Tanya')).toEqual(['a', 'b']);
    expect(ids('cohen', 'yi')).toEqual(['b']);
    expect(ids('cohen', 'he', 'yi').sort()).toEqual(['a', 'b']);
  });
  it('gives the nearest when no class has every word, and says so', () => {
    expect(f.find({ query: 'Cohen Tanya nobody' })).toMatchObject({ partial: true, rows: [0, 1] });
    expect(ids('nobody nowhere cohen')).toEqual([]);
  });
  it('has only the texts whose terms let others use them', () => {
    expect(texts.books.map((b) => b.book)).toEqual(['tanya']);
    expect(taught.has('/dc/1.json')).toBe(false);
    expect(['CC-BY-NC', 'CC-BY-SA', 'Public Domain; CC0', 'All rights reserved', 'license not stated', ''].map(mayPass)).toEqual([true, true, true, false, false, false]);
  });
});

describe('what choosing a class takes', () => {
  const f = new Finder(catalog);
  it('has the parts of a class in order, but not of recordings that only lie together', () => {
    expect(catalog.wholes).toEqual([[0, 1]]);
    expect(catalog.part).toEqual([1, 2, null, 7]);
  });
  it('puts the original in the place of a copy, and lists nothing as whole when a part is missing', () => {
    expect(makeCatalog('b', index, speakers, subjects, [{ src: 'otzer', r: [0, 2] }]).wholes).toEqual([[0, 1]]);
    expect(makeCatalog('b', index, speakers, subjects, [{ src: 'otzer', r: [0, 5] }]).wholes).toEqual([]);
  });
  it('leaves out what is harder and what nobody rated', () => {
    expect([1, 2].map((background) => f.find({ background }).rows)).toEqual([[0], [0]]);
    expect(f.find({ query: 'cohen' }).rows).toHaveLength(3);
  });
  it('takes a parsha or a day by its subject and not by the words of its name', () => {
    const on = { sids: ['sec:tanya/likkutei_amarim:10'], name: ['Parshas Shemos', 'פרשת שמות'] as [string, string] };
    expect(f.find({ query: 'Cohen on Parshas Shemos', on }).rows).toEqual([1]);
    expect(f.find({ query: 'Parshas Shemos', on }).rows).toEqual([1]);
    expect(f.find({ query: 'nobody Parshas Shemos', on }).rows).toEqual([]);
  });
});

describe('ids', () => {
  it('are read as they are given', () => {
    expect(parseRef('c-as@744')).toEqual({ id: 'c-as', at: 744 });
    expect(parseRef('5411')).toEqual({ id: '5411', at: null });
    expect(parseRef('text:tanya/likkutei_amarim:4#2')).toEqual({ text: 'tanya/likkutei_amarim:4', page: 2 });
    for (const bad of ['', '../x', 'a b', 'https://x/y', 'a@b']) expect(parseRef(bad)).toBeNull();
  });
  it('and times are written as on the sites', () => {
    expect([5, 744, 3700].map(clock)).toEqual(['0:05', '12:24', '1:01:40']);
  });
});

describe('/mcp', () => {
  it('offers tools that only read, two of them as ChatGPT needs them', async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(['search', 'fetch', 'find_classes', 'list_texts']);
    expect(tools.every((t) => t.annotations?.readOnlyHint === true && t.annotations.destructiveHint === false)).toBe(true);
    expect(tools[0]!.inputSchema.required).toEqual(['query']);
    expect(tools[1]!.inputSchema.required).toEqual(['id']);
    expect(client.getInstructions()).toContain('Never speak in the voice of the Rebbe');
  });

  it('serves the clients of last year’s protocol too', async () => {
    const r = await setup().ask('https://mcp/mcp', {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'old', version: '1' } } }),
    });
    expect(r.status).toBe(200);
    expect(r.headers.get('access-control-allow-origin')).toBe('*');
    expect(await r.text()).toContain('"protocolVersion":"2025-06-18"');
  });

  it('search gives parts of classes with a link to the second, then what is found by name', async () => {
    const { call } = await connect();
    const { body } = await call('search', { query: 'breaking barriers' });
    expect(body['results']).toEqual([{
      id: 'a@10', title: 'Joy', url: 'https://archive.shiurim.torahlearningtools.com/r/a?t=10', kind: 'part of a class', text: 'Joy breaks walls.',
      class: 'פתיחה', speaker: "Reb Yossi Cohen (ר' יוסי כהן)", language: 'Hebrew', at: '0:10', until: '1:00',
      class_length: '1:01', class_part: '1 of 2', difficulty: { background: 1, complexity: 2, kabbalah: 1, explained: 3 }, rough_notes: true,
    }]);
    const he = (await call('search', { query: 'שמחה' })).body['results'];
    expect(he[0]).toMatchObject({ title: 'שמחה', text: 'שמחה פורצת גדר.' });
    expect(he.slice(1).map((x: { id: string }) => x.id)).toEqual(expect.arrayContaining(['b', 'r']));
    expect((await call('search', { query: 'tanya chapter 1' })).body['results']).toContainEqual(expect.objectContaining({ id: 'text:tanya/likkutei_amarim:1', kind: 'text of a sefer' }));
  });

  it('search keeps to a language and a level, and says what that leaves out', async () => {
    const { call } = await connect();
    const parts = async (over: Record<string, unknown>) => (await call('search', { query: 'glad', ...over })).body;
    expect((await parts({ language: 'en' }))['results']).toEqual([]);
    expect((await parts({ language: 'he', background: 1 }))['results'][0]).toMatchObject({ id: 'a@10' });
    expect((await parts({ background: 1 }))['note']).toContain('nobody rated');
    expect((await call('search', { query: 'glad', background: 3 })).error).toBeTruthy();
  });

  it('search says why there is little when it finds fewer than three parts', async () => {
    const { call } = await connect();
    const note = async (over: Record<string, unknown>): Promise<string | undefined> => (await call('search', { query: 'glad', ...over })).body['note'];
    expect(await note({ language: 'en' })).toContain('Notes are still being made');
    expect(await note({ language: 'en' })).not.toContain('nobody rated');
    expect(await note({ language: 'en' })).toContain('try again with more languages, if they understand others, or a broader subject.');
    expect(await note({ language: ['en', 'he', 'yi'], background: 1 })).toContain('try again with harder classes, or a broader subject.');
    // One was asked for and one was found: that isn't little.
    expect(await note({ limit: 1 })).toBeUndefined();
  });

  it('asks the index for the language, and keeps each language’s results apart', async () => {
    const asked = vi.fn(async (..._: unknown[]) => ({ matches: [] }));
    const { call } = await connect(setup({ INDEX: { query: asked } as unknown as Env['INDEX'] }));
    await call('search', { query: 'glad', language: 'en' });
    await call('search', { query: 'glad', language: ['yi', 'en', 'yi'] });
    await call('search', { query: 'glad' });
    expect(asked.mock.calls.map((c) => (c[1] as { filter?: unknown }).filter)).toEqual([{ lang: 'en' }, { lang: { $in: ['en', 'yi'] } }, undefined]);
    expect((await call('find_classes', { query: 'cohen', language: ['he', 'yi'] })).body['classes'].total).toBe(2);
    expect((await call('find_classes', { query: 'cohen', language: [] })).error).toBeTruthy();
  });

  it('takes a number or a list that is sent as a text, and still says what they are', async () => {
    const { call, client } = await connect();
    expect((await call('find_classes', { query: 'cohen', language: '["he","yi"]' })).body['classes'].total).toBe(2);
    expect((await call('find_classes', { query: 'cohen', language: 'yi' })).body['classes'].total).toBe(1);
    expect((await call('find_classes', { query: 'cohen', background: '1' })).body['classes'].total).toBe(1);
    for (const bad of [{ language: '[' }, { language: 'xx' }, { background: '3' }, { background: 'easy' }]) expect((await call('find_classes', { query: 'cohen', ...bad })).error).toBeTruthy();
    const { tools } = await client.listTools();
    for (const t of tools.filter((x) => ['search', 'find_classes'].includes(x.name))) {
      expect(t.inputSchema.properties).toMatchObject({ background: { type: 'integer', maximum: 2 }, language: { anyOf: [{ enum: ['en', 'he', 'yi'] }, { type: 'array' }] } });
      expect(t.inputSchema.required ?? []).not.toContain('background');
    }
  });

  it('find_classes takes "this week’s parsha" by its name', async () => {
    const { call } = await connect();
    expect((await call('find_classes', { query: 'this week’s parsha' })).body).toMatchObject({ taken_as: expect.stringContaining('Shemos'), classes: { total: 0 } });
  });

  it('pays once for the same words, and past the day’s share searches by words', async () => {
    const { call, deps, take } = await connect();
    await call('search', { query: 'Why be  glad' });
    await call('search', { query: 'why be glad' });
    expect(deps.embed).toHaveBeenCalledTimes(1);
    expect(take).toHaveBeenCalledWith('mcp', 0, 7);
    take.mockResolvedValue(false);
    const { body } = await call('search', { query: 'glad' });
    expect(deps.embed).toHaveBeenCalledTimes(1);
    expect(body['results'][0]).toMatchObject({ id: 'a@12', title: 'Why be glad?', text: 'Joy breaks walls.' });
  });

  it('goes on by words without a key or when the model fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const off = await connect(setup({ OPENROUTER_API_KEY: '' }));
    expect((await off.call('search', { query: 'glad' })).body['results']).toHaveLength(1);
    const s = setup();
    s.deps.embed.mockRejectedValue(new Error('down'));
    expect((await (await connect(s)).call('search', { query: 'glad' })).body['results']).toHaveLength(1);
  });

  it('opens a class: its notes, each part with its link, and what they are', async () => {
    const { call } = await connect();
    const { body } = await call('fetch', { id: 'a@12' });
    expect(body).toMatchObject({ id: 'a@12', title: 'פתיחה', url: expect.stringMatching(/\/r\/a\?t=12$/), metadata: { about: ['Chapter 1 (פרק א)'], length: '1:01', notes: expect.stringContaining('AI') } });
    expect(body['text']).toContain('- [0:10](https://archive.shiurim.torahlearningtools.com/r/a?t=10) to 1:00 Joy: Joy breaks walls.');
    expect(body['metadata']).toMatchObject({ part: '1 of 2', difficulty: { background: 1, explained: 3 }, parts_of_this_class: [{ id: 'a', part: '1 of 2' }, { id: 'b', part: '2 of 2', length: '1:01:40' }] });
    expect(body['text']).toMatch(/transcript these notes were made from is poor/);
    expect((await call('fetch', { id: 'a', language: 'he' })).body['text']).toContain('שמחה פורצת גדר.');
    expect((await call('fetch', { id: 'b' })).body['text']).toMatch(/no notes yet/);
    expect((await call('fetch', { id: 'nope' })).error).toMatch(/no recording "nope"/);
    expect((await call('fetch', { id: '../../x' })).error).toMatch(/not an id/);
  });

  it('opens a text a page at a time, with its terms and the classes on the page', async () => {
    const { call } = await connect();
    const one = (await call('fetch', { id: 'text:tanya/likkutei_amarim:1' })).body;
    expect(one).toMatchObject({ title: 'Tanya: Likkutei Amarim, Chapter 1 (לקוטי אמרים, פרק א)', metadata: { license: 'CC-BY-NC', copyright: '© Kehot', page: 1, pages: 2, next: 'text:tanya/likkutei_amarim:1#2', classes_on_this_page: 2 } });
    // The class on this chapter before the one that runs on into it.
    expect(one['metadata'].classes.map((c: { id: string; url: string }) => [c.id, c.url.split('?')[1]])).toEqual([['a', 't=20'], ['r', 't=3']]);
    const two = (await call('fetch', { id: one['metadata'].next })).body;
    expect(two['text']).toMatch(/^\[2\] ב+\n\[3\] סוף$/);
    expect(two['metadata'].classes).toEqual([expect.objectContaining({ id: 'a', begins_at_paragraph: 3 })]);
    expect((await call('fetch', { id: 'text:derech_chaim:1' })).error).toMatch(/no text/);
  });

  it('lists the Rebbe apart from the teachers, and counts him apart', async () => {
    const { call } = await connect();
    const { body } = await call('find_classes', { query: 'שמחה', limit: 1 });
    expect(body['from_the_rebbe']).toMatchObject({ total: 1, results: [{ id: 'r' }] });
    expect(body['classes']).toMatchObject({ total: 2, results: [{ id: 'copy-with-notes' }] });
    expect((await call('find_classes', { query: 'שמחה', limit: 1, skip: 1 })).body['classes'].results).toMatchObject([{ id: 'b' }]);
    expect((await call('find_classes', {})).error).toMatch(/Say what/);
  });

  it('lists the seforim and their chapters', async () => {
    const { call } = await connect();
    expect((await call('list_texts', {})).body['books']).toEqual([{ book: 'tanya', title: 'Tanya (תניא)', texts: 1, editions: ['Kehot (CC-BY-NC)'] }]);
    expect((await call('list_texts', { book: 'tanya' })).body['texts']).toEqual([{ id: 'text:tanya/likkutei_amarim:1', title: 'Likkutei Amarim, Chapter 1 (לקוטי אמרים, פרק א)', classes: 2 }]);
    expect((await call('list_texts', { book: 'x' })).error).toMatch(/The books are tanya/);
  });

  it('says that it could not, and not why', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = setup();
    s.deps.finder.mockRejectedValue(new Error('secret'));
    expect((await (await connect(s)).call('find_classes', { query: 'cohen' })).error).toBe('The archive could not answer just now. Try again in a minute.');
    expect(log).toHaveBeenCalled();
  });

  it('shows a person who opens the address the guide, and slows down who asks too much', async () => {
    const r = await setup().ask('https://mcp/mcp', { headers: { accept: 'text/html,*/*' } });
    expect([r.status, r.headers.get('location')]).toEqual([302, 'https://home/ai']);
    expect((await setup().ask('https://mcp/mcp', { headers: { accept: 'text/event-stream' } })).status).toBe(405);
    expect((await setup({ MCP_RATE: { limit: async () => ({ success: false }) } }).ask('https://mcp/mcp', { method: 'POST' })).status).toBe(429);
    expect((await setup().ask('https://mcp/mcp', { method: 'OPTIONS', headers: { 'access-control-request-headers': 'mcp-protocol-version' } })).headers.get('access-control-allow-headers')).toBe('mcp-protocol-version');
  });

  it('tells an AI how to use the sources fairly, also one that is not shown the instructions', async () => {
    const { client, call } = await connect();
    expect(client.getInstructions()).toBe(INSTRUCTIONS);
    expect((await call('search', { query: 'joy' })).body['about_these_sources']).toBe(FAIRLY);
    for (const id of ['a', 'text:tanya/likkutei_amarim:1']) expect((await call('fetch', { id })).body['metadata'].about_these_sources).toBe(FAIRLY);
    // A list of names says nothing that needs it.
    expect((await call('fetch', { id: 'b' })).body['metadata']).not.toHaveProperty('about_these_sources');
  });
});

it('search takes "this week’s parsha" by its name, and says so', async () => {
  const s = await connect();
  const { body } = await s.call('search', { query: "joy in this week's parsha" });
  expect(body).toMatchObject({ searched_for: 'joy in Parshas Shemos', taken_as: 'Parshas Shemos' });
  expect(s.deps.embed).toHaveBeenCalledWith('joy in parshas shemos');
  expect((await s.call('search', { query: 'joy' })).body).not.toHaveProperty('searched_for');
});
