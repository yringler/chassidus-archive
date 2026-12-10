/** Number and time formatting for both interface languages. */
import { formatTime } from './ui-kit';

export { formatTime };

/** `1 h 05 min` / `42 min` / `—` (null). Hebrew: `1 ש׳ 05 ד׳`. */
export function formatDuration(seconds: number | null | undefined, lang: 'en' | 'he' = 'en'): string {
  if (seconds == null || !(seconds > 0)) return '—';
  const m = Math.round(seconds / 60);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (lang === 'he') return h ? `${h} ש׳ ${String(mm).padStart(2, '0')} ד׳` : `${mm} ד׳`;
  return h ? `${h} h ${String(mm).padStart(2, '0')} min` : `${mm} min`;
}

/** One cached `Intl.NumberFormat` per language and precision (building one costs about 4 ms). */
const NF = new Map<string, Intl.NumberFormat>();
export function numberFormat(lang: 'en' | 'he', digits: number): Intl.NumberFormat {
  const k = lang + digits;
  let f = NF.get(k);
  if (!f) NF.set(k, (f = new Intl.NumberFormat(lang === 'he' ? 'he-IL' : 'en-US', { maximumFractionDigits: digits })));
  return f;
}

/** Hours with one decimal, grouped: `1,234.5`. */
export function formatHours(h: number, lang: 'en' | 'he' = 'en'): string {
  return numberFormat(lang, 1).format(h);
}

export function formatCount(n: number, lang: 'en' | 'he' = 'en'): string {
  return numberFormat(lang, 0).format(n);
}
