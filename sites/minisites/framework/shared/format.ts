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

/** A chapter's number in Hebrew letters. */
export { hebNum } from '@tlt/ui/lang';
