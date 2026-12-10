/** Escaping and the two-language chrome helpers shared by the templates. */

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes text for element content and double-quoted attributes. */
export function esc(s: string | number): string {
  return String(s).replace(/[&<>"']/g, (c) => ESC[c]!);
}

/**
 * A chrome string in both interface languages; the shared CSS shows the one matching
 * `html[data-ui]` (docs/owner-decisions.md #9). Arguments are trusted template HTML.
 */
export function t(en: string, he: string): string {
  return `<span class="ui-en">${en}</span><span class="ui-he" lang="he">${he}</span>`;
}

/** The same for untrusted text (data), escaped; `dir="auto"` keeps mixed text in order. */
export function tx(en: string, he: string): string {
  return `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he">${esc(he)}</span>`;
}

const NF = new Intl.NumberFormat('en-US');
/** 36017 → "36,017" (the same digits in both interface languages). */
export function num(n: number): string {
  return NF.format(n);
}

/** `https://<host><path>` for a host from config/site.json. */
export function url(host: string, path = '/'): string {
  return `https://${host}${path}`;
}
