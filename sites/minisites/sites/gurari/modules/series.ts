/**
 * One teacher folder as a course (gurari `/s/:series/`, baras `/veateh-tetzaveh/`): classes in
 * natural part order (Shiur 2 before Shiur 10) with the shiur number in a circle and the class's
 * `part_ref` (pages, chapter) beside it; the folder's gaps; the עיון / גירסא switch when the same
 * sefer is taught in the other track; download on every row; a podcast feed per folder
 * (`<page>/feed.xml`). Paged at 200 rows.
 * params:
 *   series?: "b-2x65z2pu"     one fixed folder (else the path's :series, one page per folder)
 *   min?: 1                   folders with fewer rows get no page
 *   title?: {he,en}           heading for a fixed folder
 */
import type { Bilingual, RecordingDetail, Series } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { subjectAids } from '../../../framework/modules/aids';
import { chunkGroups, pagePath, pagerHtml, PAGE_SIZE, pageTitle, runSections, type Paging } from '../../../framework/modules/util';
import { collectionHref, collectionOf, collectionTitle, normName } from './collections';
import { bil, dt, feedLine, gapsHtml, oneTeacher, params, partX, numberedList, SEP, seriesName, seriesRows, seriesTrack, TRACKS, trackTag, writeFeed, withoutCopies, copies } from './lib';

interface SeriesPage { s: Series; rows: RecordingDetail[]; chunk: RecordingDetail[]; start: number; paging: Paging; title: string }

/** Folders teaching the same sefer (catalog `book`) in each track. */
function trackPeers(ctx: SiteCtx): Map<string, Map<string, { id: string; n: number }>> {
  return ctx.cache('t:trackPeers', () => {
    const m = new Map<string, Map<string, { id: string; n: number }>>();
    for (const [id, rows] of seriesRows(ctx)) {
      const tr = seriesTrack(rows);
      const book = rows[0]?.teacher?.book;
      if (!tr || !book || !TRACKS[tr]) continue;
      const k = normName(book);
      const t = m.get(k) ?? new Map<string, { id: string; n: number }>();
      const cur = t.get(tr);
      if (!cur || rows.length > cur.n) t.set(tr, { id, n: rows.length });
      m.set(k, t);
    }
    return m;
  });
}

/** The עיון / גירסא switch for a sefer taught in both tracks; '' otherwise. */
export function trackSwitch(ctx: SiteCtx, book: string | null | undefined, current: string | null): string {
  if (!book) return '';
  const t = trackPeers(ctx).get(normName(book));
  if (!t || t.size < 2) return '';
  const segs = Object.entries(TRACKS)
    .filter(([tr]) => t.has(tr))
    .map(([tr, d]) => {
      const peer = t.get(tr) as { id: string; n: number };
      const href = ctx.href('site:series', () => true, { series: peer.id });
      const lab = `${ctx.b(d.long)} <span class="ms-n">${peer.n}</span>`;
      return peer.id === current || !href
        ? `<span class="t-seg" data-track="${d.key}" aria-current="page">${lab}</span>`
        : `<a class="t-seg" data-track="${d.key}" href="${esc(href)}">${lab}</a>`;
    });
  return `<nav class="t-switch" aria-label="${esc('Iyun / Girsa')}">${segs.join('')}</nav>`;
}

function build(route: { path: string; params?: Record<string, unknown>; title?: Bilingual }, ctx: SiteCtx): PageSpec[] {
  const p = params(route as never);
  const size = PAGE_SIZE;
  const min = typeof p['min'] === 'number' ? p['min'] : 1;
  const fixed = typeof p['series'] === 'string' ? p['series'] : null;
  const ids = fixed ? [fixed] : [...seriesRows(ctx).keys()];
  const out: PageSpec[] = [];
  for (const id of ids) {
    const rows = seriesRows(ctx).get(id) ?? [];
    const s = ctx.model.series.get(id);
    if (!s || rows.length < min) continue;
    const base = fixed ? route.path : route.path.replace(':series', id);
    const vars = fixed ? {} : { series: id };
    const name = seriesName(s);
    const t: Bilingual = bil(fixed ? route.title : null) ?? { he: name, en: name };
    const pages = chunkGroups(ctx, [{ group: 0, rows }], size);
    pages.forEach((chunks, i) => {
      const c = chunks[0];
      out.push({
        path: pagePath(base, i + 1),
        vars,
        title: pageTitle(t, i + 1),
        data: { s, rows, chunk: c?.rows ?? [], start: c?.start ?? 0, paging: { base, page: i + 1, pages: pages.length }, title: fixed && route.title ? ctx.b(route.title) : dt(name) } satisfies SeriesPage,
      });
    });
  }
  return out;
}

