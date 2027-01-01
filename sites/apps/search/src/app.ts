/**
 * The Worker's addresses (README.md):
 *
 * - `GET /v1/search?q=` open to all: the sections nearest to the question in meaning, best first.
 * - `GET /v1/answers` whether an answer can be written now, and for someone signed in how many are left.
 * - `POST /v1/answers` `{q}`, signed in: an answer from the nearest sections.
 * - `POST /v1/reports` `{q, key}`, signed in: something is wrong with the answer of that key.
 * - `/v1/saved` signed in: this person's own answers of the last 30 days, and deleting them.
 * - `/v1/shared` POST `{id}` and DELETE `?id=`, signed in: makes one of them public, and takes it down. GET `?slug=` open
 *   to all: a public answer. POST `/v1/reports` `{slug}`, open to all: something is wrong with it.
 * - `/v1/playlists` signed in: GET this person's playlists, POST `{topic, langs, heard?}` makes one, POST `{from}` saves one that
 *   somebody shared, POST `{report}` says that something is wrong with one, DELETE `?id=`, `?topic=` or `?all=1`. `/v1/playlists/shared` as `/v1/shared`; POST `/v1/reports` `{playlist}`.
 * - `/v1/goals` signed in: POST `{topic, level, langs, done?}` chooses complete classes for a goal (goal.ts), POST `{report, topic}` says
 *   that something is wrong with one.
 * - `/mcp` open to all: the same search and the catalog, as tools for a reader's own AI (mcp.ts).
 *
 * What it is given (`Env`, `Deps`) is as small as it uses, so that the tests can stand in for Cloudflare and Claude.
 */
import { entriesOf } from '@tlt/data/notes-search';
import { normalize } from '@tlt/data/normalize';
import type { LangCode, RecordingNotes, TextPair } from '@tlt/data/types';
import { cite, cost, mostCost, PASSAGES, prompt, MODEL as WRITER, SYSTEM, type Answer, type Passage, type Usage } from './answer';
import { CHOOSE_CLASSES, classesPrompt, describe, keepTo, LEVELS, named, shortlist, suits, textsOf, wholeOf, type GoalItem, type Hit, type Level, type Path } from './goal';
import { NEAR, parseVectorId, sectionText, titleOf, type Kept } from './embed';
import type { Finder, Taught, Texts } from './catalog';
import type { Left, Limits, Playlist, Refusal, Reserved, Saved, Shared, SharedPlaylist, Topic, What } from './ledger';
import { clock, notesOf, serveMcp } from './mcp';
import { classesOn, hasSubject, understand, whenOf, type Meant, type Place, type SearchLuach } from './when';
import { CANDIDATES, choosePrompt, CHOOSE, chosen, keyOf, LANGS, more, next, partOf, type Part, type Pool } from './playlist';

export interface Env {
  INDEX: { query(v: number[], o: { topK: number; returnValues: true; returnMetadata: 'all'; filter?: { lang?: string | { $in: string[] }; rec?: { $in: string[] } | { $nin: string[] } } }): Promise<{ matches: { id: string; score: number; metadata?: unknown }[] }> };
  RATE: { limit(o: { key: string }): Promise<{ success: boolean }> };
  /** The shared sign-in: null when nobody is signed in. */
  ACCOUNTS: {
    whoIs(by: { authorization: string } | { cookie: string }): Promise<{ id: string; email: string } | null>;
    /** An email to whoever runs the sites. */
    tellUs(message: { subject: string; text: string }): Promise<void>;
  };
  /** For the MCP server: an AI's requests come from its maker's addresses, many readers' from one. */
  MCP_RATE: Env['RATE'];
  /** Searches by meaning that everyone's AIs together can have in a day, so that they can't use up what the sites search with. */
  MCP_SEARCHES_DAY: string;
  NOTES_BASE: string;
  /** Where a public answer is read, with its slug after it: explore's page. */
  SHARED_BASE: string;
  /** The same for a public playlist. */
  PLAYLIST_BASE: string;
  /** The texts' Worker (apps/texts). */
  TEXTS_BASE: string;
  /** What is told about the MCP server to someone who opens its address in a browser. */
  MCP_GUIDE: string;
  /** `on`: whoever signs in can have answers. Email addresses, with commas between: those accounts only, to try them. Anything else: nobody. Search does not depend on it. */
  ANSWERS?: string;
  MONTH_USD: string;
  DAY_USD: string;
  USER_DAY: string;
  USER_MONTH: string;
  OPENROUTER_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
}
/** The ledger, as the Worker reaches it. */
export interface Books {
  status(now: number, limits: Limits, user: string | null, most: number, what?: What): Promise<{ why: Refusal | null; left: Left }>;
  reserve(now: number, limits: Limits, user: string, most: number, what?: What): Promise<Reserved>;
  settle(use: number, cost: number): Promise<void>;
  release(use: number): Promise<void>;
  answer(key: string, now: number): Promise<string | null>;
  keep(key: string, now: number, body: string): Promise<void>;
  report(key: string, now: number, question: string, user: string): Promise<string | null>;
  save(user: string, same: string, key: string, now: number, question: string, body: string): Promise<number>;
  saved(user: string, now: number): Promise<Saved[]>;
  drop(user: string, id: number | null): Promise<void>;
  share(user: string, id: number, now: number, slug: string): Promise<string | null>;
  unshare(user: string, id: number): Promise<void>;
  shared(slug: string): Promise<Shared | null>;
  slugs(key: string): Promise<string[]>;
  reportShared(slug: string, now: number): Promise<Shared | null>;
  topic(user: string, same: string): Promise<Topic | null>;
  give(user: string, same: string, now: number, t: Pick<Topic, 'topic' | 'langs' | 'pool' | 'more' | 'given'>, body: string | null): Promise<number | null>;
  playlists(user: string): Promise<{ topics: Topic[]; playlists: Playlist[] }>;
  dropPlaylists(user: string, what: { id: number } | { topic: number } | 'all'): Promise<void>;
  sharePlaylist(user: string, id: number, slug: string): Promise<string | null>;
  unsharePlaylist(user: string, id: number): Promise<void>;
  sharedPlaylist(slug: string): Promise<SharedPlaylist | null>;
  reportPlaylist(slug: string, now: number): Promise<SharedPlaylist | null>;
  reportOwn(user: string, id: number, now: number): Promise<{ topic: string; body: string; slug: string | null } | null>;
  take(what: string, now: number, most: number): Promise<boolean>;
}
/** What came of asking the model. `unspent`: it is certain that nothing was charged. */
export type Written =
  | { ok: true; text: string; usage: Usage; end: string | null }
  | { ok: false; unspent: boolean; limit: boolean; why: string };
