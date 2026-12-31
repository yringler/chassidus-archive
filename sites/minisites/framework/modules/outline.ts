/**
 * Outlines for long lists (the owner's rule, AGENTS.md "Pagination and counts"): a list of at
 * most LIST_MAX (400) rows is shown in full, on one or two pages of 200. A longer list becomes an
 * outline of narrower pages: the first *level* (month, speaker, book …) that actually splits the
 * rows gives one entry per group of at least GROUP_MIN (10) rows, each linking to a child page that
 * lists exactly the rows it counts; groups under 10 rows and rows the level does not tag stay on
 * the outline page under labeled headings. A child over 400 rows is outlined again with the
 * levels not used yet.
 *
 * A module uses it in two places:
 *
 *   pages():  return outlinePages(ctx, rows, { path, title, vars, levels: outlineParam(p, DEFAULT),
 *                                              leaf: (rs, at) => myPages(rs, at) });
 *   render(): if (isOutline(page.data)) return renderOutline(ctx, page);
 *
 * `leaf` makes the module's own pages for a list of at most 400 rows (or for one no level splits);
 * `at` tells it where it is (path, title, vars, the trail of outline pages above it, the level
 * keys that narrowed it). A route chooses levels with the `outline` param, e.g.
 * `"outline": ["month", "day"]`, or `[{"level": "day", "href": "/d/:key/"}]` to link an existing
 * page instead of making one (only when that page holds exactly the rows counted).
 */
import type { Bilingual, RecordingDetail, Subject } from '@tlt/data/types';
import { esc, pageHead, type PageSpec, type SiteCtx } from '../../build/context';
import { num } from '../shared/format';
import { STRINGS, type StringKey } from '../shared/i18n';
import {
  bySeries, calOrder, chunkGroups, group, partStrip, secId, TRIGGER_ROWS, dayHtml, dayName, hebYear, LIST_MAX, MONTH_ORDER, monthHtml, monthName,
  PAGE_SIZE, pagePath, pagerHtml, pageTitle, seriesName, seriesOrder, seriesTitle, sortInClass, yearNum, type Chunk, type Paging, type Params,
} from './util';

/** Smallest group that gets its own page; smaller groups stay inline. */
export const GROUP_MIN = 10;

export const LEVEL_NAMES = ['month', 'day', 'decade', 'year', 'speaker', 'series', 'part', 'book', 'album', 'playlist', 'person', 'genre', 'letter'] as const;
export type LevelName = (typeof LEVEL_NAMES)[number];

/** The order tried when a route names no levels (a level that does not split is skipped). */
export const DEFAULT_LEVELS: LevelName[] = ['book', 'part', 'speaker', 'series', 'decade', 'year', 'month', 'day', 'genre', 'person', 'album', 'letter'];

/**
 * One way to split rows. Built-in levels come from `level(name)`; a site can pass its own
 * (e.g. a maamar level that links existing piece pages through `href`).
 */
export interface Level {
  name: string;
  /** Group keys of a row (none: the row is "not in any of these"; several: it is in each). */
  keys(r: RecordingDetail): string[];
  /** HTML label of a key (bilingual spans). */
  label(key: string): string;
  /** Plain title of a key, for page titles. */
  title(key: string): Bilingual;
  /** URL segment of the key's child page: `[a-z0-9-]`, unique within the level. */
  slug(key: string): string;
  /** Entry order; default: most rows first. */
  order?(a: string, b: string): number;
  /** Heading over the outline (default: "By <level>"). */
  heading?: string;
  /**
   * An existing page that holds exactly the rows of this key: the entry links there and no
   * child page is made. Absolute (with ctx.base), or null to make a child page.
   */
  href?(key: string, rows: RecordingDetail[]): string | null;
}

/** A route's `outline` param: level names, or `{level, href}` with `:key` in a site path. */
export type OutlineParam = (string | { level: string; href?: string })[];

export type { Crumb } from '../../build/context';
import type { Crumb } from '../../build/context';

/** Where a leaf (or outline) page sits. */
export interface OutlineAt {
  path: string;
  title: Bilingual;
  vars: Record<string, string>;
  /** Outline pages above this one, root first (empty at the root). */
  trail: Crumb[];
  /** Level name → key, for every level that narrowed the rows to this page. */
  keys: Record<string, string>;
  /** HTML label of the last narrowing key (null at the root). */
  label: string | null;
  /**
   * True when the list has over 400 rows and no level splits it (the owner's one exception:
   * plain numbered pages, 200 a page, with a note saying why; trailHtml writes the note).
   */
  unsplit?: boolean;
}

