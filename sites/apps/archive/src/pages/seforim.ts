/**
 * `/seforim` and the rebbe, work, section and piece pages under it (concept-static.md#seforim). A2.
 *
 * - `/seforim`: the rebbes in order with their works (parts nested), then works with no rebbe.
 * - `/seforim/<rebbe>`: works, speakers, maamarim and sichos, recordings by work.
 * - `/seforim/w/<work>`: parts, sections as a numbered grid (Tanya chapters 1–53) or a list,
 *   pieces, speakers, series, then the recordings by speaker, 200 a page.
 * - `/seforim/s/<section>`: previous / next section, sub-sections, recordings by speaker.
 * - `/seforim/p/<piece>`: owner and year, every recording of it by speaker.
 */
import type { Ordinal, Subject, SubjectIndex } from '@tlt/data/types';
import { definePage, type Ctx, type Model, type Route } from '../build/contract';
import { S } from '../build/strings';
import {
  byFacet,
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
} from './a2/list';

const PIECES_SHOWN = 60;

type Data = Paged<SubjectIndex> | null;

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
  );
  // The page is about the work and each line names the speaker: the title keeps only what is left of the path.
  return seriesTree(ctx, groups, (s) => ctx.seriesTitle(s, { work: sid, speaker: s.speaker_id }) || ctx.seriesTitle(s));
}

function index(model: Model, ctx: Ctx, path: string): string {
  const rebbes = liveChildren(model, null, 'rebbe');
  const loose = liveChildren(model, null, 'work');
  const main =
    `<h1>${ctx.ui(...S.seforim)}</h1>` +
    `<p class="intro">${ctx.ui('By rebbe, then work, part, section and maamar or sicha.', 'לפי רבי, ספר, חלק, פרק ומאמר או שיחה.')}</p>` +
    rebbes
      .map(
        (r) =>
          `<section><h2>${ctx.link(r)} <span class="count">${ctx.count(r.canonical)}</span></h2>${workTree(ctx, model, liveChildren(model, r.i, 'work'))}</section>`,
      )
      .join('') +
    section(ctx.ui('Other works', 'ספרים נוספים'), workTree(ctx, model, loose));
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
  const top =
    section(ctx.ui('Works', 'ספרים'), workTree(ctx, model, liveChildren(model, s.i, 'work'))) +
    section(
      ctx.ui('Maamarim and sichos', 'מאמרים ושיחות'),
      pieces.length
        ? grid(ctx, pieces.slice(0, PIECES_SHOWN)) +
            (pieces.length > PIECES_SHOWN
              ? `<p class="more">${ctx.ui(`The ${PIECES_SHOWN} with the most recordings of ${pieces.length}.`, `${PIECES_SHOWN} עם הכי הרבה הקלטות מתוך ${pieces.length}.`)}</p>`
              : '')
        : '',
    );
  return renderSubject(model, ctx, route, { top, grouping: byFacet(ctx, model, 'work', ctx.ui('Not tied to a work', 'ללא ספר')) });
}

function workPage(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>): string {
  const s = model.subjects[route.data.item]!;
  const secs = liveChildren(model, s.i, 'section');
  const numbered = secs.filter(isNumbered);
  const named = secs.filter((x) => !isNumbered(x));
  const pieces = maamarim(model, s.i);
  const top =
    section(ctx.ui('Parts', 'חלקים'), workTree(ctx, model, liveChildren(model, s.i, 'work'))) +
    section(
      ctx.ui('Chapters and sections', 'פרקים'),
      grid(ctx, numbered, undefined, true) +
        // Sections without a chapter number (introductions, a title page) follow the numbered grid under their own label.
        (named.length && numbered.length ? `<h3 class="grid-h">${ctx.ui('Introductions and other sections', 'הקדמות וחלקים נוספים')}</h3>` : '') +
        grid(ctx, named),
    ) +
    section(ctx.ui('Maamarim and sichos', 'מאמרים ושיחות'), grid(ctx, pieces)) +
    section(ctx.ui('Series', 'סדרות'), seriesOf(ctx, model, s.sid));
  return renderSubject(model, ctx, route, { top });
}

function sectionPage(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>): string {
  const s = model.subjects[route.data.item]!;
  const sibs = liveChildren(model, s.parent, 'section');
  const k = sibs.findIndex((x) => x.i === s.i);
  const nav = siblingNav(ctx, sibs[k - 1], sibs[k + 1]);
  const kids = liveChildren(model, s.i, 'section');
  const top =
    section(ctx.ui('Sections', 'פרקים'), grid(ctx, kids, undefined, kids.every(isNumbered))) +
    section(ctx.ui('Maamarim and sichos', 'מאמרים ושיחות'), grid(ctx, maamarim(model, s.i)));
  return renderSubject(model, ctx, route, { nav, top });
}

function piecePage(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>): string {
  const s = model.subjects[route.data.item]!;
  const p = model.piece(s.sid);
  const owner = model.subject(p?.owner);
  const year = p?.year ? model.subject(`year:${p.year}`) : undefined;
  const extra = [owner ? ctx.link(owner) : '', year && year.recordings > 0 ? `${ctx.ui('text of ', 'טקסט משנת ')}${ctx.link(year)}` : ''].filter(Boolean);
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

