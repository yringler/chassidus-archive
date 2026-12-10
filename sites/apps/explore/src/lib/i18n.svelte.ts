/**
 * Interface language (owner decision 9): English by default, Hebrew on request. The inline
 * head snippet sets `html[data-ui]`, `lang` and `dir` before first paint from `?lang=`, then
 * the `tlt_lang` cookie (on the domain in config/site.json), then English. In the page:
 *
 * - `<T en="Play" he="נגן" />` writes both strings; CSS shows the one for `html[data-ui]`.
 * - `tr('Play', 'נגן')` returns one string (for attributes: `aria-label`, `title`,
 *   `placeholder`); it reads `ui.lang`, so templates using it update on a switch.
 * - `ui.set('he')` switches without a reload and stores the cookie.
 */
import type { Bilingual } from '@tlt/data/types';
import { SITE } from './config';
import { setUiLang, uiLang, type UiLang } from './ui-kit';

class Ui {
  lang = $state<UiLang>(typeof document === 'undefined' ? 'en' : uiLang());

  get dir(): 'rtl' | 'ltr' {
    return this.lang === 'he' ? 'rtl' : 'ltr';
  }

  set(lang: UiLang): void {
    setUiLang(lang, SITE.ui);
    this.lang = lang;
  }

  toggle(): void {
    this.set(this.lang === 'he' ? 'en' : 'he');
  }
}

export const ui = new Ui();

/** The string for the current interface language. */
export function tr(en: string, he: string): string {
  return ui.lang === 'he' ? he : en;
}

/** A bilingual pair in the current language; a missing side falls back to the other. */
export function pick(b: { he?: string | null; en?: string | null } | Bilingual | null | undefined): string {
  if (!b) return '';
  return (ui.lang === 'he' ? b.he || b.en : b.en || b.he) ?? '';
}

/** `label_he` / `label_en` (subjects) or `name_he` / `name_en` (speakers) in the current language. */
export function labelOf(x: { label_he?: string | null; label_en?: string | null } | null | undefined): string {
  return x ? pick({ he: x.label_he ?? null, en: x.label_en ?? null }) : '';
}
export function nameOf(x: { name_he: string | null; name_en: string | null } | null | undefined): string {
  return x ? pick({ he: x.name_he, en: x.name_en }) : '';
}
