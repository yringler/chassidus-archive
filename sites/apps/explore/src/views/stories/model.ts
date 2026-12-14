/**
 * Stories (concept-interactive.md §8): zichronos.app, *Zichronos of the Rebbe*, told by Rabbi
 * Michoel A. Seligson. The pure part: the kinds of Rabbi Seligson's index
 * (`sources/zichronos-subjects.json`, `ZichronosSubject.kind`), their order, and the subjects
 * and Browse filter of a Hebrew day. Fields only: kinds, `cal` / `year` sids, `refs`, the
 * calendar subjects' slugs (`MM-DD`, the documented key of a `cal:` sid); no name is read.
 */
import type { Bilingual, LuachDay, Subject, ZichronosSubject, ZichronosSubjectKind } from '@tlt/data/types';

export interface Kind {
  kind: ZichronosSubjectKind;
  /** URL segment: `/stories/<slug>`. */
  slug: string;
  name: Bilingual;
  /** One line under the heading. */
  about: Bilingual;
}

export const KINDS: readonly Kind[] = [
  { kind: 'date', slug: 'dates', name: { en: 'Dates', he: 'תאריכים' }, about: { en: 'Days of the Hebrew year, in calendar order.', he: 'ימים בשנה העברית, לפי סדר הלוח.' } },
  { kind: 'occasion', slug: 'occasions', name: { en: 'Occasions', he: 'מועדים' }, about: { en: 'Yamim tovim and seasons, in calendar order.', he: 'ימים טובים ותקופות, לפי סדר הלוח.' } },
  { kind: 'month', slug: 'months', name: { en: 'Months', he: 'חודשים' }, about: { en: 'Whole months and named Shabbosos.', he: 'חודשים שלמים ושבתות מיוחדות.' } },
  { kind: 'year', slug: 'years', name: { en: 'Years', he: 'שנים' }, about: { en: 'Hebrew years, in order.', he: 'שנים עבריות, לפי הסדר.' } },
  { kind: 'topic', slug: 'topics', name: { en: 'Topics', he: 'נושאים' }, about: { en: 'People, places, books and themes, in the order of Rabbi Seligson’s index.', he: 'אנשים, מקומות, ספרים ונושאים, בסדר המפתח של הרב סליגסון.' } },
];

export const kindBySlug = (slug: string | undefined): Kind | undefined => KINDS.find((k) => k.slug === slug);
export const kindOf = (kind: ZichronosSubjectKind): Kind => KINDS.find((k) => k.kind === kind)!;

/**
 * Month order of the Hebrew year by a `cal:` slug's month (`01` Tishrei … `12` Elul, Adar I `13`
 * between Shevat `05` and Adar `06`), as the luach writes the sids.
 */
const MONTH_RANK: Record<string, number> = { '13': 5.5 };
const monthRank = (mm: string): number => MONTH_RANK[mm] ?? Number(mm);

/**
 * Calendar order of a subject's first `cal` sid: dated sids (`cal:03-19`, `cal:03`) by month then
 * day; named periods with no fixed date (`cal:bein_hametzarim`) after them; none last. `bySid` is
 * the archive's subject lookup; its `slug` is the sid's key.
 */
export function calKey(z: ZichronosSubject, bySid: (sid: string) => Subject | undefined): [number, number, number] {
  const s = z.cal[0] ? bySid(z.cal[0]) : undefined;
  if (!s) return [2, 0, 0];
  const m = /^(\d\d)(?:-(\d\d))?$/.exec(s.slug);
  if (!m) return [1, s.ord, 0];
  return [0, monthRank(m[1]!), m[2] ? Number(m[2]) : 0];
}

/** The subjects of one kind, in that kind's order (calendar, year, or the index's own). */
export function subjectsOf(all: readonly ZichronosSubject[], kind: ZichronosSubjectKind, bySid: (sid: string) => Subject | undefined): ZichronosSubject[] {
  const list = all.filter((z) => z.kind === kind);
  if (kind === 'year') return list.sort((a, b) => (a.heb_year ?? 1e9) - (b.heb_year ?? 1e9) || a.no - b.no);
  if (kind === 'topic') return list.sort((a, b) => a.no - b.no);
  const key = new Map(list.map((z) => [z.key, calKey(z, bySid)]));
  return list.sort((a, b) => {
    const x = key.get(a.key)!;
    const y = key.get(b.key)!;
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || a.no - b.no;
  });
}

/** The calendar subjects of a luach day: its date, then its named days (`named`), as the stories filter takes them. */
export function daySubjects(day: Pick<LuachDay, 'cal' | 'named'>, bySid: (sid: string) => Subject | undefined): Subject[] {
  const out: Subject[] = [];
  for (const sid of [day.cal, ...day.named]) {
    const s = bySid(sid);
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

/** The Browse filter of the stories of some calendar subjects: zichronos rows carrying any of them. */
export const storyFilter = (subs: readonly Subject[]) => ({ calendar: subs.map((s) => s.i), src: ['zichronos'] });
