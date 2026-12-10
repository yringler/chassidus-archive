/**
 * `/series` and `/series/<id>` (concept-static.md#series). A2. Teacher folders (`/teachers/…`)
 * are teachers.ts.
 *
 * - `/series`: one page, a section per top-level work with its series grouped by speaker.
 * - A series: its source path, speaker, work and sections, "Play from the start", the
 *   matched series on the other site, then its recordings in series order (`seriesRows`: a copy
 *   whose canonical is in the same series is left out), 200 a page. Over `LIST_MAX` (two pages)
 *   one page instead, the runs of one volume or section under their own heading with a contents
 *   line (`volumes`).
 */
import type { Series } from '@tlt/data/types';
import { definePage, type Ctx, type Model, type Route } from '../build/contract';
import { S, SRC_NAMES } from '../build/strings';
import type { Ordinal } from '@tlt/data/types';
import { deepest, groupSeries, lede, LIST_MAX, nRecordings, type Paged, pagedRoutes, pageNote, pager, pageTitle, PAGE, plainList, section, seriesRows, seriesTree, slicePage, topWork } from './a2/list';

type Data = Paged<string | null>;

const seriesOnly = (model: Model): Series[] => model.series.filter((s) => s.kind === 'series');

/**
 * One page: a section per top-level work (largest first, "Not tied to a work" last), each with its
 * series grouped by speaker, and a contents line of the works at the top.
 */
function index(model: Model, ctx: Ctx, route: Route<Data>): string {
  const all = seriesOnly(model);
  const works = groupSeries(all, (s) => String(topWork(model, s)?.i ?? ''), () => '');
  const head = (k: string) => (k ? ctx.link(model.subjects[Number(k)]!) : ctx.ui('Not tied to a work', 'ללא ספר'));
  const bySpeaker = (list: Series[]) =>
    groupSeries(
      list,
      (s) => String(s.speaker_id ?? ''),
      (k) => {
        const sp = k ? model.speaker(Number(k)) : undefined;
        return sp ? ctx.link(sp, ctx.pick(sp.name_he, sp.name_en)) : ctx.ui(...S.noSpeaker);
      },
    );
  const id = (k: string) => `w-${k || 'none'}`;
  const toc =
    `<nav class="toc" aria-labelledby="toc-h"><h2 id="toc-h">${ctx.ui('Seforim', 'ספרים')}</h2><ul class="chips">` +
    works.map((g) => `<li><a href="#${id(g.key)}">${g.key ? ctx.label(model.subjects[Number(g.key)]!) : ctx.ui('Not tied to a work', 'ללא ספר')}</a> <span class="count">${ctx.count(g.series.length)}</span></li>`).join('') +
    `</ul></nav>`;
  const sections = works
    .map((g) => {
      const top = g.key ? model.subjects[Number(g.key)]!.sid : null;
      return (
        `<section id="${id(g.key)}"><h2>${head(g.key)} <span class="count">${ctx.ui(`${g.series.length} series`, `${g.series.length} סדרות`)}</span></h2>` +
        // Each line names the speaker and the section names the work: the title keeps what is left (the part, the series number).
        seriesTree(ctx, model, bySpeaker(g.series), (s) => ctx.seriesTitle(s, { work: top, speaker: s.speaker_id }) || ctx.seriesTitle(s)) +
        `</section>`
      );
    })
    .join('');
  const main =
    `<h1>${ctx.ui('Series', 'סדרות')}</h1>` +
    lede(ctx, [ctx.ui(`${all.length} series`, `${all.length} סדרות`), ctx.ui('by sefer, then speaker', 'לפי ספר ומגיד שיעור'), `<a href="/teachers/gurari">${ctx.ui(...SRC_NAMES['gurari']!)}</a>`, `<a href="/teachers/baras">${ctx.ui(...SRC_NAMES['baras']!)}</a>`]) +
    toc +
    sections;
  return ctx.layout({
    title: 'Series',
    path: route.path,
    main,
    crumbs: [{ label: ctx.ui(...S.series), name: S.series[0] }],
    description: `${all.length} series of recorded shiurim in Chassidus`,
    explore: '/browse',
    bodyClass: 'page-series-index',
  });
}