export interface OutlineEntry {
  level: string;
  /** The group key; null for the "not in any of these" page. */
  key: string | null;
  label: string;
  count: number;
  href: string;
}

/** Rows shown on the outline page itself under a heading (key null: rows the level does not tag). */
export interface InlineHead { key: string | null; label: string; count: number }

export interface OutlinePage {
  kind: 'outline';
  level: string;
  heading: string;
  entries: OutlineEntry[];
  /** Inline rows on this page (the outline page pages them, at most two pages). */
  chunks: Chunk<InlineHead>[];
  /** Every inline row (all pages). */
  inline: RecordingDetail[];
  /** Every row under this outline page (what its count says). */
  rows: RecordingDetail[];
  paging: Paging;
  at: OutlineAt;
  /** Whatever the module passed as `extra`. */
  extra?: unknown;
}

export function isOutline(d: unknown): d is OutlinePage {
  return typeof d === 'object' && d !== null && (d as { kind?: unknown }).kind === 'outline';
}

// --- levels ------------------------------------------------------------------

const HEB = 'אבגדהוזחטיכלמנסעפצקרשת';
const HEB_SLUG = ['alef', 'beis', 'gimel', 'daled', 'hei', 'vav', 'zayin', 'ches', 'tes', 'yud', 'kaf', 'lamed', 'mem', 'nun', 'samech', 'ayin', 'pei', 'tzadi', 'kuf', 'reish', 'shin', 'tav'];
const FINALS: Record<string, string> = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };

/** First letter of a title: a Hebrew letter (finals folded), else a Latin letter upper-cased, else null. */
export function firstLetter(t: string): string | null {
  for (const ch of t) {
    const c = FINALS[ch] ?? ch;
    if (HEB.includes(c)) return c;
    if (/[A-Za-z]/.test(c)) return c.toUpperCase();
  }
  return null;
}

const uniq = (xs: string[]) => [...new Set(xs)];
const subjSlug = (ctx: SiteCtx, sid: string) => (ctx.subject(sid)?.slug ?? sid.slice(sid.indexOf(':') + 1)).split('/').pop()!.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'x';
const subjTitle = (ctx: SiteCtx, sid: string): Bilingual => {
  const s = ctx.subject(sid);
  return { he: s?.label_he ?? s?.label_en ?? sid, en: s?.label_en ?? s?.label_he ?? sid };
};
/** Ords from the root down: sorts subjects in tree order across parents. */
function treeOrd(ctx: SiteCtx, sid: string): number[] {
  return ctx.cache(`treeOrd:${sid}`, () => {
    const out: number[] = [];
    let s = ctx.subject(sid);
    while (s) {
      out.unshift(s.ord);
      s = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
    }
    return out;
  });
}
function byTree(ctx: SiteCtx): (a: string, b: string) => number {
  return (a, b) => {
    const x = treeOrd(ctx, a);
    const y = treeOrd(ctx, b);
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return (x[i] as number) - (y[i] as number);
    return x.length - y.length || a.localeCompare(b);
  };
}
/** `work:a/b` for a row's works and sections (`sec:a/b:…`). */
function bookKeys(r: RecordingDetail): string[] {
  const out: string[] = [];
  for (const w of r.work) {
    const parts = w.slice(5).split('/');
    if (parts.length >= 2) out.push(`work:${parts[0]}/${parts[1]}`);
  }
  for (const s of r.section) {
    const path = s.slice(4).split(':')[0] ?? '';
    const parts = path.split('/');
    if (parts.length >= 2) out.push(`work:${parts[0]}/${parts[1]}`);
  }
  return uniq(out);
}
/** The top section under a work (hilchos in Rambam, the chapter in Tanya). */
function partOf(ctx: SiteCtx, sid: string): string | null {
  return ctx.cache(`partOf:${sid}`, () => {
    let s: Subject | undefined = ctx.subject(sid);
    if (!s || s.facet !== 'section') return null;
    for (;;) {
      const up: Subject | undefined = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
      if (!up || up.facet !== 'section') return s.sid;
      s = up;
    }
  });
}
const bi = (en: string, he: string) => (en === he ? `<span dir="auto">${esc(en)}</span>` : `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`);

