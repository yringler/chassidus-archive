/**
 * Shared by the mini-sites (not a site: no site.json). When a page's groups are mostly one recording each, the
 * groups say nothing the rows do not: the page is better as one list (consumable rule R5).
 */

/** 12 or more groups, 80% of them holding a single recording (`counts`: recordings per group). */
export function mostlySingle(counts: readonly number[]): boolean {
  return counts.length >= 12 && counts.filter((n) => n === 1).length >= 0.8 * counts.length;
}
