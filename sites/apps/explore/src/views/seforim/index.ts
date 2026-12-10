/**
 * The Seforim view (package X4): the map of rebbe → work → part → section → piece, with the
 * Voices panel. Contract: src/lib/view.ts and apps/explore/README.md.
 */
import type { CanonicalFn, TitleFn } from '../../lib/view';
import { bilingual, treeSubject } from '../voices/lookup';
import View from './View.svelte';

export default View;
export const title: TitleFn = (r) => {
  const p = r.params['path'];
  if (p === 'other-pieces') return { en: 'Other maamarim and sichos · Seforim', he: 'מאמרים ושיחות נוספים · ספרים' };
  const b = bilingual(treeSubject(p));
  return b ? { en: `${b.en} · Seforim`, he: `${b.he} · ספרים` } : { en: 'Seforim', he: 'ספרים' };
};
export const canonical: CanonicalFn = (r) => {
  const p = r.params['path'];
  if (!p) return '/seforim';
  return treeSubject(p)?.path ?? null;
};
