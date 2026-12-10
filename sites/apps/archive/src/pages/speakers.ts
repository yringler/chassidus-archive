/**
 * `/speakers`, `/speakers/<id>-<slug>` and a speaker's slices `/speakers/<id>-<slug><subject path>`
 * (concept-static.md#speaker-speakersid-slug). A2.
 *
 * - `/speakers`: a sortable table of every speaker with two or more recordings, then the
 *   speakers with one recording as a short list (so the table stays under 200 rows).
 * - A speaker: names, counts, sources, "what he teaches" as an outline (works with their parts,
 *   rebbes, genres, topics, people, parshiyos, days, years), his series, then the recordings.
 *   Up to `OUTLINE_OVER` recordings the page lists them all, grouped by work. Above that the
 *   outline is the way in: every count opens a slice, and only the recordings no slice holds are
 *   listed, each under its own subject.
 * - A slice: one speaker on one subject (`SLICE_MIN` recordings or more), at the speaker's path
 *   followed by the subject's path: `/speakers/58-reb-chaim-shalom-deutch/seforim/w/tanya`. Its
 *   rows are grouped by the subject's parts, else by the facet that best splits them, with a
 *   table of contents; 200 a page.
 * Speakers with no recording get no page (nothing links to them).
 */
import type { Facet, Ordinal, Speaker, SpeakerId, Subject, SubjectIndex } from '@tlt/data/types';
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
  groupedList,
  groupId,
  groupToc,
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
  slicePage,
  SLICE_MIN,
  sortGrouped,
  tot,
  totHours,
} from './a2/list';

const SERIES_SHOWN = 30;

interface SpeakerData {
  kind: 'speaker';
  id: SpeakerId;
}
interface SliceData extends Paged<SubjectIndex> {
  kind: 'slice';
  speaker: SpeakerId;
}
type Data = SpeakerData | SliceData | null;

const speakersOf = (model: Model): Speaker[] => model.speakers.filter((s) => s.recordings > 0);

function index(model: Model, ctx: Ctx, path: string): string {
  const all = speakersOf(model).sort((a, b) => tot(b) - tot(a) || a.id - b.id);
  const big = all.filter((s) => s.canonical >= 2);
  const small = all.filter((s) => s.canonical < 2);
  const srcs = (s: Speaker) =>
    (Object.keys(s.by_src) as (keyof typeof s.by_src)[])
      .filter((k) => s.by_src[k] > 0)
      .map((k) => ctx.ui(...(SRC_NAMES[k] ?? [k, k])))
      .join(', ');
  const table =
    `<table data-sort><thead><tr><th scope="col">${ctx.ui(...S.speaker)}</th><th scope="col">${ctx.ui('Recordings', 'הקלטות')}</th>` +
    `<th scope="col">${ctx.ui('Hours', 'שעות')}</th><th scope="col">${ctx.ui(...S.source)}</th></tr></thead><tbody>` +
    big
      .map(
        (s) =>
          `<tr><td>${ctx.link(s)}</td><td data-v="${tot(s)}">${ctx.count(tot(s))}</td><td data-v="${totHours(s)}">${totHours(s)}</td><td>${srcs(s)}</td></tr>`,
      )
      .join('') +
    `</tbody></table>`;
  const main =
    `<h1>${ctx.ui(...S.speakers)}</h1>` +
    lede(ctx, [ctx.ui(`${all.length} speakers`, `${all.length} מגידי שיעור`), ctx.ui('counts are distinct recordings, copies left out', 'המספרים ללא עותקים כפולים')]) +
    table +
    section(ctx.ui('Speakers with one recording', 'מגידי שיעור עם הקלטה אחת'), small.length ? `<ul class="chips">${small.map((s) => `<li>${ctx.link(s)}</li>`).join('')}</ul>` : '');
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
 * facet). Groups are subject indexes as strings; `''` is "other". Headings link to the speaker's
 * slice of the group's subject when there is one.
 */
function splitRows(ctx: Ctx, model: Model, sp: Speaker, cat: Catalog, rows: readonly Ordinal[], s?: Subject): Grouping {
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
  const order = pick.ordered ? readingOrder(model, [...new Set(rows.map(keyOf))].filter(Boolean).map((k) => model.subjects[Number(k)]!)) : null;
  return {
    key: keyOf,
    head: (k) => {
      if (!k) return s ? ctx.ui('Not in one part', 'לא בחלק מסוים') : ctx.ui('No subject listed', 'ללא נושא');
      const g = model.subjects[Number(k)]!;
      return isSlice(cat, g.i) ? `<a href="${ctx.esc(slicePath(sp, g))}">${ctx.label(g)}</a>` : ctx.label(g);
    },
    rank: (k, n) => (!k ? 1e9 : order ? order.get(k)! : -n),
    within: (a, b) => sectionOrd(model, a) - sectionOrd(model, b) || classOrder(model, a, b),
    row: () => ({ speaker: false }),
    anchors: true,
    sub: bySeries(ctx, model),
  };
}

