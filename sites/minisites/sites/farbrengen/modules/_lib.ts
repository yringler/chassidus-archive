/**
 * farbrengen: shared helpers for the site's own modules (not a route module itself).
 *
 * Events (farbrengen.md, "Replan 2026-12" §4) are the framework's `ctx.events()`: a row's
 * `event.key` where the data gives one (every chasidut.net farbrengen), else the HM rule: rows
 * group by (speaker, or for a speaker-less row the set of its HM leaf categories) × (its whole
 * `cal` set: days, months, named days) × year. Every row is in an event. An HM event's name is the
 * HM category title (the "התוועדות חסידים" tree first) and its parts are in HM class order; a keyed
 * event's parts are in `part_no`, then `series_pos` order.
 *
 * A farbrengen of one recording has no page of its own (farbrengen.md, "Replan 2026-12-22"): in every
 * list it is that recording's row, which plays in place (`eventList`), and a link to it goes to its row on
 * the page that lists it by date (`placeHref`). `/e/<key>/` is for two recordings and more.
 *
 * Dates and years. Almost every row's day is its *occasion* (cal_role "occasion"): the
 * farbrengen is for Yud-Tes Kislev, not necessarily held on it. `year` is the year the source
 * files the farbrengen under, not a recording date. Pages say "for" a date and "year (as the
 * source gives it)".
 */
import type { RecordingDetail, Sid } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { clock, hebNum, hours, num } from '../../../framework/shared/format';
import { group, hebYear, LIST_MAX, MONTH_ORDER, runSections, secAllButton, sectionIndex, yearGrid } from '../../../framework/modules/util';

const DAY_RE = /^cal:\d\d-\d\d$/;
const MONTH_RE = /^cal:\d\d$/;
/** "Sit down": a complete farbrengen of at least this long. */
export const SIT_MIN_S = 3600;

export type Row = RecordingDetail;

export function days(r: Row): Sid[] {
  return r.cal.filter((s) => DAY_RE.test(s));
}

export function yearOf(r: Row): number | null {
  const m = /^year:(\d+)$/.exec(r.year[0] ?? '');
  return m ? Number(m[1]) : null;
}

/** Hebrew year without thousands, in the usual spelling (תשד״מ, תנש״א). */
export function heYear(y: number): string {
  const special: Record<number, string> = { 744: 'תשד״מ', 751: 'תנש״א' };
  const s = special[y % 1000];
  if (s) return s;
  const h = hebNum(y % 1000);
  return h.length > 1 ? `${h.slice(0, -1)}״${h.slice(-1)}` : `${h}׳`;
}