export interface Deps {
  books: Books;
  embed(text: string): Promise<number[]>;
  write(system: string, user: string): Promise<Written>;
  file(url: string): Promise<Response>;
  /** The Worker's own files (catalog.ts). */
  finder(): Promise<Finder>;
  /** The days, for questions that depend on them (when.ts). */
  luach(): Promise<SearchLuach>;
  texts(): Promise<Texts>;
  taught(file: string): Promise<Taught>;
  cache: { get(key: string): Promise<Response | undefined>; put(key: string, r: Response): Promise<void> };
  waitUntil(p: Promise<unknown>): void;
  now(): number;
}

export interface Near {
  id: string;
  /** Its place in `entriesOf` of its recording. */
  i: number;
  /** Where it starts, and its title. */
  s: number;
  title: TextPair;
  score: number;
}
export type AnswerError = 'signin' | 'short' | 'off' | 'failed' | Refusal;
/** `topic`: not one to make a playlist on. `help`: whoever asks may be in danger, and is to be told where to turn. */
export type PlaylistError = AnswerError | 'topic' | 'help' | 'not_found';

const MOST_CHARS = 300;
/** The most Vectorize gives with what is kept beside a vector. */
const FOUND = 50;
const ORIGIN = /^https:\/\/(?:[a-z0-9-]+\.)*torahlearningtools\.com$/;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

const usd = (s: string): number => {
  const n = Number(s);
  // A limit that can't be read is no money, not no limit.
  return Number.isFinite(n) && n > 0 ? n * 1_000_000 : 0;
};
const whole = (s: string): number => (/^\d+$/.test(s) ? Number(s) : 0);
export const limitsOf = (e: Env): Limits => ({ month: usd(e.MONTH_USD), day: usd(e.DAY_USD), userDay: whole(e.USER_DAY), userMonth: whole(e.USER_MONTH) });
/** What an ordinary answer books, to tell beforehand whether there is money for one. */
const ORDINARY = mostCost(10_000);

/** The question as it is looked up: one form for texts that differ in spaces and capitals only. */
const tidy = (q: string): string => q.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, MOST_CHARS);

/** One form for all the ways to write the same question: without capitals, points and signs. */
const same = (q: string): string => normalize(q).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export async function handle(req: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === '/mcp') return mcp(req, env, deps);
  if (url.pathname === '/v1/search') return search(req, url, env, deps);
  if (url.pathname === '/v1/answers') return answers(req, env, deps, false);
  if (url.pathname === '/v1/reports') return answers(req, env, deps, true);
  if (url.pathname === '/v1/saved') return saved(req, url, env, deps);
  if (url.pathname === '/v1/shared') return shared(req, url, env, deps);
  if (url.pathname === '/v1/goals') return goals(req, env, deps);
  if (url.pathname === '/v1/playlists') return playlists(req, url, env, deps);
  if (url.pathname === '/v1/playlists/shared') return sharedPlaylists(req, url, env, deps);
  return json({ error: 'not_found' }, 404);
}

async function allowed(req: Request, env: Env): Promise<boolean> {
  return (await env.RATE.limit({ key: req.headers.get('cf-connecting-ip') ?? 'none' })).success;
}

async function nearest(q: string, topK: number, env: Env, deps: Deps, langs?: readonly LangCode[]): Promise<Near[]> {
  return nearestTo(await deps.embed(q), topK, env, langs);
}

/** The question as it is meant now, where it depends on that (when.ts); null for every other question, and when the luach can't be had. */
async function meantBy(q: string, req: Request, deps: Deps, place = (req as { cf?: Place }).cf): Promise<Meant | null> {
  try {
    return understand(q, whenOf(deps.now(), place), await deps.luach());
  } catch (e) {
    console.error('luach', e);
    return null;
  }
}

/** Of a class that the catalog has under the very parsha or day, a part a little less near will do (README.md#when). */
const NEAR_ON = 0.6;

/**
 * The nearest parts of the classes on what is meant, then the nearest of all. Of a question with a subject of its own
 * the two take turns: there are so many classes on a parsha that they would leave no place for the subject.
 */
async function nearestOn(m: Meant, topK: number, env: Env, deps: Deps, langs?: readonly LangCode[]): Promise<Near[]> {
  const [v, l] = await Promise.all([deps.embed(m.q.toLowerCase()), deps.luach()]);
  const [on, all] = await Promise.all([
    Promise.all(classesOn(m, l).map((ids) => nearestTo(v, topK, env, langs, ids))),
    nearestTo(v, topK, env, langs),
  ]);
  const first = on.flat().sort((a, b) => b.score - a.score).slice(0, topK);
  const had = new Set(first.map((x) => `${x.id}:${x.i}`));
  const others = all.filter((x) => !had.has(`${x.id}:${x.i}`));
  if (!hasSubject(m)) return [...first, ...others].slice(0, topK);
  return Array.from({ length: Math.max(first.length, others.length) }, (_, i) => [first[i], others[i]]).flat().filter((x) => !!x).slice(0, topK);
}

/** `langs`: only parts of classes in these languages. `rec`: only of these classes. `not`: of others than these. */
async function nearestTo(v: number[], topK: number, env: Env, langs?: readonly LangCode[], rec?: string[], not: string[] = []): Promise<Near[]> {
  // Without the values Vectorize only estimates the scores, far too low once the index is large (README.md#cutoff).
  const { matches } = await env.INDEX.query(v, { topK, returnValues: true, returnMetadata: 'all', ...(langs || rec || not.length ? { filter: { ...(langs ? { lang: langs.length === 1 ? langs[0]! : { $in: [...langs] } } : {}), ...(rec ? { rec: { $in: rec } } : not.length ? { rec: { $nin: not } } : {}) } } : {}) });
  // For the moment between a section's new text going in and the old one coming out, it is there twice.
  const seen = new Set<string>();
  return matches.flatMap((m) => {
    const at = parseVectorId(m.id);
    const key = at && `${at.id}:${at.i}`;
    const k = m.metadata as Kept | undefined;
    if (!at || !key || !k || m.score < (rec ? NEAR_ON : NEAR) || seen.has(key)) return [];
    seen.add(key);
    return [{ ...at, s: k.s, title: titleOf(k), score: Math.round(m.score * 1e4) / 1e4 }];
  });
}

