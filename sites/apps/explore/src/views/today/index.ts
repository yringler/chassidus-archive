/**
 * The Today view (package X2). Contract: src/lib/view.ts and apps/explore/README.md.
 * Stub written by X1 (it shows how the store is used); replace freely inside this folder.
 */
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';

export default View;
export const title: TitleFn = (r) => (r.params['day'] ? { en: `Day ${r.params['day']}`, he: `יום ${r.params['day']}` } : { en: 'Today', he: 'היום' });
export const canonical: CanonicalFn = () => null;
