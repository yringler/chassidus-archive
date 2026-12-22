/**
 * The framework `section`, for a single teacher's site:
 * - group headings use the cleaned series titles (lib.ts `seriesLabel`) instead of the raw
 *   category path, which repeats the teacher's name on every heading;
 * - `drop` leaves out non-section children (as `site:toc`), and prev / next links that
 *   would point at a dropped page become plain gaps.
 * - within a group, rows follow their series' order (`series_pos`: section, then class, then part;
 *   unified `placements.series_pos`), so the parts of one class stay together; with `group: "piece"`
 *   the pieces (a volume's sichos) follow their `Subject.ord` in the volume.
 * Sibling order (prev / next, "All N") is the framework's: `Subject.ord`.
 * params: those of `section`, and `drop?: [sid…]` (trailing * = prefix);
 *   `elsewhere?: [{href: "/likkutei-torah/torah-or/:n/", label:{he,en}, src?: [src…]}]` links to the same
 *   section on another mini-site (a collection path, `:n` the section key), only where that site has the
 *   section: some canonical row of the archive in one of `src` (default hm, otzer) carries it, and, with
 *   `level`, only for a section of that `Subject.level` (the likkutei-torah site has no page for the
 *   `book`-level "Sefer Bereishis" sections).
 *
 * Or, in place of `work`, a facet: `facet: "parsha"` (as `site:toc`). One page per subject of the facet
 * that has rows (`:n` its key), its rows in closed groups by `group`:
 *   "work"  the row's top-level `work` (the sefer), largest first, rows with none last; each group links
 *           the sefer's section pages its rows sit on (their `section`, where a `site:section` route has it);
 *           with `handoff: "<slug>"`, where this site has no such page, the section pages of that site
 *           that hold the group's rows (the likkutei-torah site, for Torah Or and Likkutei Torah)
 * then prev / next in the facet's order (parent, then `Subject.ord`) and the `elsewhere` links.
 */
