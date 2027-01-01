/**
 * What a question means by "this week's parsha", "the upcoming Yom Tov" or "today's date", for whoever asks it now
 * (README.md#when). The phrase is replaced by the name of the parsha or the day before anything is looked up, kept or
 * shown, so that nothing is saved under words that mean something else a week later.
 *
 * The days are the data's own luach (`calendar/luach.json`), which build-catalog.ts cuts down to `dist/search/calendar.json`.
 */
import type { CalendarCounts, Luach, RecordingId, RecordingIndex, Subject, TextPair } from '@tlt/data/types';

export interface SearchLuach {
  /** The first civil day; the others follow it, one a day. */
  from: string;
  /** The day's own `cal:` subject, and the parshiyos of the Shabbos that comes (none when it is Yom Tov). `il`: in Israel, where it differs. */
  days: { cal: string; parsha: string[]; il?: string[] }[];
  names: Record<string, TextPair>;
  /** The classes with notes that the catalog has under a parsha or a day. One that was only given on the day is not about it. */
  about: Record<string, RecordingId[]>;
}

/** When and where a question is asked. */
export interface When {
  /** The Jewish day, by the civil date of its morning: after nightfall it is the next one's. */
  day: string;
  israel: boolean;
}

export interface Meant {
  /** The question with the names in it: "What is said in Parshas Shemos?". */
  q: string;
  /** What the phrase stands for. */
  name: TextPair;
  /** The subjects of the catalog. */
  sids: string[];
  /** Whose parsha it is, in a week when Israel reads another one; null in every other week. */
  israel: boolean | null;
}

export function makeLuach(l: Pick<Luach, 'days'>, counts: Pick<CalendarCounts, 'roles'>, x: RecordingIndex, subjects: readonly Subject[]): SearchLuach {
  const used = subjects.filter((s) => s.sid.startsWith('parsha:') || s.sid.startsWith('cal:'));
  const about: SearchLuach['about'] = {};
  const at = new Map(used.map((s) => [s.i, s.sid]));
  const given = new Map(used.map((s) => [s.sid, new Set(counts.roles?.[s.sid]?.delivered)]));
  for (let o = 0; o < x.n; o++) {
    if (!x.tr[o]) continue;
    for (const f of x.f[o]!) {
      const sid = at.get(f);
      if (sid && !given.get(sid)!.has(o)) (about[sid] ??= []).push(x.id[o]!);
    }
  }
  if (!l.days[0]) throw new Error('the luach has no days');
  return {
    from: l.days[0].d,
    days: l.days.map((d) => ({ cal: d.cal, parsha: d.parsha, ...(d.parsha.join() === d.parsha_il.join() ? {} : { il: d.parsha_il }) })),
    names: Object.fromEntries(used.map((s): [string, TextPair] => [s.sid, [s.label_en, s.label_he]])),
    about,
  };
}

// --- when it is ----------------------------------------------------------------------------------------------------

/** What Cloudflare says of where a request comes from. It is used for this alone and kept nowhere. */
export interface Place {
  timezone?: string | undefined;
  country?: string | undefined;
  latitude?: string | undefined;
  longitude?: string | undefined;
}
const DAY = 86_400_000;
/** How far under the horizon the sun is when three small stars are seen. */
const STARS = -8.5;

/** Without a place it is New York's day. */
export function whenOf(now: number, p: Place = {}): When {
  const clock = (timeZone: string): Intl.DateTimeFormatPart[] =>
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = clock(p.timezone || 'America/New_York');
  } catch {
    parts = clock('America/New_York');
  }
  const of = (t: string): string => parts.find((x) => x.type === t)!.value;
  const date = `${of('year')}-${of('month')}-${of('day')}`;
  const hour = Number(of('hour'));
  const [lat, lon] = [Number(p.latitude || NaN), Number(p.longitude || NaN)];
  const night = hour >= 12 && (Number.isFinite(lat) && Number.isFinite(lon) ? sunAt(now, lat, lon) < STARS : hour >= 20);
  return { day: night ? iso(Date.parse(date) + DAY) : date, israel: p.country === 'IL' };
}
const iso = (t: number): string => new Date(t).toISOString().slice(0, 10);

