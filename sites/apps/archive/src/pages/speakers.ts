/**
 * `/speakers`, `/speakers/<id>-<slug>` and a speaker's slices `/speakers/<id>-<slug><subject path>`
 * (concept-static.md#speaker-speakersid-slug). A2.
 *
 * - The Rebbe is not one of the speakers (owner decision 23): `rebbeBlock` stands above them, no band or count holds him,
 *   and his pages are not under "Speakers" in the breadcrumb. Sicha Yomi is his own sichos and is under him.
 * - `/speakers`: a sortable table of every speaker with two or more recordings, then the
 *   speakers with one recording as a short list (so the table stays under 200 rows).
 * - A speaker: names, counts, sources, "what he teaches" as an outline (works with their parts,
 *   rebbes, genres, topics, people, parshiyos, days, years), his series, then the recordings.
 *   Up to `OUTLINE_OVER` recordings the page lists them all, grouped by work. Above that the
 *   outline is the way in: every count opens a slice, and only the recordings no slice holds are
 *   listed, each under its own subject.
 * - A slice: one speaker on one subject (`SLICE_MIN` recordings or more), at the speaker's path
 *   followed by the subject's path: `/speakers/58-reb-chaim-shalom-deitch/seforim/w/tanya`. Up to
 *   `LIST_MAX` its rows are grouped by the subject's parts, else by the facet that best splits them,
 *   with a table of contents; 200 a page. Over `LIST_MAX` it is an outline of narrower scopes
 *   (a2/scope.ts: `/speakers/87-the-rebbe/genres/farbrengen/years/5739`).
 * - "Speaker not listed": `/speakers/unlisted` and its slices `/speakers/unlisted<subject path>`
 *   (`unlistedSlices`), the same views.
 * Speakers with no recording get no page (nothing links to them).
 */
import { type Facet, isRebbe, type Ordinal, type Speaker, type SpeakerId, type Subject, type SubjectIndex } from '@tlt/data/types';
import { definePage, type Crumb, type Ctx, type Model, type Route } from '../build/contract';
import { LANG_NAMES, S, SRC_NAMES } from '../build/strings';
import {
  byFacet,
  bySeries,
  type Catalog,
  catalog,
  classOrder,
  countChips,
  deepest,
  facetName,
  type Grouping,
  groupedBlock,
  gridIndex,
  groupSeries,
  pagedWhy,
  subjectId,
  subjectOuter,
  letterOuter,
  rangeOuter,
  seriesTree,
  topWork,
  groupId,
  UNLISTED,
  unlistedSlices,
  isSlice,
  lede,
  nRecordings,
  OUTLINE_OVER,
  type Paged,
  pagedRoutes,
  pageNote,
  pager,
  pageTitle,
  section,
  sliceCount,
  slicePath,
  slicesOf,
  speakerTrail,
  slicePage,
  SLICE_MIN,
  sortGrouped,
  tot,
  totHours,
} from './a2/list';
import { folds, type Sec, secs } from './a2/secs';
import { speakerBlock as zichronosBlock } from './a2/zichronos';
import { basePath, chainSubjects, type Elem, elemKey, LEVELS, type LevelKind, levelKeys, pageOf, type Scope, scopePlan, under } from './a2/scope';


interface SpeakerData {
  kind: 'speaker';
  id: SpeakerId;
}
interface ScopeData extends Paged<string> {
  kind: 'scope';
  /** The scope's path (its key in `scopePlan`). */
  scope: string;
}
type Data = SpeakerData | ScopeData | { kind: 'unlisted' } | null;

const speakersOf = (model: Model): Speaker[] => model.speakers.filter((s) => s.recordings > 0);

/** The Rebbe, on his own, with the collections of his sichos: above the speakers on `/speakers` and the home page. */
export function rebbeBlock(ctx: Ctx, model: Model): string {
  const r = model.speakers.find((s) => s.role === 'rebbe' && s.recordings > 0);
  if (!r) return '';
  const line = (s: Speaker) => `${nRecordings(ctx, tot(s))}, ${ctx.hours(totHours(s))}`;
  const more = model.speakers.filter((s) => s.role === 'rebbe_collection' && s.recordings > 0);
  return (
    `<section class="rebbe-block" aria-labelledby="rebbe-h"><h2 id="rebbe-h">${ctx.link(r)}</h2>` +
    `<p>${ctx.ui('Sichos, maamarim and farbrengens in the Rebbe’s own voice', 'שיחות, מאמרים והתוועדויות בקולו של הרבי')} <span class="count">${line(r)}</span></p>` +
    more.map((s) => `<p>${ctx.link(s)}: ${ctx.ui('a short sicha of the Rebbe for each day', 'שיחה קצרה של הרבי לכל יום')} <span class="count">${line(s)}</span></p>`).join('') +
    `</section>`
  );
}

