/**
 * Writes the data that the phone app downloads (../README.md): everything it shows but the audio. It only carries fields
 * through: what is missing here is missing from the data.
 *
 *   npm run build:app-data     after build:data, fetch:texts and build:texts
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { DATA_FILES, LINE_GUIDES_FILE } from '@tlt/data/types';
import { SOURCES, sourcesIn } from '@tlt/data/sources';
import type {
  AudioIndex, ClassRound, DetailChunk, FollowChapter, FollowVisit, LineClip, LineGuide, LineGuideChapter, Manifest, NoteSection, Piece, RecordingIndex, RecordingNotes, RetiredSeries, Series, Speaker, Subject, TextChapter, Unit,
} from '@tlt/data/types';
import { hebNum } from '@tlt/ui/lang';
import { notice } from '@tlt/ui/notes';
import {
  APP_SCHEMA, type AppBook, type AppCatalog, type AppChapterText, type AppClip, type AppContents, type AppGroup, type AppGuide, type AppGuides, type AppManifest, type AppNotes, type AppPlace, type AppRound, type AppStay, type AppTextNode,
} from './types';

const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const sha256 = (b: string | Buffer): string => createHash('sha256').update(b).digest('hex');

/**
 * Where one file ends and the next begins. A file is closed after an id whose hash says so, one in `every`, once it holds
 * `min`; and at `max` whatever its ids are. So a class or a chapter that is added, taken out or grows changes the file it is
 * in and seldom more than the next one: with a fixed count in each, all the files after it would change, and every phone
 * would download them again.
 */
export interface Cut { min: number; max: number; every: number }
export const closes = (id: string, size: number, cut: Cut): boolean =>
  size >= cut.max || (size >= cut.min && parseInt(sha256(id).slice(0, 8), 16) % cut.every === 0);

/** Classes in a file of notes: small enough to open in a moment, large enough to compress well. */
const NOTES_CUT: Cut = { min: 12, max: 64, every: 20 };
/** Bytes of text and places in a file, before compression. A chapter is never cut. */
const TEXT_CUT: Cut = { min: 300_000, max: 900_000, every: 4 };
/** The same of study guides. */
const GUIDE_CUT: Cut = { min: 200_000, max: 500_000, every: 2 };

/**
 * Uploads that are no class: Heichal Menachem's site has three sample sound files (`sample-15s.mp3`, `sample-9s.mp3`,
 * `sample-12s.mp3`), titled test_item, testing and testing_2, in the series "A Nigun is Forever".
 */
const NOT_CLASSES: ReadonlySet<string> = new Set(['20329', '20330', '20331']);

/** Subjects a reader can browse: not the free tags, nor pieces that are only a folder or a misread title. */
function browsable(s: Subject, kinds: ReadonlyMap<string, Piece['kind']>): boolean {
  if (s.facet === 'tag') return false;
  const kind = kinds.get(s.sid);
  return s.facet !== 'piece' || kind === 'maamar' || kind === 'sicha';
}

export interface Inputs {
  index: RecordingIndex; audio: AudioIndex; subjects: Subject[]; speakers: Speaker[]; series: Series[]; units: Unit[]; pieces: Piece[]; manifest: Manifest; retired: RetiredSeries[];
  /** By ordinal. */
  rounds: ReadonlyMap<number, ClassRound>;
}