const tocLabel = (ctx: Ctx, model: Model, s?: Subject) => (k: string) =>
  k ? ctx.label(model.subjects[Number(k)]!) : s ? ctx.ui('Not in one part', 'לא בחלק מסוים') : ctx.ui('No subject listed', 'ללא נושא');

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
 * to their group below when the list has one.
 */
function outline(ctx: Ctx, model: Model, sp: Speaker, cat: Catalog, anchors: ReadonlySet<string> | null): string {
  const shown = (s: Subject) =>
    isSlice(cat, s.i) || (s.facet === 'work' && sliceCount(cat, s.i) === cat.rows.length) || (anchors !== null && SHORT_FACETS.has(s.facet));
  const subjects = [...cat.by.keys()].map((i) => model.subjects[i]!).filter(shown);
  const byCount = (a: Subject, b: Subject) => sliceCount(cat, b.i) - sliceCount(cat, a.i) || a.i - b.i;
  const item = (s: Subject) => {
    const n = sliceCount(cat, s.i);
    const href = isSlice(cat, s.i) ? slicePath(sp, s) : anchors?.has(String(s.i)) ? `#${groupId(String(s.i))}` : null;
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

  const block = (head: string, body: string) => (body ? `<div><dt>${head}</dt><dd>${body}</dd></div>` : '');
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
  const html =
    block(ctx.ui('Seforim', 'ספרים'), tree(['work'])) +
    OUTLINE.map(([f, h]) => block(ctx.ui(...h), f.includes('calendar') || f.includes('parsha') ? tree(f) : chips(f))).join('') +
    block(ctx.ui('Languages', 'שפות'), countChips(ctx, lang));
  return html ? `<dl class="facets outline">${html}</dl>` : '';
}

function seriesOf(model: Model, ctx: Ctx, id: SpeakerId): string {
  const list = model.series.filter((s) => s.speaker_id === id).sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));
  if (!list.length) return '';
  const shown = list.slice(0, SERIES_SHOWN);
  return (
    countChips(
      ctx,
      // The page is about the speaker: leave their name out of each series title.
      shown.map((s) => [ctx.link(s, ctx.seriesTitle(s, { speaker: id }) || ctx.seriesTitle(s)), s.count]),
    ) +
    (list.length > shown.length
      ? `<p class="more">${ctx.ui(`The ${shown.length} largest of ${list.length} series.`, `${shown.length} הגדולות מתוך ${list.length} סדרות.`)} <a href="${ctx.esc(ctx.explore(`/speakers/${id}`))}">${ctx.ui('All of them in the interactive site', 'כולן באתר האינטראקטיבי')}</a></p>`
      : '')
  );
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
    const slices = new Set(slicesOf(model, id).map((s) => s.i));
    const rest = cat.rows.filter((o) => !model.index.f[o]!.some((i) => model.ancestors(i).some((a) => slices.has(a.i))));
    const g = splitRows(ctx, model, sp, cat, rest);
    const sorted = sortGrouped(model, rest, g);
    what =
      `<p class="note">${ctx.ui(
        `Too many recordings for one list: pick a sefer or subject. Each count opens only his recordings on it.${rest.length ? ` Subjects with fewer than ${SLICE_MIN} are listed below.` : ''}`,
        `יותר מדי הקלטות לרשימה אחת: בחרו ספר או נושא. כל מספר פותח רק את הקלטותיו בו.${rest.length ? ` נושאים עם פחות מ־${SLICE_MIN} מופיעים למטה.` : ''}`,
      )}</p>` + outline(ctx, model, sp, cat, null);
    list = sorted.length
      ? `<section><h2>${ctx.ui('Other recordings', 'הקלטות נוספות')} <span class="count">${ctx.count(sorted.length)}</span></h2>` +
        groupToc(ctx, sp.path, sorted, g, tocLabel(ctx, model)) +
        groupedList(ctx, model, sorted, g, { speaker: false }) +
        `</section>`
      : '';
  } else {
    const g: Grouping = {
      ...byFacet(ctx, model, 'work', ctx.ui('Not tied to a work', 'ללא ספר')),
      within: (a: Ordinal, b: Ordinal) => sectionOrd(model, a) - sectionOrd(model, b) || classOrder(model, a, b),
      anchors: true,
      sub: bySeries(ctx, model),
    };
    const sorted = sortGrouped(model, cat.rows, g);
    what = outline(ctx, model, sp, cat, new Set(sorted.map((o) => g.key(o))));
    list = sorted.length ? `<section><h2>${ctx.ui('Recordings', 'הקלטות')}</h2>${groupedList(ctx, model, sorted, g, { speaker: false })}</section>` : '';
  }
  const srcs = (Object.keys(sp.by_src) as (keyof typeof sp.by_src)[]).filter((k) => sp.by_src[k] > 0);
  const main =
    `<h1>${ctx.label(sp)}</h1>` +
    lede(ctx, [
      nRecordings(ctx, tot(sp)),
      totHours(sp) > 0 && ctx.hours(totHours(sp)),
      sp.recordings > tot(sp) && ctx.ui(`${ctx.count(sp.recordings)} listings with copies`, `${ctx.count(sp.recordings)} רישומים כולל עותקים`),
      srcs.map((k) => ctx.ui(...(SRC_NAMES[k] ?? [k, k]))).join(', '),
    ]) +
    (sp.is_person
      ? ''
      : `<p class="note">${ctx.ui(
          'This entry is not one person: the source sites file these recordings under this name.',
          'רשומה זו אינה אדם אחד: אתרי המקור מתייקים את ההקלטות האלה תחת שם זה.',
        )}</p>`) +
    section(ctx.ui('What he teaches', 'במה הוא עוסק'), what) +
    section(ctx.ui('Series', 'סדרות'), seriesOf(model, ctx, id)) +
    list;
  const nm = sp.name_en ?? sp.name_he ?? `#${sp.id}`;
  return ctx.layout({
    title: nm,
    path: route.path,
    main,
    crumbs: [{ label: ctx.ui(...S.speakers), href: '/speakers', name: S.speakers[0] }, { label: ctx.label(sp), name: nm }],
    description: `${[sp.name_en, sp.name_he].filter(Boolean).join(' · ')}: ${tot(sp)} recordings`,
    explore: `/speakers/${sp.id}`,
    jsonLd: [{ '@context': 'https://schema.org', '@type': sp.is_person ? 'Person' : 'Organization', name: nm, url: ctx.abs(sp.path) }],
    bodyClass: 'page-speaker',
  });
}

