/**
 * His farbrengens, `/farbrengens/` (replan 2026-12, decision 4): the rows with `genre:farbrengen`, by
 * the year he held them (`class_date.taught_year`), a year index on top. In a year, each farbrengen
 * (`event.key`, compared whole) is a closed group headed by its occasion (the rows' `cal` subjects) and
 * its year, its parts in order (`part_no`, then `series_pos`); the language is a chip on the group,
 * since two columns would be half empty. Rows with no `event` (the HM farbrengens) are "Other
 * farbrengens" in their year, by class. The day pages (`/moadim/:cal/`) link each farbrengen here
 * (lib.ts `farbAnchor`).
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { classList, farbAnchor, groupHtml, hoursOf, isFarbrengen, langOf, langsLine, noLangChip, SEP, yearHtml } from './lib';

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

/** A farbrengen's heading: its occasions (the `cal` subjects its rows carry), else the first part's title as given. */
function farbTitle(ctx: SiteCtx, f: Farb, year: number | null): string {
  if (!f.event) return bi('Other farbrengens', 'התוועדויות נוספות');
  const cals = [...new Set(f.rows.flatMap((r) => r.cal))];
  const head = cals.length ? cals.map((c) => ctx.subjectHtml(c)).join(' · ') : `<span dir="auto">${esc(f.rows[0]?.title ?? '')}</span>`;
  return `${head}${year ? ` <span class="gp-span">${yearHtml(year)}</span>` : ''}`;
}

const mod: ModuleDef = {
  name: 'site:farbrengens',
  pages(route) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'התוועדויות', en: 'Farbrengens' } }];
  },
  render(page, _route, ctx) {
    const ys = farbYears(ctx);
    const all = ys.flatMap((y) => y.rows);
    const events = ys.reduce((a, y) => a + y.farbs.filter((f) => f.event).length, 0);
    const index = `<nav class="gp-yearnav" aria-label="${esc('Years')}"><ol>${ys.map((y) => `<li><a href="#${yearId(y)}">${y.year ? yearHtml(y.year) : bi('Year not given', 'בלי שנה')}</a> <span class="ms-n">${num(y.rows.length)}</span></li>`).join('')}</ol></nav>`;
    const blocks = ys.map((y) => {
      const groups = y.farbs.map((f) => {
        const body = f.event ? ctx.list(f.rows, { cls: 'ms-list-c' }) : classList(ctx, f.rows, 3);
        return groupHtml(`${farbTitle(ctx, f, y.year)} ${chips(ctx, f.rows)}`, body, { id: f.anchor, count: f.rows.length, hours: hoursOf(f.rows), level: 3, open: false });
      }).join('');
      return `<section class="gp-farb-year" id="${yearId(y)}"><h2>${y.year ? yearHtml(y.year) : bi('Year not given', 'בלי שנה')} <span class="ms-n">${num(y.farbs.length)} ${bi('farbrengens', 'התוועדויות')}${SEP}${ctx.statsHtml(y.rows)}</span></h2>${groups}</section>`;
    }).join('');
    const intro = `<p class="gp-intro">${bi(
      `His farbrengens by the year he held them, each with its parts in order. ${num(events)} come from chasidut.net, which names the occasion and the year; the Heichal Menachem recordings are under "Other farbrengens" in their year. A farbrengen whose language the data does not give yet is marked so.`,
      `התוועדויותיו לפי השנה, כל התוועדות עם חלקיה לפי הסדר. ${num(events)} מהן מאתר chasidut.net, שמציין את המועד והשנה; ההקלטות של היכל מנחם נמצאות תחת "התוועדויות נוספות" בשנתן. התוועדות שעוד לא ידועה שפתה מסומנת כך.`,
    )} <a href="${esc(`${ctx.base}/moadim/`)}">${bi('By the day of the year', 'לפי ימי השנה')} →</a></p>`;
    return `${pageHead(ctx, ctx.b(page.title), `${chips(ctx, all)}${SEP}${ctx.statsHtml(all)}`)}${intro}${index}${blocks}`;
  },
};
export default mod;
