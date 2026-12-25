/**
 * A grouped list of rows, by fields (talks, the maamarim not yet tied to a maamar or a work, the Yiddish classes).
 *
 * params:
 *   program?: key          start from the rows of one program (rcs.ts `doorRows`); else every row
 *   categories?: [name…]   keep rows whose `chasidut.category` (video.chasidut.net's category) is one of these
 *   lang?: "yi"            keep rows whose spoken language (`l`) is this
 *   where?: expr           keep rows that match (select DSL)
 *   group: "category" | "series" | "door"   groups (closed, with an index over 8): the chasidut.net category (other
 *                          sources by source), the series (`series_id`), or the program
 *   sub?: "series" | "year"                  subheadings inside a group
 *   courses?: true         rows in an Otzer HaChassidus or Heichal Menachem course (lib.ts `allCourses`) all of whose
 *                          rows are kept are listed as links to the course page instead of inline
 *   program_pages?: true   with group "door": each program's rows are a page of their own (the route's `:program` twin), and
 *                          this page links to them with their counts (the Yiddish classes, over two pages of rows since 2026-12-25)
 *   intro?, links?: [{href, label}]
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { secId } from '../../../framework/modules/util';
import { allCourses, courseHref, courseTitle, langChip, seriesLabel, type Course } from './lib';
import { chron, doorOf, doorRows, gbody, gpages, intro, linkLine, nOf, params, program, programs, yearHtml, yearKey, yearOf, yearSpan, type GPage, type Group, type R, type Sub } from './rcs';

const SRC: Record<string, Bilingual> = {
  otzer: { en: 'Otzer HaChassidus', he: 'אוצר החסידות' },
  hm: { en: 'Heichal Menachem', he: 'היכל מנחם' },
  chasidut: { en: 'chasidut.net, no category', he: 'חסידות.נט, בלי קטגוריה' },
  ytchassidus: { en: 'The @chassidus YouTube channel', he: 'ערוץ היוטיוב \u200e@chassidus' },
};

export function rowsOf(ctx: SiteCtx, route: RouteConfig): R[] {
  return ctx.cache(`rcs:rows:${route.path}`, () => {
    const p = params(route);
    let rs = typeof p['program'] === 'string' ? doorRows(ctx, p['program']) : ctx.rows;
    const cats = p['categories'] as string[] | undefined;
    if (cats) rs = rs.filter((r) => cats.includes(r.chasidut?.category ?? ''));
    if (typeof p['lang'] === 'string') rs = rs.filter((r) => r.l === p['lang']);
    if (p['where'] !== undefined) rs = ctx.filter(rs, p['where']);
    return rs;
  });
}

/** Rows that the page at a site-relative path counts, when this site knows them (for a count beside a link). */
export function routeRowsAt(ctx: SiteCtx, href: string): R[] | null {
  const r = ctx.routes.find((x) => x.path === href);
  if (!r) return null;
  if (r.module === 'site:rows') return rowsOf(ctx, r);
  const prog = r.params?.['program'];
  if (typeof prog === 'string') return doorRows(ctx, prog);
  if (r.module === 'site:maamarim') return ctx.rows.filter((x) => x.piece_sid !== null);
  if (r.module === 'site:plus') return ctx.filter(ctx.rows, r.params?.['where']);
  return null;
}

function seriesName(ctx: SiteCtx, id: string | null): string {
  const s = id ? ctx.model.series.get(id) : undefined;
  if (!s) return ctx.b({ en: 'No series', he: 'בלי סדרה' });
  if (s.src === 'chasidut') return `<span lang="he" dir="rtl">${esc(s.label_parts[s.label_parts.length - 1] ?? s.label)}</span>`;
  return seriesLabel(ctx, s).html;
}

function subs(ctx: SiteCtx, rows: R[], how: unknown): Sub[] {
  if (how === 'series') {
    const m = new Map<string | null, R[]>();
    for (const r of rows) m.set(r.series_id, [...(m.get(r.series_id) ?? []), r]);
    if (m.size < 2) return [{ label: null, rows: chron(rows) }];
    return [...m].sort((a, b) => b[1].length - a[1].length).map(([k, rs]) => ({ label: seriesName(ctx, k), rows: chron(rs) }));
  }
  if (how === 'year') {
    const m = new Map<string, R[]>();
    for (const r of chron(rows)) m.set(yearKey(yearOf(r)), [...(m.get(yearKey(yearOf(r))) ?? []), r]);
    if (m.size < 2) return [{ label: null, rows: chron(rows) }];
    return [...m].map(([k, rs]) => ({ label: yearHtml(ctx, k === 'no-year' ? null : Number(k)), rows: rs }));
  }
  return [{ label: null, rows: chron(rows) }];
}

function split(ctx: SiteCtx, route: RouteConfig): { courses: Course[]; rest: R[] } {
  return ctx.cache(`rcs:rowsplit:${route.path}`, () => {
    const rows = rowsOf(ctx, route);
    if (params(route)['courses'] !== true) return { courses: [], rest: rows };
    const keep = new Set(rows.map((r) => r.id));
    const courses = allCourses(ctx).filter((c) => c.rows.every((r) => keep.has(r.id)));
    const inC = new Set(courses.flatMap((c) => c.rows.map((r) => r.id)));
    return { courses, rest: rows.filter((r) => !inC.has(r.id)) };
  });
}