/** A built-in level by name (`sefer` is another name for `book`). */
export function level(ctx: SiteCtx, name: string): Level {
  switch (name) {
    case 'month': return {
      name,
      keys: (r) => uniq(r.cal.map((c) => /^cal:(\d\d)(-\d\d)?$/.exec(c)?.[1]).filter((x): x is string => !!x)),
      label: (k) => monthHtml(ctx, k),
      title: (k) => monthName(ctx, k),
      slug: (k) => k,
      order: (a, b) => MONTH_ORDER.indexOf(a) - MONTH_ORDER.indexOf(b),
    };
    case 'day': return {
      name,
      keys: (r) => uniq(r.cal.filter((c) => /^cal:\d\d-\d\d$/.test(c)).map((c) => c.slice(4))),
      label: (k) => dayHtml(ctx, `cal:${k}`),
      title: (k) => dayName(ctx, `cal:${k}`),
      slug: (k) => k,
      order: (a, b) => calOrder(`cal:${a}`) - calOrder(`cal:${b}`),
    };
    case 'year': return {
      name,
      keys: (r) => uniq(r.year.map((y) => yearNum(y)).filter((y): y is number => y !== null).map(String)),
      label: (k) => bi(k, hebYear(Number(k))),
      title: (k) => ({ en: k, he: hebYear(Number(k)) }),
      slug: (k) => k,
      order: (a, b) => Number(a) - Number(b),
    };
    case 'decade': return {
      name,
      keys: (r) => uniq(r.year.map((y) => yearNum(y)).filter((y): y is number => y !== null).map((y) => String(Math.floor(y / 10) * 10))),
      label: (k) => bi(`${k}–${Number(k) + 9}`, `${hebYear(Number(k))}–${hebYear(Number(k) + 9)}`),
      title: (k) => ({ en: `${k}–${Number(k) + 9}`, he: `${hebYear(Number(k))}–${hebYear(Number(k) + 9)}` }),
      slug: (k) => `${k}s`,
      order: (a, b) => Number(a) - Number(b),
    };
    case 'speaker': return {
      name,
      keys: (r) => (r.speaker_id === null ? [] : [String(r.speaker_id)]),
      label: (k) => ctx.speakerHtml(Number(k)),
      title: (k) => {
        const p = ctx.speakerPair(Number(k));
        return { he: p?.[0] ?? p?.[1] ?? k, en: p?.[1] ?? p?.[0] ?? k };
      },
      slug: (k) => `t${k}`,
    };
    case 'series': return {
      name,
      keys: (r) => (r.series_id === null ? [] : [r.series_id]),
      label: (k) => {
        const s = ctx.model.series.get(k);
        return s ? seriesTitle(ctx, s) : `<span dir="auto">${esc(k)}</span>`;
      },
      title: (k) => {
        const t = seriesName(ctx, k);
        return { he: t, en: t };
      },
      slug: (k) => `s${k.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`,
      // By number ("Series # 2" before "Series # 10"), not by size.
      order: seriesOrder(ctx),
    };
    case 'book':
    case 'sefer': return {
      name: 'book',
      keys: bookKeys,
      label: (k) => ctx.subjectHtml(k),
      title: (k) => subjTitle(ctx, k),
      slug: (k) => subjSlug(ctx, k),
      order: byTree(ctx),
    };
    case 'part': return {
      name,
      keys: (r) => uniq(r.section.map((s) => partOf(ctx, s)).filter((x): x is string => x !== null)),
      label: (k) => ctx.subjectHtml(k),
      title: (k) => subjTitle(ctx, k),
      slug: (k) => ctx.sectionKey(k).toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
      order: byTree(ctx),
    };
    // The playlists of the teacher's own channel (`drive.playlists`): what is left when no sefer and no series divides his talks.
    case 'playlist': return {
      name,
      keys: (r) => (r.drive?.playlists ?? []).map((p) => `${r.src}|${p.pn}|${p.name}`),
      label: (k) => `<span dir="auto">${esc(k.split('|').slice(2).join('|'))}</span>`,
      title: (k) => {
        const t = k.split('|').slice(2).join('|');
        return { he: t, en: t };
      },
      slug: (k) => `p${k.split('|')[1]}`,
    };
    case 'album': return {
      name,
      keys: (r) => uniq(r.hm_paths.map((p) => p[p.length - 1]).filter((x): x is number => x !== undefined).map(String)),
      label: (k) => `<span dir="auto">${esc(ctx.model.hmCats.get(Number(k))?.title ?? k)}</span>`,
      title: (k) => {
        const t = ctx.model.hmCats.get(Number(k))?.title ?? k;
        return { he: t, en: t };
      },
      slug: (k) => `a${k}`,
    };
    case 'person':
    case 'genre': return {
      name,
      keys: (r) => (name === 'person' ? r.persons : r.genre),
      label: (k) => ctx.subjectHtml(k),
      title: (k) => subjTitle(ctx, k),
      slug: (k) => subjSlug(ctx, k),
    };
    case 'letter': return letterLevel((r) => r.title);
    default: throw new Error(`outline: unknown level "${name}" (one of ${LEVEL_NAMES.join(', ')}, or pass a Level)`);
  }
}

