/**
 * How a scope (a narrowed set of recordings: a2/scope.ts) is rendered: the grouping of its rows, the
 * names of its chain's elements and of its outline's levels, and the body of its page. Used by
 * `pages/speakers.ts` and `pages/languages.ts` (language scopes: a2/langs.ts). This folder is not a page module.
 */
import { type Facet, isRebbe, type Ordinal, type SpeakerId, type Subject, type SubjectIndex } from '@tlt/data/types';
import type { Ctx, Model } from '../../build/contract';
import { S } from '../../build/strings';
import type { LElem, LLevelKind } from './langs';
import {
  byRound,
  bySeries,
  classOrder,
  deepest,
  type Grouping,
  groupedBlock,
  gridIndex,
  subjectId,
  subjectOuter,
  letterOuter,
  rangeOuter,
  roundSpeakers,
  pagedWhy,
  pageNote,
  pager,
  SLICE_MIN,
  sortGrouped,
} from './list';
import { folds } from './secs';
import { type Elem, elemKey, LEVELS, type LevelKind, levelKeys } from './scope';

/** Facets tried, in order, to group rows that the subject's own parts do not split. */
export const SPLIT: readonly Facet[] = ['work', 'parsha', 'year', 'calendar', 'topic', 'person', 'genre', 'rebbe'];
/** Facets whose groups read in their own order (years, days, parshiyos), not by size. */
export const ORDERED: ReadonlySet<Facet> = new Set<Facet>(['year', 'calendar', 'parsha', 'chumash', 'section']);

export const sectionOrd = (model: Model, o: Ordinal) => deepest(model, o, 'section')?.ord ?? 1e9;

/** The part of `s` a row is on (a child of `s` that the row's subjects descend from), or undefined. */
export function partOf(model: Model, o: Ordinal, s: Subject): Subject | undefined {
  for (const i of model.index.f[o]!) for (const a of model.ancestors(i)) if (a.parent === s.i) return a;
  return undefined;
}

/** Subjects in reading order: by the `ord` chain from the root (Bereishis before Shemos, 5740 before 5741). */
export function readingOrder(model: Model, list: readonly Subject[]): Map<string, number> {
  const chain = (s: Subject) => model.ancestors(s.i).map((a) => a.ord);
  const sorted = [...list].sort((a, b) => {
    const ca = chain(a);
    const cb = chain(b);
    for (let k = 0; k < Math.min(ca.length, cb.length); k++) if (ca[k] !== cb[k]) return ca[k]! - cb[k]!;
    return ca.length - cb.length || (a.sid < b.sid ? -1 : 1);
  });
  return new Map(sorted.map((s, k) => [String(s.i), k]));
}

/**
 * The grouping of a set of rows: by the parts of `s` when they hold at least half of the rows and
 * there are two or more, else by the first facet of `SPLIT` that does (leaving out `s`'s own
 * facet). Groups are subject indexes as strings; `''` is "other". Headings link to `link(subject)`
 * when it gives a page (the speaker's slice of it).
 */
