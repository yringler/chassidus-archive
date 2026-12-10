/**
 * The archive's only escaping helper (no templating library: docs/build-plan.md).
 * Every string that comes from the data is untrusted third-party text and goes through
 * `esc` (or a ctx helper that calls it) before it reaches the page.
 */

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape for HTML text and for double- or single-quoted attribute values. */
export function esc(s: string | number | null | undefined): string {
  if (s === null || s === undefined) return '';
  return String(s).replace(/[&<>"']/g, (c) => ESC[c]!);
}

/** JSON for a `<script type="application/ld+json">` body: `<` escaped so `</script>` cannot close it. */
export function jsonScript(v: unknown): string {
  return JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** Tags stripped and entities decoded (for plain-text names built from HTML labels). */
export function plain(html: string): string {
  return html
    .replace(/<t-h>.*?<\/t-h>/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_m, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]!);
}

/** True when the text has a Hebrew letter and no Latin letter before it. */
export function isHebrew(s: string): boolean {
  const m = /[א-ת]|[A-Za-z]/.exec(s);
  return !!m && m[0] >= 'א';
}

/** JSON for a single-quoted attribute (`data-track='…'`): only `&`, `'` and `<` escaped, so JSON's many `"` cost nothing. */
export function attrJson(v: unknown): string {
  return JSON.stringify(v).replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;');
}