/** Where a search is kept, whichever way it was asked. A new number leaves behind what was kept before. */
const placeOf = (q: string, m: Meant | null): string =>
  `https://search.shiurim.torahlearningtools.com/v1/search?k=3&q=${encodeURIComponent(m ? m.q.toLowerCase() : q)}${m ? `&on=${encodeURIComponent(m.sids.join())}&il=${m.israel}` : ''}`;
/** Nothing found is kept for minutes only: it may be the index that is not ready. */
const found = (hits: Near[], m: Meant | null): Response =>
  json({ hits, ...(m ? { meant: m } : {}) }, 200, { 'access-control-allow-origin': '*', 'cache-control': hits.length ? 'public, max-age=3600, s-maxage=86400' : 'public, max-age=60, s-maxage=600' });

async function mcp(req: Request, env: Env, deps: Deps): Promise<Response> {
  const cors = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'mcp-protocol-version, mcp-session-id' };
  if (req.method === 'OPTIONS')
    return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': req.headers.get('access-control-request-headers') ?? 'content-type', 'access-control-max-age': '86400' } });
  // Someone who opened the address to see what it is.
  if (req.method === 'GET' && req.headers.get('accept')?.includes('text/html')) return Response.redirect(env.MCP_GUIDE, 302);
  if (!(await env.MCP_RATE.limit({ key: req.headers.get('cf-connecting-ip') ?? 'none' })).success) return json({ error: 'slow_down' }, 429, { ...cors, 'retry-after': '60' });
  // The request comes from the AI's maker, not from the reader, so its place says nothing: New York's day, and the parsha outside Israel.
  const meant = (text: string): Promise<Meant | null> => meantBy(tidy(text), req, deps, {});
  const near = async (text: string, m: Meant | null, langs?: readonly LangCode[]): Promise<Near[] | null> => {
    const q = tidy(text).toLowerCase();
    if (q.length < 2 || !env.OPENROUTER_API_KEY) return null;
    const place = `${placeOf(q, m)}${langs ? `&lang=${langs.join()}` : ''}`;
    try {
      const had = await deps.cache.get(place);
      if (had) return ((await had.json()) as { hits: Near[] }).hits;
      if (!(await deps.books.take('mcp', deps.now(), whole(env.MCP_SEARCHES_DAY)))) return null;
      const hits = await (m ? nearestOn(m, FOUND, env, deps, langs) : nearest(q, FOUND, env, deps, langs));
      deps.waitUntil(deps.cache.put(place, found(hits, m)));
      return hits;
    } catch (e) {
      // The search goes on by words.
      console.error('mcp search', e);
      return null;
    }
  };
  const r = await serveMcp(req, { near, meant, file: deps.file, finder: deps.finder, texts: deps.texts, taught: deps.taught, notesBase: env.NOTES_BASE, textsBase: env.TEXTS_BASE });
  const headers = new Headers(r.headers);
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  return new Response(r.body, { status: r.status, headers });
}

async function search(req: Request, url: URL, env: Env, deps: Deps): Promise<Response> {
  const open = { 'access-control-allow-origin': '*' };
  if (req.method !== 'GET') return json({ error: 'method' }, 405, open);
  const q = tidy(url.searchParams.get('q') ?? '').toLowerCase();
  if (q.length < 2) return json({ hits: [] }, 200, open);
  if (!env.OPENROUTER_API_KEY) return json({ error: 'off' }, 503, open);
  const m = await meantBy(tidy(url.searchParams.get('q')!), req, deps);
  // What is kept is under the parsha's own name; whoever asked for "this week's" keeps it for minutes only.
  const give = (r: Response): Response => {
    if (!m) return r;
    const headers = new Headers(r.headers);
    headers.set('cache-control', 'private, max-age=300');
    return new Response(r.body, { status: r.status, headers });
  };
  const had = await deps.cache.get(placeOf(q, m));
  if (had) return give(had);
  if (!(await allowed(req, env))) return json({ error: 'slow_down' }, 429, open);
  try {
    const r = found(await (m ? nearestOn(m, FOUND, env, deps) : nearest(q, FOUND, env, deps)), m);
    deps.waitUntil(deps.cache.put(placeOf(q, m), r.clone()));
    return give(r);
  } catch (e) {
    console.error('search', e);
    return json({ error: 'failed' }, 503, open);
  }
}

/** Null when nobody is signed in. Throws when the sign-in can't say. */
async function whoAsks(req: Request, ours: boolean, env: Env): Promise<{ id: string; email: string } | null> {
  const authorization = req.headers.get('authorization');
  const cookie = req.headers.get('cookie');
  // The browser sends the cookie whoever asks, so a cookie counts only from a page of ours.
  const by = authorization ? { authorization } : cookie && ours ? { cookie } : null;
  return by ? env.ACCOUNTS.whoIs(by) : null;
}

/** The accounts that alone have answers while they are tried out (`ANSWERS`). */
const triers = (e: Env): string[] => (e.ANSWERS ?? '').toLowerCase().split(',').map((x) => x.trim()).filter((x) => x.includes('@'));