function groups(ctx: SiteCtx, route: RouteConfig, rows: R[], how: unknown = params(route)['group']): Group[] {
  const p = params(route);
  const m = new Map<string, { label: string; rows: R[]; rank: number }>();
  for (const r of rows) {
    let k: string;
    let label: string;
    let rank = 0;
    if (how === 'series') {
      k = r.series_id ?? 'none';
      label = seriesName(ctx, r.series_id);
    } else if (how === 'door') {
      k = doorOf(ctx, r) ?? 'none';
      const pr = program(ctx, k);
      label = pr ? ctx.b(pr.label) : k;
      rank = programs(ctx).findIndex((x) => x.key === k);
    } else {
      const c = r.chasidut?.category ?? null;
      k = c ?? `src-${r.src}`;
      label = c ? `<span lang="he" dir="rtl">${esc(c)}</span>` : ctx.b(SRC[r.src] ?? { en: r.src, he: r.src });
    }
    const e = m.get(k) ?? { label, rows: [], rank };
    e.rows.push(r);
    m.set(k, e);
  }
  return [...m].sort((a, b) => a[1].rank - b[1].rank || b[1].rows.length - a[1].rows.length || a[0].localeCompare(b[0]))
    .map(([k, e]) => ({ id: secId('g-', k), label: `${e.label} ${yearSpan(ctx, e.rows)}`, subs: subs(ctx, e.rows, p['sub']) }));
}

/** The rows of a `program_pages` route by program, in the programs' order. */
function byProgram(ctx: SiteCtx, route: RouteConfig): { key: string; label: Bilingual; rows: R[] }[] {
  const m = new Map<string, R[]>();
  for (const r of split(ctx, route).rest) {
    const k = doorOf(ctx, r) ?? 'none';
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  const at = (k: string) => programs(ctx).findIndex((x) => x.key === k);
  return [...m].sort((a, b) => at(a[0]) - at(b[0])).map(([key, rs]) => ({ key, label: program(ctx, key)?.label ?? { en: 'Other classes', he: 'שיעורים נוספים' }, rows: rs }));
}

function programList(ctx: SiteCtx, route: RouteConfig): string {
  return `<ul class="rcs-toc">${byProgram(ctx, route).map((g) => `<li><a href="${esc(`${ctx.base}${route.path}${g.key}/`)}">${ctx.b(g.label)}</a> ${nOf(ctx, g.rows)}</li>`).join('')}</ul>`;
}

/** One program's page: its series as groups, and the series of one or two classes together under "Other classes". */
function seriesGroups(ctx: SiteCtx, route: RouteConfig, rs: R[]): Group[] {
  const n = new Map<string | null, number>();
  for (const r of rs) n.set(r.series_id, (n.get(r.series_id) ?? 0) + 1);
  const big = rs.filter((r) => r.series_id && (n.get(r.series_id) as number) > 2);
  const small = rs.filter((r) => !r.series_id || (n.get(r.series_id) as number) <= 2);
  if (!big.length) return groups(ctx, route, rs, 'door').map((g) => ({ ...g, label: '', subs: [{ label: null, rows: chron(rs) }] }));
  return [...groups(ctx, route, big, 'series'), ...(small.length ? [{ id: 'g-other', label: ctx.b({ en: 'Other classes', he: 'שיעורים נוספים' }), subs: [{ label: null, rows: chron(small) }] }] : [])];
}

const rows: ModuleDef = {
  name: 'site:rows',
  pages(route, ctx) {
    const { rest } = split(ctx, route);
    const p = params(route);
    if (route.path.includes(':program')) {
      const lang = route.title;
      return byProgram(ctx, route).flatMap((g) => gpages(ctx, route.path.replace(':program', g.key), { program: g.key }, { en: `${g.label.en}${lang ? ` (${lang.en})` : ''}`, he: `${g.label.he}${lang ? ` (${lang.he})` : ''}` }, seriesGroups(ctx, route, g.rows), { program: g.key }));
    }
    if (p['program_pages'] === true) return gpages(ctx, route.path, {}, route.title ?? ctx.site.name, []);
    return gpages(ctx, route.path, {}, route.title ?? ctx.site.name, groups(ctx, route, rest));
  },
  render(page, route, ctx) {
    const p = params(route);
    const d = page.data as GPage;
    const all = rowsOf(ctx, route);
    if (route.path.includes(':program')) return `${pageHead(ctx, ctx.b(page.title), `${ctx.statsHtml(d.all)} ${yearSpan(ctx, d.all)}`)}${gbody(ctx, d)}`;
    const { courses, rest } = split(ctx, route);
    let cs = '';
    if (courses.length && d.paging.page === 1) {
      const items = courses.map((c) => {
        const h = courseHref(ctx, c);
        const t = `${courseTitle(ctx, c).html} ${langChip(ctx, c.lang)}`;
        return `<li>${h ? `<a href="${esc(h)}">${t}</a>` : t} ${nOf(ctx, c.rows)}</li>`;
      }).join('');
      cs = `<section class="rcs-sec"><h2>${ctx.b({ en: 'Whole courses', he: 'קורסים שלמים' })} <span class="ms-n">${ctx.statsHtml(courses.flatMap((c) => c.rows))}</span></h2><ul class="rcs-toc">${items}</ul></section>${rest.length ? `<h2 class="rcs-h2">${ctx.b({ en: 'The other classes', he: 'שאר השיעורים' })} <span class="ms-n">${ctx.statsHtml(rest)}</span></h2>` : ''}`;
    }
    const links = linkLine(ctx, ((p['links'] ?? []) as { href: string; label: Bilingual }[]).map((l) => ({ href: ctx.base + l.href, label: ctx.b(l.label) })));
    return `${pageHead(ctx, ctx.b(page.title), `${ctx.statsHtml(all)} ${yearSpan(ctx, all)}`)}${links}${intro(ctx, p)}${cs}${p['program_pages'] === true ? programList(ctx, route) : gbody(ctx, d)}`;
  },
};
export default rows;
