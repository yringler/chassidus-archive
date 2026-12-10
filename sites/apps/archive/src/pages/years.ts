/**
 * `/years` and `/years/<year>` (concept-static.md#topics-people-genres-years-languages). A2.
 *
 * `year` is the year of the text being taught, never the year a class was given, so every
 * label here says "text of". The index is a strip by decade; a year page has the previous
 * and next year, the maamarim and sichos of that year, then its recordings by speaker.
 */
import type { Subject, SubjectIndex } from '@tlt/data/types';
import { definePage, type Ctx, type Model, type Route } from '../build/contract';
import { S } from '../build/strings';
import { grid, type Paged, renderSubject, section, siblingNav, subjectRoutes, subjectsWithPages } from './a2/list';

type Data = Paged<SubjectIndex> | null;
const PIECES_SHOWN = 60;

const years = (model: Model): Subject[] =>
  subjectsWithPages(model, ['year']).sort((a, b) => Number(a.sid.slice(5)) - Number(b.sid.slice(5)));

function index(model: Model, ctx: Ctx, path: string): string {
  const decades = new Map<number, Subject[]>();
  for (const y of years(model)) {
    const d = Math.floor(Number(y.sid.slice(5)) / 10) * 10;
    let l = decades.get(d);
    if (!l) decades.set(d, (l = []));
    l.push(y);
  }
  const main =
    `<h1>${ctx.ui('Years of the text', 'שנות הטקסט')}</h1>` +
    `<p class="intro">${ctx.ui(
      'The year a maamar or sicha was said or written, not the year a class on it was given: no source records that.',
      'השנה שבה נאמר או נכתב המאמר או השיחה, לא השנה שבה ניתן השיעור: אף מקור אינו מתעד זאת.',
    )}</p>` +
    [...decades]
      .map(
        ([d, ys]) =>
          `<section><h2>${ctx.ui(`${d}s`, `שנות ה־${d}`)} <span class="count">${ctx.count(ys.reduce((n, y) => n + y.canonical, 0))}</span></h2>${grid(
            ctx,
            ys,
            (y) => ctx.pick(y.label_he, y.label_en),
          )}</section>`,
      )
      .join('');
  return ctx.layout({
    title: 'Years of the text',
    path,
    main,
    crumbs: [{ label: ctx.ui(...S.years), name: S.years[0] }],
    description: 'Recorded shiurim in Chassidus by the year of the text they teach.',
    explore: '/timeline',
    bodyClass: 'page-years',
  });
}

function yearPage(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>): string {
  const s = model.subjects[route.data.item]!;
  const all = years(model);
  const k = all.findIndex((y) => y.i === s.i);
  const y = Number(s.sid.slice(5));
  const pieces = model.pieces
    .filter((p) => p.year === y && (p.kind === undefined || p.kind === 'maamar' || p.kind === 'sicha'))
    .map((p) => model.subjects[p.i]!)
    .filter((p) => p.recordings > 0)
    .sort((a, b) => b.canonical - a.canonical || a.i - b.i);
  return renderSubject(model, ctx, route, {
    nav: siblingNav(ctx, all[k - 1], all[k + 1]),
    top: section(
      ctx.ui('Maamarim and sichos of this year', 'מאמרים ושיחות משנה זו'),
      pieces.length
        ? grid(ctx, pieces.slice(0, PIECES_SHOWN)) +
            (pieces.length > PIECES_SHOWN ? `<p class="more">${ctx.ui(`The ${PIECES_SHOWN} with the most recordings of ${pieces.length}.`, `${PIECES_SHOWN} עם הכי הרבה הקלטות מתוך ${pieces.length}.`)}</p>` : '')
        : '',
    ),
  });
}

export default definePage<Data>({
  routes: (model) => [{ path: '/years', data: null }, ...subjectRoutes(model, years(model))],
  render: (route, model, ctx) => (route.data ? yearPage(model, ctx, route as Route<Paged<SubjectIndex>>) : index(model, ctx, route.path)),
});
