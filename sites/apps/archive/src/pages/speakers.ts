/**
 * `/speakers` and `/speakers/<id>-<slug>` (concept-static.md#speaker-speakersid-slug). A2.
 *
 * - `/speakers`: a sortable table of every speaker with two or more recordings, then the
 *   speakers with one recording as a short list (so the table stays under 200 rows).
 * - A speaker: names, counts, sources, "what he teaches" (rebbes, works, genres, languages),
 *   his series, then every canonical recording grouped by work, in section and part order,
 *   200 a page. Speakers with no recording get no page (nothing links to them).
 */
import type { Ordinal, Speaker, SpeakerId } from '@tlt/data/types';
import { definePage, type Ctx, type Model, type Route } from '../build/contract';
import { LANG_NAMES, S, SRC_NAMES } from '../build/strings';
import {
  byFacet,
  canonical,
  classOrder,
  countChips,
  deepest,
  facetCounts,
  groupedList,
  lede,
  nRecordings,
  type Paged,
  pagedRoutes,
  pageNote,
  pager,
  pageTitle,
  section,
  slicePage,
  sortGrouped,
  tot,
  totHours,
} from './a2/list';

const SHOWN = 10;
const SERIES_SHOWN = 30;

type Data = Paged<SpeakerId> | null;

const speakersOf = (model: Model): Speaker[] => model.speakers.filter((s) => s.recordings > 0);
const rowsOf = (model: Model, id: SpeakerId): Ordinal[] => canonical(model, model.bySpeaker(id));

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

function teaches(model: Model, ctx: Ctx, list: readonly Ordinal[]): string {
  const block = (head: string, items: [string, number][]) =>
    items.length ? `<div><dt>${head}</dt><dd>${countChips(ctx, items)}</dd></div>` : '';
  const subj = (f: 'rebbe' | 'work' | 'genre') =>
    facetCounts(model, list, f, f === 'work')
      .slice(0, SHOWN)
      .map(([s, n]) => [ctx.link(s), n] as [string, number]);
  const langs = new Map<string, number>();
  for (const o of list) {
    const l = model.index.l[o];
    if (l) langs.set(l, (langs.get(l) ?? 0) + 1);
  }
  const lang = [...langs]
    .sort((a, b) => b[1] - a[1])
    .map(([l, n]) => [`<a href="/languages/${l}">${ctx.ui(...(LANG_NAMES[l] ?? [l, l]))}</a>`, n] as [string, number]);
  const html =
    block(ctx.ui('Rebbes', 'רבותינו'), subj('rebbe')) +
    block(ctx.ui('Works', 'ספרים'), subj('work')) +
    block(ctx.ui('Genres', 'סוגים'), subj('genre')) +
    block(ctx.ui('Languages', 'שפות'), lang);
  return html ? `<dl class="facets">${html}</dl>` : '';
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

function speakerPage(model: Model, ctx: Ctx, route: Route<Paged<SpeakerId>>): string {
  const { item: id, page, pages } = route.data;
  const sp = model.speaker(id)!;
  const list = rowsOf(model, id);
  const sectionOrd = (o: Ordinal) => deepest(model, o, 'section')?.ord ?? 1e9;
  const g = {
    ...byFacet(ctx, model, 'work', ctx.ui('Not tied to a work', 'ללא ספר')),
    within: (a: Ordinal, b: Ordinal) => sectionOrd(a) - sectionOrd(b) || classOrder(model, a, b),
  };
  const sorted = sortGrouped(model, list, g);
  const rows = slicePage(sorted, page);
  const srcs = (Object.keys(sp.by_src) as (keyof typeof sp.by_src)[]).filter((k) => sp.by_src[k] > 0);
  const top =
    (sp.is_person
      ? ''
      : `<p class="note">${ctx.ui(
          'This entry is not one person: the source sites file these recordings under this name.',
          'רשומה זו אינה אדם אחד: אתרי המקור מתייקים את ההקלטות האלה תחת שם זה.',
        )}</p>`) +
    section(ctx.ui('What he teaches', 'במה הוא עוסק'), teaches(model, ctx, list)) +
    section(ctx.ui('Series', 'סדרות'), seriesOf(model, ctx, id));
  const main =
    `<h1>${ctx.label(sp)}${page > 1 ? pageNote(ctx, page, pages) : ''}</h1>` +
    lede(ctx, [
      nRecordings(ctx, tot(sp)),
      totHours(sp) > 0 && ctx.hours(totHours(sp)),
      sp.recordings > tot(sp) && ctx.ui(`${ctx.count(sp.recordings)} listings with copies`, `${ctx.count(sp.recordings)} רישומים כולל עותקים`),
      srcs.map((k) => ctx.ui(...(SRC_NAMES[k] ?? [k, k]))).join(', '),
    ]) +
    (page === 1 ? top : '') +
    (rows.length
      ? `<section><h2>${ctx.ui('Recordings', 'הקלטות')}${pageNote(ctx, page, pages)}</h2>${groupedList(ctx, model, rows, g, { speaker: false })}${pager(ctx, sp.path, page, pages)}</section>`
      : '');
  const nm = sp.name_en ?? sp.name_he ?? `#${sp.id}`;
  return ctx.layout({
    title: pageTitle(nm, page),
    path: route.path,
    main,
    crumbs: [{ label: ctx.ui(...S.speakers), href: '/speakers', name: S.speakers[0] }, { label: ctx.label(sp), name: nm }],
    description: `${[sp.name_en, sp.name_he].filter(Boolean).join(' · ')}: ${tot(sp)} recordings`,
    explore: `/speakers/${sp.id}`,
    jsonLd: [{ '@context': 'https://schema.org', '@type': sp.is_person ? 'Person' : 'Organization', name: nm, url: ctx.abs(sp.path) }],
    bodyClass: 'page-speaker',
  });
}

export default definePage<Data>({
  routes: (model) => [{ path: '/speakers', data: null }, ...speakersOf(model).flatMap((s) => pagedRoutes(s.path, s.id, rowsOf(model, s.id).length))],
  render: (route, model, ctx) => (route.data ? speakerPage(model, ctx, route as Route<Paged<SpeakerId>>) : index(model, ctx, route.path)),
});