/** The catalog, and the number in it of each of the archive's recordings (by ordinal). */
export function catalogOf(d: Inputs): { catalog: AppCatalog; at: Map<number, number> } {
  const { index, audio } = d;
  // What the archive counts, once each, and only what plays. A piece of a recording is inside that recording.
  const rows: number[] = [];
  for (let o = 0; o < index.n; o++) {
    if (index.c[o] == null && !index.dup?.[o] && index.pc?.[o] == null && audio.pu[o] != null && !NOT_CLASSES.has(String(index.id[o]))) rows.push(o);
  }
  const at = new Map(rows.map((o, i) => [o, i]));

  const kinds = new Map(d.pieces.map((p) => [p.sid, p.kind]));
  const keep = new Set<number>();
  for (const o of rows) {
    for (const f of index.f[o] ?? []) {
      for (let i: number | null = f; i !== null && !keep.has(i); i = d.subjects[i]?.parent ?? null) {
        const s = d.subjects[i];
        if (s && browsable(s, kinds)) keep.add(i);
      }
    }
  }
  const subjects = [...keep].sort((a, b) => a - b);
  const subjectAt = new Map(subjects.map((i, n) => [i, n]));
  const sidAt = new Map(subjects.map((i, n) => [d.subjects[i]!.sid, n]));

  // A recording is in one group: its series, or the class it is a part of.
  const groups: AppGroup[] = [];
  const groupOf = new Map<number, number>();
  const add = (id: string, title: string | null | undefined, members: readonly number[], own: (o: number) => boolean): void => {
    const r = members.filter((o) => at.has(o) && !groupOf.has(o) && own(o));
    if (r.length < 2 || !title) return;
    for (const o of r) groupOf.set(o, groups.length);
    groups.push({ id, t: title, r: r.map((o) => at.get(o)!) });
  };
  for (const s of d.series) add(`s-${s.id}`, s.name, s.r, (o) => index.se[o] === s.id);
  for (const u of d.units) add(`c-${u.uid}`, u.title, u.r, (o) => index.u[o] === u.uid);

  const rounds: AppRound[] = [];
  const roundAt = new Map<string, number>();
  const roundOf = rows.map((o) => {
    const r = d.rounds.get(o);
    const s = r && index.sp[o] != null ? sidAt.get(r.about) : undefined;
    if (!r || s === undefined) return null;
    const key = `${r.about}|${r.key}|${r.he}|${r.ord}`;
    if (!roundAt.has(key)) {
      roundAt.set(key, rounds.length);
      rounds.push({ id: r.key, name: [r.en, r.he], about: s, ord: r.ord });
    }
    return roundAt.get(key)!;
  });

  const moved: AppCatalog['moved'] = { recordings: {}, groups: {} };
  for (let o = 0; o < index.n; o++) {
    let to = index.c[o];
    while (to != null && index.c[to] != null) to = index.c[to];
    if (to != null && at.has(to)) moved.recordings[String(index.id[o])] = String(index.id[to]);
  }
  const groupIds = new Set(groups.map((g) => g.id));
  for (const s of d.retired) if (groupIds.has(`s-${s.to}`)) moved.groups[`s-${s.id}`] = `s-${s.to}`;

  const used = new Set(rows.map((o) => index.sp[o]));
  const pick = <T>(column: readonly T[]): T[] => rows.map((o) => column[o]!);
  return {
    at,
    catalog: {
      schema: APP_SCHEMA,
      subjects: subjects.map((i) => {
        const s = d.subjects[i]!;
        // The app lists every Rebbe's sefarim together, where "Sefer HaMaamarim" alone could be any of four Rebbeim's.
        const whose = s.facet === 'work' && s.parent !== null && d.subjects[s.parent]?.facet === 'rebbe';
        const short = !whose && s.short && (s.short.en || s.short.he) ? { short: [s.short.en, s.short.he] as const } : {};
        return { id: s.sid, facet: s.facet, name: [s.label_en, s.label_he] as const, ...short, parent: s.parent === null ? null : (subjectAt.get(s.parent) ?? null), ord: s.ord };
      }),
      speakers: d.speakers.filter((s) => used.has(s.id)).map((s) => ({ id: s.id, name: [s.name_en, s.name_he] as const, role: s.role })),
      groups,
      rounds,
      moved,
      play_bases: audio.play_bases,
      link_bases: audio.link_bases,
      sources: sourcesIn(d.manifest.counts.by_src).map((s) => ({ name: [SOURCES[s.src].name.en, SOURCES[s.src].name.he] as const, url: s.url })),
      recordings: {
        id: pick(index.id), title: pick(index.t), speaker: pick(index.sp), seconds: pick(index.d), lang: pick(index.l), part: pick(index.p),
        subjects: rows.map((o) => (index.f[o] ?? []).flatMap((f) => subjectAt.get(f) ?? [])),
        group: rows.map((o) => groupOf.get(o) ?? null),
        round: roundOf,
        play_base: pick(audio.pb).map((b) => b!), play: pick(audio.pu).map((u) => u!), link_base: pick(audio.lb), link: pick(audio.lu),
        notes: rows.map(() => null),
      },
    },
  };
}

const section = (o: NoteSection): AppNotes['outline'][number] => [o.s, o.title, o.gist];

/** Of a class's notes, what the app shows: no table of moments but the stories. Null when nothing is left to read. */
export function notesOf(n: RecordingNotes): AppNotes | null {
  const words = notice(n);
  const out: AppNotes = {
    notice: [`${words.lead[0]} ${words.full[0]}`, `${words.lead[1]} ${words.full[1]}`],
    langs: n.langs,
    summary: n.summary,
    outline: n.outline.map(section),
    questions: n.questions.map((q) => [q.s, q.q]),
    stories: n.moments.filter((m) => m.kind === 'story' && m.gist && m.extent !== 'alluded').map((m) => [m.s, m.title, m.gist!]),
  };
  return out.summary || out.outline.length || out.questions.length || out.stories.length ? out : null;
}

