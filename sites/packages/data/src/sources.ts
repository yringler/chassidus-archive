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
  /** `public`: a site or channel anyone can open; `students`: an archive a teacher's students keep, named together. */
  kind: 'public' | 'students';
  url: string | null;
  /** The address as text, beside the name; null where the name already says it. */
  site: string | null;
  /** The recordings themselves, not a site: a count is "515 in the collection of …", not "515 on …". */
  collection?: true;
}

/** In the order pages name them. The Hebrew takes a prefix (מ, ו) as it stands; U+200E keeps the @ on the left of the handle. */
export const SOURCES: Readonly<Record<Src, SourceInfo>> = {
  hm: { name: { en: 'Heichal Menachem', he: 'היכל מנחם' }, kind: 'public', url: 'https://chassidus.com/', site: 'chassidus.com' },
  otzer: { name: { en: 'Otzer HaChassidus', he: 'אוצר החסידות' }, kind: 'public', url: 'https://otzerhachassidus.com/', site: 'otzerhachassidus.com' },
  // video.chasidut.net serves plain http only
  chasidut: { name: { en: 'chasidut.net', he: 'חסידות.נט' }, kind: 'public', url: 'http://video.chasidut.net/', site: 'video.chasidut.net' },
  ytchassidus: { name: { en: 'the @chassidus YouTube channel', he: 'ערוץ היוטיוב \u200e@chassidus' }, kind: 'public', url: 'https://www.youtube.com/@chassidus', site: null },
  // a podcast of them (not his own: it began years after his passing), and a public Drive of the tapes; the address is the index that lists them both
  yoelchazara: { name: { en: 'Reb Yoel Kahn’s chazaras', he: 'החזרות של ר׳ יואל כהן' }, kind: 'public', url: 'https://otzar-reb-yoel.vercel.app/', site: 'otzar-reb-yoel.vercel.app', collection: true },
  zichronos: { name: { en: 'Zichronos of the Rebbe', he: 'זכרונות פון רבי׳ן' }, kind: 'public', url: 'https://zichronos.app/', site: 'zichronos.app' },
  gurari: { name: { en: 'Rabbi Gurary’s students’ archive', he: 'ארכיון תלמידי הרב גורארי' }, kind: 'students', url: null, site: null },
  baras: { name: { en: 'Rabbi Baras’s students’ archive', he: 'ארכיון תלמידי הרב בארס' }, kind: 'students', url: null, site: null },
  mgourarie: { name: { en: 'Bais Levi Yitzchok of Pomona’s Telegram channel', he: 'ערוץ הטלגרם של בית לוי יצחק בפומונה' }, kind: 'students', url: 'https://t.me/mgourarie', site: null },
};

const STUDENTS: Bi = { en: 'archives kept by teachers’ students', he: 'ארכיונים של תלמידי מגידי השיעור' };

/** The sources with rows in this build, in `SOURCES` order. */
export function sourcesIn(bySrc: Partial<SrcCounts>, kind?: SourceInfo['kind']): (SourceInfo & { src: Src; n: number })[] {
  return (Object.keys(SOURCES) as Src[])
    .filter((src) => (bySrc[src] ?? 0) > 0 && (!kind || SOURCES[src].kind === kind))
    .map((src) => ({ src, n: bySrc[src] ?? 0, ...SOURCES[src] }));
}

/** "a, b and c" / "a, b וc"; `hePrefix` goes before every Hebrew item ("מ": "מa, מb ומc"). */
export function joinNames(names: readonly Bi[], hePrefix = ''): Bi {
  const join = (xs: string[], and: string) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')}${and}${xs.at(-1)!}`);
  return { en: join(names.map((n) => n.en), ' and '), he: join(names.map((n) => hePrefix + n.he), ' ו').replace(/ ו(?=\d)/g, ' ו־') };
}

/** Every source with rows as one phrase: the public ones by name, the students' archives together. */
export function sourceList(bySrc: Partial<SrcCounts>, o: { hePrefix?: string; name?: (s: SourceInfo) => Bi } = {}): Bi {
  const name = o.name ?? ((s: SourceInfo) => s.name);
  const names = sourcesIn(bySrc, 'public').map(name);
  if (sourcesIn(bySrc, 'students').length) names.push(STUDENTS);
  return joinNames(names, o.hePrefix);
}
