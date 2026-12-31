/**
 * `/seforim` and the rebbe, work, section and piece pages under it (concept-static.md#seforim). A2.
 *
 * - `/seforim`: the rebbes in order with their works (parts nested), then works with no rebbe.
 * - `/seforim/<rebbe>/no-sefer`: his recordings that are on no sefer of his (`noSefer`), by year of the text; over two
 *   pages, the years, each a page of its own (`/no-sefer/<year>`). With it, his count is what his sefarim and this link hold.
 * - `/seforim/<rebbe>`: works, speakers, every maamar and sicha (by year of the text over 60), recordings by work.
 * - `/seforim/w/<work>`: parts, sections as a numbered grid (Tanya chapters 1–53) or a list,
 *   pieces, speakers, series, then the recordings by speaker, 200 a page.
 * - `/seforim/s/<section>`: previous / next section, sub-sections, a Tanya chapter's daily Tanya Yomi
 *   portions by cycle (a2/tanya.ts), recordings by speaker.
 * - `/seforim/p/<piece>`: owner and year, every recording of it by speaker.
 */
import type { Ordinal, Subject, SubjectIndex } from '@tlt/data/types';
import { definePage, type Ctx, type Model, type Route } from '../build/contract';
import { S } from '../build/strings';
import { esc } from '../build/html';
import {
  byFacet,
  bySpeaker,
  cellLabel,
  grid,
  isNumbered,
  liveChildren,
  gridIndex,
  groupedBlock,
  lede,
  LIST_MAX,
  nRecordings,
  type Grouping,
  type Paged,
  pagedRoutes,
  pagedWhy,
  pageNote,
  pager,
  pageTitle,
  renderSubject,
  section,
  siblingNav,
  subjectRoutes,
  subjectsWithPages,
  maamarim,
  tot,
  groupSeries,
  seriesTree,
  rebbeKey,
  sortGrouped,
  subjectPlan,
  yearOf,
} from './a2/list';
import { folds, yearGrid } from './a2/secs';
import { portionsBlock } from './a2/tanya';

/** A rebbe's maamarim and sichos over this many are grouped by year (the Rebbe 481, the Rashab 204). */
const PIECES_GROUP_OVER = 60;

/** Pieces as one grid, or over `PIECES_GROUP_OVER` a year grid (C5) over the decades as closed
 * blocks, each year's pieces under its own heading inside ("Year not listed" last). */
function piecesByYear(ctx: Ctx, model: Model, pieces: readonly Subject[]): string {
  if (pieces.length <= PIECES_GROUP_OVER) return grid(ctx, pieces);
  const by = new Map<number, Subject[]>();
  for (const s of pieces) {
    const y = model.piece(s.sid)?.year ?? 0;
    let l = by.get(y);
    if (!l) by.set(y, (l = []));
    l.push(s);
  }
  const years = [...by.keys()].sort((a, b) => (a || 1e9) - (b || 1e9));
  const label = (y: number) => {
    const ys = y ? model.subject(`year:${y}`) : undefined;
    return ys ? ctx.label(ys) : y ? String(y) : ctx.ui('Year not listed', 'שנה לא צוינה');
  };
  const cells = new Map<number, { n: number; href: string; text: string }>();
  for (const y of years) if (y) cells.set(y, { n: by.get(y)!.length, href: `#py-${y}`, text: label(y) });
  const decades = [...new Set(years.map((y) => (y ? Math.floor(y / 10) * 10 : 0)))];
  const blocks = decades.map((d) => {
    const ys = years.filter((y) => (y ? Math.floor(y / 10) * 10 : 0) === d);
    return {
      id: `pd-${d || 'none'}`,
      head: d ? ctx.ui(`${d}s`, `שנות ה־${d}`) : ctx.ui('Year not listed', 'שנה לא צוינה'),
      meta: ctx.ui(`${ys.reduce((n, y) => n + by.get(y)!.length, 0)} maamarim and sichos`, `${ys.reduce((n, y) => n + by.get(y)!.length, 0)} מאמרים ושיחות`),
      body: ys
        .map((y) => {
          const ysub = y ? model.subject(`year:${y}`) : undefined;
          const head = ysub && ysub.recordings > 0 ? ctx.link(ysub) : label(y);
          return `<h4 class="grid-h" id="py-${y}">${head} <span class="count">${ctx.count(by.get(y)!.length)}</span></h4>` + grid(ctx, by.get(y)!);
        })
        .join(''),
    };
  });
  return yearGrid(ctx, cells, { decadeHref: (d) => `#pd-${d}`, label: 'Years' }) + folds(ctx, blocks, { budget: 0 });
}

