import { describe, expect, it } from 'vitest';
import { continueItems } from '../../src/lib/continue';
import { ctx, index, ord } from './fixture';

const c = { index, byId: (id: string) => { const o = ord(id); return o < 0 ? undefined : o; }, unit: ctx.unit, series: ctx.series };

describe('continueItems', () => {
  it('shows a started class with progress and the next unfinished part', () => {
    const done = new Set(['1003412', '1003415']);
    const items = continueItems(c, { recent: ['1003415', '1003412'], isDone: (id) => done.has(id), position: () => 0 });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'unit', id: 1003412, done: 2, total: 12, next: ord('1003413') });
  });
  it('keeps the partly heard recording as next, with its position', () => {
    const items = continueItems(c, { recent: ['1003413'], isDone: () => false, position: (id) => (id === '1003413' ? 120 : 0) });
    expect(items[0]).toMatchObject({ next: ord('1003413'), at: 120, done: 0 });
  });
  it('drops finished classes and single recordings', () => {
    const all = new Set(ctx.unit(1003412)!.r.map((o) => index.id[o]!));
    expect(continueItems(c, { recent: ['1003412', '83'], isDone: (id) => all.has(id), position: () => 0 })).toEqual([]);
  });
});
