/**
 * "Follow along with the text": which classes read from which chapter or maamar, from ../texts/data/ (../texts/docs/follow.md),
 * as one file for each chapter. The text and the words being read are not here: the texts' Worker has them (apps/texts), and a
 * page loads them when it is opened.
 *
 * Four gates, all decided here and nowhere else:
 * - `config/follow.json` `served`: only books that the Worker serves.
 * - its `langs`: only classes in a language that the owner has switched on. With none, no file is written and no site shows
 *   anything. FOLLOW_LANGS=he,yi overrides it for a local preview.
 * - A class that only refers to a chapter (`turns_to`) is not listed there: a reader wants a class on it (the owner, 2026-12-28).
 * - The file a site plays must be the very file that was timed (`audio_url`): a copy may open differently, and every
 *   mark would be off.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FollowChapter, FollowRole, LangCode, RecordingDetail, Sid, Subject } from './types';

const TEXTS = '../texts/data';

/**
 * The books. `places`: the folder of ../texts/data with the classes' places, null when a linked source has them all. `list`: the page that lists the book's texts, on
 * the mini-sites' host, and what a text of it is called there, one and many, in English and Hebrew; a text's page is under it, at
 * its section, or where `page` puts it. Tanya has none: a text page belongs to its chapter's page. `linked`: folders, from the
 * repository's root, with the places that a linked source times itself (../linked/README.md), in the same two tables.
 */
export interface TextList { href: string; one: readonly [string, string]; many: readonly [string, string] }
const MAAMAR = { one: ['maamar', 'המאמר'], many: ['maamarim', 'מאמרים'] } as const;
export const BOOKS: Readonly<Record<string, { places: string | null; linked?: readonly string[]; list: TextList | null; page?: (section: string) => string }>> = {
  tanya: { places: 'follow', linked: ['emunas/data/follow'], list: null },
  torah_or: { places: 'follow_torah_or', list: { href: '/likkutei-torah/torah-or/text/', ...MAAMAR } },
  likkutei_torah: { places: 'follow_likkutei_torah', list: { href: '/likkutei-torah/lt/text/', ...MAAMAR } },
  derech_mitzvosecha: { places: 'follow_derech_mitzvosecha', list: { href: '/derech-mitzvosecha/text/', one: ['text', 'הטקסט'], many: ['chapters and maamarim', 'פרקים ומאמרים'] } },
  // As in Tanya, a text page is under its chapter's page; the list is an index of them.
  rambam: { places: 'follow_rambam', list: { href: '/rambam/text/', one: ['chapter', 'הפרק'], many: ['chapters', 'פרקים'] }, page: (section) => `/rambam/${section}/text/` },
  // The list is the chapters' own page: seventeen texts need no second one.
  derech_chaim: { places: 'follow_derech_chaim', list: { href: '/derech-chaim/chapters/', one: ['chapter', 'הפרק'], many: ['chapters', 'פרקים'] }, page: (section) => `/derech-chaim/chapters/${section}/text/` },
  // On the site of the one teacher who taught nearly all of it: there is no site of Tehillim itself.
  tehillim: { places: 'follow_tehillim', list: { href: '/reb-chaim-shalom/tehillim/text/', one: ['chapter', 'הפרק'], many: ['chapters', 'פרקים'] }, page: (section) => `/reb-chaim-shalom/tehillim/${section}/text/` },
  shaar_hayichud_mitteler: { places: null, linked: ['shaarhayichud/data/follow'], list: { href: '/shaar-hayichud/chapters/', one: ['chapter', 'הפרק'], many: ['chapters', 'פרקים'] }, page: (section) => `/shaar-hayichud/chapters/${section}/text/` },
};

interface Files { file: string; rows: number }
interface Edition { title: string; he: string; copyright: string; license: string }
interface TextMeta { source: string; files?: Files[]; maamarim?: string | string[]; version: string; version_he: string; copyright: string; license: string }
interface ClassRow { qid: string; status: string; lang: LangCode; audio_url: string; chapters: { sec: string; role: FollowRole | 'turns_to'; read_s: number }[] }
interface VisitRow { qid: string; s: number; e: number; sec: string; p: number; sure: boolean }
interface TextRow { work: string; section: string }
interface MaamarRow { work: string; section: string; part_he: string; part_en: string; title_he: string; sids: Sid[]; paras: number; verses?: number[]; edition?: Edition }

