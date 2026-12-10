/**
 * The Browse filter in the URL (concept-interactive.md: "the filter is the query string"),
 * shared because other views link into Browse ("Open in Browse") and the archive's "Explore
 * this" links come back with it. X3 owns the Browse screen; this is only the encoding.
 *
 *   /browse?work=tanya/likkutei_amarim&section=tanya/likkutei_amarim/27&language=yi&sp=73
 *
 * - A subject facet's key is the facet name (`rebbe`, `work`, `section`, `piece`, `chumash`,
 *   `parsha`, `calendar`, `year`, `genre`, `topic`, `tag`, `person`); its values are
 *   `Subject.slug`s (unique per facet), repeated for an OR.
 * - `sp` speaker id, `language` (`he`|`yi`|`en`; `lang` is the interface language), `src`,
 *   `se` series id, `dur` duration bucket 0–5, `pl=1` playable only.
 * - `q` title text; `copies=1` shows non-canonical copies; `sort`, `desc=1`.
 * - `copy=1` only rows that also exist on the other site (engine group `copy`); `years=5700-5750`
 *   a range of years of the text (Browse turns it into an OR of the `year` subjects inside it);
 *   `group=speaker|work|series` how Browse groups its list.
 */
import { FACETS, type Facet, type Subject } from '@tlt/data/types';
import type { Filter, FacetGroup, FacetValue } from '@tlt/data-client';
import type { Sort } from './engine-protocol';

export interface BrowseState {
  filter: Filter;
  text: string;
  /** Show copies (non-canonical rows). */
  copies: boolean;
  sort: Sort | null;
  desc: boolean;
  /** Only rows in a tier-A cluster (`copy=1`). */
  copy?: boolean;
  /** A range of years of the text, inclusive (`years=A-B`). */
  years?: [number, number] | null;
  /** How Browse groups its list (`group=`). */
  group?: BrowseGrouping | null;
}

export type BrowseGrouping = 'speaker' | 'work' | 'series';

/** The keys beyond the filter: `copy`, `years`, `group`. */
export function readExtras(q: URLSearchParams): { copy: boolean; years: [number, number] | null; group: BrowseGrouping | null } {
  const m = /^(\d{4})-(\d{4})$/.exec(q.get('years') ?? '');
  const g = q.get('group');
  return {
    copy: q.get('copy') === '1',
    years: m ? [Math.min(+m[1]!, +m[2]!), Math.max(+m[1]!, +m[2]!)] : null,
    group: g === 'speaker' || g === 'work' || g === 'series' ? g : null,
  };
}

const NUM: Partial<Record<FacetGroup, true>> = { sp: true, dur: true, pl: true };
const PLAIN: readonly FacetGroup[] = ['sp', 'src', 'se', 'dur', 'pl'];
const SORTS: readonly Sort[] = ['relevance', 'ordinal', 'title', 'duration', 'part'];

/** Subject lookups the encoding needs (`data.subjects`). */
export interface SubjectLookup {
  subjects: readonly Subject[];
  /** slug → subject, per facet (built once by `slugMap`). */
  bySlug: Map<string, Subject>;
}

export function slugMap(subjects: readonly Subject[]): SubjectLookup {
  return { subjects, bySlug: new Map(subjects.map((s) => [`${s.facet}:${s.slug}`, s])) };
}

/** Reads a Browse state from a query string. Unknown slugs are dropped. */
export function readBrowse(q: URLSearchParams, look: SubjectLookup | null): BrowseState {
  const filter: Filter = {};
  if (look)
    for (const f of FACETS) {
      const vs = q.getAll(f).map((slug) => look.bySlug.get(`${f}:${slug}`)?.i).filter((i): i is number => i !== undefined);
      if (vs.length) filter[f] = vs;
    }
  for (const g of PLAIN) {
    const vs = q.getAll(g).filter(Boolean);
    if (vs.length) filter[g] = vs.map((v): FacetValue => (NUM[g] ? Number(v) : v)).filter((v) => v === v);
  }
  const ls = q.getAll('language').filter((v) => v === 'he' || v === 'yi' || v === 'en');
  if (ls.length) filter.l = ls;
  const sort = q.get('sort') as Sort | null;
  return {
    filter,
    text: q.get('q') ?? '',
    copies: q.get('copies') === '1',
    sort: sort && SORTS.includes(sort) ? sort : null,
    desc: q.get('desc') === '1',
    ...readExtras(q),
  };
}

/** Writes a Browse state as a query string (stable key order). */
export function writeBrowse(s: Partial<BrowseState>, look: SubjectLookup | null): URLSearchParams {
  const q = new URLSearchParams();
  const f = s.filter ?? {};
  if (look)
    for (const facet of FACETS) {
      for (const v of f[facet] ?? []) {
        const sub = typeof v === 'number' ? look.subjects[v] : undefined;
        if (sub && sub.facet === facet) q.append(facet, sub.slug);
      }
    }
  for (const v of f.l ?? []) q.append('language', String(v));
  for (const g of PLAIN) for (const v of f[g] ?? []) q.append(g, String(v));
  if (s.text) q.set('q', s.text);
  if (s.copies) q.set('copies', '1');
  if (s.sort) q.set('sort', s.sort);
  if (s.desc) q.set('desc', '1');
  if (s.copy) q.set('copy', '1');
  if (s.years) q.set('years', `${s.years[0]}-${s.years[1]}`);
  if (s.group) q.set('group', s.group);
  return q;
}

/** `/browse?…` for a filter: the "Open in Browse" link. */
export function browseHref(s: Partial<BrowseState>, look: SubjectLookup | null): string {
  const q = writeBrowse(s, look).toString();
  return '/browse' + (q ? '?' + q : '');
}

/** The facet group of a subject (its facet). */
export function groupOf(s: Subject): Facet {
  return s.facet;
}
