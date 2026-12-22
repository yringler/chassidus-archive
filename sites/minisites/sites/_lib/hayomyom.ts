/**
 * Shared by the mini-sites (not a site: no site.json). Hayom Yom, which many teachers give a short class on every day:
 * one teacher at a time on a day's card (yomi `site:day`, a card's `teachers` param), and the order of the teachers and
 * years within a day (_lib/daily.ts, yomi's, reb-leibel's and farkash's lists).
 *
 * Fields: `speaker_id`, `cal` (the day the reading is for), `class_date.taught_year` (the class year a source states;
 * never the upload day). Nothing is read from a title.
 *
 * The card is static HTML that works without script (the default teacher's class, the others in a closed list); the
 * client (framework/client/prefs.ts `pick`) puts the visitor's own teacher in front, the one `data-ms-myteacher` keeps on
 * the device. "Play all" plays the class in front only: the rest is `data-ms-aside` (client/main.ts queueOf).
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, type SiteCtx } from '../../build/context';
import { bySpeaker, hebYear } from '../../framework/modules/util';
import { num } from '../../framework/shared/format';

export function taughtYear(r: RecordingDetail): number | null {
  return r.class_date?.taught_year ?? null;
}

/** A row's extra label: its class year, where a source states one. */
export function taughtX(r: RecordingDetail): [string, string] | null {
  const y = taughtYear(r);
  return y ? [String(y), hebYear(y)] : null;
}

/** The days of the year (`cal:MM-DD`) a list of rows is for. */
export function daysOf(rows: readonly RecordingDetail[]): Set<string> {
  return new Set(rows.flatMap((r) => r.cal.filter((c) => /^cal:\d\d-\d\d$/.test(c))));
}

/** Teachers in the order a day lists them: `first`, then by how many days of the year each has in `rows`; no name last. */
export function teacherRank(ctx: SiteCtx, rows: RecordingDetail[], first: number): (sp: number | null) => number {
  const order = ctx.cache(`hy:rank:${first}:${rows.length}`, () => new Map(bySpeaker(rows)
    .map(([sp, rs]) => ({ sp, n: sp === null ? -1 : sp === first ? Infinity : daysOf(rs).size }))
    .sort((a, b) => b.n - a.n).map((x, i) => [x.sp, i] as const)));
  return (sp) => order.get(sp) ?? 1e6;
}

/** Newest class year first; rows with no year last, as they come. */
export function newestFirst(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => (taughtYear(b) ?? 0) - (taughtYear(a) ?? 0) || a.o - b.o);
}

/** A closed list inside the card, outside "Play all". Not a `data-sec` group: the page's index lists the cards, not these. */
const fold = (label: string, body: string, cls: string, attrs = ''): string => `<details class="ms-group ${cls}" data-ms-aside${attrs}><summary><span class="ms-group-t">${label}</span></summary>${body}</details>`;

/**
 * One day's classes as a card's body: the first teacher's newest class in front, his other classes of the day and the other
 * teachers in closed lists under it, one line a teacher, each with "Make him my teacher".
 */
export function teacherCard(ctx: SiteCtx, rows: RecordingDetail[], rank: (sp: number | null) => number): string {
  const ts = bySpeaker(rows).sort((a, b) => rank(a[0]) - rank(b[0]));
  if (!ts.length) return '';
  const list = (rs: RecordingDetail[]) => ctx.list(rs, { x: taughtX, toolbar: false });
  const blocks = ts.map(([sp, all], i) => {
    const rs = newestFirst(all);
    const more = rs.length > 1
      ? fold(bi(`${num(rs.length - 1)} more from him`, `עוד ${num(rs.length - 1)} ממנו`), list(rs.slice(1)), 'hy-more', ' data-ms-queue')
      : '';
    const mine = sp !== null && ts.length > 1 ? `<button type="button" class="ms-chip hy-mine" data-ms-myteacher="${sp}">${ctx.t('myTeacherSet')}</button>` : '';
    return `<div class="hy-t" data-pick-sp="${sp ?? ''}" data-n="${i}"${i ? ' data-ms-queue' : ''}>${list(rs.slice(0, 1))}${mine}${more}</div>`;
  });
  if (blocks.length < 2) return blocks.join('');
  const none = `<p class="ms-missing" data-pick-none hidden>${ctx.b({ en: 'Your teacher has no class for this day.', he: 'למגיד השיעור שלך אין שיעור ליום זה.' })}</p>`;
  const rest = fold(`${ctx.b({ en: 'Other teachers', he: 'מגידי שיעור נוספים' })} <span class="ms-n">${num(blocks.length - 1)}</span>`, `<div data-pick-rest>${blocks.slice(1).join('')}</div>`, 'hy-others');
  return `<div data-ms-pick>${none}<div data-pick-on>${blocks[0]}</div>${rest}</div>`;
}