/** The height of the sun in degrees, to about half of one: a few minutes of nightfall. */
function sunAt(now: number, lat: number, lon: number): number {
  const rad = Math.PI / 180;
  const n = (now - Date.UTC(2000, 0, 1, 12)) / DAY;
  const g = (357.529 + 0.98560028 * n) * rad;
  const l = (280.459 + 0.98564736 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = 23.439 * rad;
  const dec = Math.asin(Math.sin(e) * Math.sin(l));
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const side = (18.697374558 + 24.06570982441908 * n) * 15 * rad + lon * rad;
  return Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(side - ra)) / rad;
}

// --- the days ------------------------------------------------------------------------------------------------------

/** Days one after another that are asked about as one; `il`: how many in Israel. */
interface Feast {
  /** Its first day, whose name it has. */
  first: string;
  days: number;
  il?: number;
  /** Subjects for parts of it. */
  also?: string[];
}
/** What "the upcoming Yom Tov" or "holiday" can be. Fasts are not. */
const FEASTS: Feast[] = [
  { first: 'cal:01-01', days: 2 },
  { first: 'cal:01-10', days: 1 },
  { first: 'cal:01-15', days: 7, also: ['cal:01-21'] },
  { first: 'cal:01-22', days: 2, il: 1, also: ['cal:01-23'] },
  { first: 'cal:03-25', days: 8, also: ['cal:04-02'] },
  { first: 'cal:05-15', days: 1 },
  { first: 'cal:06-14', days: 1 },
  { first: 'cal:07-15', days: 8, il: 7, also: ['cal:pesach_first_days', 'cal:07-21', 'cal:07-22'] },
  { first: 'cal:08-18', days: 1 },
  { first: 'cal:09-06', days: 2, il: 1 },
];
/** The special days of Chabad that classes are given about. */
const CHASSIDIC: Feast[] = [
  { first: 'cal:01-06', days: 1 },
  { first: 'cal:01-13', days: 1 },
  { first: 'cal:02-20', days: 1 },
  { first: 'cal:03-10', days: 1 },
  { first: 'cal:03-19', days: 2 },
  { first: 'cal:04-24', days: 1 },
  { first: 'cal:05-10', days: 1 },
  { first: 'cal:07-11', days: 1 },
  { first: 'cal:10-03', days: 1 },
  { first: 'cal:10-12', days: 2, also: ['cal:10-13'] },
  { first: 'cal:11-20', days: 1 },
  { first: 'cal:12-18', days: 1 },
];

type Which = 'now' | 'next';
interface Found {
  sids: string[];
  name: TextPair;
  israel?: boolean;
}

/** `now`: one that has begun counts, before the ones to come. */
function feast(list: readonly Feast[], which: Which, at: number, l: SearchLuach, israel: boolean): Found | null {
  let best: { from: number; f: Feast } | null = null;
  for (const f of list) {
    const long = (israel && f.il) || f.days;
    for (let k = which === 'now' ? Math.max(0, at - long + 1) : at + 1; k < l.days.length && k < at + 400; k++)
      if (l.days[k]!.cal === f.first) {
        if (!best || k < best.from) best = { from: k, f };
        break;
      }
  }
  if (!best) return null;
  const { first, also = [] } = best.f;
  return { sids: [first, ...also], name: l.names[first] ?? [null, null] };
}

/** The parsha of the week, or of the first week after it whose Shabbos has one. `next`: the one after that. */
function parsha(which: Which, at: number, l: SearchLuach, israel: boolean): Found | null {
  const read = (k: number): string[] => (israel ? l.days[k]!.il : undefined) ?? l.days[k]!.parsha;
  const from = (k: number): number => {
    while (k < l.days.length && !read(k).length) k++;
    return k;
  };
  let k = from(at);
  if (which === 'next') k = from(k + 7);
  const d = l.days[k];
  if (!d) return null;
  const sids = read(k);
  const named = (n: 0 | 1): string | null => {
    const all = sids.map((s) => l.names[s]?.[n]);
    return all.every(Boolean) ? `${n ? 'פרשת' : 'Parshas'} ${all.join(n ? '־' : '-')}` : null;
  };
  return { sids, name: [named(0), named(1)], ...(d.il ? { israel } : {}) };
}

