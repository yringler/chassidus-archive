/**
 * Pure helpers of the Today view: the year ring built from `calendar/luach.json` and
 * `calendar/counts.json`. Nothing calendrical is computed here: every date, month and parsha
 * comes from the luach (concept-interactive.md, Today); the browser only finds days in it.
 */
import type { CalendarCounts, LuachDay, Sid } from '@tlt/data/types';

/** One day of the ring with the counts its tick draws. */
export interface RingDay {
  /** Position in the ring, 0 = the anchor day (today). */
  k: number;
  day: LuachDay;
  /** Month part of the `cal` sid (`03`, `13` = Adar I). */
  month: string;
  /** Canonical recordings about the day / said on it (counts.json `occasion` / `delivered` + `both`). */
  about: number;
  said: number;
  /** On Shabbos: canonical recordings of its parsha (all of a double parsha), else null. */
  parsha: number | null;
}

export interface RingMonth {
  month: string;
  /** Month name as the luach writes it (`Kislev`, `Adar I`; `כסלו`). */
  en: string;
  he: string;
  /** First and last ring index. */
  from: number;
  to: number;
}

export interface Ring {
  days: RingDay[];
  months: RingMonth[];
  /** Largest day total (for the tick scale). */
  max: number;
  maxParsha: number;
}

/** `MM-DD` of a `cal:MM-DD` sid, or null for named days and months. */
export function mmdd(cal: Sid): string | null {
  const m = /^cal:(\d\d-\d\d)$/.exec(cal);
  return m ? m[1]! : null;
}

/** Month rank in the Hebrew year from Tishrei (Adar I sits between Shvat and Adar). */
function rank(cal: Sid): number {
  const m = /^cal:(\d\d)-(\d\d)$/.exec(cal);
  if (!m) return -1;
  const mo = Number(m[1]);
  const r = mo === 13 ? 5.5 : mo;
  return r * 100 + Number(m[2]);
}

/** Drops the day number and the year from a luach display date (`21 Kislev 5787` → `Kislev`). */
export function monthName(hd: string): string {
  const w = hd.trim().split(/\s+/);
  return w.length > 2 ? w.slice(1, -1).join(' ') : hd;
}

/** Saturday, read from the civil date string (no Hebrew calendar arithmetic). */
export function isShabbos(d: string): boolean {
  return new Date(`${d}T00:00:00Z`).getUTCDay() === 6;
}

/**
 * A day's recordings by role: `about` (occasion or both), `said` (delivered or both) and `all`
 * (each once). The headline counts (`by_role`, copies and teacher duplicates out) when the build
 * has them, else the canonical role counts.
 */
export function dayTotal(counts: CalendarCounts | null, cal: Sid): { about: number; said: number; all: number } {
  const c = counts?.cal[cal];
  const b = counts?.by_role?.[cal];
  if (!c) return { about: b?.about ?? 0, said: b?.said ?? 0, all: Math.max(b?.about ?? 0, b?.said ?? 0) };
  const all = c.occasion + c.delivered + c.both;
  return b ? { about: b.about, said: b.said, all: Math.min(all, b.about + b.said) } : { about: c.occasion + c.both, said: c.delivered + c.both, all };
}

export function parshaTotal(counts: CalendarCounts | null, sids: readonly Sid[]): number {
  return sids.reduce((s, p) => s + (counts?.parsha[p] ?? 0), 0);
}

/** Index of the luach day for a civil date; before/after the luach it clamps to its ends. */
export function dayIndex(days: readonly LuachDay[], iso: string): number {
  if (!days.length) return -1;
  if (iso <= days[0]!.d) return 0;
  if (iso >= days[days.length - 1]!.d) return days.length - 1;
  // Consecutive days: the offset is the day difference.
  const k = Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${days[0]!.d}T00:00:00Z`)) / 86_400_000);
  return days[k]?.d === iso ? k : days.findIndex((d) => d.d === iso);
}

/**
 * The ring: one Hebrew year of luach days starting at `start` (the anchor), ending the day
 * before the same date comes round again (or its nearest later date, for 30 Cheshvan,
 * 30 Kislev and Adar I).
 */
export function buildRing(days: readonly LuachDay[], start: number, counts: CalendarCounts | null): Ring {
  const a = days[start];
  if (!a) return { days: [], months: [], max: 0, maxParsha: 0 };
  const ra = rank(a.cal);
  let end = Math.min(days.length, start + 385);
  for (let j = start + 350; j < Math.min(days.length, start + 386); j++) {
    const d = days[j]!;
    if (d.hy > a.hy && rank(d.cal) >= ra) {
      end = j;
      break;
    }
  }
  const out: RingDay[] = [];
  const months: RingMonth[] = [];
  let max = 0;
  let maxParsha = 0;
  for (let j = start; j < end; j++) {
    const day = days[j]!;
    const k = j - start;
    const month = day.cal.slice(4, 6);
    const { about, said } = dayTotal(counts, day.cal);
    const parsha = isShabbos(day.d) ? parshaTotal(counts, day.parsha) : null;
    max = Math.max(max, about + said);
    maxParsha = Math.max(maxParsha, parsha ?? 0);
    out.push({ k, day, month, about, said, parsha });
    const last = months[months.length - 1];
    if (last && last.month === month) last.to = k;
    else months.push({ month, en: monthName(day.hd.en), he: monthName(day.hd.he), from: k, to: k });
  }
  return { days: out, months, max, maxParsha };
}

/** The next occurrence of a `cal:MM-DD` on or after `from` in the luach, or -1. */
export function findCal(days: readonly LuachDay[], from: number, mmddKey: string): number {
  const sid = `cal:${mmddKey}`;
  for (let j = Math.max(0, from); j < days.length; j++) if (days[j]!.cal === sid) return j;
  for (let j = 0; j < Math.min(from, days.length); j++) if (days[j]!.cal === sid) return j;
  return -1;
}

export interface ComingUp {
  /** Luach index of the date. */
  at: number;
  /** The date sid or the named-day sid that qualified. */
  sid: Sid;
  total: number;
}

/**
 * "Coming up" (concept-interactive.md): the next named days or dates after `from` with at
 * least `min` canonical recordings, `n` of them, each sid once (a monthly named day such as
 * Rosh Chodesh appears only at its next occurrence). Named days come first on a date.
 */
export function comingUp(days: readonly LuachDay[], from: number, counts: CalendarCounts | null, n = 3, min = 20): ComingUp[] {
  const out: ComingUp[] = [];
  if (!counts || !days[from]) return out;
  const seen = new Set<Sid>(days[from]!.named);
  for (let j = from + 1; j < days.length && j < from + 400 && out.length < n; j++) {
    const d = days[j]!;
    for (const sid of [...d.named, d.cal]) {
      if (seen.has(sid)) continue;
      const t = dayTotal(counts, sid);
      if (t.about + t.said < min) continue;
      seen.add(sid);
      out.push({ at: j, sid, total: t.about + t.said });
      break;
    }
  }
  return out;
}

/** Whole days between two luach indexes. */
export const daysBetween = (a: number, b: number) => b - a;
