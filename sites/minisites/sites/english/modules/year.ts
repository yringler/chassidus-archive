/**
 * english `site:year`, "This time of year": the English classes and farbrengens for the days of the Jewish year.
 * `/year/`: the months from Tishrei, each with its days by name. A day of DAY_MIN recordings or more opens a page of its own,
 * `/year/:cal/`; the smaller ones are listed under their month, closed. The visitor's month is marked (site.json `local_date`).
 * A day's page: the farbrengens (newest first), then the classes by teacher; links to the same day on Moadim and Farbrengen.
 *
 * Fields: `cal` with `cal_role` (occasion), Subject `parent` / `ord` for the month and the order (paltiel's lib, which reads
 * the same fields), `genre`, `event.key`, `class_date.taught_year`. Rambam and the daily Tanya are left out (lib.NOT_ELSEWHERE).
 * params: intro?: {he,en}; moadim?: [day keys with a page there]; farbrengen?: [the same]
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { MONTH_ORDER, secId, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { calRank, monthLabel, monthOf, occasionsOf } from '../../paltiel/modules/lib';
import { byTeacher, NOT_ELSEWHERE, yearX } from './lib';

/** The Pirkei Avos course is tagged with every month of the summer it is learned in: it has its own page, linked under the months. */
const NOT_AVOS = { not: { has: ['work', 'work:pirkei_avos'] } };

/** A day with fewer recordings is listed under its month. */
const DAY_MIN = 10;

type Occ = [string, RecordingDetail[]];

export function occasions(ctx: SiteCtx): Occ[] {
  return ctx.cache('english:occ', () => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.filter(ctx.rows, { all: [NOT_ELSEWHERE, NOT_AVOS] })) for (const c of occasionsOf(ctx, r)) m.set(c, [...(m.get(c) ?? []), r]);
    return [...m].sort((a, b) => calRank(ctx, a[0]) - calRank(ctx, b[0]) || a[0].localeCompare(b[0]));
  });
}

const isFarb = (r: RecordingDetail) => r.genre.includes('genre:farbrengen');

/** The days that have a page of their own and farbrengens on it: the farbrengens exactly as that page lists them. */
export function farbDays(ctx: SiteCtx): { sid: string; rows: RecordingDetail[]; href: string }[] {
  return occasions(ctx).filter(([, rs]) => rs.length >= DAY_MIN).map(([sid, rs]) => ({
    sid, rows: rs.filter(isFarb), href: `${ctx.href('site:year', () => true, { cal: ctx.sectionKey(sid) }) as string}#farbrengens`,
  })).filter((d) => d.rows.length);
}

