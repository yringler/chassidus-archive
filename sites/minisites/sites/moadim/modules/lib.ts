/**
 * moadim's shared build-time helpers (not a route module): the occasions, their dates and the
 * named days on a date.
 *
 * Dates and names come from `@hebcal/core` and the data's luach (`calendar/luach.json`), never
 * from a hand-made list:
 * - a day occasion (`cal:MM-DD`) falls on that Hebrew date, computed with hebcal for any year;
 * - a named occasion without a fixed date (`cal:bein_hametzarim`, `cal:shabbos_shuva` …) falls on
 *   the luach days whose `named` carries it;
 * - the named days shown on a date are the luach's `events` (diaspora, named as in _lib/events),
 *   plus the luach's own named periods that hebcal does not name (Aseres Yemei Teshuva, Sefiras HaOmer …).
 */
import { HDate, HebrewCalendar, Locale, flags } from '@hebcal/core';
import type { Bilingual, LuachDay, RecordingDetail, Sid } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { MONTH_ORDER } from '../../../framework/modules/util';
import { dayEvents } from '../../_lib/events';

export const REBBE = 87;
const DAY_RE = /^cal:(\d\d)-(\d\d)$/;
const MONTH_RE = /^cal:(\d\d)$/;

export const isDaySid = (s: string): boolean => DAY_RE.test(s);
export const isMonthSid = (s: string): boolean => MONTH_RE.test(s);

// ---------------------------------------------------------------------------
// Today (build time)
// ---------------------------------------------------------------------------

/** The build's "today" as `YYYY-MM-DD`: `MOADIM_TODAY` if set (tests), else the clock; kept inside the luach. */
export function todayIso(ctx: SiteCtx): string {
  return ctx.cache('mo:today', () => {
    const env = process.env['MOADIM_TODAY'];
    const now = env && /^\d{4}-\d\d-\d\d$/.test(env) ? env : isoOf(new Date());
    const days = ctx.model.luach.days;
    const first = days[0]?.d ?? now;
    const last = days[days.length - 1]?.d ?? now;
    return now < first ? first : now > last ? last : now;
  });
}

