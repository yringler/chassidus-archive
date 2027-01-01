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

  it('has no limit for the day when the day has as much as the month: all of it can go in one, and then the month is over', () => {
    const open = { ...L, month: 100_000_000, day: 100_000_000 };
    for (let k = 0; k < 99; k++) expect(l.reserve(T, open, `u${k}`, 1_000_000).ok).toBe(true);
    expect(l.status(T, open, null, 1_000_000).why).toBeNull();
    expect(l.reserve(T, open, 'a', 1_000_000).ok).toBe(true);
    expect(l.reserve(T, open, 'b', 1)).toEqual({ ok: false, why: 'month' });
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
    expect(l.report('other', T, 'q', 'a')).toBeNull();
    expect(l.report('k', T, 'q', 'a')).toBe('body');
    expect(l.answer('k', T)).toBeNull();
    const kept = () => [...db.exec('SELECT question, body FROM reports')].map((r) => ({ ...r }));
    l.tidy(T + 89 * DAY);
    expect(kept()).toEqual([{ question: 'q', body: 'body' }]);
    l.tidy(T + 90 * DAY);
    expect(kept()).toEqual([]);
  });

  it('keeps an answer 30 days from the last time it was given', () => {
    l.keep('k', T, 'x');
    l.keep('unasked', T, 'y');
    expect(l.answer('k', T + 29 * DAY)).toBe('x');
    l.tidy(T + 31 * DAY);
    expect(l.answer('k', T + 58 * DAY)).toBe('x');
    expect(l.answer('unasked', T)).toBeNull();
    expect(l.answer('k', T + 89 * DAY)).toBeNull();
  });

  describe('what a person saved', () => {
    const list = (user: string, at = T): string[] => l.saved(user, at).map((s) => s.question);
    const save = (user: string, q: string, at = T, body = `about ${q}`): number => l.save(user, q.toLowerCase(), `key ${q}`, at, q, body);

    it('is theirs, the last asked first, and once for a question however often it was asked', () => {
      save('a', 'Joy');
      save('a', 'Fear');
      save('b', 'Other');
      save('a', 'joy', T + DAY, 'new');
      expect(list('a')).toEqual(['joy', 'Fear']);
      expect(l.saved('a', T)[0]).toMatchObject({ key: 'key joy', at: T + DAY, body: 'new', reported: false });
      expect(list('c')).toEqual([]);
    });

    it('lasts 30 days from when they asked, whatever becomes of the shared answer', () => {
      save('a', 'Joy');
      expect(list('a', T + 30 * DAY - 1)).toEqual(['Joy']);
      expect(list('a', T + 30 * DAY)).toEqual([]);
      l.tidy(T + 30 * DAY);
      expect(list('a')).toEqual([]);
    });

    it('is deleted by them alone, one or all, and with their account', () => {
      const joy = save('a', 'Joy');
      save('a', 'Fear');
      save('b', 'Other');
      l.drop('b', joy);
      expect(list('a')).toEqual(['Fear', 'Joy']);
      l.drop('a', joy);
      expect(list('a')).toEqual(['Fear']);
      l.drop('a', null);
      expect([list('a'), list('b')]).toEqual([[], ['Other']]);
      l.forget(['b']);
      expect(list('b')).toEqual([]);
    });

    it('stays when it is reported, and is marked for the one who did', () => {
      l.keep('key Joy', T, 'about Joy');
      save('a', 'Joy');
      save('b', 'Joy');
      expect(l.report('key Joy', T, 'Joy', 'a')).toBe('about Joy');
      expect(['a', 'b'].map((u) => l.saved(u, T).map((s) => s.reported))).toEqual([[true], [false]]);
      // Another has been written since. The old one, reported again, is known already and leaves it alone.
      l.keep('key Joy', T, 'better');
      expect(l.report('key Joy', T, 'Joy', 'b')).toBeNull();
      expect(l.answer('key Joy', T)).toBe('better');
    });

    it('can be reported when the shared answer is gone', () => {
      save('a', 'Joy');
      expect(l.report('key Joy', T, 'Joy', 'a')).toBe('about Joy');
    });

    it('is the latest hundred at most', () => {
      for (let k = 0; k < 103; k++) save('a', `q${k}`);
      expect(list('a')).toHaveLength(100);
      expect(list('a')[99]).toBe('q3');
    });
  });

  describe('what is public', () => {
    const save = (user: string, q: string, at = T): number => l.save(user, q, `key ${q}`, at, q, `about ${q}`);

    it('stays past the 30 days and the hundred, for all to read, until it is taken down', () => {
      const id = save('a', 'joy');
      expect(l.share('b', id, T, 's1')).toBeNull();
      expect(l.share('a', id, T, 's1')).toBe('s1');
      expect(l.share('a', id, T, 's2')).toBe('s1');
      for (let k = 0; k < 103; k++) save('a', `q${k}`);
      l.tidy(T + 400 * DAY);
      expect(l.shared('s1')).toEqual({ at: T, question: 'joy', body: 'about joy' });
      expect(l.saved('a', T + 400 * DAY)).toMatchObject([{ id, slug: 's1' }]);
      l.unshare('b', id);
      expect(l.shared('s1')).not.toBeNull();
      l.unshare('a', id);
      expect(l.shared('s1')).toBeNull();
      expect(l.share('a', id, T + 400 * DAY, 's3')).toBeNull();
    });

    it('goes with the question, with the account, and with a report by whoever made it', () => {
      const ids = ['a', 'b', 'c', 'd'].map((u) => save(u, 'joy'));
      ['a', 'b', 'c', 'd'].forEach((u, k) => l.share(u, ids[k]!, T, `s${u}`));
      expect(l.slugs('key joy')).toEqual(['sa', 'sb', 'sc', 'sd']);
      l.drop('a', ids[0]!);
      l.forget(['b']);
      l.report('key joy', T + 40 * DAY, 'joy', 'c');
      expect(l.slugs('key joy')).toEqual(['sd']);
      expect(l.share('c', ids[2]!, T, 'x')).toBeNull();
    });

    it('is reported once, and stays', () => {
      l.share('a', save('a', 'joy'), T, 's1');
      expect(l.reportShared('s1', T)).toMatchObject({ question: 'joy' });
      expect(l.reportShared('s1', T)).toBeNull();
      expect(l.reportShared('no', T)).toBeNull();
      expect(l.shared('s1')).not.toBeNull();
    });

    it('can be made of what was saved before there was such a thing', () => {
      const db = sql();
      [...db.exec('CREATE TABLE saved (id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT NOT NULL, same TEXT NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL, question TEXT NOT NULL, body TEXT NOT NULL, reported INTEGER NOT NULL DEFAULT 0, UNIQUE (user, same))')];
      [...db.exec("INSERT INTO saved (user, same, key, at, question, body) VALUES ('a', 'joy', 'k', ?, 'joy', 'x')", T)];
      l = new Ledger(db);
      expect(l.share('a', 1, T, 's1')).toBe('s1');
      expect(new Ledger(db).shared('s1')).not.toBeNull();
    });
  });

  it('lets so many of a thing through in a day, for everyone together', () => {
    expect([1, 2, 3].map(() => l.take('mcp', T, 2))).toEqual([true, true, false]);
    expect(l.take('other', T, 2)).toBe(true);
    expect(l.take('mcp', T + DAY, 2)).toBe(true);
    expect(l.take('mcp', T, 0)).toBe(false);
  });
});
