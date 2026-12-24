/**
 * Language scopes (concept-static.md#language-scopes): the recordings of one language, narrowed by a
 * chain of a speaker and subjects, at `/languages/<code>` followed by each element's own path:
 * `/languages/en/speakers/64-reb-manis-friedman`, `/languages/en/seforim/w/tanya`,
 * `/languages/en/speakers/64-reb-manis-friedman/seforim/w/tanya`. A reader who enters a language stays
 * in it on every index and list page; the scope ends at a recording, class or series page.
 *
 * - A scope's rows are `listOnce` of the language's rows that are under every element of its chain,
 *   so counts are the ones the interactive site's filter gives.
 * - Entry scopes (one element, one recording or more) are what `/languages/<code>` links: every speaker
 *   and "Speaker not listed", every rebbe, work, genre, chumash, parsha, year, topic, person, calendar
 *   month and named day.
 * - Up to `LIST_MAX` rows a scope is a list; above that an outline, levels tried as a speaker's scopes
 *   try them (a2/scope.ts), with a `speaker` level when the chain has none. A group of `SLICE_MIN` or
 *   more links to the page that holds exactly its rows; the rest is listed inline.
 * - No page is made twice: a scope whose rows are those of the same page in all languages links there.
 *
 * This folder is not a page module; `pages/languages.ts` turns the plan into routes. This module and
 * `list.ts` import each other: the imports are only used inside functions.
 */
import type { Facet, LangCode, Ordinal, SpeakerId, SubjectIndex } from '@tlt/data/types';
import { isRebbe } from '@tlt/data/types';
import { listOnce } from '@tlt/data-client';
import type { Model } from '../../build/contract';
import { catalog, LIST_MAX, PAGE, SLICE_MIN, UNLISTED } from './list';
import { type Elem, elemKey, elemPath, type LevelKind, levelKeys, pageOf, rowSubjects, scopePath, scopePlan } from './scope';

/** The languages that get scope pages. */
export const SCOPED_LANGS: readonly LangCode[] = ['yi', 'he', 'en'];

/** One step of a language scope's chain: a speaker (null: "Speaker not listed"), a subject or a folder. */
export type LElem = Elem | { k: 'sp'; id: SpeakerId | null };
export type LLevelKind = LevelKind | 'speaker';

export interface LangGroup {
  key: LElem;
  /** Rows of the scope in the group = rows on the page `href` opens. */
  n: number;
  href: string;
}
export interface LangLevel {
  kind: LLevelKind;
  groups: LangGroup[];
}

export interface LangScope {
  lang: LangCode;
  chain: LElem[];
  path: string;
  /** What the page counts and lists (`listOnce` of `raw`), ascending ordinal. */
  rows: Ordinal[];
  /** Every row of the language under the chain, copies included: groups are formed from these. */
  raw: Ordinal[];
  /** The scope whose outline created this one (null: an entry scope, which `/languages/<code>` links). */
  parent: string | null;
  /** Null for a list; the outline levels above `LIST_MAX`. */
  outline: LangLevel[] | null;
  /** On an outline: the rows no linked page holds (listed on the page). */
  rest: Ordinal[];
}

export interface LangTarget {
  /** A scope page of this language, or an unscoped page whose recordings are all in it. */
  href: string;
  n: number;
}

export interface LangPlan {
  lang: LangCode;
  /** `listOnce` of every row of the language. */
  rows: Ordinal[];
  /** Every scope page by path. */
  scopes: Map<string, LangScope>;
  /** By chain (`chainKey`): where that chain's recordings are, and which they are. */
  targets: Map<string, LangTarget & { rows: string }>;
}

/** The order of a chain's subjects (a speaker comes first, a folder last). */
const FACET_ORDER: readonly Facet[] = ['genre', 'rebbe', 'work', 'section', 'piece', 'chumash', 'parsha', 'calendar', 'year', 'topic', 'person', 'tag'];
/** Facets whose every subject `/languages/<code>` links (calendar: months and named days, not single days). */
const ENTRY_FACETS: ReadonlySet<Facet> = new Set<Facet>(['rebbe', 'work', 'genre', 'chumash', 'parsha', 'calendar', 'year', 'topic', 'person']);
const isDay = (sid: string): boolean => /^cal:\d\d-\d\d$/.test(sid);

const lkey = (e: LElem): string => (e.k === 'sp' ? `p${e.id ?? -1}` : elemKey(e));
const rank = (model: Model, e: LElem): number => (e.k === 'sp' ? -1 : e.k === 'hm' ? FACET_ORDER.length : FACET_ORDER.indexOf(model.subjects[e.i]!.facet));
const inOrder = (model: Model, chain: readonly LElem[]): LElem[] => [...chain].sort((a, b) => rank(model, a) - rank(model, b));
const chainKey = (chain: readonly LElem[]): string => chain.map(lkey).join('.');
export const lelemPath = (model: Model, e: LElem): string => (e.k === 'sp' ? (e.id === null ? UNLISTED : model.speaker(e.id)!.path) : elemPath(model, e));
const rowsKey = (rows: readonly Ordinal[]): string => [...rows].sort((a, b) => a - b).join(',');

