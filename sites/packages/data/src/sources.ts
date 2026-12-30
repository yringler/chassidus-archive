/**
 * The sources by name, for every page that says where the recordings come from (the landing page, the
 * archive's home, about and credits, the collection index's footer). Which of them a page names comes
 * from the data: `manifest.json` `counts.by_src`, a source with no rows left out. `SOURCES` is a
 * `Record<Src, …>`, so a new `Src` does not compile until it is named here.
 */
import type { Src, SrcCounts } from './types';

export interface Bi {
  en: string;
  he: string;
}

export interface SourceInfo {
  name: Bi;
  /** `public`: a site or channel anyone can open; `drives`: one teacher's classes on a Google Drive, named together; `students`: an archive a teacher's students keep, named together. */
  kind: 'public' | 'drives' | 'students';
  url: string | null;
  /** The address as text, beside the name; null where the name already says it. */
  site: string | null;
  /** The recordings themselves, not a site: a count is "515 in the collection of …", not "515 on …". */
  collection?: true;
  /** Where to give money to the source itself, for the websites only: the app stores restrict such links. */
  support?: SourceSupport;
}

/**
 * The one list of the sources' own payment pages, for every page that shows them (the archive's /sources, the landing
 * page's /support). Add one only from the source's own site or channel: a wrong address sends people's money to a stranger.
 */
export interface SourceSupport {
  url: string;
  /** For a payment form on another company's site: the page that links to it, shown beside it as "linked from <en>" so a reader can check. Left out when `url` is on the source's own site. */
  official?: { url: string } & Bi;
}

/** In the order pages name them. The Hebrew takes a prefix (מ, ו) as it stands; U+200E keeps the @ on the left of the handle. */
export const SOURCES: Readonly<Record<Src, SourceInfo>> = {
  hm: { name: { en: 'Heichal Menachem', he: 'היכל מנחם' }, kind: 'public', url: 'https://chassidus.com/', site: 'chassidus.com', support: { url: 'https://secure.cardknox.com/heichelmenachem', official: { url: 'https://chassidus.com/en/about', en: 'chassidus.com', he: 'chassidus.com' } } },
  otzer: { name: { en: 'Otzer HaChassidus', he: 'אוצר החסידות' }, kind: 'public', url: 'https://otzerhachassidus.com/', site: 'otzerhachassidus.com' },
  // video.chasidut.net serves plain http only
  chasidut: { name: { en: 'chasidut.net', he: 'חסידות.נט' }, kind: 'public', url: 'http://video.chasidut.net/', site: 'video.chasidut.net' },
  ytchassidus: { name: { en: 'the @chassidus YouTube channel', he: 'ערוץ היוטיוב \u200e@chassidus' }, kind: 'public', url: 'https://www.youtube.com/@chassidus', site: null, support: { url: 'https://secure.cardknox.com/chassidusonline', official: { url: 'https://anash.org/how-one-mans-youtube-channel-made-a-chassidus-revolution/', en: 'an article on Anash.org', he: 'כתבה ב־Anash.org' } } },
  // a podcast of them (not his own: it began years after his passing), and a public Drive of the tapes; the address is the index that lists them both
  yoelchazara: { name: { en: 'Reb Yoel Kahn’s chazaras', he: 'החזרות של ר׳ יואל כהן' }, kind: 'public', url: 'https://otzar-reb-yoel.vercel.app/', site: 'otzar-reb-yoel.vercel.app', collection: true },
  zichronos: { name: { en: 'Zichronos of the Rebbe', he: 'זכרונות פון רבי׳ן' }, kind: 'public', url: 'https://zichronos.app/', site: 'zichronos.app' },
  // copied from each one's Google Drive (2026-12-25); the address is the YouTube channel of the same classes
  mayonei: { name: { en: 'Mayonei Yisroel', he: 'מעייני ישראל' }, kind: 'public', url: 'https://www.youtube.com/@mayonaiyisroel', site: null },
  heichalmonsey: { name: { en: 'Heichal Menachem of Monsey', he: 'היכל מנחם במאנסי' }, kind: 'public', url: 'https://www.youtube.com/@heichalmenachemmonsey', site: null },
  alperowitz: { name: { en: 'Reb Zushe Alperowitz’s Drive', he: 'הדרייב של ר׳ זושא אלפרוביץ' }, kind: 'drives', url: 'https://drive.google.com/drive/folders/1KwpHjFIjOloQ2ukIW0OOo8QyYamGcwKl', site: null },
  klyne: { name: { en: 'Reb Yosef Klyne’s Drive', he: 'הדרייב של ר׳ יוסף קליין' }, kind: 'drives', url: 'https://drive.google.com/drive/folders/1Pgl-de0NKnB41gwXLYppuqQU4iH4ucUE', site: null },
  greenwald: { name: { en: 'Reb Nochum Greenwald’s Drive', he: 'הדרייב של ר׳ נחום גרינוואלד' }, kind: 'drives', url: 'https://drive.google.com/drive/folders/0B-B0bQSiPbhCN2Y1R2I5RG5RZHM', site: null },
  // his folders are open to the people they were shared with only: no address
  kaplan: { name: { en: 'Reb Shlomo Kaplan’s Drive', he: 'הדרייב של ר׳ שלמה קפלן' }, kind: 'drives', url: null, site: null },
  // his own channel, copied video by video (2026-12-26): his only source, no Drive
  dalfin: { name: { en: 'Rabbi Chaim Dalfin’s YouTube channel', he: 'ערוץ היוטיוב של הרב חיים דלפין' }, kind: 'public', url: 'https://www.youtube.com/@rabbidalfin2301', site: null, support: { url: 'https://www.rabbidalfin.com/donate' } },
  // the owner's own site of Rabbi Wolfson's shiurim, read from the package it publishes (2026-12-30); its Tanya classes only
  emunas: { name: { en: 'Emunas', he: 'אתר Emunas' }, kind: 'public', url: 'https://library.emunas.com/', site: 'library.emunas.com' },
  shaarhayichud: { name: { en: 'Shaar HaYichud Resources', he: 'Shaar HaYichud Resources' }, kind: 'public', url: 'https://www.shaarhayichudresources.com/', site: 'www.shaarhayichudresources.com' },
  gurari: { name: { en: 'Rabbi Gurary’s students’ archive', he: 'ארכיון תלמידי הרב גורארי' }, kind: 'students', url: null, site: null },
  baras: { name: { en: 'Rabbi Baras’s students’ archive', he: 'ארכיון תלמידי הרב בארס' }, kind: 'students', url: null, site: null },
  mgourarie: { name: { en: 'Bais Levi Yitzchok of Pomona’s Telegram channel', he: 'ערוץ הטלגרם של בית לוי יצחק בפומונה' }, kind: 'students', url: 'https://t.me/mgourarie', site: null },
};

