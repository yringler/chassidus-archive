/**
 * Tables derived from dist/data/v1 that more than one site uses (build-plan MF0 item 6):
 * farbrengen events, albums from HM categories, the daily-Tanya cycle flag, and the
 * collection's copy of the luach with the day's Tanya Yomi cycle and the nearest coming occasion.
 */
import type { LuachDay, RecordingDetail, Sid, SpeakerId } from '@tlt/data/types';
import type { Model } from './data';
import { flags, HDate, HebrewCalendar } from '@hebcal/core';

// ---------------------------------------------------------------------------
// Daily Tanya cycle
// ---------------------------------------------------------------------------

/**
 * `regular` / `leap` for each daily-Tanya row: the row's `tanya_cycle` (unified
 * `recordings.tanya_cycle`, docs/data-layer.md "Daily-Tanya cycle and event labels"). A build
 * without it gives no cycle.
 */
export function deriveCycle(m: Model): Map<string, 'regular' | 'leap'> {
  const out = new Map<string, 'regular' | 'leap'>();
  for (const r of m.rows) if (r.tanya_cycle) out.set(r.id, r.tanya_cycle.cycle);
  return out;
}

/** A Hebrew year's own leap status. Not the Tanya cycle of a date: that is `DayCopy.tanya_cycle`. */
export function isLeapYear(hy: number): boolean {
  return (7 * hy + 1) % 19 < 7;
}

// ---------------------------------------------------------------------------
// Order within a class
// ---------------------------------------------------------------------------

/** Position of a row in a class (unit ord), else part_no, else its ordinal. */
export function orderIn(r: RecordingDetail, uid: number | null): number {
  if (uid !== null) {
    const u = r.units.find((x) => x.uid === uid);
    if (u) return u.ord;
  }
  return r.part_no ?? 100000 + r.o;
}

const DAY_RE = /^cal:\d\d-\d\d$/;

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export interface FEvent {
  /**
   * URL-safe: `<year|0>-<MM-DD | MM | x>-<speaker id | c<smallest leaf category> | n>`, with `-2`, `-3` …
   * on a clash (two events of one speaker on one date and year that differ in their other dates).
   * The same keys as the farbrengen site's own events.
   */
  key: string;
  speaker: SpeakerId | null;
  /** Smallest HM leaf category of a speaker-less event's first row, else null. */
  category: number | null;
  /** The event's date: its first day (month order), else its month (`cal:MM`), else its first named day, else ''. */
  cal: Sid;
  /** Year sid (`year:5752`) or null. */
  year: Sid | null;
  /** HM category name of its first row (`hm_event.label`: the "התוועדות חסידים" path first; a bare month leaf gets its parent). */
  label: string | null;
  /** What `label` says beyond its date and year (`hm_event.name`), or null. */
  name: string | null;
  rows: RecordingDetail[];
  /** Occasion sids any row is about (a Purim maamar said on 11 Adar is found under both). */
  occasions: Sid[];
  /** Every cal sid of the event: days (month order), then months, then named days. */
  cals: Sid[];
  /** Its day sids (`cal:MM-DD`). */
  days: Sid[];
  /** `MM` when the source gives a month and no day, else null. */
  month: string | null;
  /** Total seconds. */
  secs: number;
}

const MONTH_RE = /^cal:\d\d$/;
/** Tishrei first; Adar I (13) before Adar (06). */
const MONTHS = ['01', '02', '03', '04', '05', '13', '06', '07', '08', '09', '10', '11', '12'];

/** Sort key of any cal sid by Hebrew month order (months before their days; named days last). */
export function calSortKey(sid: Sid): number {
  const m = /^cal:(\d\d)(?:-(\d\d))?$/.exec(sid);
  if (!m) return 1e6;
  return MONTHS.indexOf(m[1] as string) * 100 + (m[2] ? Number(m[2]) : 0);
}

function leaves(r: RecordingDetail): number[] {
  return [...new Set(r.hm_paths.map((p) => p[p.length - 1]).filter((x): x is number => x !== undefined))].sort((a, b) => a - b);
}