export function splitRows(ctx: Ctx, model: Model, rows: readonly Ordinal[], s: Subject | undefined, link: (g: Subject) => string | null): Grouping {
  // One teacher's classes on a chapter or maamar he taught again and again: by the time he taught it.
  if (s && new Set(rows.map((o) => model.index.sp[o])).size === 1 && roundSpeakers(model, rows, s).size) {
    const g = byRound(ctx, model, rows, s);
    return { key: g.key, head: g.head, rank: g.rank, id: (k) => `g-${k || 'none'}`, row: () => ({ speaker: false }), ordered: true };
  }
  const candidates: { key: (o: Ordinal) => Subject | undefined; ordered: boolean }[] = [];
  if (s) candidates.push({ key: (o) => partOf(model, o, s), ordered: true });
  for (const f of SPLIT) if (f !== s?.facet) candidates.push({ key: (o) => deepest(model, o, f), ordered: ORDERED.has(f) });
  let pick = candidates[candidates.length - 1]!;
  for (const c of candidates) {
    const keys = new Set<SubjectIndex>();
    let hit = 0;
    for (const o of rows) {
      const k = c.key(o);
      if (k && k.i !== s?.i) {
        hit++;
        keys.add(k.i);
      }
    }
    if (keys.size >= 2 && hit * 2 >= rows.length) {
      pick = c;
      break;
    }
  }
  const keyOf = (o: Ordinal) => {
    const k = pick.key(o);
    return k && k.i !== s?.i ? String(k.i) : '';
  };
  const keys = [...new Set(rows.map(keyOf))];
  const order = pick.ordered ? readingOrder(model, keys.filter(Boolean).map((k) => model.subjects[Number(k)]!)) : null;
  // Outer level for many ordered groups: decades or months, else first letters when the order is
  // alphabetical (maamarim by opening words), else runs of ten (chapters).
  const alpha = (() => {
    const ls = keys.filter(Boolean).sort((a, b) => order!.get(a)! - order!.get(b)!).map((k) => model.subjects[Number(k)]!.label_he || '');
    let up = 0;
    for (let i = 1; i < ls.length; i++) if ((ls[i]![0] ?? '') >= (ls[i - 1]![0] ?? '')) up++;
    return up >= 0.9 * (ls.length - 1);
  });
  const outer = pick.ordered
    ? (subjectOuter(ctx, model, keys) ?? (alpha() ? letterOuter(ctx, model, keys) : undefined) ?? rangeOuter(ctx, model, keys, (k) => order!.get(k) ?? 0))
    : undefined;
  return {
    key: keyOf,
    head: (k) => {
      if (!k) return s ? ctx.ui('Not in one part', 'לא בחלק מסוים') : ctx.ui('No subject listed', 'ללא נושא');
      const g = model.subjects[Number(k)]!;
      const href = link(g);
      return href ? `<a href="${ctx.esc(href)}">${ctx.label(g)}</a>` : ctx.label(g);
    },
    rank: (k, n) => (!k ? 1e9 : order ? order.get(k)! : -n),
    within: (a, b) => sectionOrd(model, a) - sectionOrd(model, b) || classOrder(model, a, b),
    row: () => ({ speaker: false }),
    id: (k) => (k ? subjectId(model.subjects[Number(k)]) : 'g-none'),
    ordered: pick.ordered,
    ...(outer ? { outer } : {}),
    sub: bySeries(ctx, model),
  };
}

/** A tie-break between groups of one size. */
const sortKey = (e: LElem): string => (e.k === 'sp' ? `p${e.id ?? -1}` : elemKey(e));

/** Headings of the outline levels of a scope over `LIST_MAX`. */
export const LEVEL_HEAD: Record<LLevelKind, readonly [string, string]> = {
  speaker: ['Speakers', 'מגידי שיעור'],
  part: ['Parts', 'חלקים'],
  work: ['Seforim', 'ספרים'],
  section: ['Sections', 'פרקים'],
  piece: ['Maamarim and sichos', 'מאמרים ושיחות'],
  chumash: ['Chumashim', 'חומשים'],
  parsha: ['Parshiyos', 'פרשיות'],
  year: ['Years of the text', 'שנות הדברים'],
  calendar: ['Months and days', 'חודשים וימים'],
  topic: ['Topics', 'נושאים'],
  person: ['People', 'אישים'],
  genre: ['Genres', 'סוגים'],
  rebbe: ['Rebbes', 'רבותינו'],
  tag: ['Tags', 'תגיות'],
  hm: ['Heichal Menachem folders', 'תיקיות בהיכל מנחם'],
};
/** Levels whose groups read in their own order (parts, years, days, parshiyos), not by size. */
export const ORDERED_LEVEL: ReadonlySet<LLevelKind> = new Set<LLevelKind>(['part', 'year', 'calendar', 'parsha']);

export const speakerName = (model: Model, id: SpeakerId | null): string => {
  const sp = model.speaker(id);
  return sp ? (sp.name_en ?? sp.name_he ?? `#${sp.id}`) : S.noSpeaker[0];
};
export const speakerLabel = (ctx: Ctx, model: Model, id: SpeakerId | null): string => {
  const sp = model.speaker(id);
  return sp ? ctx.label(sp) : ctx.ui(...S.noSpeaker);
};
export const elemLabel = (ctx: Ctx, model: Model, e: LElem): string =>
  e.k === 'sp' ? speakerLabel(ctx, model, e.id) : e.k === 's' ? ctx.label(model.subjects[e.i]!) : ctx.text(model.hmCategory(e.id)?.title ?? `#${e.id}`);
export const elemName = (model: Model, e: LElem): string => {
  if (e.k === 'sp') return speakerName(model, e.id);
  if (e.k === 'hm') return model.hmCategory(e.id)?.title ?? `#${e.id}`;
  const s = model.subjects[e.i]!;
  return s.label_en ?? s.label_he ?? s.sid;
};