/** A letter level over any text of the row (default: its title). Alef-beis order, then Latin. */
export function letterLevel(text: (r: RecordingDetail) => string | null | undefined, name = 'letter'): Level {
  const idx = (k: string) => (HEB.includes(k) ? HEB.indexOf(k) : 100 + k.charCodeAt(0));
  return {
    name,
    keys: (r) => {
      const l = firstLetter(text(r) ?? '');
      return l ? [l] : [];
    },
    label: (k) => `<span dir="auto">${esc(k)}</span>`,
    title: (k) => ({ he: k, en: k }),
    slug: (k) => (HEB.includes(k) ? (HEB_SLUG[HEB.indexOf(k)] as string) : k.toLowerCase()),
    order: (a, b) => idx(a) - idx(b),
  };
}

/** Levels from a route's `outline` param, else `dflt`. `{level, href}` links `:key` pages of this site. */
export function outlineLevels(ctx: SiteCtx, p: Params, dflt: readonly (string | Level)[] = DEFAULT_LEVELS): Level[] {
  const v = p['outline'];
  if (v === undefined) return dflt.map((x) => (typeof x === 'string' ? level(ctx, x) : x));
  if (!Array.isArray(v)) throw new Error('params.outline must be a list of level names (or {level, href})');
  return (v as OutlineParam).map((x) => {
    if (typeof x === 'string') return level(ctx, x);
    if (!x || typeof x.level !== 'string') throw new Error('params.outline: an entry must be a level name or {level, href}');
    const l = level(ctx, x.level);
    if (x.href) {
      const tpl = x.href;
      if (!tpl.startsWith('/') || !tpl.includes(':key')) throw new Error(`params.outline: href "${tpl}" must be a site path with :key`);
      return { ...l, href: (k: string) => ctx.base + tpl.replace(':key', l.slug(k)) };
    }
    return l;
  });
}

// --- splitting ---------------------------------------------------------------

export interface Split {
  level: Level;
  /** Groups of at least `min` rows (each gets an entry), in the level's order. */
  groups: { key: string; rows: RecordingDetail[] }[];
  /** Rows in no such group: small groups (in level order), then untagged rows (key null). */
  inline: { key: string | null; rows: RecordingDetail[] }[];
}

/**
 * The first level that splits `rows`: at least two groups of `min` or more rows (each smaller
 * than the whole list) that together hold at least half the rows. When no level does, the first
 * level with two such groups whose leftover rows fit on the page (at most `max`). Null when none.
 */
export function splitRows(rows: RecordingDetail[], levels: Level[], o: { min?: number; max?: number } = {}): Split | null {
  const min = o.min ?? GROUP_MIN;
  const max = o.max ?? LIST_MAX;
  let fallback: Split | null = null;
  for (const lv of levels) {
    const m = new Map<string, RecordingDetail[]>();
    const none: RecordingDetail[] = [];
    for (const r of rows) {
      const ks = lv.keys(r);
      if (!ks.length) none.push(r);
      for (const k of ks) {
        const l = m.get(k);
        if (l) l.push(r);
        else m.set(k, [r]);
      }
    }
    const order = (a: [string, RecordingDetail[]], b: [string, RecordingDetail[]]) => (lv.order ? lv.order(a[0], b[0]) : 0) || b[1].length - a[1].length || a[0].localeCompare(b[0]);
    const all = [...m.entries()].sort(order);
    const big = all.filter(([, rs]) => rs.length >= min && rs.length < rows.length);
    if (big.length < 2) continue;
    const covered = new Set<RecordingDetail>();
    for (const [, rs] of big) for (const r of rs) covered.add(r);
    const half = covered.size * 2 >= rows.length;
    if (!half && (fallback || rows.length - covered.size > max)) continue;
    // Inline: each uncovered row once, under its first small key in level order.
    const bigKeys = new Set(big.map(([k]) => k));
    const placed = new Set<RecordingDetail>();
    const inline: Split['inline'] = [];
    for (const [k, rs] of all) {
      if (bigKeys.has(k)) continue;
      const mine = rs.filter((r) => !covered.has(r) && !placed.has(r));
      for (const r of mine) placed.add(r);
      if (mine.length) inline.push({ key: k, rows: mine });
    }
    const rest = none.filter((r) => !placed.has(r));
    if (rest.length) inline.push({ key: null, rows: rest });
    const split: Split = { level: lv, groups: big.map(([key, rs]) => ({ key, rows: rs })), inline };
    if (half) return split;
    fallback = split;
  }
  return fallback;
}