/** The Hebrew date, and the Yom Tov it is a day of. */
function today(at: number, l: SearchLuach, israel: boolean): Found | null {
  const { cal } = l.days[at]!;
  const on = [FEASTS, CHASSIDIC].flatMap((list) => list.filter((f) => l.days.slice(Math.max(0, at - ((israel && f.il) || f.days) + 1), at + 1).some((d) => d.cal === f.first)));
  const sids = [...new Set([cal, ...on.flatMap((f) => [f.first, ...(f.also ?? [])])])];
  const named = (n: 0 | 1): string | null => {
    const own = l.names[cal]?.[n];
    return own ? [...new Set([own, ...on.map((f) => l.names[f.first]?.[n]).filter((x) => !!x)])].join(', ') : null;
  };
  return { sids, name: [named(0), named(1)] };
}

// --- the words -----------------------------------------------------------------------------------------------------

type Kind = 'parsha' | 'shabbos' | 'feast' | 'chassidic' | 'today';
interface Rule {
  kind: Kind;
  is: RegExp;
}
const S = "(?:['’‘`]?s)?";
const PARSHA = "(?:(?:torah )?(?:parsh?ah?|parash(?:a|ah|at)|parsh[ao][st]|portion)|sedrah?|sidrah?|torah reading)";
const SHABBOS = 'shabb?(?:os|es|as|at)';
const FEAST = '(?:holidays?|yom ?tov|yontiff?|festivals?|chag|yomim tovim)';
const COMING = '(?:next|upcoming|coming|current|nearest)';
const en = (kind: Kind, r: string): Rule => ({ kind, is: new RegExp(`(?<![\\p{L}\\p{N}])(?:${r})(?![\\p{L}\\p{N}])`, 'iu') });
/** The letters joined in front (`בפרשת השבוע`) stay before the name. */
const he = (kind: Kind, r: string): Rule => ({ kind, is: new RegExp(`(?<!\\p{L})(?<pre>[ושכ]?[בלמ]?)(?:${r})(?!\\p{L})`, 'u') });