function index(model: Model, ctx: Ctx, path: string): string {
  const all = speakersOf(model).filter((s) => !isRebbe(s)).sort((a, b) => tot(b) - tot(a) || a.id - b.id);
  const big = all.filter((s) => s.canonical >= 2);
  const small = all.filter((s) => s.canonical < 2);
  const srcs = (s: Speaker) =>
    (Object.keys(s.by_src) as (keyof typeof s.by_src)[])
      .filter((k) => (s.by_src[k] ?? 0) > 0)
      .map((k) => ctx.ui(...(SRC_NAMES[k] ?? [k, k])))
      .join(', ');
  const table = (l: Speaker[]) =>
    `<table data-sort><thead><tr><th scope="col">${ctx.ui(...S.speaker)}</th><th scope="col">${ctx.ui('Recordings', 'הקלטות')}</th>` +
    `<th scope="col">${ctx.ui('Hours', 'שעות')}</th><th scope="col">${ctx.ui(...S.source)}</th></tr></thead><tbody>` +
    l.map((s) => `<tr><td>${ctx.link(s)}</td><td data-v="${tot(s)}">${ctx.count(tot(s))}</td><td data-v="${totHours(s)}">${totHours(s)}</td><td>${srcs(s)}</td></tr>`).join('') +
    `</tbody></table>`;
  // A ranked index: count bands are the natural split. The top band is open, the rest closed.
  const bands: [number, number, readonly [string, string]][] = [
    [500, Infinity, ['500 recordings or more', '500 הקלטות ומעלה']],
    [100, 500, ['100 to 499 recordings', '100 עד 499 הקלטות']],
    [10, 100, ['10 to 99 recordings', '10 עד 99 הקלטות']],
    [2, 10, ['2 to 9 recordings', '2 עד 9 הקלטות']],
  ];
  const groups: Sec[] = bands
    .map(([min, max, label]) => {
      const l = big.filter((s) => tot(s) >= min && tot(s) < max);
      return { id: `g-b${min}`, label: ctx.ui(...label), n: l.length, meta: ctx.ui(`${l.length} speakers`, `${l.length} מגידי שיעור`), body: l.length ? table(l) : '', open: min === 500 };
    })
    .filter((g) => g.n > 0);
  if (small.length)
    groups.push({ id: 'g-b1', label: ctx.ui('One recording', 'הקלטה אחת'), n: small.length, meta: ctx.ui(`${small.length} speakers`, `${small.length} מגידי שיעור`), body: `<ul class="chips">${small.map((s) => `<li>${ctx.link(s)}</li>`).join('')}</ul>` });
  const main =
    `<h1>${ctx.ui(...S.speakers)}</h1>` +
    lede(ctx, [ctx.ui(`${all.length} speakers`, `${all.length} מגידי שיעור`), ctx.ui('counts are distinct recordings, copies left out', 'המספרים ללא עותקים כפולים')]) +
    rebbeBlock(ctx, model) +
    `<div class="groups">${secs(ctx, groups, { closed: true, level: 2 })}</div>` +
    `<p class="more"><a href="${UNLISTED}">${ctx.ui('Recordings with no speaker listed', 'הקלטות ללא מגיד שיעור')}</a></p>`;
  return ctx.layout({
    title: 'Speakers',
    path,
    main,
    crumbs: [{ label: ctx.ui(...S.speakers), name: S.speakers[0] }],
    description: `${all.length} speakers of recorded shiurim in Chassidus`,
    explore: '/speakers',
    bodyClass: 'page-speakers',
  });
}

// ---------------------------------------------------------------------------
// Grouping a speaker's rows
// ---------------------------------------------------------------------------

/** Facets tried, in order, to group rows that the subject's own parts do not split. */
const SPLIT: readonly Facet[] = ['work', 'parsha', 'year', 'calendar', 'topic', 'person', 'genre', 'rebbe'];
/** Facets whose groups read in their own order (years, days, parshiyos), not by size. */
const ORDERED: ReadonlySet<Facet> = new Set<Facet>(['year', 'calendar', 'parsha', 'chumash', 'section']);

const sectionOrd = (model: Model, o: Ordinal) => deepest(model, o, 'section')?.ord ?? 1e9;

/** The part of `s` a row is on (a child of `s` that the row's subjects descend from), or undefined. */
function partOf(model: Model, o: Ordinal, s: Subject): Subject | undefined {
  for (const i of model.index.f[o]!) for (const a of model.ancestors(i)) if (a.parent === s.i) return a;
  return undefined;
}

