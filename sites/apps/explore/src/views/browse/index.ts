/**
 * The Browse view (package X3). Contract: src/lib/view.ts and apps/explore/README.md.
 * Stub written by X1 (it shows the URL encoding and the engine); replace freely inside this folder.
 */
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';

export default View;
export const title: TitleFn = () => ({ en: 'Browse', he: 'עיון' });
export const canonical: CanonicalFn = () => null;