/** In order: a phrase that holds another one comes first. */
const RULES: Rule[] = [
  en('parsha', `(?:the )?(?:this|next|(?:upcoming|coming|current)) (?:coming )?week${S} ${PARSHA}`),
  en('parsha', `(?:the |this )?(?:weekly|${COMING}) ${PARSHA}`),
  en('parsha', `(?:the )?${PARSHA} (?:(?:of|for|from) )?(?:the|this|next) (?:coming )?(?:week|${SHABBOS})`),
  en('parsha', `this ${PARSHA}`),
  en('shabbos', `(?:this|next|the (?:upcoming|coming)) (?:coming )?${SHABBOS}(?:${S} ${PARSHA})?`),
  en('chassidic', `(?:the |this )?${COMING} (?:chass?idic|chass?idish|chass?idishe|chabad|lubavitch) (?:${FEAST}|dates?|days?)`),
  en('chassidic', `(?:the )?${COMING} yoma? d['’]?pagra`),
  en('feast', `(?:the |this )?${COMING} (?:jewish )?${FEAST}`),
  en('feast', `this (?:jewish )?(?:holiday|yom ?tov|festival)`),
  en('today', `today${S} (?:(?:hebrew|jewish) )?(?:date|day|yom ?tov|holiday)(?: (?:in|on) the (?:jewish|hebrew) calendar)?`),
  en('today', `today (?:in|on) the (?:jewish|hebrew) calendar`),
  en('today', `(?<=(?:special|significant|significance|important|unique|happened|happening|celebrated?|celebrating) (?:about |of |on |for )?|what is |what['’]s |what day is )today`),

  he('parsha', 'פרשת ה?שבוע(?: (?:הזה|הקרוב|הבא))?'),
  he('parsha', 'ה?פרשה (?:של )?(?:השבוע|השבועית|הקרובה|הבאה|הנוכחית)(?: (?:הזה|הקרוב|הבא))?'),
  he('shabbos', 'ה?שבת (?:הקרובה|הבאה|הזאת|הזו)'),
  he('chassidic', 'ה?(?:חג|יום|תאריך|מועד) ה?חסידי (?:הקרוב|הבא)'),
  he('chassidic', 'יומא דפגרא (?:הקרוב|הבא)'),
  he('feast', 'ה?(?:חג|מועד|יום[ -]טוב) (?:הקרוב|הבא|הזה|הנוכחי)'),
  he('today', 'ה?תאריך (?:העברי )?(?:של )?היום'),
  he('today', '(?<=מה (?:כל כך )?(?:מיוחד|קרה|היה|חוגגים) ?)היום'),

  he('parsha', '(?:די |דער )?(?:וואכעדיגע|וועכנטליכע|היינטיגע|קומענדיגע|נעקסטע) (?:וואך[\'’]?ס? )?(?:פרשה|סדרה)'),
  he('parsha', '(?:די )?(?:פרשה|סדרה) (?:פון |פאר )?(?:די |דער |דעם )?(?:(?:היינטיגע|יעצטיגע|קומענדיגע|נעקסטע|קומענדיגן|נעקסטן) )?(?:וואך|שבת)'),
  he('parsha', '(?:די |דער |דעם )?וואך[\'’]?ס? (?:פרשה|סדרה)'),
  he('shabbos', '(?:דעם )?(?:קומענדיגן|נעקסטן) שבת'),
  he('feast', '(?:דער |דעם |די )?(?:קומענדיגע[רנ]?|קומענדיגן|נעקסטע[רנ]?|נעקסטן) (?:יום[ -]טוב|יו["״]ט|חג)'),
  he('today', '(?<=וואס איז (?:ספעציעל |באזונדער )?)היינט'),
  he('today', '(?:די |דער |דעם )?היינטיגע?[רן]? (?:טאג|דאטום|דאטע)'),
];
const NEXT = /(?<!\p{L})(?:next|הבאה?|נעקסטע?[רן]?)(?!\p{L})/iu;
const COMES = /(?<!\p{L})(?:upcoming|coming|הקרוב|קומענדיגע?[רן]?)(?!\p{L})/iu;
const HEBREW = /\p{Script=Hebrew}/u;

/** Yiddish as keyboards write it, without vowel signs. */
const plain = (q: string): string => q.replace(/װ/g, 'וו').replace(/ױ/g, 'וי').replace(/ײ/g, 'יי').normalize('NFD').replace(/[\u0591-\u05BD\u05BF-\u05C7]/g, '').normalize('NFC');

/** Null when the words don't depend on when they are said, or the luach does not reach that day. */
export function understand(q: string, w: When, l: SearchLuach): Meant | null {
  const at = Math.round((Date.parse(w.day) - Date.parse(l.from)) / DAY);
  if (!l.days[at]) return null;
  let text = plain(q);
  const all: Found[] = [];
  for (const { kind, is } of RULES) {
    const m = is.exec(text);
    if (!m) continue;
    const which: Which = NEXT.test(m[0]) || ((kind === 'feast' || kind === 'chassidic') && COMES.test(m[0])) ? 'next' : 'now';
    let f = kind === 'today' ? today(at, l, w.israel)
      : kind === 'feast' ? feast(FEASTS, which, at, l, w.israel)
      : kind === 'chassidic' ? feast(CHASSIDIC, which, at, l, w.israel)
      : parsha(which, at, l, w.israel);
    if (kind === 'shabbos' && f) f = { ...f, name: [f.name[0] && `Shabbos ${f.name[0]}`, f.name[1] && `שבת ${f.name[1]}`] };
    const name = f?.name[HEBREW.test(m[0]) ? 1 : 0];
    if (!f || !name) continue;
    text = `${text.slice(0, m.index)}${m.groups?.['pre'] ?? ''}${name}${text.slice(m.index + m[0].length)}`;
    all.push(f);
  }
  if (!all.length) return null;
  const join = (n: 0 | 1): string | null => (all.every((f) => f.name[n]) ? all.map((f) => f.name[n]).join(', ') : null);
  return { q: text, name: [join(0), join(1)], sids: [...new Set(all.flatMap((f) => f.sids))], israel: all.find((f) => f.israel !== undefined)?.israel ?? null };
}

