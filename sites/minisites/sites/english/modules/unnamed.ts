/**
 * english `site:unnamed` (/teachers/not-named/): the classes whose teacher the data does not name, so that each is on a page:
 * by the day of the year they are for, else by playlist or series. Groups of one class are joined at the end.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { calRank, occasionsOf } from '../../paltiel/modules/lib';
import { yearX } from './lib';

export function unnamedRows(ctx: SiteCtx): RecordingDetail[] {
  return ctx.rows.filter((r) => r.speaker_id === null);
}

const mod: ModuleDef = {
  name: 'site:unnamed',
  pages: (route, ctx) => [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }],
  render(page, _route, ctx) {
    const rows = unnamedRows(ctx);
    const isDay = (k: string) => k.startsWith('cal:');
    const keyOf = (r: RecordingDetail) => occasionsOf(ctx, r).sort((a, b) => calRank(ctx, a) - calRank(ctx, b))[0] ?? r.series_id ?? '';
    const m = new Map<string, RecordingDetail[]>();
    for (const r of rows) m.set(keyOf(r), [...(m.get(keyOf(r)) ?? []), r]);
    const name = (k: string) => (isDay(k) ? ctx.subjectHtml(k) : `<span dir="auto">${esc(ctx.model.series.get(k)?.name ?? k)}</span>`);
    const big = [...m.entries()].filter(([k, rs]) => k && rs.length > 1)
      .sort(([a, x], [b, y]) => (isDay(a) ? 0 : 1) - (isDay(b) ? 0 : 1) || (isDay(a) ? calRank(ctx, a) - calRank(ctx, b) : y.length - x.length));
    const sec = (id: string, label: string, rs: RecordingDetail[]): Sec => ({ id, label, count: rs.length, hours: ctx.stats(rs).h, body: ctx.list(rs, { x: yearX, toolbar: false }) });
    const secs = big.map(([k, rs]) => sec(secId('g-', isDay(k) ? ctx.sectionKey(k) : k), name(k), rs));
    const on = new Set(big.flatMap(([, rs]) => rs));
    const rest = rows.filter((r) => !on.has(r));
    if (rest.length) secs.push(sec('g-other', ctx.b({ en: 'Other classes', he: 'שיעורים נוספים' }), rest));
    const intro = ctx.b({
      en: 'The catalog does not say who gives these classes, though the title often does. They are listed by the day of the year they are for, then by playlist.',
      he: 'בקטלוג לא צוין מי מגיד את השיעורים האלה, אף שלעתים קרובות הכותרת אומרת זאת. הם מסודרים לפי היום בשנה, ואחר כך לפי רשימת ההשמעה.',
    });
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}<p class="page-intro">${intro}</p><div data-ms-queue>${sections(ctx, secs, { closed: true })}</div>`;
  },
};
export default mod;
