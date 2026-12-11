/**
 * Shared by the mini-sites (not a site: no site.json). A date's named days, from the luach's
 * `events` (LuachDay.events, docs/data-layer.md#calendar), so yomi, moadim and the index's Today
 * strip name the same days the same way. 30 Kislev 5787: Chag HaBanos, Rosh Chodesh Teves,
 * Chanukah day 6.
 */
import type { Bilingual, LuachEvent } from '@tlt/data/types';
import { hebNum } from '../../framework/shared/format';

/** hebcal's English (Israeli transliteration) → the collection's Ashkenazi spelling. */
const ASH: [RegExp, string][] = [
  [/\(CH''M\)/g, '(Chol HaMoed)'],
  [/\bTish'a B'Av\b/g, "Tisha B'Av"],
  [/\bTa'anit\b/g, 'Taanis'],
  [/\bTevet\b/g, 'Teves'],
  [/\bSh'vat\b/g, 'Shvat'],
  [/\bIyyar\b/g, 'Iyar'],
  [/\bShavuot\b/g, 'Shavuos'],
  [/\bSukkot\b/g, 'Sukkos'],
  [/\bShabbat\b/g, 'Shabbos'],
  [/\bSelichot\b/g, 'Selichos'],
  [/\bAtzeret\b/g, 'Atzeres'],
  [/\bSimchat\b/g, 'Simchas'],
  [/\bBechorot\b/g, 'Bechoros'],
  [/\bHaBanot\b/g, 'HaBanos'],
  [/\bLaBehemot\b/g, 'LaBehemos'],
];

/** hebcal flags (`LuachEvent.kinds`) of days the collection does not name: Israeli modern days, Yom Kippur Katan, BeHaB. */
const SKIP_KINDS = ['MODERN_HOLIDAY', 'YOM_KIPPUR_KATAN', 'BEHAB'];

/** Days the collection does not name (a build without `kinds` skips only the other schedule's days). */
function skipped(e: LuachEvent, israel: boolean): boolean {
  if (e.only === (israel ? 'diaspora' : 'israel')) return true;
  return (e.kinds ?? []).some((k) => SKIP_KINDS.includes(k));
}

/**
 * One event's display name: `name` (hebcal's name without the year), respelled the collection's
 * way. Chanukah's days (`day`, hebcal's `chanukahDay`, set on Chanukah events alone) are counted
 * by day, not by candles. A build without `name` shows `desc` and `he` as they are.
 */
export function eventLabel(e: LuachEvent): Bilingual {
  if (e.day !== null) return { en: `Chanukah: day ${e.day}`, he: `חנוכה: יום ${hebNum(e.day)}׳` };
  let en = e.name?.en ?? e.desc;
  for (const [re, to] of ASH) en = en.replace(re, to);
  return { en, he: e.name?.he ?? e.he };
}

/** The named days of a luach day (diaspora unless `israel`), in hebcal's order. */
export function dayEvents(day: { events?: LuachEvent[] } | undefined, israel = false): (Bilingual & { sid: string | null })[] {
  const out: (Bilingual & { sid: string | null })[] = [];
  const seen = new Set<string>();
  for (const e of day?.events ?? []) {
    if (skipped(e, israel)) continue;
    const l = eventLabel(e);
    if (seen.has(l.en)) continue;
    seen.add(l.en);
    out.push({ ...l, sid: e.sid });
  }
  return out;
}
