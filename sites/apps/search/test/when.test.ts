import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildLuach } from '@tlt/data/luach';
import type { RecordingIndex, Subject } from '@tlt/data/types';
import { classesOn, hasSubject, makeLuach, understand, whenOf } from '../src/when';

const vocab = (f: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, `../../../../unified/data/vocab/${f}.json`), 'utf8'));
const { parshiyos } = vocab('parshiyos') as { parshiyos: { id: string; he: string; en: string }[] };
const named = [['cal:03-25', 'Chanuka', 'חנוכה'], ['cal:05-10', '10 Shvat', 'י שבט'], ['cal:05-15', 'Tu BiShvat', 'טו בשבט'], ['cal:07-15', 'Pesach', 'פסח'], ['cal:04-22', '22 Teves', 'כב טבת'], ['cal:04-24', '24 Teves', 'כד טבת'], ['cal:03-27', '27 Kislev', 'כז כסלו'], ['cal:08-18', 'Lag BaOmer', 'לג בעומר']] as const;
const subjects = [...parshiyos.map((p) => [`parsha:${p.id}`, p.en, p.he] as const), ...named].map(([sid, label_en, label_he], i) => ({ i, sid, label_en, label_he })) as unknown as Subject[];
const at = (sid: string) => subjects.find((s) => s.sid === sid)!.i;
const x = { n: 4, id: ['a', 'b', 'c', 'd'], tr: [1, 0, 1, 1], f: [[at('parsha:shemos')], [at('parsha:shemos')], [at('cal:05-10')], [at('cal:05-10')]] } as unknown as RecordingIndex;
const luach = makeLuach(buildLuach(new Set(), { parshiyos } as never, { from: '2026-12-01', years: 2 }), { roles: { 'cal:05-10': { delivered: [3], both: [] } } }, x, subjects);

const NY = { timezone: 'America/New_York', country: 'US', latitude: '40.7', longitude: '-74.0' };
const JM = { timezone: 'Asia/Jerusalem', country: 'IL', latitude: '31.8', longitude: '35.2' };
const on = (day: string, israel = false) => ({ day, israel });
const says = (q: string, day = '2026-12-31', israel = false) => understand(q, on(day, israel), luach)?.q ?? null;

describe('the day', () => {
  const day = (t: string, p = NY) => whenOf(Date.parse(t), p).day;
  it('begins at nightfall, where the question is asked', () => {
    // Sunset in New York is at 4:38 PM, and the stars are out at about 5:20.
    expect(day('2026-12-31T16:50:00-05:00')).toBe('2026-12-31');
    expect(day('2026-12-31T17:40:00-05:00')).toBe('2027-01-01');
    // In June it is 8:29 PM and about 9:20.
    expect(day('2027-06-21T21:00:00-04:00')).toBe('2027-06-21');
    expect(day('2027-06-21T21:40:00-04:00')).toBe('2027-06-22');
    expect(day('2026-12-31T00:10:00-05:00')).toBe('2026-12-31');
    expect(day('2026-12-31T17:40:00+02:00', JM)).toBe('2027-01-01');
  });
  it('is New York’s when nothing is known of the place', () => {
    expect(whenOf(Date.parse('2027-01-01T00:30:00Z'))).toEqual({ day: '2026-12-31', israel: false });
    expect(whenOf(Date.parse('2027-01-01T02:00:00Z'), { timezone: 'Nowhere/None' }).day).toBe('2027-01-01');
  });
});

