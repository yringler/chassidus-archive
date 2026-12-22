/**
 * A list of the teacher's rows in closed groups, the groups read from fields (wechter.md "Replan 2026-12"):
 * the talks with no sefer by year or month, the Likkutei Sichos rows with no volume by parsha, his Yiddish
 * rows by door, one year's classes by door. Every group of rows from two or more series has series
 * subheadings (AGENTS.md "Pagination and counts").
 *
 * params:
 *   where?: expr            narrows the site's selection
 *   by: [level…]            levels tried in turn: a row goes to the first level that has a key for it
 *                           in a group of at least `min` rows (the last level takes any group); rows no
 *                           level takes go to a last "Other" group. Levels:
 *                             "door"    the first of `doors` (or the doors of the route `doors_from`) whose
 *                                       `where` takes the row
 *                             "parsha"  `parsha`, in Chumash order (`Subject.parent`, `Subject.ord`)
 *                             "taught"  `class_date.taught_year`, newest first
 *                             "topic"   `topics` (not `tag:`), the row's largest topic, by size
 *                             "month"   the Hebrew month of its `cal` day or month, in the year's order
 *                             "work"    its top-level `work`, by size
 *                             "playlist"  the @chassidus channel playlist it is in (`series_id`), by size
 *   min?: 3                 smallest group a level other than the last makes
 *   doors?: [{key, label:{he,en}, where?: expr, href?}]   the door level's groups (first match wins; a
 *                           door with no `where` takes every row); `href` (site path) links the group
 *   doors_from?: "/years/"  take `doors` from that route's params
 *   links?: [{href, label:{he,en}, collection?: true}]    a line of links under the heading
 *   intro?: {he,en}
 *   split?: "taught"        the path has `:year`: one page (or two) per `class_date.taught_year` value,
 *                           and `undated` for rows with none
 *
 * Up to 200 rows a page, groups running on across pages (two pages at most: the checks enforce it).
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { level as fwLevel } from '../../../framework/modules/outline';
import { bySeries, chunkGroups, hebYear, INDEX_MIN, langChips, PAGE_SIZE, RUN_AT, pagePath, pagerHtml, pageTitle, secId, sectionIndex, sections, siblings, type Chunk, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { oneTeacher, params, seriesLabel, strList, type Params } from './lib';
import { seriesOrder } from './section';

export interface Door { key: string; label: Bilingual; sub?: Bilingual; where?: unknown; href?: string }

interface Head { level: string; key: string | null; label: string; href?: string | null }
interface GroupsPage { rows: RecordingDetail[]; chunks: Chunk<Head>[]; page: number; pages: number; base: string; year?: string; groups: number }

const UNDATED = 'undated';

/** The doors of a route: its own `doors`, or those of the route at `doors_from`. */
export function doorsOf(ctx: SiteCtx, p: Params): Door[] {
  const from = p['doors_from'];
  const src = typeof from === 'string' ? (ctx.routes.find((r) => r.path === from)?.params ?? {}) as Params : p;
  const d = src['doors'];
  if (!Array.isArray(d) || !d.length) throw new Error(`site:groups: no doors (params.doors, or doors_from ${String(from)})`);
  return d as Door[];
}

/** The key of the first door that takes the row (null: none does). */
export function doorOf(ctx: SiteCtx, doors: Door[], r: RecordingDetail): string | null {
  for (const d of doors) {
    if (d.where === undefined) return d.key;
    const ids = ctx.cache(`wx:door:${JSON.stringify(d.where)}`, () => new Set(ctx.filter(ctx.rows, d.where).map((x) => x.id)));
    if (ids.has(r.id)) return d.key;
  }
  return null;
}

export function taughtOf(r: RecordingDetail): number | null {
  return r.class_date?.taught_year ?? null;
}

/** Chumash order of a parsha sid: its parent's `ord`, then its own. */
function parshaOrd(ctx: SiteCtx, sid: string): number {
  const s = ctx.subject(sid);
  if (!s) return 1e9;
  const up = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return (up?.ord ?? 1e3) * 1e3 + s.ord;
}

