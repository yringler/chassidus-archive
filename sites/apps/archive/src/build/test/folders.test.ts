import { describe, expect, it } from 'vitest';
import { missingFolders, planFolders } from '../folders';

describe('planFolders', () => {
  it('sends a piece folder to its owner work page, a section folder to its work', () => {
    const paths = [
      '/seforim/w/likkutei_sichos',
      '/seforim/p/likkutei_sichos/0/v10_bereishis_2',
      '/seforim/p/likkutei_sichos/0/v10_toldos_2',
      '/seforim/w/tanya',
      '/seforim/s/tanya/likkutei_amarim',
      '/seforim/s/tanya/igeres_hakodesh',
    ];
    const plan = new Map(planFolders(paths, missingFolders(paths)).map((f) => [f.path, f.to]));
    expect(plan.get('/seforim/p/likkutei_sichos/0')).toBe('/seforim/w/likkutei_sichos');
    expect(plan.get('/seforim/p/likkutei_sichos')).toBe('/seforim/w/likkutei_sichos');
    expect(plan.get('/seforim/s/tanya')).toBe('/seforim/w/tanya');
  });
});