/** Consecutive runs of rows on one volume (the deepest section, else the deepest work), in series order. */
function volumes(model: Model, rows: readonly Ordinal[]): { key: string; rows: Ordinal[] }[] {
  const out: { key: string; rows: Ordinal[] }[] = [];
  for (const o of rows) {
    const v = deepest(model, o, 'section') ?? deepest(model, o, 'work');
    const key = v ? String(v.i) : '';
    const last = out[out.length - 1];
    if (last && last.key === key) last.rows.push(o);
    else out.push({ key, rows: [o] });
  }
  return out;
}

/** A long series on one page: a contents line of its runs, then each run under its heading, numbered on through the series. */
function volumeList(ctx: Ctx, model: Model, rows: readonly Ordinal[]): string {
  const runs = volumes(model, rows);
  const head = (r: { key: string }) => (r.key ? ctx.link(model.subjects[Number(r.key)]!) : ctx.ui('Other recordings', 'הקלטות נוספות'));
  const name = (r: { key: string }) => (r.key ? ctx.label(model.subjects[Number(r.key)]!) : ctx.ui('Other recordings', 'הקלטות נוספות'));
  let start = 1;
  return (
    `<nav class="toc" aria-labelledby="toc-h"><h2 id="toc-h">${ctx.ui('Contents', 'תוכן')}</h2><ul class="chips">` +
    runs.map((r, k) => `<li><a href="#v-${k + 1}">${name(r)}</a> <span class="count">${ctx.count(r.rows.length)}</span></li>`).join('') +
    `</ul></nav>` +
    `<div class="groups"${rows.length > 50 ? ' data-filter' : ''}>` +
    runs
      .map((r, k) => {
        const html = `<section data-group id="v-${k + 1}"><h3 class="group-h">${head(r)}</h3>${plainList(ctx, r.rows, () => ({ speaker: false }), start)}</section>`;
        start += r.rows.length;
        return html;
      })
      .join('') +
    `</div>`
  );
}

const LINK_TIER: Record<'A' | 'B', readonly [string, string]> = { A: ['The same series on the other site', 'אותה סדרה באתר השני'], B: ['May be the same series', 'ייתכן שזו אותה סדרה'] };

/** The series page; teachers.ts renders folders through it too. */
export function renderSeries(model: Model, ctx: Ctx, route: Route<Paged<string>>, crumbs: { label: string; href?: string; name?: string }[], top = ''): string {
  const { page, pages } = route.data;
  const s = model.seriesById(route.data.item)!;
  const sp = model.speaker(s.speaker_id);
  const w = model.subject(s.work);
  const list = seriesRows(model, s);
  const rows = slicePage(list, page);
  const first = list.map((o) => model.rows[o]!).find((r) => r.play) ?? model.rows[list[0]!];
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
      nRecordings(ctx, list.length),
      list.length < s.r.length && ctx.ui(`${ctx.count(s.r.length)} listings with copies`, `${ctx.count(s.r.length)} רישומים כולל עותקים`),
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
    (list.length > LIST_MAX ? volumeList(ctx, model, list) : plainList(ctx, rows, () => ({ speaker: false }), (page - 1) * PAGE + 1) + pager(ctx, s.path, page, pages)) +
    `</section>`;
  const title = s.teacher?.folder_path ?? s.label_parts.slice(-2).join(' / ');
  return ctx.layout({
    title: pageTitle(title || s.label, page),
    path: route.path,
    main,
    crumbs: [...crumbs, { label: ctx.seriesTitle(s), name: title || s.label }],
    description: `${title || s.label}: ${list.length} recordings`,
    explore: `/browse?se=${encodeURIComponent(s.id)}`,
    jsonLd: [{ '@context': 'https://schema.org', '@type': 'ItemList', name: title || s.label, numberOfItems: list.length, url: ctx.abs(s.path) }],
    bodyClass: 'page-series',
  });
}

/** Rows a series' routes are paged on: its list, or one page over `LIST_MAX` (`volumeList`). */
export const seriesPages = (model: Model, s: Series): number => {
  const n = seriesRows(model, s).length;
  return n > LIST_MAX ? 1 : n;
};

export default definePage<Data>({
  routes: (model) => [
    { path: '/series', data: { item: null, page: 1, pages: 1 } },
    ...model.series.filter((s) => s.kind === 'series').flatMap((s) => pagedRoutes<string | null>(s.path, s.id, seriesPages(model, s))),
  ],
  render: (route, model, ctx) =>
    route.data.item === null
      ? index(model, ctx, route)
      : renderSeries(model, ctx, route as Route<Paged<string>>, [{ label: ctx.ui(...S.series), href: '/series', name: S.series[0] }]),
});