const lines = <T>(file: string): T[] => readFileSync(file, 'utf8').split('\n').filter((l) => l).map((l) => JSON.parse(l) as T);
const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;

const dotted = (sec: string): string => sec.replace(/[:/]/g, '.');

/** Path of a chapter's classes (`FollowChapter`) in the data build. */
export const followPath = (sec: string): string => `follow/${dotted(sec)}.json`;

/** Path of its text on the texts' Worker: `/tanya/likkutei_amarim.4.json`, from the ids alone, so that a page knows it without asking. */
export const textFile = (book: string, sec: string): string => `/${book}/${dotted(sec.slice(book.length + 1))}.json`;

/** The part of an address that names the group a text is under in its book's list (`ki-sisa` of `ki-sisa/2`): its id there. */
export const textGroup = (c: Pick<FollowChapter, 'sec' | 'book'>): string => (c.sec.slice(c.book.length + 1).split('/')[0] as string).replace(/_/g, '-');

/** The languages whose places may be shown. */
export function followLangs(sitesRoot: string, env: string | undefined = process.env['FOLLOW_LANGS']): LangCode[] {
  if (env !== undefined) return env.split(',').filter((x): x is LangCode => x === 'he' || x === 'yi' || x === 'en');
  const f = join(sitesRoot, 'config/follow.json');
  return existsSync(f) ? json<{ langs: LangCode[] }>(f).langs : [];
}

/** `/tanya/likkutei-amarim/4/text/` (`site:text` routes of minisites/sites/tanya/site.json), or null for what is not a chapter of a part. */
function tanyaPage(subjects: readonly Subject[], s: Subject | undefined): string | null {
  const part = s && s.parent !== null ? subjects[s.parent]?.sid.split('/')[1] : undefined;
  return s && part ? `/tanya/${part.replace(/_/g, '-')}/${s.slug.split('/').pop() as string}/text/` : null;
}

/** A book's chapters in order, with no class yet. */
function chaptersOf(texts: string, book: string, meta: TextMeta, subjects: readonly Subject[]): FollowChapter[] {
  const own: Edition = { title: meta.version, he: meta.version_he, copyright: meta.copyright, license: meta.license };
  const scan = meta.source === 'scan' ? { scan: true as const } : {};
  const common = (sec: string, n: number, { title, he, copyright, license } = own) =>
    ({ sec, book, n, file: textFile(book, sec), edition: { en: title, he }, copyright, license, ...scan, classes: [] });
  if (meta.maamarim) {
    const known = new Set(subjects.map((s) => s.sid));
    const { list, page } = BOOKS[book] ?? {};
    const at = page ?? ((section: string) => (list ? `${list.href}${section}/` : null));
    return [meta.maamarim].flat().flatMap((f) => lines<MaamarRow>(join(texts, f))).map((m, n) => ({
      ...common(`${m.work}:${m.section}`, n, m.edition), sids: m.sids.filter((s) => known.has(s)), title_he: m.title_he, part: { he: m.part_he, en: m.part_en },
      page: at(m.section.replace(/_/g, '-')), paras: m.paras, ...(m.verses ? { verses: m.verses } : {}),
    }));
  }
  const by = new Map(subjects.map((s) => [s.sid, s]));
  const paras = new Map<string, number>();
  for (const f of meta.files ?? []) for (const t of lines<TextRow>(join(texts, f.file))) paras.set(`${t.work}:${t.section}`, (paras.get(`${t.work}:${t.section}`) ?? 0) + 1);
  return [...paras].map(([sec, count], n) => ({ ...common(sec, n), sids: [`sec:${sec}`], title_he: null, part: null, page: tanyaPage(subjects, by.get(`sec:${sec}`)), paras: count }));
}

