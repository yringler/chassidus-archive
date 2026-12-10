/**
 * The Today view (package X2): the calendar wheel and the day's stacks.
 * Contract: src/lib/view.ts and apps/explore/README.md.
 */
import { data } from '../../lib/data.svelte';
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';

export default View;

/** `/day/MM-DD` → its date subject (labels and archive page), once `subjects.json` is in. */
const daySubject = (day: string | undefined) => (day ? data.subjectBySid(`cal:${day}`) : undefined);

export const title: TitleFn = (r) => {
  const day = r.params['day'];
  if (!day) return { en: 'Today', he: 'היום' };
  const s = daySubject(day);
  return s ? { en: s.label_en ?? s.label_he ?? day, he: s.label_he ?? s.label_en ?? day } : { en: `Day ${day}`, he: `יום ${day}` };
};

export const canonical: CanonicalFn = (r) => daySubject(r.params['day'])?.path ?? null;