export function isoOf(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function hdOf(iso: string): HDate {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new HDate(new Date(y, m - 1, d));
}

export function isoOfHd(hd: HDate): string {
  return isoOf(hd.greg());
}

// ---------------------------------------------------------------------------
// Months: the data's MM (Tishrei 01 … Elul 12, Adar / Adar II 06, Adar I 13) ↔ hebcal
// ---------------------------------------------------------------------------

/** hebcal month number for the data's MM in Hebrew year `y` (null: Adar I in a regular year). */
export function hebcalMonth(mm: string, y: number): number | null {
  const leap = HDate.isLeapYear(y);
  const n = Number(mm);
  if (n === 13) return leap ? 12 : null;
  if (n === 6) return leap ? 13 : 12;
  return n <= 6 ? n + 6 : n - 6; // Tishrei 01 → 7 … Shevat 05 → 11; Nisan 07 → 1 … Elul 12 → 6
}

/** The data's MM of a hebcal date. */
export function mmOf(hd: HDate): string {
  const m = hd.getMonth();
  const leap = HDate.isLeapYear(hd.getFullYear());
  if (m === 12) return leap ? '13' : '06';
  if (m === 13) return '06';
  return String(m >= 7 ? m - 6 : m + 6).padStart(2, '0');
}

/** The Hebrew date of `cal:MM-DD` in year `y`, or null when that year has no such day. */
export function hdate(mm: string, dd: number, y: number): HDate | null {
  const m = hebcalMonth(mm, y);
  if (m === null || dd > HDate.daysInMonth(m, y)) return null;
  return new HDate(dd, m, y);
}

/** The months of Hebrew year `y` in order, as the data's MM (13 before 06 in a leap year). */
export function monthsOfYear(y: number): string[] {
  return MONTH_ORDER.filter((mm) => hebcalMonth(mm, y) !== null);
}

/** Month label: the data's subject, plus hebcal's name when it differs (Adar II in a leap year). */
export function monthLabel(ctx: SiteCtx, mm: string, y?: number): Bilingual {
  const s = ctx.subject(`cal:${mm}`);
  let en = s?.label_en ?? mm;
  let he = s?.label_he ?? mm;
  if (y !== undefined) {
    const m = hebcalMonth(mm, y);
    if (m !== null && HDate.isLeapYear(y) && (m === 12 || m === 13)) {
      const name = HDate.getMonthName(m, y);
      en = Locale.gettext(name, 'ashkenazi');
      he = Locale.gettext(name, 'he-x-NoNikud');
    }
  }
  return { en, he };
}

// ---------------------------------------------------------------------------
// Named days on a date
// ---------------------------------------------------------------------------

/** Luach named sids that the luach itself takes from hebcal's events (so the events already name them). */
const FROM_HEBCAL = /^cal:(rosh_chodesh|parshas_\w+|shabbos_(hagadol|chazon|nachamu|shuva))$/;

export interface Named { label: Bilingual; sid: Sid | null }

/** Every named day on a civil date: the luach's events (diaspora; _lib/events) and its own named periods. */
export function namedOn(ctx: SiteCtx, iso: string): Named[] {
  const memo = ctx.cache('mo:named', () => new Map<string, Named[]>());
  let out = memo.get(iso);
  if (out) return out;
  out = dayEvents(luachDay(ctx, iso)).map((e) => ({ label: { en: e.en, he: e.he }, sid: null }));
  const day = luachDay(ctx, iso);
  for (const sid of day?.named ?? []) {
    if (FROM_HEBCAL.test(sid)) continue;
    const s = ctx.subject(sid);
    if (!s) continue;
    out.push({ label: { en: s.label_en ?? s.label_he ?? sid, he: s.label_he ?? s.label_en ?? sid }, sid });
  }
  memo.set(iso, out);
  return out;
}

export function luachDay(ctx: SiteCtx, iso: string): LuachDay | undefined {
  const idx = ctx.cache('mo:luachIdx', () => new Map(ctx.model.luach.days.map((d) => [d.d, d])));
  return idx.get(iso);
}

// ---------------------------------------------------------------------------
// Occurrences
// ---------------------------------------------------------------------------

export interface When { from: string; to: string }

/** Runs of consecutive luach days whose `named` holds the sid. */
function namedRuns(ctx: SiteCtx, sid: Sid): When[] {
  return ctx.cache(`mo:runs:${sid}`, () => {
    const runs: When[] = [];
    let cur: When | null = null;
    for (const d of ctx.model.luach.days) {
      if (d.named.includes(sid)) {
        if (cur) cur.to = d.d;
        else cur = { from: d.d, to: d.d };
      } else if (cur) {
        runs.push(cur);
        cur = null;
      }
    }
    if (cur) runs.push(cur);
    return runs;
  });
}

/** The occurrence of an occasion on or after `iso` (a period still running on `iso` counts). */
export function occurrence(ctx: SiteCtx, sid: Sid, iso: string): When | null {
  const m = DAY_RE.exec(sid);
  if (m) {
    const y0 = hdOf(iso).getFullYear();
    for (let y = y0; y < y0 + 8; y++) {
      const hd = hdate(m[1] as string, Number(m[2]), y);
      if (!hd) continue;
      const d = isoOfHd(hd);
      if (d >= iso) return { from: d, to: d };
    }
    return null;
  }
  const mm = MONTH_RE.exec(sid);
  if (mm) {
    const y0 = hdOf(iso).getFullYear();
    for (let y = y0; y < y0 + 8; y++) {
      const hm = hebcalMonth(mm[1] as string, y);
      if (hm === null) continue;
      const to = isoOfHd(new HDate(HDate.daysInMonth(hm, y), hm, y));
      if (to >= iso) return { from: isoOfHd(new HDate(1, hm, y)), to };
    }
    return null;
  }
  return namedRuns(ctx, sid).find((r) => r.to >= iso) ?? null;
}

/** The data's MM where an occasion sits: its own month, or the month its next occurrence starts in. */
export function monthOfSid(ctx: SiteCtx, sid: Sid): string | null {
  const m = DAY_RE.exec(sid) ?? MONTH_RE.exec(sid);
  if (m) return m[1] as string;
  const w = occurrence(ctx, sid, todayIso(ctx)) ?? namedRuns(ctx, sid)[0] ?? null;
  return w ? mmOf(hdOf(w.from)) : null;
}

/** Day of the month for ordering within a month (named periods by the day they start). */
export function dayOfSid(ctx: SiteCtx, sid: Sid): number {
  const m = DAY_RE.exec(sid);
  if (m) return Number(m[2]);
  if (MONTH_RE.test(sid)) return 0;
  const w = occurrence(ctx, sid, todayIso(ctx)) ?? namedRuns(ctx, sid)[0] ?? null;
  return w ? hdOf(w.from).getDate() + 0.5 : 99;
}

/** Calendar order key from Tishrei: month position × 100 + day. */
export function orderOf(ctx: SiteCtx, sid: Sid): number {
  const mm = monthOfSid(ctx, sid);
  return (mm ? MONTH_ORDER.indexOf(mm) : 99) * 100 + dayOfSid(ctx, sid);
}

// ---------------------------------------------------------------------------
// Occasions and their rows
// ---------------------------------------------------------------------------

export interface Occ {
  sid: Sid;
  /** URL key (the framework's `sectionKey`, which the Worker's /moadim/today also uses). */
  key: string;
  label: Bilingual;
  rows: RecordingDetail[];
  hours: number;
  month: string | null;
  page: boolean;
}

const roleOk = (r: RecordingDetail, sid: Sid): boolean => r.cal_role[sid] === 'occasion' || r.cal_role[sid] === 'both';

/**
 * The rows of an occasion: recordings about it (role `occasion` or `both`). Daily-cycle rows
 * (`genre:daily`) are not in the selection at all (site.json; their day links to `yomi`).
 */
export function occRows(ctx: SiteCtx, sid: Sid): RecordingDetail[] {
  return ctx.cache(`mo:rows:${sid}`, () => {
    const rows = ctx.rows.filter((r) => r.cal.includes(sid) && roleOk(r, sid));
    // A zichronos piece (part of a full recording, `zichronos.piece_of`) goes when its full recording is here too.
    const ids = new Set(rows.map((r) => r.id));
    return rows.filter((r) => !r.zichronos?.piece_of || !ids.has(r.zichronos.piece_of.id));
  });
}

/** Rows about a month itself: about `cal:MM` and no other date or named day. */
export function monthOwn(ctx: SiteCtx, mm: string): RecordingDetail[] {
  return ctx.cache(`mo:own:${mm}`, () => occRows(ctx, `cal:${mm}`).filter((r) => !r.cal.some((s) => s !== `cal:${mm}` && !isMonthSid(s) && roleOk(r, s))));
}

/** A month whose own rows reach this many gets its own page, `/month/MM/itself/` (moadim.md "Replan 2026-12" §3). */
export const ITSELF_MIN = 100;

/** The month itself as an occasion (`/month/MM/itself/`), when its own rows reach ITSELF_MIN; else null. */
export function monthItself(ctx: SiteCtx, mm: string): Occ | null {
  return ctx.cache(`mo:itself:${mm}`, () => {
    const rows = monthOwn(ctx, mm);
    if (rows.length < ITSELF_MIN) return null;
    const l = monthLabel(ctx, mm);
    return { sid: `cal:${mm}`, key: `month/${mm}/itself`, label: { en: `The month of ${l.en}`, he: `חודש ${l.he}` }, rows, hours: ctx.stats(rows).h, month: mm, page: true };
  });
}

/** The months with a page of their own, in calendar order. */
export function itselfPages(ctx: SiteCtx): Occ[] {
  return MONTH_ORDER.map((mm) => monthItself(ctx, mm)).filter((o): o is Occ => o !== null);
}

/**
 * The year of a row for year groups and year pages: the class's own year (`class_date.taught_year`),
 * else the `year` facet (for a farbrengen, the year it was held; for the Rebbe, the year he spoke).
 */
export function rowYear(r: RecordingDetail): number {
  const t = r.class_date?.taught_year;
  if (t) return t;
  const m = /^year:(\d+)$/.exec(r.year[0] ?? '');
  return m ? Number(m[1]) : 0;
}

/**
 * An occasion with no single month: no fixed date and its luach days fall in three or more
 * months of one year (Rosh Chodesh, Shabbos Mevarchim), or no luach day at all (Yomim Tovim, a
 * subject for the festivals together). Read from the luach's `named` days, never a name; a
 * `Subject.cal_kind` for these (moadim.md data gap 5) would replace the rule.
 */
export function throughYear(ctx: SiteCtx, sid: Sid): boolean {
  if (DAY_RE.test(sid) || MONTH_RE.test(sid)) return false;
  return ctx.cache(`mo:thru:${sid}`, () => {
    const runs = namedRuns(ctx, sid);
    if (!runs.length) return true;
    const first = hdOf((runs[0] as When).from).getFullYear();
    const months = new Set(runs.filter((r) => hdOf(r.from).getFullYear() === first).map((r) => mmOf(hdOf(r.from))));
    return months.size >= 3;
  });
}

/** Every occasion sid in the selection (not whole months), with its rows; `page` when it has `min` or more. */
export function occasions(ctx: SiteCtx): Occ[] {
  return ctx.cache('mo:occasions', () => {
    const min = ctx.site.occasion_min ?? 20;
    const sids = new Set<Sid>();
    for (const r of ctx.rows) for (const s of r.cal) if (roleOk(r, s) && !isMonthSid(s)) sids.add(s);
    const out: Occ[] = [];
    for (const sid of sids) {
      const rows = occRows(ctx, sid);
      if (!rows.length) continue;
      const s = ctx.subject(sid);
      const label = { en: s?.label_en ?? s?.label_he ?? sid, he: s?.label_he ?? s?.label_en ?? sid };
      const all = ctx.filter(ctx.rows, { occasion: sid });
      out.push({ sid, key: ctx.sectionKey(sid), label, rows, hours: ctx.stats(rows).h, month: throughYear(ctx, sid) ? null : monthOfSid(ctx, sid), page: all.length >= min });
    }
    return out.sort((a, b) => orderOf(ctx, a.sid) - orderOf(ctx, b.sid) || a.sid.localeCompare(b.sid));
  });
}

export function pages(ctx: SiteCtx): Occ[] {
  return occasions(ctx).filter((o) => o.page);
}

export function occBySid(ctx: SiteCtx, sid: Sid): Occ | undefined {
  return ctx.cache('mo:occIdx', () => new Map(occasions(ctx).map((o) => [o.sid, o]))).get(sid);
}

/** Pages in date order from `iso`: the occurrence of each, soonest first (running periods first). */
export function upcoming(ctx: SiteCtx, iso: string): { o: Occ; w: When }[] {
  return pages(ctx)
    .map((o) => ({ o, w: occurrence(ctx, o.sid, iso) }))
    .filter((x): x is { o: Occ; w: When } => x.w !== null)
    .sort((a, b) => a.w.from.localeCompare(b.w.from) || b.o.rows.length - a.o.rows.length);
}

// ---------------------------------------------------------------------------
// HTML bits
// ---------------------------------------------------------------------------

/** `Mon, 28 Dec 2026` / `יום ב׳, 28 בדצמ׳ 2026` for a civil date. */
export function civilHtml(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }): string {
  const d = new Date(`${iso}T12:00:00Z`);
  const o = { ...opts, timeZone: 'UTC' };
  return `<time datetime="${esc(iso)}"><span class="ui-en">${esc(d.toLocaleDateString('en-GB', o))}</span><span class="ui-he" lang="he" dir="rtl">${esc(d.toLocaleDateString('he-IL', o))}</span></time>`;
}

