/** A public playlist: `/p/<slug>` (docs/transcript-features.md#playlists). Contract: src/lib/view.ts. */
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';

export default View;

export const title: TitleFn = () => ({ en: 'A playlist of parts of classes', he: 'רשימת השמעה של קטעי שיעורים' });

/** The archive has no page like it. */
export const canonical: CanonicalFn = () => null;
