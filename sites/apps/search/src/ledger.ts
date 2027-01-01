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
/** A topic somebody has playlists on. */
export interface Topic {
  id: number;
  topic: string;
  /** The languages of the classes, with commas between. */
  langs: string;
  /** What its parts are known by among the answers (`answer`). */
  pool: string;
  /** How many more playlists there are in them; null when it isn't known (they are looked up when another is asked for). */
  more: number | null;
  /** The parts that were given, also in playlists that were deleted since. */
  given: string[];
}
export interface Playlist {
  id: number;
  topic: number;
  /** The first on its topic is 1. */
  n: number;
  at: number;
  langs: string;
  body: string;
  slug: string | null;
}
/** What anybody with the link can hear. */
export interface SharedPlaylist {
  at: number;
  topic: string;
  langs: string;
  pool: string;
  n: number;
  body: string;
}
/** What is paid for: each has its own count for a person, and the money is one. */
export type What = 'answer' | 'playlist' | 'goal';
export type Reserved = { ok: true; use: number; left: Left } | { ok: false; why: Refusal };

const DAY = 86_400_000;
/** How long an answer is kept for the next one who asks the same, counted from the last time somebody did. */
const KEEP_ANSWER = 30 * DAY;
/** How long a person can come back to an answer, counted from when they asked. */
export const KEEP_SAVED = 30 * DAY;
/** The most answers a person has saved: far more than they can have written in that time. */
export const MOST_SAVED = 100;
/** The most playlists a person has; the oldest that are not public go. */
export const MOST_PLAYLISTS = 200;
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
    this.#column('uses', 'what', "TEXT NOT NULL DEFAULT 'answer'");
    sql.exec('CREATE TABLE IF NOT EXISTS answers (key TEXT PRIMARY KEY, at INTEGER NOT NULL, body TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS reports (key TEXT PRIMARY KEY, at INTEGER NOT NULL, question TEXT NOT NULL, body TEXT NOT NULL)');
    // `same`: the question in the form that is alike for all ways to write it, so that asking again doesn't list it twice.
    sql.exec('CREATE TABLE IF NOT EXISTS saved (id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT NOT NULL, same TEXT NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL, question TEXT NOT NULL, body TEXT NOT NULL, reported INTEGER NOT NULL DEFAULT 0, UNIQUE (user, same))');
    // Of the ones that are public. The table is older than the column.
    this.#column('saved', 'slug', 'TEXT');
    sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS saved_slug ON saved (slug)');
    sql.exec('CREATE TABLE IF NOT EXISTS tally (what TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (what, day))');
    sql.exec('CREATE TABLE IF NOT EXISTS topics (id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT NOT NULL, same TEXT NOT NULL, topic TEXT NOT NULL, langs TEXT NOT NULL, pool TEXT NOT NULL, more INTEGER, given TEXT NOT NULL, UNIQUE (user, same))');
    sql.exec('CREATE TABLE IF NOT EXISTS playlists (id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT NOT NULL, topic INTEGER NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL, langs TEXT NOT NULL, body TEXT NOT NULL, slug TEXT UNIQUE, barred INTEGER NOT NULL DEFAULT 0)');
    sql.exec('CREATE INDEX IF NOT EXISTS playlists_user ON playlists (user)');
  }

  #column(table: string, name: string, is: string): void {
    if (![...this.#sql.exec(`PRAGMA table_info(${table})`)].some((c) => c['name'] === name)) this.#sql.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${is}`);
  }

  /** Counts one more of something that everyone together may have `most` of in a day; false when they have had them. */
  take(what: string, now: number, most: number): boolean {
    if (most < 1) return false;
    return [...this.#sql.exec('INSERT INTO tally (what, day, n) VALUES (?1, ?2, 1) ON CONFLICT (what, day) DO UPDATE SET n = n + 1 WHERE n < ?3 RETURNING n', what, day(now), most)].length > 0;
  }

  #sum(now: number, user: string | null, what: What): { month: number; day: number; userMonth: number; userDay: number } {
    const today = day(now);
    const [r] = [...this.#sql.exec(
      `SELECT coalesce(sum(cost), 0) AS month, coalesce(sum(CASE WHEN day = ?1 THEN cost END), 0) AS day,
        count(CASE WHEN user = ?2 AND what = ?4 THEN 1 END) AS userMonth, count(CASE WHEN user = ?2 AND what = ?4 AND day = ?1 THEN 1 END) AS userDay
        FROM uses WHERE day >= ?3`, today, user, `${today.slice(0, 7)}-01`, what)];
    const n = (k: string): number => Number(r?.[k] ?? 0);
    return { month: n('month'), day: n('day'), userMonth: n('userMonth'), userDay: n('userDay') };
  }

  /** Why the next answer, costing at most `most`, can't be written; null when it can. */
  status(now: number, limits: Limits, user: string | null, most: number, what: What = 'answer'): { why: Refusal | null; left: Left } {
    const s = this.#sum(now, user, what);
    const why = s.month + most > limits.month ? 'month'
      : s.day + most > limits.day ? 'day'
      : user !== null && s.userMonth >= limits.userMonth ? 'user_month'
      : user !== null && s.userDay >= limits.userDay ? 'user_day' : null;
    const month = Math.max(0, limits.userMonth - s.userMonth);
    return { why, left: { month, day: Math.min(month, Math.max(0, limits.userDay - s.userDay)) } };
  }

  reserve(now: number, limits: Limits, user: string, most: number, what: What = 'answer'): Reserved {
    const { why, left } = this.status(now, limits, user, most, what);
    if (why) return { ok: false, why };
    const [r] = [...this.#sql.exec('INSERT INTO uses (day, user, cost, what) VALUES (?, ?, ?, ?) RETURNING id', day(now), user, Math.ceil(most), what)];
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

  topic(user: string, same: string): Topic | null {
    return this.#topics('user = ? AND same = ?', user, same)[0] ?? null;
  }
  #topics(where: string, ...args: (string | number)[]): Topic[] {
    return [...this.#sql.exec(`SELECT id, topic, langs, pool, more, given FROM topics WHERE ${where}`, ...args)].map((r) => ({
      id: Number(r['id']), topic: String(r['topic']), langs: String(r['langs']), pool: String(r['pool']), more: r['more'] === null ? null : Number(r['more']), given: JSON.parse(String(r['given'])) as string[],
    }));
  }

  /**
   * Gives a person a playlist on a topic, `given` being the parts in it. `more` is what is left after it. With no `body`
   * only the topic is brought up to date: there was nothing for another one. The playlist's id, or null.
   */
  give(user: string, same: string, now: number, t: Pick<Topic, 'topic' | 'langs' | 'pool' | 'more' | 'given'>, body: string | null): number | null {
    const had = this.topic(user, same);
    const given = JSON.stringify([...new Set([...(had?.given ?? []), ...t.given])]);
    if (!had && body === null) return null;
    this.#sql.exec(
      `INSERT INTO topics (user, same, topic, langs, pool, more, given) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (user, same) DO UPDATE SET langs = excluded.langs, pool = excluded.pool, more = excluded.more, given = excluded.given`,
      user, same, t.topic, t.langs, t.pool, t.more, given);
    if (body === null) return null;
    const { id } = this.topic(user, same)!;
    // The same one again, from a link that was opened twice.
    const [twin] = [...this.#sql.exec('SELECT id FROM playlists WHERE user = ? AND topic = ? AND body = ?', user, id, body)];
    if (twin) return Number(twin['id']);
    const [r] = [...this.#sql.exec('INSERT INTO playlists (user, topic, n, at, langs, body) VALUES (?1, ?2, (SELECT coalesce(max(n), 0) + 1 FROM playlists WHERE topic = ?2), ?3, ?4, ?5) RETURNING id', user, id, now, t.langs, body)];
    this.#sql.exec('DELETE FROM playlists WHERE user = ?1 AND slug IS NULL AND id NOT IN (SELECT id FROM playlists WHERE user = ?1 AND slug IS NULL ORDER BY id DESC LIMIT ?2)', user, MOST_PLAYLISTS);
    this.#empty(user);
    return Number(r!['id']);
  }

  /** A topic with no playlist left is gone too, with what was given on it. */
  #empty(user: string): void {
    this.#sql.exec('DELETE FROM topics WHERE user = ?1 AND id NOT IN (SELECT topic FROM playlists WHERE user = ?1)', user);
  }

  /** A person's topics and playlists, the last made first. They stay until they are deleted. */
  playlists(user: string): { topics: Topic[]; playlists: Playlist[] } {
    return {
      topics: this.#topics('user = ?', user),
      playlists: [...this.#sql.exec('SELECT id, topic, n, at, langs, body, slug FROM playlists WHERE user = ? ORDER BY id DESC', user)].map((r) => ({
        id: Number(r['id']), topic: Number(r['topic']), n: Number(r['n']), at: Number(r['at']), langs: String(r['langs']), body: String(r['body']), slug: typeof r['slug'] === 'string' ? r['slug'] : null,
      })),
    };
  }

  /** Deletes one playlist, everything on a topic, or all of a person's. */
  dropPlaylists(user: string, what: { id: number } | { topic: number } | 'all'): void {
    if (what === 'all') this.#sql.exec('DELETE FROM playlists WHERE user = ?', user);
    else if ('id' in what) this.#sql.exec('DELETE FROM playlists WHERE user = ? AND id = ?', user, what.id);
    else this.#sql.exec('DELETE FROM playlists WHERE user = ? AND topic = ?', user, what.topic);
    this.#empty(user);
  }

  /** As `share`. `barred`: whoever runs this took it down (app.ts, the email of a report). */
  sharePlaylist(user: string, id: number, slug: string): string | null {
    const [r] = [...this.#sql.exec('UPDATE playlists SET slug = coalesce(slug, ?) WHERE user = ? AND id = ? AND barred = 0 RETURNING slug', slug, user, id)];
    return typeof r?.['slug'] === 'string' ? r['slug'] : null;
  }
  unsharePlaylist(user: string, id: number): void {
    this.#sql.exec('UPDATE playlists SET slug = NULL WHERE user = ? AND id = ?', user, id);
  }
  sharedPlaylist(slug: string): SharedPlaylist | null {
    const [r] = [...this.#sql.exec('SELECT p.at, t.topic, p.langs, t.pool, p.n, p.body FROM playlists p JOIN topics t ON t.id = p.topic WHERE p.slug = ?', slug)];
    return r ? { at: Number(r['at']), topic: String(r['topic']), langs: String(r['langs']), pool: String(r['pool']), n: Number(r['n']), body: String(r['body']) } : null;
  }

  /** As `reportShared`. */
  reportPlaylist(slug: string, now: number): SharedPlaylist | null {
    const s = this.sharedPlaylist(slug);
    if (!s || [...this.#sql.exec('SELECT 1 FROM reports WHERE key = ?', `playlist:${slug}`)].length) return null;
    this.#sql.exec('INSERT INTO reports (key, at, question, body) VALUES (?, ?, ?, ?)', `playlist:${slug}`, now, s.topic, s.body);
    return s;
  }

  /**
   * Somebody reported a playlist of their own. What was found for its topic is not given to anybody again, so that the
   * next one is chosen anew. Null when it is not here or was reported before.
   */
  reportOwn(user: string, id: number, now: number): { topic: string; body: string; slug: string | null } | null {
    const [r] = [...this.#sql.exec('SELECT t.topic, t.pool, p.body, p.slug FROM playlists p JOIN topics t ON t.id = p.topic WHERE p.user = ? AND p.id = ?', user, id)];
    if (!r || [...this.#sql.exec('SELECT 1 FROM reports WHERE key = ?', `playlist:${id}`)].length) return null;
    const own = { topic: String(r['topic']), body: String(r['body']), slug: typeof r['slug'] === 'string' ? r['slug'] : null };
    this.#sql.exec('DELETE FROM answers WHERE key = ?', String(r['pool']));
    this.#sql.exec('INSERT INTO reports (key, at, question, body) VALUES (?, ?, ?, ?)', `playlist:${id}`, now, own.topic, own.body);
    return own;
  }

  /** People whose account is gone: what they saved goes, and what they cost stays in the sums, without them. */
  forget(users: readonly string[]): void {
    for (const u of users) {
      this.#sql.exec('UPDATE uses SET user = NULL WHERE user = ?', u);
      this.#sql.exec('DELETE FROM saved WHERE user = ?', u);
      this.dropPlaylists(u, 'all');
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
