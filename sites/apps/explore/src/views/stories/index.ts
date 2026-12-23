/**
 * The Stories view: `/stories`, `/stories/:kind`, `/stories/:kind/:key`, zichronos.app's stories
 * of the Rebbe (concept-interactive.md §8). Contract: src/lib/view.ts and apps/explore/README.md.
 */
import { data } from '../../lib/data.svelte';
import type { CanonicalFn, TitleFn } from '../../lib/view';
import { TOLD, kindBySlug } from './model';
import View from './View.svelte';

export default View;

export const title: TitleFn = (r) => {
  if (r.params['kind'] === TOLD) {
    const s = r.params['key'] ? data.speaker(Number(r.params['key'])) : undefined;
    return { en: `${s?.name_en ? `${s.name_en} · ` : ''}Stories told in classes`, he: `${s?.name_he ? `${s.name_he} · ` : ''}סיפורים שסופרו בשיעורים` };
  }
  const k = kindBySlug(r.params['kind']);
  const z = k && r.params['key'] ? data.zichronos?.find((s) => String(s.key) === r.params['key']) : undefined;
  if (z) return { en: `${z.name} · Stories`, he: `${z.name} · סיפורים` };
  if (k) return { en: `${k.name.en} · Stories`, he: `${k.name.he} · סיפורים` };
  return { en: 'Stories of the Rebbe', he: 'זכרונות פון רבי׳ן' };
};

/** The archive has no page for Rabbi Seligson's index; its calendar and year pages are linked from the view. */
export const canonical: CanonicalFn = () => null;
