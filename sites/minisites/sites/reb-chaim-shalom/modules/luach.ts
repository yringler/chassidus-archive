/**
 * Through the year: what he taught at each season (rows whose `cal` names an occasion, role occasion, in that
 * Hebrew month: rcs.ts `occasionsOf`, `occMonth`). Tanya, Tehillim and Hayom Yom are left out: their days are class
 * days, not occasions.
 *
 *   /luach/           the months, each with its count per program
 *   /luach/:month/    one month: its farbrengens as links to their occasion pages; the other programs' classes
 *                     grouped by program, with the occasion as subheading
 *
 * params (/luach/): doors: [program…]; linked?: {program: module} programs shown as links to an occasion page; intro?
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { monthName, MONTH_ORDER, secId } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { occs } from './farbrengens';
import { chron, doorRows, gbody, gpages, intro, linkLine, nOf, occasionsOf, occMonth, occRank, params, program, sibs, type GPage, type Group, type R } from './rcs';

function top(ctx: SiteCtx) {
  const r = ctx.routes.find((x) => x.module === 'site:luach' && !x.path.includes(':'));
  if (!r) throw new Error('reb-chaim-shalom: no /luach/ route');
  return r;
}
const doors = (ctx: SiteCtx) => (top(ctx).params?.['doors'] ?? []) as string[];
const linked = (ctx: SiteCtx) => (top(ctx).params?.['linked'] ?? {}) as Record<string, string>;

/** month → door → occasion sid → rows (a row under the first of its occasions in that month). */
function table(ctx: SiteCtx): Map<string, Map<string, Map<string, R[]>>> {
  return ctx.cache('rcs:luach', () => {
    const t = new Map<string, Map<string, Map<string, R[]>>>();
    for (const d of doors(ctx)) for (const r of doorRows(ctx, d)) {
      const os = (linked(ctx)[d] ? occs(ctx, r) : occasionsOf(ctx, r)).filter((o) => occMonth(ctx, o) !== null).sort((a, b) => occRank(ctx, a) - occRank(ctx, b));
      const seen = new Set<string>();
      for (const o of os) {
        const mm = occMonth(ctx, o) as string;
        // A linked program (farbrengens) is listed under each occasion, as its occasion pages hold it.
        if (seen.has(mm) && !linked(ctx)[d]) continue;
        seen.add(mm);
        const md = t.get(mm) ?? new Map<string, Map<string, R[]>>();
        const dd = md.get(d) ?? new Map<string, R[]>();
        dd.set(o, [...(dd.get(o) ?? []), r]);
        md.set(d, dd);
        t.set(mm, md);
      }
    }
    return t;
  });
}

function months(ctx: SiteCtx): string[] {
  return MONTH_ORDER.filter((m) => table(ctx).has(m));
}

function monthRows(ctx: SiteCtx, mm: string): R[] {
  return [...new Set([...(table(ctx).get(mm)?.values() ?? [])].flatMap((dd) => [...dd.values()].flat()))];
}

const luach: ModuleDef = {
  name: 'site:luach',
  pages(route, ctx) {
    if (!route.path.includes(':month')) return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Through the year', he: 'במעגל השנה' } }];
    const out: PageSpec[] = [];
    for (const mm of months(ctx)) {
      const md = table(ctx).get(mm) as Map<string, Map<string, R[]>>;
      const groups: Group[] = [];
      for (const d of doors(ctx)) {
        const dd = md.get(d);
        if (!dd || linked(ctx)[d]) continue;
        const p = program(ctx, d);
        groups.push({ id: secId('p-', d), label: p ? ctx.b(p.label) : d, subs: [...dd].sort((a, b) => occRank(ctx, a[0]) - occRank(ctx, b[0])).map(([o, rs]) => ({ label: ctx.subjectHtml(o), rows: chron(rs) })) });
      }
      const mn = monthName(ctx, mm);
      out.push(...gpages(ctx, route.path.replace(':month', mm), { month: mm }, { en: `Through the year · ${mn.en}`, he: `במעגל השנה · ${mn.he}` }, groups, { mm }));
    }
    return out;
  },
  render(page, route, ctx) {
    if (route.path.includes(':month')) {
      const d = page.data as GPage & { mm: string };
      const md = table(ctx).get(d.mm) as Map<string, Map<string, R[]>>;
      const ms = months(ctx);
      const i = ms.indexOf(d.mm);
      const lk = (m: string | undefined) => (m ? { href: ctx.href('site:luach', () => true, { month: m }) as string, label: ctx.b(monthName(ctx, m)) } : null);
      let links = '';
      if (d.paging.page === 1) for (const [door, mod] of Object.entries(linked(ctx))) {
        const dd = md.get(door);
        if (!dd) continue;
        const p = program(ctx, door);
        const items = [...dd].sort((a, b) => occRank(ctx, a[0]) - occRank(ctx, b[0])).map(([o, rs]) => {
          const h = ctx.href(mod, () => true, { occasion: ctx.sectionKey(o) });
          return `<li><a href="${esc(h ?? '#')}">${ctx.subjectHtml(o)}</a> ${nOf(ctx, rs)}</li>`;
        }).join('');
        links += `<section class="rcs-sec"><h2>${p ? ctx.b(p.label) : door}</h2><ol class="rcs-toc">${items}</ol></section>`;
      }
      const rs = monthRows(ctx, d.mm);
      const back = linkLine(ctx, [{ href: ctx.href('site:luach', (q) => Array.isArray(q['doors'])), label: ctx.b({ en: 'All months', he: 'כל החודשים' }) }]);
      return `${pageHead(ctx, ctx.b(monthName(ctx, d.mm)), ctx.statsHtml(rs))}${back}<p class="rcs-note">${ctx.b({ en: 'Classes and farbrengens tied to the days of this month (their occasion), in the order of the month.', he: 'שיעורים והתוועדויות הקשורים לימי החודש, לפי סדר החודש.' })}</p>${links}${gbody(ctx, d)}${sibs(ctx, lk(ms[i - 1]), lk(ms[i + 1]))}`;
    }
    const cards = months(ctx).map((mm) => {
      const md = table(ctx).get(mm) as Map<string, Map<string, R[]>>;
      const per = doors(ctx).filter((d) => md.get(d)).map((d) => {
        const p = program(ctx, d);
        const n = new Set([...(md.get(d)?.values() ?? [])].flat()).size;
        return `<span class="rcs-mo-p">${p ? ctx.b(p.label) : d} ${num(n)}</span>`;
      }).join(' ');
      return `<li data-mm="${mm}"><a href="${esc(ctx.href('site:luach', () => true, { month: mm }) ?? '#')}"><span class="rcs-mo-t">${ctx.b(monthName(ctx, mm))}</span>${nOf(ctx, monthRows(ctx, mm))}<span class="rcs-mo-ps">${per}</span></a></li>`;
    }).join('');
    const all = [...new Set(months(ctx).flatMap((m) => monthRows(ctx, m)))];
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro(ctx, params(route))}<ol class="rcs-months-g">${cards}</ol>`;
  },
};
export default luach;

export type { Bilingual };
