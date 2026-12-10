/**
 * Slug → subject for the seforim tree (rebbe, work, section and piece slugs never collide in
 * the data), shared by the Seforim and Voices views for their titles and canonical links.
 * Reads `data.subjects`, so a title or canonical link computed with it updates when it loads.
 */
import type { Subject } from '@tlt/data/types';
import { data } from '../../lib/data.svelte';

const TREE = new Set(['rebbe', 'work', 'section', 'piece']);
let memo: { from: Subject[]; map: Map<string, Subject> } | null = null;

export function treeSubject(slug: string | undefined): Subject | undefined {
  const all = data.subjects;
  if (!slug || !all) return undefined;
  if (memo?.from !== all) memo = { from: all, map: new Map(all.filter((s) => TREE.has(s.facet)).map((s) => [s.slug, s])) };
  return memo.map.get(slug);
}

export function bilingual(s: Subject | undefined): { en: string; he: string } | null {
  if (!s) return null;
  const en = s.label_en || s.label_he || s.slug;
  return { en, he: s.label_he || en };
}
