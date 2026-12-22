/**
 * A room of the site: one page of rows (lib.roomRows) in closed groups chosen by `by`:
 * - `parsha`: by chumash (the parsha subject's `parent`), a subheading per parsha (`Subject.ord`); rows with no
 *   `parsha` last, by playlist;
 * - `maamar`: Torah Or (`work:torah_or`, subheadings by parsha), then by the year of the maamar (`year` sid),
 *   each with playlist subheadings; rows with neither last;
 * - `farbrengen`: by the day of the year (lib.occasionsOf, first in calendar order), each farbrengen (`event.key`)
 *   a subheading with its year and parts; farbrengens with no day last, by playlist;
 * - `playlist` (default): one group per playlist, biggest first; rows in no playlist last.
 * params: where?: expr; series?: [playlist ids]; rest?: true; by?: as above; intro?: {he,en}
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { byPlaylist, calRank, checkReach, farbList, inSeries, intro, list, occasionsOf, occHref, params, plHref, plName, roomRows, taught, yearHtml } from './lib';

function bucket<K>(rows: RecordingDetail[], key: (r: RecordingDetail) => K): Map<K, RecordingDetail[]> {
  const m = new Map<K, RecordingDetail[]>();
  for (const r of rows) {
    const k = key(r);
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return m;
}

const hrs = (ctx: SiteCtx, rs: RecordingDetail[]) => ctx.stats(rs).h;

/** Rows under parsha subheadings in Torah order (rows of one parsha by year, then playlist order). */
function parshaList(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const m = bucket(rows, (r) => r.parsha[0] ?? '');
  const keys = [...m.keys()].sort((a, b) => (ctx.subject(a)?.ord ?? 1e9) - (ctx.subject(b)?.ord ?? 1e9));
  return keys.map((k) => {
    const rs = (m.get(k) as RecordingDetail[]).sort((a, b) => (taught(a) ?? 1e9) - (taught(b) ?? 1e9) || (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o);
    return `<h3 class="pt-sub">${k ? ctx.subjectHtml(k) : ctx.b({ en: 'Parsha not given', he: 'בלי פרשה' })} <span class="ms-n">${num(rs.length)}</span></h3>${list(ctx, rs, false)}`;
  }).join('');
}

function chumashOf(ctx: SiteCtx, sid: string | undefined): string {
  const s = sid ? ctx.subject(sid) : undefined;
  const p = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return p?.sid ?? '';
}

function byParsha(ctx: SiteCtx, rows: RecordingDetail[]): Sec[] {
  const m = bucket(rows, (r) => chumashOf(ctx, r.parsha[0]));
  const keys = [...m.keys()].filter((k) => k).sort((a, b) => (ctx.subject(a)?.ord ?? 1e9) - (ctx.subject(b)?.ord ?? 1e9));
  const secs: Sec[] = keys.map((k) => {
    const rs = m.get(k) as RecordingDetail[];
    return { id: secId('c-', ctx.sectionKey(k)), label: ctx.subjectHtml(k), count: rs.length, hours: hrs(ctx, rs), body: parshaList(ctx, rs) };
  });
  const none = m.get('');
  if (none?.length) secs.push({ id: 'c-none', label: ctx.b({ en: 'Parsha not given in the data', he: 'הפרשה לא מצוינת בנתונים' }), count: none.length, hours: hrs(ctx, none), body: `<p class="pt-gap">${ctx.b({ en: 'These classes are in his Parsha playlist, but the data does not name their parsha yet. In playlist order.', he: 'השיעורים האלה ברשימת הפרשה שלו, אבל הנתונים עוד לא מציינים את הפרשה. לפי סדר הרשימה.' })}</p>${byPlaylist(ctx, none)}` });
  return secs;
}

function byMaamar(ctx: SiteCtx, rows: RecordingDetail[]): Sec[] {
  const to = rows.filter((r) => r.work.includes('work:torah_or'));
  const rest = rows.filter((r) => !r.work.includes('work:torah_or'));
  const secs: Sec[] = [];
  if (to.length) secs.push({ id: 'm-torah-or', label: ctx.subjectHtml('work:torah_or'), count: to.length, hours: hrs(ctx, to), body: parshaList(ctx, to) });
  const m = bucket(rest, (r) => r.year[0] ?? '');
  const keys = [...m.keys()].filter((k) => k).sort((a, b) => a.localeCompare(b));
  for (const k of keys) {
    const rs = m.get(k) as RecordingDetail[];
    const y = Number(k.slice(5));
    secs.push({ id: secId('m-', k.slice(5)), label: Number.isFinite(y) ? yearHtml(y) : ctx.subjectHtml(k), count: rs.length, hours: hrs(ctx, rs), body: byPlaylist(ctx, rs) });
  }
  const none = m.get('');
  if (none?.length) secs.push({ id: 'm-none', label: ctx.b({ en: 'Year of the maamar not given', he: 'שנת המאמר לא מצוינת' }), count: none.length, hours: hrs(ctx, none), body: byPlaylist(ctx, none) });
  return secs;
}

function byFarbrengen(ctx: SiteCtx, rows: RecordingDetail[]): Sec[] {
  const first = (r: RecordingDetail) => occasionsOf(ctx, r).sort((a, b) => calRank(ctx, a) - calRank(ctx, b))[0] ?? '';
  const m = bucket(rows, first);
  const keys = [...m.keys()].filter((k) => k).sort((a, b) => calRank(ctx, a) - calRank(ctx, b));
  const secs: Sec[] = keys.map((k) => {
    const rs = m.get(k) as RecordingDetail[];
    const href = occHref(ctx, k);
    const links = href ? `<a href="${esc(href)}">${ctx.b({ en: 'Everything he taught for this day', he: 'כל מה שלימד ליום הזה' })} <span aria-hidden="true">→</span></a>` : '';
    return { id: secId('d-', ctx.sectionKey(k)), label: ctx.subjectHtml(k), count: rs.length, hours: hrs(ctx, rs), body: farbList(ctx, rs), ...(links ? { links } : {}) };
  });
  const none = m.get('');
  if (none?.length) secs.push({ id: 'd-none', label: ctx.b({ en: 'Day not given in the data', he: 'היום לא מצוין בנתונים' }), count: none.length, hours: hrs(ctx, none), body: byPlaylist(ctx, none) });
  return secs;
}

function byPlaylists(ctx: SiteCtx, rows: RecordingDetail[]): Sec[] {
  const m = bucket(inSeries(rows), (r) => r.series_id ?? '');
  const keys = [...m.keys()].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || (m.get(b)?.length ?? 0) - (m.get(a)?.length ?? 0) || a.localeCompare(b));
  return keys.map((k) => {
    const rs = m.get(k) as RecordingDetail[];
    const href = plHref(ctx, k || null);
    const whole = href && ctx.model.series.get(k) && rs.length < (ctx.model.series.get(k)?.r.length ?? 0);
    const links = href ? `<a href="${esc(href)}">${ctx.b(whole ? { en: 'The whole playlist', he: 'כל הרשימה' } : { en: 'The playlist, with progress', he: 'הרשימה, עם מעקב התקדמות' })} <span aria-hidden="true">→</span></a>` : '';
    return { id: secId('p-', k || 'none'), label: k ? plName(ctx, k) : ctx.b({ en: 'In no playlist', he: 'לא ברשימת השמעה' }), count: rs.length, hours: hrs(ctx, rs), body: list(ctx, rs, false), ...(links ? { links } : {}) };
  });
}

const room: ModuleDef = {
  name: 'site:room',
  pages(route, ctx) {
    checkReach(ctx);
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const rows = roomRows(ctx, route);
    const by = typeof p['by'] === 'string' ? p['by'] : 'playlist';
    const secs = by === 'parsha' ? byParsha(ctx, rows) : by === 'maamar' ? byMaamar(ctx, rows) : by === 'farbrengen' ? byFarbrengen(ctx, rows) : byPlaylists(ctx, rows);
    const n = secs.reduce((a, s) => a + s.count, 0);
    if (n !== rows.length) throw new Error(`paltiel ${route.path}: groups hold ${n} of ${rows.length} rows`);
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro(ctx, p)}<div data-ms-queue>${sections(ctx, secs, { closed: true })}</div>`;
  },
};
export default room;
