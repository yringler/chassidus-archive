/**
 * Browse (X3): the pure part. URL tokens of facet values, the view's own query keys, labels
 * of the non-subject groups, and the filter the engine gets (URL filter plus the local keys).
 *
 * Query keys beyond lib/browse.ts (which drops keys it does not know, so these stay local):
 * - `years=5700-5750` a range of years of the text (an OR of every `year` subject inside it);
 * - `copy=1` only rows that also exist on the other site (group `copy`);
 * - `group=speaker|work|series` group the result list.
 */
import { FACETS, type Facet, type Subject } from '@tlt/data/types';
import type { FacetGroup, FacetValue, Filter } from '@tlt/data-client';

export type Grouping = 'speaker' | 'work' | 'series';
export interface Local {
  years: [number, number] | null;
  copy: boolean;
  group: Grouping | null;
}

const isFacet = (g: string): g is Facet => (FACETS as readonly string[]).includes(g);

/** The query key of a group (`l` is `language`: `lang` is the interface language). */
export const keyOf = (g: FacetGroup): string => (g === 'l' ? 'language' : g);

/** The URL token of a value: a subject's slug, else the value as text. */
export function tokenOf(g: FacetGroup, v: FacetValue, subjects: readonly Subject[]): string {
  if (isFacet(g) && typeof v === 'number') return subjects[v]?.slug ?? String(v);
  return String(v);
}

export function readLocal(q: URLSearchParams): Local {
  const m = /^(\d{4})-(\d{4})$/.exec(q.get('years') ?? '');
  const g = q.get('group');
  return {
    years: m ? [Math.min(+m[1]!, +m[2]!), Math.max(+m[1]!, +m[2]!)] : null,
    copy: q.get('copy') === '1',
    group: g === 'speaker' || g === 'work' || g === 'series' ? g : null,
  };
}

/** Groups open when the user has not opened or closed them (and any group with a selection). */
const DEFAULT_OPEN = new Set<FacetGroup>(['sp', 'rebbe', 'work', 'section', 'genre', 'l']);
export type OpenState = Partial<Record<FacetGroup, boolean>>;
export function isOpen(open: OpenState, g: FacetGroup, f: Filter, local: Local): boolean {
  return open[g] ?? (DEFAULT_OPEN.has(g) || (f[g]?.length ?? 0) > 0 || (g === 'year' && !!local.years));
}
/** The rail's groups (the "More" group, `copy` and `pl`, is always open). */
export const RAIL: readonly FacetGroup[] = ['sp', 'rebbe', 'work', 'section', 'genre', 'parsha', 'calendar', 'year', 'topic', 'person', 'tag', 'piece', 'se', 'l', 'dur', 'src'];

/** Year subjects with their number, ascending. */
export function yearList(subjects: readonly Subject[]): { i: number; y: number }[] {
  return subjects
    .filter((s) => s.facet === 'year' && /^\d{4}$/.test(s.slug))
    .map((s) => ({ i: s.i, y: +s.slug }))
    .sort((a, b) => a.y - b.y);
}

/** The engine filter: the URL's filter plus the local `years` and `copy`. */
export function fullFilter(f: Filter, local: Local, years: readonly { i: number; y: number }[]): Filter {
  const out: Filter = { ...f };
  if (local.years) {
    const [a, b] = local.years;
    const set = new Set<FacetValue>([...(f.year ?? []), ...years.filter((x) => x.y >= a && x.y <= b).map((x) => x.i)]);
    out.year = set.size ? [...set] : [-1];
  }
  if (local.copy) out.copy = [1];
  return out;
}

export const LANGS: Record<string, [string, string]> = { he: ['Hebrew', 'עברית'], yi: ['Yiddish', 'אידיש'], en: ['English', 'אנגלית'] };
export const SRCS: Record<string, [string, string]> = {
  hm: ['Heichal Menachem', 'היכל מנחם'],
  otzer: ['Otzer HaChassidus', 'אוצר החסידות'],
  gurari: ['Rabbi Gourarie’s archive', 'ארכיון הרב גורארי'],
  baras: ['Rabbi Baras’s archive', 'ארכיון הרב בראס'],
};
export const DURS: [string, string][] = [
  ['Under 10 min', 'עד 10 דק׳'],
  ['10–20 min', '10–20 דק׳'],
  ['20–30 min', '20–30 דק׳'],
  ['30–45 min', '30–45 דק׳'],
  ['45–60 min', '45–60 דק׳'],
  ['Over an hour', 'מעל שעה'],
];

// lib/format.ts's formatCount builds an Intl.NumberFormat per call (about 4 ms for the few
// hundred counts of one rail update); these are cached.
const NF = new Map<string, Intl.NumberFormat>();
const nf = (lang: 'en' | 'he', digits: number) => {
  const k = lang + digits;
  let f = NF.get(k);
  if (!f) NF.set(k, (f = new Intl.NumberFormat(lang === 'he' ? 'he-IL' : 'en-US', { maximumFractionDigits: digits })));
  return f;
};
export const num = (n: number, lang: 'en' | 'he' = 'en'): string => nf(lang, 0).format(n);
export const hrs = (h: number, lang: 'en' | 'he' = 'en'): string => nf(lang, 1).format(h);
