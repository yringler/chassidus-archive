import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { Ledger, type Limits, type Sql } from '../src/ledger';

const L: Limits = { month: 9_000_000, day: 1_000_000, userDay: 5, userMonth: 30 };
const T = Date.parse('2027-01-15T12:00:00Z');
const DAY = 86_400_000;
const ONE = 40_000;

function sql(): Sql {
  const db = new DatabaseSync(':memory:');
  return { exec: (q, ...a) => db.prepare(q).all(...(a as SQLInputValue[])) };
}
let l: Ledger;
beforeEach(() => (l = new Ledger(sql())));

/** Books and settles `n` answers. */
const spend = (n: number, at: number, user: string, cost: number): void => {
  for (let k = 0; k < n; k++) {
    const r = l.reserve(at, { ...L, day: Infinity, userDay: 1e6, userMonth: 1e6 }, user, cost);
    if (!r.ok) throw new Error(r.why);
    l.settle(r.use, cost);
  }
};

describe('ledger', () => {
  it('counts down what a person has left, and stops at the day and at the month', () => {
    expect(l.status(T, L, 'a', ONE)).toEqual({ why: null, left: { day: 5, month: 30 } });
    expect(l.reserve(T, L, 'a', ONE)).toMatchObject({ ok: true, left: { day: 4, month: 29 } });
    for (let k = 0; k < 4; k++) l.reserve(T, L, 'a', ONE);
    expect(l.reserve(T, L, 'a', ONE)).toEqual({ ok: false, why: 'user_day' });
    expect(l.reserve(T, L, 'b', ONE).ok).toBe(true);
    expect(l.reserve(T + DAY, L, 'a', ONE).ok).toBe(true);
    spend(24, T + 2 * DAY, 'a', 1);
    expect(l.reserve(T + 3 * DAY, L, 'a', ONE)).toEqual({ ok: false, why: 'user_month' });
  });

  it('never books past the money of the day or the month, counting what is still under way', () => {
    spend(24, T, 'x', ONE);
    expect(l.reserve(T, L, 'a', ONE).ok).toBe(true); // the day's $1 to the cent
    expect(l.reserve(T, L, 'b', ONE)).toEqual({ ok: false, why: 'day' });
    spend(8, T + DAY, 'x', 1_000_000);
    expect(l.reserve(T + 2 * DAY, L, 'a', ONE)).toEqual({ ok: false, why: 'month' });
    expect(l.reserve(Date.parse('2027-02-01T00:00:00Z'), L, 'a', ONE).ok).toBe(true);
  });

  it('corrects to what an answer did cost, gives back what was not spent, and keeps what is not known', () => {
    const day = { ...L, day: 100_000, userDay: 99 };
    const a = l.reserve(T, day, 'a', 90_000);
    expect(l.reserve(T, day, 'a', 90_000)).toEqual({ ok: false, why: 'day' });
    if (a.ok) l.settle(a.use, 5000);
    const b = l.reserve(T, day, 'a', 90_000);
    expect(b.ok).toBe(true);
    if (b.ok) l.release(b.use);
    expect(l.status(T, day, 'a', 0).left.month).toBe(29);
    if (a.ok) l.release(a.use); // settled: stays
    expect(l.reserve(T, day, 'a', 90_000).ok).toBe(true);
    expect(l.reserve(T, day, 'a', 90_000).ok).toBe(false);
  });

  it('a limit of nothing lets nothing through', () => {
    expect(l.reserve(T, { ...L, month: 0 }, 'a', ONE)).toEqual({ ok: false, why: 'month' });
  });

  it('forgets a person and keeps the cost', () => {
    spend(3, T, 'a', 3_000_000);
    l.forget(['a']);
    expect(l.status(T, L, 'a', ONE)).toEqual({ why: 'month', left: { day: 5, month: 30 } });
  });

  it('gives a reported answer to nobody else, and keeps it 90 days to be read', () => {
    const db = sql();
    l = new Ledger(db);
    l.keep('k', T, 'body');
    expect(l.report('other', T, 'q')).toBeNull();
    expect(l.report('k', T, 'q')).toEqual(expect.any(String));
    expect(l.answer('k', T)).toBeNull();
    const kept = () => [...db.exec('SELECT question, body FROM reports')].map((r) => ({ ...r }));
    l.tidy(T + 89 * DAY);
    expect(kept()).toEqual([{ question: 'q', body: 'body' }]);
    l.tidy(T + 90 * DAY);
    expect(kept()).toEqual([]);
  });

  it('keeps an answer 30 days', () => {
    l.keep('k', T, 'x');
    expect(l.answer('k', T + 29 * DAY)).toBe('x');
    expect(l.answer('k', T + 31 * DAY)).toBeNull();
    l.tidy(T + 31 * DAY);
    expect(l.answer('k', T)).toBeNull();
  });

  it('lets so many of a thing through in a day, for everyone together', () => {
    expect([1, 2, 3].map(() => l.take('mcp', T, 2))).toEqual([true, true, false]);
    expect(l.take('other', T, 2)).toBe(true);
    expect(l.take('mcp', T + DAY, 2)).toBe(true);
    expect(l.take('mcp', T, 0)).toBe(false);
  });
});