/** A line as the app draws it. The app has no field for a verse's number, so it is in front of its words. */
export const lineOf = (l: TextChapter['lines'][number]): AppChapterText['lines'][number] =>
  l.breaks || l.by ? [l.id, l.text, 1] : [l.id, l.verse === undefined ? l.text : `(${hebNum(l.verse)}) ${l.text}`];

/**
 * A class's stays on a chapter's lines (`visits`, of the site's data), each with the words read in it (`timed`, of the text's own
 * file: the same stays in the same order). The characters count in the line as `lineOf` has it, with a verse's number in front.
 */
export function staysOf(sec: string, visits: FollowChapter['classes'][number]['visits'], timed: readonly FollowVisit[], lines: TextChapter['lines']): AppStay[] {
  const at = new Map(lines.map((l, i) => [l.p, { i, by: lineOf(l)[1].length - l.text.length }]));
  if (timed.length !== visits.length) throw new Error(`${sec}: ${visits.length} stays of a class, but ${timed.length} in its text; run build:texts`);
  return visits.map((v, n) => {
    const t = timed[n]!;
    const line = at.get(v.p);
    if (!line || t.s !== v.s || t.p !== v.p) throw new Error(`${sec}: a class's stay at ${v.s} is not in its text; run build:texts`);
    return [v.s, v.e, line.i, t.reads.map(([s, e, c0, c1]) => [s, e, c0 + line.by, c1 + line.by] as const)];
  });
}

/** A teacher's study guide of a chapter. `lines`: the ids of the chapter's lines; `has`: whether the catalog has a recording. */
export function guideOf(speaker: number, c: LineGuideChapter, lines: ReadonlySet<string>, has: (id: string) => boolean): AppGuide {
  const classes: (readonly [string, number | null, number | null, string | null])[] = c.classes.map((k) => [k.id, k.s, k.e, k.on]);
  const n = new Map(classes.map(([id], i) => [id, i]));
  const clip = (a: LineClip): AppClip => {
    if (!n.has(a.id)) n.set(a.id, classes.push([a.id, null, null, null]) - 1);
    return [n.get(a.id)!, a.s, a.e];
  };
  const sections = c.sections.map((s) => ({
    title: s.title, summary: s.summary,
    passages: s.passages.map((p) => {
      const lost = [...p.lines, ...p.phrases.flatMap((x) => x.lines)].find((l) => !lines.has(l));
      if (lost) throw new Error(`${c.sec}: its study guide is on the line ${lost}, which is not in its text`);
      return {
        lines: p.lines, ...(p.skip ? { skip: p.skip } : {}),
        ...(p.phrases.length ? { phrases: p.phrases.map((x) => (x.at ? [x.he, x.lines, x.en ?? '', clip(x.at)] as const : x.en ? [x.he, x.lines, x.en] as const : [x.he, x.lines] as const)) } : {}),
        blocks: p.blocks.map((b) => ({ ...b, audio: b.audio.map(clip) })),
      };
    }),
  }));
  const gone = classes.find(([id]) => !has(id));
  if (gone) throw new Error(`${c.sec}: its study guide has the class ${gone[0]}, which is not in the catalog`);
  return { speaker, title: c.title, overview: c.overview, classes, sections };
}