// --- pages -------------------------------------------------------------------

export interface OutlineOpts {
  /** Path of the list (site-relative, ends in `/`). */
  path: string;
  title: Bilingual;
  vars?: Record<string, string>;
  /** Levels to try, in order (default DEFAULT_LEVELS; see outlineLevels for the route param). */
  levels?: (string | Level)[];
  /** Longest list shown in full (default LIST_MAX = 400). */
  max?: number;
  /**
   * Longest top-level list shown in full (default `max`). Lower it to outline a list that would
   * fit on two pages but reads better as narrower pages (e.g. parsha's `/english/` by chumash);
   * the pages under it still use `max`.
   */
  rootMax?: number;
  /** Smallest group with its own page (default GROUP_MIN = 10). */
  min?: number;
  /** The module's own pages for a list it shows in full. */
  leaf: (rows: RecordingDetail[], at: OutlineAt) => PageSpec[];
  /** Carried to every outline page's data (`extra`), for the module's render. */
  extra?: unknown;
  /**
   * Fields copied onto every outline page's data, so a site module that wraps a framework module
   * and reads its page data (`data.key`, `data.sid`, `data.course`) still finds them.
   */
  stamp?: Record<string, unknown>;
}

/**
 * Pages for a list: `leaf` when it has at most `max` rows (or no level splits it), else an
 * outline page at `path` (paged at 200 when its inline rows need it, at most two pages) and
 * the child pages under it, recursively.
 */
export function outlinePages(ctx: SiteCtx, rows: RecordingDetail[], o: OutlineOpts): PageSpec[] {
  const levels = (o.levels ?? DEFAULT_LEVELS).map((x) => (typeof x === 'string' ? level(ctx, x) : x));
  const root: OutlineAt = { path: o.path, title: o.title, vars: o.vars ?? {}, trail: [], keys: {}, label: null };
  return node(ctx, rows, levels, root, o);
}

/** The joined group's key in place of a series id. */
const FEW = '~few';

/** Over twenty small series under an outline: those of six recordings or fewer share one group, under their own subheadings. */
export function joinSmall(inline: Split['inline']): Split['inline'] {
  if (inline.length <= 20) return inline;
  const few = inline.filter((g) => g.key !== null && g.rows.length <= 6);
  if (few.length < 3) return inline;
  const kept = inline.filter((g) => !few.includes(g));
  const at = kept.findIndex((g) => g.key === null);
  const one = { key: FEW, rows: few.flatMap((g) => g.rows) };
  return at < 0 ? [...kept, one] : [...kept.slice(0, at), one, ...kept.slice(at)];
}

