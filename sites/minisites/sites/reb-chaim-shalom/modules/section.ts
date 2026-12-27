/**
 * One chapter (or siman, or Tehillim chapter): every class of his on it, by year, each year in order.
 * The route path has `:n`, the section key (`ctx.sectionKey`). Pages are the children of `params.work` (a Tanya part,
 * a book of Tehillim) that hold rows (`util.rowsUnder`: the row's `section` is the child or under it).
 *
 * A chasidut.net series is the chapter itself, so grouping by series (as the old site did) would give one group: the
 * groups are years (rcs.ts `yearOf`: `pass.year`, else `class_date.taught_year`), rows in class order inside.
 *
 * params: work: sid (the parent); up?: [{href, label:{he,en}}] the breadcrumb above the parent's own page
 */
import type { Bilingual, Subject } from '@tlt/data/types';
import { pageHead, type Crumb, type ModuleDef, type SiteCtx } from '../../../build/context';
import { withAids } from '../../../framework/modules/aids';
import { numericTail, rowsUnder, secId } from '../../../framework/modules/util';
import { findRoute } from './lib';
import { chron, gbody, gpages, grp, home, linkLine, params, sibs, yearHtml, yearKey, yearOf, type GPage, type Group, type R } from './rcs';

function kids(ctx: SiteCtx, work: string): Subject[] {
  return ctx.cache(`rcs:kids:${work}`, () => {
    const s = ctx.subject(work);
    if (!s) throw new Error(`site:section: subject ${work} is not in subjects.json`);
    const ks = [...(ctx.model.children.get(s.i) ?? [])].filter((k) => k.facet === 'section');
    ks.sort((a, b) => {
      const na = numericTail(a.sid);
      const nb = numericTail(b.sid);
      if ((na === null) !== (nb === null)) return na === null ? -1 : 1;
      return (na ?? a.ord) - (nb ?? b.ord);
    });
    return ks.filter((k) => rowsUnder(ctx, ctx.rows, k.sid).length > 0);
  });
}

/** Rows grouped by year (ascending; unknown last), each in class order. */
export function byYear(ctx: SiteCtx, rows: R[]): Group[] {
  const m = new Map<string, R[]>();
  for (const r of chron(rows)) {
    const k = yearKey(yearOf(r));
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m].map(([k, rs]) => grp(secId('y-', k), yearHtml(ctx, k === 'no-year' ? null : Number(k)), rs));
}

function trail(ctx: SiteCtx, route: { params?: Record<string, unknown> }, work: string): Crumb[] {
  const t: Crumb[] = [home(ctx)];
  for (const u of (route.params?.['up'] ?? []) as { href: string; label: Bilingual }[]) t.push({ href: ctx.base + u.href, label: ctx.b(u.label) });
  const toc = findRoute(ctx, 'site:toc', (q) => q['work'] === work);
  if (toc) t.push({ href: ctx.base + toc.path, label: ctx.subjectHtml(work) });
  return t;
}

const section: ModuleDef = {
  name: 'site:section',
  pages(route, ctx) {
    const work = String(params(route)['work'] ?? '');
    const tr = trail(ctx, route, work);
    return kids(ctx, work).flatMap((k) => {
      const rows = rowsUnder(ctx, ctx.rows, k.sid);
      const n = ctx.sectionKey(k.sid);
      const w = ctx.subject(work);
      const title: Bilingual = { en: `${w?.label_en ?? w?.label_he ?? ''} · ${k.label_en ?? k.label_he ?? n}`, he: `${w?.label_he ?? ''} · ${k.label_he ?? k.label_en ?? n}` };
      // Years of one or two classes each are no help as groups: one list in class order, the year on each row.
      let groups = byYear(ctx, rows);
      if (groups.length > 3 && rows.length < groups.length * 2.5) groups = [grp('y-all', '', chron(rows))];
      return gpages(ctx, route.path.replace(':n', n), { n }, title, groups, { sid: k.sid }, { trail: tr, crumb: ctx.subjectHtml(k.sid) });
    });
  },
  render(page, route, ctx) {
    const d = page.data as GPage & { sid: string };
    const work = String(params(route)['work'] ?? '');
    const ks = kids(ctx, work);
    const i = ks.findIndex((k) => k.sid === d.sid);
    const link = (k: Subject | undefined) => (k ? { href: ctx.href('site:section', (q) => q['work'] === work, { n: ctx.sectionKey(k.sid) }) as string, label: ctx.subjectHtml(k.sid) } : null);
    const toc = findRoute(ctx, 'site:toc', (q) => q['work'] === work);
    const up = linkLine(ctx, [{ href: toc ? ctx.base + toc.path : null, label: ctx.b({ en: 'All chapters', he: 'כל הפרקים' }) }]);
    const years = new Set(d.all.map(yearOf)).size;
    const sub = `${ctx.statsHtml(d.all)}`;
    const flat = d.groups.length === 1 && !d.groups[0]?.label;
    const lede = flat ? `<p class="rcs-note">${ctx.b({ en: 'In the order he taught it, the year on each class.', he: 'לפי סדר הלימוד, השנה ליד כל שיעור.' })}</p>` : `<p class="rcs-note">${ctx.b({ en: `By year (${years === 1 ? 'one year' : `${years} years`}), each in the order he taught it.`, he: `לפי שנה (${years === 1 ? 'שנה אחת' : `${years} שנים`}), כל שנה לפי סדר הלימוד.` })}</p>`;
    // Tehillim has its text on this site. A chapter of Tanya's is on the Tanya site, whose own chapter page leads to it.
    const aided = (head: string): string => (work.startsWith('sec:tehillim:') ? withAids(ctx, d.sid, head) : head);
    return `${aided(pageHead(ctx, `${ctx.subjectHtml(d.sid)} <span class="rcs-sep">·</span> <span class="rcs-of">${ctx.subjectHtml(work)}</span>`, sub))}${up}${lede}${gbody(ctx, d)}${sibs(ctx, link(ks[i - 1]), link(ks[i + 1]))}`;
  },
};
export default section;
