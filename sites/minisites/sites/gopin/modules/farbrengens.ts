/**
 * His farbrengens, `/farbrengens/` (replan 2026-12, decision 4): the rows with `genre:farbrengen`, by
 * the year he held them (`class_date.taught_year`), each year a closed group with a year index on top
 * (2026-12-22: with the @chassidus channel a group per farbrengen made a page of one-row groups). In a year,
 * a farbrengen (`event.key`, compared whole) of several recordings is a heading with its occasion (the rows'
 * `cal` subjects) and language over its parts in order (`part_no`, then `series_pos`); one of a single
 * recording is its row, labelled with the occasion, before those with a heading. Rows with no `event` (the HM farbrengens) are "Other
 * farbrengens" in their year. The day pages (`/moadim/:cal/`) link each farbrengen here
 * (lib.ts `farbAnchor`).
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { secAllButton } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { farbAnchor, farbTitle, groupHtml, hoursOf, isFarbrengen, langOf, langsLine, noLangChip, SEP, seriesOrder, yearHtml } from './lib';

interface Farb { anchor: string; event: boolean; rows: RecordingDetail[] }
interface Year { year: number | null; farbs: Farb[]; rows: RecordingDetail[] }

const partOrder = (a: RecordingDetail, b: RecordingDetail) => (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o;

export function farbYears(ctx: SiteCtx): Year[] {
  return ctx.cache('gp:farbs', () => {
    const rows = ctx.rows.filter(isFarbrengen);
    const by = new Map<number | null, Map<string, Farb>>();
    for (const r of rows) {
      const y = r.class_date?.taught_year ?? null;
      const m = by.get(y) ?? new Map<string, Farb>();
      by.set(y, m);
      const a = farbAnchor(r);
      const f = m.get(a) ?? { anchor: a, event: !!r.event?.key, rows: [] };
      m.set(a, f);
      f.rows.push(r);
    }
    const out: Year[] = [];
    for (const [year, m] of by) {
      const farbs = [...m.values()];
      for (const f of farbs) f.rows.sort(partOrder);
      // In the year: by the first occasion's place in the year (`Subject.ord`), the ones with no event last.
      const ord = (f: Farb) => (!f.event ? 1e9 : Math.min(...f.rows.flatMap((r) => r.cal.map((c) => ctx.subject(c)?.ord ?? 1e8)), 1e8));
      farbs.sort((a, b) => ord(a) - ord(b) || (a.rows[0]?.o ?? 0) - (b.rows[0]?.o ?? 0));
      out.push({ year, farbs, rows: farbs.flatMap((f) => f.rows) });
    }
    return out.sort((a, b) => (a.year ?? 1e9) - (b.year ?? 1e9));
  });
}

function yearId(y: Year): string {
  return `y-${y.year ?? 'none'}`;
}

function chips(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const none = rows.some((r) => langOf(r) === null) ? ` ${noLangChip()}` : '';
  return `<span class="gp-langs">${langsLine(ctx, rows)}${none}</span>`;
}

/** A row's occasions as its list label. */
function occX(ctx: SiteCtx, r: RecordingDetail): [string, string] | null {
  const os = r.cal.map((c) => ctx.subject(c)).filter((s) => !!s);
  if (!os.length) return null;
  return [os.map((s) => s.label_en ?? s.label_he ?? s.sid).join(', '), os.map((s) => s.label_he ?? s.label_en ?? s.sid).join(', ')];
}

const isOne = (f: Farb): boolean => f.event && f.rows.length === 1;

/** One farbrengen in its year: a heading over its parts, or its one recording's row; `id` is what the day pages link. */
function farbHtml(ctx: SiteCtx, f: Farb): string {
  const one = isOne(f);
  const list = ctx.list(f.event ? f.rows : seriesOrder(f.rows), { cls: 'ms-list-c', toolbar: false, ...(one || !f.event ? { x: (r: RecordingDetail) => occX(ctx, r) } : {}) });
  const head = one ? '' : `<h3 class="gp-farb-h">${farbTitle(ctx, f.rows)} ${chips(ctx, f.rows)} <span class="ms-n">${ctx.statsHtml(f.rows)}</span></h3>`;
  return `<div id="${esc(f.anchor)}">${head}${list}</div>`;
}

const mod: ModuleDef = {
  name: 'site:farbrengens',
  pages(route) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'התוועדויות', en: 'Farbrengens' } }];
  },
  render(page, _route, ctx) {
    const ys = farbYears(ctx);
    const all = ys.flatMap((y) => y.rows);
    const index = `<nav class="gp-yearnav" data-sec-index aria-label="${esc('Years')}"><ol>${ys.map((y) => `<li><a href="#${yearId(y)}">${y.year ? yearHtml(y.year) : bi('Year not given', 'בלי שנה')}</a> <span class="ms-n">${num(y.rows.length)}</span></li>`).join('')}</ol></nav>`;
    const blocks = ys.map((y) => groupHtml(
      `${y.year ? yearHtml(y.year) : bi('Year not given', 'בלי שנה')} ${chips(ctx, y.rows)}`,
      `<div data-ms-queue>${[...y.farbs.filter(isOne), ...y.farbs.filter((f) => !isOne(f))].map((f) => farbHtml(ctx, f)).join('')}</div>`,
      { id: yearId(y), count: y.rows.length, hours: hoursOf(y.rows), level: 2, open: false, cls: 'gp-farb-year' },
    )).join('');
    const intro = `<p class="gp-intro">${bi(
      `His farbrengens by the year he held them, each under its occasion, one in several parts with its parts in order. The Heichal Menachem recordings are under "Other farbrengens" in their year.`,
      `התוועדויותיו לפי השנה, כל אחת לפי המועד שלה, והתוועדות בכמה חלקים עם חלקיה לפי הסדר. ההקלטות של היכל מנחם נמצאות תחת "התוועדויות נוספות" בשנתן.`,
    )} <a href="${esc(`${ctx.base}/moadim/`)}">${bi('By the day of the year', 'לפי ימי השנה')} →</a></p>`;
    return `${pageHead(ctx, ctx.b(page.title), `${chips(ctx, all)}${SEP}${ctx.statsHtml(all)}`)}${intro}${index}<p class="ms-secs-bar">${secAllButton(ctx)}</p><div class="ms-secs-grid">${blocks}</div>`;
  },
};
export default mod;
