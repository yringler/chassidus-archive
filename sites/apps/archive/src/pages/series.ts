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
import { deepest, groupMeta, groupSeries, lede, LIST_MAX, nRecordings, orderedChunks, type Paged, pagedRoutes, pagedWhy, pageNote, pager, pageTitle, PAGE, rebbeKey, section, seriesRows, seriesTree, slicePage, topWork } from './a2/list';
import { type Sec, sectionIndex, secs } from './a2/secs';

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
      (k) => rebbeKey(model, k),
    );
  const id = (k: string) => `w-${k || 'none'}`;
  const groups: Sec[] = works.map((g) => {
    const top = g.key ? model.subjects[Number(g.key)]!.sid : null;
    const n = new Set(g.series.map((x) => x.speaker_id).filter((x) => !rebbeKey(model, String(x ?? '')))).size;
    return {
      id: id(g.key),
      label: head(g.key),
      n: g.series.length,
      meta: ctx.ui(`${g.series.length} series · ${n} speakers`, `${g.series.length} סדרות · ${n} מגידי שיעור`),
      links: g.key ? ctx.link(model.subjects[Number(g.key)]!) : '',
      // Each line names the speaker and the group names the work: the title keeps what is left (the part, the series number).
      body: seriesTree(ctx, model, bySpeaker(g.series), (s) => ctx.seriesTitle(s, { work: top, speaker: s.speaker_id }) || ctx.seriesTitle(s)),
    };
  });
  const toc = sectionIndex(ctx, groups.map((g) => ({ href: `#${g.id}`, label: g.label, n: g.n })), { head: ctx.ui('Seforim', 'ספרים'), all: true });
  const sections = `<div class="groups">${secs(ctx, groups, { closed: true, level: 2 })}</div>`;
  const main =
    `<h1>${ctx.ui('Series', 'סדרות')}</h1>` +
    lede(ctx, [ctx.ui(`${all.length} series`, `${all.length} סדרות`), ctx.ui('by sefer, then speaker', 'לפי ספר ומגיד שיעור'), `<a href="/teachers/gurari">${ctx.ui(...SRC_NAMES['gurari']!)}</a>`, `<a href="/teachers/baras">${ctx.ui(...SRC_NAMES['baras']!)}</a>`, `<a href="/teachers/mgourarie">${ctx.ui(...SRC_NAMES['mgourarie']!)}</a>`]) +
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

/** A long series on one page: its runs of one volume or section as closed groups (C2) with an index
 * (C1), a run over 25 parts opening onto runs of 25; numbered on through the series. */
function volumeList(ctx: Ctx, model: Model, rows: readonly Ordinal[]): string {
  const runs = volumes(model, rows);
  const head = (r: { key: string }) => (r.key ? ctx.link(model.subjects[Number(r.key)]!) : ctx.ui('Other recordings', 'הקלטות נוספות'));
  let start = 1;
  const row = () => ({ speaker: false });
  const groups: Sec[] = runs.map((r, k) => {
    const id = `v-${k + 1}`;
    const from = start;
    start += r.rows.length;
    const kids: Sec[] = [];
    if (r.rows.length > 25)
      for (let j = 0; j < r.rows.length; j += 25) {
        const part = r.rows.slice(j, j + 25);
        const first = model.rows[part[0]!]!;
        kids.push({ id: `${id}-p${from + j}`, label: `${from + j}–${from + j + part.length - 1}` + (first.title ? ` <span class="sec-first">${ctx.text(first.title, first.l)}</span>` : ''), n: part.length, meta: groupMeta(ctx, model, part), body: `<ol class="recs" start="${from + j}">${part.map((o) => ctx.recordingRow(o, row())).join('')}</ol>` });
      }
    return {
      id,
      label: head(r),
      n: r.rows.length,
      meta: `${from}–${from + r.rows.length - 1} · ${groupMeta(ctx, model, r.rows)}`,
      links: r.key ? ctx.link(model.subjects[Number(r.key)]!) : '',
      body: kids.length ? secs(ctx, kids, { closed: true, level: 4 }) : `<ol class="recs" start="${from}">${r.rows.map((o) => ctx.recordingRow(o, row())).join('')}</ol>`,
    };
  });
  return (
    sectionIndex(ctx, groups.map((g) => ({ href: `#${g.id}`, label: g.label, n: g.n })), { head: ctx.ui('Contents', 'תוכן'), all: true }) +
    `<div class="groups"${rows.length > 50 ? ' data-filter' : ''}>${secs(ctx, groups, { closed: true })}</div>`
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
  // HM: the category path above the two categories `name` is made of (its own and its parent).
  const path = (s.segments ?? []).slice(0, -2).map((x) => x.label);
  const scope = s.section_scope.map((x) => model.subject(x)).filter((x) => !!x && x.recordings > 0);
  const mirror = s.mirror_of ? model.seriesById(s.mirror_of) : undefined;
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
    // row 26: an HM copy of a course (filed by volume and by parsha) whose recordings are all listed in the other copy
    (mirror && page === 1
      ? `<p class="mirror-of">${ctx.ui('HM files this course twice; its recordings are listed in the other copy:', 'היכל מנחם מתייק שיעור זה פעמיים; ההקלטות רשומות בעותק השני:')} ${ctx.link(mirror)}</p>`
      : '') +
    (page === 1
      ? top +
        (first ? `<p><a class="button-link" href="/r/${ctx.esc(first.id)}">${ctx.ui('Play from the start', 'השמע מההתחלה')}</a></p>` : '') +
        section(ctx.ui('Sections', 'פרקים'), scope.length ? `<ul class="chips">${scope.map((x) => `<li>${ctx.link(x!)}</li>`).join('')}</ul>` : '') +
        (links && (links.match(/<li\b/g) ?? []).length > 8
          ? `<details class="fold"><summary><h2>${ctx.ui('On the other site', 'באתר השני')}</h2> <span class="count">${ctx.count((links.match(/<li\b/g) ?? []).length)}</span></summary><ul>${links}</ul></details>`
          : section(ctx.ui('On the other site', 'באתר השני'), links ? `<ul>${links}</ul>` : ''))
      : '') +
    `<section><h2>${ctx.ui('Recordings', 'הקלטות')}${pageNote(ctx, page, pages)}</h2>` +
    (list.length > LIST_MAX
      ? volumeList(ctx, model, list)
      : (pages > 1 ? pagedWhy(ctx) : '') + orderedChunks(ctx, model, rows, { start: (page - 1) * PAGE + 1, row: () => ({ speaker: false }) }) + pager(ctx, s.path, page, pages)) +
    `</section>`;
  const title = s.teacher?.folder_path ?? s.name ?? '';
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