const plans = new WeakMap<Model, Map<LangCode, LangPlan>>();
/** Every subject's rows in all languages, its descendants' included, copies too. */
const bySubjectRows = new WeakMap<Model, Map<SubjectIndex, Ordinal[]>>();

export function langPlan(model: Model): Map<LangCode, LangPlan> {
  let m = plans.get(model);
  if (m) return m;
  // For "is this scope the same page in all languages?".
  const bySubject = new Map<SubjectIndex, Ordinal[]>();
  for (let o = 0; o < model.index.n; o++)
    for (const i of rowSubjects(model, o)) {
      let l = bySubject.get(i);
      if (!l) bySubject.set(i, (l = []));
      l.push(o);
    }
  bySubjectRows.set(model, bySubject);
  m = new Map(SCOPED_LANGS.map((l) => [l, planOf(model, l, bySubject)]));
  plans.set(model, m);
  return m;
}

/** Where a chain's recordings of a language are, or null when it has no page for them. */
export function langHref(model: Model, lang: LangCode, chain: readonly LElem[]): LangTarget | null {
  const t = langPlan(model).get(lang)?.targets.get(chainKey(inOrder(model, chain)));
  return t ? { href: t.href, n: t.n } : null;
}

/** A subject's recordings in one language, on the page of every language. */
export interface SubjectLang {
  lang: LangCode;
  n: number;
  /** The page holding exactly them, or null (a subject `/languages/<code>` does not link). */
  href: string | null;
  /** They are every recording of the subject: there is no other language to narrow to. */
  all: boolean;
}

/** The languages a subject's recordings are in, largest first. */
export function subjectLangs(model: Model, i: SubjectIndex): SubjectLang[] {
  langPlan(model);
  const rows = bySubjectRows.get(model)!.get(i) ?? [];
  const total = listOnce(model.index, rows).length;
  return SCOPED_LANGS.flatMap((lang) => {
    const n = listOnce(model.index, rows.filter((o) => model.index.l[o] === lang)).length;
    if (!n) return [];
    return [{ lang, n, href: langHref(model, lang, [{ k: 's', i }])?.href ?? null, all: n === total }];
  }).sort((a, b) => b.n - a.n);
}

/** The page of a chain when it holds exactly `rows`, or null. */
export function langPage(model: Model, lang: LangCode, chain: readonly LElem[], rows: readonly Ordinal[]): string | null {
  const t = langPlan(model).get(lang)?.targets.get(chainKey(inOrder(model, chain)));
  return t && t.rows === rowsKey(rows) ? t.href : null;
}