/** `/seforim/<rebbe>/no-sefer`: `year` null for the whole of it, 0 for "Year not listed". */
interface NoSefer {
  rebbe: SubjectIndex;
  year: number | null;
}
type Data = Paged<SubjectIndex> | Paged<NoSefer> | null;

const NO_SEFER = ['Not tied to a sefer', 'ללא ספר'] as const;
const YEAR_NOT_LISTED = ['Year not listed', 'שנה לא צוינה'] as const;
const noSeferPath = (r: Subject): string => `${r.path}/no-sefer`;

const loose = new WeakMap<Subject, readonly Ordinal[]>();
/** A rebbe's recordings that are on no work of his: a maamar whose sefer the data does not give, a chazara, a niggun. */
function noSefer(model: Model, r: Subject): readonly Ordinal[] {
  let l = loose.get(r);
  if (!l) {
    const his = (o: Ordinal) => model.index.f[o]!.some((i) => model.subjects[i]!.facet === 'work' && model.ancestors(i).some((a) => a.i === r.i));
    loose.set(r, (l = subjectPlan(model, r).list.filter((o) => !his(o))));
  }
  return l;
}
const textYear = (model: Model, o: Ordinal): number => {
  for (const i of model.index.f[o]!) {
    const y = yearOf(model.subjects[i]);
    if (y !== null) return y;
  }
  return 0;
};
function noSeferYears(model: Model, r: Subject): Map<number, Ordinal[]> {
  const by = new Map<number, Ordinal[]>();
  for (const o of noSefer(model, r)) {
    const y = textYear(model, o);
    by.set(y, [...(by.get(y) ?? []), o]);
  }
  return new Map([...by].sort((a, b) => (a[0] || 1e9) - (b[0] || 1e9)));
}

function noSeferRoutes(model: Model): Route<Paged<NoSefer>>[] {
  return liveChildren(model, null, 'rebbe').flatMap((r) => {
    const n = noSefer(model, r).length;
    if (!n) return [];
    const all = { rebbe: r.i, year: null };
    if (n <= LIST_MAX) return pagedRoutes(noSeferPath(r), all, n);
    return [
      ...pagedRoutes(noSeferPath(r), all, 1),
      ...[...noSeferYears(model, r)].flatMap(([y, os]) => pagedRoutes(`${noSeferPath(r)}/${y || 'none'}`, { rebbe: r.i, year: y }, os.length)),
    ];
  });
}