/** Grouping of a scope whose last element is an HM folder: by the folder's own sub-folder (class), the largest first. */
export function byFolder(ctx: Ctx, model: Model, folder: number): Grouping {
  const keyOf = (o: Ordinal) => String(levelKeys(model, o, 'part', { k: 'hm', id: folder }).map((e) => (e.k === 'hm' ? e.id : 0))[0] ?? '');
  return {
    key: keyOf,
    head: (k) => {
      if (!k) return ctx.ui('Filed in the folder itself', 'בתיקייה עצמה');
      const u = model.unit(Number(k));
      return u ? ctx.link(u) : ctx.text(model.hmCategory(Number(k))?.title ?? k);
    },
    row: () => ({ speaker: false }),
    id: (k) => `g-h${k || 'none'}`,
    sub: bySeries(ctx, model),
  };
}

/** What `scopeBody` renders: a scope's rows as a list, or its outline and what no linked page holds. */
export interface ScopeBody {
  rows: readonly Ordinal[];
  chain: readonly LElem[];
  /** Null for a list. */
  outline: readonly { kind: LLevelKind; groups: readonly { key: LElem; n: number; href: string }[] }[] | null;
  rest: readonly Ordinal[];
  path: string;
  page: number;
  pages: number;
  /** The page a group heading on a subject opens, or null (a plain label). */
  link: (g: Subject) => string | null;
  /**
   * Overrides the default grouping of a list (the subject's parts or its best facet; a folder's
   * sub-folders) and of what an outline lists inline (by the subjects of its levels).
   */
  grouping?: Grouping;
}

