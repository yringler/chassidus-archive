/** The Worker: Cloudflare's and Claude's own things, handed to app.ts. */
/// <reference path="./cloudflare.d.ts" />
import Anthropic from '@anthropic-ai/sdk';
import type { DurableObjectNamespace, DurableObjectState } from '@cloudflare/workers-types';
import { DurableObject } from 'cloudflare:workers';
import { MAX_TOKENS, MODEL } from './answer';
import { handle, type Books, type Deps, type Env as AppEnv, type Written } from './app';
import { Finder, type Catalog, type Taught, type Texts } from './catalog';
import { embed } from './embed';
import type { SearchLuach } from './when';
import { Ledger, type Left, type Limits, type Refusal, type Reserved, type Playlist, type Saved, type Shared, type SharedPlaylist, type Topic, type What } from './ledger';

interface Env extends AppEnv {
  LEDGER: DurableObjectNamespace;
  /** `dist/search`, which build-catalog.ts writes. */
  FILES: { fetch(url: string): Promise<Response> };
  ACCOUNTS: AppEnv['ACCOUNTS'] & { deletedSince(ms: number): Promise<unknown> };
}
interface Ctx { waitUntil(p: Promise<unknown>): void }

/** The one ledger (ledger.ts). */
export class LedgerObject extends DurableObject {
  readonly #l: Ledger;
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    this.#l = new Ledger(ctx.storage.sql);
  }
  status(now: number, limits: Limits, user: string | null, most: number, what?: What): { why: Refusal | null; left: Left } { return this.#l.status(now, limits, user, most, what); }
  reserve(now: number, limits: Limits, user: string, most: number, what?: What): Reserved { return this.#l.reserve(now, limits, user, most, what); }
  settle(use: number, cost: number): void { this.#l.settle(use, cost); }
  release(use: number): void { this.#l.release(use); }
  answer(key: string, now: number): string | null { return this.#l.answer(key, now); }
  keep(key: string, now: number, body: string): void { this.#l.keep(key, now, body); }
  report(key: string, now: number, question: string, user: string): string | null { return this.#l.report(key, now, question, user); }
  save(user: string, same: string, key: string, now: number, question: string, body: string): number { return this.#l.save(user, same, key, now, question, body); }
  saved(user: string, now: number): Saved[] { return this.#l.saved(user, now); }
  drop(user: string, id: number | null): void { this.#l.drop(user, id); }
  share(user: string, id: number, now: number, slug: string): string | null { return this.#l.share(user, id, now, slug); }
  unshare(user: string, id: number): void { this.#l.unshare(user, id); }
  shared(slug: string): Shared | null { return this.#l.shared(slug); }
  slugs(key: string): string[] { return this.#l.slugs(key); }
  reportShared(slug: string, now: number): Shared | null { return this.#l.reportShared(slug, now); }
  topic(user: string, same: string): Topic | null { return this.#l.topic(user, same); }
  give(user: string, same: string, now: number, t: Pick<Topic, 'topic' | 'langs' | 'pool' | 'more' | 'given'>, body: string | null): number | null { return this.#l.give(user, same, now, t, body); }
  playlists(user: string): { topics: Topic[]; playlists: Playlist[] } { return this.#l.playlists(user); }
  dropPlaylists(user: string, what: { id: number } | { topic: number } | 'all'): void { this.#l.dropPlaylists(user, what); }
  sharePlaylist(user: string, id: number, slug: string): string | null { return this.#l.sharePlaylist(user, id, slug); }
  unsharePlaylist(user: string, id: number): void { this.#l.unsharePlaylist(user, id); }
  sharedPlaylist(slug: string): SharedPlaylist | null { return this.#l.sharedPlaylist(slug); }
  reportPlaylist(slug: string, now: number): SharedPlaylist | null { return this.#l.reportPlaylist(slug, now); }
  reportOwn(user: string, id: number, now: number): { topic: string; body: string; slug: string | null } | null { return this.#l.reportOwn(user, id, now); }
  take(what: string, now: number, most: number): boolean { return this.#l.take(what, now, most); }
  forget(users: string[]): void { this.#l.forget(users); }
  tidy(now: number): void { this.#l.tidy(now); }
}

const books = (env: Env): Books & { forget(users: string[]): Promise<void>; tidy(now: number): Promise<void> } =>
  env.LEDGER.get(env.LEDGER.idFromName('all')) as unknown as Books & { forget(users: string[]): Promise<void>; tidy(now: number): Promise<void> };

async function write(key: string, system: string, user: string): Promise<Written> {
  // No second try: one booking pays for one call. The visitor can ask again.
  const claude = new Anthropic({ apiKey: key, maxRetries: 0, timeout: 60_000 });
  try {
    const m = await claude.messages.create({ model: MODEL, max_tokens: MAX_TOKENS, system, messages: [{ role: 'user', content: user }], output_config: { effort: 'low' } });
    return { ok: true, text: m.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(''), usage: m.usage, end: m.stop_reason };
  } catch (e) {
    // An answer with an error status was refused before it began; no answer at all may still have been charged.
    const status = e instanceof Anthropic.APIError ? e.status : undefined;
    const why = e instanceof Error ? e.message : String(e);
    return { ok: false, unspent: typeof status === 'number' && status < 500, limit: status === 400 && /usage limit/i.test(why), why };
  }
}

async function own<T>(env: Env, file: string): Promise<T> {
  const r = await env.FILES.fetch(`https://files/${file}`);
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return (await r.json()) as T;
}
/** Read once and kept as long as this instance of the Worker lives: a deploy starts new ones. */
function once<T>(make: (env: Env) => Promise<T>): (env: Env) => Promise<T> {
  let had: Promise<T> | null = null;
  return (env) => {
    had ??= make(env).catch((e: unknown) => {
      had = null;
      throw e;
    });
    return had;
  };
}
const finder = once(async (env) => new Finder(await own<Catalog>(env, 'catalog.json')));
const luach = once((env) => own<SearchLuach>(env, 'calendar.json'));
const texts = once((env) => own<Texts>(env, 'texts.json'));

function deps(env: Env, ctx: Ctx): Deps {
  const cache = (caches as unknown as { default: Cache }).default;
  return {
    books: books(env),
    embed: async (text) => (await embed([text], env.OPENROUTER_API_KEY ?? '', AbortSignal.timeout(5000)))[0]!,
    write: (system, user) => write(env.ANTHROPIC_API_KEY ?? '', system, user),
    file: (url) => fetch(url),
    finder: () => finder(env),
    luach: () => luach(env),
    texts: () => texts(env),
    taught: (file) => own<Taught>(env, `texts${file}`),
    cache: { get: (k) => cache.match(k), put: (k, r) => cache.put(k, r) },
    waitUntil: (p) => ctx.waitUntil(p),
    now: () => Date.now(),
  };
}

const DAY = 86_400_000;

export default {
  fetch: (req: Request, env: Env, ctx: Ctx): Promise<Response> => handle(req, env, deps(env, ctx)),
  /** Every hour: old answers go, and the names and saved answers of people who closed their account. Three days back, should a day be missed. */
  async scheduled(_: unknown, env: Env): Promise<void> {
    const b = books(env);
    await b.tidy(Date.now());
    const gone = await env.ACCOUNTS.deletedSince(Date.now() - 3 * DAY);
    await b.forget((Array.isArray(gone) ? gone : []).map((x: string | { id: string }) => (typeof x === 'string' ? x : x.id)));
  },
};
