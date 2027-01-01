/**
 * Loads `dist/data/v1/` (or the fixture) into memory with the field names of
 * `@tlt/data`'s types. Build-time only; the mini-site build never reads another
 * project's folder.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DATA_FILES,
  GUIDES_FILE,
  type BasiLegani,
  type CalendarCounts,
  type DetailChunk,
  type Guide,
  type FollowChapter,
  type HmCategory,
  type Luach,
  type Manifest,
  type NotesIndex,
  type RecordingNotes,
  type PassagesFile,
  type PiecePassages,
  type Piece,
  type RecordingDetail,
  type Series,
  type SiteConfig,
  type TanyaYomi,
  type TanyaYomiPortion,
  type Speaker,
  type Subject,
  type Unit,
  type AudioPolicy,
} from '@tlt/data/types';
import { CONFIG_DIR } from './paths';

export interface Model {
  dir: string;
  manifest: Manifest;
  rows: RecordingDetail[];
  byId: Map<string, RecordingDetail>;
  subjects: Subject[];
  bySid: Map<string, Subject>;
  /** Children of a subject index, sorted by `ord`. */
  children: Map<number, Subject[]>;
  speakers: Map<number, Speaker>;
  series: Map<string, Series>;
  units: Map<number, Unit>;
  pieces: Map<string, Piece>;
  hmCats: Map<number, HmCategory>;
  luach: Luach;
  counts: CalendarCounts;
  /** `basi-legani.json`; null in older builds and the fixture. */
  basiLegani: BasiLegani | null;
  /** Study guides (`guides.json`); empty in older builds and the fixture. */
  guides: Guide[];
  /** `calendar/tanya-yomi.json` (every Tanya Yomi portion); null when the manifest does not list it (older builds, the fixture). */
  tanyaYomi: TanyaYomi | null;
  /** `TanyaYomiPortion` by `tyid` (empty without `tanyaYomi`). */
  portionByTyid: Map<number, TanyaYomiPortion>;
  /** `follow/<chapter>.json` by `sec`, each book in its order: the classes that read from a chapter (empty while no language is open, and in stories and tests that build a Model by hand). */
  follow?: Map<string, FollowChapter>;
  site: SiteConfig;
  policy: AudioPolicy;
  /** Recordings with class notes, and the parts in each outline (`dist/notes/v1/index.json`); empty while none are published. */
  notes: ReadonlyMap<string, number>;
  /** One class's notes (`dist/notes/v1/<id>.json`), read when asked for; null when it has none. */
  note: (id: string) => RecordingNotes | null;
  /** The maamarim with a list of passages, by the key in their page's address (`dist/notes/v1/passages.json`). */
  passages: ReadonlyMap<string, PiecePassages>;
}

function json<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export function loadModel(dir: string): Model {
  const manifest = json<Manifest>(join(dir, DATA_FILES.manifest));
  const rows: RecordingDetail[] = [];
  const chunks = manifest.files.map((f) => f.path).filter((p) => p.startsWith('recordings/detail/')).sort();
  for (const c of chunks) rows.push(...json<DetailChunk>(join(dir, c)).rows);
  rows.forEach((r, i) => {
    if (r.o !== i) throw new Error(`detail rows out of order at ordinal ${i} (${r.id})`);
  });
  const subjects = json<Subject[]>(join(dir, DATA_FILES.subjects));
  const children = new Map<number, Subject[]>();
  for (const s of subjects) {
    if (s.parent === null) continue;
    const l = children.get(s.parent) ?? [];
    l.push(s);
    children.set(s.parent, l);
  }
  for (const l of children.values()) l.sort((a, b) => a.ord - b.ord || a.sid.localeCompare(b.sid));
  const tanyaYomi = manifest.files.some((f) => f.path === DATA_FILES.tanyaYomi) ? json<TanyaYomi>(join(dir, DATA_FILES.tanyaYomi)) : null;
  const notes = join(dir, '../../notes/v1/index.json');
  const passages = join(dir, '../../notes/v1/passages.json');
  return {
    dir,
    manifest,
    rows,
    byId: new Map(rows.map((r) => [r.id, r])),
    subjects,
    bySid: new Map(subjects.map((s) => [s.sid, s])),
    children,
    speakers: new Map(json<Speaker[]>(join(dir, DATA_FILES.speakers)).map((s) => [s.id, s])),
    series: new Map(json<Series[]>(join(dir, DATA_FILES.series)).map((s) => [s.id, s])),
    units: new Map(json<Unit[]>(join(dir, DATA_FILES.units)).map((u) => [u.uid, u])),
    pieces: new Map(json<Piece[]>(join(dir, DATA_FILES.pieces)).map((p) => [p.sid, p])),
    hmCats: new Map(json<HmCategory[]>(join(dir, DATA_FILES.hmCategories)).map((c) => [c.id, c])),
    luach: json<Luach>(join(dir, DATA_FILES.luach)),
    counts: json<CalendarCounts>(join(dir, DATA_FILES.calendarCounts)),
    basiLegani: manifest.files.some((f) => f.path === DATA_FILES.basiLegani) ? json<BasiLegani>(join(dir, DATA_FILES.basiLegani)) : null,
    guides: manifest.files.some((f) => f.path === GUIDES_FILE) ? json<Guide[]>(join(dir, GUIDES_FILE)) : [],
    tanyaYomi,
    portionByTyid: new Map((tanyaYomi?.portions ?? []).map((p) => [p.tyid, p])),
    follow: new Map(manifest.files.filter((f) => f.path.startsWith('follow/')).map((f) => json<FollowChapter>(join(dir, f.path))).sort((a, b) => a.book.localeCompare(b.book) || a.n - b.n).map((c) => [c.sec, c])),
    site: json<SiteConfig>(join(CONFIG_DIR, 'site.json')),
    // The notes lie beside the data they were built with: dist/notes/v1 for dist/data/v1.
    notes: existsSync(notes) ? new Map(Object.entries(json<NotesIndex>(notes).parts)) : new Map<string, number>(),
    note: (id) => {
      const f = join(dir, '../../notes/v1', `${id}.json`);
      return existsSync(f) ? json<RecordingNotes>(f) : null;
    },
    passages: new Map((existsSync(passages) ? json<PassagesFile>(passages) : []).map((p) => [p.piece, p])),
    policy: json<AudioPolicy>(join(CONFIG_DIR, 'audio-policy.json')),
  };
}
