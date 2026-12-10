import { describe, expect, it } from 'vitest';
import { FIXTURE_DATA } from '../paths';
import { loadModel } from '../data';
import { deriveCycle } from '../derive';
import { compile, select, validateExpr } from '../select';

const model = loadModel(FIXTURE_DATA);
const env = { cycle: deriveCycle(model) };

describe('select DSL', () => {
  it('validates expressions', () => {
    expect(() => validateExpr({ has: ['work', 'work:tanya'] })).not.toThrow();
    expect(() => validateExpr({ nope: 1 })).toThrow();
    expect(() => validateExpr({ has: ['work'] })).toThrow();
  });
  it('keeps canonical hm/otzer rows unless told otherwise', () => {
    const all = select(model.rows, {}, env);
    for (const r of all) {
      expect(['hm', 'otzer']).toContain(r.src);
      expect(r.canonical).toBe(true);
    }
    const extra = select(model.rows, { extra_sources: ['gurari', 'baras'] } as never, env);
    expect(extra.length).toBeGreaterThanOrEqual(all.length);
  });
  it('combines all / any / not', () => {
    const tanya = select(model.rows, { has: ['work', 'work:tanya'] } as never, env);
    const notTanya = select(model.rows, { not: { has: ['work', 'work:tanya'] } } as never, env);
    const both = select(model.rows, { any: [{ has: ['work', 'work:tanya'] }, { not: { has: ['work', 'work:tanya'] } }] } as never, env);
    expect(tanya.length + notTanya.length).toBe(both.length);
    expect(tanya.length).toBeGreaterThan(0);
    const p = compile({ all: [{ has: ['work', 'work:tanya'] }, { not: { has: ['work', 'work:tanya'] } }] } as never, env);
    expect(model.rows.filter(p)).toHaveLength(0);
  });
});
