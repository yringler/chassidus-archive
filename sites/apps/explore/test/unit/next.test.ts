import { describe, expect, it } from 'vitest';
import { nextAfter } from '../../src/lib/next';
import { ctx, ord } from './fixture';

describe('nextAfter (class → series → section) on the fixture', () => {
  it('follows class order, not ordinal order (otzer class 1003412)', () => {
    // class order: 1003412, 1003415, 1003413, …
    expect(nextAfter(ctx, ord('1003412'))).toEqual({ o: ord('1003415'), why: 'class' });
    expect(nextAfter(ctx, ord('1003415'))).toEqual({ o: ord('1003413'), why: 'class' });
  });
  it('ends with the class and its series (the last part has no next part)', () => {
    expect(nextAfter(ctx, ord('1003421'))).toBeNull();
  });
  it('a class part goes to the next class part (HM class 1001604)', () => {
    const o = ctx.unit(1001604)!.r[0]!;
    expect(nextAfter(ctx, o)).toEqual({ o: ctx.unit(1001604)!.r[1], why: 'class' });
  });
  it('a series without a class goes by series order (series 722)', () => {
    const s = ctx.series('722')!;
    expect(ctx.index.u[s.r[0]!]).toBeNull();
    expect(nextAfter(ctx, s.r[0]!)).toEqual({ o: s.r[1], why: 'series' });
  });
  it('with no class or series, goes to the next section by the same speaker', () => {
    const o = ord('5');
    expect(ctx.index.u[o]).toBeNull();
    expect(ctx.index.se[o]).toBeNull();
    const step = nextAfter(ctx, o);
    expect(step?.why).toBe('section');
    expect(ctx.index.sp[step!.o]).toBe(ctx.index.sp[o]);
    expect(step!.o).not.toBe(o);
  });
  it('never returns the recording itself', () => {
    for (let o = 0; o < ctx.index.n; o++) expect(nextAfter(ctx, o)?.o).not.toBe(o);
  });
});
