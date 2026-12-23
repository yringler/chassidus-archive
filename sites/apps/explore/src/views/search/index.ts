/** Search inside classes: `/search?q=` (docs/transcript-features.md#search). Contract: src/lib/view.ts. */
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';

export default View;

export const title: TitleFn = (r) => {
  const q = r.query.get('q')?.trim();
  return q ? { en: `${q} · Search`, he: `${q} · חיפוש` } : { en: 'Search', he: 'חיפוש' };
};

export const canonical: CanonicalFn = () => '/search';
