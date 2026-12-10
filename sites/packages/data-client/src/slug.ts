/**
 * Slug rules (docs/concept-static.md#url-scheme), shared by the pipeline and the sites.
 */

/** A URL slug from Latin text, for speakers' `name_en`: `Reb Yoel Kahn` → `reb-yoel-kahn`; `""` when nothing is left. */
export function slug(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * A subject's slug: the part of its sid after the facet prefix with `:` turned into `/` when
 * it is ASCII, else `k` + the subject `key` in base 36. `sec:tanya/likkutei_amarim:27` →
 * `tanya/likkutei_amarim/27`; `piece:rebbe:5715:ראשית_גוים` → `kdy1x2rz0`.
 */
export function subjectSlug(sid: string, key: number): string {
  const rest = sid.slice(sid.indexOf(':') + 1);
  // eslint-disable-next-line no-control-regex
  return /^[\x00-\x7f]*$/.test(rest) ? rest.replace(/:/g, '/') : 'k' + key.toString(36);
}
