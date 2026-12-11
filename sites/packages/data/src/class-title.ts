/**
 * A class's title from its parts (units.json `title` and `title_method`; documented in
 * docs/data-layer.md "Class titles").
 *
 * Otzer names a class after its part 1 ("… החודש - חלק א'"). When the class title is just its
 * first part's title, the title becomes what all its parts' titles share ("… החודש"), less a
 * dangling part word ("- חלק", "#", "Part"): method `parts_prefix`. When the parts share less
 * than that (their titles are spelled differently, or name different maamarim) but the title
 * still ends in an explicit part-1 marker ("- חלק א'", "#1", "Part 1"), the marker alone is
 * dropped: method `part1_marker`. Otherwise the source title stays: method `source`.
 */
import type { TitleMethod } from './types';

const DANGLING = /[\s\-–—,:]*(?:(?<!\p{L})(?:חלק|שיעור|part|pt\.?|shiur|lesson))?[\s\-–—,:#(]*$/iu;
/** What a title may lose: a part marker alone ("- חלק א'", "#1", "Part 1", "(1)", "- א'"). */
const MARKER = /^[\s\-–—,:]*\(?\s*(?:(?:חלק|שיעור|part|pt\.?|shiur|lesson)\s*)?#?\s*(?:\d{1,3}|[א-ת]["״']?[א-ת]?['׳]?)\s*#?\s*\)?\s*$/iu;

/** An explicit part-1 marker at the end of a title, after a dash or space: "- חלק א'", "#1", "Part 1". */
const PART1 = /\s*[-–—]?\s*(?:(?<!\p{L})(?:חלק|שיעור|part|pt\.?|shiur|lesson)\s+#?\s*(?:1|א['׳]?)|#\s*0?1)\s*$/iu;

/** Dash and geresh variants as one character each (same length, so offsets carry over). */
const same = (s: string): string => s.trim().replace(/[–—]/g, '-').replace(/׳/g, "'").replace(/״/g, '"');
/** For "is the class title its part 1's title": also `''` as `"`, and runs of spaces as one. */
const loose = (s: string): string => same(s).replace(/''/g, '"').replace(/\s+/g, ' ');

export function classTitle(title: string, parts: readonly string[]): { title: string; method: TitleMethod } {
  const kept = { title, method: 'source' as const };
  const t = same(title);
  const ps = parts.map(same);
  const first = ps[0];
  if (ps.length < 2 || first === undefined || loose(title) !== loose(parts[0] ?? '')) return kept;
  let n = first.length;
  for (const p of ps) {
    let i = 0;
    while (i < n && i < p.length && p[i] === first[i]) i++;
    n = i;
  }
  const stem = title.trim().slice(0, n).replace(DANGLING, '').trim();
  if (stem.length >= 3 && MARKER.test(title.trim().slice(stem.length))) return { title: stem, method: 'parts_prefix' };
  const m = PART1.exec(title.trim());
  const bare = m ? title.trim().slice(0, m.index).replace(/[\s\-–—,:]+$/u, '') : '';
  return bare.length >= 3 ? { title: bare, method: 'part1_marker' } : kept;
}
