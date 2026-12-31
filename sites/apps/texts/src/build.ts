/**
 * Writes `dist/texts/`: for each chapter or maamar one file with its text and the classes' places in it, and `index.json`.
 *
 *   npm run build:texts                       the books in config/follow.json `served`
 *   TEXTS_BOOKS=tanya,torah_or npm run …      others, for a look on your own machine
 *
 * The text of Torah Or is not in the repository: `python3 texts/scripts/fetch.py` and `build_maamarim.py` make it first.
 * Places are characters of one version of a text, so a build stops when text and places are not of the same version.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOKS, placeFolders, textFile } from '@tlt/data/follow';
import type { FollowRead, LangCode, TextChapter, TextCredit } from '@tlt/data/types';
import type { TextBook, TextIndex } from './types';

interface Files { file: string }
interface TextRow { work: string; section: string; p: number; id: string; text: string; breaks?: number[]; verse?: number; by?: 'rashi' }
interface TextMeta { files?: Files[]; maamarim?: string | string[]; text_id: string; package: string; source: string; version: string; copyright: string; license: string }
interface ClassRow { qid: string; status: string; lang: LangCode; audio_url: string; audio_sha256: string | null; chapters: { sec: string; role: string }[] }
interface VisitRow { qid: string; s: number; e: number; sec: string; p: number; sure: boolean; reads: FollowRead[] }
interface Maamar { work: string; section: string; title_he: string; edition?: { title: string; copyright: string; license: string } }

const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const lines = <T>(file: string): T[] => readFileSync(file, 'utf8').split('\n').filter((l) => l).map((l) => JSON.parse(l) as T);
const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');

/** The same hash as `text_id` in texts/scripts/books.py (Python writes a space after each comma). */
export function textId(rows: readonly Pick<TextRow, 'work' | 'section' | 'p' | 'text'>[]): string {
  return sha256(rows.map((r) => `[${[r.work, r.section, r.p, r.text].map((x) => JSON.stringify(x)).join(', ')}]`).join('')).slice(0, 16);
}

export function buildBook(texts: string, book: string, langs: readonly LangCode[]): { meta: Omit<TextBook, 'chapters'>; chapters: TextChapter[] } {
  const meta = json<{ texts: Record<string, TextMeta> }>(join(texts, 'data/manifest.json')).texts[book];
  if (!BOOKS[book] || !meta) throw new Error(`no book "${book}"`);
  const kept = join(texts, `work/${book}.jsonl`);
  if (!meta.files && !existsSync(kept)) throw new Error(`${book}: its text is not in the repository; run texts/scripts/fetch.py and build_maamarim.py`);
  const rows = meta.files ? meta.files.flatMap((f) => lines<TextRow>(join(texts, 'data', f.file))) : lines<TextRow>(kept);
  const id = textId(rows);
  const tables = placeFolders(texts, book).map((at) => ({ at, ...json<{ text_id: string; built_by?: string; files: { classes: Files[]; visits: Files[] } }>(join(at, 'manifest.json')) }));
  for (const t of tables) if (id !== t.text_id) throw new Error(`${book}: the text is ${id}, but the places in ${t.at} are in ${t.text_id}; run ${t.built_by ?? 'texts/scripts/update.py'}`);
  const all = <T>(name: 'classes' | 'visits'): T[] => tables.flatMap(({ at, files }) => files[name].flatMap((f) => lines<T>(join(at, f.file))));

  const maamarim = new Map([meta.maamarim ?? []].flat().flatMap((f) => lines<Maamar>(join(texts, 'data', f))).map((m) => [`${m.work}:${m.section}`, m]));
  const credit: TextCredit = { source: meta.source, edition: meta.version, copyright: meta.copyright, license: meta.license };
  const chapters = new Map<string, TextChapter>();
  for (const { work, section, p, id: line, text, breaks, verse, by } of rows) {
    const sec = `${work}:${section}`;
    let c = chapters.get(sec);
    if (!c) {
      const m = maamarim.get(sec);
      const of = m?.edition ? { source: meta.source, edition: m.edition.title, copyright: m.edition.copyright, license: m.edition.license } : credit;
      chapters.set(sec, (c = { sec, title_he: m?.title_he ?? null, text_id: id, credit: of, lines: [], classes: [] }));
    }
    c.lines.push({ id: line, p, text, ...(breaks ? { breaks } : {}), ...(verse ? { verse } : {}), ...(by ? { by } : {}) });
  }

  const open = new Map(all<ClassRow>('classes')
    .filter((c) => c.status === 'timed' && langs.includes(c.lang)).map((c) => [c.qid, c]));
  for (const v of all<VisitRow>('visits')) {
    const c = open.get(v.qid);
    // A class that only refers to a chapter is not one on it (../../../texts/docs/follow-roles.md).
    if (!v.sure || !c || c.chapters.find((x) => x.sec === v.sec)?.role === 'turns_to') continue;
    const chapter = chapters.get(v.sec);
    if (!chapter) throw new Error(`${book}: ${v.qid} is in ${v.sec}, which is not in the text`);
    let k = chapter.classes.find((x) => x.qid === v.qid);
    if (!k) chapter.classes.push((k = { qid: c.qid, lang: c.lang, audio_url: c.audio_url, audio_sha256: c.audio_sha256, visits: [] }));
    k.visits.push({ s: v.s, e: v.e, p: v.p, reads: v.reads });
  }
  return { meta: { book, package: meta.package, text_id: id, credit }, chapters: [...chapters.values()] };
}

const HEADERS = `/*
  Access-Control-Allow-Origin: *
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
  Cache-Control: public, max-age=300, stale-while-revalidate=86400
`;

export function build(texts: string, out: string, books: readonly string[], langs: readonly LangCode[]): TextIndex {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const index: TextIndex = { books: [] };
  for (const book of books) {
    const { meta, chapters } = buildBook(texts, book, langs);
    index.books.push({
      ...meta,
      chapters: chapters.map((c) => {
        const body = JSON.stringify(c);
        const file = textFile(book, c.sec);
        mkdirSync(dirname(join(out, file)), { recursive: true });
        writeFileSync(join(out, file), body);
        return { sec: c.sec, title_he: c.title_he, file, classes: c.classes.length };
      }),
    });
  }
  writeFileSync(join(out, 'index.json'), JSON.stringify(index));
  writeFileSync(join(out, '_headers'), HEADERS);
  return index;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sites = resolve(import.meta.dirname, '../../..');
  const config = json<{ langs: LangCode[]; served: string[] }>(join(sites, 'config/follow.json'));
  const books = process.env['TEXTS_BOOKS']?.split(',') ?? config.served;
  for (const b of build(join(sites, '../texts'), join(sites, 'dist/texts'), books, config.langs).books) {
    console.log(`${b.book}: ${b.chapters.length} files, ${b.chapters.reduce((n, c) => n + c.classes, 0)} classes in them, ${b.package}`);
  }
}