/** Parts in the order of the HM class most of them belong to (`units[].ord`), then part_no, then ordinal. */
function orderParts(rows: RecordingDetail[]): RecordingDetail[] {
  const freq = new Map<number, number>();
  for (const r of rows) for (const u of r.units) freq.set(u.uid, (freq.get(u.uid) ?? 0) + 1);
  const uid = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  const ord = (r: RecordingDetail) => r.units.find((u) => u.uid === uid)?.ord ?? r.part_no ?? 100000 + r.o;
  return [...rows].sort((a, b) => ord(a) - ord(b) || a.o - b.o);
}

/**
 * The row's `event.key`. Since 2026-12-18 the data build no longer copies a chasidut copy's event onto
 * its HM or otzer row (`from_chasidut_copy`), so every key is the chasidut pipeline's own and is read as is
 * (sites/docs/data-layer.md; farbrengen.md "Built 2026-12").
 */
function eventKey(r: RecordingDetail): string | null {
  return r.event?.key ?? null;
}

/** Parts of an event keyed in the data (`event.key`): `part_no`, then `series_pos`, then ordinal (farbrengen.md §4). */
function orderKeyed(rows: RecordingDetail[]): RecordingDetail[] {
  const big = 1e9;
  return [...rows].sort((a, b) => (a.part_no ?? big) - (b.part_no ?? big) || (a.series_pos ?? big) - (b.series_pos ?? big) || a.o - b.o);
}

/**
 * Farbrengen events, so every site agrees on what an event is (farbrengen.md "Replan 2026-12" §4):
 *  1. a row with `event.key` (`RecordingDetail.event`, the chasidut pipeline's farbrengen key) is
 *     in the event of that key, read as is (`eventKey`);
 *  2. every other row follows the old rule: rows group by (speaker, or for a speaker-less row the
 *     set of its HM leaf categories) × (its whole `cal` set: days, months, named days) × year;
 *  3. a row with no `event.key`, no `cal` and no year (2026-12-26) groups by its series as well, and a row in no series
 *     is an event of its own: nothing in the data says two such rows are one evening, and the rule above made all of
 *     one speaker's undated farbrengens one event (Rabbi Dalfin's channel: 162 videos; R' Gopin's on Mayonei Yisroel's Drive: 34).
 * Every row is in an event: rows dated by month only, by a named day only, or not at all are kept
 * (their `cal` is the month, the named day, or ''). A keyed event's `cal` set and year are the union
 * of its rows' (in practice one each). Order: year (no year last), date in month order, speaker.
 */
