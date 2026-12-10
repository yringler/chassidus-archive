/**
 * The speaker view (package X5). Contract: src/lib/view.ts and apps/explore/README.md.
 * Stub written by X1; replace freely inside this folder.
 */
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';

export default View;
export const title: TitleFn = () => ({ en: 'Speakers', he: 'מגידי שיעור' });
export const canonical: CanonicalFn = (r) => (r.params['id'] ? null : '/speakers');
