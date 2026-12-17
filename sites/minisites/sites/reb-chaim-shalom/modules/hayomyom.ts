/**
 * Hayom Yom, read day by day (5770–5771): `/hayom-yom/` the months, `/hayom-yom/:month/` one month's readings by day.
 * A reading's day is its `cal` day sid (`cal:MM-DD`, chasidut `title_day`: the date the reading is for); one with only
 * a month sid is listed after the days. Readings are 1–5 minutes, kept since the `short_ok` stub exemption.
 *
 * params (/hayom-yom/): program: key; intro?
 */
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { calOrder, dayName, hebYear, monthName, MONTH_ORDER } from '../../../framework/modules/util';
import { doorRows, gbody, gpages, grp, intro, linkLine, nOf, params, sibs, yearOf, yearSpan, type GPage, type R } from './rcs';

const DAY = /^cal:(\d\d)-\d\d$/;
const MONTH = /^cal:(\d\d)$/;

function top(ctx: SiteCtx) {
  const r = ctx.routes.find((x) => x.module === 'site:hayomyom' && !x.path.includes(':'));
  if (!r) throw new Error('reb-chaim-shalom: no /hayom-yom/ route');
  return r;
}

function dayOf(r: R): string | null {
  return r.cal.filter((c) => DAY.test(c)).sort((a, b) => calOrder(a) - calOrder(b))[0] ?? null;
}

function monthKey(r: R): string | null {
  const d = dayOf(r);
  if (d) return (DAY.exec(d) as RegExpExecArray)[1] as string;
  const m = r.cal.map((c) => MONTH.exec(c)).find(Boolean);
  return m ? (m[1] as string) : null;
}

function byMonth(ctx: SiteCtx): Map<string | null, R[]> {
  return ctx.cache('rcs:hy', () => {
    const m = new Map<string | null, R[]>();
    for (const r of doorRows(ctx, String(top(ctx).params?.['program'] ?? 'hayom'))) m.set(monthKey(r), [...(m.get(monthKey(r)) ?? []), r]);
    for (const [k, rs] of m) m.set(k, [...rs].sort((a, b) => (dayOf(a) ? calOrder(dayOf(a) as string) : 1e7) - (dayOf(b) ? calOrder(dayOf(b) as string) : 1e7) || (yearOf(a) ?? 1e9) - (yearOf(b) ?? 1e9) || a.o - b.o));
    return m;
  });
}

function months(ctx: SiteCtx): string[] {
  return MONTH_ORDER.filter((m) => byMonth(ctx).get(m)?.length);
}

const x = (ctx: SiteCtx) => (r: R): [string, string] | null => {
  const d = dayOf(r);
  const y = yearOf(r);
  const dn = d ? dayName(ctx, d) : null;
  const en = [dn?.en, y ? String(y) : null].filter(Boolean).join(' · ');
  const he = [dn?.he, y ? hebYear(y) : null].filter(Boolean).join(' · ');
  return en ? [en, he] : null;
};

const hayom: ModuleDef = {
  name: 'site:hayomyom',
  pages(route, ctx) {
    if (!route.path.includes(':month')) return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Hayom Yom', he: 'היום יום' } }];
    return months(ctx).flatMap((m) => {
      const mn = monthName(ctx, m);
      return gpages(ctx, route.path.replace(':month', m), { month: m }, { en: `Hayom Yom · ${mn.en}`, he: `היום יום · ${mn.he}` }, [grp('d', '', byMonth(ctx).get(m) ?? [])], { m });
    });
  },
  render(page, route, ctx) {
    const all = doorRows(ctx, String(top(ctx).params?.['program'] ?? 'hayom'));
    if (route.path.includes(':month')) {
      const d = page.data as GPage & { m: string };
      const ms = months(ctx);
      const i = ms.indexOf(d.m);
      const lk = (m: string | undefined) => (m ? { href: ctx.href('site:hayomyom', () => true, { month: m }) as string, label: ctx.b(monthName(ctx, m)) } : null);
      const rs = byMonth(ctx).get(d.m) ?? [];
      const back = linkLine(ctx, [{ href: ctx.href('site:hayomyom', (q) => typeof q['program'] === 'string'), label: ctx.b({ en: 'All months', he: 'כל החודשים' }) }]);
      return `${pageHead(ctx, ctx.b(monthName(ctx, d.m)), `${ctx.statsHtml(rs)} ${yearSpan(ctx, rs)}`)}${back}<p class="rcs-note">${ctx.b({ en: 'By the day the reading is for, then the year.', he: 'לפי היום שהקטע שייך אליו, ואחר כך השנה.' })}</p>${gbody(ctx, d, { x: x(ctx) })}${sibs(ctx, lk(ms[i - 1]), lk(ms[i + 1]))}`;
    }
    const cards = months(ctx).map((m) => {
      const rs = byMonth(ctx).get(m) ?? [];
      const days = new Set(rs.map(dayOf).filter(Boolean)).size;
      return `<li data-mm="${m}"><a href="${esc(ctx.href('site:hayomyom', () => true, { month: m }) ?? '#')}"><span class="rcs-mo-t">${ctx.b(monthName(ctx, m))}</span>${nOf(ctx, rs)} <span class="rcs-gsub">${ctx.b({ en: `${days} days`, he: `${days} ימים` })}</span></a></li>`;
    }).join('');
    const none = byMonth(ctx).get(null) ?? [];
    const loose = none.length ? `<section class="rcs-sec"><h2>${ctx.b({ en: 'No day or month', he: 'בלי יום וחודש' })} ${nOf(ctx, none)}</h2>${ctx.list(none)}</section>` : '';
    return `${pageHead(ctx, ctx.b(page.title), `${ctx.statsHtml(all)} ${yearSpan(ctx, all)}`)}${intro(ctx, params(route))}<ol class="rcs-months-g">${cards}</ol>${loose}`;
  },
};
export default hayom;
