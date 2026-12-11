/**
 * The named days of a civil date for the Today strip and the calendar slot's "before a yom tov"
 * switch: the luach's `events` (the data layer runs `@hebcal/core` for every date), or, for an
 * older build or the fixture without them, `@hebcal/core` here (diaspora schedule). Build time
 * only: nothing here reaches the browser except the labels it returns.
 */
import { flags, gematriya, HDate, HebrewCalendar, RoshHashanaEvent, type Event } from '@hebcal/core';
import type { LuachEvent } from '@tlt/data/types';

/** Event kinds shown in the strip: yamim tovim, minor holidays, Rosh Chodesh, fasts, special Shabbosos, erev. */
const SHOWN =
  flags.CHAG |
  flags.MINOR_HOLIDAY |
  flags.ROSH_CHODESH |
  flags.MINOR_FAST |
  flags.MAJOR_FAST |
  flags.SPECIAL_SHABBAT |
  flags.EREV |
  flags.CHOL_HAMOED |
  flags.CHANUKAH_CANDLES;
/** Never shown: Israeli civil days, and customs not kept in Chabad's calendar. */
const HIDDEN = flags.MODERN_HOLIDAY;
const SKIP_DESC = new Set(['Chag HaBanot']);

/**
 * Days that switch the calendar slot to its `before_yom_tov` card. Yamim tovim (and Purim,
 * Chanukah, Lag BaOmer) come from hebcal: these events by their year-free name (`LuachEvent.name`,
 * hebcal's own `desc` for all but Rosh Hashana), and Chanukah's first day by its day number
 * (`day` 1). The Chassidic yomim tovim it does not know are listed as `cal:` sids (Tishrei = 01 …
 * Elul = 12).
 */
const YT_NAMES = new Set(['Rosh Hashana', 'Rosh Hashana II', 'Yom Kippur', 'Sukkot I', 'Shmini Atzeret', 'Pesach I', 'Shavuot I', 'Purim', 'Lag BaOmer']);
export const CHASSIDIC_YOM_TOV_CAL = new Set([
  'cal:03-19', // Yud-Tes Kislev
  'cal:05-10', // Yud Shvat
  'cal:10-12', // Yud-Beis Tammuz
  'cal:12-18', // Chai Elul
]);

function hdate(iso: string): HDate {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new HDate(new Date(y, m - 1, d));
}

function hebcalEvents(iso: string): Event[] {
  return HebrewCalendar.getHolidaysOnDate(hdate(iso), false) ?? [];
}

/** The fields of an event this file reads: the luach's `LuachEvent`, or the same read off a hebcal event. */
interface Ev {
  desc: string;
  he: string;
  /** Year-free name (`LuachEvent.name.en`); absent in older builds. */
  name: string | undefined;
  /** Day of Chanukah (hebcal's `chanukahDay`), on Chanukah events alone. */
  day: number | null;
  /** Lit-candles event (hebcal flag `CHANUKAH_CANDLES`); absent in older builds. */
  candles: boolean | undefined;
}

const fromLuach = (e: LuachEvent): Ev => ({ desc: e.desc, he: e.he, name: e.name?.en, day: e.day, candles: e.kinds?.includes('CHANUKAH_CANDLES') });
const fromHebcal = (e: Event): Ev => {
  const day = (e as unknown as { chanukahDay?: number }).chanukahDay;
  return {
    desc: e.getDesc(), he: e.render('he-x-NoNikud'), name: e instanceof RoshHashanaEvent ? e.basename() : e.getDesc(),
    day: typeof day === 'number' ? day : null, candles: (e.getFlags() & flags.CHANUKAH_CANDLES) !== 0,
  };
};

/**
 * One event's label. Chanukah's "N Candles" (lit that evening) reads as the day it is (`day`);
 * the first candle, lit on the eve (no `day`), as Erev Chanukah.
 */
function label(e: Ev): [string, string] {
  if (e.day !== null) return [`Chanukah, day ${e.day}`, `חנוכה, יום ${gematriya(e.day)}`];
  if (e.candles) return ['Erev Chanukah', 'ערב חנוכה'];
  return [e.desc, e.he];
}

function push(out: [string, string][], l: [string, string]): void {
  if (!out.some((x) => x[0] === l[0])) out.push(l);
}

/**
 * The named days of a civil date `YYYY-MM-DD`: `[en, he]` pairs, in hebcal's order, without
 * repeats. `events` is the luach's list for the date when the build has it.
 */
export function namedDays(iso: string, events?: readonly LuachEvent[]): [string, string][] {
  const out: [string, string][] = [];
  if (events) {
    for (const e of events) {
      if (e.only === 'israel' || e.kinds?.includes('MODERN_HOLIDAY') || SKIP_DESC.has(e.desc)) continue;
      push(out, label(fromLuach(e)));
    }
    return out;
  }
  for (const e of hebcalEvents(iso)) {
    const f = e.getFlags();
    if (!(f & SHOWN) || f & HIDDEN || SKIP_DESC.has(e.getDesc())) continue;
    push(out, label(fromHebcal(e)));
  }
  return out;
}

/** True when the date is the first day of a yom tov, or a Chassidic yom tov by its `cal` sid. */
export function isYomTov(iso: string, cal: string, events?: readonly LuachEvent[]): boolean {
  if (CHASSIDIC_YOM_TOV_CAL.has(cal)) return true;
  const evs = events ? events.filter((e) => e.only !== 'israel').map(fromLuach) : hebcalEvents(iso).map(fromHebcal);
  return evs.some((e) => e.day === 1 || YT_NAMES.has(e.name ?? e.desc));
}
