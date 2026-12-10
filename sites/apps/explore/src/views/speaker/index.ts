/**
 * The Speaker view (package X5): `/speakers` (the field of speakers) and `/speakers/:id` (what
 * one speaker teaches: three crossfiltered charts, his series, his recordings).
 * Contract: src/lib/view.ts and apps/explore/README.md.
 */
import { data } from '../../lib/data.svelte';
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';

export default View;

const speakerOf = (id: string | undefined) => (id ? data.speaker(Number.parseInt(id, 10)) : undefined);

export const title: TitleFn = (r) => {
  const s = speakerOf(r.params['id']);
  return s ? { en: s.name_en || s.name_he || '', he: s.name_he || s.name_en || '' } : { en: 'Speakers', he: 'מגידי שיעור' };
};
export const canonical: CanonicalFn = (r) => (r.params['id'] ? (speakerOf(r.params['id'])?.path ?? null) : '/speakers');