interface Lv { name: string; keys(r: RecordingDetail): string[]; label(k: string): string; order(a: string, b: string, n: Map<string, number>): number; href?(k: string): string | null }

function lv(ctx: SiteCtx, name: string, p: Params): Lv {
  const bySize = (a: string, b: string, n: Map<string, number>) => (n.get(b) ?? 0) - (n.get(a) ?? 0) || a.localeCompare(b);
  switch (name) {
    case 'door': {
      const doors = doorsOf(ctx, p);
      const at = new Map(doors.map((d, i) => [d.key, i]));
      return {
        name,
        keys: (r) => {
          const k = doorOf(ctx, doors, r);
          return k ? [k] : [];
        },
        label: (k) => ctx.b(doors.find((d) => d.key === k)?.label ?? { he: k, en: k }),
        order: (a, b) => (at.get(a) ?? 0) - (at.get(b) ?? 0),
        href: (k) => {
          const h = doors.find((d) => d.key === k)?.href;
          return h ? ctx.base + h : null;
        },
      };
    }
    case 'parsha': return { name, keys: (r) => r.parsha, label: (k) => ctx.subjectHtml(k), order: (a, b) => parshaOrd(ctx, a) - parshaOrd(ctx, b) };
    case 'taught': return {
      name,
      keys: (r) => (taughtOf(r) === null ? [] : [String(taughtOf(r))]),
      label: (k) => bi(k, hebYear(Number(k))),
      order: (a, b) => Number(b) - Number(a),
    };
    case 'topic': return { name, keys: (r) => r.topics.filter((t) => !t.startsWith('tag:')), label: (k) => ctx.subjectHtml(k), order: bySize };
    case 'work': return { name, keys: (r) => r.work.filter((w) => w.startsWith('work:') && !w.includes('/')), label: (k) => ctx.subjectHtml(k), order: bySize };
    case 'playlist': return {
      name,
      keys: (r) => (r.series_id && ctx.model.series.get(r.series_id)?.src === 'ytchassidus' ? [r.series_id] : []),
      label: (k) => { const s = ctx.model.series.get(k); return s ? seriesLabel(ctx, s).html : k; },
      order: bySize,
    };
    case 'month': {
      const m = fwLevel(ctx, 'month');
      return { name, keys: m.keys, label: m.label, order: (a, b) => (m.order ? m.order(a, b) : 0) };
    }
    default: throw new Error(`site:groups: unknown level "${name}" (door, parsha, taught, topic, work, playlist, month)`);
  }
}

/**
 * Rows into groups: each level in turn takes the rows it has a key for, into the row's largest group
 * of that level, when that group has at least `min` rows (any size at the last level).
 */
export function grouped(ctx: SiteCtx, rows: RecordingDetail[], p: Params): { group: Head; rows: RecordingDetail[] }[] {
  const names = strList(p, 'by');
  if (!names.length) throw new Error('site:groups: params.by is empty');
  const min = typeof p['min'] === 'number' ? p['min'] : 3;
  let left = [...rows];
  const out: { group: Head; rows: RecordingDetail[] }[] = [];
  names.forEach((name, i) => {
    const l = lv(ctx, name, p);
    const last = i === names.length - 1;
    const n = new Map<string, number>();
    for (const r of left) for (const k of new Set(l.keys(r))) n.set(k, (n.get(k) ?? 0) + 1);
    const by = new Map<string, RecordingDetail[]>();
    const rest: RecordingDetail[] = [];
    for (const r of left) {
      const ks = [...new Set(l.keys(r))].filter((k) => last || (n.get(k) ?? 0) >= min);
      // The row's largest group; ties by the level's order.
      ks.sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0) || l.order(a, b, n));
      const k = ks[0];
      if (k === undefined) rest.push(r);
      else by.set(k, [...(by.get(k) ?? []), r]);
    }
    const sizes = new Map([...by].map(([k, rs]) => [k, rs.length]));
    for (const k of [...by.keys()].sort((a, b) => l.order(a, b, sizes))) {
      out.push({ group: { level: name, key: k, label: l.label(k), href: l.href ? l.href(k) : null }, rows: seriesOrder(by.get(k) ?? []) });
    }
    left = rest;
  });
  if (left.length) out.push({ group: { level: 'other', key: null, label: ctx.b({ he: 'שאר השיעורים', en: 'Other classes' }) }, rows: seriesOrder(left) });
  return out;
}

