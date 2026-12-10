import { describe, expect, it } from 'vitest';
import { brandScale, contrast } from '../brand-scale.mjs';

describe('brand scale', () => {
  it('builds a scale whose pairs all reach 4.5:1', () => {
    for (const k of ['#1f3a5f', '#0e9f6e', '#e85d04', '#b8860b']) {
      const s = brandScale(k);
      for (const p of s.pairs) expect(p.ratio, `${k} ${p.name}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('rejects a key that cannot carry text at 4.5:1', () => {
    expect(() => brandScale('#808080')).toThrow();
  });
  it('computes WCAG contrast', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
  });
});
