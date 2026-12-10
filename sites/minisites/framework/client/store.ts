/** Listening state per mini-site in localStorage (no accounts): @tlt/ui's PositionStore plus a "recent" list. */
import { PositionStore } from '@tlt/ui';

export interface RowLite {
  id: string;
  t: string;
  s: [string | null, string | null] | null;
  d: number | null;
  p: { u: string; m: string } | null;
  a: { u: string; m: string }[];
  k: string | null;
}

export interface Recent extends RowLite {
  /** Page the row was played from. */
  page: string;
}

export const slug = document.documentElement.getAttribute('data-site') ?? 'x';
export const ns = `tlt:ms:${slug}:`;
export const store = new PositionStore(ns);

function get(k: string): string | null {
  try {
    return localStorage.getItem(ns + k);
  } catch {
    return null;
  }
}
function put(k: string, v: string): void {
  try {
    localStorage.setItem(ns + k, v);
  } catch {
    /* best effort */
  }
}

export function recent(): Recent[] {
  try {
    const v = JSON.parse(get('recent') ?? '[]') as unknown;
    return Array.isArray(v) ? (v as Recent[]) : [];
  } catch {
    return [];
  }
}

export function pushRecent(r: Recent): void {
  const l = [r, ...recent().filter((x) => x.id !== r.id)].slice(0, 6);
  put('recent', JSON.stringify(l));
}

export function scheme(): string | null {
  return get('scheme');
}
export function setScheme(s: string): void {
  put('scheme', s);
}