import type { PageSpec } from '../../../build/context';
import { type ModuleDef } from '../../../build/context';
import section from '../../../framework/modules/section/index';
import type { RecordingDetail } from '@tlt/data/types';
import { related, rowsUnder, secId, sections, seriesTitle, siblings, sortInClass, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { oneTeacher, params, seriesLabel, strList, type Params } from './lib';
import { esc, pageHead, type SiteCtx } from '../../../build/context';
import type { Bilingual } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { facetTree } from './toc';
import { seriesBody } from './groups';
import { sectionLinks } from './handoff';

/** Rows in series order (`series_pos`) where every row has one; else the framework's class order. */
export function seriesOrder(rows: RecordingDetail[]): RecordingDetail[] {
  if (!rows.every((r) => r.series_pos !== undefined)) return sortInClass(rows);
  return [...rows].sort((a, b) => (a.series_id ?? '').localeCompare(b.series_id ?? '') || (a.series_pos as number) - (b.series_pos as number) || a.o - b.o);
}

function dropped(sid: string, pats: string[]): boolean {
  return pats.some((x) => (x.endsWith('*') ? sid.startsWith(x.slice(0, -1)) : sid === x));
}

interface FacetPage { sid: string; rows: RecordingDetail[] }

/** The facet's subjects with rows, in order (parent, then `Subject.ord`). */
function facetSubjects(ctx: SiteCtx, facet: string) {
  return facetTree(ctx, facet).flatMap((g) => g.kids);
}

function facetPages(route: RouteConfig, ctx: SiteCtx, facet: string): PageSpec[] {
  if (!route.path.includes(':n')) throw new Error(`site:section: path ${route.path} needs :n`);
  return facetSubjects(ctx, facet).map((s) => ({
    path: route.path.replace(':n', ctx.sectionKey(s.sid)),
    vars: { n: ctx.sectionKey(s.sid) },
    title: { he: s.label_he ?? s.sid, en: s.label_en ?? s.label_he ?? s.sid },
    data: { sid: s.sid, rows: rowsUnder(ctx, ctx.rows, s.sid) } satisfies FacetPage,
  }));
}

/** The row's sefer: its first top-level `work`. */
function seferOf(r: RecordingDetail): string | null {
  return r.work.find((w) => w.startsWith('work:') && !w.includes('/')) ?? null;
}

/** This site's page of a section (the `site:section` route whose `work` is its parent), else null. */
function ownSectionHref(ctx: SiteCtx, sid: string): string | null {
  const s = ctx.subject(sid);
  const up = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return up ? ctx.href('site:section', (q) => q['work'] === up.sid, { n: ctx.sectionKey(sid) }) : null;
}

function facetRender(page: PageSpec, route: RouteConfig, ctx: SiteCtx, facet: string): string {
  const p = params(route);
  const { sid, rows } = page.data as FacetPage;
  const s = ctx.subject(sid);
  const up = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  const head = pageHead(ctx, ctx.subjectHtml(sid), `${up ? `${ctx.subjectHtml(up.sid)} <span class="ms-sep" aria-hidden="true">·</span> ` : ''}${ctx.statsHtml(rows)}`);
  if (p['group'] !== 'work') throw new Error('site:section: with facet, params.group must be "work"');
  const by = new Map<string | null, RecordingDetail[]>();
  for (const r of rows) by.set(seferOf(r), [...(by.get(seferOf(r)) ?? []), r]);
  const keys = [...by.keys()].sort((a, b) => (a === null ? 1 : 0) - (b === null ? 1 : 0) || (by.get(b)?.length ?? 0) - (by.get(a)?.length ?? 0) || String(a).localeCompare(String(b)));
  const secs: Sec[] = keys.map((k) => {
    const rs = seriesOrder(by.get(k) ?? []);
    const own = [...new Set(rs.flatMap((r) => r.section))].map((x) => [x, ownSectionHref(ctx, x)] as const).filter(([, h]) => h);
    let links = own.map(([x, h]) => `<a class="ry-back" href="${esc(h as string)}">${ctx.b({ he: 'כל שיעוריו על', en: 'All his classes on' })} ${ctx.subjectHtml(x)} <span class="ry-arr" aria-hidden="true">→</span></a>`).join(' ');
    // `handoff`: the sefer's section page on that site, where this site has none (Torah Or, Likkutei Torah).
    const ho = typeof p['handoff'] === 'string' ? p['handoff'] : null;
    if (!links && ho) links = sectionLinks(ctx, ho, rs).map((l) => `<a class="ry-back" href="${esc(l.href)}">${l.label}: ${ctx.b({ he: `כל המגידים, לפי מאמר (${num(l.n)})`, en: `every teacher, by maamar (${num(l.n)})` })} <span class="ry-arr" aria-hidden="true">→</span></a>`).join(' ');
    return { id: secId('w-', k ?? 'none'), label: k ? ctx.subjectHtml(k) : ctx.b({ he: 'בלי ספר', en: 'No sefer' }), count: rs.length, hours: ctx.stats(rs).h, body: seriesBody(ctx, rs, secId('w-', k ?? 'none')), ...(links ? { links } : {}) };
  });
  const sibs = facetSubjects(ctx, facet);
  const j = sibs.findIndex((x) => x.sid === sid);
  const link = (x: (typeof sibs)[number] | undefined) => (x ? { href: ctx.base + route.path.replace(':n', ctx.sectionKey(x.sid)), label: ctx.subjectHtml(x.sid) } : null);
  const nav = siblings(ctx, { label: facet, prev: link(sibs[j - 1]), next: link(sibs[j + 1]), at: [j + 1, sibs.length] });
  const bar = rows.some((r) => r.play) && rows.length > 1 ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
  const body = secs.length === 1 ? `${secs[0]?.links ? `<p class="ms-sec-links">${secs[0].links}</p>` : ''}${secs[0]?.body ?? ''}` : sections(ctx, secs);
  return oneTeacher(ctx, `${head}<div class="ms-shelf" data-ms-queue>${bar}${body}</div>${nav}${elsewhereHtml(ctx, p, sid, false)}`);
}

/**
 * The `elsewhere` links of a section or facet page: the same subject on another mini-site. For a section
 * (`checkRows`), only where a canonical row of the archive from one of `src` carries it, so that site has
 * its page; a facet page links every one (the target site lists every subject of the facet).
 */
function elsewhereHtml(ctx: SiteCtx, p: Params, sid: string, checkRows: boolean): string {
  const ls = (Array.isArray(p['elsewhere']) ? p['elsewhere'] : []) as { href: string; label: Bilingual; src?: string[]; level?: string }[];
  const out = ls.filter((l) => {
    if (l.level && ctx.subject(sid)?.level !== l.level) return false;
    if (!checkRows) return true;
    const src = new Set(l.src ?? ['hm', 'otzer']);
    return ctx.cache(`wx:else:${sid}:${[...src].join(',')}`, () => ctx.model.rows.some((r) => r.canonical && src.has(r.src) && r.section.includes(sid)));
  }).map((l) => ({ href: l.href.replace(':n', ctx.sectionKey(sid)), label: ctx.b(l.label) }));
  return related(ctx, out);
}

const rySection: ModuleDef = {
  name: 'site:section',
  pages(route, ctx) {
    const facet = params(route)['facet'];
    if (typeof facet === 'string') return facetPages(route, ctx, facet);
    const pats = strList(params(route), 'drop');
    const all = section.pages(route, ctx);
    const gone = all.filter((pg) => dropped((pg.data as { sid: string }).sid, pats));
    // The framework's sibling list (prev / next, "All N") is its cached `sections:<work>` array:
    // take the dropped children out of it in place, so no sibling link points at a dropped page.
    if (pats.length) {
      const sibs = ctx.cache(`sections:${String(params(route)['work'])}`, () => [] as { sid: string }[]);
      const keep = sibs.filter((x) => !dropped(x.sid, pats));
      sibs.splice(0, sibs.length, ...keep);
    }
    ctx.cache(`ry:dropped:${route.path}`, () => new Set(gone.map((pg) => ctx.base + pg.path)));
    const byPiece = params(route)['group'] === 'piece';
    const pieceOrd = (rows: RecordingDetail[]) => (rows[0]?.piece_sid ? (ctx.model.pieces.get(rows[0].piece_sid)?.ord ?? 1e6) : 2e6);
    for (const pg of all) {
      const d = pg.data as { chunks: { group: { one?: boolean }; rows: RecordingDetail[] }[]; paging?: { pages: number } };
      for (const c of d.chunks) c.rows = seriesOrder(c.rows);
      // One page: its sichos in the volume's order (`Subject.ord`); the "one each" group stays last.
      if (byPiece && (!d.paging || d.paging.pages <= 1)) d.chunks.sort((a, b) => Number(!!a.group.one) - Number(!!b.group.one) || pieceOrd(a.rows) - pieceOrd(b.rows));
    }
    return all.filter((pg) => !gone.includes(pg)) as PageSpec[];
  },
  render(page, route, ctx) {
    const facet = params(route)['facet'];
    if (typeof facet === 'string') return facetRender(page, route, ctx, facet);
    // One teacher, one sefer: every list is a list of parts, so rows are compact (the framework's
    // `ms-list-c`, which it otherwise keeps for long lists).
    let html = oneTeacher(ctx, section.render(page, route, ctx)).replace(/<ul class="ms-list(?! ms-list-c)/g, '<ul class="ms-list ms-list-c');
    const rows = (page.data as { rows: { series_id: string | null }[] }).rows;
    for (const id of new Set(rows.map((r) => r.series_id))) {
      const s = id ? ctx.model.series.get(id) : undefined;
      if (!s) continue;
      // group() headings are `<h2|h3 class="ms-group-t"[ data-lv]>` (older: a span).
      const from = seriesTitle(ctx, s);
      const to = seriesLabel(ctx, s).html;
      html = html.replace(/(<(span|h[23]) class="ms-group-t"(?: data-lv)?>)([\s\S]*?)(<\/\2>)/g, (m, open: string, _t: string, inner: string, close: string) => (inner === from ? `${open}${to}${close}` : m));
      html = html.split(`<h3 class="ms-subhead">${seriesTitle(ctx, s)}</h3>`).join(`<h3 class="ms-subhead">${seriesLabel(ctx, s).html}</h3>`);
    }
    // Page 1 of a paged section says why it is paged (the framework section does not).
    const pg = (page.data as { paging?: { page: number; pages: number } }).paging;
    if (pg && pg.pages > 1 && pg.page <= 1 && !html.includes('data-paged-why')) {
      const n = num(rows.length);
      const note = `<p class="ms-note" data-paged-why><span class="ui-en">${n} recordings, 200 a page: the groups run on across pages, and nothing finer than a section splits them.</span><span class="ui-he" lang="he" dir="rtl">${n} הקלטות, 200 בעמוד: הקבוצות ממשיכות מעמוד לעמוד, ואין חלוקה דקה יותר מסימן.</span></p>`;
      html = html.replace(/<nav class="ms-pager"/, (m) => `${note}${m}`);
    }
    const gone = ctx.cache(`ry:dropped:${route.path}`, () => new Set<string>());
    if (gone.size) {
      html = html.replace(/<a class="(ms-prev|ms-next)" href="([^"]*)"[^>]*>.*?<\/a>/gs, (all, _c: string, href: string) => (gone.has(href.replace(/&amp;/g, '&')) ? '<span aria-hidden="true"></span>' : all));
    }
    const sid = (page.data as { sid?: string }).sid;
    if (sid && Array.isArray(params(route)['elsewhere'])) html += elsewhereHtml(ctx, params(route), sid, true);
    return html;
  },
};
export default rySection;