/** The folders with a book's places that are there, given ../texts. */
export function placeFolders(texts: string, book: string): string[] {
  const at = BOOKS[book];
  if (!at) return [];
  return [...(at.places ? [join(texts, 'data', at.places)] : []), ...(at.linked ?? []).map((f) => join(texts, '..', f)).filter((f) => existsSync(join(f, 'manifest.json')))];
}

export function buildFollow(sitesRoot: string, details: readonly RecordingDetail[], subjects: readonly Subject[], langs: readonly LangCode[]): FollowChapter[] {
  const texts = join(sitesRoot, TEXTS);
  if (!langs.length || !existsSync(join(texts, 'manifest.json'))) return [];
  const metas = json<{ texts: Record<string, TextMeta> }>(join(texts, 'manifest.json')).texts;
  const byUrl = new Map<string, RecordingDetail>();
  for (const d of details) if (d.canonical && d.play && !byUrl.has(d.play.url)) byUrl.set(d.play.url, d);
  return json<{ served: string[] }>(join(sitesRoot, 'config/follow.json')).served.flatMap((book) => {
    const [at, meta] = [BOOKS[book], metas[book]];
    if (!at || !meta) throw new Error(`config/follow.json: there is no book "${book}" in ${TEXTS}`);
    const tables = placeFolders(join(sitesRoot, '../texts'), book).map((root) => ({ root, files: json<{ files: { classes: Files[]; visits: Files[] } }>(join(root, 'manifest.json')).files }));
    const all = <T>(name: 'classes' | 'visits'): T[] => tables.flatMap(({ root, files }) => files[name].flatMap((f) => lines<T>(join(root, f.file))));
    const of = new Map<string, RecordingDetail>();
    const does = new Map<string, ClassRow['chapters']>();
    for (const c of all<ClassRow>('classes')) {
      const d = c.status === 'timed' && langs.includes(c.lang) ? byUrl.get(c.audio_url) : undefined;
      if (!d) continue;
      of.set(c.qid, d);
      does.set(c.qid, c.chapters);
    }
    const visits = new Map<string, VisitRow[]>();
    for (const v of all<VisitRow>('visits')) {
      if (!v.sure || !of.has(v.qid)) continue;
      const l = visits.get(v.qid);
      if (l) l.push(v);
      else visits.set(v.qid, [v]);
    }
    const chapters = chaptersOf(texts, book, meta, subjects);
    const bySec = new Map(chapters.map((c) => [c.sec, c]));
    for (const [qid, vs] of visits) {
      const d = of.get(qid) as RecordingDetail;
      const own = does.get(qid) as ClassRow['chapters'];
      for (const sec of new Set(vs.map((v) => v.sec))) {
        const role = own.find((c) => c.sec === sec)?.role;
        if (!role) throw new Error(`${book}: ${qid} has a place in ${sec} that its row does not list`);
        if (role === 'turns_to') continue;
        // Of several chapters a class is on, the one beside this comes first, then the one it reads longest.
        const n = bySec.get(sec)?.n ?? 0;
        const beside = (s: string): number => Number(Math.abs((bySec.get(s)?.n ?? -9) - n) === 1);
        const on = own.filter((c) => c.role === 'main').sort((a, b) => beside(b.sec) - beside(a.sec) || b.read_s - a.read_s)[0]?.sec;
        const stays: [number, number][] = [];
        vs.forEach((v, i) => {
          if (v.sec !== sec) return;
          const last = stays.at(-1);
          if (last && vs[i - 1]?.sec === sec) last[1] = Math.max(last[1], v.e);
          else stays.push([v.s, v.e]);
        });
        const away: [number, string][] = [];
        vs.forEach((v, i) => {
          if (v.sec !== sec && (i === 0 || vs[i - 1]?.sec !== v.sec)) away.push([v.s, v.sec]);
        });
        bySec.get(sec)?.classes.push({ o: d.o, role, ...(role !== 'main' && on ? { on } : {}), stays, visits: vs.filter((v) => v.sec === sec).map(({ s, e, p }) => ({ s, e, p })), away });
      }
    }
    for (const c of chapters) c.classes.sort((a, b) => a.o - b.o);
    return chapters;
  });
}