function noSeferPage(model: Model, ctx: Ctx, route: Route<Paged<NoSefer>>): string {
  const { item, page, pages } = route.data;
  const r = model.subjects[item.rebbe]!;
  const years = noSeferYears(model, r);
  const yearLabel = (y: number): string => {
    const s = y ? model.subject(`year:${y}`) : undefined;
    return s ? ctx.label(s) : ctx.ui(...YEAR_NOT_LISTED);
  };
  const list = item.year === null ? noSefer(model, r) : years.get(item.year)!;
  const outline = item.year === null && list.length > LIST_MAX;
  const base = item.year === null ? noSeferPath(r) : `${noSeferPath(r)}/${item.year || 'none'}`;
  let body: string;
  if (outline) {
    const cells = new Map([...years].filter(([y]) => y).map(([y, os]) => [y, { n: os.length, href: `${base}/${y}`, text: yearLabel(y) }]));
    const none = years.get(0);
    body =
      `<p class="note">${ctx.ui('Too many recordings for one list: pick the year the text was said.', 'יותר מדי הקלטות לרשימה אחת: בחרו את השנה שבה נאמר הטקסט.')}</p>` +
      yearGrid(ctx, cells, { label: 'Years' }) +
      (none ? `<ul class="chips grid"><li><a class="chip" href="${base}/none">${ctx.ui(...YEAR_NOT_LISTED)} <span class="count">${ctx.count(none.length)}</span></a></li></ul>` : '');
  } else {
    const g: Grouping = item.year === null ? { ...byFacet(ctx, model, 'year', ctx.ui(...YEAR_NOT_LISTED), (x) => yearOf(x) ?? 1e9), ordered: true } : bySpeaker(ctx, model, r);
    const all = sortGrouped(model, list, g);
    const block = groupedBlock(ctx, model, all, g, { base, page });
    body = (pages > 1 ? pagedWhy(ctx) : '') + gridIndex(ctx, model, block) + block.html + pager(ctx, base, page, pages);
  }
  const en = `${r.label_en ?? r.sid}: not tied to a sefer`;
  const head = `${ctx.label(r)}: ${ctx.ui(...NO_SEFER)}${item.year === null ? '' : `, ${yearLabel(item.year)}`}`;
  const self = { label: ctx.ui(...NO_SEFER), name: NO_SEFER[0] };
  return ctx.layout({
    title: pageTitle(item.year === null ? en : `${en}, ${item.year || 'year not listed'}`, page),
    path: route.path,
    main:
      `<h1>${head}${pageNote(ctx, page, pages)}</h1>` +
      lede(ctx, [nRecordings(ctx, list.length)]) +
      `<p class="intro">${ctx.ui('Classes on his maamarim and sichos for which no sefer is given.', 'שיעורים על מאמריו ושיחותיו שלא צוין להם ספר.')}</p>` +
      body,
    crumbs: [
      ...ctx.crumbs(r).slice(0, -1),
      { label: ctx.label(r), name: r.label_en ?? r.sid, href: r.path },
      ...(item.year === null ? [self] : [{ ...self, href: noSeferPath(r) }, { label: yearLabel(item.year), name: item.year ? String(item.year) : YEAR_NOT_LISTED[0] }]),
    ],
    description: `${en}: ${list.length} recordings`,
    explore: `/browse?rebbe=${encodeURIComponent(r.slug)}`,
    bodyClass: 'page-subject page-no-sefer',
  });
}

/** A section's cell in a list of its siblings: the data's short label when it has one (`Subject.short`: a Melukat
 * volume without the work's name, a Sefer HaMaamarim year `תרנ"ט`), else the usual cell. */
const shortCell = (ctx: Ctx) => (s: Subject): string =>
  s.short && s.n == null ? ctx.pick(s.short.he ?? s.label_he, s.short.en ?? s.label_en) || cellLabel(ctx, s) : cellLabel(ctx, s);

/** Works as a nested list (parts under their work) with counts; `rest`: a last item. A work under its rebbe goes by its
 * short label where it has one (`Subject.short`: "Sefer HaMaamarim", without his name again). */
function workTree(ctx: Ctx, model: Model, works: readonly Subject[], rest = ''): string {
  if (!works.length && !rest) return '';
  return (
    `<ul class="works">` +
    works
      .map((w) => {
        const parts = liveChildren(model, w.i, 'work');
        return `<li>${ctx.link(w, w.short ? ctx.pick(w.short.he ?? w.label_he, w.short.en ?? w.label_en) : undefined)} <span class="count">${ctx.count(tot(w))}</span>${workTree(ctx, model, parts)}</li>`;
      })
      .join('') +
    rest +
    `</ul>`
  );
}

/** A rebbe's works, then his recordings on none of them. */
function rebbeWorks(ctx: Ctx, model: Model, r: Subject): string {
  const n = noSefer(model, r).length;
  return workTree(ctx, model, liveChildren(model, r.i, 'work'), n ? `<li><a href="${noSeferPath(r)}">${ctx.ui(...NO_SEFER)}</a> <span class="count">${ctx.count(n)}</span></li>` : '');
}