/**
 * Sites that nothing we publish may link to, with their subdomains (owner decision 27). The addresses stay in the
 * committed data and in the tables above and below; `linkable` keeps them out of everything the sites and the app show.
 * Take a host out of the list to link to it again.
 *
 * otzerhachassidus.com: on 2026-12-28 its /play/ page sent the owner to an indecent page on another site.
 */
export const NO_LINK_HOSTS: readonly string[] = ['otzerhachassidus.com'];

/** The address, or null when it is on a host we don't link to. */
export function linkable(url: string | null): string | null {
  if (url === null) return null;
  const host = URL.parse(url)?.hostname ?? '';
  return NO_LINK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)) ? null : url;
}

const DRIVES: Bi = { en: 'Google Drives of teachers’ classes', he: 'תיקיות גוגל דרייב של שיעורי מגידי שיעור' };
const STUDENTS: Bi = { en: 'archives kept by teachers’ students', he: 'ארכיונים של תלמידי מגידי השיעור' };

/** The sources with rows in this build, in `SOURCES` order; one we don't link to comes with its name only. */
export function sourcesIn(bySrc: Partial<SrcCounts>, kind?: SourceInfo['kind']): (SourceInfo & { src: Src; n: number })[] {
  return (Object.keys(SOURCES) as Src[])
    .filter((src) => (bySrc[src] ?? 0) > 0 && (!kind || SOURCES[src].kind === kind))
    .map((src) => {
      const s = SOURCES[src];
      const url = linkable(s.url);
      return { src, n: bySrc[src] ?? 0, ...s, url, site: url === s.url ? s.site : null };
    });
}

/**
 * Teachers shown with the sources that take support, though their site is not a source: the recordings of their classes
 * came from others. Rabbi Paltiel: owner, 2026-12-30 ("We don't pull from his site per se, but we use his material").
 */
export const SUPPORT_SPEAKERS: readonly { speaker: number; name: Bi; support: SourceSupport }[] = [
  { speaker: 42, name: { en: 'Rabbi Yossi Paltiel (Inside Chassidus)', he: 'הרב יוסף יצחק פלטיאל (Inside Chassidus)' }, support: { url: 'https://www.insidechassidus.org/donations' } },
];

/** Whom a listener can support: the sources with rows in this build that have a page for it, in `SOURCES` order, then `SUPPORT_SPEAKERS` (`src` null). */
export function supportable(bySrc: Partial<SrcCounts>): { src: Src | null; name: Bi; support: SourceSupport }[] {
  return [
    ...sourcesIn(bySrc).flatMap(({ src, name, support }) => (support ? [{ src, name, support }] : [])),
    ...SUPPORT_SPEAKERS.map(({ name, support }) => ({ src: null, name, support })),
  ];
}

/** "a, b and c" / "a, b וc"; `hePrefix` goes before every Hebrew item ("מ": "מa, מb ומc"). */
export function joinNames(names: readonly Bi[], hePrefix = ''): Bi {
  const join = (xs: string[], and: string) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')}${and}${xs.at(-1)!}`);
  return { en: join(names.map((n) => n.en), ' and '), he: join(names.map((n) => hePrefix + n.he), ' ו').replace(/ ו(?=\d)/g, ' ו־') };
}

/** Every source with rows as one phrase: the public ones by name, the teachers' Drives together, the students' archives together. */
export function sourceList(bySrc: Partial<SrcCounts>, o: { hePrefix?: string; name?: (s: SourceInfo) => Bi } = {}): Bi {
  const name = o.name ?? ((s: SourceInfo) => s.name);
  const names = sourcesIn(bySrc, 'public').map(name);
  if (sourcesIn(bySrc, 'drives').length) names.push(DRIVES);
  if (sourcesIn(bySrc, 'students').length) names.push(STUDENTS);
  return joinNames(names, o.hePrefix);
}
