/**
 * Loads `dist/data/v1/` (or the fixture) into memory with the field names of
 * `@tlt/data`'s types. Build-time only; the mini-site build never reads another
 * project's folder.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DATA_FILES,
  type CalendarCounts,
  type DetailChunk,
  type FollowChapter,
  type HmCategory,
  type Luach,
  type Manifest,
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
  /** `calendar/tanya-yomi.json` (every Tanya Yomi portion); null when the manifest does not list it (older builds, the fixture). */
  tanyaYomi: TanyaYomi | null;
  /** `TanyaYomiPortion` by `tyid` (empty without `tanyaYomi`). */
  portionByTyid: Map<number, TanyaYomiPortion>;
  /** `follow/<chapter>.json` by chapter sid: the text and the classes' places in it (empty while no language is open, and in stories and tests that build a Model by hand). */
  follow?: Map<string, FollowChapter>;
  site: SiteConfig;
  policy: AudioPolicy;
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
    tanyaYomi,
    portionByTyid: new Map((tanyaYomi?.portions ?? []).map((p) => [p.tyid, p])),
    follow: new Map(manifest.files.filter((f) => f.path.startsWith('follow/')).map((f) => json<FollowChapter>(join(dir, f.path))).map((c) => [c.sid, c])),
    site: json<SiteConfig>(join(CONFIG_DIR, 'site.json')),
    policy: json<AudioPolicy>(join(CONFIG_DIR, 'audio-policy.json')),
  };
}
