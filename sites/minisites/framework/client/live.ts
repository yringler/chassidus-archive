/**
 * Marks what is being heard. Any element with `data-ms-live="<recording id>"` whose descendants carry `data-s` (the second
 * they start) gets `aria-current` on the one playing: the outline in the "What's inside" panel, the paragraphs of the
 * English notes, the rows of a text to follow along (docs/transcript-features.md). The page never scrolls by itself.
 */
import { sectionAt } from '@tlt/ui/notes';

export function markLive(root: ParentNode, id: string | null, t: number): void {
  for (const box of root.querySelectorAll<HTMLElement>('[data-ms-live]')) {
    const parts = id !== null && box.dataset['msLive'] === id ? [...box.querySelectorAll<HTMLElement>('[data-s]')].map((el) => ({ s: Number(el.dataset['s']), el })) : [];
    const on = sectionAt(parts, t)?.el ?? null;
    for (const el of box.querySelectorAll('[data-s][aria-current]')) if (el !== on) el.removeAttribute('aria-current');
    if (on && !on.hasAttribute('aria-current')) on.setAttribute('aria-current', 'true');
  }
}
