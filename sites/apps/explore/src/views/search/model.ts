/** What the search page does with a result, apart from drawing it. */
import type { ClassHit, EntryKind } from '@tlt/data/notes-search';
import type { LangCode, SearchEntity, SeriesId, SpeakerId } from '@tlt/data/types';

/** A kind a visitor can choose; some take in more than one kind of entry. */
export const KINDS = {
  part: { label: ['Parts of a class', 'חלקי שיעור'], of: ['part', 'class'] },
  ask: { label: ['Questions', 'שאלות'], of: ['ask', 'question'] },
  story: { label: ['Stories', 'סיפורים'], of: ['story'] },
  mashal: { label: ['Meshalim and examples', 'משלים ודוגמאות'], of: ['mashal', 'example'] },
  more: { label: ['Other points', 'נקודות נוספות'], of: ['definition', 'vort', 'custom', 'practical', 'textual_note'] },
} as const satisfies Record<string, { label: readonly [string, string]; of: readonly EntryKind[] }>;
export type KindKey = keyof typeof KINDS;
export const KIND_KEYS = Object.keys(KINDS) as KindKey[];

const KEY_OF = new Map<EntryKind, KindKey>(KIND_KEYS.flatMap((k) => KINDS[k].of.map((e) => [e, k] as [EntryKind, KindKey])));

export interface Narrow {
  kind: KindKey | null;
  sp: SpeakerId | null;
  l: LangCode | null;
  se: SeriesId | null;
}
/** What is known of a recording, to narrow by. */
export interface Facts {
  sp: SpeakerId | null;
  l: LangCode | null;
  se: SeriesId | null;
}
/** A choice, and what choosing it shows. */
export interface Choice<T> {
  v: T;
  classes: number;
  moments: number;
}
export interface Narrowed {
  classes: ClassHit[];
  moments: number;
  /** The choices of each filter, counted under the other filters. */
  kinds: Choice<KindKey>[];
  speakers: Choice<SpeakerId>[];
  langs: Choice<LangCode>[];
  series: Choice<SeriesId>[];
}

export function narrow(all: readonly ClassHit[], by: Narrow, facts: (id: string) => Facts | null): Narrowed {
  const kinds = new Map<KindKey, Choice<KindKey>>();
  const speakers = new Map<SpeakerId, Choice<SpeakerId>>();
  const langs = new Map<LangCode, Choice<LangCode>>();
  const series = new Map<SeriesId, Choice<SeriesId>>();
  const add = <T>(m: Map<T, Choice<T>>, v: T | null, moments: number): void => {
    if (v === null || !moments) return;
    const c = m.get(v) ?? { v, classes: 0, moments: 0 };
    c.classes++;
    c.moments += moments;
    m.set(v, c);
  };
  const out: ClassHit[] = [];
  let moments = 0;
  for (const c of all) {
    const f = facts(c.id);
    if (!f) continue;
    const hits = by.kind ? c.hits.filter((h) => KEY_OF.get(h.kind) === by.kind) : c.hits;
    const sp = by.sp === null || f.sp === by.sp;
    const l = by.l === null || f.l === by.l;
    const se = by.se === null || f.se === by.se;
    if (sp && l && se) for (const k of KIND_KEYS) add(kinds, k, c.hits.filter((h) => KEY_OF.get(h.kind) === k).length);
    if (l && se) add(speakers, f.sp, hits.length);
    if (sp && se) add(langs, f.l, hits.length);
    if (sp && l) add(series, f.se, hits.length);
    if (sp && l && se && hits.length) {
      out.push(hits === c.hits ? c : { id: c.id, hits });
      moments += hits.length;
    }
  }
  const sorted = <T>(m: Map<T, Choice<T>>): Choice<T>[] => [...m.values()].sort((a, b) => b.moments - a.moments);
  return { classes: out, moments, kinds: KIND_KEYS.flatMap((k) => kinds.get(k) ?? []), speakers: sorted(speakers), langs: sorted(langs), series: sorted(series) };
}

/** Classes shown first, then at a time, and the most in one list before it is divided by teacher, then by series. */
export const FIRST = 10;
export const STEP = 30;
export const MOST = 100;

/** Rows shown of a class before the rest unfold. */
export const ROWS = 3;

/** This site's page for a person, sefer, subject or series. `slug` is a subject's. */
export function entityHref(e: SearchEntity, slug: (i: number) => { facet: string; slug: string } | undefined): string | null {
  if (e.k === 'speaker') return `/speakers/${e.id}`;
  if (e.k === 'series') return `/browse?se=${encodeURIComponent(String(e.id))}`;
  const s = slug(Number(e.id));
  if (!s) return null;
  if (s.facet === 'work') return `/seforim/${s.slug}`;
  if (s.facet === 'section' || s.facet === 'piece') return `/voices/${s.slug}`;
  return `/browse?${s.facet}=${encodeURIComponent(s.slug)}`;
}
