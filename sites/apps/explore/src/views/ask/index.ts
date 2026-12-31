/** "Ask the classes": `/ask?q=` (docs/transcript-features.md#ask). Contract: src/lib/view.ts. */
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';

export default View;

export const title: TitleFn = (r) => {
  const q = r.query.get('q')?.trim();
  return q ? { en: `${q} · Ask the classes`, he: `${q} · שאלו את השיעורים` } : { en: 'Ask the classes', he: 'שאלו את השיעורים' };
};

/** The archive has no page like it. */
export const canonical: CanonicalFn = () => null;
