/**
 * The Hebrew/Latin search normalizer (docs/data-layer.md#search). One implementation,
 * used by the pipeline for `search/entities.json` and by every browser search box.
 *
 * Steps: NFKD; Yiddish ligatures ײ װ ױ spelled out; maqaf, hyphens and dashes, slashes,
 * brackets and commas to spaces; nikud and cantillation (U+0591–U+05C7), Latin combining
 * marks, geresh and gershayim in every form (' " ׳ ״ ` ‘ ’ “ ” ′ ″) removed; final letters
 * folded (ך→כ ם→מ ן→נ ף→פ ץ→צ); Latin lower-cased; spaces collapsed and trimmed.
 */

const FOLD: Record<string, string> = {
  'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ',
  'װ': 'וו', 'ױ': 'וי', 'ײ': 'יי',
};

const SPACE = /[־‐-―−\-/\\()[\]{},]/g;
const DROP = /[֑-ׇ̀-ͯ'"`׳״‘-‟′″]/g;
const FOLDED = /[ךםןףץװ-ײ]/g;

export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(SPACE, ' ')
    .replace(DROP, '')
    .replace(FOLDED, (c) => FOLD[c] ?? c)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** A query's words after `normalize`, duplicates removed. */
export function queryWords(q: string): string[] {
  const n = normalize(q);
  return n ? [...new Set(n.split(' '))] : [];
}
