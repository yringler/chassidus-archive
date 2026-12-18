/**
 * Everything he taught, by year (rcs.ts `yearOf`: `pass.year`, else `class_date.taught_year`).
 *
 *   /years/                 years × programs, each count linking to that program's year
 *   /years/:year/           one year: each program with its count, linking to its year page
 *   /years/:year/:door/     a program with no year page of its own, in one year: grouped by sefer (`work`), halacha
 *                           area (`chasidut.area`) or the month of the class day (`class_date.recorded_cal`)
 *
 * params (/years/): own: {program: module} programs whose own module has a `:year` route (Tanya, farbrengens); intro?
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebYear, monthName, secId } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { chron, doorRows, gbody, gpages, grp, intro, linkLine, monthOf, monthRank, nOf, params, programs, sibs, yearHtml, yearOf, type GPage, type Group, type R } from './rcs';

function top(ctx: SiteCtx) {
  const r = ctx.routes.find((x) => x.module === 'site:years' && !x.path.includes(':'));
  if (!r) throw new Error('reb-chaim-shalom: no /years/ route');
  return r;
}

function own(ctx: SiteCtx): Record<string, string> {
  return (top(ctx).params?.['own'] ?? {}) as Record<string, string>;
}

function years(ctx: SiteCtx): number[] {
  return ctx.cache('rcs:years', () => [...new Set(ctx.rows.map(yearOf).filter((y): y is number => y !== null))].sort((a, b) => a - b));
}

function cell(ctx: SiteCtx, door: string, y: number): R[] {
  return ctx.cache(`rcs:yc:${door}:${y}`, () => doorRows(ctx, door).filter((r) => yearOf(r) === y));
}

/** The page holding a program's rows of one year. */
function cellHref(ctx: SiteCtx, door: string, y: number): string | null {
  const m = own(ctx)[door];
  return m ? ctx.href(m, () => true, { year: String(y) }) : ctx.href('site:years', () => true, { year: String(y), door });
}

function groupsFor(ctx: SiteCtx, door: string, rs: R[]): Group[] {
  const m = new Map<string, { label: string; rows: R[]; rank: number }>();
  for (const r of chron(rs)) {
    let k: string;
    let label: string;
    let rank: number;
    if (door === 'sefarim' && r.work[0]) {
      k = r.work[0];
      label = ctx.subjectHtml(k);
      rank = 0;
    } else if (door === 'halacha' && r.chasidut?.area) {
      k = `area-${r.chasidut.area.key}`;
      const s = ctx.model.series.get(r.series_id ?? '');
      label = s ? `<span lang="he" dir="rtl">${esc(s.label_parts[0] ?? '')}</span>` : k;
      const ar = ctx.routes.find((x) => x.module === 'site:halacha' && !x.path.includes(':'))?.params?.['areas'] as { key: string; label: Bilingual }[] | undefined;
      const a = ar?.find((x) => x.key === r.chasidut?.area?.key);
      label = a ? ctx.b(a.label) : label;
      rank = 0;
    } else {
      const mm = monthOf(r);
      k = mm ? `m-${mm}` : 'm-none';
      label = mm ? ctx.b(monthName(ctx, mm)) : ctx.b({ en: 'Day not known', he: 'יום לא ידוע' });
      rank = mm ? monthRank(mm) : 99;
    }
    const e = m.get(k) ?? { label, rows: [], rank };
    e.rows.push(r);
    m.set(k, e);
  }
  const byCount = door === 'sefarim' || door === 'halacha';
  return [...m].sort((a, b) => (byCount ? b[1].rows.length - a[1].rows.length : a[1].rank - b[1].rank) || a[0].localeCompare(b[0])).map(([k, e]) => grp(secId('g-', k), e.label, e.rows));
}

