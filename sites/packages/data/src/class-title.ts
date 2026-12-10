/**
 * A class's title from its parts (units.json `title` and `title_method`; documented in
 * docs/data-layer.md "Class titles").
 *
 * Otzer names a class after its part 1 ("… החודש - חלק א'"). When the class title is just its
 * first part's title, the title becomes what all its parts' titles share ("… החודש"), less a
 * dangling part word ("- חלק", "#", "Part"): method `parts_prefix`. Otherwise, or when what it
 * would drop is more than a part marker alone (parts of different maamarim share only the
 * sefer), the source title stays: method `source`.
 */
import type { TitleMethod } from './types';

const DANGLING = /[\s\-–—,:]*(?:(?<!\p{L})(?:חלק|שיעור|part|pt\.?|shiur|lesson))?[\s\-–—,:#(]*$/iu;
/** What a title may lose: a part marker alone ("- חלק א'", "#1", "Part 1", "(1)", "- א'"). */
const MARKER = /^[\s\-–—,:]*\(?\s*(?:(?:חלק|שיעור|part|pt\.?|shiur|lesson)\s*)?#?\s*(?:\d{1,3}|[א-ת]["״']?[א-ת]?['׳]?)\s*#?\s*\)?\s*$/iu;

/** Dash and geresh variants as one character each (same length, so offsets carry over). */
const same = (s: string): string => s.trim().replace(/[–—]/g, '-').replace(/׳/g, "'").replace(/״/g, '"');

export function classTitle(title: string, parts: readonly string[]): { title: string; method: TitleMethod } {
  const kept = { title, method: 'source' as const };
  const t = same(title);
  const ps = parts.map(same);
  const first = ps[0];
  if (ps.length < 2 || first === undefined || t !== first) return kept;
  let n = first.length;
  for (const p of ps) {
    let i = 0;
    while (i < n && i < p.length && p[i] === first[i]) i++;
    n = i;
  }
  const stem = title.trim().slice(0, n).replace(DANGLING, '').trim();
  return stem.length >= 3 && MARKER.test(title.trim().slice(stem.length)) ? { title: stem, method: 'parts_prefix' } : kept;
}
