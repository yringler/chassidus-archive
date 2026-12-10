/**
 * The Timeline view (package X5): `/timeline` and `/timeline/:year`, the texts by year.
 * Contract: src/lib/view.ts and apps/explore/README.md.
 */
import { data } from '../../lib/data.svelte';
import type { CanonicalFn, TitleFn } from '../../lib/view';
import { hebYear } from '../speaker/model';
import View from './View.svelte';

export default View;

const yearOf = (s: string | undefined) => (s && /^\d{4}$/.test(s) ? Number(s) : null);

export const title: TitleFn = (r) => {
  const y = yearOf(r.params['year']);
  return y ? { en: `${y} · Timeline`, he: `${hebYear(y)} · ציר זמן` } : { en: 'Timeline', he: 'ציר זמן' };
};
export const canonical: CanonicalFn = (r) => {
  const y = yearOf(r.params['year']);
  if (!y) return '/years';
  return data.subjectBySid(`year:${y}`)?.path ?? '/years';
};
