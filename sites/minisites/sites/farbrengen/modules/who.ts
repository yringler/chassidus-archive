/**
 * farbrengen `site:who`:
 *  - `/who/<speaker id>/`: one mashpia's farbrengens by year (farbrengen.md), newest first, each
 *    year's farbrengens as rows (over 12: a year grid and closed decade groups); `/who/none/` holds the farbrengens with no speaker named,
 *    grouped by their HM category.
 *  - `/who/` (no var): every mashpia, by number of recordings; those under 20 in two closed groups.
 * No params.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { group } from '../../../framework/modules/util';
import { datesNote, decades, eventList, eventsBySpeaker, NO_SPEAKER, pair, rowsOf, whoHref, whoHtml, yearHtml, recStats, recWord, type Ev } from './_lib';

/** Speakers by recordings, the speaker-less group last. */
export function mashpiim(ctx: SiteCtx): [number | null, Ev[]][] {
  return ctx.cache('fb:mashpiim', () => [...eventsBySpeaker(ctx).entries()].sort((a, b) => {
    if (a[0] === null) return 1;
    if (b[0] === null) return -1;
    return rowsOf(b[1]).length - rowsOf(a[1]).length || a[0] - b[0];
  }));
}

/** One mashpia as a place at the table: name, farbrengens, years. */
export function personItem(ctx: SiteCtx, sp: number | null, evs: Ev[]): string {
  const h = whoHref(ctx, sp);
  const ys = evs.map((e) => e.year).filter((y): y is number => y !== null);
  const span = ys.length ? `${yearHtml(Math.min(...ys))}${Math.max(...ys) !== Math.min(...ys) ? ` – ${yearHtml(Math.max(...ys))}` : ''}` : '';
  const n = rowsOf(evs).length;
  const inner = `<span class="fb-p-n">${whoHtml(ctx, sp)}</span><span class="fb-p-m">${num(evs.length)} ${evs.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')} · ${num(n)} ${recWord(n)}</span>${span ? `<span class="fb-p-y">${span}</span>` : ''}`;
  return `<li>${h ? `<a href="${esc(h)}">${inner}</a>` : inner}</li>`;
}

const who: ModuleDef = {
  name: 'site:who',
  pages(route, ctx) {
    if (!route.path.includes(':speaker')) return [{ path: route.path, vars: {}, title: route.title ?? { en: "The mashpi'im", he: 'המשפיעים' } }];
    return mashpiim(ctx).map(([sp]) => {
      const pr = ctx.speakerPair(sp);
      const t: Bilingual = pr ? { en: pr[1] ?? pr[0] ?? '', he: pr[0] ?? pr[1] ?? '' } : { en: 'No speaker named', he: 'ללא שם המתוועד' };
      const key = sp === null ? NO_SPEAKER : String(sp);
      return { path: route.path.replace(':speaker', key), vars: { speaker: key }, title: t, data: key };
    });
  },
  render(page, _route, ctx) {
    if (page.data === undefined) {
      const all = mashpiim(ctx);
      const named = all.filter(([s]) => s !== null);
      const sub = `${num(named.length)} ${pair('speakers', 'מתוועדים')} · ${recStats(ctx.rows)}`;
      // Speakers by size: 20+ recordings open, then closed groups of 5–19 and under 5 (C2).
      const n = (e: Ev[]) => rowsOf(e).length;
      const ul = (xs: typeof all) => `<ul class="fb-people fb-people-all">${xs.map(([s, e]) => personItem(ctx, s, e)).join('')}</ul>`;
      const big = all.filter(([s, e]) => s === null || n(e) >= 20);
      const mid = all.filter(([s, e]) => s !== null && n(e) >= 5 && n(e) < 20);
      const small = all.filter(([s, e]) => s !== null && n(e) < 5);
      const g = (xs: typeof all, en: string, he: string, id: string) => (xs.length ? group(pair(en, he), ul(xs), { id, count: xs.length, level: 2, open: false }) : '');
      return `${pageHead(ctx, ctx.b(page.title), sub)}${ul(big)}${g(mid, 'With 5 to 19 recordings', 'עם 5 עד 19 הקלטות', 'g-mid')}${g(small, 'With fewer than 5 recordings', 'עם פחות מ־5 הקלטות', 'g-small')}`;
    }
    const key = page.data as string;
    const sp = key === NO_SPEAKER ? null : Number(key);
    const evs = eventsBySpeaker(ctx).get(sp) ?? [];
    const ys = new Map<number | null, Ev[]>();
    for (const e of evs) ys.set(e.year, [...(ys.get(e.year) ?? []), e]);
    const years = [...ys.entries()].sort((a, b) => (b[0] ?? -1) - (a[0] ?? -1));
    const sub = `${num(evs.length)} ${evs.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')} · ${recStats(rowsOf(evs))}`;
    const intro = sp === null
      ? `<p class="fb-intro">${pair(
        'Recordings the source files as a farbrengen without naming who speaks: mostly the niggunim sung at chassidim\'s farbrengens (the Yud-Tes Kislev melave malka, Gimmel Tammuz), grouped by the source\'s category for the evening.',
        'הקלטות שהמקור מתייק כהתוועדות בלי לציין מי מדבר: בעיקר ניגונים שהושרו בהתוועדויות חסידים (מלוה מלכה של י״ט כסלו, ג׳ תמוז), מקובצות לפי הקטגוריה של המקור לאותו ערב.',
      )}</p>`
      : '';
    const blk = (yrs: [number | null, Ev[]][], lv: number) => yrs.map(([y, list]) => `<section class="fb-yr-block" id="y${y ?? 'none'}"><h${lv} class="fb-yr-h">${yearHtml(y)}</h${lv}>${eventList(ctx, list, { who: false, when: true })}</section>`).join('');
    // Over 12 farbrengens: a year grid and closed decade groups; fewer stay as open year blocks.
    // Up to 12: one list with the year on each row (a heading per year would mostly hold one row).
    const blocks = evs.length > 12 ? `<div class="fb-earlier">${decades(ctx, years, blk)}</div>` : eventList(ctx, years.flatMap(([, l]) => l), { who: false, when: true, year: true });
    const jump = '';
    const back = ctx.href('site:who');
    return `${pageHead(ctx, whoHtml(ctx, sp), sub)}${intro}${jump}${blocks}${datesNote()}${back ? `<p class="fb-more"><a href="${esc(back)}">${pair("All the mashpi'im", 'כל המשפיעים')} →</a></p>` : ''}`;
  },
};
export default who;
