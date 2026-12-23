/** The yearly round of Basi LeGani (`basi-legani.json`): which chapter a year has, and when the day is next. */
import type { BasiLegani } from '@tlt/data/types';

/** The chapter whose turn it is in a year: the count goes round every `chapters` years from `first_year`. */
export function chapterOf(b: Pick<BasiLegani, 'first_year' | 'chapters'>, year: number): number {
  return ((year - b.first_year) % b.chapters) + 1;
}

/** The first day of the luach on or after `today` that is the hemshech's day; null when the luach ends before it. */
export function coming(days: readonly { d: string; hy: number; cal: string }[], cal: string, today: string): { d: string; hy: number } | null {
  return days.find((x) => x.cal === cal && x.d >= today) ?? null;
}
