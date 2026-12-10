/**
 * Tables derived from dist/data/v1 that more than one site uses (build-plan MF0 item 6):
 * farbrengen events, albums from HM categories, the daily-Tanya cycle flag, and the
 * collection's copy of the luach with a leap-year flag and the nearest coming occasion.
 */
import type { LuachDay, RecordingDetail, Sid, SpeakerId } from '@tlt/data/types';
import type { Model } from './data';

// ---------------------------------------------------------------------------
// Daily Tanya cycle
// ---------------------------------------------------------------------------

const LEAP_RE = /מעוברת|leap/i;
const REGULAR_RE = /פשוטה|regular/i;

/** `regular` / `leap` for each daily-Tanya row, from the titles on its HM category paths. */
export function deriveCycle(m: Model): Map<string, 'regular' | 'leap'> {
  const out = new Map<string, 'regular' | 'leap'>();
  for (const r of m.rows) {
    if (!r.work.includes('work:tanya/daily')) continue;
    for (const path of r.hm_paths) {
      const titles = path.map((id) => m.hmCats.get(id)?.title ?? '');
      if (titles.some((t) => LEAP_RE.test(t))) out.set(r.id, 'leap');
      else if (titles.some((t) => REGULAR_RE.test(t))) out.set(r.id, 'regular');
      if (out.has(r.id)) break;
    }
  }
  return out;
}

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
  /** URL-safe: `<year>-<MM-DD>-<speaker id | c<category>>`. */
  key: string;
  speaker: SpeakerId | null;
  /** HM leaf category for speaker-less rows. */
  category: number | null;
  /** Delivered day (`cal:MM-DD`). */
  cal: Sid;
  /** Year sid (`year:5752`) or null. */
  year: Sid | null;
  /** HM category title of the first row, or null. */
  label: string | null;
  rows: RecordingDetail[];
  /** Occasion sids any row is about (a Purim maamar said on 11 Adar is found under both). */
  occasions: Sid[];
}

function leafCategory(r: RecordingDetail): number | null {
  const p = r.hm_paths[0];
  return p && p.length ? (p[p.length - 1] ?? null) : null;
}

/**
 * Groups rows by (speaker, or HM category when there is none; delivered day; year).
 * Rows with no delivered day fall back to their single occasion day; rows with neither are left out.
 */
export function deriveEvents(rows: RecordingDetail[], m: Model): FEvent[] {
  const by = new Map<string, FEvent>();
  for (const r of rows) {
    const days = r.cal.filter((s) => DAY_RE.test(s));
    const delivered = days.filter((s) => r.cal_role[s] === 'delivered' || r.cal_role[s] === 'both');
    const cal = delivered[0] ?? (days.length === 1 ? days[0] : undefined);
    if (!cal) continue;
    const year = r.year[0] ?? null;
    const cat = r.speaker_id === null ? leafCategory(r) : null;
    const who = r.speaker_id !== null ? String(r.speaker_id) : cat !== null ? `c${cat}` : 'x';
    const key = `${year ? year.slice(5) : '0'}-${cal.slice(4)}-${who}`;
    let e = by.get(key);
    if (!e) {
      const lc = leafCategory(r);
      e = { key, speaker: r.speaker_id, category: cat, cal, year, label: lc !== null ? (m.hmCats.get(lc)?.title ?? null) : null, rows: [], occasions: [] };
      by.set(key, e);
    }
    e.rows.push(r);
    for (const s of days) if ((r.cal_role[s] === 'occasion' || r.cal_role[s] === 'both') && !e.occasions.includes(s)) e.occasions.push(s);
  }
  const out = [...by.values()];
  for (const e of out) {
    const uid = e.rows[0]?.units[0]?.uid ?? null;
    e.rows.sort((a, b) => orderIn(a, uid) - orderIn(b, uid) || a.o - b.o);
  }
  return out.sort((a, b) => a.key.localeCompare(b.key));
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
  leap: boolean;
  cal: Sid;
  hd: LuachDay['hd'];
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

export function deriveDays(m: Model, occMin = 5): DayCopy[] {
  const occ = occasionSids(m, occMin);
  const days = m.luach.days;
  const out: DayCopy[] = new Array(days.length);
  let next: { d: string; sid: Sid } | null = null;
  for (let i = days.length - 1; i >= 0; i--) {
    const x = days[i] as LuachDay;
    const hit = [x.cal, ...x.named].find((s) => occ.has(s));
    if (hit) next = { d: x.d, sid: hit };
    out[i] = { d: x.d, hy: x.hy, leap: isLeapYear(x.hy), cal: x.cal, hd: x.hd, parsha: x.parsha, parsha_il: x.parsha_il, named: x.named, next_occ: next };
  }
  return out;
}