/** Subjects in reading order: by the `ord` chain from the root (Bereishis before Shemos, 5740 before 5741). */
function readingOrder(model: Model, list: readonly Subject[]): Map<string, number> {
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
function splitRows(ctx: Ctx, model: Model, rows: readonly Ordinal[], s: Subject | undefined, link: (g: Subject) => string | null): Grouping {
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

// ---------------------------------------------------------------------------
// The speaker page
// ---------------------------------------------------------------------------

/** Facets of the outline after the works, with their headings. */
const OUTLINE: readonly [Facet[], [string, string]][] = [
  [['rebbe'], ['Rebbes', 'רבותינו']],
  [['genre'], ['Genres', 'סוגים']],
  [['topic'], ['Topics', 'נושאים']],
  [['person'], ['People', 'אישים']],
  [['chumash', 'parsha'], ['Parshiyos', 'פרשיות']],
  [['calendar'], ['Days of the year', 'ימי השנה']],
  [['year'], ['Years of the text', 'שנות הדברים']],
  [['piece'], ['Maamarim and sichos', 'מאמרים ושיחות']],
];
/** On a short page every rebbe, work, genre and topic is shown, slice or not (its rows are below). */
const SHORT_FACETS: ReadonlySet<Facet> = new Set<Facet>(['rebbe', 'work', 'genre', 'topic']);

/**
 * "What he teaches": every subject with a slice, its count linking to the slice. Works form a
 * tree (a work and its parts). A work that is the whole catalog (a Rambam teacher's Rambam) has
 * no slice but heads its parts. On a short page (`anchors`: the group ids of the list below),
 * rebbes, works, genres and topics with fewer than `SLICE_MIN` recordings are listed too, linked
 * to their group below when the list has one. The Rebbe's own pages have no "Rebbes" block.
 */
function outline(ctx: Ctx, model: Model, sp: Speaker, cat: Catalog, anchors: ReadonlySet<string> | null, indexed = false): string {
  const shown = (s: Subject) =>
    isSlice(cat, s.i) || (s.facet === 'work' && sliceCount(cat, s.i) === cat.rows.length) || (anchors !== null && SHORT_FACETS.has(s.facet));
  const subjects = [...cat.by.keys()].map((i) => model.subjects[i]!).filter(shown);
  const byCount = (a: Subject, b: Subject) => sliceCount(cat, b.i) - sliceCount(cat, a.i) || a.i - b.i;
  const item = (s: Subject) => {
    const n = sliceCount(cat, s.i);
    const href = isSlice(cat, s.i) ? slicePath(sp, s) : anchors?.has(String(s.i)) ? `#${subjectId(s)}` : null;
    const label = href ? `<a href="${ctx.esc(href)}">${ctx.label(s)}</a>` : ctx.label(s);
    return `<li>${label} <span class="count">${ctx.count(n)}</span>`;
  };

  // A tree (works, days, parshiyos): roots are shown subjects with no shown subject of these facets above them,
  // each with its shown descendants one level down.
  const tree = (facets: readonly Facet[]) => {
    const nodes = subjects.filter((x) => facets.includes(x.facet));
    if (!nodes.length) return '';
    const inTree = new Set(nodes.map((w) => w.i));
    const above = (x: Subject): SubjectIndex | null => {
      for (let p = x.parent; p !== null; p = model.subjects[p]!.parent) if (inTree.has(p)) return p;
      return null;
    };
    const ord = facets.some((f) => ORDERED.has(f)) ? readingOrder(model, nodes) : null;
    const sort = (a: Subject, b: Subject) => (ord ? ord.get(String(a.i))! - ord.get(String(b.i))! : byCount(a, b));
    const roots = nodes.filter((w) => above(w) === null).sort(sort);
    const kidsOf = (r: Subject) => nodes.filter((w) => above(w) === r.i).sort(ord ? sort : (a, b) => a.ord - b.ord || byCount(a, b));
    // Roots without parts share one line; a root with parts gets its own.
    if (roots.every((r) => !kidsOf(r).length)) return `<ul class="chips">${roots.map((r) => item(r) + '</li>').join('')}</ul>`;
    return (
      `<ul class="tree">` +
      roots
        .map((r) => {
          const kids = kidsOf(r);
          return item(r) + (kids.length ? `<ul class="chips">${kids.map((k) => item(k) + '</li>').join('')}</ul>` : '') + '</li>';
        })
        .join('') +
      `</ul>`
    );
  };

  const blocks: { head: string; body: string; n: number; closed?: boolean }[] = [];
  const block = (head: string, body: string, closed = false) => {
    if (body) blocks.push({ head, body, n: (body.match(/<li\b/g) ?? []).length, closed });
    return '';
  };
  const chips = (facets: readonly Facet[]) => {
    const list = subjects.filter((s) => facets.includes(s.facet));
    const ordered = facets.some((f) => ORDERED.has(f));
    if (ordered) {
      const ord = readingOrder(model, list);
      list.sort((a, b) => ord.get(String(a.i))! - ord.get(String(b.i))!);
    } else list.sort(byCount);
    return list.length ? `<ul class="chips">${list.map((s) => item(s) + '</li>').join('')}</ul>` : '';
  };
  const langs = new Map<string, number>();
  for (const o of cat.rows) {
    const l = model.index.l[o];
    if (l) langs.set(l, (langs.get(l) ?? 0) + 1);
  }
  const lang = [...langs]
    .sort((a, b) => b[1] - a[1])
    .map(([l, n]) => [`<a href="/languages/${l}">${ctx.ui(...(LANG_NAMES[l] ?? [l, l]))}</a>`, n] as [string, number]);
  // When the list below has its own "On this page" (it names every work group again), the works start closed.
  block(ctx.ui('Seforim', 'ספרים'), tree(['work']), indexed);
  // The Rebbe's own recordings are not divided by rebbe (owner decision 23).
  for (const [f, h] of OUTLINE) if (!(isRebbe(sp) && f.includes('rebbe'))) block(ctx.ui(...h), f.includes('calendar') || f.includes('parsha') ? tree(f) : chips(f));
  block(ctx.ui('Languages', 'שפות'), countChips(ctx, lang));
  // Each kind of subject is a closed block with its count once they pass two screens together.
  return folds(ctx, blocks, { budget: 60 });
}

/** Every series of the speaker, grouped by the top-level work it is on. */
function seriesOf(model: Model, ctx: Ctx, id: SpeakerId): string {
  const list = model.series.filter((s) => s.speaker_id === id);
  const groups = groupSeries(
    list,
    (s) => String(topWork(model, s)?.i ?? ''),
    (k) => (k ? ctx.link(model.subjects[Number(k)]!) : ctx.ui('Not tied to a work', 'ללא ספר')),
  );
  // The page is about the speaker and each line names the work: leave both out of each series title.
  return seriesTree(ctx, model, groups, (s) => ctx.seriesTitle(s, { speaker: id, work: topWork(model, s)?.sid ?? null }) || ctx.seriesTitle(s, { speaker: id }) || ctx.seriesTitle(s), { fold: true });
}

/**
 * The collection's pages dedicated to this speaker (`Model.miniPages`, from the registry's `speaker_pages`):
 * his own site, his teacher page on a topic site (rambam, tanya …), his hemshech courses. `''` when none.
 */
function miniBlock(model: Model, ctx: Ctx, id: SpeakerId): string {
  const pages = model.miniPages(id);
  if (!pages.length) return '';
  const host = `https://${model.site.sites.mini.host}`;
  const li = pages.map((p) => {
    const site = ctx.pick(p.site.he, p.site.en);
    const own = p.title.en === p.site.en && p.title.he === p.site.he;
    return `<a href="${ctx.esc(host + p.path)}">${own ? site : `${site}: ${ctx.pick(p.title.he, p.title.en)}`}</a>`;
  });
  // One line under the lede, as a way out to his pages there (not a section: it is a few links, not content).
  return `<p class="mini-links">${ctx.ui('On the collections site:', 'באתר האוספים:')} ${li.join(' · ')}</p>`;
}

function speakerPage(model: Model, ctx: Ctx, route: Route<SpeakerData>): string {
  const id = route.data.id;
  const sp = model.speaker(id)!;
  const cat = catalog(model, id);
  const long = cat.rows.length > OUTLINE_OVER;
  let what: string;
  let list: string;
  if (long) {
    // Only the rows no slice holds are listed here; the outline reaches the rest.
    // On the Rebbe's page the outline has no rebbes, so a row only they hold is listed.
    const slices = new Set(slicesOf(model, id).filter((s) => !(isRebbe(sp) && s.facet === 'rebbe')).map((s) => s.i));
    // zichronos.app's recordings are held by its hub (Through the year, the index, the listing pages; `zichronosBlock`).
    const rest = cat.rows.filter((o) => model.index.src[o] !== 'zichronos' && !model.index.f[o]!.some((i) => model.ancestors(i).some((a) => slices.has(a.i))));
    const g = splitRows(ctx, model, rest, undefined, (x) => (isSlice(cat, x.i) ? slicePath(sp, x) : null));
    const sorted = sortGrouped(model, rest, g);
    what =
      `<p class="note">${ctx.ui(
        `Too many recordings for one list: pick a sefer or subject. Each count opens only his recordings on it.${rest.length ? ` Subjects with fewer than ${SLICE_MIN} are listed below.` : ''}`,
        `יותר מדי הקלטות לרשימה אחת: בחרו ספר או נושא. כל מספר פותח רק את הקלטותיו בו.${rest.length ? ` נושאים עם פחות מ־${SLICE_MIN} מופיעים למטה.` : ''}`,
      )}</p>` + outline(ctx, model, sp, cat, null);
    let b = groupedBlock(ctx, model, sorted, g, { opts: { speaker: false } });
    // Under the outline the leftovers start closed past 8 rows, in any number of groups (check:heights):
    // the outline above is the page's way in. Since d1-13: Reb Fishel Oster's 17 leftovers in two
    // open groups, and Reb Leibel Altein's 12 in one group under series subheadings, each put the
    // page over two screens.
    if (!b.closed && sorted.length > 8) b = groupedBlock(ctx, model, sorted, g, { opts: { speaker: false }, closed: true });
    list = sorted.length
      ? `<section><h2>${ctx.ui('Other recordings', 'הקלטות נוספות')} <span class="count">${ctx.count(sorted.length)}</span></h2>` + gridIndex(ctx, model, b) + b.html + `</section>`
      : '';
  } else {
    const g: Grouping = {
      ...byFacet(ctx, model, 'work', ctx.ui('Not tied to a work', 'ללא ספר')),
      within: (a: Ordinal, b: Ordinal) => sectionOrd(model, a) - sectionOrd(model, b) || classOrder(model, a, b),
      anchors: true,
      sub: bySeries(ctx, model),
    };
    const sorted = sortGrouped(model, cat.rows, g);
    const b = groupedBlock(ctx, model, sorted, g, { opts: { speaker: false } });
    const index = gridIndex(ctx, model, b);
    what = outline(ctx, model, sp, cat, new Set(sorted.map((o) => g.key(o))), index !== '');
    list = sorted.length ? `<section><h2>${ctx.ui('Recordings', 'הקלטות')}</h2>${index}${b.html}</section>` : '';
  }
  const srcs = (Object.keys(sp.by_src) as (keyof typeof sp.by_src)[]).filter((k) => (sp.by_src[k] ?? 0) > 0);
  const collections = section(
    ctx.ui('Collections of his sichos', 'לקטים משיחותיו'),
    countChips(ctx, model.speakers.filter((s) => s.role === 'rebbe_collection' && s.recordings > 0).map((s): [string, number] => [ctx.link(s), tot(s)])),
  );
  const main =
    `<h1>${ctx.label(sp)}</h1>` +
    lede(ctx, [
      nRecordings(ctx, tot(sp)),
      totHours(sp) > 0 && ctx.hours(totHours(sp)),
      sp.recordings > tot(sp) && ctx.ui(`${ctx.count(sp.recordings)} listings with copies`, `${ctx.count(sp.recordings)} רישומים כולל עותקים`),
      srcs.map((k) => ctx.ui(...(SRC_NAMES[k] ?? [k, k]))).join(', '),
    ]) +
    (sp.role === 'rebbe_collection'
      ? `<p class="note">${ctx.ui('Sichos of the Rebbe, in his own voice: a short selection for each day. The program’s own site is', 'שיחות של הרבי, בקולו: קטע קצר לכל יום. אתר התוכנית:')} <a href="https://thedailysicha.com/" rel="external noopener">thedailysicha.com</a>.</p>`
      : sp.is_person || isRebbe(sp)
      ? ''
      : `<p class="note">${ctx.ui(
          'This entry is not one person: the source sites file these recordings under this name.',
          'רשומה זו אינה אדם אחד: אתרי המקור מתייקים את ההקלטות האלה תחת שם זה.',
        )}</p>`) +
    miniBlock(model, ctx, id) +
    zichronosBlock(ctx, model, id, long) +
    (sp.role === 'rebbe' ? collections : '') +
    section(isRebbe(sp) ? ctx.ui('By subject', 'לפי נושא') : ctx.ui('What he teaches', 'במה הוא עוסק'), what) +
    section(ctx.ui('Series', 'סדרות'), seriesOf(model, ctx, id)) +
    list;
  const nm = sp.name_en ?? sp.name_he ?? `#${sp.id}`;
  return ctx.layout({
    title: nm,
    path: route.path,
    main,
    crumbs: [...speakerTrail(ctx, model, sp), { label: ctx.label(sp), name: nm }],
    description: `${[sp.name_en, sp.name_he].filter(Boolean).join(' · ')}: ${tot(sp)} recordings`,
    explore: `/speakers/${sp.id}`,
    jsonLd: [{ '@context': 'https://schema.org', '@type': sp.is_person || sp.role === 'rebbe' ? 'Person' : 'Organization', name: nm, url: ctx.abs(sp.path) }],
    bodyClass: 'page-speaker',
  });
}


// ---------------------------------------------------------------------------
// Scopes: one speaker (or "Speaker not listed") on one subject, or on a chain of them (a2/scope.ts)
// ---------------------------------------------------------------------------

/** Headings of the outline levels of a scope over `LIST_MAX`. */
const LEVEL_HEAD: Record<LevelKind, readonly [string, string]> = {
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
const ORDERED_LEVEL: ReadonlySet<LevelKind> = new Set<LevelKind>(['part', 'year', 'calendar', 'parsha']);

const speakerName = (model: Model, id: SpeakerId | null): string => {
  const sp = model.speaker(id);
  return sp ? (sp.name_en ?? sp.name_he ?? `#${sp.id}`) : S.noSpeaker[0];
};
const speakerLabel = (ctx: Ctx, model: Model, id: SpeakerId | null): string => {
  const sp = model.speaker(id);
  return sp ? ctx.label(sp) : ctx.ui(...S.noSpeaker);
};
const elemLabel = (ctx: Ctx, model: Model, e: Elem): string => (e.k === 's' ? ctx.label(model.subjects[e.i]!) : ctx.text(model.hmCategory(e.id)?.title ?? `#${e.id}`));
const elemName = (model: Model, e: Elem): string => {
  if (e.k === 'hm') return model.hmCategory(e.id)?.title ?? `#${e.id}`;
  const s = model.subjects[e.i]!;
  return s.label_en ?? s.label_he ?? s.sid;
};

/** Breadcrumbs above a scope: Speakers › speaker › the slices of the subject's ancestors (a slice), or the scopes it was reached from. */
function scopeCrumbs(ctx: Ctx, model: Model, sc: Scope): Crumb[] {
  const plan = scopePlan(model);
  const trail: Crumb[] = [];
  for (let p = plan.scopes.get(sc.parent ?? ''); p; p = plan.scopes.get(p.parent ?? '')) {
    const e = p.chain[p.chain.length - 1]!;
    trail.unshift({ label: elemLabel(ctx, model, e), href: p.path, name: elemName(model, e) });
  }
  const root = plan.scopes.get(trail[0]?.href ?? '') ?? sc;
  const first = root.chain[0]!;
  if (first.k === 's')
    for (const a of model.ancestors(first.i)) {
      if (a.i === first.i) continue;
      const href = pageOf(model, root.sp, catalog(model, root.sp).by.get(a.i) ?? []);
      if (href && href !== basePath(model, root.sp)) trail.unshift({ label: ctx.label(a), href, name: a.label_en ?? a.label_he ?? a.sid });
    }
  const sp = model.speaker(sc.sp);
  const e = sc.chain[sc.chain.length - 1]!;
  return [
    ...speakerTrail(ctx, model, sp),
    { label: speakerLabel(ctx, model, sc.sp), href: sp ? sp.path : UNLISTED, name: speakerName(model, sc.sp) },
    ...trail.sort((a, b) => (a.href ?? '').length - (b.href ?? '').length),
    { label: elemLabel(ctx, model, e), name: elemName(model, e) },
  ];
}

/** Grouping of a scope whose last element is an HM folder: by the folder's own sub-folder (class), the largest first. */
function byFolder(ctx: Ctx, model: Model, folder: number): Grouping {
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

/** The page of a scope: a list (≤ `LIST_MAX`, two pages at most), or its outline and what no linked page holds. */
function scopeView(model: Model, ctx: Ctx, route: Route<ScopeData>): string {
  const sc = scopePlan(model).scopes.get(route.data.scope)!;
  const { page, pages } = route.data;
  const subjects = chainSubjects(model, sc);
  const s = subjects[subjects.length - 1];
  const last = sc.chain[sc.chain.length - 1]!;
  const sp = model.speaker(sc.sp);
  const cat = catalog(model, sc.sp);
  const nm = speakerName(model, sc.sp);
  const title = sc.chain.map((e) => elemName(model, e)).join(' · ');
  const heading = sc.chain.map((e) => elemLabel(ctx, model, e)).join(' · ');
  // The exact page of the scope's rows under a subject, else (a real speaker) his slice of it.
  const link = (g: Subject) => pageOf(model, sc.sp, sc.rows.filter((o) => under(model, o, { k: 's', i: g.i }))) ?? (sp && isSlice(cat, g.i) ? slicePath(sp, g) : null);
  const all = s
    ? `<a href="${ctx.esc(s.path)}">${ctx.ui(`${ctx.label(s)} by all speakers`, `${ctx.label(s)} אצל כל מגידי השיעור`)}</a> <span class="count">${ctx.count(tot(s))}</span>`
    : last.k === 'hm'
      ? `<a href="/sources/hm/${last.id}">${ctx.ui('The whole folder', 'כל התיקייה')}</a>`
      : '';
  let body: string;
  if (sc.outline) {
    const levels = sc.outline
      .map((lv) => {
        const subs = lv.groups.flatMap((g) => (g.key.k === 's' ? [model.subjects[g.key.i]!] : []));
        const ord = ORDERED_LEVEL.has(lv.kind) ? readingOrder(model, subs) : null;
        const groups = [...lv.groups].sort((a, b) =>
          ord && a.key.k === 's' && b.key.k === 's' ? ord.get(String(a.key.i))! - ord.get(String(b.key.i))! : b.n - a.n || (elemKey(a.key) < elemKey(b.key) ? -1 : 1),
        );
        return {
          head: ctx.ui(...LEVEL_HEAD[lv.kind]),
          n: groups.length,
          body: `<ul class="chips">${groups.map((g) => `<li><a href="${ctx.esc(g.href)}">${elemLabel(ctx, model, g.key)}</a> <span class="count">${ctx.count(g.n)}</span></li>`).join('')}</ul>`,
        };
      });
    // What no linked page holds, under the first level (then any other) that names it.
    const kinds = [...sc.outline.map((lv) => lv.kind), ...LEVELS.filter((k) => !sc.outline!.some((lv) => lv.kind === k))];
    const keyOf = new Map<Ordinal, { e: Elem; level: number } | null>();
    for (const o of sc.rest) {
      let hit: { e: Elem; level: number } | null = null;
      for (let k = 0; k < kinds.length && !hit; k++) {
        const e = levelKeys(model, o, kinds[k]!, last).find((x) => !sc.chain.some((c) => elemKey(c) === elemKey(x)));
        if (e) hit = { e, level: k };
      }
      keyOf.set(o, hit);
    }
    const restSubs = [...keyOf.values()].flatMap((x) => (x && x.e.k === 's' ? [model.subjects[x.e.i]!] : []));
    const ord = readingOrder(model, restSubs);
    const g: Grouping = {
      key: (o) => {
        const x = keyOf.get(o);
        return x ? elemKey(x.e) : '';
      },
      head: (k) => {
        if (!k) return ctx.ui('No subject listed', 'ללא נושא');
        const e: Elem = k[0] === 's' ? { k: 's', i: Number(k.slice(1)) } : { k: 'hm', id: Number(k.slice(1)) };
        if (e.k === 's') {
          const href = link(model.subjects[e.i]!);
          if (href) return `<a href="${ctx.esc(href)}">${elemLabel(ctx, model, e)}</a>`;
        }
        return elemLabel(ctx, model, e);
      },
      rank: (k, n) => {
        if (!k) return 1e12;
        const row = sc.rest.find((o) => g.key(o) === k)!;
        const x = keyOf.get(row)!;
        const kind = kinds[x.level]!;
        return x.level * 1e9 + (ORDERED_LEVEL.has(kind) && x.e.k === 's' ? ord.get(String(x.e.i))! : -n);
      },
      within: (a, b) => sectionOrd(model, a) - sectionOrd(model, b) || classOrder(model, a, b),
      row: () => ({ speaker: false }),
      id: (k) => (!k ? 'g-none' : k[0] === 's' ? subjectId(model.subjects[Number(k.slice(1))]) : `g-${k}`),
      sub: bySeries(ctx, model),
      // The groups under the level that names them (parts, parshiyos, years …), as the outline above is.
      outer: {
        key: (k) => (k ? String(keyOf.get(sc.rest.find((o) => g.key(o) === k)!)!.level) : ''),
        head: (lk) => (lk ? ctx.ui(...LEVEL_HEAD[kinds[Number(lk)]!]) : ctx.ui('No subject listed', 'ללא נושא')),
        id: (lk) => `g-lv-${lk ? kinds[Number(lk)] : 'none'}`,
      },
    };
    const sorted = sortGrouped(model, sc.rest, g);
    const rb = groupedBlock(ctx, model, sorted, g, { opts: { speaker: false } });
    body =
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
        : '');
  } else {
    const g = last.k === 'hm' ? byFolder(ctx, model, last.id) : splitRows(ctx, model, sc.rows, s, link);
    const sorted = sortGrouped(model, sc.rows, g);
    const b = groupedBlock(ctx, model, sorted, g, { opts: { speaker: false }, base: sc.path, page });
    body =
      gridIndex(ctx, model, b) +
      `<section><h2>${ctx.ui('Recordings', 'הקלטות')}${pageNote(ctx, page, pages)}</h2>${pages > 1 ? pagedWhy(ctx) : ''}${b.html}${pager(ctx, sc.path, page, pages)}</section>`;
  }
  const main =
    `<h1>${heading} <span class="h-by">${speakerLabel(ctx, model, sc.sp)}</span>${page > 1 ? pageNote(ctx, page, pages) : ''}</h1>` +
    lede(ctx, [subjects.map((x) => facetName(ctx, x.facet)).filter((x, k, l) => l.indexOf(x) === k).join(', '), nRecordings(ctx, sc.rows.length), all]) +
    body;
  const browse = [sp ? `sp=${sp.id}` : '', ...subjects.map((x) => `${x.facet}=${encodeURIComponent(x.slug)}`)].filter(Boolean).join('&');
  return ctx.layout({
    title: pageTitle(`${title} — ${nm}`, page),
    path: route.path,
    main,
    crumbs: scopeCrumbs(ctx, model, sc),
    description: `${title}, ${sp ? `taught by ${nm}` : 'speaker not listed'}: ${sc.rows.length} recordings`,
    explore: `/browse?${browse}`,
    bodyClass: 'page-slice',
  });
}

/** `/speakers/unlisted`: the recordings with no speaker, by the subjects that have an unlisted slice. */
function unlistedPage(model: Model, ctx: Ctx, path: string): string {
  const cat = catalog(model, null);
  const slices = unlistedSlices(model);
  const main =
    `<h1>${ctx.ui(...S.noSpeaker)}</h1>` +
    lede(ctx, [nRecordings(ctx, cat.rows.length), ctx.ui('the source sites name no speaker', 'אתרי המקור אינם מציינים מגיד שיעור')]) +
    `<p class="note">${ctx.ui(
      `Subject pages list these recordings under “Speaker not listed”. Where a subject has too many for its page (more than ${OUTLINE_OVER} recordings, ${SLICE_MIN} or more of them with no speaker), they have a page of their own here:`,
      `דפי הנושאים מציגים הקלטות אלה תחת „מגיד השיעור לא צוין”. נושא שיש בו יותר מדי (יותר מ־${OUTLINE_OVER} הקלטות, ${SLICE_MIN} ומעלה מהן ללא מגיד שיעור) מקבל כאן דף משלו:`,
    )}</p>` +
    countChips(
      ctx,
      slices.map((s) => [`<a href="${ctx.esc(UNLISTED + s.path)}">${ctx.label(s)}</a>`, sliceCount(cat, s.i)]),
    );
  return ctx.layout({
    title: S.noSpeaker[0],
    path,
    main,
    crumbs: [{ label: ctx.ui(...S.speakers), href: '/speakers', name: S.speakers[0] }, { label: ctx.ui(...S.noSpeaker), name: S.noSpeaker[0] }],
    description: `${cat.rows.length} recorded shiurim whose source names no speaker`,
    explore: '/browse',
    bodyClass: 'page-speaker',
  });
}

export default definePage<Data>({
  routes: (model) => [
    { path: '/speakers', data: null },
    { path: UNLISTED, data: { kind: 'unlisted' } },
    ...speakersOf(model).map((sp): Route<Data> => ({ path: sp.path, data: { kind: 'speaker', id: sp.id } })),
    ...[...scopePlan(model).scopes.values()].flatMap((sc): Route<Data>[] =>
      sc.outline
        ? [{ path: sc.path, data: { kind: 'scope', scope: sc.path, item: sc.path, page: 1, pages: 1 } }]
        : pagedRoutes(sc.path, sc.path, sc.rows.length).map((r) => ({ path: r.path, data: { kind: 'scope' as const, scope: sc.path, ...r.data } })),
    ),
  ],
  render: (route, model, ctx) => {
    const d = route.data;
    if (!d) return index(model, ctx, route.path);
    if (d.kind === 'unlisted') return unlistedPage(model, ctx, route.path);
    return d.kind === 'speaker' ? speakerPage(model, ctx, route as Route<SpeakerData>) : scopeView(model, ctx, route as Route<ScopeData>);
  },
});