function planOf(model: Model, lang: LangCode, bySubject: ReadonlyMap<SubjectIndex, Ordinal[]>): LangPlan {
  const index = model.index;
  const mine: Ordinal[] = [];
  for (let o = 0; o < index.n; o++) if (index.l[o] === lang) mine.push(o);
  const scopes = new Map<string, LangScope>();
  const targets = new Map<string, LangTarget & { rows: string }>();
  /** A speaker's scope pages by their rows. */
  const byRows = new Map<string, string>();
  const queue: LangScope[] = [];

  /** The page for a chain, made and queued when no page holds its recordings yet. */
  const add = (chain: readonly LElem[], raw: Ordinal[], parent: string | null): LangTarget | null => {
    const rows = listOnce(index, raw);
    if (!rows.length) return null;
    const c = inOrder(model, chain);
    const ck = chainKey(c);
    const rk = rowsKey(rows);
    const known = targets.get(ck);
    if (known) {
      if (known.rows !== rk) throw new Error(`language scope ${lang} ${ck}: two row sets for one chain`);
      return known;
    }
    const sp = c[0]!.k === 'sp' ? c[0] : null;
    let href: string | null = null;
    if (c.length === 1) {
      // The same element's page in all languages, when it holds just these.
      const e = c[0]!;
      const all = e.k === 'sp' ? catalog(model, e.id).rows : e.k === 's' ? listOnce(index, bySubject.get(e.i) ?? []) : null;
      if (all && all.length === rows.length && rowsKey(all) === rk) href = lelemPath(model, e);
    } else if (sp) {
      // The speaker's page of this very chain first: two subjects can hold the same rows, and a
      // "Tanya" count should open a page headed Tanya.
      const own = scopePlan(model).scopes.get(scopePath(model, sp.id, c.slice(1) as Elem[]));
      href = (own && rowsKey(own.rows) === rk ? own.path : null) ?? pageOf(model, sp.id, rows) ?? byRows.get(`${sp.id}|${rk}`) ?? null;
    }
    if (!href) {
      href = `/languages/${lang}${c.map((e) => lelemPath(model, e)).join('')}`;
      if (scopes.has(href)) throw new Error(`language scope ${href}: two row sets for one path`);
      const sc: LangScope = { lang, chain: c, path: href, rows, raw, parent, outline: null, rest: [] };
      scopes.set(href, sc);
      queue.push(sc);
      if (sp) byRows.set(`${sp.id}|${rk}`, href);
    }
    const t = { href, n: rows.length, rows: rk };
    targets.set(ck, t);
    return t;
  };

  // 1. Entry scopes: every speaker, then every subject of the entry facets.
  const speakers = new Map<SpeakerId | null, Ordinal[]>();
  const subjects = new Map<SubjectIndex, Ordinal[]>();
  for (const o of mine) {
    const id = index.sp[o] ?? null;
    let l = speakers.get(id);
    if (!l) speakers.set(id, (l = []));
    l.push(o);
    for (const i of rowSubjects(model, o)) {
      let s = subjects.get(i);
      if (!s) subjects.set(i, (s = []));
      s.push(o);
    }
  }
  for (const [id, raw] of speakers) add([{ k: 'sp', id }], raw, null);
  for (const s of model.subjects) {
    const raw = subjects.get(s.i);
    if (raw && ENTRY_FACETS.has(s.facet) && !(s.facet === 'calendar' && isDay(s.sid))) add([{ k: 's', i: s.i }], raw, null);
  }

  // 2. Outline every scope over LIST_MAX; narrower scopes join the queue.
  for (let q = 0; q < queue.length; q++) {
    const sc = queue[q]!;
    if (sc.rows.length <= LIST_MAX) continue;
    const { levels, rest } = outlineOf(model, sc);
    sc.outline = levels.map((lv) => ({
      kind: lv.kind,
      groups: lv.groups.map((g) => {
        // "part" narrows the last element; every other level adds one.
        const chain = lv.kind === 'part' ? [...sc.chain.slice(0, -1), g.key] : [...sc.chain, g.key];
        const t = add(chain, g.raw, sc.path)!;
        return { key: g.key, n: g.n, href: t.href };
      }),
    }));
    sc.rest = rest;
  }
  return { lang, rows: listOnce(index, mine), scopes, targets };
}

interface RawGroup {
  key: LElem;
  raw: Ordinal[];
  n: number;
}

/** The levels of a scope's outline, and the rows no group holds. */
function outlineOf(model: Model, sc: LangScope): { levels: { kind: LLevelKind; groups: RawGroup[] }[]; rest: Ordinal[] } {
  const last = sc.chain[sc.chain.length - 1]!;
  const sp = sc.chain[0]!.k === 'sp' ? sc.chain[0] : null;
  const taken = new Set<Facet>(sc.chain.flatMap((e) => (e.k === 's' ? [model.subjects[e.i]!.facet] : [])));
  const rebbe = !!sp && isRebbe(model.speaker(sp.id));
  const kinds: LLevelKind[] = sp
    ? ['part', 'work', 'parsha', 'year', 'calendar', 'topic', 'person', 'genre', 'rebbe', 'hm']
    : ['part', 'speaker', 'work', 'parsha', 'year', 'calendar', 'topic', 'person', 'genre', 'rebbe'];
  const levels: { kind: LLevelKind; groups: RawGroup[] }[] = [];
  let rest = sc.rows;
  for (const kind of kinds) {
    // Parts and speakers are how these recordings divide: shown however few rows are left.
    const always = !sp && (kind === 'part' || kind === 'speaker');
    if (!always && rest.length <= PAGE) continue;
    if (kind === 'part' ? last.k === 'sp' : kind === 'rebbe' && rebbe) continue;
    if (kind === 'hm' ? sc.chain.some((e) => e.k === 'hm') : kind !== 'part' && kind !== 'speaker' && taken.has(kind)) continue;
    const groups = new Map<string, { key: LElem; raw: Ordinal[] }>();
    for (const o of sc.raw) {
      const keys: LElem[] = kind === 'speaker' ? [{ k: 'sp', id: model.index.sp[o] ?? null }] : levelKeys(model, o, kind, last.k === 'sp' ? undefined : last);
      for (const key of keys) {
        const k = lkey(key);
        let g = groups.get(k);
        if (!g) groups.set(k, (g = { key, raw: [] }));
        g.raw.push(o);
      }
    }
    // A group of at least SLICE_MIN that is not the whole scope gets a page.
    const linked = [...groups.values()]
      .map((g) => ({ ...g, n: listOnce(model.index, g.raw).length }))
      .filter((g) => g.n >= SLICE_MIN && g.n < sc.rows.length);
    if (!linked.length) continue;
    const held = new Set<Ordinal>(linked.flatMap((g) => g.raw));
    const left = rest.filter((o) => !held.has(o));
    if (left.length === rest.length && !always) continue;
    levels.push({ kind, groups: linked });
    rest = left;
  }
  return { levels, rest };
}