function node(ctx: SiteCtx, rows: RecordingDetail[], levels: Level[], at: OutlineAt, o: OutlineOpts): PageSpec[] {
  const max = o.max ?? LIST_MAX;
  const full = at.trail.length === 0 ? (o.rootMax ?? max) : max;
  // Leaf pages under an outline get the narrowing key as their breadcrumb label.
  const leaf = (a: OutlineAt) => o.leaf(rows, a).map((p) => (p.crumb || !a.label ? p : { ...p, crumb: a.label }));
  if (rows.length <= full) return leaf(at);
  const sp = splitRows(rows, levels, { max, ...(o.min !== undefined ? { min: o.min } : {}) });
  if (!sp) {
    // Nothing divides it: paged plainly, with the reason on the page when it runs past one page.
    if (rows.length <= max) return leaf(rows.length > PAGE_SIZE ? { ...at, unsplit: true } : at);
    if (rows.length > LIST_MAX) unsplitLists(ctx).push({ path: at.path, rows: rows.length });
    return leaf({ ...at, unsplit: true });
  }
  const lv = sp.level;
  const rest = levels.filter((l) => l !== lv);
  const out: PageSpec[] = [];
  const entries: OutlineEntry[] = [];
  const here: Crumb = { href: ctx.base + at.path, label: at.label ?? ctx.b(at.title) };
  const childAt = (seg: string, key: string, label: string, title: Bilingual): OutlineAt => ({
    path: `${at.path}${seg}/`,
    title: { en: `${at.title.en} · ${title.en}`, he: `${at.title.he} · ${title.he}` },
    vars: at.vars,
    trail: [...at.trail, here],
    keys: { ...at.keys, [lv.name]: key },
    label,
  });
  for (const g of sp.groups) {
    const label = lv.label(g.key);
    const linked = lv.href ? lv.href(g.key, g.rows) : null;
    if (linked) {
      entries.push({ level: lv.name, key: g.key, label, count: g.rows.length, href: linked });
      continue;
    }
    const c = childAt(lv.slug(g.key), g.key, label, lv.title(g.key));
    entries.push({ level: lv.name, key: g.key, label, count: g.rows.length, href: ctx.base + c.path });
    out.push(...node(ctx, g.rows, rest, c, o));
  }
  let inline = sp.inline;
  const inlineN = inline.reduce((a, g) => a + g.rows.length, 0);
  if (inlineN > max) {
    // Too many loose rows for two pages: they get a page of their own, outlined further.
    const t = { en: STRINGS.noKey[0], he: STRINGS.noKey[1] };
    const label = ctx.t('noKey');
    const c = childAt('other', '', label, t);
    const loose = inline.flatMap((g) => g.rows);
    entries.push({ level: lv.name, key: null, label, count: loose.length, href: ctx.base + c.path });
    out.push(...node(ctx, loose, rest, c, o));
    inline = [];
  }
  if (lv.name === 'series') inline = joinSmall(inline);
  const groups = inline.map((g) => ({
    group: { key: g.key, label: g.key === FEW ? ctx.t('fewSeries') : g.key === null ? ctx.t('noKey') : lv.label(g.key), count: g.rows.length } satisfies InlineHead,
    rows: sortInClass(g.rows),
  }));
  const pages = groups.length ? chunkGroups(ctx, groups, PAGE_SIZE) : [[]];
  // A level's own heading wins; else the built-in string for its name.
  const heading = lv.heading ?? ctx.t(`lvl_${lv.name}` in STRINGS ? (`lvl_${lv.name}` as StringKey) : 'lvl_other');
  const loose = groups.flatMap((g) => g.rows);
  const mine = pages.map((chunks, i): PageSpec => {
    const data: OutlinePage = { ...o.stamp, kind: 'outline', level: lv.name, heading, entries, chunks, inline: loose, rows, paging: { base: at.path, page: i + 1, pages: pages.length }, at, extra: o.extra };
    return { path: pagePath(at.path, i + 1), vars: at.vars, title: pageTitle(at.title, i + 1), data, ...(at.label ? { crumb: at.label } : {}) };
  });
  return [...mine, ...out];
}

/** Lists over 400 rows that no level splits (paged plainly with a note); the build prints them. */
export function unsplitLists(ctx: SiteCtx): { path: string; rows: number }[] {
  return ctx.cache('outline:unsplit', () => [] as { path: string; rows: number }[]);
}

// --- render ------------------------------------------------------------------

/**
 * With `unsplit`, the note that the list is paged plainly because nothing divides it further
 * (`data-paged-why`). The way up is the page's breadcrumb, which the build adds from the URL
 * (the outline pages above are its ancestors), so `trail` no longer renders here.
 */
export function trailHtml(ctx: SiteCtx, trail: Crumb[], unsplit = false): string {
  void trail;
  return unsplit ? `<p class="ms-sub ms-unsplit" data-paged-why>${ctx.t('unsplitNote')}</p>` : '';
}

/** Series of one row on a long page that share one group from this many. */
const SINGLES_MIN = 8;
/** The folded group's id in place of a series id. */
const SINGLES = '~one';

/** A dozen headings or more that nearly all hold one class say nothing: neighbours of one class each share one ("Se'if 1 – Se'if 20"). */
function joinLone(chunks: Chunk<InlineHead>[]): Chunk<InlineHead>[] {
  const lone = (c: Chunk<InlineHead>) => c.group.key !== null && c.group.count === 1;
  if (chunks.length < 12 || chunks.filter(lone).length < 0.8 * chunks.length) return chunks;
  const out: Chunk<InlineHead>[] = [];
  let run: Chunk<InlineHead>[] = [];
  const flush = () => {
    const [a, z] = [run[0], run[run.length - 1]];
    if (a && z) out.push(run.length === 1 ? a : { ...a, group: { ...a.group, label: `${a.group.label} – ${z.group.label}`, count: run.length }, rows: run.flatMap((c) => c.rows) });
    run = [];
  };
  for (const c of chunks) {
    if (lone(c)) run.push(c);
    else {
      flush();
      out.push(c);
    }
  }
  flush();
  return out;
}

