/** The Worker: Cloudflare's and Claude's own things, handed to app.ts. */
/// <reference path="./cloudflare.d.ts" />
import Anthropic from '@anthropic-ai/sdk';
import type { DurableObjectNamespace, DurableObjectState } from '@cloudflare/workers-types';
import { DurableObject } from 'cloudflare:workers';
import { MAX_TOKENS, MODEL } from './answer';
import { handle, type Books, type Deps, type Env as AppEnv, type Written } from './app';
import { embed } from './embed';
import { Ledger, type Left, type Limits, type Refusal, type Reserved } from './ledger';

interface Env extends AppEnv {
  LEDGER: DurableObjectNamespace;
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
  status(now: number, limits: Limits, user: string | null, most: number): { why: Refusal | null; left: Left } { return this.#l.status(now, limits, user, most); }
  reserve(now: number, limits: Limits, user: string, most: number): Reserved { return this.#l.reserve(now, limits, user, most); }
  settle(use: number, cost: number): void { this.#l.settle(use, cost); }
  release(use: number): void { this.#l.release(use); }
  answer(key: string, now: number): string | null { return this.#l.answer(key, now); }
  keep(key: string, now: number, body: string): void { this.#l.keep(key, now, body); }
  report(key: string, now: number, question: string): boolean { return this.#l.report(key, now, question); }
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

function deps(env: Env, ctx: Ctx): Deps {
  const cache = (caches as unknown as { default: Cache }).default;
  return {
    books: books(env),
    embed: async (text) => (await embed([text], env.OPENROUTER_API_KEY ?? '', AbortSignal.timeout(5000)))[0]!,
    write: (system, user) => write(env.ANTHROPIC_API_KEY ?? '', system, user),
    file: (url) => fetch(url),
    cache: { get: (k) => cache.match(k), put: (k, r) => cache.put(k, r) },
    waitUntil: (p) => ctx.waitUntil(p),
    now: () => Date.now(),
  };
}

const DAY = 86_400_000;

export default {
  fetch: (req: Request, env: Env, ctx: Ctx): Promise<Response> => handle(req, env, deps(env, ctx)),
  /** Once a day: old answers go, and the names of people who closed their account. Three days back, should a day be missed. */
  async scheduled(_: unknown, env: Env): Promise<void> {
    const b = books(env);
    await b.tidy(Date.now());
    const gone = await env.ACCOUNTS.deletedSince(Date.now() - 3 * DAY);
    await b.forget((Array.isArray(gone) ? gone : []).map((x: string | { id: string }) => (typeof x === 'string' ? x : x.id)));
  },
};