/** Bilingual chrome text from a pair, the Hebrew in an RTL isolate. */
export function pair(en: string, he: string): string {
  return en === he ? `<span dir="auto">${esc(en)}</span>` : `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
}

/** The year as a quiet label: Hebrew letters with the number beside them. */
export function yearHtml(y: number | null): string {
  if (y === null) return `<span class="fb-y fb-noy">${pair('no year given', 'ללא שנה')}</span>`;
  return `<span class="fb-y"><span class="fb-yh" lang="he" dir="rtl">${heYear(y)}</span> <span class="fb-yn" dir="ltr">${y}</span></span>`;
}

export function durHtml(s: number): string {
  return s > 0 ? `<span class="fb-dur" dir="ltr">${clock(s)}</span>` : '';
}

export function partsHtml(n: number): string {
  return `${num(n)} ${n === 1 ? pair('part', 'חלק') : pair('parts', 'חלקים')}`;
}

/** "12 recordings · 8.5 hours [· 3 speakers]" (the framework's Hebrew word is "classes"). */
export function recStats(rows: Row[], withSpeakers = false): string {
  const h = hours(secs(rows));
  const sp = new Set(rows.map((r) => r.speaker_id).filter((x) => x !== null)).size;
  const parts = [`${num(rows.length)} ${recWord(rows.length)}`];
  if (h > 0) parts.push(`${num(h)} ${pair('hours', 'שעות')}`);
  if (withSpeakers && sp) parts.push(`${num(sp)} ${sp === 1 ? pair('speaker', 'מתוועד') : pair('speakers', 'מתוועדים')}`);
  return `<span class="ms-stats">${parts.join(' <span class="ms-sep" aria-hidden="true">·</span> ')}</span>`;
}

export function recWord(n: number): string {
  return n === 1 ? pair('recording', 'הקלטה') : pair('recordings', 'הקלטות');
}

export function secs(rows: Row[]): number {
  return rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
}

/** Sort key of a cal sid by Hebrew month order (Tishrei first; months before their days). */
export function calOrder(sid: Sid): number {
  const m = /^cal:(\d\d)(?:-(\d\d))?$/.exec(sid);
  if (!m) return 1e6;
  return MONTH_ORDER.indexOf(m[1] as string) * 100 + (m[2] ? Number(m[2]) : 0);
}

/** `cal:03-19` → `03-19`, the URL key of a day page. */
export function dayKey(sid: Sid): string {
  return sid.slice(4);
}

/** Label of any cal sid (a day, a month, a named day) as bilingual HTML. */
export function calHtml(ctx: SiteCtx, sid: Sid): string {
  const s = ctx.subject(sid);
  if (s && (s.label_en || s.label_he)) return ctx.subjectHtml(sid);
  const m = /^cal:(\d\d)(?:-(\d\d))?$/.exec(sid);
  if (!m) return `<span dir="auto">${esc(sid)}</span>`;
  const mon = ctx.subject(`cal:${m[1]}`);
  const me = mon?.label_en ?? m[1] as string;
  const mh = mon?.label_he ?? m[1] as string;
  return m[2] ? pair(`${Number(m[2])} ${me}`, `${hebNum(Number(m[2]))} ${mh}`) : pair(me, mh);
}

/** Plain-text label pair of a cal sid, for page titles. */
export function calText(ctx: SiteCtx, sid: Sid): [string, string] {
  const s = ctx.subject(sid);
  if (s && (s.label_en || s.label_he)) return [s.label_en ?? s.label_he ?? sid, s.label_he ?? s.label_en ?? sid];
  const m = /^cal:(\d\d)(?:-(\d\d))?$/.exec(sid);
  if (!m) return [sid, sid];
  const mon = ctx.subject(`cal:${m[1]}`);
  const me = mon?.label_en ?? m[1] as string;
  const mh = mon?.label_he ?? m[1] as string;
  return m[2] ? [`${Number(m[2])} ${me}`, `${hebNum(Number(m[2]))} ${mh}`] : [me, mh];
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export interface Ev {
  /** URL key: `<yyyy|0>-<MM-DD|MM|x>-<speaker id|c<min leaf>|n>`, `-2`… on a clash. */
  key: string;
  speaker: number | null;
  year: number | null;
  /** The event's cal sids: days first (month order), then months, then named days. */
  cal: Sid[];
  /** Its day sids (the day pages it is listed on). */
  days: Sid[];
  /** The month when the source gives no day. */
  month: string | null;
  label: string | null;
  /** What `label` says beyond its date and year (the first row's `hm_event.name`), or null. */
  name: string | null;
  /**
   * A speaker-less event's speaker as its rows' `chasidut.speaker_name.name` or `ytchassidus.speaker_name.name` gives
   * it (a name the title gives that is not in the archive's speaker list), the name most of its rows give;
   * null when the event has an archive speaker or no row names one.
   */
  speakerName: string | null;
  rows: Row[];
  secs: number;
}

/** Every event, chronological: year (no year last), then month order (the framework's `ctx.events()`). */
export function events(ctx: SiteCtx): Ev[] {
  return ctx.cache('fb:events', () =>
    ctx.events().map((e) => ({
      key: e.key,
      speaker: e.speaker,
      year: e.year ? Number(e.year.slice(5)) : null,
      cal: e.cals,
      days: e.days,
      month: e.month,
      label: e.label,
      name: e.name,
      speakerName: e.speaker === null ? nameOf(e.rows) : null,
      rows: e.rows,
      secs: e.secs,
    })),
  );
}

/** The `speaker_name.name` (chasidut's or the channel's) most of the rows give (ties: the first row's), or null. */
function nameOf(rows: Row[]): string | null {
  const n = new Map<string, number>();
  for (const r of rows) {
    const nm = r.chasidut?.speaker_name?.name ?? r.ytchassidus?.speaker_name?.name;
    if (nm) n.set(nm, (n.get(nm) ?? 0) + 1);
  }
  let best: string | null = null;
  for (const [k, v] of n) if (best === null || v > (n.get(best) ?? 0)) best = k;
  return best;
}

/**
 * The speaker-less events whose rows name a speaker the archive does not have (`speakerName`), by that name
 * as the data spells it: most recordings first, then the name. Index `i` is the anchor `#nm<i>` on `/who/none/`.
 */
export function namedEvents(ctx: SiteCtx): [string, Ev[]][] {
  return ctx.cache('fb:named', () => {
    const m = new Map<string, Ev[]>();
    for (const e of events(ctx)) if (e.speaker === null && e.speakerName !== null) m.set(e.speakerName, [...(m.get(e.speakerName) ?? []), e]);
    return [...m.entries()].sort((a, b) => rowsOf(b[1]).length - rowsOf(a[1]).length || a[0].localeCompare(b[0], 'he'));
  });
}

/** The events of `/who/<speaker>/`'s own lists: for `none`, only those with no name at all (`namedEvents` has the rest). */
export function whoEvents(ctx: SiteCtx, sp: number | null): Ev[] {
  const evs = eventsBySpeaker(ctx).get(sp) ?? [];
  return sp === null ? evs.filter((e) => e.speakerName === null) : evs;
}

export function eventMap(ctx: SiteCtx): Map<string, Ev> {
  return ctx.cache('fb:eventmap', () => new Map(events(ctx).map((e) => [e.key, e])));
}

/** Events per day sid (an event with two days is on both). */
export function eventsByDay(ctx: SiteCtx): Map<Sid, Ev[]> {
  return ctx.cache('fb:byday', () => {
    const m = new Map<Sid, Ev[]>();
    for (const e of events(ctx)) for (const d of e.days) m.set(d, [...(m.get(d) ?? []), e]);
    return new Map([...m.entries()].sort((a, b) => calOrder(a[0]) - calOrder(b[0])));
  });
}

export function eventsBySpeaker(ctx: SiteCtx): Map<number | null, Ev[]> {
  return ctx.cache('fb:bysp', () => {
    const m = new Map<number | null, Ev[]>();
    for (const e of events(ctx)) m.set(e.speaker, [...(m.get(e.speaker) ?? []), e]);
    return m;
  });
}

export function eventsByYear(ctx: SiteCtx): Map<number | null, Ev[]> {
  return ctx.cache('fb:byyear', () => {
    const m = new Map<number | null, Ev[]>();
    for (const e of events(ctx)) m.set(e.year, [...(m.get(e.year) ?? []), e]);
    return new Map([...m.entries()].sort((a, b) => (a[0] ?? 1e5) - (b[0] ?? 1e5)));
  });
}

export function rowsOf(evs: Ev[]): Row[] {
  return evs.flatMap((e) => e.rows);
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

export const NO_SPEAKER = 'none';
export const NO_YEAR = 'none';
/** `/year/none/other/`: the farbrengens with no year and no month or day either. */
export const NONE_OTHER = 'other';
/** More recordings with no year than this: `/year/none/` links a page per month instead of listing them (2026-12-26). */
export const NONE_SPLIT = 200;

/** The same for a named year (2026-12-30: 5783 passed the page-weight limit at 322 recordings). */
export const YEAR_SPLIT = 300;

/** Is a year's page split into a page per month (`/year/5783/<MM>/`)? */
export function splitYear(ctx: SiteCtx, y: number | null): boolean {
  return rowsOf(eventsByYear(ctx).get(y) ?? []).length > (y === null ? NONE_SPLIT : YEAR_SPLIT);
}

/** Is `/year/none/` split into a page per month (`/year/none/<MM>/`, `/year/none/other/`)? */
export function splitNone(ctx: SiteCtx): boolean {
  return splitYear(ctx, null);
}

/** A farbrengen of one recording: a row in every list, with no page of its own. */
export function single(e: Ev): boolean {
  return e.rows.length === 1;
}

/** The event's own page (two recordings or more), or null. */
export function eventHref(ctx: SiteCtx, e: Ev): string | null {
  return single(e) ? null : ctx.href('site:event', () => true, { event: e.key });
}

/**
 * The page that lists the event by its date: its first day's page (or, on a date over 400 recordings, its
 * decade's, or its year's), else its month's, else `/days/other/`; with `#r<id>` for a one-recording event.
 */
export function placeHref(ctx: SiteCtx, e: Ev): string | null {
  const page = placePage(ctx, e);
  return page && single(e) ? `${page}#r${(e.rows[0] as Row).id}` : page;
}

function placePage(ctx: SiteCtx, e: Ev): string | null {
  const d = e.days[0];
  if (!d) return e.month ? monthHref(ctx, e.month) : otherHref(ctx);
  const evs = eventsByDay(ctx).get(d) ?? [];
  if (!overMax(evs)) return dayHref(ctx, d);
  const dec = decadeOf(e.year);
  return overMax(evs.filter((x) => decadeOf(x.year) === dec)) ? dayYearHref(ctx, d, e.year) : dayDecadeHref(ctx, d, dec);
}

/** Where a link to the event goes: its own page, else its row. */
export function evLink(ctx: SiteCtx, e: Ev): string | null {
  return eventHref(ctx, e) ?? placeHref(ctx, e);
}

export function dayHref(ctx: SiteCtx, sid: Sid): string | null {
  return ctx.href('site:day', () => true, { cal: dayKey(sid) });
}
export function whoHref(ctx: SiteCtx, sp: number | null): string | null {
  return ctx.href('site:who', () => true, { speaker: sp === null ? NO_SPEAKER : String(sp) });
}
export function dayDecadeHref(ctx: SiteCtx, sid: Sid, dec: string): string | null {
  return ctx.href('site:day', () => true, { cal: dayKey(sid), decade: dec });
}
export function whoDecadeHref(ctx: SiteCtx, sp: number | null, dec: string): string | null {
  return ctx.href('site:who', () => true, { speaker: sp === null ? NO_SPEAKER : String(sp), decade: dec });
}
/** One year of a decade that is itself over 400 recordings: `/day/<MM-DD>/<decade>/<year>/`. */
export function dayYearHref(ctx: SiteCtx, sid: Sid, y: number | null): string | null {
  return ctx.href('site:day', () => true, { cal: dayKey(sid), decade: decadeOf(y), year: y === null ? NO_YEAR : String(y) });
}
export function whoYearHref(ctx: SiteCtx, sp: number | null, y: number | null): string | null {
  return ctx.href('site:who', () => true, { speaker: sp === null ? NO_SPEAKER : String(sp), decade: decadeOf(y), year: y === null ? NO_YEAR : String(y) });
}
export function monthHref(ctx: SiteCtx, mm: string): string | null {
  return ctx.href('site:day', () => true, { mm });
}
/** `/days/other/`: the var-less `site:day` route with `params.view` "other". */
export function otherHref(ctx: SiteCtx): string | null {
  return ctx.href('site:day', (p) => p['view'] === 'other');
}
export function yearHref(ctx: SiteCtx, y: number | null): string | null {
  return ctx.href('site:year', () => true, { year: y === null ? NO_YEAR : String(y) });
}

/** Who spoke, or the honest "no speaker named" for the speaker-less rows. */
export function whoHtml(ctx: SiteCtx, sp: number | null): string {
  return sp === null ? pair('No speaker named', 'ללא שם המתוועד') : ctx.speakerHtml(sp);
}

/** `/who/none/` as a place: the speaker-less farbrengens, named in the title or not named at all. */
export const NONE_TITLE: [string, string] = ['Not in the speaker list', 'מתוועדים שאינם ברשימה'];
export function noneHtml(): string {
  return pair(NONE_TITLE[0], NONE_TITLE[1]);
}

/** A speaker named only in the title (`speaker_name`), as the data spells it, marked as not in the archive's list. */
export function nameHtml(name: string): string {
  return `<span class="fb-tname" lang="he" dir="rtl">${esc(name)}</span>`;
}

/** Who spoke at an event: the archive speaker, else the name the title gives (`speakerName`), else "no speaker named". */
export function evWhoHtml(ctx: SiteCtx, e: Ev): string {
  return e.speaker === null && e.speakerName !== null ? nameHtml(e.speakerName) : whoHtml(ctx, e.speaker);
}

/** The date of an event as its label: "for 19 Kislev", or the month when no day is given. */
export function whenHtml(ctx: SiteCtx, e: Ev, link = true): string {
  if (e.days.length) {
    return e.days.map((d) => {
      const h = link ? dayHref(ctx, d) : null;
      return h ? `<a href="${esc(h)}">${calHtml(ctx, d)}</a>` : calHtml(ctx, d);
    }).join(' · ');
  }
  if (e.month) return `${calHtml(ctx, `cal:${e.month}`)} <span class="fb-q">${pair('(month only)', '(החודש בלבד)')}</span>`;
  const named = e.cal.filter((s) => !MONTH_RE.test(s) && !DAY_RE.test(s));
  if (named.length) return named.map((s) => calHtml(ctx, s)).join(' · ');
  return pair('no date given', 'ללא תאריך');
}

/** `whenHtml` as plain text (en, he), for the label of a recording row. */
function whenText(ctx: SiteCtx, e: Ev): [string, string] {
  const join = (sids: Sid[]): [string, string] => {
    const t = sids.map((s) => calText(ctx, s));
    return [t.map((x) => x[0]).join(', '), t.map((x) => x[1]).join(', ')];
  };
  if (e.days.length) return join(e.days);
  if (e.month) return join([`cal:${e.month}`]);
  const named = e.cal.filter((s) => !MONTH_RE.test(s) && !DAY_RE.test(s));
  return named.length ? join(named) : ['', ''];
}

/** Which fields a list's rows show: those the page around it does not already say. */
export interface Show {
  who?: boolean;
  when?: boolean;
  year?: boolean;
  /**
   * Key of a one-recording event whose row is already on the page (a date page's "latest"): here it is a line
   * linking to that row, so no recording is on a page twice.
   */
  at?: string | null;
}

/** A one-recording event as its recording's row: it plays in place, with Details to the archive. */
function singleRow(ctx: SiteCtx, e: Ev, show: Show): string {
  const [we, wh] = show.when ? whenText(ctx, e) : ['', ''];
  const nm = e.speakerName ?? '';
  const en = [nm, we, show.year && e.year !== null ? String(e.year) : ''].filter(Boolean).join(' · ');
  const he = [nm, wh, show.year && e.year !== null ? heYear(e.year) : ''].filter(Boolean).join(' · ');
  return ctx.row(e.rows[0] as Row, en ? [en, he] : null);
}

/**
 * One event as a row at the long table: who (or the event name), when, year, parts and length, linking to
 * its page. A one-recording event is its recording's row instead (`singleRow`).
 */
export function eventRow(ctx: SiteCtx, e: Ev, show: Show = {}): string {
  if (single(e) && show.at !== e.key) return singleRow(ctx, e, show);
  const h = single(e) ? `#r${(e.rows[0] as Row).id}` : eventHref(ctx, e);
  const who = show.who !== false ? `<span class="fb-who">${evWhoHtml(ctx, e)}</span>` : '';
  const nm = e.speaker === null ? e.label : e.name;
  const name = nm ? `<span class="fb-name" dir="auto">${esc(nm)}</span>` : '';
  const when = show.when ? `<span class="fb-when">${whenHtml(ctx, e, false)}</span>` : '';
  const year = show.year ? yearHtml(e.year) : '';
  const meta = `<span class="fb-meta">${langHtml(e)}${partsHtml(e.rows.length)}${e.secs ? ` · ${durHtml(e.secs)}` : ''}${playsHere(e) ? '' : ` · <span class="fb-off">${pair('at the source', 'באתר המקור')}</span>`}</span>`;
  const main = `<span class="fb-main">${who}${name}${when}</span>`;
  const inner = `${year ? `<span class="fb-side">${year}</span>` : ''}${main}${meta}`;
  return `<li class="event-row">${h ? `<a href="${esc(h)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
}

/** A list of events: links to the farbrengens of several recordings, playable rows for those of one (the list is their queue). */
export function eventList(ctx: SiteCtx, evs: Ev[], show: Show = {}): string {
  if (!evs.length) return '';
  const rows = evs.some(single);
  return `<ul class="${rows ? 'ms-list fb-events" data-ms-list' : 'fb-events"'}>${evs.map((e) => eventRow(ctx, e, show)).join('')}</ul>`;
}

/** Every part plays on the site (`play` on each row). */
export function playsHere(e: Ev): boolean {
  return e.rows.every((r) => r.play);
}

/** Languages of an event's rows (`l`), most rows first. */
export function langsOf(rows: Row[]): string[] {
  const n = new Map<string, number>();
  for (const r of rows) if (r.l) n.set(r.l, (n.get(r.l) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([l]) => l);
}

const LANG: Record<string, [string, string]> = { yi: ['Yiddish', 'אידיש'], he: ['Hebrew', 'עברית'], en: ['English', 'אנגלית'] };
export function langName(l: string): string {
  const x = LANG[l];
  return x ? pair(x[0], x[1]) : `<span dir="auto">${esc(l)}</span>`;
}

/** The event's language as a quiet tag (from `l`), or nothing when the rows give none. */
export function langHtml(e: Ev): string {
  const ls = langsOf(e.rows);
  return ls.length ? `<span class="fb-lang">${ls.map(langName).join(', ')}</span> · ` : '';
}

/**
 * "Sit down": every farbrengen of an hour or more with a speaker named, whether or not it plays on
 * the site (owner decision 4: listed with an "at the source" mark when it does not).
 */
export function longEvents(ctx: SiteCtx): Ev[] {
  return ctx.cache('fb:long', () => events(ctx).filter((e) => e.secs >= SIT_MIN_S && e.speaker !== null));
}

/** The ones the random button picks: every part plays on the site. */
export function sitPool(ctx: SiteCtx): Ev[] {
  return ctx.cache('fb:pool', () => longEvents(ctx).filter(playsHere));
}

/**
 * The "Sit down" box (home and `/sit/`): one tap opens a random complete farbrengen of an hour or
 * more that plays on the site and starts it (client hook `data-ms-random="<shard of links>"`). `href` is an
 * event's link (its page, or its row on its length page). With `choose` the pool is also listed, by
 * speaker, in a closed "Or choose one" (`/sit/`; the home links there). Without script the button goes to `fallback`.
 */
export function sitBox(ctx: SiteCtx, href: (e: Ev) => string | null, fallback: string, o: { choose?: boolean; more?: string } = {}): string {
  const pool = sitPool(ctx);
  if (!pool.length) return '';
  const url = ctx.shard('sit', pool.map(href).filter((h) => h !== null));
  const bySp = new Map<number | null, Ev[]>();
  for (const e of pool) bySp.set(e.speaker, [...(bySp.get(e.speaker) ?? []), e]);
  const items = [...bySp.entries()].sort((a, b) => b[1].length - a[1].length || (a[0] ?? 0) - (b[0] ?? 0)).map(([sp, evs]) => {
    const links = evs.map((e) => {
      const h = href(e);
      const d = e.cal[0] ? (ctx.subject(e.cal[0])?.label_he ?? '') : '';
      return h ? `<span><a href="${esc(h)}" dir="auto">${esc(`${d} ${e.year ?? ''}`.trim() || '—')}</a></span>` : '';
    }).join(' · ');
    return `<li><span class="fb-sit-who">${whoHtml(ctx, sp)}</span> ${links}</li>`;
  }).join('');
  const choose = o.choose ? `<details class="fb-sit-pool"><summary>${pair('Or choose one', 'או בחרו אחת')} <span class="ms-n">${num(pool.length)}</span></summary><ul>${items}</ul></details>` : '';
  return `<section class="fb-sit" data-ms-random="${esc(url)}"><h2 class="fb-kicker">${pair('Sit down', 'שבו')}</h2><p class="fb-sit-what">${pair(`One of ${num(pool.length)} complete farbrengens of an hour or more, picked at random. One tap opens it and starts playing.`, `אחת מ-${num(pool.length)} התוועדויות שלמות של שעה ויותר, באקראי. לחיצה אחת פותחת אותה ומתחילה לנגן.`)}</p>
<p><a class="ms-btn ms-btn-big fb-sit-go" href="${esc(fallback)}" data-ms-random-go>${pair('Sit down at a farbrengen', 'שבו להתוועדות')}</a></p>
${choose}${o.more ?? ''}</section>`;
}

/** The parts of an event as a play-through list: "Part 4 of 15" and the time it starts at. */
export function partsList(ctx: SiteCtx, e: Ev): string {
  let at = 0;
  const starts = e.rows.map((r) => {
    const s = at;
    at += r.duration_s ?? 0;
    return s;
  });
  const n = e.rows.length;
  // An evening of more than 16 parts: even runs of up to 20 in closed groups, the first open
  // (framework runSections; check:heights).
  return runSections(ctx, e.rows, (rs, from) => ctx.list(rs, {
    toolbar: false,
    cls: 'ms-course fb-parts',
    x: (_r, i) => {
      if (n === 1) return null;
      const c = clock(starts[from + i] ?? 0);
      return [`Part ${from + i + 1} of ${n} · from ${c}`, `חלק ${from + i + 1} מתוך ${n} · מ-${c}`];
    },
  }), { at: 16, openFirst: true });
}

/** A playable evening: progress, the big "Play the whole evening" button and the parts. */
export function evening(ctx: SiteCtx, e: Ev, big = true): string {
  const playable = e.rows.some((r) => r.play);
  const progress = e.rows.length > 1 ? `<div class="ms-progress" data-ms-progress><progress max="${e.rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${e.rows.length} ${ctx.t('heard')}</span></div>` : '';
  const play = playable ? `<div class="ms-listbar"><button type="button" class="ms-btn${big ? ' ms-btn-big' : ''} ms-playall fb-playall" data-ms-playall>${pair('Play the whole evening', 'נגן את כל ההתוועדות')}</button></div>` : '';
  return `<div data-ms-queue data-ms-course>${progress}${play}${partsList(ctx, e)}</div>`;
}

/** The strip to the farbrengen niggunim in the niggunim collection. */
export function niggunimStrip(): string {
  return `<aside class="fb-niggunim"><a href="/niggunim/kind/farbrengen/"><span class="fb-n-t">${pair('Niggunim for a farbrengen', 'ניגוני התוועדות')}</span> <span class="fb-n-s">${pair('in the Niggunim collection', 'באוסף הניגונים')} →</span></a></aside>`;
}

/** The note on dates and years every list page carries once. */
export function datesNote(): string {
  return `<p class="fb-note">${pair(
    'Dates are the occasion a farbrengen was held for, and the year is the one the source files it under; neither is a recording date.',
    'התאריך הוא המועד שלכבודו נערכה ההתוועדות, והשנה היא זו שהמקור מתייק אותה תחתיה; אף אחד מהם אינו תאריך ההקלטה.',
  )}</p>`;
}

/**
 * An index of closed groups with the recordings each holds. The build's own index counts the recording rows it
 * finds in a group, and here a farbrengen of several recordings is one line.
 */
export function groupIndex(ctx: SiteCtx, secs: { id: string; label: string; count: number }[]): string {
  return sectionIndex(ctx, secs, { all: false, id: `secs-h-${secs[0]?.id ?? ''}` });
}

/**
 * Years of farbrengens as a year grid (C5) and closed decade groups (`y-5730s`, C2); each year a
 * block `#y<year>` drawn by `block` at heading level 4 (3 when there is no decade level).
 * `cells` are the years the grid shows (default: `ys`), so a year shown open above still has a cell.
 */
export function decades(ctx: SiteCtx, ys: [number | null, Ev[]][], block: (yrs: [number | null, Ev[]][], lv: number) => string, cellYs: [number | null, Ev[]][] = ys): string {
  const dec = new Map<string, [number | null, Ev[]][]>();
  for (const y of ys) {
    const k = y[0] === null ? 'none' : `${Math.floor(y[0] / 10) * 10}s`;
    dec.set(k, [...(dec.get(k) ?? []), y]);
  }
  const cells = new Map<number, { n: number; href: string }>();
  for (const [y, evs] of cellYs) if (y !== null) cells.set(y, { n: rowsOf(evs).length, href: `#y${y}` });
  const grid = yearGrid(ctx, cells, (d) => (dec.has(`${d}s`) ? `#y-${d}s` : `#y${[...cells.keys()].find((y) => Math.floor(y / 10) * 10 === d)}`));
  const groups = [...dec.entries()].map(([k, yrs]) => {
    const rows = rowsOf(yrs.flatMap((y) => y[1]));
    const d = k === 'none' ? null : Number(k.slice(0, -1));
    const label = d === null ? pair('Year unknown', 'שנה לא ידועה') : `<span class="ui-en">${d}s</span><span class="ui-he" lang="he" dir="rtl">${hebYear(d)}</span>`;
    return group(label, block(yrs, 4), { id: `y-${k}`, count: rows.length, level: 3, open: false });
  }).join('');
  // The grid links every year; the farbrengens with no year get an entry of their own.
  const none = dec.get('none');
  const noneIx = none ? groupIndex(ctx, [{ id: 'y-none', label: pair('Year unknown', 'שנה לא ידועה'), count: rowsOf(none.flatMap((y) => y[1])).length }]) : '';
  return `${grid}${noneIx}${dec.size > 1 ? `<p class="ms-secs-bar">${secAllButton(ctx)}</p>` : ''}${groups}`;
}

// ---------------------------------------------------------------------------
// Decades: the level a page over 400 recordings splits by (farbrengen.md "Replan 2026-12" §3)
// ---------------------------------------------------------------------------

/** `5770s`, or `none` for no year: the URL key of a decade page. */
export function decadeOf(y: number | null): string {
  return y === null ? NO_YEAR : `${Math.floor(y / 10) * 10}s`;
}

export function decadeHtml(k: string): string {
  if (k === NO_YEAR) return pair('Year unknown', 'שנה לא ידועה');
  const d = Number(k.slice(0, -1));
  return `<span class="ui-en">${d}s</span><span class="ui-he" lang="he" dir="rtl">${hebYear(d)}</span>`;
}

export function decadeText(k: string): [string, string] {
  if (k === NO_YEAR) return ['Year unknown', 'שנה לא ידועה'];
  const d = Number(k.slice(0, -1));
  return [`${d}s`, hebYear(d)];
}

/** Does a list of events pass the owner's 2-page limit (400 recordings, `LIST_MAX`)? */
export function overMax(evs: Ev[]): boolean {
  return rowsOf(evs).length > LIST_MAX;
}

/** Years, newest first; no year last. */
export function byYearDesc(evs: Ev[]): [number | null, Ev[]][] {
  const m = new Map<number | null, Ev[]>();
  for (const e of evs) m.set(e.year, [...(m.get(e.year) ?? []), e]);
  return [...m.entries()].sort((a, b) => (b[0] ?? -1) - (a[0] ?? -1));
}

/** Decades, newest first, `none` last. */
export function byDecade(evs: Ev[]): [string, Ev[]][] {
  const m = new Map<string, Ev[]>();
  for (const e of evs) m.set(decadeOf(e.year), [...(m.get(decadeOf(e.year)) ?? []), e]);
  return [...m.entries()].sort((a, b) => (a[0] === NO_YEAR ? 1 : b[0] === NO_YEAR ? -1 : b[0].localeCompare(a[0])));
}

/**
 * The decade doors of a page over 400 recordings: the year grid (C5), each year linking to its
 * group on its decade page (to its own page in a decade over 400) and each decade label to that page, then one door per decade with its
 * farbrengens and recordings (a count links to exactly what it counts).
 */
export function decadeDoors(ctx: SiteCtx, evs: Ev[], href: (dec: string) => string | null, yearPage: (y: number | null) => string | null): string {
  const over = new Set(byDecade(evs).filter(([, l]) => overMax(l)).map(([k]) => k));
  const cells = new Map<number, { n: number; href: string }>();
  for (const [y, list] of byYearDesc(evs)) {
    if (y === null) continue;
    const h = over.has(decadeOf(y)) ? yearPage(y) : href(decadeOf(y));
    if (h) cells.set(y, { n: rowsOf(list).length, href: over.has(decadeOf(y)) ? h : `${h}#y${y}` });
  }
  const grid = yearGrid(ctx, cells, (d) => href(`${d}s`) ?? '#');
  const doors = byDecade(evs).map(([k, list]) => {
    const h = href(k);
    const n = rowsOf(list).length;
    const inner = `<span class="fb-d-t">${decadeHtml(k)}</span><span class="fb-d-n">${num(list.length)} ${pair('farbr.', 'התווע׳')} <span class="fb-d-r">· ${num(n)} ${pair('rec.', 'הקל׳')}</span></span>`;
    return `<li>${h ? `<a href="${esc(h)}">${inner}</a>` : inner}</li>`;
  }).join('');
  return `<section class="fb-decades"><h2>${pair('By decade', 'לפי עשור')}</h2>${grid}<ul class="fb-days fb-decs">${doors}</ul></section>`;
}

/**
 * One decade's years as closed groups (`#y<year>`, C2), newest first, under the decade's year
 * grid; a decade of one year, or the no-year remainder, stays one open list.
 */
export function yearGroups(ctx: SiteCtx, evs: Ev[], show: Show): string {
  const ys = byYearDesc(evs);
  if (ys.length <= 1) return `<section class="fb-yr-block" id="y${ys[0]?.[0] ?? NO_YEAR}">${eventList(ctx, evs, show)}</section>`;
  const cells = new Map<number, { n: number; href: string }>();
  for (const [y, list] of ys) if (y !== null) cells.set(y, { n: rowsOf(list).length, href: `#y${y}` });
  const groups = ys.map(([y, list]) => group(yearHtml(y), eventList(ctx, list, show), { id: `y${y ?? NO_YEAR}`, count: rowsOf(list).length, level: 2, open: false })).join('');
  const none = ys.find(([y]) => y === null);
  const noneIx = none ? groupIndex(ctx, [{ id: `y${NO_YEAR}`, label: yearHtml(null), count: rowsOf(none[1]).length }]) : '';
  return `${yearGrid(ctx, cells)}${noneIx}<p class="ms-secs-bar">${secAllButton(ctx)}</p>${groups}`;
}

/** A decade over 400 recordings: its years as the year grid and one door each (as `decadeDoors` for a date's decades). */
export function yearDoors(ctx: SiteCtx, evs: Ev[], href: (y: number | null) => string | null): string {
  const cells = new Map<number, { n: number; href: string }>();
  const doors = byYearDesc(evs).map(([y, list]) => {
    const h = href(y);
    const n = rowsOf(list).length;
    if (h && y !== null) cells.set(y, { n, href: h });
    const inner = `<span class="fb-d-t">${yearHtml(y)}</span><span class="fb-d-n">${num(list.length)} ${pair('farbr.', 'התווע׳')} <span class="fb-d-r">· ${num(n)} ${pair('rec.', 'הקל׳')}</span></span>`;
    return `<li>${h ? `<a href="${esc(h)}">${inner}</a>` : inner}</li>`;
  }).join('');
  return `<section class="fb-decades"><h2>${pair('By year', 'לפי שנה')}</h2>${yearGrid(ctx, cells)}<ul class="fb-days fb-decs">${doors}</ul></section>`;
}
