/** A public answer: `/a/<slug>` (docs/transcript-features.md#shared). Contract: src/lib/view.ts. */
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';

export default View;

export const title: TitleFn = () => ({ en: 'An answer from the classes', he: 'תשובה מתוך השיעורים' });

/** The archive has no page like it. */
export const canonical: CanonicalFn = () => null;
