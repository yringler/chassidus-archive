/**
 * The three story shelves, `/full/`, `/short/`, `/hebrew/` (lib.kindOf: `l` he, else `is_full`),
 * as zichronos.app has them, but grouped so a page opens short:
 * - the shelf's page: its recordings with a place in the year, in closed groups by month (the
 *   first month a recording is filed under); the rest under "Not tied to a date", inline, or with
 *   `az` (a route path) on their own A–Z page, the group then an index entry with its count;
 * - with `part: "az"`: those undated recordings in closed groups by first letter of the title.
 * params: { kind: "full" | "short" | "hebrew", part?: "az", az?: "/full/a-z/" }
 */
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { MONTH_ORDER, monthName, sections, str, type Params, type Sec } from '../../../framework/modules/util';
import { KIND_SUB, KIND_T, counted, kindOf, listHtml, monthsOf, order, playAll, stats, t2, type Kind, type Row } from './lib';

function letterOf(t: string): string {
  const c = t.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').charAt(0).toUpperCase();
  return /\p{L}/u.test(c) ? c : '#';
}

function azSecs(ctx: Parameters<ModuleDef['render']>[2], rows: Row[]): Sec[] {
  const m = new Map<string, Row[]>();
  for (const r of rows) {
    const l = letterOf(r.title);
    m.set(l, [...(m.get(l) ?? []), r]);
  }
  return [...m].sort((a, b) => (a[0] === '#' ? -1 : b[0] === '#' ? 1 : a[0].localeCompare(b[0])))
    .map(([l, rs]) => ({ id: `l-${l === '#' ? 'n' : l.toLowerCase()}`, label: `<span dir="auto">${esc(l)}</span>`, count: rs.length, body: listHtml(ctx, order(rs)) }));
}

const shelf: ModuleDef = {
  name: 'site:shelf',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const k = str(p, 'kind') as Kind;
    const az = str(p, 'part') === 'az';
    const title = az ? { en: `${KIND_T[k].en}: not tied to a date`, he: `${KIND_T[k].he}: בלי תאריך` } : KIND_T[k];
    return [{ path: route.path, vars: {}, title: route.title ?? title }];
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const k = str(p, 'kind') as Kind;
    const all = counted(ctx).filter((r) => kindOf(r) === k);
    const undated = all.filter((r) => !monthsOf(ctx, r).length);
    if (str(p, 'part') === 'az') {
      const why = `<p class="ms-note">${t2('Recordings of this shelf that no day or month is filed under, A to Z by title.', 'הקלטות במדף זה שאינן מתויקות תחת יום או חודש, לפי א״ב של הכותרת.')}</p>`;
      return `${pageHead(ctx, ctx.b(page.title), stats(ctx, undated))}${why}<div class="zk-list" data-ms-queue data-ms-filterable>${playAll(ctx, undated)}${sections(ctx, azSecs(ctx, undated))}</div>`;
    }
    const byMonth = new Map<string, Row[]>();
    for (const r of all) {
      const mm = monthsOf(ctx, r)[0];
      if (mm) byMonth.set(mm, [...(byMonth.get(mm) ?? []), r]);
    }
    const secs: Sec[] = MONTH_ORDER.filter((mm) => byMonth.has(mm)).map((mm) => {
      const rs = order(byMonth.get(mm) as Row[]);
      return { id: `m-${mm}`, label: ctx.b(monthName(ctx, mm)), count: rs.length, body: listHtml(ctx, rs) };
    });
    const azPath = str(p, 'az');
    if (undated.length) {
      const label = t2('Not tied to a date', 'בלי תאריך');
      secs.push(azPath ? { id: 'undated', label: `${label}, A–Z`, count: undated.length, href: ctx.base + azPath } : { id: 'undated', label, count: undated.length, body: listHtml(ctx, order(undated)) });
    }
    const dated = all.filter((r) => monthsOf(ctx, r).length);
    const inView = azPath ? dated : all;
    return `${pageHead(ctx, ctx.b(KIND_T[k]), `${stats(ctx, all)} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.b(KIND_SUB[k])}`)}<div class="zk-list" data-ms-queue data-ms-filterable>${playAll(ctx, inView)}${sections(ctx, secs, { index: 'list' })}</div>`;
  },
};
export default shelf;