/**
 * A group's rows: series subheadings (cleaned labels) when they come from two or more series; a group
 * of more than RUN_AT rows from three or more series has its series as closed groups instead (level 3,
 * with an index past 8), so one long group stays a page a reader can take in. `within` is the id of the group the
 * rows sit in: one series can be in two groups of a page, and each needs its own anchor for the indexes to be right.
 */
export function seriesBody(ctx: SiteCtx, rows: RecordingDetail[], within: string): string {
  const ser = bySeries(rows, ctx);
  if (ser.length < 2) return ctx.list(rows, { toolbar: false });
  const label = (id: string | null) => {
    const s = id ? ctx.model.series.get(id) : undefined;
    return s ? seriesLabel(ctx, s).html : ctx.b({ he: 'בלי סדרה', en: 'No series' });
  };
  if (rows.length > RUN_AT && ser.length >= 3) {
    const secs: Sec[] = ser.map(([id, rs]) => ({ id: `${within}-${secId('s-', id ?? 'none')}`, label: label(id), count: rs.length, hours: ctx.stats(rs).h, body: ctx.list(rs, { toolbar: false }), level: 3 }));
    const idx = secs.length > INDEX_MIN ? sectionIndex(ctx, secs, { all: false, id: `${within}-secs-h` }) : '';
    return idx + sections(ctx, secs, { closed: true, index: 'none' });
  }
  return ser.map(([id, rs]) => `<div class="ms-sub"><h3 class="ms-subhead">${label(id)}</h3>${ctx.list(rs, { toolbar: false })}</div>`).join('');
}

/** The years the rows carry (`class_date.taught_year`), oldest first, then `undated` if any row has none. */
export function yearKeys(rows: RecordingDetail[]): string[] {
  const ys = [...new Set(rows.map(taughtOf).filter((y): y is number => y !== null))].sort((a, b) => a - b).map(String);
  return rows.some((r) => taughtOf(r) === null) ? [...ys, UNDATED] : ys;
}

export function yearRows(rows: RecordingDetail[], y: string): RecordingDetail[] {
  return rows.filter((r) => (y === UNDATED ? taughtOf(r) === null : String(taughtOf(r)) === y));
}

export function yearTitle(y: string): Bilingual {
  return y === UNDATED ? { he: 'בלי שנה', en: 'Not dated' } : { he: `שנת ${hebYear(Number(y))}`, en: y };
}

function linksLine(ctx: SiteCtx, p: Params): string {
  const links = (Array.isArray(p['links']) ? p['links'] : []) as { href: string; label: Bilingual; collection?: boolean }[];
  if (!links.length) return '';
  return `<p class="ry-course-tags">${links.map((l) => `<a class="ry-back" href="${esc(l.collection ? l.href : ctx.base + l.href)}">${ctx.b(l.label)}</a>`).join(' ')}</p>`;
}

function pagesFor(ctx: SiteCtx, p: Params, rows: RecordingDetail[], path: string, title: Bilingual, vars: Record<string, string>, year?: string): PageSpec[] {
  const groups = grouped(ctx, rows, p);
  const pages = groups.length ? chunkGroups(ctx, groups, PAGE_SIZE) : [[]];
  return pages.map((chunks, i): PageSpec => ({
    path: pagePath(path, i + 1),
    vars,
    title: pageTitle(title, i + 1),
    data: { rows, chunks, page: i + 1, pages: pages.length, base: path, groups: groups.length, ...(year ? { year } : {}) } satisfies GroupsPage,
  }));
}

