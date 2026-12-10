/**
 * `/series` and `/series/<id>` (concept-static.md#series). A2. Teacher folders (`/teachers/…`)
 * are teachers.ts.
 *
 * - `/series`: a sortable table (title, speaker, work, recordings, hours), pre-sorted by work,
 *   200 rows a page.
 * - A series: its source path, speaker, work and sections, "Play from the start", the
 *   matched series on the other site, then its recordings in series order, 200 a page.
 */
import type { Series } from '@tlt/data/types';
import { definePage, type Ctx, type Model, type Route } from '../build/contract';
import { S, SRC_NAMES } from '../build/strings';
import { lede, nRecordings, type Paged, pagedRoutes, pageNote, pager, pageTitle, PAGE, plainList, section, slicePage } from './a2/list';

type Data = Paged<string | null>;

function sorted(model: Model): Series[] {
  const workKey = (s: Series) => {
    const w = model.subject(s.work);
    return w ? (w.label_en ?? w.label_he ?? w.sid) : '￿';
  };
  return model.series
    .filter((s) => s.kind === 'series')
    .sort((a, b) => {
      const ka = workKey(a);
      const kb = workKey(b);
      return ka < kb ? -1 : ka > kb ? 1 : b.count - a.count || (a.id < b.id ? -1 : 1);
    });
}

function index(model: Model, ctx: Ctx, route: Route<Data>): string {
  const { page, pages } = route.data;
  const all = sorted(model);
  const rows = slicePage(all, page);
  const table =
    `<table data-sort><thead><tr><th scope="col">${ctx.ui('Series', 'סדרה')}</th><th scope="col">${ctx.ui(...S.speaker)}</th><th scope="col">${ctx.ui('Work', 'ספר')}</th>` +
    `<th scope="col">${ctx.ui('Recordings', 'הקלטות')}</th><th scope="col">${ctx.ui('Hours', 'שעות')}</th></tr></thead><tbody>` +
    rows
      .map((s) => {
        const sp = model.speaker(s.speaker_id);
        const w = model.subject(s.work);
        return `<tr><td>${ctx.link(s)}</td><td>${sp ? ctx.link(sp, ctx.pick(sp.name_he, sp.name_en)) : ''}</td><td>${w ? ctx.link(w) : ''}</td><td data-v="${s.count}">${ctx.count(s.count)}</td><td data-v="${s.hours}">${s.hours}</td></tr>`;
      })
      .join('') +
    `</tbody></table>`;
  const main =
    `<h1>${ctx.ui('Series', 'סדרות')}${pageNote(ctx, page, pages)}</h1>` +
    lede(ctx, [ctx.ui(`${all.length} series`, `${all.length} סדרות`), ctx.ui('by work', 'לפי ספר'), `<a href="/teachers/gurari">${ctx.ui(...SRC_NAMES['gurari']!)}</a>`, `<a href="/teachers/baras">${ctx.ui(...SRC_NAMES['baras']!)}</a>`]) +
    table +
    pager(ctx, '/series', page, pages);
  return ctx.layout({
    title: pageTitle('Series', page),
    path: route.path,
    main,
    crumbs: [{ label: ctx.ui(...S.series), name: S.series[0] }],
    description: `${all.length} series of recorded shiurim in Chassidus`,
    explore: '/browse',
    bodyClass: 'page-series-index',
  });
}

const LINK_TIER: Record<'A' | 'B', readonly [string, string]> = { A: ['The same series on the other site', 'אותה סדרה באתר השני'], B: ['May be the same series', 'ייתכן שזו אותה סדרה'] };

/** The series page; teachers.ts renders folders through it too. */
export function renderSeries(model: Model, ctx: Ctx, route: Route<Paged<string>>, crumbs: { label: string; href?: string; name?: string }[], top = ''): string {
  const { page, pages } = route.data;
  const s = model.seriesById(route.data.item)!;
  const sp = model.speaker(s.speaker_id);
  const w = model.subject(s.work);
  const rows = slicePage(s.r, page);
  const first = s.r.map((o) => model.rows[o]!).find((r) => r.play) ?? model.rows[s.r[0]!];
  const links = s.links
    .map((l) => ({ l, x: model.seriesById(l.id) }))
    .filter((x) => !!x.x)
    .map(({ l, x }) => `<li>${ctx.ui(...LINK_TIER[l.tier])}: ${ctx.link(x!)} <span class="count">${ctx.ui(`${l.files_matched} matching files`, `${l.files_matched} קבצים תואמים`)}</span></li>`)
    .join('');
  const path = s.kind === 'series' && s.label_parts.length > 2 ? s.label_parts.slice(0, -2) : [];
  const scope = s.section_scope.map((x) => model.subject(x)).filter((x) => !!x && x.recordings > 0);
  const main =
    `<h1>${ctx.seriesTitle(s)}${page > 1 ? pageNote(ctx, page, pages) : ''}</h1>` +
    lede(ctx, [
      sp ? ctx.link(sp) : ctx.ui(...S.noSpeaker),
      w ? ctx.link(w) : '',
      nRecordings(ctx, s.count),
      s.hours > 0 && ctx.hours(s.hours),
      ctx.ui(...(SRC_NAMES[s.src] ?? [s.src, s.src])),
    ]) +
    (path.length && page === 1 ? `<p class="count">${path.map((p) => ctx.text(p)).join(' / ')}</p>` : '') +
    (page === 1
      ? top +
        (first ? `<p><a class="button-link" href="/r/${ctx.esc(first.id)}">${ctx.ui('Play from the start', 'השמע מההתחלה')}</a></p>` : '') +
        section(ctx.ui('Sections', 'פרקים'), scope.length ? `<ul class="chips">${scope.map((x) => `<li>${ctx.link(x!)}</li>`).join('')}</ul>` : '') +
        section(ctx.ui('On the other site', 'באתר השני'), links ? `<ul>${links}</ul>` : '')
      : '') +
    `<section><h2>${ctx.ui('Recordings', 'הקלטות')}${pageNote(ctx, page, pages)}</h2>` +
    plainList(ctx, rows, () => ({ speaker: false }), (page - 1) * PAGE + 1) +
    pager(ctx, s.path, page, pages) +
    `</section>`;
  const title = s.teacher?.folder_path ?? s.label_parts.slice(-2).join(' / ');
  return ctx.layout({
    title: pageTitle(title || s.label, page),
    path: route.path,
    main,
    crumbs: [...crumbs, { label: ctx.seriesTitle(s), name: title || s.label }],
    description: `${title || s.label}: ${s.count} recordings`,
    explore: `/browse?se=${encodeURIComponent(s.id)}`,
    jsonLd: [{ '@context': 'https://schema.org', '@type': 'ItemList', name: title || s.label, numberOfItems: s.r.length, url: ctx.abs(s.path) }],
    bodyClass: 'page-series',
  });
}

export default definePage<Data>({
  routes: (model) => [
    ...pagedRoutes<string | null>('/series', null, sorted(model).length),
    ...model.series.filter((s) => s.kind === 'series').flatMap((s) => pagedRoutes<string | null>(s.path, s.id, s.r.length)),
  ],
  render: (route, model, ctx) =>
    route.data.item === null
      ? index(model, ctx, route)
      : renderSeries(model, ctx, route as Route<Paged<string>>, [{ label: ctx.ui(...S.series), href: '/series', name: S.series[0] }]),
});
