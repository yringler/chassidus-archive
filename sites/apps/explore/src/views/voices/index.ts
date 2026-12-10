/**
 * The Voices view (package X4): /voices/<slug>, every teacher's recordings of one section or
 * piece. Contract: src/lib/view.ts and apps/explore/README.md.
 */
import type { CanonicalFn, TitleFn } from '../../lib/view';
import { bilingual, treeSubject } from './lookup';
import View from './View.svelte';

export default View;
export const title: TitleFn = (r) => {
  const b = bilingual(treeSubject(r.params['slug']));
  return b ? { en: `${b.en} · Voices`, he: `${b.he} · קולות` } : { en: 'Voices', he: 'קולות' };
};
export const canonical: CanonicalFn = (r) => treeSubject(r.params['slug'])?.path ?? null;