/** The Hebrew date of a civil date, as hebcal renders it (Hebrew letters / `19 Kislev 5788`). */
export function hebHtml(iso: string): string {
  const hd = hdOf(iso);
  return `<span class="ui-en">${esc(`${hd.getDate()} ${monthNameEn(hd)} ${hd.getFullYear()}`)}</span><span class="ui-he" lang="he" dir="rtl">${esc(hd.renderGematriya(true))}</span>`;
}

/** hebcal's month name in its Ashkenazi transliteration (Teves, not Tevet), as the data spells months. */
export function monthNameEn(hd: HDate): string {
  return Locale.gettext(hd.getMonthName(), 'ashkenazi');
}

/** A date or a span: civil date(s) and the Hebrew date. */
/** "in 12 days" / "tomorrow" / "today", filled in the browser from the visitor's date (empty without script). */
export function countdownHtml(iso: string): string {
  return ` <time class="mo-cd" data-ms-countdown datetime="${esc(iso)}"></time>`;
}

export function whenHtml(w: When): string {
  if (w.from === w.to) return `${civilHtml(w.from)} <span class="ms-sep" aria-hidden="true">·</span> ${hebHtml(w.from)}`;
  return `${civilHtml(w.from)} – ${civilHtml(w.to)} <span class="ms-sep" aria-hidden="true">·</span> ${hebHtml(w.from)} – ${hebHtml(w.to)}`;
}