describe('the parsha', () => {
  it.each([
    ["What's going on in this week's parsha?", "What's going on in Parshas Shemos?"],
    ['Whats going on in this weeks parsha', 'Whats going on in Parshas Shemos'],
    ['this week’s Torah portion and joy', 'Parshas Shemos and joy'],
    ['ideas on the weekly parshah', 'ideas on Parshas Shemos'],
    ['the parsha of the week', 'Parshas Shemos'],
    ['the parsha this week', 'Parshas Shemos'],
    ["next week's parsha", 'Parshas Vaera'],
    ['something for this Shabbos', 'something for Shabbos Parshas Shemos'],
    ['מה קורה בפרשת השבוע?', 'מה קורה בפרשת שמות?'],
    ['פרשת השבוע הבא', 'פרשת וארא'],
    ['על הפרשה של השבוע', 'על פרשת שמות'],
    ['מה ללמוד לשבת הקרובה', 'מה ללמוד לשבת פרשת שמות'],
    ['וואס שטייט אין די פרשה פון די וואך', 'וואס שטייט אין פרשת שמות'],
    ['וואס איז די וואכעדיגע סדרה', 'וואס איז פרשת שמות'],
    ['די נעקסטע פרשה', 'פרשת וארא'],
  ])('%s', (q, meant) => expect(says(q)).toBe(meant));

  it('stays the same on Shabbos, and changes on Motzei Shabbos', () => {
    expect(says("this week's parsha", '2027-01-02')).toBe('Parshas Shemos');
    expect(says("this week's parsha", '2027-01-03')).toBe('Parshas Vaera');
  });
  it('is the next one to be read when Shabbos is Yom Tov', () => {
    // Shabbos 24 April 2027 is the third day of Pesach.
    expect(says("this week's parsha", '2027-04-22')).toBe(says("this week's parsha", '2027-04-29'));
  });
  it('can be another one in Israel, and says whose it is', () => {
    const split = luach.days.findIndex((d) => d.il?.length && d.parsha.length);
    const day = new Date(Date.parse(luach.from) + split * 86_400_000).toISOString().slice(0, 10);
    const [here, there] = [false, true].map((il) => understand("this week's parsha", on(day, il), luach)!);
    expect([here!.israel, there!.israel]).toEqual([false, true]);
    expect(here!.sids).not.toEqual(there!.sids);
    expect(understand("this week's parsha", on('2026-12-31', true), luach)!.israel).toBeNull();
  });
  it('can be two', () => {
    const k = luach.days.findIndex((d) => d.parsha.length === 2);
    const day = new Date(Date.parse(luach.from) + k * 86_400_000).toISOString().slice(0, 10);
    expect(says('פרשת השבוע', day)).toMatch(/^פרשת \S+־\S+$/);
    expect(understand("this week's parsha", on(day), luach)!.sids).toHaveLength(2);
  });
});

describe('the days', () => {
  it.each([
    ['What is the upcoming holiday about?', '2026-12-31', 'What is Tu BiShvat about?'],
    ['the next Yom Tov', '2027-04-23', 'Lag BaOmer'],
    ['the current holiday', '2027-04-23', 'Pesach'],
    ['this holiday', '2026-12-07', 'Chanuka'],
    ['the next chassidic date', '2026-12-31', '24 Teves'],
    ['the upcoming Chabad holiday', '2027-01-04', '10 Shvat'],
    ['What is special about today?', '2027-01-01', 'What is special about 22 Teves?'],
    ["today's Jewish date", '2026-12-07', '27 Kislev, Chanuka'],
    ['מה הענין של החג הקרוב', '2026-12-31', 'מה הענין של טו בשבט'],
    ['מה מיוחד היום', '2027-01-01', 'מה מיוחד כב טבת'],
    ['וואס איז דער קומענדיגער יום טוב', '2026-12-31', 'וואס איז טו בשבט'],
  ])('%s on %s', (q, day, meant) => expect(says(q, day)).toBe(meant));

  it('are left alone in words that don’t ask for a date', () => {
    for (const q of ['How does Tanya help people today?', 'What did Moshe do that day?', 'the parsha of Noach', 'How should I use my week?', 'why do we rest on Shabbos', 'מה אפשר לעשות היום כדי להיות בשמחה', 'joy on Yom Tov', 'פרשת נח', 'what is today’s generation missing'])
      expect(says(q), q).toBeNull();
  });
  it('are not guessed past the end of the luach', () => {
    expect(says("this week's parsha", '2035-01-01')).toBeNull();
    expect(says("this week's parsha", '2026-11-01')).toBeNull();
  });
});

describe('the classes on it', () => {
  it('are those with notes, without those only given on the day', () => {
    expect(luach.about).toEqual({ 'parsha:shemos': ['a'], 'cal:05-10': ['c'] });
    expect(classesOn(understand("this week's parsha", on('2026-12-31'), luach)!, luach)).toEqual([['a']]);
  });
  it('are asked for in filters that Vectorize takes', () => {
    const many = Array.from({ length: 400 }, (_, k) => `c-${1000 + k}`);
    const all = classesOn({ q: '', name: [null, null], sids: ['s'], israel: null }, { ...luach, about: { s: many } });
    expect(all.flat()).toEqual(many);
    for (const ids of all) expect(JSON.stringify({ rec: { $in: ids } }).length).toBeLessThan(2048);
  });
});

describe('a subject of its own', () => {
  const has = (q: string) => hasSubject(understand(q, on('2026-12-31'), luach)!);
  it.each(["What's going on in this week's parsha?", 'this week’s parsha', 'what is the upcoming holiday about', 'What does the Rebbe say about the weekly parsha?', 'the main idea of this Shabbos', 'מה הרעיון של פרשת השבוע', 'מה קורה בפרשת השבוע?', 'וואס טוט זיך אין די וואכעדיגע פרשה'])('is not in: %s', (q) => expect(has(q)).toBe(false));
  it.each(["what does this week's parsha teach about humility", 'Moshe in this week’s parsha', 'joy and the upcoming holiday', 'מה פרשת השבוע מלמדת על ענוה', 'וואס זאגט די וואכעדיגע פרשה וועגן שמחה'])('is in: %s', (q) => expect(has(q)).toBe(true));
});