/** Whether a page of ours asks, and what lets it read the reply. */
function from(req: Request): { ours: boolean; cors: Record<string, string> } {
  const origin = req.headers.get('origin');
  return origin !== null && ORIGIN.test(origin)
    ? { ours: true, cors: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', vary: 'Origin' } }
    : { ours: false, cors: { vary: 'Origin' } };
}
const preflight = (cors: Record<string, string>, methods: string): Response =>
  new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': methods, 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });

/**
 * A person's own answers: GET all of them, whole, so that opening one asks nothing more; DELETE `?id=` one, or
 * `?all=1`. It goes on while answers are switched off: what is theirs they can still read and delete.
 */
async function saved(req: Request, url: URL, env: Env, deps: Deps): Promise<Response> {
  const { ours, cors } = from(req);
  if (req.method === 'OPTIONS') return preflight(cors, 'GET, DELETE');
  if (req.method !== 'GET' && req.method !== 'DELETE') return json({ error: 'method' }, 405, cors);
  try {
    const who = await whoAsks(req, ours, env);
    if (req.method === 'GET') {
      const list = who ? await deps.books.saved(who.id, deps.now()) : [];
      return json({ saved: list.map(({ id, key, at, question, body, reported, slug }) => ({ ...(JSON.parse(body) as Answer), id, key, at, q: question, reported, link: linkOf(slug, env) })) }, 200, cors);
    }
    if (!who) return json({ error: 'signin' }, 401, cors);
    const id = url.searchParams.get('id');
    if (id === null ? url.searchParams.get('all') !== '1' : !/^\d{1,15}$/.test(id)) return json({ error: 'short' }, 400, cors);
    await deps.books.drop(who.id, id === null ? null : Number(id));
    return json({ ok: true }, 200, cors);
  } catch (e) {
    console.error('saved', e);
    return json({ error: 'failed' }, 503, cors);
  }
}

const SLUG = /^[a-z0-9]{12}$/;
/** Not to be guessed: a page is found by whoever was given its link. 32 letters, none of them easily taken for another. */
const newSlug = (): string => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const linkOf = (slug: string | null, env: Env): string | null => slug && env.SHARED_BASE + slug;
const playlistLink = (slug: string | null, env: Env): string | null => slug && env.PLAYLIST_BASE + slug;

/**
 * Public answers. Only an answer that was written here, and saved for the one who asks, can be made public, so that
 * nobody can put words of their own on our page. Like `/v1/saved` it goes on while answers are switched off.
 */
async function shared(req: Request, url: URL, env: Env, deps: Deps): Promise<Response> {
  try {
    if (req.method === 'GET') {
      const open = { 'access-control-allow-origin': '*' };
      const slug = url.searchParams.get('slug') ?? '';
      const s = SLUG.test(slug) ? await deps.books.shared(slug) : null;
      return s ? json({ ...(JSON.parse(s.body) as Answer), q: s.question, at: s.at }, 200, open) : json({ error: 'not_found' }, 404, open);
    }
  } catch (e) {
    console.error('shared', e);
    return json({ error: 'failed' }, 503, { 'access-control-allow-origin': '*' });
  }
  const { ours, cors } = from(req);
  if (req.method === 'OPTIONS') return preflight(cors, 'GET, POST, DELETE');
  if (req.method !== 'POST' && req.method !== 'DELETE') return json({ error: 'method' }, 405, cors);
  try {
    const who = await whoAsks(req, ours, env);
    if (!who) return json({ error: 'signin' }, 401, cors);
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id') ?? '';
      if (!/^\d{1,15}$/.test(id)) return json({ error: 'short' }, 400, cors);
      await deps.books.unshare(who.id, Number(id));
      return json({ ok: true }, 200, cors);
    }
    const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
    if (!Number.isSafeInteger(body?.id)) return json({ error: 'short' }, 400, cors);
    if (!(await allowed(req, env))) return json({ error: 'failed' }, 429, cors);
    const slug = await deps.books.share(who.id, body!.id as number, deps.now(), newSlug());
    return slug ? json({ link: linkOf(slug, env) }, 200, cors) : json({ error: 'not_found' }, 404, cors);
  } catch (e) {
    console.error('share', e);
    return json({ error: 'failed' }, 503, cors);
  }
}

/** A report of a public answer, by anyone who was given its link. */
async function reportShared(slug: string, env: Env, deps: Deps): Promise<void> {
  const s = SLUG.test(slug) ? await deps.books.reportShared(slug, deps.now()) : null;
  if (!s) return;
  console.warn('public answer reported', slug);
  deps.waitUntil(tell(s.question, JSON.parse(s.body) as Answer, [slug], false, env, deps).catch((e: unknown) => console.error('report email', e)));
}

/** Whether AI may write for this person now (`ANSWERS`). */
const mayWrite = (env: Env, who: { email: string } | null): boolean =>
  !!env.OPENROUTER_API_KEY && !!env.ANTHROPIC_API_KEY && (env.ANSWERS === 'on' || (who !== null && triers(env).includes(who.email.toLowerCase())));

async function answers(req: Request, env: Env, deps: Deps, report: boolean): Promise<Response> {
  const { ours, cors } = from(req);
  const no = (error: AnswerError | 'method', status: number): Response => json({ error }, status, cors);
  if (req.method === 'OPTIONS') return preflight(cors, 'GET, POST');
  if (req.method !== 'POST' && (report || req.method !== 'GET')) return no('method', 405);
  if (report) {
    const { slug, playlist } = ((await req.clone().json().catch(() => null)) ?? {}) as { slug?: unknown; playlist?: unknown };
    if (typeof slug === 'string' || typeof playlist === 'string') {
      try {
        if (!(await allowed(req, env))) return no('failed', 429);
        if (typeof slug === 'string') await reportShared(slug, env, deps);
        else await reportPlaylist(String(playlist), env, deps);
        return json({ ok: true }, 200, cors);
      } catch (e) {
        console.error('report', e);
        return no('failed', 503);
      }
    }
  }

  let user: string | null;
  try {
    const who = await whoAsks(req, ours, env);
    if (!mayWrite(env, who)) return no('off', 503);
    user = who?.id ?? null;
  } catch (e) {
    console.error('accounts', e);
    return no('off', 503);
  }
  const limits = limitsOf(env);

  try {
    if (req.method === 'GET') {
      const { why, left } = await deps.books.status(deps.now(), limits, user, ORDINARY);
      return json({ why, signed_in: user !== null, ...(user === null ? {} : { left }) }, 200, cors);
    }
    if (user === null) return no('signin', 401);
    const body = (await req.json().catch(() => null)) as { q?: unknown; key?: unknown } | null;
    const q = typeof body?.q === 'string' ? tidy(body.q) : '';
    if (q.length < 3) return no('short', 400);
    if (!(await allowed(req, env))) return no('failed', 429);
    if (report) {
      if (typeof body?.key !== 'string') return no('short', 400);
      // In the log for whoever runs this to see; nothing says who reported it.
      const told = await deps.books.report(body.key, deps.now(), q, user);
      if (told !== null) {
        console.warn('answer reported', q);
        deps.waitUntil(tell(q, JSON.parse(told) as Answer, await deps.books.slugs(body.key), true, env, deps).catch((e: unknown) => console.error('report email', e)));
      }
      return json({ ok: true }, 200, cors);
    }
    // Goes on when the visitor leaves, so that what was spent is written down.
    const m = await meantBy(q, req, deps);
    const work = answer(m?.q ?? q, m, user, limits, env, deps);
    deps.waitUntil(work.catch(() => {}));
    const r = await work;
    return 'error' in r ? no(r.error, r.status) : json({ ...r, ...(m ? { q: m.q } : {}) }, 200, cors);
  } catch (e) {
    console.error('answer', e);
    return no('failed', 503);
  }
}

/** Reports that are emailed in a day; the rest are only kept. The emails come out of the same quota as the sign-in codes. */
const EMAILS_DAY = 20;

