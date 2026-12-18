/**
 * His yearly cycle through Tanya (docs/minisites/reb-chaim-shalom.md "Built 2026-12").
 *
 *   /tanya/                    the cycle grid: years (rows) × the five parts in the order he taught them (columns)
 *   /tanya/:year/              one year: each part with its count, the months it ran, which chapters it reached
 *   /tanya/:year/:part/        one part in one year: its classes in pass order, grouped by chapter
 *
 * Rows: the `tanya` program's rows (rcs.ts `doorRows`). A row's part is its `work` that is one of `params.parts`;
 * its year `pass.year`, else `class_date.taught_year` (rcs.ts `yearOf`); order `pass.pos` (rcs.ts `passOrder`); its
 * chapter the finest of its `section`s under the part (lib.ts `placeSections`). `no-year` holds the rows with neither.
 *
 * params (on `/tanya/`): parts: [{work: sid, slug}] in cycle order; intro?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebYear, secId } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { findRoute, placeSections, workSections } from './lib';
import { doorRows, isUnder, gbody, gpages, grp, home, intro, linkLine, monthsHtml, monthsTaught, nOf, passOrder, params, sibs, yearHtml, yearKey, yearOf, type GPage, type Group, type R } from './rcs';

interface Part { work: string; slug: string }

function parts(ctx: SiteCtx): Part[] {
  return ctx.cache('rcs:tparts', () => {
    const r = ctx.routes.find((x) => x.module === 'site:tanya' && x.path === '/tanya/');
    const ps = (r?.params?.['parts'] ?? []) as Part[];
    if (ps.length !== 5) throw new Error('reb-chaim-shalom: /tanya/ needs params.parts (the five parts in cycle order)');
    return ps;
  });
}

function partOf(ctx: SiteCtx, r: R): Part | null {
  return parts(ctx).find((p) => r.work.includes(p.work)) ?? null;
}

/** year key → part slug → rows (in pass order). */
function grid(ctx: SiteCtx): Map<string, Map<string, R[]>> {
  return ctx.cache('rcs:tgrid', () => {
    const m = new Map<string, Map<string, R[]>>();
    for (const r of doorRows(ctx, 'tanya')) {
      const p = partOf(ctx, r);
      if (!p) continue;
      const y = yearKey(yearOf(r));
      const row = m.get(y) ?? new Map<string, R[]>();
      row.set(p.slug, [...(row.get(p.slug) ?? []), r]);
      m.set(y, row);
    }
    for (const row of m.values()) for (const [k, rs] of row) row.set(k, passOrder(rs));
    return m;
  });
}

function years(ctx: SiteCtx): string[] {
  return [...grid(ctx).keys()].sort((a, b) => (a === 'no-year' ? 1 : b === 'no-year' ? -1 : Number(a) - Number(b)));
}

const yNum = (k: string): number | null => (k === 'no-year' ? null : Number(k));

function partLabel(ctx: SiteCtx, p: Part): string {
  return ctx.subjectHtml(p.work);
}

function tocHref(ctx: SiteCtx, p: Part): string | null {
  const r = findRoute(ctx, 'site:toc', (q) => q['work'] === p.work);
  return r ? ctx.base + r.path : null;
}

function yearHref(ctx: SiteCtx, y: string): string | null {
  return ctx.href('site:tanya', () => true, { year: y });
}

function cellHref(ctx: SiteCtx, y: string, p: Part): string | null {
  return ctx.href('site:tanya', () => true, { year: y, part: p.slug });
}

/** The latest year in which every part has a pass of its own (`pass.method` not a copy's): his last full cycle. */
export function lastFullCycle(ctx: SiteCtx): number | null {
  return ctx.cache('rcs:tfull', () => {
    let best: number | null = null;
    for (const y of years(ctx)) {
      const row = grid(ctx).get(y);
      if (y === 'no-year' || !row) continue;
      if (parts(ctx).every((p) => (row.get(p.slug) ?? []).some((r) => r.pass?.year === Number(y)))) best = Number(y);
    }
    return best;
  });
}

export function tanyaYearRows(ctx: SiteCtx, y: number): R[] {
  return [...(grid(ctx).get(String(y))?.values() ?? [])].flat();
}

export function tanyaYearHref(ctx: SiteCtx, y: number): string | null {
  return yearHref(ctx, String(y));
}

/** Coverage of a part by rows: the part's leaf sections, filled where a row carries one. */
function ticks(ctx: SiteCtx, p: Part, rows: R[]): string {
  const secs = workSections(ctx, p.work);
  if (!secs.length) return '';
  const on = new Set(rows.flatMap((r) => r.section));
  const have = secs.filter((s) => on.has(s)).length;
  const cap = `<span class="rc-cov-t">${num(have)} / ${num(secs.length)} ${ctx.b({ en: 'chapters', he: 'פרקים' })}</span>`;
  const t = secs.map((s) => `<i class="${on.has(s) ? 'on' : 'off'}"></i>`).join('');
  return `<span class="rc-cov">${cap}<span class="rc-ticks" aria-hidden="true" style="--n:${secs.length}">${t}</span></span>`;
}

