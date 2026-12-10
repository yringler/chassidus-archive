/**
 * The page side of the search and facet worker. `engine.query()` returns one page of
 * ordinals plus live facet counts; `engine.select()` every matching ordinal; `engine.entities()`
 * the speaker / subject / series hits for a search box. The worker starts after the index has
 * arrived on the page (so its own fetch of the index is a cache hit), and calls made before
 * then wait for it.
 */
import { DATA_BASE } from './config';
import { data } from './data.svelte';
import type { EntityHit, Query, QueryResult, Request, Response } from './engine-protocol';
import type { Ordinal } from '@tlt/data/types';

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };
type Ask = Request extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;

class Engine {
  /** `ready` once the worker has built its bitsets. */
  status = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
  #worker: Worker | null = null;
  #seq = 0;
  #pending = new Map<number, Pending>();
  #ready: Promise<void> | null = null;

  /** Starts the worker (the shell calls this when the index is on the page). */
  start(): Promise<void> {
    this.#ready ??= (async () => {
      this.status = 'loading';
      await data.load('index');
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'tlt-engine' });
      w.onmessage = (ev: MessageEvent<Response>) => {
        const m = ev.data;
        const p = this.#pending.get(m.id);
        if (!p) return;
        this.#pending.delete(m.id);
        if (m.ok) p.resolve(m.result);
        else p.reject(new Error(m.error));
      };
      w.onerror = (e) => {
        for (const p of this.#pending.values()) p.reject(new Error(e.message || 'worker error'));
        this.#pending.clear();
        this.status = 'error';
      };
      this.#worker = w;
      await this.#send({ op: 'init', base: new URL(DATA_BASE, location.href).href });
      this.status = 'ready';
    })();
    this.#ready.catch(() => {
      this.status = 'error';
      this.#ready = null;
    });
    return this.#ready;
  }

  #send<T>(msg: Ask): Promise<T> {
    const w = this.#worker;
    if (!w) return Promise.reject(new Error('engine not started'));
    const id = ++this.#seq;
    return new Promise<T>((resolve, reject) => {
      this.#pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      w.postMessage({ ...msg, id } as Request);
    });
  }

  /** One page of results and the requested facet counts. */
  async query(q: Query): Promise<QueryResult> {
    await this.start();
    const r = await this.#send<Omit<QueryResult, 'rows'> & { rows: Uint32Array | Ordinal[] }>({ op: 'query', q });
    return { ...r, rows: Array.from(r.rows) };
  }

  /** Every matching ordinal, ascending (pagination and counts ignored). */
  async select(q: Query): Promise<Uint32Array> {
    await this.start();
    return this.#send<Uint32Array>({ op: 'select', q });
  }

  /** Speakers, subjects and series matching a search box (`search/entities.json`). */
  async entities(text: string, limit = 20): Promise<EntityHit[]> {
    await this.start();
    return this.#send<EntityHit[]>({ op: 'entities', text, limit });
  }
}

export const engine = new Engine();
