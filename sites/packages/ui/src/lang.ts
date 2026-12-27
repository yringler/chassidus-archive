/**
 * Interface language (docs/owner-decisions.md #9): one URL per page carrying both chrome
 * string sets. The choice comes from `?<query_param>=he|en`, then the cookie, then the
 * default; `html[data-ui]`, `lang` and `dir` are set before first paint by an inline
 * script made from `config/site.json` `ui` by `langSnippet()`. Nothing here hard-codes a
 * host or the cookie domain: pass the policy read from config/site.json.
 *
 * Chrome strings are written twice, `<span class="ui-en">Play</span><span class="ui-he" lang="he">נגן</span>`;
 * the shared CSS shows the set matching `html[data-ui]`.
 */

import { NOTES_COOKIE } from './notes-setting';

/** The shape of `UiLanguagePolicy` in `@tlt/data` types.ts (config/site.json `ui`). */
export interface LangPolicy {
  default: string;
  available: readonly string[];
  query_param: string;
  cookie: { name: string; domain: string; max_age_days: number };
}

export type UiLang = 'en' | 'he';

/**
 * The inline `<head>` script (about 450 bytes) for a policy. It reads `?<param>=`, else the
 * cookie, else the default; a language given in the URL is also stored in the cookie
 * (on the policy's domain when the page is under it, else host-only, e.g. on localhost).
 * Put its `langSnippetHash()` in the CSP `script-src`.
 */
export function langSnippet(p: LangPolicy): string {
  const langs = p.available.filter((l) => /^[a-z]{2}$/.test(l));
  const re = langs.join('|');
  const name = p.cookie.name.replace(/[^\w-]/g, '');
  const dom = p.cookie.domain.replace(/[^\w.-]/g, '');
  const bare = dom.replace(/^\./, '');
  const age = Math.round(p.cookie.max_age_days * 86400);
  const param = p.query_param.replace(/[^\w-]/g, '');
  return (
    `(function(d,h,l,m){` +
    `l=new URLSearchParams(location.search).get('${param}');` +
    `if(/^(${re})$/.test(l)){h=location.hostname;d.cookie='${name}='+l+';path=/;max-age=${age};samesite=lax'+` +
    `(h=='${bare}'||h.slice(-${dom.length})=='${dom}'?';domain=${dom}':'')}` +
    `else{m=d.cookie.match(/(?:^|; )${name}=(${re})(?:;|$)/);l=m?m[1]:'${p.default}'}` +
    `h=d.documentElement;h.setAttribute('data-ui',l);h.lang=l;h.dir=l=='he'?'rtl':'ltr';` +
    // The "AI notes" setting (notes-setting.ts), so that what is switched off is never painted first.
    `m=d.cookie.match(/(?:^|; )${NOTES_COOKIE}=(open|off)(?:;|$)/);if(m)h.setAttribute('data-ai',m[1])` +
    `})(document)`
  );
}

/**
 * Switches the language without a reload (for the single-page explorer): stores the
 * cookie as the snippet does and updates `html`. Static pages link to `?lang=he` instead.
 */
export function setUiLang(lang: UiLang, p: LangPolicy): void {
  const h = location.hostname;
  const dom = p.cookie.domain;
  const scoped = h === dom.replace(/^\./, '') || h.endsWith(dom);
  document.cookie = `${p.cookie.name}=${lang};path=/;max-age=${Math.round(p.cookie.max_age_days * 86400)};samesite=lax${scoped ? ';domain=' + dom : ''}`;
  const el = document.documentElement;
  el.setAttribute('data-ui', lang);
  el.lang = lang;
  el.dir = lang === 'he' ? 'rtl' : 'ltr';
}

/** The current interface language from `html[data-ui]`. */
export function uiLang(): UiLang {
  return document.documentElement.getAttribute('data-ui') === 'he' ? 'he' : 'en';
}

/**
 * The switch: two links, one shown per language (by the shared CSS). Works as a plain
 * link with scripts off only in the sense that it navigates; the snippet applies it.
 * `param` is the policy's `query_param`.
 */
export function langSwitchHtml(param: string): string {
  const q = encodeURIComponent(param);
  return (
    `<nav class="tlt-lang" aria-label="Language">` +
    `<a class="ui-en" href="?${q}=he" hreflang="he" lang="he">עברית</a>` +
    `<a class="ui-he" href="?${q}=en" hreflang="en" lang="en">English</a>` +
    `</nav>`
  );
}

const HEB_UNITS = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
const HEB_TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
const HEB_HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת'];

/** 27 → "כז", 15 → "טו", 16 → "טז" (for chapter numbers; 1–499). */
export function hebNum(n: number): string {
  if (!Number.isInteger(n) || n <= 0 || n >= 1000) return String(n);
  const hd = Math.floor(n / 100);
  const h = 'ת'.repeat(Math.floor(hd / 4)) + (HEB_HUNDREDS[hd % 4] ?? '');
  const rest = n % 100;
  if (rest === 15) return `${h}טו`;
  if (rest === 16) return `${h}טז`;
  return `${h}${HEB_TENS[Math.floor(rest / 10)] ?? ''}${HEB_UNITS[rest % 10] ?? ''}`;
}