// ---------------------------------------------------------------------------
// A slice: one speaker on one subject
// ---------------------------------------------------------------------------

function sliceView(model: Model, ctx: Ctx, route: Route<SliceData>): string {
  const { speaker: id, item, page, pages } = route.data;
  const sp = model.speaker(id)!;
  const s = model.subjects[item]!;
  const cat = catalog(model, id);
  const rows = cat.by.get(item)!;
  const base = slicePath(sp, s);
  const g = splitRows(ctx, model, sp, cat, rows, s);
  const sorted = sortGrouped(model, rows, g);
  const nm = sp.name_en ?? sp.name_he ?? `#${sp.id}`;
  const subj = s.label_en ?? s.label_he ?? s.sid;
  // Breadcrumbs: Speakers › the speaker › the subject's ancestors this speaker has slices of › the subject.
  const crumbs: Crumb[] = [
    { label: ctx.ui(...S.speakers), href: '/speakers', name: S.speakers[0] },
    { label: ctx.label(sp), href: sp.path, name: nm },
    ...model
      .ancestors(item)
      .filter((a) => a.i !== item && isSlice(cat, a.i))
      .map((a) => ({ label: ctx.label(a), href: slicePath(sp, a), name: a.label_en ?? a.label_he ?? a.sid })),
    { label: ctx.label(s), name: subj },
  ];
  const all = `<a href="${ctx.esc(s.path)}">${ctx.ui(`${ctx.label(s)} by all speakers`, `${ctx.label(s)} אצל כל מגידי השיעור`)}</a> <span class="count">${ctx.count(tot(s))}</span>`;
  const main =
    `<h1>${ctx.label(s)} <span class="h-by">${ctx.label(sp)}</span>${page > 1 ? pageNote(ctx, page, pages) : ''}</h1>` +
    lede(ctx, [facetName(ctx, s.facet), nRecordings(ctx, rows.length), all]) +
    // A part this speaker has a slice of opens that slice (its own chapters); the rest jump down the list.
    groupToc(ctx, base, sorted, g, tocLabel(ctx, model, s), (k) => (k && isSlice(cat, Number(k)) ? slicePath(sp, model.subjects[Number(k)]!) : null)) +
    `<section><h2>${ctx.ui('Recordings', 'הקלטות')}${pageNote(ctx, page, pages)}</h2>${groupedList(ctx, model, slicePage(sorted, page), g, { speaker: false })}${pager(ctx, base, page, pages)}</section>`;
  return ctx.layout({
    title: pageTitle(`${subj} — ${nm}`, page),
    path: route.path,
    main,
    crumbs,
    description: `${subj} taught by ${nm}: ${rows.length} recordings`,
    explore: `/browse?sp=${sp.id}&${s.facet}=${encodeURIComponent(s.slug)}`,
    bodyClass: 'page-slice',
  });
}

export default definePage<Data>({
  routes: (model) => [
    { path: '/speakers', data: null },
    ...speakersOf(model).flatMap((sp): Route<Data>[] => {
      const cat = catalog(model, sp.id);
      return [
        { path: sp.path, data: { kind: 'speaker', id: sp.id } },
        ...slicesOf(model, sp.id).flatMap((s) =>
          pagedRoutes(slicePath(sp, s), s.i, sliceCount(cat, s.i)).map((r) => ({ path: r.path, data: { kind: 'slice' as const, speaker: sp.id, ...r.data } })),
        ),
      ];
    }),
  ],
  render: (route, model, ctx) => {
    const d = route.data;
    if (!d) return index(model, ctx, route.path);
    return d.kind === 'speaker' ? speakerPage(model, ctx, route as Route<SpeakerData>) : sliceView(model, ctx, route as Route<SliceData>);
  },
});