/**
 * Inline rows under their headings; rows of two or more series get series subheadings. The page's
 * only group, when long (over TRIGGER_ROWS), is closed into parts: its series as closed groups
 * (series of one row here share one group, "One recording each", when there are SINGLES_MIN or
 * more: a closed group per row is only noise), or runs of 20 when it is one series.
 */
export function inlineHtml(ctx: SiteCtx, given: Chunk<InlineHead>[]): string {
  const chunks = joinLone(given);
  return chunks
    .map((c) => {
      const all = bySeries(c.rows, ctx);
      const long = chunks.length === 1 && c.rows.length > TRIGGER_ROWS;
      const lone = long ? all.filter(([id, rs]) => id && rs.length === 1) : [];
      const fold = lone.length >= SINGLES_MIN;
      const ser: [string | null, RecordingDetail[]][] = fold
        ? [...all.filter(([id, rs]) => id && rs.length > 1), [SINGLES, lone.flatMap(([, rs]) => rs)], ...all.filter(([id]) => !id)]
        : all;
      const body = ser.length > 1
        ? ser.map(([id, rs], k) => {
          const s = id ? ctx.model.series.get(id) : undefined;
          const head = s ? seriesTitle(ctx, s) : ctx.t(id === SINGLES ? 'oneEach' : 'other');
          return long
            ? group(head, ctx.list(rs, { toolbar: false }), { open: false, count: rs.length, id: secId('s-', `${c.group.key ?? 'x'}-${k + 1}`), level: 3 })
            : `<div class="ms-sub"><h4 class="ms-subhead">${head}</h4>${ctx.list(rs, { toolbar: false })}</div>`;
        }).join('')
        : long
          // the page's only group, long and of one series: runs of 20 in closed groups inside it
          ? Array.from({ length: Math.ceil(c.rows.length / 20) }, (_, k) => {
            const rs = c.rows.slice(k * 20, k * 20 + 20);
            return group(`${num(k * 20 + 1)}–${num(k * 20 + rs.length)}`, ctx.list(rs, { toolbar: false }), { open: false, count: rs.length, id: secId('p-', `${c.group.key ?? 'x'}-${k * 20 + 1}`), level: 3 });
          }).join('')
          : ctx.list(c.rows, { toolbar: false });
      const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
      return group(`${c.group.label}${cont}`, body, { count: c.group.count, cls: 'ms-outline-g' });
    })
    .join('');
}

/**
 * The body of an outline page: the trail, the entries (label + count, linking to the page that
 * holds exactly those rows), the inline rows under headings, the pager. No page head.
 */
export function outlineHtml(ctx: SiteCtx, d: OutlinePage): string {
  // Machine keys for the client: the list's level (`data-level`) and each entry's group key
  // (`data-k`: month MM, day MM-DD, a subject sid …), so it can mark today's entry.
  const items = d.entries.map((e) => `<li${e.key !== null ? ` data-k="${esc(e.key)}"` : ''}><a href="${esc(e.href)}"><span class="ms-idx-t">${e.label}</span> <span class="ms-n">${num(e.count)}</span></a></li>`).join('');
  const list = d.paging.page === 1 ? `<section class="ms-outline"><h2>${d.heading}</h2><ul class="ms-index ms-outline-list" data-level="${esc(d.level)}">${items}</ul></section>` : '';
  const pageRows = d.chunks.flatMap((c) => c.rows);
  const inline = pageRows.length
    ? `<section class="ms-outline" data-ms-queue>${d.entries.length ? `<h2>${ctx.t('outlineAlso')} <span class="ms-n">${num(d.inline.length)}</span></h2>` : ''}${pageRows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : ''}${inlineHtml(ctx, d.chunks)}</section>`
    : '';
  return `${trailHtml(ctx, d.at.trail)}${list}${inline}${pagerHtml(ctx, d.paging)}`;
}

/** A whole outline page: head (title + stats of every row under it) and outlineHtml. */
export function renderOutline(ctx: SiteCtx, page: PageSpec, head?: string): string {
  const d = page.data as OutlinePage;
  return `${head ?? pageHead(ctx, ctx.b(d.at.title), ctx.statsHtml(d.rows, true))}${outlineHtml(ctx, d)}`;
}

// --- groups in place (principle 2: a page of 200 rows or fewer collapses in place) -------------

export interface PlaceGroup { key: string | null; label: string; rows: RecordingDetail[] }