/** The contents of a book: its chapters under the parts, and in the Rambam the halachos, that the data files them under. */
export function contentsOf(book: string, chapters: readonly FollowChapter[], subjects: readonly Subject[], place: (sec: string) => AppPlace): AppBook {
  const bySid = new Map(subjects.map((s) => [s.sid, s]));
  const top = bySid.get(`work:${book}`);
  const first = chapters[0];
  if (!top || !first) throw new Error(`${book}: not a work with chapters`);
  const nodes: AppTextNode[] = [];
  const child = (list: AppTextNode[], id: string, name: readonly [string | null, string | null]): AppTextNode => {
    let n = list.find((x) => x.id === id);
    if (!n) list.push((n = { id, name, nodes: [], chapters: [] }));
    return n;
  };
  for (const c of chapters) {
    const subject = c.sids.map((s) => bySid.get(s)).find((s) => s?.facet === 'section');
    const parent = subject?.parent == null ? undefined : subjects[subject.parent];
    // Tanya's parts are works of their own; elsewhere the part is the chapter's own field.
    const part = c.part ? child(nodes, `${book}/${c.part.en}`, [c.part.en, c.part.he]) : child(nodes, parent!.sid, [parent!.label_en, parent!.label_he]);
    const numbered = subject?.n != null;
    // The Rambam's halachos are under their sefer. Tehillim's five books are the parent and the part both.
    const under = c.part && numbered && parent?.facet === 'section' && parent.label_en !== c.part.en ? child(part.nodes, parent.sid, [parent.label_en, parent.label_he]) : part;
    under.chapters.push({
      sec: c.sec,
      // An introduction goes by the archive's name for it, which is in both languages; a maamar by its first words.
      name: numbered || !c.title_he || subject?.level === 'front_matter' ? [subject?.label_en ?? null, subject?.label_he ?? c.title_he] : [null, c.title_he],
      n: numbered ? subject.n! : null,
      ...place(c.sec),
    });
  }
  return {
    id: book, name: [top.label_en, top.label_he], nodes,
    credits: [...new Map(chapters.map((c) => [c.edition.en, { edition: [c.edition.en, c.edition.he] as const, copyright: c.copyright, license: c.license }])).values()],
  };
}

/** Where a file is served, under the version's folder. Named by its content, so an address never gives something else. */
const fileAt = (sum: string): string => `files/${sum}.json.gz`;

/** The app asks for the manifest each time it starts, and may keep any other file for good. */
const HEADERS = `/*
  Access-Control-Allow-Origin: *
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
/v${APP_SCHEMA}/manifest.json
  Cache-Control: no-cache
/v${APP_SCHEMA}/files/*
  Cache-Control: public, max-age=31536000, immutable
`;