/** A reported answer, emailed at once with how to take its public pages (`slugs`) down and switch the answers off. It doesn't say who reported it. */
async function tell(q: string, a: Answer, slugs: string[], byAsker: boolean, env: Env, deps: Deps): Promise<void> {
  if (!(await deps.books.take('report_email', deps.now(), EMAILS_DAY))) return;
  await env.ACCOUNTS.tellUs({
    subject: `AI answer reported: ${q}`,
    text: [
      byAsker
        ? 'Somebody reported an AI answer in the archive. It is not given to anyone again; people who had it before can still see it among their own questions.'
        : 'Somebody who was sent the link to a public AI answer reported it. Nothing was changed.',
      ...(slugs.length
        ? [`It is public here, and stays so until you take it down:\n${slugs.map((s) => linkOf(s, env)).join('\n')}`,
          `To take it down: in the Cloudflare dashboard, Workers, shiurim-search, LedgerObject, Data Studio, run\nUPDATE saved SET slug = NULL, reported = 1 WHERE slug IN (${slugs.map((s) => `'${s}'`).join(', ')})`]
        : []),
      `Question: ${q}`,
      ...a.paragraphs.map((p) => p.map((x) => (typeof x === 'number' ? ` [${x}]` : x)).join('')),
      ...a.sources.map((s) => `[${s.n}] ${s.title.filter(Boolean).join(' / ')} (recording ${s.id}, at ${Math.floor(s.s / 60)}:${String(Math.floor(s.s % 60)).padStart(2, '0')})`),
      'To switch all AI answers off: in the Cloudflare dashboard, Workers, shiurim-search, Settings, Variables, set ANSWERS to off. Search goes on without them.',
    ].join('\n\n'),
  });
}

/** `key` names a written answer, to report it by; `id` is the asker's own copy of it, saved at `at`. */
type Told = Answer & { /** The question as it was meant, which is what it is saved and shared under. */ q?: string; key?: string; id?: number; at?: number; link?: string | null; left?: Left };

async function answer(q: string, m: Meant | null, user: string, limits: Limits, env: Env, deps: Deps): Promise<Told | { error: AnswerError; status: number }> {
  // What they made public stays as it was when they did: another answer doesn't take its place.
  const kept = (await deps.books.saved(user, deps.now())).find((x) => x.slug !== null && same(x.question) === same(q));
  if (kept) return { ...(JSON.parse(kept.body) as Answer), key: kept.key, id: kept.id, at: kept.at, link: linkOf(kept.slug, env) };
  const passages = await passagesFor(await (m ? nearestOn(m, PASSAGES, env, deps) : nearest(q.toLowerCase(), PASSAGES, env, deps)), env, deps);
  if (!passages.length) return { paragraphs: [], sources: [] };
  const text = prompt(q, passages);
  const key = await sha256(JSON.stringify([WRITER, SYSTEM, same(q), passages.map((p) => [p.id, p.i, p.text])]));
  const had = await deps.books.answer(key, deps.now());
  const own = async (body: string): Promise<{ id: number; at: number }> => {
    const at = deps.now();
    return { id: await deps.books.save(user, same(q), key, at, q, body), at };
  };
  if (had) return { ...(JSON.parse(had) as Answer), key, ...(await own(had)) };

  const r = await deps.books.reserve(deps.now(), limits, user, mostCost(text.length));
  if (!r.ok) return { error: r.why, status: 429 };
  const w = await deps.write(SYSTEM, text);
  if (!w.ok) {
    console.error('claude', w.why);
    if (w.unspent) await deps.books.release(r.use);
    return w.limit ? { error: 'month', status: 429 } : { error: 'failed', status: 503 };
  }
  await deps.books.settle(r.use, cost(w.usage));
  // Cut short, declined or empty: half an answer is not shown.
  if (w.end !== 'end_turn' || !w.text.trim()) return { error: 'failed', status: 503 };
  const out = cite(w.text, passages);
  const body = JSON.stringify(out);
  await deps.books.keep(key, deps.now(), body);
  return { ...out, key, ...(await own(body)), left: r.left };
}

/** The texts of the sections, from the notes that explore serves: what is taken off the site is not answered from either. */
async function passagesFor(near: readonly Near[], env: Env, deps: Deps): Promise<Passage[]> {
  const files = new Map<string, Promise<RecordingNotes | null>>();
  for (const { id } of near)
    if (!files.has(id))
      files.set(id, notesOf(id, { file: deps.file, notesBase: env.NOTES_BASE }));
  const out: Passage[] = [];
  for (const { id, i } of near) {
    const n = await files.get(id)!;
    const e = n && entriesOf(n)[i];
    const text = e && sectionText(e);
    if (text) out.push({ id, i, s: e.s, title: e.title, text });
  }
  return out;
}

/** One of a person's topics, with its playlists, as the sites and the app get it. */
interface TopicTold {
  id: number;
  topic: string;
  langs: string[];
  more: number | null;
  playlists: { id: number; n: number; at: number; langs: string[]; link: string | null; parts: Part[] }[];
}
async function topicsOf(user: string, env: Env, deps: Deps): Promise<TopicTold[]> {
  const all = await deps.books.playlists(user);
  const out = new Map(all.topics.map((t): [number, TopicTold] => [t.id, { id: t.id, topic: t.topic, langs: t.langs.split(','), more: t.more, playlists: [] }]));
  // The topic of the playlist that was made last is first.
  const order = new Set<number>();
  for (const p of all.playlists) {
    order.add(p.topic);
    out.get(p.topic)?.playlists.push({ id: p.id, n: p.n, at: p.at, langs: p.langs.split(','), link: playlistLink(p.slug, env), parts: JSON.parse(p.body) as Part[] });
  }
  return [...order].flatMap((id) => out.get(id) ?? []);
}

/**
 * A person's playlists. What is theirs they can hear, save from a link and delete also while AI is switched off; only
 * making one needs it.
 */
