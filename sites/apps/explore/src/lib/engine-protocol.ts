/** Messages between the page (`engine.svelte.ts`) and the search/facet Web Worker (`worker.ts`). */
import type { Ordinal } from '@tlt/data/types';
import type { EntityHit, FacetGroup, FacetValue, Filter } from '@tlt/data-client';

/** `series`: series by series, each in its own order (`series-order.ts`). */
export type Sort = 'relevance' | 'series' | 'title' | 'duration';

export interface Query {
  /** Facet selection: an AND across groups of ORs within a group (`@tlt/data-client` `Filter`). Subject values are subject indexes under their facet's name (`work`, `section`, …). */
  filter?: Filter;
  /** Title text, through the shared normalizer; words are ANDed. */
  text?: string;
  /**
   * Show each recording once (default true; concept-interactive.md: duplicates fold by default): hide
   * non-canonical copies and duplicates, and zichronos pieces whose full recording is in the result.
   */
  canonical?: boolean;
  /** Default `relevance` with text, else `series`. */
  sort?: Sort;
  desc?: boolean;
  /** Page of ordinals to return (default 0, 100). `limit: 0` returns only counts. */
  offset?: number;
  limit?: number;
  /** Facet groups to count (`true`: all). Each value's count leaves its own group out of the filter. */
  counts?: readonly FacetGroup[] | true;
}

export interface QueryResult {
  /** Rows matching. */
  total: number;
  /** The requested page of ordinals, sorted. */
  rows: Ordinal[];
  /** Per group: [value, count] for every value of the group (zero counts included). */
  counts: Partial<Record<FacetGroup, [FacetValue, number][]>>;
  /** Zichronos pieces left out because their full recording is in the result (index `pc`); absent when none. */
  folded?: Ordinal[];
  /** Milliseconds the worker spent. */
  ms: number;
}

export type Request =
  | { id: number; op: 'init'; base: string }
  | { id: number; op: 'query'; q: Query }
  | { id: number; op: 'select'; q: Query }
  | { id: number; op: 'entities'; text: string; limit: number };

export type Response =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: string };

export type { EntityHit, FacetGroup, FacetValue, Filter };
