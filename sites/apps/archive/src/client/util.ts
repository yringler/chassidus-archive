/**
 * Small DOM helpers shared by the archive's client scripts (one shared chunk).
 * Data text is only ever set through `textContent` or attributes, never as HTML.
 */

/** The interface language the inline `<head>` snippet chose (owner decision 9). */
export const isHe = (): boolean => document.documentElement.dataset['ui'] === 'he';

/** A chrome string in the current interface language. */
export const tr = (en: string, he: string): string => (isHe() ? he : en);

/** A bilingual data label in the interface language, falling back to the other. */
export const pick = (he: string | null | undefined, en: string | null | undefined): string =>
  (isHe() ? he || en : en || he) ?? '';

/** URL of `dist/data/v1/` on this origin: `html[data-data]`, else `/data/v1/`. */
export const dataBase = (): string => document.documentElement.dataset['data'] ?? '/data/v1/';

type Kid = Node | string | null | false | undefined;

/** `h('a', {href: '/x'}, 'text')`. Attributes with a null/false value are skipped. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | number | boolean | null | undefined> | null,
  ...kids: Kid[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (v != null && v !== false) e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const k of kids) if (k) e.append(k);
  return e;
}

/** `1:02:03` / `42:10`. */
export function dur(s: number | null | undefined): string {
  if (s == null) return '';
  const hh = Math.floor(s / 3600);
  const mm = Math.floor(s / 60) % 60;
  const ss = String(s % 60).padStart(2, '0');
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

/** Duration bucket labels, matching `DURATION_BUCKETS` in @tlt/data-client (10/20/30/45/60 min). */
export const DUR_LABELS: readonly [string, string][] = [
  ['Under 10 min', 'עד 10 דק׳'],
  ['10–20 min', '10–20 דק׳'],
  ['20–30 min', '20–30 דק׳'],
  ['30–45 min', '30–45 דק׳'],
  ['45–60 min', '45–60 דק׳'],
  ['Over an hour', 'מעל שעה'],
];

/** Language codes of the index `l` column. */
export const LANGS: Readonly<Record<string, [string, string]>> = {
  yi: ['Yiddish', 'אידיש'],
  he: ['Hebrew', 'לשון הקודש'],
  en: ['English', 'אנגלית'],
};

/** A `<select>` with a first "all" option; values are strings. */
export function select(label: string, all: string, opts: [string, string][], value = ''): HTMLSelectElement {
  const s = h('select', { 'aria-label': label });
  s.append(h('option', { value: '' }, all));
  for (const [v, t] of opts) s.append(h('option', { value: v, selected: v === value }, t));
  return s;
}
