/**
 * `/seforim` and the rebbe, work, section and piece pages under it (concept-static.md#seforim). A2.
 *
 * - `/seforim`: the rebbes in order with their works (parts nested), then works with no rebbe.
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
  cellLabel,
  grid,
  isNumbered,
  liveChildren,
  type Paged,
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

type Data = Paged<SubjectIndex> | null;

/** A section's cell in a list of its siblings: the data's short label when it has one (`Subject.short`: a Melukat
 * volume without the work's name, a Sefer HaMaamarim year `תרנ"ט`), else the usual cell. */
const shortCell = (ctx: Ctx) => (s: Subject): string =>
  s.short && s.n == null ? ctx.pick(s.short.he ?? s.label_he, s.short.en ?? s.label_en) || cellLabel(ctx, s) : cellLabel(ctx, s);

/** Works as a nested list (parts under their work) with counts. */
function workTree(ctx: Ctx, model: Model, works: readonly Subject[]): string {
  if (!works.length) return '';
  return (
    `<ul class="works">` +
    works
      .map((w) => {
        const parts = liveChildren(model, w.i, 'work');
        return `<li>${ctx.link(w)} <span class="count">${ctx.count(tot(w))}</span>${workTree(ctx, model, parts)}</li>`;
      })
      .join('') +
    `</ul>`
  );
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
    `<p class="intro">${ctx.ui('By rebbe, then work, part, section and maamar or sicha.', 'לפי רבי, ספר, חלק, פרק ומאמר או שיחה.')}</p>` +
    folds(
      ctx,
      [
        ...rebbes.map((r) => ({ head: ctx.link(r), n: r.canonical, body: workTree(ctx, model, liveChildren(model, r.i, 'work')) })),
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
      { head: ctx.ui('Works', 'ספרים'), n: works.length, body: workTree(ctx, model, works) },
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
  routes: (model) => [{ path: '/seforim', data: null }, ...subjectRoutes(model, subjectsWithPages(model, ['rebbe', 'work', 'section', 'piece']))],
  render: (route, model, ctx) => {
    if (!route.data) return index(model, ctx, route.path);
    const r = route as Route<Paged<SubjectIndex>>;
    const f = model.subjects[r.data.item]!.facet;
    if (f === 'rebbe') return rebbePage(model, ctx, r);
    if (f === 'work') return workPage(model, ctx, r);
    if (f === 'section') return sectionPage(model, ctx, r);
    return piecePage(model, ctx, r);
  },
});

