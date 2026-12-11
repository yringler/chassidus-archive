/// <reference lib="webworker" />
/**
 * The search and facet worker (concept-interactive.md: heavy work off the main thread).
 * Holds its own copy of the index (the second fetch is served from the HTTP or service-worker
 * cache), the facet bitsets, the normalized titles and the entity search table.
 */
import {
  buildFacets,
  openData,
  prepareEntities,
  prepareTitles,
  searchEntities,
  type DataClient,
  type EntitySearch,
} from '@tlt/data-client';
import type { Facet, Series, Subject } from '@tlt/data/types';
import type { Query, QueryResult, Request, Response } from './engine-protocol';
import { runQuery, type EngineState } from './query';
import { seriesRank } from './series-order';

declare const self: DedicatedWorkerGlobalScope;

let client: DataClient | null = null;
let state: Promise<EngineState> | null = null;
let ents: Promise<EntitySearch> | null = null;

function init(base: string): Promise<unknown> {
  client ??= openData({ base });
  const c = client;
  state ??= Promise.all([c.index(), c.json<Subject[]>('subjects.json'), c.json<Series[]>('series.json')]).then(([index, subjects, series]) => {
    const facetOf: Facet[] = subjects.map((s) => s.facet);
    const fx = buildFacets(index, facetOf);
    const titles = prepareTitles(index);
    const coll = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
    const order = Uint32Array.from({ length: index.n }, (_, i) => i).sort((a, b) => coll.compare(index.t[a]!, index.t[b]!) || a - b);
    return { index, fx, titles, order, rank: seriesRank(index, series, subjects) };
  });
  state.catch(() => (state = null));
  return state.then((s) => ({ n: s.index.n }));
}

async function query(q: Query, all: boolean): Promise<QueryResult | Uint32Array> {
  if (!state) throw new Error('worker not initialised');
  const s = await state;
  return all ? runQuery(s, q, true) : runQuery(s, q, false);
}

async function entities(text: string, limit: number) {
  if (!client || !state) throw new Error('worker not initialised');
  const c = client;
  ents ??= Promise.all([c.entities(), c.json<Subject[]>('subjects.json')]).then(([e, subjects]) =>
    prepareEntities(e, subjects.map((s) => s.parent)),
  );
  return searchEntities(await ents, text, limit);
}

self.onmessage = async (ev: MessageEvent<Request>) => {
  const m = ev.data;
  let res: Response;
  try {
    let result: unknown;
    if (m.op === 'init') result = await init(m.base);
    else if (m.op === 'query') result = await query(m.q, false);
    else if (m.op === 'select') result = await query(m.q, true);
    else result = await entities(m.text, m.limit);
    res = { id: m.id, ok: true, result };
  } catch (e) {
    res = { id: m.id, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  // Ordinals travel as a transferred Uint32Array (no structured-clone copy): `select`'s whole result,
  // and a query's page of rows (engine.svelte.ts turns it back into an array).
  if (res.ok && res.result instanceof Uint32Array) self.postMessage(res, [res.result.buffer]);
  else if (res.ok && m.op === 'query') {
    const r = res.result as QueryResult;
    const rows = Uint32Array.from(r.rows);
    self.postMessage({ ...res, result: { ...r, rows } }, [rows.buffer]);
  } else self.postMessage(res);
};

