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
  privacy: ['Privacy', 'פרטיות'],
  studyAids: ['Study aids (AI)', 'עזרי לימוד (AI)'],
  exploreThis: ['Explore this in the interactive site', 'לעיון באתר האינטראקטיבי'],
  skip: ['Skip to content', 'דלג לתוכן'],
  speaker: ['Speaker', 'מגיד שיעור'],
  noSpeaker: ['Speaker not listed', 'מגיד השיעור לא צוין'],
  part: ['Part', 'חלק'],
  duration: ['Duration', 'משך'],
  language: ['Language', 'שפה'],
  listedAs: ['listed as', 'כפי שצוין'],
  noLanguageNiggun: ['none: a niggun', 'אין: ניגון'],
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
export const SRC_NAMES: Record<import('@tlt/data/types').Src | 'r2', readonly [string, string]> & Record<string, readonly [string, string]> = {
  hm: ['Heichal Menachem (chassidus.com)', 'היכל מנחם (chassidus.com)'],
  otzer: ['Otzer HaChassidus', 'אוצר החסידות'],
  gurari: ['Rabbi Gurary’s students’ archive', 'ארכיון תלמידי הרב גורארי'],
  baras: ['Rabbi Baras’s students’ archive', 'ארכיון תלמידי הרב בארס'],
  zichronos: ['Zichronos of the Rebbe (zichronos.app)', 'זכרונות פון רבי׳ן (zichronos.app)'],
  mgourarie: ['Bais Levi Yitzchok of Pomona’s Telegram channel', 'ערוץ הטלגרם של בית לוי יצחק בפומונה'],
  chasidut: ['chasidut.net', 'חסידות.נט (chasidut.net)'],
  ytchassidus: ['the @chassidus YouTube channel', 'ערוץ היוטיוב \u200e@chassidus'],
  yoelchazara: ['Reb Yoel Kahn’s chazaras (a podcast of them and a Google Drive)', 'החזרות של ר׳ יואל כהן (פודקאסט של החזרות ו־Google Drive)'],
  mayonei: ['Mayonei Yisroel', 'מעייני ישראל'],
  heichalmonsey: ['Heichal Menachem of Monsey', 'היכל מנחם במאנסי'],
  alperowitz: ['Reb Zushe Alperowitz’s Google Drive', 'ה־Google Drive של ר׳ זושא אלפרוביץ'],
  klyne: ['Reb Yosef Klyne’s Google Drive', 'ה־Google Drive של ר׳ יוסף קליין'],
  greenwald: ['Reb Nochum Greenwald’s Google Drive', 'ה־Google Drive של ר׳ נחום גרינוואלד'],
  kaplan: ['Reb Shlomo Kaplan’s Google Drive', 'ה־Google Drive של ר׳ שלמה קפלן'],
  dalfin: ['Rabbi Chaim Dalfin’s YouTube channel', 'ערוץ היוטיוב של הרב חיים דלפין'],
  emunas: ['Emunas', 'אתר Emunas'],
  shaarhayichud: ['Shaar HaYichud Resources', 'Shaar HaYichud Resources'],
  r2: ['this archive', 'הארכיון'],
};

/**
 * How much of a Tanya chapter a Tanya Yomi portion is (`TanyaChapter.part`), as the words before the
 * chapter's name: "Middle of Likkutei Amarim 4" / "אמצע לקוטי אמרים ד". The same wording as the
 * landing page, explore and the collections.
 */
export const TANYA_PART: Readonly<Record<import('@tlt/data/types').TanyaPart, readonly [string, string]>> = {
  whole: ['The whole of', 'כל'],
  start: ['Start of', 'תחילת'],
  middle: ['Middle of', 'אמצע'],
  end: ['End of', 'סוף'],
};

/** The Tanya Yomi cycle (`TanyaYomiPortion.cycle`, `LuachTanyaPortion.cycle`), never computed from a date. */
export const TANYA_CYCLE: Readonly<Record<'regular' | 'leap', readonly [string, string]>> = {
  regular: ['Regular year', 'שנה פשוטה'],
  leap: ['Leap year', 'שנה מעוברת'],
};
