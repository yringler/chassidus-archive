/**
 * The seforim view (package X4). Contract: src/lib/view.ts and apps/explore/README.md.
 * Stub written by X1; replace freely inside this folder.
 */
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';

export default View;
export const title: TitleFn = () => ({ en: 'Seforim', he: 'ספרים' });
export const canonical: CanonicalFn = (r) => (r.params['path'] ? `/seforim/w/${r.params['path']}` : '/seforim');