function gridHtml(ctx: SiteCtx): string {
  const ps = parts(ctx);
  const head = `<tr><th scope="col">${ctx.b({ en: 'Year', he: 'שנה' })}</th>${ps.map((p) => {
    const h = tocHref(ctx, p);
    return `<th scope="col">${h ? `<a href="${esc(h)}">${partLabel(ctx, p)}</a>` : partLabel(ctx, p)}</th>`;
  }).join('')}<th scope="col">${ctx.b({ en: 'The year', he: 'כל השנה' })}</th></tr>`;
  const body = years(ctx).map((y) => {
    const row = grid(ctx).get(y) as Map<string, R[]>;
    const all = [...row.values()].flat();
    const yh = yearHref(ctx, y);
    const cells = ps.map((p) => {
      const rs = row.get(p.slug) ?? [];
      const h = rs.length ? cellHref(ctx, y, p) : null;
      const pass = rs.some((r) => r.pass?.year === yNum(y));
      return `<td class="${rs.length ? (pass ? 'is-pass' : 'is-some') : 'is-none'}">${h ? `<a href="${esc(h)}">${num(rs.length)}</a>` : '<span aria-label="0">·</span>'}</td>`;
    }).join('');
    return `<tr><th scope="row">${yh ? `<a href="${esc(yh)}">${yearHtml(ctx, yNum(y))}</a>` : yearHtml(ctx, yNum(y))}</th>${cells}<td class="rcs-tot">${yh ? `<a href="${esc(yh)}">${num(all.length)}</a>` : num(all.length)}</td></tr>`;
  }).join('');
  return `<div class="rcs-gridwrap"><table class="rcs-grid rcs-tgrid"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
}

const tanya: ModuleDef = {
  name: 'site:tanya',
  pages(route, ctx) {
    if (route.path.includes(':part')) {
      const out: PageSpec[] = [];
      for (const y of years(ctx)) {
        for (const p of parts(ctx)) {
          const rs = grid(ctx).get(y)?.get(p.slug) ?? [];
          if (!rs.length) continue;
          // Chapters in the order the pass reaches them; rows on no chapter last.
          const by = new Map<string, R[]>();
          for (const r of rs) {
            const secs = placeSections(ctx, r.section.filter((s) => isUnder(ctx, s, p.work)));
            const k = secs[0] ?? '';
            by.set(k, [...(by.get(k) ?? []), r]);
          }
          const groups: Group[] = [...by].sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : 0)).map(([k, xs]) => grp(secId('c-', k ? ctx.sectionKey(k) : 'none'), k ? ctx.subjectHtml(k) : ctx.b({ en: 'No chapter', he: 'בלי פרק' }), xs));
          const ty = yNum(y);
          const title: Bilingual = { en: `${ctx.subject(p.work)?.label_en ?? p.slug} · ${ty ?? 'year not known'}`, he: `${ctx.subject(p.work)?.label_he ?? p.slug} · ${ty ? hebYear(ty) : 'שנה לא ידועה'}` };
          out.push(...gpages(ctx, route.path.replace(':year', y).replace(':part', p.slug), { year: y, part: p.slug }, title, groups, { y, part: p.slug }));
        }
      }
      return out;
    }
    if (route.path.includes(':year')) {
      return years(ctx).map((y) => {
        const ty = yNum(y);
        return { path: route.path.replace(':year', y), vars: { year: y }, title: ty ? { en: `Tanya ${ty}`, he: `תניא ${hebYear(ty)}` } : { en: 'Tanya, year not known', he: 'תניא, שנה לא ידועה' }, data: y };
      });
    }
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Tanya', he: 'תניא' } }];
  },
  render(page, route, ctx) {
    const all = doorRows(ctx, 'tanya');
    if (route.path.includes(':part')) {
      const d = page.data as GPage & { y: string; part: string };
      const p = parts(ctx).find((x) => x.slug === d.part) as Part;
      const rows = grid(ctx).get(d.y)?.get(p.slug) ?? [];
      const ty = yNum(d.y);
      const passKeys = new Set(rows.map((r) => r.pass?.key).filter(Boolean));
      const note = ty === null
        ? ctx.b({ en: 'Classes with no known year: no pass, and no year stated (mostly the Otzer HaChassidus and Heichal Menachem courses, and bulk uploads to chasidut.net).', he: 'שיעורים בלי שנה ידועה: אינם במחזור, ואין שנה כתובה.' })
        : ctx.b({ en: `In the order of his ${passKeys.size > 1 ? 'passes' : 'pass'} through the part that year (rows with only a stated year after them).`, he: 'לפי סדר המחזור באותה שנה (שיעורים שרק שנתם ידועה אחריהם).' });
      const ix = parts(ctx).indexOf(p);
      const row = grid(ctx).get(d.y);
      const sib = (q: Part | undefined) => (q && row?.get(q.slug)?.length ? { href: cellHref(ctx, d.y, q) as string, label: partLabel(ctx, q) } : null);
      const links = linkLine(ctx, [
        { href: yearHref(ctx, d.y), label: ctx.b(ty ? { en: `All of Tanya in ${ty}`, he: `כל התניא ב${hebYear(ty)}` } : { en: 'All of Tanya, year not known', he: 'כל התניא, שנה לא ידועה' }) },
        { href: tocHref(ctx, p), label: ctx.b({ en: 'Chapter by chapter, every year', he: 'פרק אחר פרק, כל השנים' }) },
        { href: ctx.href('site:tanya', (q) => Array.isArray(q['parts'])), label: ctx.b({ en: 'The cycle', he: 'המחזור' }) },
      ]);
      return `${pageHead(ctx, `${partLabel(ctx, p)} <span class="rcs-sep">·</span> ${yearHtml(ctx, ty)}`, `${ctx.statsHtml(rows)} ${monthsHtml(ctx, monthsTaught(rows))}`)}${links}<p class="rcs-note">${note}</p>${ticks(ctx, p, rows)}${gbody(ctx, d)}${sibs(ctx, sib(parts(ctx)[ix - 1]), sib(parts(ctx)[ix + 1]))}`;
    }
    if (route.path.includes(':year')) {
      const y = page.data as string;
      const ty = yNum(y);
      const row = grid(ctx).get(y) as Map<string, R[]>;
      const rows = [...row.values()].flat();
      const cards = parts(ctx).map((p) => {
        const rs = row.get(p.slug) ?? [];
        if (!rs.length) return `<li class="rcs-pc is-none"><span class="rcs-pc-t">${partLabel(ctx, p)}</span><span class="ms-n">${ctx.b({ en: 'none', he: 'אין' })}</span></li>`;
        const ms = monthsTaught(rs);
        const h = cellHref(ctx, y, p) as string;
        return `<li class="rcs-pc" data-m="${esc(ms.join(' '))}"><a href="${esc(h)}"><span class="rcs-pc-t">${partLabel(ctx, p)}</span>${nOf(ctx, rs)} ${monthsHtml(ctx, ms)}<span class="rcs-now">${ctx.b({ en: 'this month', he: 'החודש' })}</span>${ticks(ctx, p, rs)}</a></li>`;
      }).join('');
      const ys = years(ctx);
      const i = ys.indexOf(y);
      const sib = (k: string | undefined) => (k ? { href: yearHref(ctx, k) as string, label: yearHtml(ctx, yNum(k)) } : null);
      const lede = ty === null
        ? ctx.b({ en: 'Tanya classes with no known year: no pass through the part, and no year stated.', he: 'שיעורי תניא בלי שנה ידועה.' })
        : ctx.b({ en: 'The parts in the order he taught them that year: Igeres HaKodesh from about Av, Kuntres Acharon, Likkutei Amarim from about Teves, Shaar HaYichud, Igeres HaTeshuva. The months are those of the class days; the marked part is the one he was teaching in this Hebrew month.', he: 'החלקים לפי סדר הלימוד באותה שנה. החודשים הם חודשי השיעורים; החלק המסומן הוא זה שנלמד בחודש העברי הנוכחי.' });
      const yh = ty !== null ? ctx.href('site:years', () => true, { year: y }) : null;
      const links = linkLine(ctx, [
        { href: ctx.href('site:tanya', (q) => Array.isArray(q['parts'])), label: ctx.b({ en: 'The cycle, all years', he: 'המחזור, כל השנים' }) },
        { href: yh, label: ctx.b(ty ? { en: `Everything he taught in ${ty}`, he: `כל מה שלימד ב${hebYear(ty)}` } : { en: '', he: '' }) },
      ]);
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${links}<p class="rcs-note">${lede}</p><ol class="rcs-pcs">${cards}</ol>${sibs(ctx, sib(ys[i - 1]), sib(ys[i + 1]))}`;
    }
    // The grid.
    const p = params(route);
    const noPart = all.filter((r) => !partOf(ctx, r));
    const loose = noPart.length ? `<section class="rcs-sec"><h2>${ctx.b({ en: 'On Tanya, no part named', he: 'תניא, בלי חלק' })} ${nOf(ctx, noPart)}</h2>${ctx.list(noPart)}</section>` : '';
    const full = lastFullCycle(ctx);
    const legend = `<p class="rcs-note">${ctx.b({ en: 'A number is the classes on that part in that year, and opens them in order. A shaded cell is a pass of its own through the part that year (`pass`, from the order of the chapters by class day); a plain one holds only classes with a stated year. Click a year for the year, a part for its chapters across every year.', he: 'כל מספר הוא השיעורים על החלק באותה שנה, ונפתח לפי הסדר. משבצת צבועה היא מחזור שלם על החלק באותה שנה; משבצת רגילה מכילה רק שיעורים שנתם כתובה. לחיצה על שנה פותחת את השנה, על חלק את פרקיו בכל השנים.' })}</p>`;
    const fullLine = full ? linkLine(ctx, [{ href: yearHref(ctx, String(full)), label: ctx.b({ en: `His last full cycle: ${full}`, he: `המחזור השלם האחרון: ${hebYear(full)}` }) }]) : '';
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro(ctx, p)}${fullLine}${gridHtml(ctx)}${legend}${loose}`;
  },
};
export default tanya;

