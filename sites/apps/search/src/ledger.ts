/**
 * What the written answers have cost, and who asked. One object for everybody, so that two questions at once can't both
 * take the last of the money: the most an answer can cost is booked before the model is called, and corrected to what it
 * did cost afterwards. An answer whose end is not known stays booked in full.
 *
 * Money is in millionths of a dollar. Days and months are UTC.
 */
export interface Sql {
  exec(query: string, ...args: (string | number | null)[]): Iterable<Record<string, unknown>>;
}
export interface Limits {
  /** Everyone together. */
  month: number;
  day: number;
  /** Answers a person can have. */
  userDay: number;
  userMonth: number;
}
/** Why no answer can be written now: everyone's money for the month or the day, or this person's answers. */
export type Refusal = 'month' | 'day' | 'user_month' | 'user_day';
export interface Left {
  day: number;
  month: number;
}
export type Reserved = { ok: true; use: number; left: Left } | { ok: false; why: Refusal };

const DAY = 86_400_000;
/** How long an answer is kept for the next one who asks the same. */
const KEEP_ANSWER = 30 * DAY;
/** How long an answer is kept that somebody reported. */
const KEEP_REPORT = 90 * DAY;
/** How long it is kept who asked. */
const KEEP_USER = 62 * DAY;
const day = (at: number): string => new Date(at).toISOString().slice(0, 10);

export class Ledger {
  readonly #sql: Sql;

  constructor(sql: Sql) {
    this.#sql = sql;
    sql.exec('CREATE TABLE IF NOT EXISTS uses (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, user TEXT, cost INTEGER NOT NULL, settled INTEGER NOT NULL DEFAULT 0)');
    sql.exec('CREATE INDEX IF NOT EXISTS uses_day ON uses (day)');
    sql.exec('CREATE TABLE IF NOT EXISTS answers (key TEXT PRIMARY KEY, at INTEGER NOT NULL, body TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS reports (key TEXT PRIMARY KEY, at INTEGER NOT NULL, question TEXT NOT NULL, body TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS tally (what TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (what, day))');
  }

  /** Counts one more of something that everyone together may have `most` of in a day; false when they have had them. */
  take(what: string, now: number, most: number): boolean {
    if (most < 1) return false;
    return [...this.#sql.exec('INSERT INTO tally (what, day, n) VALUES (?1, ?2, 1) ON CONFLICT (what, day) DO UPDATE SET n = n + 1 WHERE n < ?3 RETURNING n', what, day(now), most)].length > 0;
  }

  #sum(now: number, user: string | null): { month: number; day: number; userMonth: number; userDay: number } {
    const today = day(now);
    const [r] = [...this.#sql.exec(
      `SELECT coalesce(sum(cost), 0) AS month, coalesce(sum(CASE WHEN day = ?1 THEN cost END), 0) AS day,
        count(CASE WHEN user = ?2 THEN 1 END) AS userMonth, count(CASE WHEN user = ?2 AND day = ?1 THEN 1 END) AS userDay
        FROM uses WHERE day >= ?3`, today, user, `${today.slice(0, 7)}-01`)];
    const n = (k: string): number => Number(r?.[k] ?? 0);
    return { month: n('month'), day: n('day'), userMonth: n('userMonth'), userDay: n('userDay') };
  }

  /** Why the next answer, costing at most `most`, can't be written; null when it can. */
  status(now: number, limits: Limits, user: string | null, most: number): { why: Refusal | null; left: Left } {
    const s = this.#sum(now, user);
    const why = s.month + most > limits.month ? 'month'
      : s.day + most > limits.day ? 'day'
      : user !== null && s.userMonth >= limits.userMonth ? 'user_month'
      : user !== null && s.userDay >= limits.userDay ? 'user_day' : null;
    const month = Math.max(0, limits.userMonth - s.userMonth);
    return { why, left: { month, day: Math.min(month, Math.max(0, limits.userDay - s.userDay)) } };
  }

  reserve(now: number, limits: Limits, user: string, most: number): Reserved {
    const { why, left } = this.status(now, limits, user, most);
    if (why) return { ok: false, why };
    const [r] = [...this.#sql.exec('INSERT INTO uses (day, user, cost) VALUES (?, ?, ?) RETURNING id', day(now), user, Math.ceil(most))];
    return { ok: true, use: Number(r!['id']), left: { day: left.day - 1, month: left.month - 1 } };
  }

  /** What the answer did cost. */
  settle(use: number, cost: number): void {
    this.#sql.exec('UPDATE uses SET cost = ?, settled = 1 WHERE id = ?', Math.ceil(cost), use);
  }

  /** The model was not called, or said no before it began: nothing was spent. */
  release(use: number): void {
    this.#sql.exec('DELETE FROM uses WHERE id = ? AND settled = 0', use);
  }

  answer(key: string, now: number): string | null {
    const [r] = [...this.#sql.exec('SELECT body FROM answers WHERE key = ? AND at > ?', key, now - KEEP_ANSWER)];
    return typeof r?.['body'] === 'string' ? r['body'] : null;
  }

  keep(key: string, now: number, body: string): void {
    this.#sql.exec('INSERT OR REPLACE INTO answers (key, at, body) VALUES (?, ?, ?)', key, now, body);
  }

  /** Somebody reported an answer: it is put aside to be read, and nobody is given it again. The answer, or null when it is not here. */
  report(key: string, now: number, question: string): string | null {
    const body = this.answer(key, now);
    if (body === null) return null;
    this.#sql.exec('INSERT OR REPLACE INTO reports (key, at, question, body) VALUES (?, ?, ?, ?)', key, now, question, body);
    this.#sql.exec('DELETE FROM answers WHERE key = ?', key);
    return body;
  }

  /** People whose account is gone: what they cost stays in the sums, without them. */
  forget(users: readonly string[]): void {
    for (const u of users) this.#sql.exec('UPDATE uses SET user = NULL WHERE user = ?', u);
  }

  /** Once a day: old answers and reports go, and who asked long ago. */
  tidy(now: number): void {
    this.#sql.exec('DELETE FROM answers WHERE at <= ?', now - KEEP_ANSWER);
    this.#sql.exec('DELETE FROM reports WHERE at <= ?', now - KEEP_REPORT);
    this.#sql.exec('UPDATE uses SET user = NULL WHERE user IS NOT NULL AND day < ?', day(now - KEEP_USER));
    this.#sql.exec('DELETE FROM tally WHERE day < ?', day(now - KEEP_USER));
  }
}