export function deriveEvents(rows: RecordingDetail[], m: Model): FEvent[] {
  const by = new Map<string, FEvent>();
  const keyed = new Set<FEvent>();
  for (const r of rows) {
    const who = r.speaker_id !== null ? `s${r.speaker_id}` : `c${leaves(r).join('+')}`;
    const cals = [...r.cal].sort((a, b) => calSortKey(a) - calSortKey(b) || a.localeCompare(b));
    const year = r.year[0] ?? null;
    const ek = eventKey(r);
    const undated = !ek && cals.length === 0 && year === null;
    const g = ek ? `k:${ek}` : `${who}|${cals.join(',')}|${year ?? ''}${undated ? `|${r.series_id !== null ? `s:${r.series_id}` : `r:${r.id}`}` : ''}`;
    let e = by.get(g);
    if (e && ek) {
      // A keyed event: its dates, year and speaker are its rows' together.
      for (const c of cals) if (!e.cals.includes(c)) e.cals.push(c);
      if (e.year === null && year) e.year = year;
      if (e.speaker === null && r.speaker_id !== null) e.speaker = r.speaker_id;
      if (e.label === null && r.hm_event?.label) { e.label = r.hm_event.label; e.name = r.hm_event.name ?? null; }
    }
    if (!e) {
      const days = cals.filter((s) => DAY_RE.test(s));
      const month = days.length ? null : (cals.find((s) => MONTH_RE.test(s))?.slice(4) ?? null);
      const cal = days[0] ?? (month !== null ? `cal:${month}` : (cals[0] ?? ''));
      e = { key: g, speaker: r.speaker_id, category: r.speaker_id === null ? (leaves(r)[0] ?? null) : null, cal, year, label: r.hm_event?.label ?? null, name: r.hm_event?.name ?? null, rows: [], occasions: [], cals, days, month, secs: 0 };
      by.set(g, e);
      if (ek) keyed.add(e);
    }
    e.rows.push(r);
    for (const s of r.cal) if ((r.cal_role[s] === 'occasion' || r.cal_role[s] === 'both') && !e.occasions.includes(s)) e.occasions.push(s);
  }
  const out = [...by.values()];
  for (const e of out) {
    if (keyed.has(e)) {
      e.cals.sort((a, b) => calSortKey(a) - calSortKey(b) || a.localeCompare(b));
      e.days = e.cals.filter((s) => DAY_RE.test(s));
      e.month = e.days.length ? null : (e.cals.find((s) => MONTH_RE.test(s))?.slice(4) ?? null);
      e.cal = e.days[0] ?? (e.month !== null ? `cal:${e.month}` : (e.cals[0] ?? ''));
      if (e.speaker !== null) e.category = null;
    }
    e.rows = keyed.has(e) ? orderKeyed(e.rows) : orderParts(e.rows);
    e.secs = e.rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
  }
  const yn = (y: Sid | null) => (y ? Number(y.slice(5)) : 1e5);
  out.sort((a, b) => yn(a.year) - yn(b.year) || calSortKey(a.cals[0] ?? '') - calSortKey(b.cals[0] ?? '') || (a.speaker ?? 1e9) - (b.speaker ?? 1e9) || a.key.localeCompare(b.key));
  const used = new Map<string, number>();
  for (const e of out) {
    const when = e.days[0] ? e.days[0].slice(4) : (e.month ?? 'x');
    const who = e.speaker !== null ? String(e.speaker) : (() => { const l = leaves(e.rows[0] as RecordingDetail)[0]; return l !== undefined ? `c${l}` : 'n'; })();
    const base = `${e.year ? e.year.slice(5) : 0}-${when}-${who}`;
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    e.key = n === 1 ? base : `${base}-${n}`;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Albums
// ---------------------------------------------------------------------------

export interface Album {
  /** HM category id. */
  id: number;
  title: string;
  parent: { id: number; title: string } | null;
  rows: RecordingDetail[];
}

/** One album per HM leaf category holding at least `min` of the rows, tracks in class order. */
export function deriveAlbums(rows: RecordingDetail[], m: Model, min = 2): Album[] {
  const by = new Map<number, RecordingDetail[]>();
  for (const r of rows) {
    const seen = new Set<number>();
    for (const p of r.hm_paths) {
      const leaf = p[p.length - 1];
      if (leaf === undefined || seen.has(leaf)) continue;
      seen.add(leaf);
      const l = by.get(leaf) ?? [];
      l.push(r);
      by.set(leaf, l);
    }
  }
  const out: Album[] = [];
  for (const [id, rs] of by) {
    if (rs.length < min) continue;
    const c = m.hmCats.get(id);
    const parent = c?.parent != null ? m.hmCats.get(c.parent) : undefined;
    rs.sort((a, b) => orderIn(a, id) - orderIn(b, id) || a.o - b.o);
    out.push({ id, title: c?.title ?? String(id), parent: parent ? { id: parent.id, title: parent.title } : null, rows: rs });
  }
  return out.sort((a, b) => a.id - b.id);
}

// ---------------------------------------------------------------------------
// The collection's luach copy
// ---------------------------------------------------------------------------

export interface DayCopy {
  d: string;
  hy: number;
  /**
   * The Tanya Yomi cycle the date is in: the luach's `learning.tanya.portion.cycle` (the cycle runs
   * 19 Kislev to 18 Kislev, so 1 Tishrei – 18 Kislev belong to the cycle begun the year before; never
   * the date's own leap status). null when the luach gives no portion (older builds, the fixture):
   * no cycle known, so nothing is filtered by cycle.
   */
  tanya_cycle: 'regular' | 'leap' | null;
  cal: Sid;
  hd: LuachDay['hd'];
  /** The day and month without the year (the luach's `dm`; `hd` in older builds). */
  dm: LuachDay['hd'];
  parsha: Sid[];
  parsha_il: Sid[];
  named: Sid[];
  /** The nearest occasion on or after this date (today included): date and sid. */
  next_occ: { d: string; sid: Sid } | null;
}

/** An occasion is a cal day or named day with at least `min` canonical occasion recordings. */
export function occasionSids(m: Model, min: number): Set<Sid> {
  const s = new Set<Sid>();
  for (const [sid, c] of Object.entries(m.counts.cal)) {
    if (sid.match(/^cal:\d\d$/)) continue; // whole months are not occasions
    if (c.occasion + c.both >= min) s.add(sid);
  }
  return s;
}

/** hebcal kinds that are not yom tov runs (Israeli modern holidays, Yom Kippur Katan, BeHaB). */
const SKIP_FLAGS = flags.MODERN_HOLIDAY | flags.YOM_KIPPUR_KATAN | flags.BEHAB | flags.ROSH_CHODESH | flags.SHABBAT_MEVARCHIM | flags.SPECIAL_SHABBAT | flags.OMER_COUNT | flags.DAF_YOMI | flags.PARSHA_HASHAVUA;

/** hebcal holiday basenames on a civil date (diaspora): `Chanukah`, `Sukkot`, `Pesach` … */
export function holidayBasenames(iso: string): string[] {
  const [y, mo, d] = iso.split('-').map(Number) as [number, number, number];
  const evs = HebrewCalendar.getHolidaysOnDate(new HDate(new Date(y, mo - 1, d)), false) ?? [];
  return [...new Set(evs.filter((e) => !(e.getFlags() & SKIP_FLAGS)).map((e) => e.basename()))];
}

/**
 * The luach with each day's nearest occasion (`next_occ`). An occasion is a cal day or named day
 * with at least `occMin` canonical occasion recordings (a site's `occasion_min`). A day inside a
 * yom tov of several days (one hebcal basename on consecutive days: Chanukah, Sukkot, Pesach …)
 * whose own date is no occasion takes the run's latest occasion so far, else its first one, so
 * 30 Kislev is Chanukah, not Asara BeTeves. `holidays: false` turns the run rule off.
 */
export function deriveDays(m: Model, occMin = 5, opts: { holidays?: boolean } = {}): DayCopy[] {
  const occ = occasionSids(m, occMin);
  const days = m.luach.days;
  const out: DayCopy[] = new Array(days.length);
  let next: { d: string; sid: Sid } | null = null;
  const own: ({ d: string; sid: Sid } | null)[] = new Array(days.length).fill(null);
  for (let i = days.length - 1; i >= 0; i--) {
    const x = days[i] as LuachDay;
    const hit = [x.cal, ...x.named].find((s) => occ.has(s));
    if (hit) {
      next = { d: x.d, sid: hit };
      own[i] = next;
    }
    out[i] = { d: x.d, hy: x.hy, tanya_cycle: x.learning.tanya?.portion?.cycle ?? null, cal: x.cal, hd: x.hd, dm: x.dm ?? x.hd, parsha: x.parsha, parsha_il: x.parsha_il, named: x.named, next_occ: next };
  }
  if (opts.holidays === false) return out;
  const names = days.map((x) => holidayBasenames(x.d));
  for (let i = 0; i < days.length; i++) {
    if (own[i]) continue;
    for (const b of names[i] as string[]) {
      let lo = i;
      let hi = i;
      while (lo > 0 && (names[lo - 1] as string[]).includes(b)) lo--;
      while (hi < days.length - 1 && (names[hi + 1] as string[]).includes(b)) hi++;
      if (hi === lo) continue;
      let pick: { d: string; sid: Sid } | null = null;
      for (let j = i; j >= lo && !pick; j--) pick = own[j] ?? null;
      for (let j = i + 1; j <= hi && !pick; j++) pick = own[j] ?? null;
      if (pick) {
        (out[i] as DayCopy).next_occ = pick;
        break;
      }
    }
  }
  return out;
}