async function playlists(req: Request, url: URL, env: Env, deps: Deps): Promise<Response> {
  const { ours, cors } = from(req);
  const no = (error: PlaylistError | 'method', status: number): Response => json({ error }, status, cors);
  if (req.method === 'OPTIONS') return preflight(cors, 'GET, POST, DELETE');
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) return no('method', 405);
  try {
    const who = await whoAsks(req, ours, env);
    if (req.method === 'GET') return json({ topics: who ? await topicsOf(who.id, env, deps) : [] }, 200, cors);
    if (!who) return no('signin', 401);
    if (req.method === 'DELETE') {
      const [id, topic] = [url.searchParams.get('id'), url.searchParams.get('topic')];
      const n = id ?? topic;
      if (n === null ? url.searchParams.get('all') !== '1' : !/^\d{1,15}$/.test(n)) return no('short', 400);
      await deps.books.dropPlaylists(who.id, id !== null ? { id: Number(id) } : topic !== null ? { topic: Number(topic) } : 'all');
      return json({ ok: true }, 200, cors);
    }
    const body = ((await req.json().catch(() => null)) ?? {}) as { topic?: unknown; langs?: unknown; heard?: unknown; from?: unknown; report?: unknown };
    if (!(await allowed(req, env))) return no('failed', 429);
    if (Number.isSafeInteger(body.report)) {
      const own = await deps.books.reportOwn(who.id, body.report as number, deps.now());
      if (own) tellPlaylist(own, own.slug, 'Somebody reported a playlist they made. What was found for its topic is not given to anyone again.', env, deps);
      return json({ ok: true }, 200, cors);
    }
    const heard = Array.isArray(body.heard) ? body.heard.slice(0, 2000).filter((x): x is string => typeof x === 'string') : [];
    let work: Promise<{ id: number | null; left?: Left } | { error: PlaylistError; status: number }>;
    let name: string;
    if (typeof body.from === 'string') {
      const s = SLUG.test(body.from) ? await deps.books.sharedPlaylist(body.from) : null;
      if (!s) return no('not_found', 404);
      name = s.topic;
      work = keepShared(s, who.id, heard, deps);
    } else {
      const typed = typeof body.topic === 'string' ? tidy(body.topic).slice(0, MOST_TOPIC).trim() : '';
      const m = await meantBy(typed, req, deps);
      // "This week's parsha" is a playlist on Parshas Shemos, and stays one next week.
      name = m?.q ?? typed;
      const asked = Array.isArray(body.langs) ? body.langs : [];
      const langs = LANGS.filter((l) => asked.includes(l));
      if (same(name).length < 2 || !langs.length) return no('short', 400);
      if (!mayWrite(env, who)) return no('off', 503);
      work = makePlaylist(name, m, langs, new Set(heard), who.id, env, deps);
    }
    deps.waitUntil(work.catch(() => {}));
    const r = await work;
    if ('error' in r) return no(r.error, r.status);
    const own = await deps.books.topic(who.id, same(name));
    return json({ ...r, topic: own && ((await topicsOf(who.id, env, deps)).find((t) => t.id === own.id) ?? null) }, 200, cors);
  } catch (e) {
    console.error('playlists', e);
    return no('failed', 503);
  }
}
const MOST_TOPIC = 100;

/** Somebody else's playlist, saved as this person's own with its topic. */
async function keepShared(s: SharedPlaylist, user: string, heard: string[], deps: Deps): Promise<{ id: number | null }> {
  const given = (JSON.parse(s.body) as Part[]).map(keyOf);
  const had = await deps.books.topic(user, same(s.topic));
  const { langs, pool } = had ?? s;
  const kept = await deps.books.answer(pool, deps.now());
  const left = kept === null ? null : more(JSON.parse(kept) as Pool, new Set([...given, ...(had?.given ?? []), ...heard]));
  return { id: await deps.books.give(user, same(s.topic), deps.now(), { topic: s.topic, langs, pool, more: left, given }, s.body) };
}

/** `id` null: nothing (more) was found on the topic in these languages. `m`: the days it names, whose classes come first. */
async function makePlaylist(topic: string, m: Meant | null, langs: LangCode[], heard: ReadonlySet<string>, user: string, env: Env, deps: Deps): Promise<{ id: number | null; left?: Left } | { error: PlaylistError; status: number }> {
  const had = await deps.books.topic(user, same(topic));
  const not = new Set([...heard, ...(had?.given ?? [])]);
  const give = async (key: string, pool: Pool): Promise<number | null> => {
    const parts = next(pool, not);
    const given = parts.map(keyOf);
    return deps.books.give(user, same(topic), deps.now(), { topic, langs: langs.join(), pool: key, more: more(pool, new Set([...not, ...given])), given }, parts.length ? JSON.stringify(parts) : null);
  };
  // What is left of what was found before comes first: it costs nothing.
  if (had?.langs === langs.join()) {
    const body = await deps.books.answer(had.pool, deps.now());
    const id = body && (await give(had.pool, JSON.parse(body) as Pool));
    if (id) return { id };
  }

  const found = await candidates(topic, m, langs, env, deps);
  if (!found.length) return { id: null };
  const text = choosePrompt(topic, found.map((c) => c.text));
  const key = `playlist:${await sha256(JSON.stringify([WRITER, CHOOSE, same(topic), found.map((c) => [c.part.id, c.part.i, c.text])]))}`;
  const body = await deps.books.answer(key, deps.now());
  let pool = body === null ? null : (JSON.parse(body) as Pool);
  let left: Left | undefined;
  if (!pool) {
    const r = await deps.books.reserve(deps.now(), limitsOf(env), user, mostCost(CHOOSE.length + text.length), 'playlist');
    if (!r.ok) return { error: r.why, status: 429 };
    left = r.left;
    const w = await deps.write(CHOOSE, text);
    if (!w.ok) {
      console.error('claude', w.why);
      if (w.unspent) await deps.books.release(r.use);
      return w.limit ? { error: 'month', status: 429 } : { error: 'failed', status: 503 };
    }
    await deps.books.settle(r.use, cost(w.usage));
    const kept = w.end === 'end_turn' ? chosen(w.text, found.length) : null;
    if (kept === null) return { error: 'failed', status: 503 };
    pool = typeof kept === 'string' ? { no: kept, parts: [] } : { parts: kept.map((k) => found[k]!).map((c) => ({ ...c.part, by: c.by })) };
    await deps.books.keep(key, deps.now(), JSON.stringify(pool));
  }
  if (pool.no) return { error: pool.no, status: 422 };
  return { id: await give(key, pool), ...(left ? { left } : {}) };
}

/**
 * The parts that may speak about the topic, those of the classes on its parsha or day before the others and then the
 * nearest first, each language with its share: there are far more classes in Hebrew.
 */
