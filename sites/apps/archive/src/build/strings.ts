/**
 * Shared chrome strings, English and Hebrew (owner decision 9: both sets are in every page,
 * `html[data-ui]` shows one). Use through `ctx.ui(...S.key)`. Page-specific strings are
 * written inline with `ctx.ui(en, he)`.
 */
const STRINGS = {
  home: ['Home', 'דף הבית'],
  speakers: ['Speakers', 'מגידי שיעור'],
  seforim: ['Seforim', 'ספרים'],
  calendar: ['Calendar', 'לוח השנה'],
  parsha: ['Parsha', 'פרשה'],
  years: ['Years', 'שנים'],
  topics: ['Topics', 'נושאים'],
  people: ['People', 'אישים'],
  series: ['Series', 'סדרות'],
  sources: ['Sources', 'מקורות'],
  search: ['Search', 'חיפוש'],
  searchPlaceholder: ['Search the archive', 'חיפוש בארכיון'],
  menu: ['Menu', 'תפריט'],
  breadcrumb: ['Breadcrumb', 'פירורי לחם'],
  about: ['About', 'אודות'],
  data: ['The data', 'הנתונים'],
  credits: ['Credits', 'קרדיטים'],
  exploreThis: ['Explore this in the interactive site', 'לעיון באתר האינטראקטיבי'],
  dataBuild: ['Data build', 'גרסת נתונים'],
  skip: ['Skip to content', 'דלג לתוכן'],
  speaker: ['Speaker', 'מגיד שיעור'],
  noSpeaker: ['Speaker not listed', 'מגיד השיעור לא צוין'],
  part: ['Part', 'חלק'],
  duration: ['Duration', 'משך'],
  language: ['Language', 'שפה'],
  listedAs: ['listed as', 'כפי שצוין'],
  source: ['Source', 'מקור'],
  recordings: ['recordings', 'הקלטות'],
  copies: ['copies', 'עותקים'],
  previous: ['Previous', 'הקודם'],
  next: ['Next', 'הבא'],
  download: ['Download', 'הורדה'],
  listenOn: ['Listen on', 'להאזנה ב'],
  hoursUnit: ['h', 'שע׳'],
} as const;

export type StringKey = keyof typeof STRINGS;
export const S: Readonly<Record<StringKey, readonly [string, string]>> = STRINGS;

/** Facet names, singular, for chip groups and breadcrumbs. */
export const FACET_NAMES: Readonly<Record<import("@tlt/data/types").Facet, readonly [string, string]>> = {
  rebbe: ['Rebbe', 'רבי'],
  work: ['Sefer', 'ספר'],
  section: ['Section', 'פרק'],
  piece: ['Maamar or sicha', 'מאמר או שיחה'],
  chumash: ['Chumash', 'חומש'],
  parsha: ['Parsha', 'פרשה'],
  calendar: ['Date', 'תאריך'],
  year: ['Year of the text', 'שנת הטקסט'],
  genre: ['Genre', 'סוג'],
  topic: ['Topic', 'נושא'],
  tag: ['Tag', 'תגית'],
  person: ['Person', 'אישיות'],
} as const;

/** Language codes (index `l`, detail `l`) as names. */
export const LANG_NAMES: Record<string, readonly [string, string]> = {
  yi: ['Yiddish', 'אידיש'],
  he: ['Hebrew', 'לשון הקודש'],
  en: ['English', 'אנגלית'],
};

/** Row sources and audio sources as names. */
export const SRC_NAMES: Record<string, readonly [string, string]> = {
  hm: ['Heichal Menachem (chassidus.com)', 'היכל מנחם (chassidus.com)'],
  otzer: ['Otzer HaChassidus', 'אוצר החסידות'],
  gurari: ['Rabbi Gurary’s archive', 'הארכיון של הרב גורארי'],
  baras: ['Rabbi Baras’s archive', 'הארכיון של הרב בארס'],
  r2: ['this archive', 'הארכיון'],
};