export function namedHtml(ctx: SiteCtx, list: Named[], cls = 'mo-named'): string {
  if (!list.length) return '';
  return `<ul class="${cls}">${list.map((n) => `<li>${ctx.b(n.label)}</li>`).join('')}</ul>`;
}

/** Bilingual chrome string local to this site. */
export function t2(en: string, he: string): string {
  return `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
}

export function monthStyle(mm: string | null): string {
  return mm ? ` style="--mc:var(--ms-month-${mm})"` : '';
}

// ---------------------------------------------------------------------------
// What is next for a date (the home page's "Coming next")
// ---------------------------------------------------------------------------

/** hebcal kinds left out of "what is next": Israeli modern holidays, Yom Kippur Katan and BeHaB. */
const SKIP = flags.MODERN_HOLIDAY | flags.YOM_KIPPUR_KATAN | flags.BEHAB;

/** hebcal holiday basenames on a date (`Chanukah`, `Sukkot` …), skipped kinds left out. */
function basenames(iso: string): string[] {
  return [...new Set((HebrewCalendar.getHolidaysOnDate(hdOf(iso), false) ?? []).filter((e) => !(e.getFlags() & SKIP)).map((e) => e.basename()))];
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const daySidOf = (iso: string): Sid => {
  const hd = hdOf(iso);
  return `cal:${mmOf(hd)}-${String(hd.getDate()).padStart(2, '0')}`;
};

/**
 * The occasion page for a date: the day's own page; else, inside a yom tov of several days
 * (one hebcal basename over consecutive days: Chanukah, Sukkot, Pesach …), the page of its
 * latest day so far (or its first); else the next page to come.
 */
export function nextFor(ctx: SiteCtx, iso: string): Occ | null {
  const own = occBySid(ctx, daySidOf(iso));
  if (own?.page) return own;
  for (const b of basenames(iso)) {
    const run: string[] = [iso];
    for (let d = addDays(iso, -1); run.length < 12 && basenames(d).includes(b); d = addDays(d, -1)) run.unshift(d);
    for (let d = addDays(iso, 1); run.length < 12 && basenames(d).includes(b); d = addDays(d, 1)) run.push(d);
    if (run.length < 2) continue;
    const hits = run.map((d) => ({ d, o: occBySid(ctx, daySidOf(d)) })).filter((x) => x.o?.page);
    const pick = [...hits].reverse().find((x) => x.d <= iso) ?? hits[0];
    if (pick?.o) return pick.o;
  }
  return upcoming(ctx, iso).find((x) => x.w.from >= iso)?.o ?? null;
}

/**
 * A yom tov of several days that is running on `iso` and holds the occasion's day (Chanuka on
 * 30 Kislev): its first and last day by hebcal's basename. Null when none is.
 */
export function runningSpan(ctx: SiteCtx, sid: Sid, iso: string): When | null {
  if (!isDaySid(sid)) return null;
  const w = occurrence(ctx, sid, addDays(iso, -12));
  if (!w || w.from > iso) return null;
  for (const b of basenames(w.from)) {
    let to = w.from;
    while (addDays(to, 1) <= addDays(iso, 12) && basenames(addDays(to, 1)).includes(b)) to = addDays(to, 1);
    if (to < iso) continue;
    let from = w.from;
    while (basenames(addDays(from, -1)).includes(b) && from > addDays(iso, -14)) from = addDays(from, -1);
    return { from, to };
  }
  return null;
}

/** For the home page's today shell: the occasion page for every luach day (as the Worker's today.json). */
export function nextMap(ctx: SiteCtx): { from: string; to: string; p: string[] } {
  const days = ctx.model.luach.days;
  return {
    from: days[0]?.d ?? '',
    to: days[days.length - 1]?.d ?? '',
    p: days.map((d) => {
      const o = nextFor(ctx, d.d);
      return o ? `${ctx.base}/${o.key}/` : `${ctx.base}/`;
    }),
  };
}