/** Every series on the work (or its parts), grouped by speaker: a speaker with several series gets them under one line. */
function seriesOf(ctx: Ctx, model: Model, sid: string): string {
  const w = model.subject(sid);
  const under = (x: string | null) => !!x && (x === sid || (w ? model.ancestors(model.subject(x)?.i ?? -1).some((a) => a.i === w.i) : false));
  const list = model.series.filter((s) => under(s.work));
  const groups = groupSeries(
    list,
    (s) => String(s.speaker_id ?? ''),
    (k) => {
      const sp = k ? model.speaker(Number(k)) : undefined;
      return sp ? ctx.link(sp, ctx.pick(sp.name_he, sp.name_en)) : ctx.ui(...S.noSpeaker);
    },
    (k) => rebbeKey(model, k),
  );
  // The page is about the work and each line names the speaker: the title keeps only what is left of the path.
  return seriesTree(ctx, model, groups, (s) => ctx.seriesTitle(s, { work: sid, speaker: s.speaker_id }) || ctx.seriesTitle(s));
}

function index(model: Model, ctx: Ctx, path: string): string {
  const rebbes = liveChildren(model, null, 'rebbe');
  const loose = liveChildren(model, null, 'work');
  const main =
    `<h1>${ctx.ui(...S.seforim)}</h1>` +
    `<p class="intro">${ctx.ui('By rebbe, then work, part, section and maamar or sicha. A class on a text printed in two sefarim is counted in both.', 'לפי רבי, ספר, חלק, פרק ומאמר או שיחה. שיעור על טקסט שנדפס בשני ספרים נמנה בשניהם.')}</p>` +
    folds(
      ctx,
      [
        ...rebbes.map((r) => ({ head: ctx.link(r), n: tot(r), body: rebbeWorks(ctx, model, r) })),
        { head: ctx.ui('Other works', 'ספרים נוספים'), n: null, body: workTree(ctx, model, loose) },
      ],
      { level: 2, budget: 30 },
    );
  return ctx.layout({
    title: 'Seforim',
    path,
    main,
    crumbs: [{ label: ctx.ui(...S.seforim), name: S.seforim[0] }],
    description: 'Recorded shiurim by sefer: rebbe, work, section, maamar.',
    explore: '/seforim',
    bodyClass: 'page-seforim',
  });
}

function rebbePage(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>): string {
  const s = model.subjects[route.data.item]!;
  const pieces = maamarim(model, s.i).sort((a, b) => tot(b) - tot(a) || a.ord - b.ord);
  const works = liveChildren(model, s.i, 'work');
  const top = folds(
    ctx,
    [
      { head: ctx.ui('Works', 'ספרים'), n: works.length, body: rebbeWorks(ctx, model, s) },
      { head: ctx.ui('Maamarim and sichos', 'מאמרים ושיחות'), n: pieces.length, body: piecesByYear(ctx, model, pieces) },
    ],
    { level: 2, budget: 60 },
  );
  return renderSubject(model, ctx, route, { top, grouping: byFacet(ctx, model, 'work', ctx.ui('Not tied to a work', 'ללא ספר')) });
}