/** Where each group (by level key) starts: page number, for links into a paged list. */
export function groupPages(pages: PageSpec[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const pg of pages) {
    const d = pg.data as GroupsPage;
    for (const c of d.chunks) if (!c.cont && c.group.key !== null && !m.has(c.group.key)) m.set(c.group.key, d.page);
  }
  return m;
}

export function groupId(h: { level: string; key: string | null }): string {
  return secId('g-', h.key === null ? 'other' : `${h.level}-${h.key}`);
}

const groupsModule: ModuleDef = {
  name: 'site:groups',
  pages(route, ctx) {
    const p = params(route);
    const rows = ctx.filter(ctx.rows, p['where']);
    const title = route.title ?? ctx.site.name;
    if (p['split'] === 'taught') {
      if (!route.path.includes(':year')) throw new Error(`site:groups: split "taught" needs :year in ${route.path}`);
      return yearKeys(rows).flatMap((y) => pagesFor(ctx, p, yearRows(rows, y), route.path.replace(':year', y), yearTitle(y), { year: y }, y));
    }
    return pagesFor(ctx, p, rows, route.path, title, {});
  },
  render(page, route, ctx) {
    const p = params(route);
    const d = page.data as GroupsPage;
    const all = ctx.filter(ctx.rows, p['where']);
    const head = pageHead(ctx, ctx.b(d.year ? yearTitle(d.year) : (route.title ?? page.title)), ctx.statsHtml(d.rows, true));
    const intro = p['intro'] ? `<p class="ry-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const secs: Sec[] = d.chunks.map((c) => {
      const more = c.group.href ? `<a class="ry-back" href="${esc(c.group.href)}">${ctx.b({ he: 'לדף שלו', en: 'Its own page' })} <span class="ry-arr" aria-hidden="true">→</span></a>` : '';
      const label = c.cont ? `${c.group.label} <span class="ms-cont">(${ctx.t('continued')})</span>` : c.group.label;
      return { id: groupId(c.group) + (c.cont ? '-2' : ''), label, count: c.rows.length, hours: ctx.stats(c.rows).h, body: seriesBody(ctx, c.rows, groupId(c.group) + (c.cont ? '-2' : '')), ...(more && !c.cont ? { links: more } : {}) };
    });
    const onPage = d.chunks.flatMap((c) => c.rows);
    const bar = onPage.some((r) => r.play) && onPage.length > 1 ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const body = secs.length === 1 && !d.chunks[0]?.cont && d.groups === 1 ? `${bar}<div id="${esc(secs[0]?.id ?? '')}">${secs[0]?.body ?? ''}</div>` : bar + sections(ctx, secs);
    const why = d.pages > 1 && d.page === 1
      ? `<p class="ms-note" data-paged-why>${bi(`${num(d.rows.length)} recordings, 200 a page: the groups run on across the two pages.`, `${num(d.rows.length)} הקלטות, 200 בעמוד: הקבוצות ממשיכות בשני העמודים.`)}</p>`
      : '';
    let nav = '';
    if (d.year) {
      // Prev / next year, and the axis.
      const ys = yearKeys(all);
      const j = ys.indexOf(d.year);
      const link = (y: string | undefined) => (y === undefined ? null : { href: ctx.base + route.path.replace(':year', y), label: ctx.b(yearTitle(y)) });
      nav = siblings(ctx, { label: 'years', prev: link(ys[j - 1]), next: link(ys[j + 1]), at: [j + 1, ys.length] });
    }
    const chips = langChips(ctx, d.rows);
    const html = `${head}${linksLine(ctx, p)}${intro}${chips ? `<div class="ms-tools-row">${chips}</div>` : ''}${why}<div class="ms-shelf" data-ms-filterable data-ms-queue>${body}</div>${pagerHtml(ctx, { base: d.base, page: d.page, pages: d.pages })}${nav}`;
    return oneTeacher(ctx, html);
  },
};
export default groupsModule;

/** For years.ts: the pages of the `site:groups` route that splits by year (cached). */
export function yearPages(ctx: SiteCtx, route: RouteConfig): PageSpec[] {
  return ctx.cache(`wx:yearPages:${route.path}`, () => groupsModule.pages(route, ctx));
}
