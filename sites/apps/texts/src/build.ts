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
import type { FollowRead, LangCode } from '@tlt/data/types';
import type { Credit, TextBook, TextChapter, TextIndex } from './types';

interface Files { file: string }
interface TextRow { work: string; section: string; p: number; id: string; text: string; breaks?: number[] }
interface TextMeta { files?: Files[]; maamarim?: string; text_id: string; package: string; source: string; version: string; copyright: string; license: string }
interface ClassRow { qid: string; status: string; lang: LangCode; audio_url: string; audio_sha256: string }
interface VisitRow { qid: string; s: number; e: number; sec: string; p: number; sure: boolean; reads: FollowRead[] }
interface Maamar { work: string; section: string; title_he: string }

/** Where each book's places are, in texts/data. */
const PLACES: Readonly<Record<string, string>> = { tanya: 'follow', torah_or: 'follow_torah_or', likkutei_torah: 'follow_likkutei_torah', derech_mitzvosecha: 'follow_derech_mitzvosecha' };

const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const lines = <T>(file: string): T[] => readFileSync(file, 'utf8').split('\n').filter((l) => l).map((l) => JSON.parse(l) as T);
const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');

/** The same hash as `text_id` in texts/scripts/books.py (Python writes a space after each comma). */
export function textId(rows: readonly Pick<TextRow, 'work' | 'section' | 'p' | 'text'>[]): string {
  return sha256(rows.map((r) => `[${[r.work, r.section, r.p, r.text].map((x) => JSON.stringify(x)).join(', ')}]`).join('')).slice(0, 16);
}

export function buildBook(texts: string, book: string, langs: readonly LangCode[]): { meta: Omit<TextBook, 'chapters'>; chapters: TextChapter[] } {
  const folder = PLACES[book];
  const meta = json<{ texts: Record<string, TextMeta> }>(join(texts, 'data/manifest.json')).texts[book];
  if (!folder || !meta) throw new Error(`no book "${book}"`);
  const kept = join(texts, `work/${book}.jsonl`);
  if (!meta.files && !existsSync(kept)) throw new Error(`${book}: its text is not in the repository; run texts/scripts/fetch.py and build_maamarim.py`);
  const rows = meta.files ? meta.files.flatMap((f) => lines<TextRow>(join(texts, 'data', f.file))) : lines<TextRow>(kept);
  const at = join(texts, 'data', folder);
  const places = json<{ text_id: string; files: { classes: Files[]; visits: Files[] } }>(join(at, 'manifest.json'));
  const id = textId(rows);
  if (id !== places.text_id) throw new Error(`${book}: the text is ${id}, but the places are in ${places.text_id}; run texts/scripts/update.py`);

  const titles = new Map((meta.maamarim ? lines<Maamar>(join(texts, 'data', meta.maamarim)) : []).map((m) => [`${m.work}:${m.section}`, m.title_he]));
  const credit: Credit = { source: meta.source, edition: meta.version, copyright: meta.copyright, license: meta.license };
  const chapters = new Map<string, TextChapter>();
  for (const { work, section, p, id: line, text, breaks } of rows) {
    const sec = `${work}:${section}`;
    let c = chapters.get(sec);
    if (!c) chapters.set(sec, (c = { sec, title_he: titles.get(sec) ?? null, text_id: id, credit, lines: [], classes: [] }));
    c.lines.push({ id: line, p, text, ...(breaks ? { breaks } : {}) });
  }

  const open = new Map(places.files.classes.flatMap((f) => lines<ClassRow>(join(at, f.file)))
    .filter((c) => c.status === 'timed' && langs.includes(c.lang)).map((c) => [c.qid, c]));
  for (const v of places.files.visits.flatMap((f) => lines<VisitRow>(join(at, f.file)))) {
    const c = open.get(v.qid);
    if (!v.sure || !c) continue;
    const chapter = chapters.get(v.sec);
    if (!chapter) throw new Error(`${book}: ${v.qid} is in ${v.sec}, which is not in the text`);
    let k = chapter.classes.find((x) => x.qid === v.qid);
    if (!k) chapter.classes.push((k = { qid: c.qid, lang: c.lang, audio_url: c.audio_url, audio_sha256: c.audio_sha256, visits: [] }));
    k.visits.push({ s: v.s, e: v.e, p: v.p, reads: v.reads });
  }
  return { meta: { book, package: meta.package, text_id: id, credit }, chapters: [...chapters.values()] };
}

/** `/tanya/likkutei_amarim.4.1a2b3c4d5e.json`: another content is another address, so a copy may be kept for good. */
export function fileOf(book: string, sec: string, body: string): string {
  return `/${book}/${sec.replace(`${book}/`, '').replace(`${book}:`, '').replace(/[:/]/g, '.')}.${sha256(body).slice(0, 10)}.json`;
}

const HEADERS = `/*
  Access-Control-Allow-Origin: *
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
/index.json
  Cache-Control: public, max-age=300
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
        const file = fileOf(book, c.sec, body);
        mkdirSync(dirname(join(out, file)), { recursive: true });
        writeFileSync(join(out, file), body);
        return { sec: c.sec, title_he: c.title_he, file, classes: c.classes.length };
      }),
    });
  }
  writeFileSync(join(out, 'index.json'), JSON.stringify(index));
  writeFileSync(join(out, '_headers'), HEADERS + books.map((b) => `/${b}/*\n  Cache-Control: public, max-age=31536000, immutable\n`).join(''));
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
