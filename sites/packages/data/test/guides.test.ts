/** Study guides as the sites read them: the published files of `../annotations/data/guides/`, with the archive's ids. */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readGuides } from '../src/guides';

const dir = resolve(import.meta.dirname, '../../../../annotations/data/guides');

describe.skipIf(!existsSync(dir))('study guides', () => {
  const none = new Map<number, string>();
  it('reads every chapter in both languages, with ids for qids', () => {
    const warnings: string[] = [];
    const g = readGuides(dir, none, () => true, warnings).find((x) => x.id === 'deitch-basi-legani-5711');
    expect(warnings).toEqual([]);
    expect(g?.chapters.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(g?.classes[0]?.id).toBe('1004111');
    expect(g?.chapters.every((c) => c.title[0] && c.title[1])).toBe(true);
  });
  it('says where the transcript lost the words', () => {
    const blocks = readGuides(dir, none, () => true, []).flatMap((g) => g.chapters.flatMap((c) => c.sections.flatMap((s) => s.blocks)));
    const lost = blocks.filter((b) => b.text === null);
    expect(lost.length).toBeGreaterThan(0);
    for (const b of lost) expect(b.title && b.audio.every((a) => a.role === 'unclear')).toBeTruthy();
  });
  it('leaves out a guide with a class the build does not have', () => {
    const warnings: string[] = [];
    expect(readGuides(dir, none, (id) => id !== '1004113', warnings).some((g) => g.id === 'deitch-basi-legani-5711')).toBe(false);
    expect(warnings[0]).toContain('rid:1004113');
  });
});
