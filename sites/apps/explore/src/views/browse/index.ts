/**
 * The Browse view (package X3): faceted exploration of every recording. Contract:
 * src/lib/view.ts and apps/explore/README.md. The screen is View.svelte; the URL keys it adds
 * to lib/browse.ts's encoding are in model.ts.
 */
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';

export default View;
export const title: TitleFn = (r) => {
  const q = r.query.get('q');
  return q ? { en: `Browse: ${q}`, he: `עיון: ${q}` } : { en: 'Browse', he: 'עיון' };
};
export const canonical: CanonicalFn = () => null;
