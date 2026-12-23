import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { BasiLegani } from '@tlt/data/types';
import { chapterOf, coming } from '../../framework/shared/cycle';

const b = JSON.parse(readFileSync(new URL('../../../../unified/data/vocab/basi_legani.json', import.meta.url), 'utf8')) as BasiLegani;

describe('Basi LeGani', () => {
  it('counts the chapters round every twenty years', () => {
    expect([5711, 5730, 5731, 5787].map((y) => chapterOf(b, y))).toEqual([1, 20, 1, 17]);
  });
  it('has every maamar of the list on the chapter of its year', () => {
    for (const m of b.maamarim) {
      expect(m.chapter, String(m.year)).toBe(chapterOf(b, m.year));
      expect(m.piece).toContain(`:${m.year}:`);
    }
  });
  it('takes the next 10 Shevat, the day itself included', () => {
    const days = [{ d: '2027-01-18', hy: 5787, cal: 'cal:05-10' }, { d: '2028-02-07', hy: 5788, cal: 'cal:05-10' }];
    expect(coming(days, 'cal:05-10', '2027-01-18')?.hy).toBe(5787);
    expect(coming(days, 'cal:05-10', '2027-01-19')?.hy).toBe(5788);
    expect(coming(days, 'cal:05-10', '2029-01-01')).toBeNull();
  });
});
