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
/** An answer a person asked for, theirs until its time is up or they delete it. */
export interface Saved {
  id: number;
  /** What to report it by. */
  key: string;
  at: number;
  question: string;
  body: string;
  reported: boolean;
  /** What its public page is known by; null while it is theirs alone. */
  slug: string | null;
}
/** What anybody with the link can read. */
export interface Shared {
  at: number;
  question: string;
  body: string;
}
export type Reserved = { ok: true; use: number; left: Left } | { ok: false; why: Refusal };

const DAY = 86_400_000;
/** How long an answer is kept for the next one who asks the same, counted from the last time somebody did. */
const KEEP_ANSWER = 30 * DAY;
/** How long a person can come back to an answer, counted from when they asked. */
export const KEEP_SAVED = 30 * DAY;
/** The most answers a person has saved: far more than they can have written in that time. */
export const MOST_SAVED = 100;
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
    // `same`: the question in the form that is alike for all ways to write it, so that asking again doesn't list it twice.
    sql.exec('CREATE TABLE IF NOT EXISTS saved (id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT NOT NULL, same TEXT NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL, question TEXT NOT NULL, body TEXT NOT NULL, reported INTEGER NOT NULL DEFAULT 0, UNIQUE (user, same))');
    // Of the ones that are public. The table is older than the column.
    if (![...sql.exec('PRAGMA table_info(saved)')].some((c) => c['name'] === 'slug')) sql.exec('ALTER TABLE saved ADD COLUMN slug TEXT');
    sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS saved_slug ON saved (slug)');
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

  /** Somebody asks what was asked before: the answer, whose time starts again. */
  answer(key: string, now: number): string | null {
    const [r] = [...this.#sql.exec('UPDATE answers SET at = ?2 WHERE key = ?1 AND at > ?3 RETURNING body', key, now, now - KEEP_ANSWER)];
    return typeof r?.['body'] === 'string' ? r['body'] : null;
  }

  keep(key: string, now: number, body: string): void {
    this.#sql.exec('INSERT OR REPLACE INTO answers (key, at, body) VALUES (?, ?, ?)', key, now, body);
  }

  /**
   * Somebody reported an answer: it is put aside to be read, and nobody is given it again. Whoever saved it keeps their
   * copy, and the one who reported it has it marked, and no longer public. The answer, or null when it is not here or was reported before.
   */
  report(key: string, now: number, question: string, user: string): string | null {
    const [own] = [...this.#sql.exec('UPDATE saved SET reported = 1, slug = NULL WHERE user = ? AND key = ? AND (at > ? OR slug IS NOT NULL) RETURNING body', user, key, now - KEEP_SAVED)];
    const [shared] = [...this.#sql.exec('SELECT body FROM answers WHERE key = ?', key)];
    // Their own copy first: since they got it, another may have been written under the same key.
    const body = own?.['body'] ?? shared?.['body'];
    if (typeof body !== 'string') return null;
    this.#sql.exec('DELETE FROM answers WHERE key = ? AND body = ?', key, body);
    if ([...this.#sql.exec('SELECT 1 FROM reports WHERE key = ? AND body = ?', key, body)].length) return null;
    this.#sql.exec('INSERT OR REPLACE INTO reports (key, at, question, body) VALUES (?, ?, ?, ?)', key, now, question, body);
    return body;
  }

  /** Keeps an answer for the one who asked, in place of what they had for the same question. Its id. */
  save(user: string, same: string, key: string, now: number, question: string, body: string): number {
    this.#sql.exec('DELETE FROM saved WHERE user = ? AND same = ?', user, same);
    const [r] = [...this.#sql.exec('INSERT INTO saved (user, same, key, at, question, body) VALUES (?, ?, ?, ?, ?, ?) RETURNING id', user, same, key, now, question, body)];
    this.#sql.exec('DELETE FROM saved WHERE user = ?1 AND slug IS NULL AND id NOT IN (SELECT id FROM saved WHERE user = ?1 AND slug IS NULL ORDER BY id DESC LIMIT ?2)', user, MOST_SAVED);
    return Number(r!['id']);
  }

  /** A person's answers, the last asked first. A public one is there as long as it is public, or they couldn't take it down. */
  saved(user: string, now: number): Saved[] {
    return [...this.#sql.exec('SELECT id, key, at, question, body, reported, slug FROM saved WHERE user = ? AND (at > ? OR slug IS NOT NULL) ORDER BY id DESC', user, now - KEEP_SAVED)]
      .map((r) => ({ id: Number(r['id']), key: String(r['key']), at: Number(r['at']), question: String(r['question']), body: String(r['body']), reported: r['reported'] === 1, slug: typeof r['slug'] === 'string' ? r['slug'] : null }));
  }

  /**
   * Makes a person's answer public under `slug`, until they take it down, delete it or close their account. The slug it
   * has, which is the old one when it was public already; null when there is no such answer, or they reported it.
   */
  share(user: string, id: number, now: number, slug: string): string | null {
    const [r] = [...this.#sql.exec('UPDATE saved SET slug = coalesce(slug, ?) WHERE user = ? AND id = ? AND reported = 0 AND (at > ? OR slug IS NOT NULL) RETURNING slug', slug, user, id, now - KEEP_SAVED)];
    return typeof r?.['slug'] === 'string' ? r['slug'] : null;
  }

  unshare(user: string, id: number): void {
    this.#sql.exec('UPDATE saved SET slug = NULL WHERE user = ? AND id = ?', user, id);
  }

  shared(slug: string): Shared | null {
    const [r] = [...this.#sql.exec('SELECT at, question, body FROM saved WHERE slug = ?', slug)];
    return r ? { at: Number(r['at']), question: String(r['question']), body: String(r['body']) } : null;
  }

  /** The public pages that have the answer of this key, whoever made them. */
  slugs(key: string): string[] {
    return [...this.#sql.exec('SELECT slug FROM saved WHERE key = ? AND slug IS NOT NULL', key)].map((r) => String(r['slug']));
  }

  /** Somebody with the link reported a public answer. It stays: anyone can press the button. Null when it is not here or was reported before. */
  reportShared(slug: string, now: number): Shared | null {
    const s = this.shared(slug);
    if (!s || [...this.#sql.exec('SELECT 1 FROM reports WHERE key = ?', `public:${slug}`)].length) return null;
    this.#sql.exec('INSERT INTO reports (key, at, question, body) VALUES (?, ?, ?, ?)', `public:${slug}`, now, s.question, s.body);
    return s;
  }

  /** Deletes one of a person's answers, or all of them. */
  drop(user: string, id: number | null): void {
    if (id === null) this.#sql.exec('DELETE FROM saved WHERE user = ?', user);
    else this.#sql.exec('DELETE FROM saved WHERE user = ? AND id = ?', user, id);
  }

  /** People whose account is gone: what they saved goes, and what they cost stays in the sums, without them. */
  forget(users: readonly string[]): void {
    for (const u of users) {
      this.#sql.exec('UPDATE uses SET user = NULL WHERE user = ?', u);
      this.#sql.exec('DELETE FROM saved WHERE user = ?', u);
    }
  }

  /** Every hour: old answers and reports go, and who asked long ago. */
  tidy(now: number): void {
    this.#sql.exec('DELETE FROM answers WHERE at <= ?', now - KEEP_ANSWER);
    this.#sql.exec('DELETE FROM saved WHERE at <= ? AND slug IS NULL', now - KEEP_SAVED);
    this.#sql.exec('DELETE FROM reports WHERE at <= ?', now - KEEP_REPORT);
    this.#sql.exec('UPDATE uses SET user = NULL WHERE user IS NOT NULL AND day < ?', day(now - KEEP_USER));
    this.#sql.exec('DELETE FROM tally WHERE day < ?', day(now - KEEP_USER));
  }
}