const yearsMod: ModuleDef = {
  name: 'site:years',
  pages(route, ctx) {
    if (route.path.includes(':door')) {
      const out: PageSpec[] = [];
      for (const y of years(ctx)) for (const p of programs(ctx)) {
        if (own(ctx)[p.key]) continue;
        const rs = cell(ctx, p.key, y);
        if (!rs.length) continue;
        const title: Bilingual = { en: `${p.label.en} · ${y}`, he: `${p.label.he} · ${hebYear(y)}` };
        out.push(...gpages(ctx, route.path.replace(':year', String(y)).replace(':door', p.key), { year: String(y), door: p.key }, title, groupsFor(ctx, p.key, rs), { y, door: p.key }));
      }
      return out;
    }
    if (route.path.includes(':year')) return years(ctx).map((y) => ({ path: route.path.replace(':year', String(y)), vars: { year: String(y) }, title: { en: `${y}`, he: hebYear(y) }, data: y }));
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'By year', he: 'לפי שנה' } }];
  },
  render(page, route, ctx) {
    const ys = years(ctx);
    const yearLink = (y: number | undefined) => (y ? { href: ctx.href('site:years', () => true, { year: String(y) }) as string, label: yearHtml(ctx, y) } : null);
    const index = linkLine(ctx, [{ href: ctx.href('site:years', (q) => typeof q['own'] === 'object'), label: ctx.b({ en: 'All years', he: 'כל השנים' }) }]);
    if (route.path.includes(':door')) {
      const d = page.data as GPage & { y: number; door: string };
      const p = programs(ctx).find((x) => x.key === d.door);
      const rs = cell(ctx, d.door, d.y);
      const how = d.door === 'sefarim' ? { en: 'By sefer, each in the order he taught it.', he: 'לפי ספר, כל ספר לפי סדר הלימוד.' }
        : d.door === 'halacha' ? { en: 'By area, in the order he taught them.', he: 'לפי תחום, לפי סדר הלימוד.' }
          : { en: 'By the month of the class day.', he: 'לפי חודש השיעור.' };
      const up = linkLine(ctx, [{ href: ctx.href('site:years', () => true, { year: String(d.y) }), label: ctx.b({ en: `Everything in ${d.y}`, he: `כל ${hebYear(d.y)}` }) }, { href: p ? ctx.base + p.href : null, label: p ? ctx.b(p.label) : '' }]);
      return `${pageHead(ctx, `${p ? ctx.b(p.label) : d.door} <span class="rcs-sep">·</span> ${yearHtml(ctx, d.y)}`, ctx.statsHtml(rs))}${up}<p class="rcs-note">${ctx.b(how)}</p>${gbody(ctx, d)}`;
    }
    if (route.path.includes(':year')) {
      const y = page.data as number;
      const all = ctx.rows.filter((r) => yearOf(r) === y);
      const cards = programs(ctx).map((p) => {
        const rs = cell(ctx, p.key, y);
        if (!rs.length) return '';
        const h = cellHref(ctx, p.key, y);
        return `<li><a class="rcs-door" href="${esc(h ?? '#')}"><span class="rcs-door-t">${ctx.b(p.label)}</span>${nOf(ctx, rs)}</a></li>`;
      }).join('');
      const i = ys.indexOf(y);
      return `${pageHead(ctx, yearHtml(ctx, y), ctx.statsHtml(all))}${index}<p class="rcs-note">${ctx.b({ en: 'What he taught this Hebrew year, by program. The year of a class is its pass through the sefer, else the year its source states.', he: 'מה שלימד בשנה זו, לפי תוכנית. שנת שיעור היא שנת המחזור על הספר, ואם אין – השנה שהמקור כותב.' })}</p><ol class="rcs-doors">${cards}</ol>${sibs(ctx, yearLink(ys[i - 1]), yearLink(ys[i + 1]))}`;
    }
    // The table.
    const ps = programs(ctx);
    const head = `<tr><th scope="col">${ctx.b({ en: 'Year', he: 'שנה' })}</th>${ps.map((p) => `<th scope="col"><a href="${esc(ctx.base + p.href)}">${ctx.b(p.label)}</a></th>`).join('')}<th scope="col">${ctx.b({ en: 'All', he: 'הכול' })}</th></tr>`;
    const body = ys.map((y) => {
      const yh = ctx.href('site:years', () => true, { year: String(y) });
      const cells = ps.map((p) => {
        const n = cell(ctx, p.key, y).length;
        const h = n ? cellHref(ctx, p.key, y) : null;
        return `<td class="${n ? 'is-some' : 'is-none'}">${h ? `<a href="${esc(h)}">${num(n)}</a>` : '<span aria-label="0">·</span>'}</td>`;
      }).join('');
      const tot = ctx.rows.filter((r) => yearOf(r) === y).length;
      return `<tr><th scope="row"><a href="${esc(yh ?? '#')}">${yearHtml(ctx, y)}</a></th>${cells}<td class="rcs-tot"><a href="${esc(yh ?? '#')}">${num(tot)}</a></td></tr>`;
    }).join('');
    const none = ctx.rows.filter((r) => yearOf(r) === null).length;
    const note = `<p class="rcs-note">${ctx.b({ en: `${num(none)} recordings have no known year (no pass, and no year stated: most of the Otzer HaChassidus classes and the 2009–2011 uploads to chasidut.net). They are on their sefer, chapter and occasion pages.`, he: `ל-${num(none)} הקלטות אין שנה ידועה. הן נמצאות בדפי הספר, הפרק והמועד שלהן.` })}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(ctx.rows))}${intro(ctx, params(route))}<div class="rcs-gridwrap"><table class="rcs-grid rcs-ygrid"><thead>${head}</thead><tbody>${body}</tbody></table></div>${note}`;
  },
};
export default yearsMod;