export function scopeBody(ctx: Ctx, model: Model, q: ScopeBody): string {
  const { rows, chain, rest, path, page, pages } = q;
  const subjects = chain.flatMap((e) => (e.k === 's' ? [model.subjects[e.i]!] : []));
  const s = subjects[subjects.length - 1];
  const elems = chain.filter((e): e is Elem => e.k !== 'sp');
  /** The last subject or folder (undefined: a speaker's recordings, not yet narrowed). */
  const last = elems[elems.length - 1];
  if (q.outline) {
    const levels = q.outline
      .map((lv) => {
        const subs = lv.groups.flatMap((g) => (g.key.k === 's' ? [model.subjects[g.key.i]!] : []));
        const ord = ORDERED_LEVEL.has(lv.kind) ? readingOrder(model, subs) : null;
        const groups = [...lv.groups].sort((a, b) =>
          ord && a.key.k === 's' && b.key.k === 's' ? ord.get(String(a.key.i))! - ord.get(String(b.key.i))! : b.n - a.n || (sortKey(a.key) < sortKey(b.key) ? -1 : 1),
        );
        const chips = (l: typeof groups) =>
          l.length ? `<ul class="chips">${l.map((g) => `<li><a href="${ctx.esc(g.href)}">${elemLabel(ctx, model, g.key)}</a> <span class="count">${ctx.count(g.n)}</span></li>`).join('')}</ul>` : '';
        // The Rebbe is not one of the speakers (owner decision 23): his line stands above theirs, out of their count.
        const his = groups.filter((g) => g.key.k === 'sp' && isRebbe(model.speaker(g.key.id)));
        const rest = groups.filter((g) => !his.includes(g));
        return { head: ctx.ui(...LEVEL_HEAD[lv.kind]), n: rest.length, body: chips(his) + chips(rest) };
      });
    const outline = q.outline;
    // What no linked page holds, under the first level (then any other) that names it.
    const levelsHere = outline.flatMap((lv) => (lv.kind === 'speaker' ? [] : [lv.kind]));
    const kinds: LevelKind[] = [...levelsHere, ...LEVELS.filter((k) => !levelsHere.includes(k))];
    const keyOf = new Map<Ordinal, { e: Elem; level: number } | null>();
    for (const o of rest) {
      let hit: { e: Elem; level: number } | null = null;
      for (let k = 0; k < kinds.length && !hit; k++) {
        const e = levelKeys(model, o, kinds[k]!, last).find((x) => !elems.some((c) => elemKey(c) === elemKey(x)));
        if (e) hit = { e, level: k };
      }
      keyOf.set(o, hit);
    }
    const restSubs = [...keyOf.values()].flatMap((x) => (x && x.e.k === 's' ? [model.subjects[x.e.i]!] : []));
    const ord = readingOrder(model, restSubs);
    const series = bySeries(ctx, model);
    // What no level names is grouped by its series, each a group of its own (`r:<series id>`): a teacher's hundreds of talks
    // on one topic would else be one long list under "No subject listed".
    const seriesOf = (k: string): string | null => (k.startsWith('r:') ? k.slice(2) : null);
    const byLevel: Grouping = {
      key: (o) => {
        const x = keyOf.get(o);
        if (x) return elemKey(x.e);
        const id = model.rows[o]!.series_id;
        return id === null ? '' : `r:${id}`;
      },
      head: (k) => {
        if (!k) return ctx.ui('No subject listed', 'ללא נושא');
        const se = seriesOf(k);
        if (se !== null) return series.head(se).replace(/ <span class="count">.*?<\/span>$/, '');
        const e: Elem = k[0] === 's' ? { k: 's', i: Number(k.slice(1)) } : { k: 'hm', id: Number(k.slice(1)) };
        if (e.k === 's') {
          const href = q.link(model.subjects[e.i]!);
          if (href) return `<a href="${ctx.esc(href)}">${elemLabel(ctx, model, e)}</a>`;
        }
        return elemLabel(ctx, model, e);
      },
      rank: (k, n) => {
        if (!k) return 1e12;
        if (seriesOf(k) !== null) return 1e11 - n;
        const row = rest.find((o) => byLevel.key(o) === k)!;
        const x = keyOf.get(row)!;
        const kind = kinds[x.level]!;
        return x.level * 1e9 + (ORDERED_LEVEL.has(kind) && x.e.k === 's' ? ord.get(String(x.e.i))! : -n);
      },
      within: (a, b) => sectionOrd(model, a) - sectionOrd(model, b) || classOrder(model, a, b),
      row: () => ({ speaker: false }),
      id: (k) => (!k ? 'g-none' : seriesOf(k) !== null ? `g-r${seriesOf(k)}` : k[0] === 's' ? subjectId(model.subjects[Number(k.slice(1))]) : `g-${k}`),
      sub: series,
      // The groups under the level that names them (parts, parshiyos, years …), as the outline above is.
      outer: {
        key: (k) => (seriesOf(k) !== null ? 'series' : k ? String(keyOf.get(rest.find((o) => byLevel.key(o) === k)!)!.level) : ''),
        head: (lk) => (lk === 'series' ? ctx.ui('By series', 'לפי סדרה') : lk ? ctx.ui(...LEVEL_HEAD[kinds[Number(lk)]!]) : ctx.ui('No subject listed', 'ללא נושא')),
        id: (lk) => `g-lv-${lk === 'series' ? lk : lk ? kinds[Number(lk)] : 'none'}`,
      },
    };
    const g = q.grouping ?? byLevel;
    const sorted = sortGrouped(model, rest, g);
    const rb = groupedBlock(ctx, model, sorted, g, { opts: { speaker: false } });
    return (
      `<p class="note">${ctx.ui(
        `Too many recordings for one list: pick a group below. Each count opens exactly those recordings.${sorted.length ? ` Groups of fewer than ${SLICE_MIN} are listed below.` : ''}`,
        `יותר מדי הקלטות לרשימה אחת: בחרו קבוצה למטה. כל מספר פותח בדיוק את ההקלטות האלה.${sorted.length ? ` קבוצות של פחות מ־${SLICE_MIN} מופיעות למטה.` : ''}`,
      )}</p>` +
      folds(ctx, levels, { budget: 60 }) +
      (sorted.length
        ? `<section><h2>${ctx.ui('Other recordings', 'הקלטות נוספות')} <span class="count">${ctx.count(sorted.length)}</span></h2>` +
          // One page however long (at most LIST_MAX): every group is on it.
          gridIndex(ctx, model, rb) +
          rb.html +
          `</section>`
        : '')
    );
  }
  const g = q.grouping ?? (last?.k === 'hm' ? byFolder(ctx, model, last.id) : splitRows(ctx, model, rows, s, q.link));
  const sorted = sortGrouped(model, rows, g);
  const b = groupedBlock(ctx, model, sorted, g, { opts: { speaker: false }, base: path, page });
  return (
    gridIndex(ctx, model, b) +
    `<section><h2>${ctx.ui('Recordings', 'הקלטות')}${pageNote(ctx, page, pages)}</h2>${pages > 1 ? pagedWhy(ctx) : ''}${b.html}${pager(ctx, path, page, pages)}</section>`
  );
}