async function candidates(topic: string, m: Meant | null, langs: LangCode[], env: Env, deps: Deps): Promise<{ part: Part; text: string; by: number | null }[]> {
  const v = await deps.embed(topic.toLowerCase());
  const f = await deps.finder();
  const on = m ? classesOn(m, await deps.luach()) : [];
  const best = (a: { on: boolean; score: number }, b: { on: boolean; score: number }): number => Number(b.on) - Number(a.on) || b.score - a.score;
  const files = new Map<string, Promise<RecordingNotes | null>>();
  const each = await Promise.all(langs.map(async (lang) => {
    const [all, ...days] = await Promise.all([nearestTo(v, FOUND, env, [lang]), ...on.map((ids) => nearestTo(v, FOUND, env, [lang], ids))]);
    // With a subject of its own, only half of a language's share is kept for the day's classes; the others go by how near they are.
    const kept = m && hasSubject(m) ? Math.floor(CANDIDATES / langs.length / 2) : Infinity;
    const first = days.flat().sort((a, b) => b.score - a.score).map((x, n) => ({ ...x, on: n < kept }));
    const had = new Set(first.map(keyOf));
    // No more than were asked for at first: each is a file to read.
    const near = [...first, ...all!.filter((x) => !had.has(keyOf(x))).map((x) => ({ ...x, on: false }))].sort(best).slice(0, FOUND);
    const got = await Promise.all(near.map(async ({ id, i, score, on }) => {
      const row = f.at(id);
      // The Rebbe's own words are not a part among the teachers' classes, and what isn't in the catalog isn't there to play.
      if (row === undefined || f.rebbe(row)) return [];
      if (!files.has(id)) files.set(id, notesOf(id, { file: deps.file, notesBase: env.NOTES_BASE }));
      const n = await files.get(id)!;
      const p = n && n.lang === lang ? partOf(n, i) : null;
      return p ? [{ ...p, by: f.c.speaker[row] ?? null, score, on }] : [];
    }));
    return got.flat();
  }));
  const share = Math.floor(CANDIDATES / langs.length);
  const rest = each.flatMap((x) => x.slice(share)).sort(best);
  const first = each.flatMap((x) => x.slice(0, share));
  return [...first, ...rest.slice(0, CANDIDATES - first.length)].sort(best).map(({ part, text, by }) => ({ part, text, by }));
}

/** What the app is given: `outside` is how many classes near the topic ask for more than the level allows (of the third, for less). */
interface GoalTold { topic: string; level: Level; langs: LangCode[]; items: GoalItem[]; outside: number; key?: string; left?: Left }

/** Chooses classes for a goal. The goal itself is the app's: nothing is kept here of who asked for what. */
async function goals(req: Request, env: Env, deps: Deps): Promise<Response> {
  const { ours, cors } = from(req);
  const no = (error: PlaylistError | 'method', status: number): Response => json({ error }, status, cors);
  if (req.method === 'OPTIONS') return preflight(cors, 'POST');
  if (req.method !== 'POST') return no('method', 405);
  try {
    const who = await whoAsks(req, ours, env);
    if (!who) return no('signin', 401);
    const body = ((await req.json().catch(() => null)) ?? {}) as { topic?: unknown; level?: unknown; langs?: unknown; done?: unknown; report?: unknown };
    if (!(await allowed(req, env))) return no('failed', 429);
    const typed = typeof body.topic === 'string' ? tidy(body.topic).slice(0, MOST_TOPIC).trim() : '';
    if (typeof body.report === 'string') {
      const told = body.report.startsWith('goal:') ? await deps.books.report(body.report, deps.now(), typed, who.id) : null;
      if (told !== null) tellGoal(typed, JSON.parse(told) as Path, env, deps);
      return json({ ok: true }, 200, cors);
    }
    const m = await meantBy(typed, req, deps);
    const topic = m?.q ?? typed;
    const asked = Array.isArray(body.langs) ? body.langs : [];
    const langs = LANGS.filter((l) => asked.includes(l));
    const level = LEVELS.find((l) => l === body.level);
    if (same(topic).length < 2 || !langs.length || !level) return no('short', 400);
    if (!mayWrite(env, who)) return no('off', 503);
    const done = new Set(Array.isArray(body.done) ? body.done.slice(0, 20_000).filter((x): x is string => typeof x === 'string') : []);
    const work = makeGoal(topic, m, level, langs, done, who.id, env, deps);
    deps.waitUntil(work.catch(() => {}));
    const r = await work;
    return 'error' in r ? no(r.error, r.status) : json(r, 200, cors);
  } catch (e) {
    console.error('goals', e);
    return no('failed', 503);
  }
}

async function makeGoal(topic: string, m: Meant | null, level: Level, langs: LangCode[], done: ReadonlySet<string>, user: string, env: Env, deps: Deps): Promise<GoalTold | { error: PlaylistError; status: number }> {
  const { found, outside } = await goalCandidates(topic, m, level, langs, done, env, deps);
  const told = { topic, level, langs, outside };
  if (!found.length) return { ...told, items: [] };
  const text = classesPrompt(topic, level, found.map((c) => c.text));
  const key = `goal:${await sha256(JSON.stringify([WRITER, CHOOSE_CLASSES, same(topic), level, found.map((c) => [c.ids, c.text])]))}`;
  const body = await deps.books.answer(key, deps.now());
  let path = body === null ? null : (JSON.parse(body) as Path);
  let left: Left | undefined;
  if (!path) {
    const r = await deps.books.reserve(deps.now(), limitsOf(env), user, mostCost(CHOOSE_CLASSES.length + text.length), 'goal');
    if (!r.ok) return { error: r.why, status: 429 };
    left = r.left;
    const w = await deps.write(CHOOSE_CLASSES, text);
    if (!w.ok) {
      console.error('claude', w.why);
      if (w.unspent) await deps.books.release(r.use);
      return w.limit ? { error: 'month', status: 429 } : { error: 'failed', status: 503 };
    }
    await deps.books.settle(r.use, cost(w.usage));
    const picked = w.end === 'end_turn' ? chosen(w.text, found.length) : null;
    if (picked === null) return { error: 'failed', status: 503 };
    path = typeof picked === 'string' ? { no: picked, items: [] } : { items: keepTo(picked.map((k) => found[k]!)).map(({ text: _, texts: __, ...item }) => item) };
    await deps.books.keep(key, deps.now(), JSON.stringify(path));
  }
  if (path.no) return { error: path.no, status: 422 };
  return { ...told, items: path.items, key, ...(left ? { left } : {}) };
}

/** How often the index is asked for each language. Each time the classes that were found before are left out: a few chapters fill the first 50 places. */
const ROUNDS = 3;
/** A filter may have 2,048 characters. */
const MOST_FILTER = 1800;