function workPage(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>): string {
  const s = model.subjects[route.data.item]!;
  const secs = liveChildren(model, s.i, 'section');
  const numbered = secs.filter(isNumbered);
  const named = secs.filter((x) => !isNumbered(x));
  const pieces = maamarim(model, s.i);
  const parts = liveChildren(model, s.i, 'work');
  const nSeries = (seriesOf(ctx, model, s.sid).match(/<li\b/g) ?? []).length;
  // Each kind of content is a block that starts closed once they pass two screens together.
  const top = folds(
    ctx,
    [
      { head: ctx.ui('Parts', 'חלקים'), n: parts.length, body: workTree(ctx, model, parts) },
      {
        head: ctx.ui('Chapters and sections', 'פרקים'),
        n: secs.length,
        body:
          grid(ctx, numbered, undefined, true) +
          // Sections without a chapter number (introductions, a title page) follow the numbered grid under their own label.
          (named.length && numbered.length ? `<h3 class="grid-h">${ctx.ui('Introductions and other sections', 'הקדמות וחלקים נוספים')}</h3>` : '') +
          grid(ctx, named, shortCell(ctx)),
      },
      { head: ctx.ui('Maamarim and sichos', 'מאמרים ושיחות'), n: pieces.length, body: grid(ctx, pieces) },
      // a long tree of series (one line per speaker) starts closed: it would fill the screen
      { head: ctx.ui('Series', 'סדרות'), n: nSeries ? null : 0, body: seriesOf(ctx, model, s.sid), closed: nSeries > 12 },
    ],
    { level: 2, budget: 60 },
  );
  return renderSubject(model, ctx, route, { top });
}

function sectionPage(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>): string {
  const s = model.subjects[route.data.item]!;
  const sibs = liveChildren(model, s.parent, 'section');
  const k = sibs.findIndex((x) => x.i === s.i);
  const nav = siblingNav(ctx, sibs[k - 1], sibs[k + 1], { label: 'Sections', at: [k + 1, sibs.length] });
  const kids = liveChildren(model, s.i, 'section');
  // A Pirkei Avos chapter's sections are its mishnayos (subjects `level` `mishna`, unified row 27).
  const head = kids.length && kids.every((x) => x.level === 'mishna') ? ctx.ui('Mishnayos', 'משניות') : ctx.ui('Sections', 'פרקים');
  const top =
    section(head, grid(ctx, kids, shortCell(ctx), kids.every(isNumbered))) +
    section(ctx.ui('Maamarim and sichos', 'מאמרים ושיחות'), grid(ctx, maamarim(model, s.i))) +
    // A Tanya chapter: the daily Tanya Yomi portions inside it (subsets, outside its counts).
    portionsBlock(ctx, model, s);
  return renderSubject(model, ctx, route, { nav, top });
}

function piecePage(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>): string {
  const s = model.subjects[route.data.item]!;
  const p = model.piece(s.sid);
  const owner = model.subject(p?.owner);
  const year = p?.year ? model.subject(`year:${p.year}`) : undefined;
  // pipeline d1-7: a work inferred from the recordings' filing says so; the maamar's text online when the data has it.
  const inferred = owner?.facet === 'work' && p?.work_method === 'recordings' ? ` <small>(${ctx.ui('sefer inferred from its recordings', 'הספר נקבע לפי ההקלטות')})</small>` : '';
  const host = p?.ext_src === 'chabadorg' ? 'Chabad.org' : 'ChabadLibrary.org';
  const read = p?.ext_url ? `<a href="${esc(p.ext_url)}" rel="external noopener">${ctx.ui('Read the maamar on ', 'לקריאת המאמר ב')}${host}</a>` : '';
  const extra = [owner ? ctx.link(owner) + inferred : '', year && year.recordings > 0 ? `${ctx.ui('text of ', 'טקסט משנת ')}${ctx.link(year)}` : '', read].filter(Boolean);
  return renderSubject(model, ctx, route, { lede: extra });
}

export default definePage<Data>({
  routes: (model) => [{ path: '/seforim', data: null }, ...subjectRoutes(model, subjectsWithPages(model, ['rebbe', 'work', 'section', 'piece'])), ...noSeferRoutes(model)],
  render: (route, model, ctx) => {
    if (!route.data) return index(model, ctx, route.path);
    if (typeof route.data.item === 'object') return noSeferPage(model, ctx, route as Route<Paged<NoSefer>>);
    const r = route as Route<Paged<SubjectIndex>>;
    const f = model.subjects[r.data.item]!.facet;
    if (f === 'rebbe') return rebbePage(model, ctx, r);
    if (f === 'work') return workPage(model, ctx, r);
    if (f === 'section') return sectionPage(model, ctx, r);
    return piecePage(model, ctx, r);
  },
});