/**
 * The rows of one page split by the first level that divides them into groups of at least `min`
 * rows, each row in its first group. With an ordered level (chapters, years, months) a smaller group
 * keeps its own heading in its place in that order (Derech Chaim's chapter 1, two classes, before
 * chapter 3), so only rows with no key of the level go to the trailing "Not in any of these" group;
 * with an unordered one (teachers by count) the small groups go there too. Null when no level splits
 * them. Unlike outlinePages this makes no pages: the caller renders groups.
 */
export function groupInPlace(ctx: SiteCtx, rows: RecordingDetail[], levels: Level[], min = 3): PlaceGroup[] | null {
  const sp = splitRows(rows, levels, { min, max: rows.length });
  if (!sp) return null;
  const seen = new Set<RecordingDetail>();
  const out: PlaceGroup[] = [];
  const ord = sp.level.order?.bind(sp.level);
  const keyed: { key: string; rows: RecordingDetail[] }[] = ord
    ? [...sp.groups, ...sp.inline.filter((g): g is { key: string; rows: RecordingDetail[] } => g.key !== null)].sort((a, b) => ord(a.key, b.key))
    : sp.groups;
  for (const g of keyed) {
    const rs = g.rows.filter((r) => !seen.has(r));
    for (const r of rs) seen.add(r);
    if (rs.length) out.push({ key: g.key, label: sp.level.label(g.key), rows: rs });
  }
  const rest = sp.inline.flatMap((g) => g.rows).filter((r) => !seen.has(r));
  // Too many groups for one screen: neighbours merge into runs ("Chapter 1 – Chapter 5") of about
  // a twelfth of the rows each, in the level's order.
  if (out.length > 16 && !sp.level.order) {
    // Unordered (teachers by count …): the 15 largest, the rest together.
    const tail = out.splice(15);
    out.push({ key: 'more', label: ctx.t('other'), rows: tail.flatMap((g) => g.rows) });
  }
  // So do a dozen or more that nearly all hold one class: a heading for each row says nothing.
  const lone = !!sp.level.order && out.length >= 12 && out.filter((g) => g.rows.length === 1).length >= 0.8 * out.length;
  if (out.length > 16 || lone) {
    const want = Math.max(TRIGGER_ROWS / 2, Math.ceil((rows.length - rest.length) / 12));
    const runs: PlaceGroup[] = [];
    let cur: PlaceGroup[] = [];
    const flush = () => {
      if (!cur.length) return;
      const a = cur[0] as PlaceGroup;
      const z = cur[cur.length - 1] as PlaceGroup;
      runs.push({ key: a.key, label: cur.length > 1 ? `${a.label} – ${z.label}` : a.label, rows: cur.flatMap((g) => g.rows) });
      cur = [];
    };
    for (const g of out) {
      cur.push(g);
      if (cur.reduce((n, x) => n + x.rows.length, 0) >= want) flush();
    }
    flush();
    out.splice(0, out.length, ...runs);
  }
  if (rest.length) out.push({ key: null, label: ctx.t('noKey'), rows: rest });
  // Keep the page's own row order inside each group.
  const at = new Map(rows.map((r, i) => [r, i]));
  for (const g of out) g.rows.sort((a, b) => (at.get(a) ?? 0) - (at.get(b) ?? 0));
  return out.length >= 2 ? out : null;
}

/**
 * Rows of one page as closed-by-rule groups (C2): by the first level that divides them, else in
 * ranges of 20 in order with a part strip (C6). Lists of TRIGGER_ROWS or fewer stay one list.
 */
export function placeGroups(ctx: SiteCtx, rows: RecordingDetail[], levels: Level[]): string {
  if (rows.length <= TRIGGER_ROWS) return ctx.list(rows, { toolbar: false });
  const gs = groupInPlace(ctx, rows, levels);
  if (gs) return gs.map((g) => group(g.label, ctx.list(g.rows, { toolbar: false }), { count: g.rows.length, id: secId('g-', g.key ?? 'other') })).join('');
  const ttl = (r: RecordingDetail) => `<span dir="auto">${esc((r.title.trim() || r.id).slice(0, 48))}</span>`;
  const ps = partStrip(ctx, rows.length, 20);
  return ps.strip + ps.ranges.map((g) => {
    const rs = rows.slice(g.from - 1, g.to);
    const label = `${num(g.from)}–${num(g.to)} <span class="ms-q">${ttl(rs[0] as RecordingDetail)} … ${ttl(rs[rs.length - 1] as RecordingDetail)}</span>`;
    return group(label, ctx.list(rs, { toolbar: false }), { id: g.id, count: rs.length });
  }).join('');
}