const series: ModuleDef = {
  name: 'site:series',
  pages: (route, ctx) => build(route, withoutCopies(ctx)),
  render(page, _route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const d = page.data as SeriesPage;
    const first = d.rows[0];
    const t = first?.teacher;
    const col = first ? collectionOf(ctx, first) : undefined;
    const colHref = col ? collectionHref(ctx, col) : null;
    const track = seriesTrack(d.rows);
    const sub: string[] = [];
    if (col && colHref) sub.push(`<a href="${esc(colHref)}">${collectionTitle(ctx, col)}</a>`);
    if (t?.book && t.book !== seriesName(d.s)) sub.push(dt(t.book));
    if (track) sub.push(trackTag(ctx, track));
    const feed = d.paging.page === 1
      ? ctx.cache(`t:feed:${d.s.id}`, () => writeFeed(ctx, {
        path: `${d.paging.base}feed.xml`, page: d.paging.base,
        title: `${seriesName(d.s)} · ${ctx.site.name.en}`,
        description: [seriesName(d.s), t?.book, col?.label?.en ?? col?.name].filter((x, i, a) => x && a.indexOf(x) === i).join(' · '),
        rows: d.rows, serial: true, episode: (r, i) => r.teacher?.part_number ?? i + 1,
      }))
      : `${ctx.base}${d.paging.base}feed.xml`;
    const ids = d.paging.pages > 1 ? ` data-ms-ids="${esc(ctx.shard(`series-${d.s.id}`, d.rows.map((r) => r.id)))}"` : '';
    const progress = `<div class="ms-progress" data-ms-progress${ids}><progress max="${d.rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${d.rows.length} ${ctx.t('heard')}</span></div>`;
    const playAll = d.rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    // A course longer than RUN_AT classes: runs of RUN in closed groups, labelled by part number.
    const no = (r: RecordingDetail, k: number) => (r.teacher?.part_number !== null && r.teacher?.part_number !== undefined ? `${r.teacher.part_number}${r.teacher.part_suffix ?? ''}` : String(d.start + k + 1));
    const list = runSections(ctx, d.chunk, (rs) => numberedList(ctx, rs, (r) => partX(r), { toolbar: false }), { label: no, start: d.start });
    const head = pageHead(ctx, d.title, `${sub.join(SEP)}${sub.length ? SEP : ''}${oneTeacher(ctx, ctx.statsHtml(d.rows))}`);
    const note = d.rows.some((r) => r.download) ? `<span class="t-dlnote">${bi('Every class can be downloaded', 'אפשר להוריד כל שיעור')}</span>` : '';
    const dup = ctx0.rows.filter((r) => r.series_id === d.s.id && copies(ctx).has(r.id)).length;
    const dupNote = dup ? `<p class="ms-missing">${bi(`${dup} duplicate ${dup === 1 ? 'file' : 'files'} (the same recording uploaded twice) left out`, `${dup} קבצים כפולים (אותה הקלטה שהועלתה פעמיים) הושמטו`)}</p>` : '';
    // A folder whose every class is on one maamar is that maamar's page.
    const piece = first?.piece_sid && d.rows.every((r) => r.piece_sid === first.piece_sid) ? first.piece_sid : null;
    return `${head}${piece ? subjectAids(ctx, piece) : ''}${trackSwitch(ctx, t?.book, d.s.id)}${gapsHtml(ctx, d.s)}${dupNote}${feedLine(ctx, feed, note)}<div data-ms-queue data-ms-course>${progress}${playAll}${list}</div>${pagerHtml(ctx, d.paging)}`;
  },
};
export default series;