export function build(data: string, notes: string, texts: string, out: string): AppManifest {
  const v1 = <T>(file: string): T => json<T>(join(data, file));
  const rounds = new Map<number, ClassRound>();
  const d: Inputs = {
    rounds,
    index: v1('recordings/index.json'), audio: v1('recordings/audio.json'), subjects: v1('subjects.json'), speakers: v1('speakers.json'),
    series: v1('series.json'), units: v1('units.json'), pieces: v1('pieces.json'), manifest: v1('manifest.json'),
    retired: existsSync(join(data, DATA_FILES.seriesRetired)) ? v1(DATA_FILES.seriesRetired) : [],
  };
  for (const f of readdirSync(join(data, 'recordings/detail'))) {
    for (const r of v1<DetailChunk>(`recordings/detail/${f}`).rows) if (r.round) rounds.set(r.o, r.round);
  }
  const { catalog, at } = catalogOf(d);

  const root = join(out, `v${APP_SCHEMA}`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(root, 'files'), { recursive: true });
  const files: AppManifest['files'] = [];
  const write = (path: string, value: unknown): void => {
    const body = gzipSync(JSON.stringify(value), { level: 9 });
    const sum = sha256(body);
    writeFileSync(join(root, fileAt(sum)), body);
    files.push({ path, bytes: body.length, sha256: sum });
  };

  // The notes, in the catalog's order: a series' classes are often neighbours there.
  let pack: Record<string, AppNotes> = {};
  let packs = 0;
  let noted = 0;
  const closeNotes = (): void => {
    if (Object.keys(pack).length === 0) return;
    write(`notes/${packs++}.json`, pack);
    pack = {};
  };
  catalog.recordings.id.forEach((id, i) => {
    const file = join(notes, `${id}.json`);
    const n = existsSync(file) ? notesOf(json<RecordingNotes>(file)) : null;
    if (!n) return;
    catalog.recordings.notes[i] = packs;
    pack[id] = n;
    noted++;
    if (closes(id, Object.keys(pack).length, NOTES_CUT)) closeNotes();
  });
  closeNotes();

  // The texts, with the classes' places in them.
  const byBook = new Map<string, FollowChapter[]>();
  for (const f of readdirSync(join(data, 'follow')).sort()) {
    const c = v1<FollowChapter>(`follow/${f}`);
    byBook.set(c.book, [...(byBook.get(c.book) ?? []), c]);
  }
  // When each class first reads anything, in any book.
  const start = new Map<number, number>();
  const firstOf = (k: FollowChapter['classes'][number]): number => Math.min(...k.visits.map((v) => v.s));
  for (const c of [...byBook.values()].flat()) for (const k of c.classes) start.set(k.o, Math.min(start.get(k.o) ?? Infinity, firstOf(k)));
  const contents: AppContents = { books: [] };
  // The study guides that are on the lines of a chapter, the teachers in the order the source has them.
  const lineGuides = existsSync(join(data, LINE_GUIDES_FILE)) ? v1<LineGuide[]>(LINE_GUIDES_FILE) : [];
  const ids = new Set(catalog.recordings.id);
  const words = notice({ map: false, rough: false });
  let guidePacks = 0;
  let guided: Record<string, AppGuides> = {};
  let guidedSize = 0;
  const closeGuides = (): void => {
    if (guidedSize === 0) return;
    write(`guides/${guidePacks++}.json`, guided);
    guided = {};
    guidedSize = 0;
  };
  let textPacks = 0;
  let open: Record<string, AppChapterText> = {};
  let size = 0;
  const closeText = (): void => {
    if (size === 0) return;
    write(`texts/${textPacks++}.json`, open);
    open = {};
    size = 0;
  };
  for (const { book } of json<{ books: { book: string }[] }>(join(texts, 'index.json')).books) {
    const chapters = (byBook.get(book) ?? []).sort((a, b) => a.n - b.n);
    const places = new Map<string, AppPlace>();
    for (const c of chapters) {
      const text = json<TextChapter>(join(texts, c.file));
      const timed = new Map(text.classes.map((k) => [k.audio_url, k.visits]));
      const here = c.classes.flatMap((k) => {
        const i = at.get(k.o);
        return i === undefined ? [] : [{ i, visits: k.visits }];
      });
      const stays = here.map(({ i, visits }) => {
        const url = catalog.play_bases[catalog.recordings.play_base[i]!]! + catalog.recordings.play[i]!;
        return staysOf(c.sec, visits, timed.get(url) ?? [], text.lines);
      });
      const value: AppChapterText = { lines: text.lines.map(lineOf), stays };
      open[c.sec] = value;
      size += Buffer.byteLength(JSON.stringify(value));
      const guides = lineGuides.flatMap((g) => g.chapters.filter((k) => k.sec === c.sec).map((k) => guideOf(g.speaker_id, k, new Set(text.lines.map((l) => l.id)), (id) => ids.has(id))));
      const guidesIn = guides.length ? { guides: guidePacks } : {};
      if (guides.length) {
        guided[c.sec] = { notice: [`${words.lead[0]} ${words.full[0]}`, `${words.lead[1]} ${words.full[1]}`], guides };
        guidedSize += Buffer.byteLength(JSON.stringify(guided[c.sec]));
        if (closes(c.sec, guidedSize, GUIDE_CUT)) closeGuides();
      }
      const over = c.classes.flatMap((k) => (k.role === 'runs_on' && k.on && at.has(k.o) ? [[at.get(k.o)!, k.on] as const] : []));
      places.set(c.sec, {
        pack: textPacks, classes: here.map(({ i }) => i),
        opens: c.classes.flatMap((k) => (at.has(k.o) && firstOf(k) === start.get(k.o) ? [at.get(k.o)!] : [])),
        ...(over.length ? { over } : {}), ...guidesIn,
      });
      if (closes(c.sec, size, TEXT_CUT)) closeText();
    }
    contents.books.push(contentsOf(book, chapters, d.subjects, (sec) => places.get(sec)!));
  }
  closeText();
  closeGuides();

  write('contents.json', contents);
  write('catalog.json', catalog);
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  const manifest: AppManifest = {
    schema: APP_SCHEMA, build: sha256(files.map((f) => `${f.path} ${f.sha256}`).join('\n')).slice(0, 16), files,
    counts: { recordings: catalog.recordings.id.length, notes: noted, chapters: contents.books.reduce((n, b) => n + (byBook.get(b.id)?.length ?? 0), 0) },
  };
  writeFileSync(join(root, 'manifest.json'), JSON.stringify(manifest));
  writeFileSync(join(out, '_headers'), HEADERS);
  return manifest;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = resolve(import.meta.dirname, '../../../dist');
  const m = build(join(dist, 'data/v1'), join(dist, 'notes/v1'), join(dist, 'texts'), join(dist, 'app'));
  const mb = m.files.reduce((n, f) => n + f.bytes, 0) / 1e6;
  console.log(`${m.counts.recordings} recordings, ${m.counts.notes} with notes, ${m.counts.chapters} chapters: ${m.files.length} files, ${mb.toFixed(1)} MB`);
}
