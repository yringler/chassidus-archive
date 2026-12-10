/** Formatting shared by the build and the browser. */

/** 3725 → "1:02:05", 600 → "10:00". */
export function clock(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '';
  const s = Math.max(0, Math.round(seconds));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const p = (x: number) => String(x).padStart(2, '0');
  return hh > 0 ? `${hh}:${p(mm)}:${p(ss)}` : `${mm}:${p(ss)}`;
}

/** Hours rounded as the docs do (`sum / 3600`, rounded; one decimal under ten). */
export function hours(seconds: number): number {
  const h = seconds / 3600;
  return h >= 10 ? Math.round(h) : Math.round(h * 10) / 10;
}

export function num(n: number): string {
  return n.toLocaleString('en-US');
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