/** The classes that may teach the topic at this level, the best first, and how many near it are of another level. */
async function goalCandidates(topic: string, m: Meant | null, level: Level, langs: LangCode[], done: ReadonlySet<string>, env: Env, deps: Deps): Promise<{ found: (GoalItem & { text: string; texts: Set<number> })[]; outside: number }> {
  const v = await deps.embed(topic.toLowerCase());
  const f = await deps.finder();
  const days = m ? classesOn(m, await deps.luach()) : [];
  // With a subject of its own the day's classes go by how near they are, like the others.
  const first = m !== null && !hasSubject(m);
  const each = await Promise.all(langs.map(async (lang) => {
    const on = (await Promise.all(days.map((ids) => nearestTo(v, FOUND, env, [lang], ids)))).flat();
    const all: Near[] = [];
    const seen: string[] = [];
    for (let n = 0; n < ROUNDS; n++) {
      const more = await nearestTo(v, FOUND, env, [lang], undefined, [...seen]);
      all.push(...more);
      for (const id of new Set(more.map((x) => x.id))) if (!seen.includes(id)) seen.push(id);
      if (!more.length || JSON.stringify(seen).length > MOST_FILTER) break;
    }
    return [...on.map((x) => ({ ...x, on: first })), ...all.map((x) => ({ ...x, on: false }))];
  }));
  const hits = new Map<number, Hit>();
  const outside = new Set<number>();
  for (const x of each.flat()) {
    const row = f.at(x.id);
    const rows = row === undefined ? null : wholeOf(f, row, langs, done);
    if (row === undefined || !rows) continue;
    const ok = suits(f.c, rows, level);
    if (!ok) {
      if (ok === false) outside.add(rows[0]!);
      continue;
    }
    const had = hits.get(rows[0]!) ?? { rows, score: 0, row, parts: [], on: false };
    hits.set(rows[0]!, had);
    had.on ||= x.on;
    if (x.score > had.score) Object.assign(had, { score: x.score, row });
    if (!had.parts.some((p) => p.row === row && p.i === x.i)) had.parts.push({ row, i: x.i, title: x.title });
  }
  const found = await Promise.all(shortlist(f.c, [...hits.values()], langs, level).map(async (h) => {
    const n = await notesOf(f.c.id[h.row]!, { file: deps.file, notesBase: env.NOTES_BASE });
    const line = n?.line ?? n?.title;
    if (!n || n.map || !line?.some(Boolean)) return [];
    const name = named(f.c, h.rows);
    return [{
      ids: h.rows.map((r) => f.c.id[r]!), ...(name ? { name } : {}), line, seconds: h.rows.reduce((a, r) => a + (f.c.seconds[r] ?? 0), 0),
      text: describe(f.c, h, n), texts: textsOf(f.c, h.rows),
    }];
  }));
  return { found: found.flat(), outside: outside.size };
}

/** A reported goal, emailed once. What was chosen for it is given to nobody again. */
function tellGoal(topic: string, path: Path, env: Env, deps: Deps): void {
  console.warn('goal reported', topic);
  const mail = async (): Promise<void> => {
    if (!(await deps.books.take('report_email', deps.now(), EMAILS_DAY))) return;
    await env.ACCOUNTS.tellUs({
      subject: `AI goal reported: ${topic}`,
      text: [
        'Somebody reported the classes that AI chose for a goal. They are not given to anyone again for the same request.',
        `Topic: ${topic}`,
        ...path.items.map((c, k) => `${k + 1}. ${c.line.filter(Boolean).join(' / ')} (${c.ids.join(', ')})`),
      ].join('\n\n'),
    });
  };
  deps.waitUntil(mail().catch((e: unknown) => console.error('report email', e)));
}

/** Public playlists, as `shared` has public answers: only one that was made here, by whoever it was made for. */
async function sharedPlaylists(req: Request, url: URL, env: Env, deps: Deps): Promise<Response> {
  const open = { 'access-control-allow-origin': '*' };
  const { ours, cors } = from(req);
  if (req.method === 'OPTIONS') return preflight(cors, 'GET, POST, DELETE');
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) return json({ error: 'method' }, 405, cors);
  try {
    if (req.method === 'GET') {
      const slug = url.searchParams.get('slug') ?? '';
      const s = SLUG.test(slug) ? await deps.books.sharedPlaylist(slug) : null;
      return s ? json({ topic: s.topic, n: s.n, at: s.at, langs: s.langs.split(','), parts: JSON.parse(s.body) as Part[] }, 200, open) : json({ error: 'not_found' }, 404, open);
    }
    const who = await whoAsks(req, ours, env);
    if (!who) return json({ error: 'signin' }, 401, cors);
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id') ?? '';
      if (!/^\d{1,15}$/.test(id)) return json({ error: 'short' }, 400, cors);
      await deps.books.unsharePlaylist(who.id, Number(id));
      return json({ ok: true }, 200, cors);
    }
    const id = ((await req.json().catch(() => null)) as { id?: unknown } | null)?.id;
    if (!Number.isSafeInteger(id)) return json({ error: 'short' }, 400, cors);
    if (!(await allowed(req, env))) return json({ error: 'failed' }, 429, cors);
    const slug = await deps.books.sharePlaylist(who.id, id as number, newSlug());
    return slug ? json({ link: playlistLink(slug, env) }, 200, cors) : json({ error: 'not_found' }, 404, cors);
  } catch (e) {
    console.error('shared playlist', e);
    return json({ error: 'failed' }, 503, req.method === 'GET' ? open : cors);
  }
}

/** A report of a public playlist, by anyone who was given its link. It stays as it is: anyone can press the button. */
async function reportPlaylist(slug: string, env: Env, deps: Deps): Promise<void> {
  const s = SLUG.test(slug) ? await deps.books.reportPlaylist(slug, deps.now()) : null;
  if (s) tellPlaylist(s, slug, 'Somebody who was sent the link to a public playlist reported it. Nothing was changed.', env, deps);
}

/** A reported playlist, emailed once, with how to take its public page down. */
function tellPlaylist({ topic, body }: { topic: string; body: string }, slug: string | null, what: string, env: Env, deps: Deps): void {
  console.warn('playlist reported', topic);
  const mail = async (): Promise<void> => {
    if (!(await deps.books.take('report_email', deps.now(), EMAILS_DAY))) return;
    await env.ACCOUNTS.tellUs({
      subject: `Playlist reported: ${topic}`,
      text: [
        what,
        ...(slug
          ? [`It is public here, and stays so until you take it down:\n${playlistLink(slug, env)}`,
            `To take it down: in the Cloudflare dashboard, Workers, shiurim-search, LedgerObject, Data Studio, run\nUPDATE playlists SET slug = NULL, barred = 1 WHERE slug = '${slug}'`]
          : []),
        `Topic: ${topic}`,
        ...(JSON.parse(body) as Part[]).map((p) => `${p.title.filter(Boolean).join(' / ')} (recording ${p.id}, ${clock(p.s)} to ${clock(p.e)})`),
      ].join('\n\n'),
    });
  };
  deps.waitUntil(mail().catch((e: unknown) => console.error('report email', e)));
}

async function sha256(s: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
