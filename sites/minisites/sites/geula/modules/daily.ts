/**
 * geula `site:daily` (/daily/:n/): "today's piece" (geula.md, "A daily piece").
 *
 * One short recording a day, the same for every visitor on a date and different the next day.
 * The pieces are a fixed, numbered pool, short items first (core rows under `max_s`, shortest
 * first). Each date maps to pool[epoch day mod pool size], so the choice is deterministic and
 * stable across rebuilds. Seasonal lift: during Bein HaMetzarim (17 Tammuz – 9 Av) the day draws
 * from a pool of pieces on galus, the Beis HaMikdash and the Three Weeks, and around Yud-Alef
 * Nissan (1–11 Nissan) from pieces dated in Nissan; those pages carry a banner to the related
 * shelves.
 *
 * The date → page table is written to /geula/_/data/today.json (the Worker's TodayFile shape), so
 * the Worker's /geula/today redirect and the framework's "today" box on the home page
 * (`data-ms-today`, which loads the page's [data-ms-today-content]) both use it. No Hebrew date is
 * computed in the browser.
 * params: max_s? (900), season_max_s? (1800), banners: {bein: {...}, nissan: {...}} (see site.json)
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { clock } from '../../../framework/shared/format';

type Season = 'bein' | 'nissan' | null;
interface Banner { text: Bilingual; links: { href: string; label: Bilingual }[] }
interface Pool { all: { row: RecordingDetail; season: Season }[]; general: number[]; bein: number[]; nissan: number[] }

const inBein = (cal: string) => /^cal:10-(1[7-9]|2\d)$/.test(cal) || /^cal:11-0[1-9]$/.test(cal);
const inNissan = (cal: string) => /^cal:07-(0[1-9]|1[01])$/.test(cal);
export const seasonOf = (cal: string): Season => (inBein(cal) ? 'bein' : inNissan(cal) ? 'nissan' : null);

const byShort = (a: RecordingDetail, b: RecordingDetail) => (a.duration_s ?? 1e9) - (b.duration_s ?? 1e9) || a.o - b.o;

export function pool(ctx: SiteCtx, p: Record<string, unknown>): Pool {
  return ctx.cache('geula:daily', () => {
    const max = typeof p['max_s'] === 'number' ? p['max_s'] : 900;
    const smax = typeof p['season_max_s'] === 'number' ? p['season_max_s'] : 1800;
    const short = (r: RecordingDetail, m: number) => r.duration_s !== null && r.duration_s <= m && r.play !== null;
    const benR = ctx.rows.filter((r) => short(r, smax) && (r.cal.includes('cal:bein_hametzarim') || r.cal.some(inBein) || r.topics.includes('topic:galus') || r.topics.includes('topic:beis_hamikdash'))).sort(byShort).slice(0, 22); // 17 Tammuz – 9 Av is 22 days
    const nisR = ctx.rows.filter((r) => short(r, smax) && r.cal.some((c) => c.startsWith('cal:07'))).sort(byShort).slice(0, 11); // 1–11 Nissan
    const genR = ctx.rows.filter((r) => short(r, max)).sort(byShort);
    const all: Pool['all'] = [];
    const add = (rows: RecordingDetail[], season: Season) => rows.map((row) => { all.push({ row, season }); return all.length - 1; });
    const general = add(genR, null);
    const bein = benR.length >= 3 ? add(benR, 'bein') : general;
    const nissan = nisR.length >= 3 ? add(nisR, 'nissan') : general;
    return { all, general, bein, nissan };
  });
}

/** Days since 1970-01-01 of a civil date. */
const epochDay = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);

const daily: ModuleDef = {
  name: 'site:daily',
  pages(route, ctx) {
    if (!route.path.includes(':n')) throw new Error('site:daily needs :n in the route');
    const P = pool(ctx, route.params ?? {});
    const path = (i: number) => route.path.replace(':n', String(i + 1));
    // The date table (Worker + home box).
    if (ctx.days.length) {
      const p = ctx.days.map((d) => {
        const list = P[seasonOf(d.cal) ?? 'general'];
        return ctx.base + path(list[epochDay(d.d) % list.length] as number);
      });
      ctx.shard('today', { from: ctx.days[0]?.d, to: ctx.days[ctx.days.length - 1]?.d, p });
    }
    return P.all.map((x, i): PageSpec => ({ path: path(i), vars: { n: String(i + 1) }, title: { en: `Today's piece · ${i + 1}`, he: `הקטע היומי · ${i + 1}` }, data: i }));
  },
  render(page, route, ctx) {
    const P = pool(ctx, route.params ?? {});
    const x = P.all[page.data as number];
    if (!x) throw new Error('site:daily: no piece');
    const r = x.row;
    const banners = (route.params?.['banners'] ?? {}) as Record<string, Banner>;
    const b = x.season ? banners[x.season] : undefined;
    const banner = b ? `<aside class="season"><p>${ctx.b(b.text)}</p><ul>${b.links.map((l) => `<li><a href="${esc(l.href)}">${ctx.b(l.label)} <span class="arr" aria-hidden="true">→</span></a></li>`).join('')}</ul></aside>` : '';
    const len = r.duration_s ? `<span class="daily-len">${clock(r.duration_s)}</span>` : '';
    const head = pageHead(ctx, `<span class="ui-en">Today's piece</span><span class="ui-he" lang="he" dir="rtl">הקטע היומי</span>`, `${ctx.speakerHtml(r.speaker_id)} ${len}`);
    return `<div class="horizon" aria-hidden="true"></div><div class="daily-piece" data-ms-today-content data-ms-queue>${head}${banner}${ctx.list([r], { toolbar: false })}<p class="daily-note"><span class="ui-en">A new piece every day, the same for everyone.</span><span class="ui-he" lang="he" dir="rtl">קטע חדש בכל יום, אותו קטע לכולם.</span> <a href="${esc(`${ctx.base}/short/`)}"><span class="ui-en">More short pieces</span><span class="ui-he" lang="he" dir="rtl">עוד קטעים קצרים</span></a></p></div>`;
  },
};
export default daily;