/** Words that ask about a day or a parsha as a whole, and name nothing in it. Without vowel signs or marks, in lower case. */
const ASKING = new Set(
  `a an the of in on at to for from with about and or is are was were be been do does did can could should would will what whats which who how why when where
  me my i we us our you your it its this that these those there here have has had any some all more most give tell show find let know learn learned learning study
  say says said saying teach teaches taught teaching talk talks talking speak speaks speaking spoke spoken explain explains explained explanation mean means meaning happen happens happened happening
  going go goes get please main idea ideas theme themes message messages lesson lessons point points topic topics summary summarize overview story stories special significance significant important unique
  class classes shiur shiurim lecture lectures recording recordings chassidus chasidus chassidut chasidut chassidic torah rebbe rabbi rabbis parsha parshas parshah portion week weeks weekly shabbos shabbat
  day days date holiday yom tov celebrate celebrated celebrating
  מה מהו מהי מי איך למה מתי איפה יש על של את זה זו זאת הוא היא אני לי לנו אנו כל עוד או גם אפשר קורה קרה היה כתוב מדובר מדברים אומר אומרת אומרים נאמר מלמד מלמדת מלמדים לומדים ללמוד לימוד
  רעיון הרעיון רעיונות עניין ענין העניין הענין משמעות המשמעות מסר המסר לקח תוכן התוכן סיכום נושא הנושא מיוחד המיוחד חשוב סיפור הסיפור שיעור שיעורים השיעורים חסידות תורה הרבי רבי פרשה הפרשה פרשת שבוע השבוע שבת יום חג תסביר הסבר ספר לי חוגגים
  וואס ווי ווער פארוואס ווען איז זענען זיינען די דער דעם דאס א אן אין פון פאר אויף מיט וועגן און אדער טוט זיך זאגט זאגן שטייט לערנט לערנען לערנט מען ווערט רעדט רעדן גערעדט געזאגט קען מיר מיך אונז איך עס גייט מיינט באדייט געדאנק ענין סדרה וואך ספעציעל באזונדער שיעורים רבי רבין`.split(/\s+/),
);
const wordsOf = (t: string): string[] => plain(t).toLowerCase().replace(/[\p{M}'’‘"״׳]/gu, '').match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Whether the question is about something besides the parsha or the day: "what does Parshas Shemos teach about humility".
 * A word that is not known here counts as a subject; then the classes on the day share the places, and nothing is lost.
 */
export function hasSubject(m: Meant): boolean {
  const names = new Set(m.name.flatMap((n) => wordsOf(n ?? '')));
  const known = (w: string): boolean => names.has(w) || ASKING.has(w);
  return wordsOf(m.q).some((w) => !known(w) && !known(w.replace(/^[ושכ]?[בלמה]?(?=\p{Script=Hebrew}{2})/u, '')));
}

/** The classes on what is meant, for `rec` filters (embed.ts `FILTERS`): Vectorize takes less than 2,048 bytes in one. */
export function classesOn(m: Meant, l: SearchLuach): RecordingId[][] {
  const out: RecordingId[][] = [];
  let size = Infinity;
  for (const id of new Set(m.sids.flatMap((s) => l.about[s] ?? []))) {
    const more = new TextEncoder().encode(JSON.stringify(id)).length + 1;
    if (size + more > 1900) {
      out.push([]);
      size = 0;
    }
    out.at(-1)!.push(id);
    size += more;
  }
  return out.slice(0, MOST_FILTERS);
}
/** Searches at once for one question: some 800 classes. */
const MOST_FILTERS = 5;