/** Rows newest class year first, the parts of one farbrengen (`event.key`) together and in order. */
export function farbOrder(rows: RecordingDetail[]): RecordingDetail[] {
  const y = (r: RecordingDetail) => r.class_date?.taught_year ?? 0;
  const key = (r: RecordingDetail) => r.event?.key ?? r.id;
  const top = new Map<string, number>();
  for (const r of rows) top.set(key(r), Math.max(top.get(key(r)) ?? 0, y(r)));
  return [...rows].sort((a, b) => (top.get(key(b)) as number) - (top.get(key(a)) as number) || key(a).localeCompare(key(b))
    || (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o);
}

/** An occasion's name; the month as a whole says so, beside its days. */
export function occHtml(ctx: SiteCtx, sid: string): string {
  const name = ctx.subjectHtml(sid);
  return ctx.subject(sid)?.cal_kind === 'month' ? `${name} ${ctx.b({ en: '(the month)', he: '(החודש)' })}` : name;
}

const year: ModuleDef = {
  name: 'site:year',
  pages(route, ctx) {
    if (!route.path.includes(':cal')) return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
    return occasions(ctx).filter(([, rs]) => rs.length >= DAY_MIN).map(([sid]) => {
      const s = ctx.subject(sid);
      const cal = ctx.sectionKey(sid);
      return { path: route.path.replace(':cal', cal), vars: { cal }, title: { en: s?.label_en ?? s?.label_he ?? cal, he: s?.label_he ?? cal }, data: sid };
    });
  },
  render(page, route, ctx) {
    const list = (rs: RecordingDetail[]) => ctx.list(rs, { x: yearX, toolbar: false });
    const href = (sid: string) => ctx.href('site:year', () => true, { cal: ctx.sectionKey(sid) }) as string;
    const all = occasions(ctx);
    if (typeof page.data !== 'string') {
      const intro = route.params?.['intro'] as Bilingual | undefined;
      const months = new Map<string, Occ[]>();
      for (const o of all) {
        const k = monthOf(ctx, o[0]) ?? '';
        months.set(k, [...(months.get(k) ?? []), o]);
      }
      const at = (k: string) => (k ? MONTH_ORDER.indexOf(k) : 99);
      const keys = [...months.keys()].sort((a, b) => at(a) - at(b));
      const uniq = (os: Occ[]) => [...new Set(os.flatMap(([, rs]) => rs))];
      const jump = `<nav aria-label="Months" data-he-label="חודשים" data-sec-index><ul class="ms-index ms-outline-list yr-jump" data-level="month">${keys.map((k) => `<li${k ? ` data-k="${k}"` : ''}><a href="#${secId('m-', k || 'seasons')}"><span class="ms-idx-t">${monthLabel(ctx, k || null)}</span></a></li>`).join('')}</ul></nav>`;
      const body = keys.map((k) => {
        const os = months.get(k) as Occ[];
        const big = os.filter(([, rs]) => rs.length >= DAY_MIN);
        const small = os.filter(([, rs]) => rs.length < DAY_MIN);
        const items = big.map(([sid, rs]) => `<li><a href="${esc(href(sid))}">${occHtml(ctx, sid)}</a> <span class="ms-n">${num(rs.length)}</span></li>`).join('');
        const label = big.length ? { en: 'Other days', he: 'ימים נוספים' } : { en: 'All of them', he: 'כולם' };
        const fold = small.length
          ? `<details class="ms-group yr-more" data-ms-queue><summary><span class="ms-group-t">${ctx.b(label)}</span> <span class="ms-n">${num(uniq(small).length)}</span></summary>${small.map(([sid, rs]) => `<h3 class="ms-subhead">${occHtml(ctx, sid)} <span class="ms-n">${num(rs.length)}</span></h3>${list(farbOrder(rs))}`).join('')}</details>`
          : '';
        return `<section class="yr-month" id="${secId('m-', k || 'seasons')}"${k ? ` data-month="${esc(k)}"` : ''}><h2>${monthLabel(ctx, k || null)} <span class="ms-n">${num(uniq(os).length)}</span></h2>${items ? `<ul class="yr-chips">${items}</ul>` : ''}${fold}</section>`;
      }).join('');
      const avos = ctx.filter(ctx.rows, { has: ['work', 'work:pirkei_avos'] }).length;
      const summer = avos ? `<p class="page-intro"><a href="${esc(`${ctx.base}/sefarim/pirkei-avos/`)}">${ctx.b({ en: 'From Pesach to Rosh Hashana: Pirkei Avos, a mishnah at a time', he: 'מפסח עד ראש השנה: פרקי אבות, משנה אחר משנה' })} <span aria-hidden="true">→</span></a></p>` : '';
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(uniq(all), true))}${intro ? `<p class="page-intro">${ctx.b(intro)}</p>` : ''}${jump}<div class="yr-months">${body}</div>${summer}`;
    }
    const sid = page.data;
    const rows = all.find(([s]) => s === sid)?.[1] ?? [];
    const farb = farbOrder(rows.filter(isFarb));
    const cls = rows.filter((r) => !isFarb(r));
    const secs: Sec[] = [];
    if (farb.length) secs.push({ id: 'farbrengens', label: ctx.b({ en: 'Farbrengens', he: 'התוועדויות' }), count: farb.length, hours: ctx.stats(farb).h, body: list(farb) });
    const teachers = byTeacher(ctx, cls);
    for (const t of teachers) secs.push({ id: `t-${t.key}`, label: t.title, count: t.rows.length, hours: ctx.stats(t.rows).h, body: list(t.rows) });
    const key = page.vars['cal'] as string;
    const index = ctx.routes.find((r) => r.module === 'site:year' && !r.path.includes(':'));
    const has = (k: string) => ((index?.params?.[k] ?? []) as string[]).includes(key);
    const links = [
      has('moadim') ? `<li><a href="/moadim/${esc(key)}/">${ctx.b({ en: 'This day in every language, on the Moadim site', he: 'היום הזה בכל השפות, באתר המועדים' })} <span aria-hidden="true">→</span></a></li>` : '',
      has('farbrengen') ? `<li><a href="/farbrengen/day/${esc(key)}/">${ctx.b({ en: "Everyone's farbrengens for this day, on the Farbrengen site", he: 'כל ההתוועדויות ליום הזה, באתר ההתוועדויות' })} <span aria-hidden="true">→</span></a></li>` : '',
    ].join('');
    const more = links ? `<aside class="more-in"><h2>${ctx.b({ en: 'More for this day', he: 'עוד ליום הזה' })}</h2><ul>${links}</ul></aside>` : '';
    return `${pageHead(ctx, occHtml(ctx, sid), ctx.statsHtml(rows, true))}<div data-ms-queue>${sections(ctx, secs)}</div>${more}`;
  },
};
export default year;
