/**
 * The pipeline: committed inputs → the normalized model → every file of `dist/data/v1/`
 * (docs/data-layer.md). Deterministic: every list is sorted explicitly, nothing reads
 * the clock (the luach's first day is an option), so the same inputs give the same bytes.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { AUDIO_MARKERS, audioHosts, modes, onHosts, resolvePlay, type OwnFile } from './audio';
import { dump, sha256 } from './io';
import { loadInputs, type Channel, type Inputs, type Teacher, type TeacherAudio, type TeacherFile, type TeacherFolderRow, type URecording, type UPlacement, type URecordingFacts, type USubject, type ZArchiveIds, type ZRecording, type CArchiveIds, type CItem, type URecordingDates, type YArchiveIds, type KArchiveIds, type KItem, type KLink, type YItem, type DArchiveIds, type DriveProject } from './inputs';
import { buildAids } from './aids';
import { portionClasses } from './tanya-class';
import { buildFollow, followLangs, followPath } from './follow';
import { buildLuach } from './luach';
import { readGuides } from './guides';
import { linkedGuides, linkedNotes } from './linked';
import { readNotes, readPassages, writeNotes } from './notes';
import { normalize } from './normalize';
import { slug as latinSlug, subjectSlug } from './slug';
import { linkable } from './sources';
import {
  DATA_FILES, LINE_GUIDES_FILE, SPEAKERS_RETIRED_FILE,
  DETAIL_CHUNK_SIZE,
  DRIVE_SRCS,
  FACETS,
  SCHEMA_VERSION,
  SLICE_PART_BYTES,
  SLICE_PART_ROWS,
  speakerSlicePath,
  workSlicePath,
  type AudioIndex,
  type DriveFields,
  type DriveSrc,
  type AudioMode,
  type AudioSource,
  type CalendarCounts,
  type CalRoleCounts,
  type Cluster,
  type Course,
  type RetiredSeries,
  type RetiredSpeaker,
  type SeriesMethod,
  type SeriesOrderMethod,
  type SeriesShape,
  type ClusterKind,
  type DetailChunk,
  type Facet,
  AIDS_FILE,
  GUIDES_FILE,
  type FollowChapter,
  type LineGuide,
  type BasiLegani,
  type Hemshech,
  type HemshechPlace,
  type TanyaYomi,
  type HmCategory,
  type LangCode,
  type CalRoleRows,
  type Manifest,
  type ManifestCounts,
  type ManifestFile,
  type ManifestInput,
  type OtzerTerm,
  type Piece,
  type PieceKind,
  type RecordingDetail,
  type RecordingIndex,
  type SearchEntity,
  type Series,
  type SeriesLink,
  type SeriesNameMethod,
  type SeriesSpanMethod,
  type Sid,
  type SourceLink,
  type Speaker,
  type SpeakerSlice,
  type Src,
  type SectionLevel,
  type Subject,
  type ClassDateMethod,
  type ClassName,
  type TeacherFields,
  type Totals,
  type TitleMethod,
  type Unit,
  type UnitRef,
  type WorkSlice,
  type ZichronosFields,
  type ChasidutFields,
  type YtchassidusFields,
  type YoelchazaraFields,
  type Farbrengen,
  type StatedDateMethod,
  type PassFields,
  type EventFields,
  type PartNoMethod,
  type ZichronosInstallment,
  type ZichronosSubject,
  type NameEnMethod,
  type SpokenLangMethod,
  type SpeakerMethod,
  isRebbe,
} from './types';

export interface BuildOptions {
  sitesRoot: string;
  out: string;
  /** First day of the luach, `YYYY-MM-DD`. */
  luachFrom: string;
  luachYears?: number;
  /** Override policy modes (for the link-mode acceptance run); config/ is never edited. */
  modeOverride?: Partial<Record<AudioSource, AudioMode>>;
  /** The public annotation tables; default `../annotations/data/public`. A preview folder is given here to look at pages before their release. */
  annotations?: string;
  /** Where the class notes go; none are written without it. */
  notesOut?: string;
}

export interface BuildResult {
  manifest: Manifest;
  warnings: string[];
}

const SRCS: Src[] = ['hm', 'otzer', 'gurari', 'baras', 'zichronos', 'mgourarie', 'chasidut', 'ytchassidus', 'yoelchazara', ...DRIVE_SRCS];
/** Bumped when the output changes and its inputs don't, so `manifest.build` changes with it and browsers drop the data they keep. */
const PIPELINE_VERSION = 'd1-23';
/** video.chasidut.net item pages (`RecordingDetail.link` of a chasidut row): the site serves plain http only. */
export const CHASIDUT_PAGE = 'http://video.chasidut.net/';
/** A @chassidus YouTube video's page (`RecordingDetail.link` of a ytchassidus row, with the video id). */
export const YOUTUBE_WATCH = 'https://www.youtube.com/watch?v=';
/** A ytchassidus row's RecordingDetail.speaker_method from its archive_ids `speaker_method`: the title names the
 * speaker (`text_name`), or the channel's own playlist does (`source`). */
const YT_SPEAKER_METHOD: Record<string, SpeakerMethod> = {
  title_rule: 'text_name', playlist: 'source', title_first_of_several: 'title_first_of_several',
  // 2026-12-22: a spelling of an archive speaker (ytchassidus/scripts/ingest_rules.py TitleSpeakers), in the title or (`desc_`) the description
  // a person's decision (`title_name_owner`, `video_map`) or another spelling of his surname (`*_surname_alias`)
  title_name_owner: 'text_name', video_map: 'override', title_surname_alias: 'title_surname_unique', desc_surname_alias: 'title_surname_unique',
  title_name_en: 'text_name', desc_name_en: 'text_name', title_surname_channel: 'text_name', title_name_hand: 'title_name_hand', desc_name_hand: 'title_name_hand',
  title_speaker_name: 'title_full_name', desc_speaker_name: 'title_full_name', title_name_normalised: 'title_name_normalised',
  desc_name_normalised: 'title_name_normalised', title_first_name_alias: 'title_first_name_alias', desc_first_name_alias: 'title_first_name_alias',
};
/** A copied source's row: its teacher is named by the file or a folder (a video: its title or its playlist's), given by hand for the folder, or by the recording it holds. */
const DRIVE_SPEAKER_METHOD: Record<string, SpeakerMethod> = {
  file_name: 'text_name', folder_name: 'text_name', video_title: 'text_name', playlist_name: 'text_name', folder_map: 'override', from_contained_copy: 'source', source: 'source',
};
const LANG: Record<string, LangCode> = { yi: 'yi', en: 'en', he: 'he', 'לשון הקודש': 'he', 'אידיש': 'yi', 'אנגלית': 'en', English: 'en' };
const UNIFIED_FACET_KEYS = ['rebbe', 'work', 'section', 'parsha', 'cal', 'year', 'genre', 'topics', 'persons'] as const;

const b36 = (n: number): string => n.toString(36);
const nz = (v: string | null | undefined): string | null => (v === undefined || v === null || v === '' ? null : v);
const split = (v: string | null | undefined): string[] => (v ?? '').split(';').filter((x) => x.length > 0);
const hours = (secs: number): number => Math.round(secs / 360) / 10;
const sidKey = (sid: string): number => parseInt(createHash('sha1').update(sid, 'utf8').digest('hex').slice(0, 10), 16);
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** An `https:` URL from the data, or null: data strings never become another kind of link. */
const httpsOrNull = (v: string | null | undefined): string | null => {
  const s = nz(v);
  if (s === null) return null;
  try {
    return new URL(s).protocol === 'https:' ? s : null;
  } catch {
    return null;
  }
};

/** `Mon, 09 Mar 2026 10:11:12 GMT` → `2026-03-09T10:11:12Z`; null when absent or unparseable. */
const httpDateIso = (v: string | null | undefined): string | null => {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
};
/** A chasidut row's RecordingDetail.speaker_method from its archive_ids `speaker_method` (2026-12-18): the site's own
 * teacher list is `source`; the rules that read a name in the text say so (see types.ts SpeakerMethod). */
const CHASIDUT_SPEAKER_METHOD: Record<string, SpeakerMethod> = {
  site_teacher_list: 'source', text_name: 'text_name', title_speaker_name: 'title_full_name', title_speaker_surname: 'title_surname_unique',
  // archive_rules.SpeakerNames (2026-12-18): another spelling of the surname alone is still a unique surname
  title_surname_unique: 'title_surname_unique', title_name_normalised: 'title_name_normalised',
  title_first_name_alias: 'title_first_name_alias', title_name_hand: 'title_name_hand',
  // an English name in the title, by the channel's name rule (../chasidut/scripts/archive_ids.py, 2026-12-21)
  text_name_en: 'text_name',
  // the same rule on Hebrew titles, and a joint class (2026-12-30)
  text_name_channel: 'text_name', title_first_of_several: 'title_first_of_several',
};
const chasidutSpeakerMethod = (a: { unified_speaker_id: number | null; speaker_method: string }): SpeakerMethod =>
  (a.unified_speaker_id === null ? undefined : CHASIDUT_SPEAKER_METHOD[a.speaker_method]) ?? 'none';
const isoDateOrNull = (v: string | null | undefined): string | null => (v && /^\d{4}-\d\d-\d\d$/.test(v) ? v : null);

/**
 * A teacher folder's `name` (method `teacher_folder`): its own folder's name after its parent
 * folder's, the same "own and parent" shape as an HM series (unified `series.name`, `hm_path`).
 * The folders are the levels of `folder_path`, which the teacher catalog joins with `/` (the
 * Drive tree's levels, not prose). This is done here, not in `<teacher>/scripts/build_catalog.py`,
 * because that script reads the Drive crawl in `<teacher>/raw/`, which is not committed: the
 * catalog cannot be rebuilt to add the column. null for the root folder (an empty path).
 * `ownName`: the name `<teacher>/data/overrides.json` gives the folder (its `series`, when `overridden_fields`
 * lists it: baras, "Farbrengens recorded by his students"); it replaces the path's last level. See `relabelOf`.
 */
export function teacherFolderName(folderPath: string, ownName?: string | null): string | null {
  return teacherFolderLevels(folderPath, ownName).slice(-2).join(' / ') || null;
}

/** The folder's own name as `overrides.json` set it (`series` in `overridden_fields`), else null. */
export function relabelOf(fo: { series: string; overridden_fields?: string }): string | null {
  return (fo.overridden_fields ?? '').split(';').includes('series') ? fo.series : null;
}

/** A teacher folder's levels as the sites show them (`label`, `label_parts`): `folder_path`'s, the last one its own name. */
export function teacherFolderLevels(folderPath: string, ownName?: string | null): string[] {
  const levels = folderPath.split('/').map((p) => p.trim()).filter((p) => p.length > 0);
  if (levels.length > 0 && ownName && ownName.trim()) levels[levels.length - 1] = ownName.trim();
  return levels;
}

/** Owned pieces that are not maamarim: a range of chapters parsed as a piece (docs/data-layer.md#pieces). */
const LABEL_PIECES = new Set(['piece:tanya/igeres_hateshuva:0:כמה_פרקים', 'piece:tanya/likkutei_amarim:0:תניא_פרקים_א']);
export function pieceKind(sid: Sid, label: string | null, owner: Sid | null): PieceKind {
  if (owner === null || sid.startsWith('piece:none:')) return 'category';
  if (LABEL_PIECES.has(sid) || /series\s*#/i.test(label ?? '')) return 'label';
  if (owner === 'work:likkutei_sichos') return 'sicha';
  return 'maamar';
}

/**
 * A channel keyed by `source_id` (`../mgourarie/`, pipeline d1-14) as a teacher archive: its uploaded messages as
 * teacher files, its series as folders. Only rows with audio `uploaded` and a `public_url` are kept, and never a
 * message the crosswalk matched to a gurari file (`same_as_gurari_drive_id`): that recording is already the gurari
 * row. A message is filed in the gurari folder its series continues (`catalog/gurari_place`, `gurari_folder_key`),
 * numbered as that folder numbers it (`gurari_part_number`); otherwise in its own series' folder. Every column is
 * the channel's, renamed to the teacher shape; `drive_url` carries `source_url`, the message (the row's link).
 */
export interface ChannelAsTeacher {
  t: Teacher;
  /** Row key → the folder id it is filed in (`g-<k>` for a gurari folder, `m-<k>` for its own series). */
  folderOf: Map<number, string>;
  /** Row key → `source_id`, `posted_at`. */
  meta: Map<number, { source_id: string; posted_at: string }>;
  /** gurari `drive_id` → the Telegram message that is the same recording (the crosswalk; every match, uploaded or not). */
  telegramOfDrive: Map<string, string>;
}

/** The catalog's recorder or messenger time stamp is gurari's `file_name` method (`../mgourarie/data/README.md`). */
const CHANNEL_DATE_METHOD: Record<string, string> = { recorder_stamp_title: 'file_name', recorder_stamp_file_name: 'file_name', messenger_file_name: 'file_name' };

export function channelAsTeacher(c: Channel, speakerId: number, warnings: string[]): ChannelAsTeacher {
  const audio = new Map(c.audio.rows.map((a) => [a.source_id, a]));
  const place = new Map(c.place.rows.map((p) => [p.source_id, p]));
  const seriesKey = new Map(c.series.rows.map((s) => [s.series_key, s.key]));
  const files: TeacherFile[] = [];
  const folderOf = new Map<number, string>();
  const meta = new Map<number, { source_id: string; posted_at: string }>();
  const telegramOfDrive = new Map<string, string>();
  for (const f of c.files.rows) if (f.same_as_gurari_drive_id && httpsOrNull(f.source_url)) telegramOfDrive.set(f.same_as_gurari_drive_id, f.source_url);
  for (const f of [...c.files.rows].sort((a, b) => a.key - b.key)) {
    const a = audio.get(f.source_id);
    if (!a || a.status !== 'uploaded' || !a.public_url || f.excluded) continue;
    if (f.same_as_gurari_drive_id) {
      warnings.push(`${c.name} ${f.source_id}: uploaded, but the same recording as gurari ${f.same_as_gurari_drive_id}; left out`);
      continue;
    }
    if (f.unified_speaker_id !== speakerId) {
      warnings.push(`${c.name} ${f.source_id}: speaker ${f.unified_speaker_id}, not ${speakerId}; left out`);
      continue;
    }
    if (a.key !== f.key) throw new Error(`${c.name} ${f.source_id}: audio key ${a.key} is not the catalog's ${f.key}`);
    const p = place.get(f.source_id);
    const own = seriesKey.get(p?.series_key ?? '');
    const inGurari = p?.gurari_folder_key != null;
    if (!inGurari && own === undefined) throw new Error(`${c.name} ${f.source_id}: no series row for ${p?.series_key ?? '(no gurari_place row)'}`);
    folderOf.set(f.key, inGurari ? `g-${b36(p.gurari_folder_key as number)}` : `m-${b36(own as number)}`);
    meta.set(f.key, { source_id: f.source_id, posted_at: f.posted_at });
    const ser = c.series.rows.find((s) => s.key === own);
    files.push({
      key: f.key, drive_id: '', drive_url: f.source_url, drive_modified: '',
      folder_path: inGurari ? (p as { gurari_folder_path: string }).gurari_folder_path : (ser?.layout_folder ?? ''),
      filename: f.original_name, collection: f.collection, language: f.language, language_label: '', audience: '', track: '',
      venue: f.venue, subject: f.subject, book: f.book, series: f.series, perek: f.perek,
      part_number: inGurari ? (p?.gurari_part_number ?? null) : f.part_number, part_suffix: f.part_suffix, part_ref: f.part_ref,
      recorded_date: f.recorded_date, hebrew_date: f.hebrew_date, taught_year: f.taught_year,
      class_date: f.class_date, class_time: f.class_time, class_date_method: CHANNEL_DATE_METHOD[f.class_date_method] ?? f.class_date_method,
      title: f.title, u_rebbe: f.u_rebbe, u_work: f.u_work, u_section: f.u_section, u_parsha: f.u_parsha, u_cal: f.u_cal,
      u_year: f.u_year, u_genre: f.u_genre, u_piece: f.u_piece, flags: f.flags,
    });
  }
  const folders: TeacherFolderRow[] = c.series.rows.map((s) => ({
    key: s.key, folder_path: s.layout_folder, collection: s.collection, language: s.language, book: s.book, series: s.series,
    series_name: s.series_name, series_no: s.series_no, series_no_method: s.series_no_method, book_dibur: s.book_dibur,
    book_year: s.book_year, book_year_he: s.book_year_he, book_year_method: s.book_year_method,
    series_has_book: s.series_has_book, series_is_book: s.series_is_book,
    u_work: s.u_work, part_min: s.part_min, part_max: s.part_max, missing_parts: '',
  }));
  return {
    t: { name: c.name, files: { ...c.files, rows: files }, folders: { ...c.series, rows: folders }, audio: c.audio, speakerId, artist: c.artist },
    folderOf, meta, telegramOfDrive,
  };
}

/** A row of the model before its detail fields are assembled. */
interface Row {
  id: string;
  kind: 'u' | 'gurari' | 'baras' | 'zichronos' | 'mgourarie' | 'chasidut' | 'ytchassidus' | 'yoelchazara' | 'drive';
  /** Unified shape (teacher files are converted to it). */
  r: Omit<URecording, 'src' | 'rid' | 'speaker_method' | 'piece_method'> & {
    rid: number | null;
    src: Src;
    speaker_method: RecordingDetail['speaker_method'];
    piece_method: RecordingDetail['piece_method'];
  };
  l: LangCode | null;
  teacher?: { t: Teacher; file: TeacherFile; audio: TeacherAudio };
  /** A zichronos.app recording (pipeline d1-11): its row and the archive's ids for it. */
  z?: { rec: ZRecording; arch: ZArchiveIds };
  /** A video.chasidut.net item (pipeline d1-15): its row and the archive's ids for it (../chasidut/data/archive_ids). */
  c?: { item: CItem; arch: CArchiveIds };
  /** A @chassidus YouTube video (2026-12-21): its row and the archive's ids for it (../ytchassidus/data/archive_ids). */
  y?: { item: YItem; arch: YArchiveIds };
  /** One of R' Yoel Kahn's chazaras (2026-12-23): its row and the archive's ids for it (../yoelchazara/data/archive_ids). */
  k?: { item: KItem; arch: KArchiveIds };
  /** A file of a copied Drive (2026-12-25), or a video of its channel (2026-12-26): its project, path and link, and the archive's ids for it (../<project>/data/archive_ids). */
  d?: { p: DriveProject; item: DriveProject['items']['rows'][number]; arch: DArchiveIds };
  /** Teacher folder series id (a chasidut row: its chasidut series id). */
  folder: string | null;
  o: number;
}

export function build(opts: BuildOptions): BuildResult {
  const inp = loadInputs(opts.sitesRoot);
  const policy = { ...inp.policy, sources: { ...inp.policy.sources } };
  for (const [s, m] of Object.entries(opts.modeOverride ?? {}) as [AudioSource, AudioMode][]) {
    policy.sources[s] = { ...policy.sources[s], mode: m };
  }
  const warnings: string[] = [];
  const files = new Map<string, unknown>();
  const model = buildModel(inp, policy, warnings);
  const notesDir = opts.annotations ?? join(opts.sitesRoot, '../annotations/data/public');
  const zichronosId = new Map(inp.zichronos.recordings.rows.map((z) => [z.key, z.id]));
  const notes = readNotes(notesDir, zichronosId, warnings);
  for (const p of inp.drives) for (const [id, n] of linkedNotes(opts.sitesRoot, p, warnings)) notes.set(id, n);
  const byId = new Map(model.details.map((d) => [d.id, d]));
  for (const id of [...notes.keys()]) {
    const d = byId.get(id);
    if (d) d.transcript = true;
    else {
      warnings.push(`annotations: recording ${id} is not in this build`);
      notes.delete(id);
    }
  }
  if (notes.size) inp.fileHashes.push(sha256(JSON.stringify([...notes])));
  const guides = readGuides(join(opts.sitesRoot, '../annotations/data/public/guides'), zichronosId, (id) => byId.has(id), warnings);
  const lineGuides: LineGuide[] = [];
  for (const p of inp.drives) {
    const of = linkedGuides(opts.sitesRoot, p);
    guides.push(...of.guides);
    lineGuides.push(...of.lines);
  }
  if (lineGuides.length) {
    files.set(LINE_GUIDES_FILE, lineGuides);
    inp.fileHashes.push(sha256(JSON.stringify(lineGuides)));
  }
  if (guides.length) {
    files.set(GUIDES_FILE, guides);
    inp.fileHashes.push(sha256(JSON.stringify(guides)));
  }
  emitAll(inp, model, policy, opts, files, warnings);
  const passages = readPassages(notesDir, zichronosId, notes);
  const aids = buildAids({
    details: model.details, subjects: model.subjects, speakers: model.speakers, guides, passages,
    follow: [...files].filter(([p]) => p.startsWith('follow/')).map(([, c]) => c as FollowChapter),
  });
  files.set(AIDS_FILE, aids);
  inp.fileHashes.push(sha256(JSON.stringify(aids)));
  const manifest = writeAll(inp, model, policy, opts, files);
  if (opts.notesOut) {
    writeNotes(opts.notesOut, manifest.build, notes, (id) => {
      const d = byId.get(id)!;
      const of = d.canonical ? (d.teacher?.duplicate_of ?? d.zichronos?.same_as ?? d.zichronos?.piece_of?.id) : d.cluster?.canonical;
      return of && of !== id ? of : null;
    }, passages, (id) => {
      // Rabbi Seligson's recordings are stories themselves, with an index of their own.
      const d = byId.get(id);
      return d && d.src !== 'zichronos' ? d.speaker_id : null;
    }, manifest.counts.headline?.recordings);
  }
  return { manifest, warnings };
}

// ---------------------------------------------------------------------------
// The model
// ---------------------------------------------------------------------------

interface Model {
  rows: Row[];
  details: RecordingDetail[];
  /** Ids of the index `dup` rows: teacher duplicates (types.ts `TeacherFields.duplicate_of`) and zichronos copies. */
  duplicates: Set<string>;
  /** Ids left out of every headline total besides non-canonical rows: `duplicates` and zichronos pieces (index `pc`). */
  uncounted: Set<string>;
  /** Each zichronos full recording's `cal` sids (a piece counts for a day only when its full recording does not). */
  calOf: Map<string, Set<Sid>>;
  /** sources/zichronos-subjects.json (pipeline d1-11). */
  zichronosSubjects: ZichronosSubject[];
  subjects: Subject[];
  subjectBySid: Map<Sid, Subject>;
  subjectParentSid: Map<Sid, Sid | null>;
  speakers: Speaker[];
  series: Series[];
  units: Unit[];
  /** courses.json (team 4, d1-12). */
  courses: Course[];
  clusters: Cluster[];
  pieces: Piece[];
  hmCategories: HmCategory[];
  otzerTerms: OtzerTerm[];
}

/** Team 4 (d1-12): the `RecordingDetail` fields from a unified `placements` row (absent keys when there is none). */
function placementFields(p: UPlacement | undefined): Pick<RecordingDetail, 'series_ids' | 'series_pos' | 'course'> {
  if (!p) return {};
  return {
    ...(p.series_ids ? { series_ids: p.series_ids.map((id) => ({ id: String(id), method: p.series_ids_method?.[String(id)] ?? 'own' })) } : {}),
    ...(p.series_pos !== null ? { series_pos: p.series_pos } : {}),
    ...(p.course_id !== null ? { course: { id: p.course_id, method: p.course_method ?? '' } } : {}),
  };
}

function buildModel(inp: Inputs, policy: Inputs['policy'], warnings: string[]): Model {
  const R = new Map(inp.recordings.rows.map((r) => [r.rid, r]));
  /** Data gaps (team 3): unified `recording_facts/` by rid. */
  const RF = new Map(inp.recordingFacts.rows.map((f) => [f.rid, f]));
  /** Gap 1 (team 2): unified `recording_dates/` by rid (a side dataset of recordings since d1-13). */
  const RD = new Map(inp.recordingDates.rows.map((f) => [f.rid, f]));
  const SUB = new Map(inp.subjects.rows.map((s) => [s.sid, s]));
  const PIECE_ALIAS = new Map(inp.pieces.rows.flatMap((p) => p.alias_sids.map((a): [string, string] => [a, p.sid])));
  const HI = new Map(inp.hmItems.rows.map((i) => [i.id, i]));
  const HC = new Map(inp.hmCategories.rows.map((c) => [c.id, c]));
  /** Unified's fields on HM category titles (subject_sources: `label_script`, `label_no`), by category id. */
  const HCS = new Map(inp.subjectSources.rows.filter((r) => r.src_kind === 'hm_category').map((r) => [r.src_id, r]));
  const REBBE_IDS = new Set(inp.speakers.rows.filter((s) => isRebbe(s)).map((s) => s.speaker_id));
  const HEAD = new Map(inp.mediaHead.rows.map((h) => [h.id, h]));
  const OM = new Map(inp.otzerMedia.rows.map((m) => [m.id, m]));
  const SH = new Map(inp.otzerShiurim.rows.map((s) => [s.shiur_id, s]));

  // ---- rows: unified, then baras, then gurari (uploaded files only), each by key
  const rows: Row[] = [];
  for (const r of [...inp.recordings.rows].sort((a, b) => a.rid - b.rid)) {
    // a niggun has no spoken language (spoken_lang_method none_niggun, owner 2026-12-22): no fallback to the label
    const l = r.spoken_lang ? (LANG[r.spoken_lang] ?? null)
      : r.lang && r.spoken_lang_method !== 'none_niggun' ? (LANG[r.lang] ?? null) : null;
    rows.push({ id: String(r.rid), kind: 'u', r, l, folder: null, o: 0 });
  }
  const extraPieces = new Map<Sid, string>();
  const chan = channelAsTeacher(inp.mgourarie, inp.gurari.speakerId, warnings);
  for (const t of [inp.baras, inp.gurari, chan.t]) {
    const audio = new Map(t.audio.rows.map((a) => [a.key, a]));
    const folderKey = new Map(t.folders.rows.map((f) => [f.folder_path, f.key]));
    for (const f of [...t.files.rows].sort((a, b) => a.key - b.key)) {
      const a = audio.get(f.key);
      if (!a || a.status !== 'uploaded') continue;
      const keep = (v: string): string[] => {
        const out = split(v).filter((s) => SUB.has(s));
        if (out.length !== split(v).length) warnings.push(`${t.name} ${f.key}: dropped unknown sids in ${v}`);
        return out;
      };
      // a teacher file names a maamar by unified's piece rule; an alias sid goes to its canonical piece (pipeline d1-6)
      const piece = [...new Set(split(f.u_piece).map((p) => PIECE_ALIAS.get(p) ?? p))];
      for (const p of piece) if (!SUB.has(p) && !extraPieces.has(p)) extraPieces.set(p, f.book);
      const cal = keep(f.u_cal);
      const fk = folderKey.get(f.folder_path);
      const folder = t.name === 'mgourarie' ? (chan.folderOf.get(f.key) ?? null) : fk === undefined ? null : `${t.name[0]}-${b36(fk)}`;
      rows.push({
        id: `${t.name[0]}-${b36(f.key)}`,
        kind: t.name,
        l: LANG[f.language] ?? null,
        teacher: { t, file: f, audio: a },
        folder,
        o: 0,
        r: {
          rid: null, src: t.name, otzer_media_id: null, otzer_shiur_id: null, hm_item_id: null, hm_category_ids: [],
          title: f.title, speaker_id: t.speakerId, speaker_method: 'sync', lang: nz(f.language_label),
          spoken_lang: nz(f.language), spoken_lang_method: f.language ? ((f as { language_method?: string }).language_method || null) as SpokenLangMethod | null : null,
          duration_s: a.output_duration_s === null ? null : Math.round(a.output_duration_s), part_no: f.part_number,
          rebbe: keep(f.u_rebbe), work: keep(f.u_work), section: keep(f.u_section), parsha: keep(f.u_parsha), cal,
          year: keep(f.u_year), genre: keep(f.u_genre), topics: [], persons: [],
          cal_role: Object.fromEntries(cal.map((c) => [c, 'occasion' as const])),
          piece_sid: piece[0] ?? null, piece_method: piece.length ? 'teacher' : null,
          series_id: null, cluster_id: null, xmatch_tier: null, flags: [],
        },
      });
    }
  }
  // zichronos.app (pipeline d1-11): every recording of ../zichronos/data/recordings, by key, as `z-<site id>`.
  // Speaker, calendar, year and genre sids come from its archive_ids table (rules in ../zichronos/scripts/rules.py).
  const ZARCH = new Map(inp.zichronos.archiveIds.rows.map((a) => [a.id, a]));
  for (const zr of [...inp.zichronos.recordings.rows].sort((a, b) => a.key - b.key)) {
    const arch = ZARCH.get(zr.id);
    if (!arch) throw new Error(`zichronos ${zr.id}: no archive_ids row`);
    const known = (xs: string[]): string[] => {
      const out = [...new Set(xs)].filter((x) => SUB.has(x));
      if (out.length !== new Set(xs).size) warnings.push(`zichronos ${zr.id}: dropped unknown sids in ${xs.join(';')}`);
      return out;
    };
    const cal = known([...(arch.year_cal_sid ? [arch.year_cal_sid] : []), ...arch.subject_cal_sids]);
    // the index's topic subjects, filed by the facet their sid belongs to (topic: and tag: are both `topics`)
    const zTopic = known(arch.subject_topic_sids ?? []);
    const byFacet = (...pre: string[]): string[] => zTopic.filter((x) => pre.some((p) => x.startsWith(p)));
    rows.push({
      id: `z-${zr.id}`, kind: 'zichronos', l: LANG[zr.lang] ?? null, z: { rec: zr, arch }, folder: null, o: 0,
      r: {
        rid: null, src: 'zichronos', otzer_media_id: null, otzer_shiur_id: null, hm_item_id: null, hm_category_ids: [],
        title: zr.title, speaker_id: arch.unified_speaker_id, speaker_method: 'source', lang: nz(zr.lang),
        spoken_lang: nz(zr.lang), spoken_lang_method: zr.lang ? (zr.lang_method || null) as SpokenLangMethod | null : null,
        duration_s: zr.dur_sec, part_no: null,
        rebbe: [], work: byFacet('work:'), section: [], parsha: byFacet('parsha:'), cal, year: known(arch.subject_year_sids),
        genre: known(arch.genre_sids), topics: byFacet('topic:', 'tag:'), persons: byFacet('person:'),
        cal_role: Object.fromEntries(cal.map((c) => [c, 'occasion' as const])),
        piece_sid: null, piece_method: null, series_id: null, cluster_id: null, xmatch_tier: null, flags: [],
      },
    });
  }
  // video.chasidut.net (pipeline d1-15): every item of ../chasidut/data/items whose audio is not lost, by key, as
  // `c-<key in base 36>`. Every archive field (speaker, sids, series, part, date, language, audio URL, the archive
  // recording it is the same as) comes from its archive_ids table, each with its method (chasidut/scripts/archive_ids.py).
  const CITEM = new Map(inp.chasidut.items.rows.map((i) => [i.key, i]));
  const CSER = new Map(inp.chasidut.series.rows.map((s) => [s.series_key, s.key]));
  // pieces a chasidut item names that unified has none for (../chasidut/data/pieces, archive_place.py): subjects below
  const CPIECE = new Map([...inp.drives.flatMap((d) => d.pieces.rows), ...inp.chasidut.pieces.rows].filter((p) => !SUB.has(p.sid)).map((p) => [p.sid, p]));
  for (const arch of [...inp.chasidut.archiveIds.rows].sort((a, b) => a.key - b.key)) {
    const item = CITEM.get(arch.key);
    if (!item) throw new Error(`chasidut ${arch.key}: no items row`);
    if (arch.audio_status === 'lost' || arch.audio_status === 'failed') continue;
    const known = (xs: string[]): string[] => {
      const out = [...new Set(xs)].filter((x) => SUB.has(x));
      if (out.length !== new Set(xs).size) warnings.push(`chasidut ${arch.key}: dropped unknown sids in ${xs.join(';')}`);
      return out;
    };
    const cal = known(arch.cal);
    const pieceIds = arch.piece.map((p) => PIECE_ALIAS.get(p) ?? p);
    const piece = [...known(pieceIds.filter((p) => !CPIECE.has(p))), ...pieceIds.filter((p) => CPIECE.has(p))];
    const sk = CSER.get(arch.series_key);
    rows.push({
      id: `c-${b36(arch.key)}`, kind: 'chasidut', l: arch.spoken_lang ? (LANG[arch.spoken_lang] ?? null) : null, c: { item, arch },
      folder: sk === undefined ? null : `c-${b36(sk)}`, o: 0,
      r: {
        rid: null, src: 'chasidut', otzer_media_id: null, otzer_shiur_id: null, hm_item_id: null, hm_category_ids: [],
        title: inp.chasidut.refiled[String(arch.key)]?.title ?? item.title_he, speaker_id: arch.unified_speaker_id, speaker_method: chasidutSpeakerMethod(arch),
        lang: arch.spoken_lang, spoken_lang: arch.spoken_lang, spoken_lang_method: arch.spoken_lang_method || null,
        duration_s: arch.duration_s, part_no: arch.part_no,
        rebbe: known(arch.rebbe), work: known(arch.work), section: known(arch.section), parsha: known(arch.parsha), cal,
        year: known(arch.year), genre: known(arch.genre), topics: known(arch.topics), persons: known(arch.persons),
        cal_role: Object.fromEntries(cal.map((c) => [c, 'occasion' as const])),
        piece_sid: piece[0] ?? null, piece_method: piece.length ? ((arch.piece_method || 'teacher') as RecordingDetail['piece_method']) : null,
        series_id: null, cluster_id: null, xmatch_tier: null, flags: [],
      },
    });
  }
  // the @chassidus YouTube channel (2026-12-21): every video of ../ytchassidus/data/items, by key, as `y-<n in base 36>`.
  // Every archive field (speaker, sids, series, part, date, language, audio URL, the recording it is the same as) comes
  // from its archive_ids table, each with its method (ytchassidus/scripts/archive_ids.py). A video with no R2 copy of
  // its own is kept: an audio-confirmed copy plays from the recording it joins; the 5 held back link to YouTube.
  const YITEM = new Map(inp.ytchassidus.items.rows.map((i) => [i.n, i]));
  const YSER = new Map(inp.ytchassidus.series.rows.map((s) => [s.series_key, s.key]));
  for (const arch of [...inp.ytchassidus.archiveIds.rows].sort((a, b) => a.key - b.key)) {
    const item = YITEM.get(arch.key);
    if (!item) throw new Error(`ytchassidus ${arch.key}: no items row`);
    const known = (xs: string[]): string[] => {
      const out = [...new Set(xs)].filter((x) => SUB.has(x));
      if (out.length !== new Set(xs).size) warnings.push(`ytchassidus ${arch.key}: dropped unknown sids in ${xs.join(';')}`);
      return out;
    };
    const cal = known(arch.cal);
    const piece = known(arch.piece.map((p) => PIECE_ALIAS.get(p) ?? p));
    const sk = YSER.get(arch.series_key);
    rows.push({
      id: `y-${b36(arch.key)}`, kind: 'ytchassidus', l: arch.spoken_lang ? (LANG[arch.spoken_lang] ?? null) : null, y: { item, arch },
      folder: sk === undefined ? null : `y-${b36(sk)}`, o: 0,
      r: {
        rid: null, src: 'ytchassidus', otzer_media_id: null, otzer_shiur_id: null, hm_item_id: null, hm_category_ids: [],
        title: inp.ytchassidus.refiled[String(arch.key)]?.title ?? item.title, speaker_id: arch.unified_speaker_id,
        speaker_method: (arch.unified_speaker_id === null ? undefined : YT_SPEAKER_METHOD[arch.speaker_method]) ?? 'none',
        lang: arch.spoken_lang, spoken_lang: arch.spoken_lang, spoken_lang_method: arch.spoken_lang_method || null,
        duration_s: arch.duration_s, part_no: arch.part_no,
        rebbe: known(arch.rebbe), work: known(arch.work), section: known(arch.section), parsha: known(arch.parsha), cal,
        year: known(arch.year), genre: known(arch.genre), topics: known(arch.topics), persons: known(arch.persons),
        cal_role: Object.fromEntries(cal.map((c) => [c, 'occasion' as const])),
        piece_sid: piece[0] ?? null, piece_method: piece.length ? 'teacher' : null,
        series_id: null, cluster_id: null, xmatch_tier: null, flags: [],
      },
    });
  }
  // R' Yoel Kahn's chazaras (2026-12-23): every file of ../yoelchazara/data/archive_ids (podcast, Drive tapes, the index's
  // bucket), by key, as `k-<n in base 36>`. What it reviews, its series, date, language, audio and the recording it is the
  // same as are that table's columns, each with its method (yoelchazara/scripts/archive_ids.py).
  const KITEM = new Map(inp.yoelchazara.items.rows.map((i) => [i.n, i]));
  const KSER = new Map(inp.yoelchazara.series.rows.map((s) => [s.series_key, s.key]));
  for (const arch of [...inp.yoelchazara.archiveIds.rows].sort((a, b) => a.key - b.key)) {
    const item = KITEM.get(arch.key);
    if (!item) throw new Error(`yoelchazara ${arch.key}: no items row`);
    const known = (xs: string[]): string[] => {
      const out = [...new Set(xs)].filter((x) => SUB.has(x));
      if (out.length !== new Set(xs).size) warnings.push(`yoelchazara ${arch.key}: dropped unknown sids in ${xs.join(';')}`);
      return out;
    };
    const cal = known(arch.cal);
    const sk = KSER.get(arch.series_key);
    rows.push({
      id: `k-${b36(arch.key)}`, kind: 'yoelchazara', l: arch.spoken_lang ? (LANG[arch.spoken_lang] ?? null) : null, k: { item, arch },
      folder: sk === undefined ? null : `k-${b36(sk)}`, o: 0,
      r: {
        rid: null, src: 'yoelchazara', otzer_media_id: null, otzer_shiur_id: null, hm_item_id: null, hm_category_ids: [],
        title: arch.title, speaker_id: arch.unified_speaker_id, speaker_method: 'source',
        lang: arch.spoken_lang, spoken_lang: arch.spoken_lang, spoken_lang_method: (arch.spoken_lang_method || null) as SpokenLangMethod | null,
        duration_s: arch.duration_s, part_no: arch.part_no,
        rebbe: known(arch.rebbe), work: [], section: [], parsha: known(arch.parsha), cal, year: known(arch.year), genre: known(arch.genre), topics: [], persons: [],
        cal_role: Object.fromEntries(cal.map((c) => [c, 'occasion' as const])),
        piece_sid: null, piece_method: null, series_id: null, cluster_id: null, xmatch_tier: null, flags: [],
      },
    });
  }
  // the copied sources (2026-12-25): every file in R2, by project and key, as `d-<key in base 36>`: a file on the Drive (items
  // `drive:<id>`) or a video of the channel (2026-12-26, items `yt:<id>`). Every field is a column of the project's archive_ids table,
  // derived from the folders and file name (a video: its playlist and title), each with its method (drive-sync/scripts/source_fields.py).
  for (const p of inp.drives) {
    const items = new Map(p.items.rows.map((i) => [i.item_id, i]));
    const sers = new Map(p.series.rows.map((s) => [s.series_key, s.key]));
    for (const arch of [...p.archiveIds.rows].sort((a, b) => a.key - b.key)) {
      const item = items.get(arch.item_id || (arch.video_id ? `yt:${arch.video_id}` : `drive:${arch.drive_id}`));
      if (!item) throw new Error(`${p.src} ${arch.key}: no items row`);
      const known = (xs: string[]): string[] => {
        const out = [...new Set(xs)].filter((x) => SUB.has(x) || CPIECE.has(x));
        if (out.length !== new Set(xs).size) warnings.push(`${p.src} ${arch.key}: dropped unknown sids in ${xs.join(';')}`);
        return out;
      };
      const cal = known(arch.cal);
      const piece = known(arch.piece.map((x) => PIECE_ALIAS.get(x) ?? x));
      const sk = sers.get(arch.series_key);
      rows.push({
        id: `d-${b36(arch.key)}`, kind: 'drive', l: arch.spoken_lang ? (LANG[arch.spoken_lang] ?? null) : null, d: { p, item, arch },
        folder: sk === undefined ? null : `d-${b36(sk)}`, o: 0,
        r: {
          rid: null, src: p.src, otzer_media_id: null, otzer_shiur_id: null, hm_item_id: null, hm_category_ids: [],
          title: arch.title, speaker_id: arch.unified_speaker_id, speaker_method: arch.unified_speaker_id === null ? 'none' : DRIVE_SPEAKER_METHOD[arch.speaker_method] ?? 'none',
          lang: arch.spoken_lang, spoken_lang: arch.spoken_lang, spoken_lang_method: (arch.spoken_lang_method || null) as SpokenLangMethod | null,
          duration_s: arch.duration_s, part_no: arch.part_no,
          rebbe: known(arch.rebbe), work: known(arch.work), section: known(arch.section), parsha: known(arch.parsha), cal,
          year: known(arch.year), genre: known(arch.genre), topics: known(arch.topics), persons: known(arch.persons),
          cal_role: Object.fromEntries(cal.map((c) => [c, 'occasion' as const])),
          piece_sid: piece[0] ?? null, piece_method: piece.length ? 'teacher' : null,
          series_id: null, cluster_id: null, xmatch_tier: null, flags: [],
        },
      });
    }
  }
  // the archive's other chazaras of his, HM's and a few on YouTube: the parsha and the days of the farbrengen each reviews, where the
  // row has none (../yoelchazara/data/links: the matched episode's, else HM's file name; HM files them by month and year only)
  const kTarget = (src: string, id: number): string => (src === 'yoelchazara' ? `k-${b36(id)}` : src === 'chasidut' ? `c-${b36(id)}` : src === 'yt' ? `y-${b36(id)}` : String(id));
  const KLINK = new Map(inp.yoelchazara.links.rows.filter((l) => l.farbrengen_days.length + l.parsha.length > 0)
    .map((l) => [kTarget(l.origin === 'heichal' ? 'hm' : l.origin, Number(l.id)), l]));
  const kFilled = new Map<string, Record<string, 'yoelchazara_match' | 'hm_file_name'>>();
  for (const x of rows) {
    const l = KLINK.get(x.id);
    if (!l) continue;
    const add = (have: string[] | null | undefined, more: string[]): string[] => [...(have ?? []), ...more.filter((s) => SUB.has(s) && !(have ?? []).includes(s))];
    const parsha = (x.r.parsha ?? []).length ? (x.r.parsha ?? []) : add([], l.parsha);
    const cal = add(x.r.cal, l.cal);
    const had = new Set([...(x.r.parsha ?? []), ...(x.r.cal ?? [])]);
    const how = l.farbrengen_method === 'hm_file_name' ? 'hm_file_name' as const : 'yoelchazara_match' as const;
    const fills = Object.fromEntries([...parsha, ...cal].filter((s) => !had.has(s)).map((s) => [s, how]));
    if (Object.keys(fills).length) kFilled.set(x.id, fills);
    x.r = { ...x.r, parsha, cal, cal_role: { ...(x.r.cal_role ?? {}), ...Object.fromEntries(cal.filter((c) => !(x.r.cal ?? []).includes(c)).map((c) => [c, 'occasion' as const])) } };
  }
  // One teacher's repeated series (../unified/data/class_names): one way to name a class in all of them. `part_no` follows
  // where the source's number counted the classes of the series and not the parts of the chapter.
  const QID: Record<string, string> = { rid: '', cn: 'c-', yt: 'y-', dr: 'd-', gu: 'g-', mg: 'm-' };
  const idOf = (qid: string): string => {
    const [src, key] = qid.split(':') as [string, string];
    return src === 'rid' ? key : `${QID[src]}${b36(Number(key))}`;
  };
  const NAMES = new Map(inp.classNames.rows.map((n) => [idOf(n.qid), n]));
  // a linked source says itself which round a class is from (../linked/README.md)
  const ROUNDS = new Map([...inp.classRounds.rows, ...inp.drives.flatMap((p) => p.rounds.rows)].map((n) => [idOf(n.qid), n]));
  const STARTS = new Map(inp.drives.flatMap((p) => p.starts.rows).map((n) => [idOf(n.qid), n.starts]));
  const named = new Map<string, ClassName>();
  for (const x of rows) {
    const n = NAMES.get(x.id);
    if (!n) continue;
    if (n.source_title !== x.r.title) throw new Error(`${x.id}: class_names is out of date, run python3 -I unified/scripts/class_names.py`);
    const part_no = n.title_method.startsWith('built') && (n.part_method === 'counted' || n.part_method === 'single' || n.part_method === 'hand') ? n.part : x.r.part_no;
    named.set(x.id, {
      method: n.title_method, source_title: n.source_title, label: n.label, label_method: n.label_method, part_method: n.part_method,
      ...(part_no === x.r.part_no ? {} : { source_part_no: x.r.part_no }),
    });
    x.r = { ...x.r, title: n.title, part_no };
  }
  if (named.size !== NAMES.size) warnings.push(`class_names: ${NAMES.size - named.size} names are of no recording`);
  rows.forEach((x, i) => (x.o = i));
  const ROW = new Map(rows.map((x) => [x.id, x]));
  // zichronos copies (index `dup`) and pieces (index `pc`): left out of headline totals
  const zCopyOf = new Map<string, string>();
  const zPieceOf = new Map<string, string>();
  for (const x of rows) if (x.z) {
    if (x.z.rec.same_id) zCopyOf.set(x.id, `z-${x.z.rec.same_id}`);
    if (x.z.rec.in_id) zPieceOf.set(x.id, `z-${x.z.rec.in_id}`);
  }

  // ---- teacher duplicates: uploaded files of one teacher whose originals are byte-identical.
  // Kept: not a " - Copy", then fewer catalog flags, then the earlier Drive date, then drive_id.
  const duplicateOf = new Map<string, string>();
  for (const name of ['gurari', 'baras'] as const) {
    const bySha = new Map<string, Row[]>();
    for (const x of rows) {
      const sha = x.kind === name ? x.teacher?.audio.source_sha256 : undefined;
      if (!sha) continue;
      const l = bySha.get(sha);
      if (l) l.push(x);
      else bySha.set(sha, [x]);
    }
    for (const group of bySha.values()) {
      if (group.length < 2) continue;
      const rank = (x: Row): [number, number, string, string] => {
        const f = x.teacher?.file as TeacherFile;
        return [/ - copy(\.[a-z0-9]+)?$/i.test(f.filename) ? 1 : 0, split(f.flags).length, f.drive_modified || '9999', f.drive_id];
      };
      const sorted = [...group].sort((a, b) => {
        const ra = rank(a), rb = rank(b);
        return ra[0] - rb[0] || ra[1] - rb[1] || cmp(ra[2], rb[2]) || cmp(ra[3], rb[3]);
      });
      const kept = sorted[0] as Row;
      for (const x of sorted.slice(1)) duplicateOf.set(x.id, kept.id);
    }
  }

  // ---- clusters: tier A, plus gurari files crosswalked (tier A) to an HM row
  const clusters = new Map<number, Cluster>();
  for (const c of inp.clusters.rows) {
    if (c.tier !== 'A') continue;
    clusters.set(c.cluster_id, {
      id: c.cluster_id, kind: c.kind as ClusterKind, members: c.member_rids.map(String),
      canonical: String(c.canonical_rid), authors_differ: c.authors_differ, langs_differ: c.langs_differ,
      // data gap 10: otzer parts of the HM recording (unified pairing.py part_sum)
      ...(c.method.split('+').includes('part_sum') ? { parts: true as const } : {}),
    });
  }
  const memberCluster = new Map<string, number>();
  for (const c of clusters.values()) for (const m of c.members) memberCluster.set(m, c.id);
  const gurariByDrive = new Map(rows.filter((x) => x.kind === 'gurari').map((x) => [x.teacher?.file.drive_id, x]));
  for (const xw of [...inp.crosswalk.rows].sort((a, b) => cmp(a.drive_id, b.drive_id))) {
    if (xw.tier !== 'A' || xw.unified_rid === null) continue;
    const g = gurariByDrive.get(xw.drive_id);
    const hmId = String(xw.unified_rid);
    if (!g || !ROW.has(hmId) || memberCluster.has(g.id)) continue;
    const cid = memberCluster.get(hmId);
    if (cid !== undefined) (clusters.get(cid) as Cluster).members.push(g.id);
    else {
      clusters.set(xw.unified_rid, { id: xw.unified_rid, kind: 'gurari_crosswalk', members: [hmId, g.id], canonical: hmId, authors_differ: false, langs_differ: false });
      memberCluster.set(hmId, xw.unified_rid);
    }
    memberCluster.set(g.id, cid ?? xw.unified_rid);
  }
  // chasidut items the same as an archive recording at tier A (archive_ids `same_as_tier`: `size_otzer_A`, `audio_hm`,
  // `audio_check`, `transcript_check`, `event_parts` (one farbrengen cut differently: the part the item overlaps most), `event_audio` (the
  // same, confirmed by the whole-file audio check)):
  // they join that recording's cluster, or make one with it (kind `chasidut_match`); the archive recording stays canonical.
  for (const x of rows) {
    const a = x.c?.arch;
    if (!a || a.same_as_tier !== 'A' || a.same_as_rid === null) continue;
    const rid = String(a.same_as_rid);
    if (!ROW.has(rid)) {
      warnings.push(`${x.id}: same_as_rid ${rid} is not a recording`);
      continue;
    }
    const cid = memberCluster.get(rid);
    if (cid !== undefined) (clusters.get(cid) as Cluster).members.push(x.id);
    else {
      clusters.set(a.same_as_rid, { id: a.same_as_rid, kind: 'chasidut_match', members: [rid, x.id], canonical: rid, authors_differ: false, langs_differ: false });
      memberCluster.set(rid, a.same_as_rid);
    }
    memberCluster.set(x.id, cid ?? a.same_as_rid);
  }
  // ytchassidus videos the audio pass found the same as a recording the sites already have (archive_ids `same_as_tier` A:
  // `audio_chasidut`, the copies it did not upload; `audio_hm`, `audio_otzer`, `audio_gurari`, `audio_zichronos`; and
  // `event_parts`, one farbrengen cut differently, joined to the part it overlaps most; `event_audio`, the same confirmed
  // by the whole-file audio check): they join
  // that recording's cluster, or make one with it (kind `ytchassidus_match`); the recording they join stays canonical.
  // A new cluster's id is the rid (otzer, HM), 4e6 + the chasidut key, or 5e6 + the video's key (gurari, zichronos).
  // A second upload of the channel's own class (`reupload`, src `yt`, 2026-12-22) joins the first, after the first has its own cluster.
  const ZKEY = new Map(inp.zichronos.recordings.rows.map((z) => [z.key, z.id]));
  const again = (x: Row): number => (x.y?.arch.same_as_src === 'yt' ? 1 : 0);
  for (const x of [...rows].sort((a, b) => again(a) - again(b))) {
    const a = x.y?.arch;
    if (!a || a.same_as_tier !== 'A' || a.same_as_id === null) continue;
    const target = a.same_as_src === 'hm' || a.same_as_src === 'otzer' ? String(a.same_as_id)
      : a.same_as_src === 'chasidut' ? `c-${b36(a.same_as_id)}`
      : a.same_as_src === 'yt' ? `y-${b36(a.same_as_id)}`
      : a.same_as_src === 'gurari' ? `g-${b36(a.same_as_id)}`
      : a.same_as_src === 'zichronos' && ZKEY.has(a.same_as_id) ? `z-${ZKEY.get(a.same_as_id)}` : null;
    if (target === null || !ROW.has(target)) {
      warnings.push(`${x.id}: same as ${a.same_as_src} ${a.same_as_id}, which is not a recording here`);
      continue;
    }
    const cid = memberCluster.get(target);
    const nid = a.same_as_src === 'hm' || a.same_as_src === 'otzer' ? a.same_as_id
      : a.same_as_src === 'chasidut' ? 4_000_000 + a.same_as_id : 5_000_000 + a.key;
    if (cid !== undefined) (clusters.get(cid) as Cluster).members.push(x.id);
    else {
      if (clusters.has(nid)) throw new Error(`${x.id}: cluster id ${nid} is taken`);
      clusters.set(nid, { id: nid, kind: 'ytchassidus_match', members: [target, x.id], canonical: target, authors_differ: false, langs_differ: false });
      memberCluster.set(target, nid);
    }
    memberCluster.set(x.id, cid ?? nid);
  }
  // R' Yoel Kahn's chazaras (2026-12-23; ../yoelchazara archive_ids `same_as_*`, by audio): a file joins the recording it is
  // the same as (HM's, or another file of this source), which stays canonical unless the row's `main_method` says otherwise
  // (below). A new cluster's id is the rid (HM, otzer), 4e6 / 5e6 + the key (chasidut, ytchassidus), or 6e6 + the main file's key.
  const kLater = (x: Row): number => (x.k?.arch.same_as_src === 'yoelchazara' ? 1 : 0);        // the main files' own clusters first
  for (const x of [...rows].sort((a, b) => kLater(a) - kLater(b))) {
    const a = x.k?.arch;
    const first = a?.same_as_ids[0];
    if (!a || a.same_as_tier !== 'A' || first === undefined) continue;
    const target = kTarget(a.same_as_src, first);
    if (!ROW.has(target)) {
      warnings.push(`${x.id}: same as ${a.same_as_src} ${first}, which is not a recording here`);
      continue;
    }
    const cid = memberCluster.get(target);
    if (cid !== undefined) (clusters.get(cid) as Cluster).members.push(x.id);
    else {
      const nid = first + (a.same_as_src === 'yoelchazara' ? 6_000_000 : a.same_as_src === 'yt' ? 5_000_000 : a.same_as_src === 'chasidut' ? 4_000_000 : 0);
      if (clusters.has(nid)) throw new Error(`${x.id}: cluster id ${nid} is taken`);
      clusters.set(nid, { id: nid, kind: 'yoelchazara_match', members: [target, x.id], canonical: target, authors_differ: false, langs_differ: false });
      memberCluster.set(target, nid);
    }
    memberCluster.set(x.id, cid ?? memberCluster.get(target) as number);
  }
  // a copied Drive's file that holds the whole of a recording here, and more (archive_ids `same_as` tier A, by audio, 2026-12-25): it joins that
  // recording's cluster and is its canonical row (owner, 2026-12-22: the longer version is the main one), unless the canonical one is longer still.
  // A new cluster's id is the rid (HM, otzer), 4e6 / 5e6 + the key (chasidut, ytchassidus), else the file's own key.
  const isDrive = new Set<string>(DRIVE_SRCS);
  for (const x of rows) {
    const s = x.d?.arch.same_as;
    if (!x.d || !s || s.tier !== 'A') continue;
    const target = isDrive.has(s.src) ? `d-${b36(s.id)}` : s.src === 'gurari' ? `g-${b36(s.id)}` : s.src === 'zichronos' ? `z-${ZKEY.get(s.id) ?? ''}` : kTarget(s.src, s.id);
    if (!ROW.has(target)) {
      warnings.push(`${x.id}: same as ${s.src} ${s.id}, which is not a recording here`);
      continue;
    }
    let cid = memberCluster.get(target);
    if (cid === undefined) {
      cid = s.src === 'hm' || s.src === 'otzer' ? s.id : s.src === 'chasidut' ? 4_000_000 + s.id : s.src === 'yt' ? 5_000_000 + s.id : x.d.arch.key;
      if (clusters.has(cid)) throw new Error(`${x.id}: cluster id ${cid} is taken`);
      clusters.set(cid, { id: cid, kind: 'drive_match', members: [target], canonical: target, authors_differ: false, langs_differ: false });
      memberCluster.set(target, cid);
    }
    const cl = clusters.get(cid) as Cluster;
    cl.members.push(x.id);
    memberCluster.set(x.id, cid);
    if (s.main_method && (x.r.duration_s ?? 0) > (ROW.get(cl.canonical)?.r.duration_s ?? 0)) {
      cl.canonical = x.id;
      cl.canonical_method = 'event_audio_longer';
    }
  }
  // the longer version is the main one (archive_ids `main_method` `event_audio_longer`, owner 2026-12-22): a chasidut item or
  // a video that holds the whole of every recording it is the same as (`same_as_rids` / `same_as_ids`) and more. All of
  // them join its cluster and it is the canonical row; the pipeline decided it, this only reads the field.
  for (const x of rows) {
    const a = x.c?.arch ?? x.y?.arch ?? x.k?.arch;
    const cl = a?.main_method ? clusters.get(memberCluster.get(x.id) ?? -1) : undefined;
    if (!a || !cl) continue;
    const ids = x.k ? [...x.k.arch.same_as_ids.map((i) => kTarget(x.k?.arch.same_as_src ?? '', i)), ...x.k.arch.same_as_also.map(([src, i]) => kTarget(src, i))] : x.c ? x.c.arch.same_as_rids.map(String)
      : (x.y?.arch.same_as_ids ?? []).map((i) => (x.y?.arch.same_as_src === 'chasidut' ? `c-${b36(i)}` : String(i)));
    for (const id of ids) {
      const other = memberCluster.get(id);
      if (!ROW.has(id) || other === cl.id) continue;
      const more = other === undefined ? [id] : (clusters.get(other) as Cluster).members;
      if (other !== undefined) clusters.delete(other);
      for (const m of more) {
        cl.members.push(m);
        memberCluster.set(m, cl.id);
      }
    }
    cl.canonical = x.id;
    cl.canonical_method = 'event_audio_longer';
  }
  for (const c of clusters.values()) c.members.sort((a, b) => (ROW.get(a)?.o ?? 0) - (ROW.get(b)?.o ?? 0));
  const canonicalOf = (id: string): string => {
    const c = memberCluster.get(id);
    return c === undefined ? id : (clusters.get(c) as Cluster).canonical;
  };
  // 2026-12-18: a canonical recording's tier-A chasidut copy (a join, no derivation): its class date, pass and event
  // are carried onto the canonical row where that states none (method `from_chasidut_copy`; the event no longer, see below). With several copies, the
  // one with a class day, then the lowest key.
  const chasidutCopyOf = new Map<string, CArchiveIds>();
  const copyRank = (a: CArchiveIds): [number, number] => [a.date_precision === 'day' ? 0 : a.date_method ? 1 : 2, a.key];
  for (const x of rows) {
    const a = x.c?.arch;
    if (!a || memberCluster.get(x.id) === undefined) continue;
    const canon = canonicalOf(x.id);
    if (canon === x.id || ROW.get(canon)?.c) continue;
    const prev = chasidutCopyOf.get(canon);
    if (!prev || cmp(copyRank(a).join('|'), copyRank(prev).join('|')) < 0) chasidutCopyOf.set(canon, a);
  }
  const passOf = (a: CArchiveIds | undefined, method?: 'from_chasidut_copy'): { pass?: PassFields } =>
    a && a.pass_key && a.pass_year != null && a.pass_pos != null && a.pass_method
      ? { pass: { key: a.pass_key, year: a.pass_year, pos: a.pass_pos, method: method ?? (a.pass_method as PassFields['method']),
        ...(a.pass_work ? { work: a.pass_work } : {}), ...(a.pass_cycle ? { cycle: a.pass_cycle } : {}) } } : {};
  // a ytchassidus row's pass (chasidut's rule on the channel's rows; key `yt:<work>:<speaker>:<year>`)
  const ytPassOf = (a: YArchiveIds): { pass?: PassFields } =>
    a.pass_key && a.pass_year != null && a.pass_pos != null && a.pass_method
      ? { pass: { key: a.pass_key, year: a.pass_year, pos: a.pass_pos, method: a.pass_method as PassFields['method'], ...(a.pass_work ? { work: a.pass_work } : {}), ...(a.pass_cycle ? { cycle: a.pass_cycle } : {}) } } : {};
  const eventOf = (a: Pick<CArchiveIds, 'event_key' | 'event_method'> | undefined): { event?: EventFields } =>
    a && a.event_key && a.event_method ? { event: { key: a.event_key, method: a.event_method as EventFields['method'] } } : {};

  // ---- subjects: every unified subject plus pieces first named by a teacher file
  const ALL = new Map<Sid, USubject>(SUB);
  for (const [p, book] of [...extraPieces].sort((a, b) => cmp(a[0], b[0]))) {
    const owner = p.split(':')[1] ?? '';
    const parent = SUB.has(`rebbe:${owner}`) ? `rebbe:${owner}` : SUB.has(`work:${owner}`) ? `work:${owner}` : null;
    ALL.set(p, { key: sidKey(p), sid: p, facet: 'piece', label_he: nz(book), label_en: null, parent_sid: parent, aliases: [] });
  }
  for (const p of [...CPIECE.values()].sort((a, b) => cmp(a.sid, b.sid))) {
    const parent = ALL.has(p.parent_sid) ? p.parent_sid : ALL.has(`rebbe:${p.owner}`) ? `rebbe:${p.owner}` : ALL.has(`work:${p.owner}`) ? `work:${p.owner}` : null;
    ALL.set(p.sid, { key: sidKey(p.sid), sid: p.sid, facet: 'piece', label_he: nz(p.label_he), label_en: null, parent_sid: parent, aliases: [] });
  }
  const SIDS = [...ALL.keys()].sort(cmp);
  // team 5 (data gap 8): a sicha now hangs under its Likkutei Sichos volume (`sec:likkutei_sichos:v15`), so the
  // owner a piece's kind is read from is its parent with `sec:` levels followed up, as `pieceOwner` does below.
  const ownerOf = (sid: Sid): Sid | null => {
    let p = ALL.get(sid)?.parent_sid ?? null;
    for (let i = 0; p !== null && p.startsWith('sec:') && i < 10; i++) p = ALL.get(p)?.parent_sid ?? null;
    return p;
  };
  const pieceFlag = (sid: Sid | null): boolean => {
    const row = sid === null ? undefined : ALL.get(sid);
    return !!row && pieceKind(row.sid, row.label_he, ownerOf(row.sid)) !== 'maamar';
  };
  const SI = new Map(SIDS.map((s, i) => [s, i]));

  const monthId = new Map(inp.vocab.months.map((m) => [m.num, m.id]));
  const parshaChumash = new Map(inp.vocab.parshiyos.map((p) => [p.id, p.chumash]));
  const order = (ids: { id: string }[]): Map<string, number> => new Map(ids.map((x, i) => [x.id, i]));
  const PAR_ORDER = order(inp.vocab.parshiyos);
  const CHU_ORDER = order(inp.vocab.chumashim);
  const WORK_ORDER = order(inp.vocab.works);
  const REBBE_ORDER = order(inp.vocab.rebbes);
  type K = [number, number, string];
  const sortKey = (s: Sid): K => {
    const row = ALL.get(s) as USubject;
    // team 5 (data gap 7): the unified data orders each parent's children itself (subjects `ord`, `ord_method`)
    if (row.ord != null) return [0, row.ord, ''];
    const tail = s.slice(s.indexOf(':') + 1);
    switch (row.facet) {
      case 'parsha': return [0, PAR_ORDER.get(tail) ?? 999, ''];
      case 'chumash': return [0, CHU_ORDER.get(tail) ?? 999, ''];
      case 'work': return [0, WORK_ORDER.get(tail) ?? 999, ''];
      case 'rebbe': return [0, REBBE_ORDER.get(tail) ?? 999, ''];
      case 'calendar': {
        const m = /^(\d\d)(?:-(\d\d))?$/.exec(tail);
        return m ? [0, Number(m[1]) * 100 + Number(m[2] ?? 0), ''] : [1, 0, tail];
      }
      case 'year': return [0, Number(tail), ''];
    }
    const m = /:(\d+)$/.exec(s);
    if (row.facet === 'section' && m) return [0, Number(m[1]), ''];
    return [1, 0, normalize(row.label_he ?? row.label_en ?? s)];
  };
  const siblings = new Map<string, Sid[]>();
  for (const s of SIDS) {
    const p = (ALL.get(s) as USubject).parent_sid ?? '';
    const list = siblings.get(p);
    if (list) list.push(s);
    else siblings.set(p, [s]);
  }
  const ORD = new Map<Sid, number>();
  for (const kids of siblings.values()) {
    const keyed = kids.map((s) => [s, sortKey(s)] as const);
    keyed.sort((a, b) => a[1][0] - b[1][0] || a[1][1] - b[1][1] || cmp(a[1][2], b[1][2]) || cmp(a[0], b[0]));
    keyed.forEach(([s], i) => ORD.set(s, i + 1));
  }
  const subjectPath = (s: Sid, facet: string, slug: string): string => {
    const tail = s.slice(s.indexOf(':') + 1);
    switch (facet) {
      case 'rebbe': return `/seforim/${tail}`;
      case 'work': return `/seforim/w/${slug}`;
      case 'section': return `/seforim/s/${slug}`;
      case 'piece': return `/seforim/p/${slug}`;
      case 'chumash': return `/parsha/${tail}`;
      case 'parsha': return `/parsha/${parshaChumash.get(tail) ?? 'other'}/${tail}`;
      case 'calendar': {
        const m = /^(\d\d)(?:-(\d\d))?$/.exec(tail);
        if (!m) return `/calendar/${slug}`;
        const mid = monthId.get(Number(m[1])) ?? m[1];
        return `/calendar/${mid}` + (m[2] ? `/${Number(m[2])}` : '');
      }
      case 'year': return `/years/${tail}`;
      case 'topic': return `/topics/${slug}`;
      case 'tag': return `/topics/t/${slug}`;
      case 'person': return `/people/${slug}`;
      case 'genre': return `/genres/${slug}`;
    }
    throw new Error(`subject ${s}: unknown facet ${facet}`);
  };

  // ---- team 4 (d1-12): where each recording sits (unified `placements`: primary class, series position, course)
  const PL = new Map(inp.placements.rows.map((p) => [p.rid, p]));
  // ---- units (classes)
  const hmMembers = new Map<number, number[]>();
  for (const r of inp.recordings.rows) for (const c of r.hm_category_ids ?? []) {
    const l = hmMembers.get(c);
    if (l) l.push(r.rid);
    else hmMembers.set(c, [r.rid]);
  }
  const hmOrder = new Map<number, Map<number, number>>(); // cat → rid → ord
  for (const [cat, mem] of hmMembers) {
    const pos = (rid: number): number => {
      const it = HI.get(rid);
      const i = it?.category_ids?.indexOf(cat) ?? -1;
      return i >= 0 ? (it?.category_positions?.[i] ?? 1e9) : 1e9;
    };
    const sorted = [...mem].sort((a, b) => pos(a) - pos(b) || (R.get(a)?.part_no ?? 0) - (R.get(b)?.part_no ?? 0) || a - b);
    hmOrder.set(cat, new Map(sorted.map((rid, i) => [rid, i + 1])));
  }
  const rowUnits = new Map<string, UnitRef[]>();
  const unitSrc = new Map<number, 'hm' | 'otzer'>();
  let missingCats = 0;
  for (const x of rows) {
    if (x.kind !== 'u') continue;
    const r = x.r;
    const refs: UnitRef[] = [];
    if (r.src === 'otzer') {
      const sh = r.otzer_shiur_id === null ? undefined : SH.get(r.otzer_shiur_id);
      if (sh && r.otzer_media_id !== null) {
        const parts = sh.part_ids.filter((p) => R.has(1_000_000 + p));
        const i = parts.indexOf(r.otzer_media_id);
        if (parts.length >= 2 && i >= 0) {
          // ord: unified `recording_facts.class_ord` (the parts in `part_no` order; otzer's list is in the string
          // order of the titles, data gap 3), else the list position
          refs.push({ uid: 1_000_000 + sh.shiur_id, ord: RF.get(r.rid as number)?.class_ord ?? i + 1 });
          unitSrc.set(1_000_000 + sh.shiur_id, 'otzer');
        }
      }
      // team 4 (d1-12): a `chelek_run` class (single-part otzer shiurim joined by their titles' part marker)
      const pl = PL.get(r.rid as number);
      if (pl?.class_method === 'chelek_run' && pl.class_uid !== null && pl.class_ord !== null) {
        refs.push({ uid: pl.class_uid, ord: pl.class_ord });
        unitSrc.set(pl.class_uid, 'otzer');
      }
    } else {
      for (const cat of r.hm_category_ids ?? []) {
        const ords = hmOrder.get(cat) as Map<number, number>;
        if (ords.size < 2) continue;
        if (!HC.has(cat)) {
          missingCats++;
          continue;
        }
        // pos: the item's position in the category as HM serves it (`category_positions`, the
        // album's track number), when known.
        const it = HI.get(r.rid as number);
        const k = it?.category_ids?.indexOf(cat) ?? -1;
        const pos = k >= 0 ? it?.category_positions?.[k] : null;
        refs.push({ uid: cat, ord: ords.get(r.rid as number) as number, ...(typeof pos === 'number' ? { pos } : {}) });
        unitSrc.set(cat, 'hm');
      }
    }
    const prim = PL.get(r.rid as number)?.class_uid;               // team 4: the primary class
    rowUnits.set(x.id, refs.map((u) => (u.uid === prim ? { ...u, primary: true as const } : u)));
  }
  if (missingCats) warnings.push(`${missingCats} HM category references name a category missing from the catalog; no unit for them`);

  // ---- detail rows
  const hosts = audioHosts(inp.site.audio_host);
  const zichronosFile = (z: ZRecording): OwnFile | null =>
    httpsOrNull(z.audio_url) === null ? null : {
      src: 'zichronos', url: z.audio_url, mime: z.audio_content_type || 'audio/mpeg',
      kbps: z.audio_bytes && z.dur_sec ? Math.round((z.audio_bytes * 8) / z.dur_sec / 1000) : null,
    };
  const ownFile = (x: Row): OwnFile | null => {
    if (x.teacher) {
      const a = x.teacher.audio;
      if (!a.public_url) return null;
      const kbps = a.output_size_bytes && a.output_duration_s ? Math.round((a.output_size_bytes * 8) / a.output_duration_s / 1000) : null;
      return { src: 'r2', url: a.public_url, mime: 'audio/mpeg', kbps };
    }
    const r = x.r;
    if (r.src === 'hm') {
      const head = HEAD.get(r.rid as number);
      const it = HI.get(r.rid as number);
      if (!it?.audio_url || head?.status === 404) return null;
      const kbps = head?.content_length && r.duration_s ? Math.round((head.content_length * 8) / r.duration_s / 1000) : null;
      return { src: 'hm', url: it.audio_url, mime: 'audio/mpeg', kbps };
    }
    const m = r.otzer_media_id === null ? undefined : OM.get(r.otzer_media_id);
    if (!m) return null;
    return { src: 'otzer', url: m.url, mime: m.mime, kbps: typeof m.bitrate_kbps === 'number' ? m.bitrate_kbps : null };
  };
  // a chasidut item's copy on R2: ../chasidut/data/r2 public_url, where archive_ids says the copy is ok (`r2_upload`)
  const CR2URL = new Map(inp.chasidut.r2.rows.filter((e) => e.status === 'ok').map((e) => [e.key, e.public_url]));
  const chasidutFile = (a: CArchiveIds): OwnFile | null => {
    const url = a.audio_url_method === 'r2_upload' ? httpsOrNull(CR2URL.get(a.key) ?? a.audio_url ?? null) : null;
    return url === null ? null : {
      src: 'r2', url, mime: 'audio/mpeg',
      kbps: a.audio_bytes && a.duration_s ? Math.round((a.audio_bytes * 8) / a.duration_s / 1000) : null,
    };
  };
  // a ytchassidus video's copy on R2: ../ytchassidus/data/r2 public_url (method `r2_upload`); none for a copy or a held-back video
  const YR2URL = new Map(inp.ytchassidus.r2.rows.map((e) => [e.key, e.public_url]));
  const ytFile = (a: YArchiveIds): OwnFile | null => {
    const url = a.audio_status === 'ok' && a.audio_url_method === 'r2_upload' ? httpsOrNull(YR2URL.get(a.key) ?? null) : null;
    return url === null ? null : {
      src: 'r2', url, mime: 'audio/mpeg',
      kbps: a.audio_bytes && a.duration_s ? Math.round((a.audio_bytes * 8) / a.duration_s / 1000) : null,
    };
  };
  // a chazara's copy on R2 (`audio_url`, method `r2_upload`), an mp3 or an m4a (`audio_mime`)
  const chazaraFile = (a: KArchiveIds): OwnFile | null => {
    const url = a.audio_status === 'ok' && a.audio_url_method === 'r2_upload' ? httpsOrNull(a.audio_url) : null;
    return url === null ? null : { src: 'r2', url, mime: a.audio_mime, kbps: a.audio_bytes && a.duration_s ? Math.round((a.audio_bytes * 8) / a.duration_s / 1000) : null };
  };
  // a copied source's recording on R2, by key (../<project>/data/r2 public_url, 2026-12-26): a Drive file byte for byte (mp3, m4a,
  // wma, mp4 …), the mp3 made of a wav, or the mp3 made of a video's audio (`mime`)
  const DR2 = new Map(inp.drives.map((p) => [p.src, new Map(p.r2.rows.map((e) => [e.key, e]))]));
  const driveFile = (src: DriveSrc, a: DArchiveIds): OwnFile | null => {
    const e = DR2.get(src)?.get(a.key);
    const url = a.audio_status === 'ok' ? httpsOrNull(e?.public_url ?? null) : null;
    const bytes = e?.bytes ?? a.audio_bytes;
    return url === null ? null : { src: 'r2', url, mime: e?.mime || a.audio_mime, kbps: bytes && a.duration_s ? Math.round((bytes * 8) / a.duration_s / 1000) : null };
  };
  const OWN = new Map(rows.map((x) => [x.id, x.d ? driveFile(x.d.p.src, x.d.arch) : x.z ? zichronosFile(x.z.rec) : x.c ? chasidutFile(x.c.arch) : x.y ? ytFile(x.y.arch) : x.k ? chazaraFile(x.k.arch) : ownFile(x)]));
  const ZREC = new Map(inp.zichronos.recordings.rows.map((z) => [z.id, z]));
  const linkOf = (x: Row): SourceLink | null => {
    if (x.z) {
      // the site's page for its number (a copy without one: its original's), else the Spotify episode
      if (policy.sources.zichronos.mode === 'hide') return null;
      const z = x.z.rec;
      const page = (r: ZRecording | undefined): string | null => (r && r.page_opens_id ? httpsOrNull(r.page_url) : null);
      const url = page(z) ?? page(z.same_id ? ZREC.get(z.same_id) : undefined) ?? httpsOrNull(z.spotify_url);
      return url ? { src: 'zichronos', url } : null;
    }
    if (x.d) {
      // a video: on YouTube, while the channel has it (items `url`, the watch page)
      // a file: on the Drive, where the Drive is open to anyone and still has it
      const url = httpsOrNull(x.d.item.url);
      if (x.d.item.status === 'removed' || !url) return null;
      if (x.d.arch.video_id) return /^[A-Za-z0-9_-]{11}$/.test(x.d.arch.video_id) ? { src: x.d.p.src, url: YOUTUBE_WATCH + x.d.arch.video_id } : null;
      return x.d.p.open ? { src: x.d.p.src, url } : null;
    }
    if (x.k) {
      // the episode's page, the tape in the Drive, or (the index's own files) its page on the index; none once it is gone
      const url = httpsOrNull(x.k.item.page_url) ?? httpsOrNull(x.k.item.site_url);
      return x.k.item.status !== 'removed' && url ? { src: 'yoelchazara', url } : null;
    }
    if (x.y) {
      // the video on YouTube; none once the channel has removed it (the recording stays, playing from our R2 copy)
      return x.y.item.status !== 'removed' && /^[A-Za-z0-9_-]{11}$/.test(x.y.arch.video_id)
        ? { src: 'ytchassidus', url: YOUTUBE_WATCH + x.y.arch.video_id } : null;
    }
    if (x.c) {
      // the item's page on video.chasidut.net, which serves http only; none once the site has removed the item
      // (items `status` `removed`: the recording stays, playing from our R2 copy; `chasidut.status` says it is gone)
      const url = x.c.item.page_url;
      return x.c.item.status !== 'removed' && url.startsWith(CHASIDUT_PAGE) ? { src: 'chasidut', url } : null;
    }
    if (x.teacher) {
      if (policy.sources.r2.mode === 'hide') return null;
      const url = httpsOrNull(x.teacher.file.drive_url);
      return url ? { src: x.kind as Src, url } : null;
    }
    const r = x.r;
    if (r.src === 'hm') {
      const p = policy.sources.hm;
      if (p.mode === 'hide' || !p.link) return null;
      const lang = r.lang === 'en' ? 'en' : 'yi';
      return { src: 'hm', url: p.link.replace('{lang}', lang).replace('{hm_item_id}', String(r.hm_item_id)) };
    }
    const p = policy.sources.otzer;
    if (p.mode === 'hide' || !p.link) return null;
    const url = linkable(p.link);
    return url ? { src: 'otzer', url } : null;
  };

  // Hemshech maamarim (pipeline d1-6): placed by unified and gurari's pipelines, carried through.
  const HEM = new Map<string, HemshechPlace>();
  for (const h of inp.hemshechMaamarim.rows) HEM.set(String(h.rid), { hemshech: h.hemshech, maamar: h.maamar, method: h.method });
  const HEM_G = new Map<string, HemshechPlace>(
    inp.gurariHemshech.files.map((h) => [h.drive_id, { hemshech: h.hemshech, maamar: h.maamar, method: h.method }]),
  );
  // a ytchassidus row: by the same rule in ../ytchassidus/scripts/archive_ids.py (its table hemshech_maamarim, 2026-12-22)
  const HEM_Y = new Map(inp.ytchassidus.hemshechMaamarim.rows.map((h) => [h.n, { hemshech: h.hemshech, maamar: h.maamar, method: h.method }]));
  const HEM_D = new Map(inp.drives.flatMap((d) => d.hemshechMaamarim.rows).map((h) => [h.key, { hemshech: h.hemshech, maamar: h.maamar, method: h.method }]));
  // a chasidut row: placed by the same rule in ../chasidut/scripts/archive_place.py (`hemshech_*` columns)
  const hemshechOf = (x: Row): HemshechPlace | undefined =>
    x.teacher ? (x.teacher.t.name === 'gurari' ? HEM_G.get(x.teacher.file.drive_id) : undefined)
      : x.c ? (x.c.arch.hemshech_key && x.c.arch.hemshech_method
        ? { hemshech: x.c.arch.hemshech_key, maamar: x.c.arch.hemshech_maamar || null, method: x.c.arch.hemshech_method as HemshechPlace['method'] } : undefined)
        : x.y ? HEM_Y.get(x.y.arch.key) : x.d ? HEM_D.get(x.d.arch.key) : HEM.get(x.id);
  const HEM_WORKS = new Set(inp.hemshechim.hemshechim.map((h) => h.work));
  const hemshechField = (x: Row): { hemshech?: HemshechPlace } => {
    const h = hemshechOf(x);
    // a zichronos row in a hemshech's work is a story or overview ABOUT the hemshech (its index topic), not a study of one of its maamarim
    // a chasidut row is not placed yet: it is in ../chasidut/data/archive_review (`hemshech_unplaced`)
    if (!h && !x.z && !x.c && !x.y && !x.k && !x.d && (x.r.work ?? []).some((w) => HEM_WORKS.has(w))) warnings.push(`${x.id}: in a hemshech's work but not in hemshech_maamarim`);
    return h ? { hemshech: h } : {};
  };

  // RecordingDetail.zichronos (pipeline d1-11): ../zichronos/data/ carried through
  const ZINST = new Map<string, ZichronosInstallment[]>();
  for (const t of [...inp.zichronos.installments.rows].sort((a, b) => a.i - b.i)) {
    const l = ZINST.get(t.recording_id) ?? [];
    l.push({ i: t.i, title: t.title, at_sec: t.at_sec, end_sec: t.end_sec, pieces: t.piece_ids.map((p) => `z-${p}`), piece_method: t.piece_method || null });
    ZINST.set(t.recording_id, l);
  }
  const zichronosField = (x: Row): { zichronos?: ZichronosFields } => {
    if (!x.z) return {};
    const z = x.z.rec;
    const a = x.z.arch;
    const ymk = z.year_month_key;
    return {
      zichronos: {
        site_id: z.id, n: nz(z.n), listing: z.listing, desc: nz(z.desc), is_full: z.is_full, rebbe_voice: z.voice === 'rebbe',
        spotify_url: httpsOrNull(z.spotify_url), feed_date: isoDateOrNull(z.feed_date), feed_order: z.feed_order, parts: z.parts,
        installments: ZINST.get(z.id) ?? [],
        piece_of: z.in_id ? { id: `z-${z.in_id}`, at_sec: z.at_sec, installment: z.in_installment, method: z.in_installment_method || null } : null,
        same_as: z.same_id ? `z-${z.same_id}` : null,
        year_place: ymk && z.year_method && a.year_cal_sid ? {
          month_key: ymk, month_name: z.year_month_name, month_order: z.year_month_order ?? 0, day: z.year_day,
          day_order: z.year_day_order ?? 0, method: z.year_method, cal: a.year_cal_sid,
        } : null,
        subjects: z.subject_keys, subject_cal: a.subject_cal_sids, subject_year: a.subject_year_sids,
        subject_topics: a.subject_topic_sids ?? [], subject_speakers: a.subject_speaker_ids ?? [],
        title_heb_years: z.title_heb_years, title_greg_years: z.title_greg_years,
        shelf: z.shelf ? { shelf: z.shelf, group: nz(z.shelf_group), order: z.shelf_order } : null,
      },
    };
  };

  // a chasidut item's class date: archive_ids' date columns, in unified `recording_dates/`'s shape ('' is none)
  const chasidutDates = (a: Pick<CArchiveIds, 'taught_year' | 'recorded_date' | 'recorded_cal' | 'date_precision' | 'date_method' | 'date_ceiling' | 'date_ceiling_method'>): URecordingDates => ({
    rid: 0, taught_year: a.taught_year, recorded_date: a.recorded_date, recorded_cal: a.recorded_cal, date_precision: a.date_precision,
    date_method: (nz(a.date_method) as StatedDateMethod | null), date_ceiling: a.date_ceiling,
    date_ceiling_method: (nz(a.date_ceiling_method) as URecordingDates['date_ceiling_method']),
  });
  // RecordingDetail.chasidut (pipeline d1-15): ../chasidut/data/ items and archive_ids carried through
  const chasidutField = (x: Row): { chasidut?: ChasidutFields } => {
    if (!x.c) return {};
    const { item: i, arch: a } = x.c;
    return {
      chasidut: {
        site_id: i.id, kind: i.kind, status: i.status === 'removed' ? 'removed' : 'live', last_seen: isoDateOrNull(i.last_seen ?? ''), page_url: i.page_url, description: nz(i.description), added: isoDateOrNull(i.added),
        views: i.views, category: i.categories[0] ?? null, subcategory_id: i.subcategory_ids[0] ?? null,
        area: a.area && a.area_method ? { key: a.area, method: a.area_method as 'subcategory_map' | 'item_map' } : null,
        speaker_method: nz(a.speaker_method), subject_methods: a.subject_methods, quality: a.quality,
        ...(a.speaker_title && a.speaker_title_method ? { speaker_title: { name: a.speaker_title, method: a.speaker_title_method as NonNullable<ChasidutFields['speaker_title']>['method'] } } : {}),
        ...(a.speaker_name && (a.speaker_name_method === 'title_speaker' || a.speaker_name_method === 'title_name_grouped') ? { speaker_name: { name: a.speaker_name, method: a.speaker_name_method } } : {}),
        audio_status: a.audio_status, audio_url_method: (nz(a.audio_url_method) as ChasidutFields['audio_url_method']),
        same_as: a.same_as_rid !== null && (a.same_as_tier === 'A' || a.same_as_tier === 'B')
          ? { rid: a.same_as_rid, rids: a.same_as_rids, method: a.same_as_method, tier: a.same_as_tier } : null,
      },
    };
  };

  // RecordingDetail.ytchassidus (2026-12-21): ../ytchassidus/data/ items and archive_ids carried through
  const ytField = (x: Row): { ytchassidus?: YtchassidusFields } => {
    if (!x.y) return {};
    const { item: i, arch: a } = x.y;
    return {
      ytchassidus: {
        video_id: a.video_id, status: i.status === 'removed' ? 'removed' : 'live', upload_date: isoDateOrNull(i.upload_date),
        upload_date_method: i.upload_date_method, views: i.views, playlist: a.playlist_pn,
        speaker_method: nz(a.speaker_method),
        ...(a.unified_speaker_id === null && a.speaker_title && a.speaker_title_method ? { speaker_name: { name: a.speaker_title, method: a.speaker_title_method } } : {}),
        subject_methods: a.subject_methods, quality: a.quality, audio_status: a.audio_status,
        audio_url_method: a.audio_url_method === 'r2_upload' ? 'r2_upload' : null,
        same_as: a.same_as_id !== null && (a.same_as_tier === 'A' || a.same_as_tier === 'B')
          ? { src: a.same_as_src, id: a.same_as_id, rid: a.same_as_rid, method: a.same_as_method, tier: a.same_as_tier, score: a.same_as_score } : null,
      },
    };
  };

  // RecordingDetail.yoelchazara and .farbrengen (2026-12-23): ../yoelchazara/data/ items, archive_ids and links carried through
  const farbrengenOf = (a: Pick<KArchiveIds, 'farbrengen' | 'farbrengen_he' | 'farbrengen_key' | 'farbrengen_method' | 'farbrengen_days' | 'farbrengen_days_method'>): { farbrengen?: Farbrengen } => (!a.farbrengen && !a.farbrengen_days.length ? {} : {
    farbrengen: {
      key: nz(a.farbrengen_key), label: a.farbrengen, label_he: a.farbrengen_he, method: nz(a.farbrengen_method) as Farbrengen['method'],
      days: a.farbrengen_days.map(([year, md, part, date]) => ({ year, cal: `cal:${md}`, part, date })),
      days_method: nz(a.farbrengen_days_method) as Farbrengen['days_method'],
    },
  });
  const chazaraField = (x: Row): { yoelchazara?: YoelchazaraFields; farbrengen?: Farbrengen } => {
    if (!x.k) return KLINK.has(x.id) ? farbrengenOf(KLINK.get(x.id) as KLink) : {};
    const { item: i, arch: a } = x.k;
    return {
      ...farbrengenOf(a),
      yoelchazara: {
        origin: a.origin, source_title: i.title, title_method: a.title_method, index_url: httpsOrNull(i.site_url), youtube_ids: i.youtube_ids, provided_by: nz(i.provided_by),
        tape: a.tape ? { folder: a.tape.folder, no: a.tape.tape, name: a.tape.name, side: a.tape.side, note: a.tape_note } : null,
        quality: a.quality, speech_s: a.speech_s, superseded: a.superseded, subject_methods: a.subject_methods, audio_status: a.audio_status,
        same_as: a.same_as_tier ? { src: a.same_as_src, ids: [...a.same_as_ids.map((n) => kTarget(a.same_as_src, n)), ...a.same_as_also.map(([src, n]) => kTarget(src, n))], method: a.same_as_method, own_audio_s: a.own_audio_s } : null,
      },
    };
  };

  // RecordingDetail.drive (2026-12-25; videos 2026-12-26): ../<project>/data/ items and archive_ids carried through
  const DPL = new Map(inp.drives.map((p) => [p.src, new Map(p.playlists.rows.map((l) => [l.pn, l.title]))]));
  const driveField = (x: Row): { drive?: DriveFields } => {
    if (!x.d) return {};
    const { p, item: i, arch: a } = x.d;
    const playlists = [...(a.playlists ?? [])].sort((m, n) => m - n).map((pn) => {
      const name = DPL.get(p.src)?.get(pn);
      if (name === undefined) throw new Error(`${p.src} ${a.key}: playlist ${pn} is not in data/youtube/playlists`);
      return { pn, name };
    });
    return {
      drive: {
        path: i.path ?? '', video_id: a.video_id || null, status: i.status === 'removed' ? 'removed' : 'live', title_method: a.title_method, speaker_method: a.speaker_method || null, speaker_name: nz(a.speaker_name),
        place: a.place ? { en: a.place, he: a.place_he } : null, subject_methods: a.subject_methods, quality: a.quality,
        ...(playlists.length ? { playlists } : {}),
        same_as: a.same_as ? { src: a.same_as.src, id: a.same_as.id, method: a.same_as.method, tier: a.same_as.tier, score: a.same_as.score ?? null } : null,
      },
    };
  };

  // Data gaps (team 3): unified `recording_facts/` carried as is, each key only where set.
  const factFields = (f: URecordingFacts | undefined): Partial<RecordingDetail> => {
    if (!f) return {};
    return {
      ...(f.part_no_method ? { part_no_method: f.part_no_method } : {}),
      ...(f.class_kind && f.class_kind_method ? { class_kind: { kind: f.class_kind, method: f.class_kind_method } } : {}),
      ...(f.occasion ? { occasion: f.occasion } : {}),
      ...(f.lesson ? { lesson: f.lesson } : {}),
      ...(f.audio_status && f.audio_status_method ? { audio_status: { status: f.audio_status, method: f.audio_status_method } } : {}),
      ...(f.facet_fill_method ? { fills: f.facet_fill_method } : {}),
      ...(f.title_method ? { title_method: f.title_method } : {}),
      ...(f.rebbe_method ? { rebbe_method: f.rebbe_method } : {}),
    };
  };
  // 2026-12-24: the maamar the transcript reads, where the source names another: what the source said
  const refiledField = (x: Row): Partial<RecordingDetail> => {
    const c = x.c ? inp.chasidut.refiled[String(x.c.arch.key)] : x.y ? inp.ytchassidus.refiled[String(x.y.arch.key)] : undefined;
    if (c) {
      const changed = c.title_method === 'transcript';
      return {
        ...(changed ? { title_method: 'transcript' as const } : {}),
        refiled: {
          method: 'transcript', source_piece_sid: c.piece_catalog ? (PIECE_ALIAS.get(c.piece_catalog) ?? c.piece_catalog) : null,
          ...(c.section ? { source_section: nz(c.section_catalog ?? '') } : {}), source_title: changed ? c.source_title : null,
        },
      };
    }
    const sec = x.r.rid === null ? undefined : inp.sectionsRefiled[String(x.r.rid)];
    if (x.r.piece_method !== 'transcript' && !sec) return {};
    const raw = x.r.piece_method === 'transcript' ? x.r.piece_raw_sid ?? null : null;
    const f = x.r.rid === null ? undefined : RF.get(x.r.rid);
    return {
      refiled: {
        method: 'transcript', source_piece_sid: raw === null ? null : (PIECE_ALIAS.get(raw) ?? raw),
        ...(sec ? { source_section: sec.section_catalog[0] ?? null } : {}), source_title: f?.title_method === 'transcript' ? f.source_title : null,
      },
    };
  };
  // the longer version of a cluster (canonical_method) lists the series of the recordings it holds, method `cluster`, as
  // unified's placements do for the canonical row of its own clusters
  const heldSeries = (x: Row): Pick<RecordingDetail, 'series_ids'> => {
    const cl = clusters.get(memberCluster.get(x.id) ?? -1);
    if (!cl?.canonical_method || cl.canonical !== x.id) return {};
    const own = x.folder;
    const held = new Set<string>();
    for (const m of cl.members) {
      const y = ROW.get(m);
      const s = y === undefined || m === x.id ? null : y.kind === 'u' ? (y.r.series_id === null ? null : String(y.r.series_id)) : y.folder;
      if (s !== null && s !== own) held.add(s);
    }
    return held.size === 0 ? {} : { series_ids: [...(own === null ? [] : [{ id: own, method: 'own' as const }]), ...[...held].sort(cmp).map((id) => ({ id, method: 'cluster' as const }))] };
  };
  const details: RecordingDetail[] = rows.map((x) => {
    const r = x.r;
    const sids: Sid[] = [];
    for (const k of UNIFIED_FACET_KEYS) for (const s of r[k] ?? []) sids.push(s);
    if (r.piece_sid) sids.push(r.piece_sid);
    const f = [...new Set(sids.map((s) => SI.get(s)).filter((i): i is number => i !== undefined))].sort((a, b) => a - b);
    if (f.length !== new Set(sids).size) warnings.push(`${x.id}: a facet sid is not a subject`);
    const cid = memberCluster.get(x.id);
    const cl = cid === undefined ? undefined : clusters.get(cid);
    const members = [x.id, ...(cl?.members ?? []).filter((m) => m !== x.id)];
    const { play, alts } = resolvePlay(policy, members.map((id) => ({ id, file: OWN.get(id) ?? null })), hosts);
    const sh = r.otzer_shiur_id === null ? undefined : SH.get(r.otzer_shiur_id);
    let teacher: TeacherFields | null = null;
    if (x.teacher) {
      const tf = x.teacher.file;
      teacher = {
        collection: nz(tf.collection), folder_path: tf.folder_path, filename: tf.filename, language_label: nz(tf.language_label),
        audience: nz(tf.audience), track: nz(tf.track), venue: nz(tf.venue), subject: nz(tf.subject), book: nz(tf.book),
        series: nz(tf.series), perek: nz(tf.perek), part_number: tf.part_number, part_suffix: nz(tf.part_suffix),
        part_ref: nz(tf.part_ref), recorded_date: nz(tf.recorded_date), hebrew_date: nz(tf.hebrew_date),
        taught_year: tf.taught_year, warnings: [...(x.teacher.audio.warnings ?? [])],
        drive_modified: isoDateOrNull(tf.drive_modified), drive_modified_at: httpDateIso(x.teacher.audio.source_drive_last_modified),
        duplicate_of: duplicateOf.get(x.id) ?? null,
        // pipeline d1-14: a channel row's message and post time; a gurari row's copy on the channel (keys only where set)
        ...((m) => m ? { source_id: m.source_id, posted_at: nz(m.posted_at) } : {})(x.kind === 'mgourarie' ? chan.meta.get(tf.key) : undefined),
        ...((u) => u ? { telegram_url: u } : {})(x.kind === 'gurari' ? chan.telegramOfDrive.get(tf.drive_id) : undefined),
        ...(tf.class_date_method === undefined ? {} : {
          class_date: isoDateOrNull(tf.class_date), class_time: nz(tf.class_time),
          class_date_method: (nz(tf.class_date_method) as ClassDateMethod | null),
        }),
      };
    }
    const dead = r.src === 'hm' && HEAD.get(r.rid as number)?.status === 404;
    return {
      id: x.id, o: x.o, src: r.src, title: r.title, speaker_id: r.speaker_id, ...((co) => (co.length ? { co_speakers: co } : {}))((x.c ?? x.y)?.arch.co_speakers ?? []), ...(r.speaker_id !== null && REBBE_IDS.has(r.speaker_id) ? { rebbe_speaks: true as const } : {}), speaker_method: r.speaker_method,
      lang: r.lang, spoken_lang: r.spoken_lang, spoken_lang_method: (r.spoken_lang_method ?? null) as SpokenLangMethod | null, l: x.l, duration_s: r.duration_s, part_no: r.part_no,
      rebbe: r.rebbe ?? [], work: r.work ?? [], section: r.section ?? [], parsha: r.parsha ?? [], cal: r.cal ?? [],
      year: r.year ?? [], genre: r.genre ?? [], topics: r.topics ?? [], persons: r.persons ?? [], cal_role: r.cal_role ?? {},
      piece_sid: r.piece_sid, piece_method: r.piece_method, f,
      tanya_cycle: r.tanya_cycle ?? null, hm_event: r.hm_event ?? null, tanya_portion: r.tanya_portion ?? null,
      series_id: x.teacher || x.c || x.y || x.k || x.d ? x.folder : r.series_id === null ? null : String(r.series_id),
      cluster: cl ? { id: cl.id, kind: cl.kind, canonical: cl.canonical, members: cl.members } : null,
      canonical: canonicalOf(x.id) === x.id, xmatch_tier: r.xmatch_tier,
      flags: [
        ...(r.flags ?? []), ...(pieceFlag(r.piece_sid) ? ['piece_not_maamar'] : []), ...(duplicateOf.has(x.id) ? ['teacher_duplicate'] : []),
        ...(zCopyOf.has(x.id) ? ['zichronos_copy'] : []), ...(zPieceOf.has(x.id) ? ['zichronos_piece'] : []),
        ...(x.c?.arch.quality ?? []).filter((q) => q === 'stub' || q === 'deleted' || q === 'duplicate').map((q) => `chasidut_${q}`),
        ...(x.c?.item.status === 'removed' ? ['chasidut_removed'] : []),
        ...(x.y?.arch.quality ?? []).map((q) => `ytchassidus_${q}`),
        ...(x.k?.arch.quality ?? []).map((q) => `yoelchazara_${q}`),
        ...(x.d?.arch.quality ?? []).map((q) => `drive_${q}`),
      ],
      units: rowUnits.get(x.id) ?? [],
      ...placementFields(x.kind === 'u' && r.rid !== null ? PL.get(r.rid) : undefined),
      ...heldSeries(x),
      // a chasidut row's course by unified's key rule (../chasidut archive_ids `course_*`): the speaker's HM/otzer course
      // with the same key, or a new one (courses.json below); a row with a pass takes the pass instead (below)
      // a ytchassidus row's course likewise (2026-12-22; ../ytchassidus archive_ids `course_*`, a pass among them)
      ...((a) => (a && a.course != null && a.course_method ? { course: { id: a.course, method: a.course_method } } : {}))(x.c?.arch ?? x.y?.arch ?? x.d?.arch),
      ids: {
        rid: r.rid, otzer_media_id: r.otzer_media_id, otzer_shiur_id: r.otzer_shiur_id, hm_item_id: r.hm_item_id,
        hm_category_ids: r.hm_category_ids ?? [],
        otzer_term_ids: sh ? [...new Set([...sh.presenter_ids, ...sh.lang_ids, ...sh.litwork_ids, ...sh.topic_ids])].sort((a, b) => a - b) : [],
        drive_id: x.d ? x.d.arch.drive_id || null : x.teacher && x.teacher.file.drive_id ? x.teacher.file.drive_id : null, teacher_key: x.teacher ? x.teacher.file.key : null,
      },
      hm_paths: (r.hm_category_ids ?? []).flatMap((c) => {
        const cat = HC.get(c);
        return cat ? [cat.path_ids] : [];
      }),
      dead, play, alts, link: linkOf(x), download: play !== null && policy.sources[play.src].download && linkable(play.url) !== null,
      teacher, transcript: false,
      ...hemshechField(x),
      ...zichronosField(x),
      ...chasidutField(x),
      ...ytField(x),
      ...chazaraField(x),
      ...driveField(x),
      ...(x.d && x.d.arch.series_pos !== null && x.folder !== null ? { series_pos: x.d.arch.series_pos } : {}),
      ...(x.d && x.d.arch.part_no !== null && x.d.arch.part_no_method ? { part_no_method: x.d.arch.part_no_method as PartNoMethod } : {}),
      ...(x.k && x.k.arch.series_pos !== null && x.folder !== null ? { series_pos: x.k.arch.series_pos } : {}),
      ...(x.k && x.k.arch.part_no !== null && x.k.arch.part_no_method ? { part_no_method: x.k.arch.part_no_method as PartNoMethod } : {}),
      ...(x.y && x.y.arch.series_pos !== null && x.folder !== null ? { series_pos: x.y.arch.series_pos } : {}),
      ...(x.y && x.y.arch.part_no !== null && x.y.arch.part_no_method ? { part_no_method: x.y.arch.part_no_method as PartNoMethod } : {}),
      ...(x.c && x.c.arch.series_pos !== null && x.folder !== null ? { series_pos: x.c.arch.series_pos } : {}),
      ...(x.c && x.c.arch.part_no !== null && x.c.arch.part_no_method ? { part_no_method: x.c.arch.part_no_method as PartNoMethod } : {}),
      // Title parses done upstream (unified text_fields.py), each with its method; keys only where set.
      ...(r.title_stem && r.title_part != null && r.title_part_method ? { title_part: { stem: r.title_stem, n: r.title_part, method: r.title_part_method } } : {}),
      ...(r.mitzvos && r.mitzvos_method ? { mitzvos: { p: r.mitzvos.p, n: r.mitzvos.n, method: r.mitzvos_method } } : {}),
      ...(r.audio_kind && r.audio_kind_method ? { audio_kind: { kind: r.audio_kind, method: r.audio_kind_method } } : {}),
      ...((f) => (kFilled.has(x.id) ? { ...f, fills: { ...(f.fills ?? {}), ...kFilled.get(x.id) } } : f))(factFields(x.teacher || x.z || x.c || x.y || x.k || x.d ? undefined : RF.get(r.rid as number))),
      ...refiledField(x),
      ...(named.has(x.id) ? { title_method: 'class_name' as const, class_name: named.get(x.id)! } : {}),
      ...((u) => (u ? { round: { key: u.round, about: u.about, no: u.no, ord: u.ord, he: u.he, en: u.en, year: u.year, method: u.method } } : {}))(ROUNDS.get(x.id)),
      ...((st) => (st ? { section_starts: st } : {}))(STARTS.get(x.id)),
      ...((pos) => (pos != null && x.folder !== null ? { series_pos: pos } : {}))(NAMES.get(x.id)?.series_pos),
      // gap 1 (team 2): when the class was given, unified `recording_dates/` as it is (no parsing here).
      ...((dt) => dt && (dt.date_method || dt.date_ceiling) ? {
        class_date: {
          taught_year: dt.taught_year, recorded_date: dt.recorded_date, recorded_cal: dt.recorded_cal,
          precision: dt.date_precision, method: dt.date_method,
          ceiling: dt.date_ceiling, ceiling_method: dt.date_ceiling_method,
        },
      } : {})(x.teacher || x.z ? undefined : x.c ? chasidutDates(x.c.arch) : x.y ? chasidutDates(x.y.arch) : x.k ? chasidutDates(x.k.arch) : x.d ? chasidutDates(x.d.arch) : ((rd, cp) => rd?.taught_year == null && cp?.date_method
        ? { ...chasidutDates(cp), date_method: 'from_chasidut_copy' as StatedDateMethod,
          ...(rd?.date_ceiling ? { date_ceiling: rd.date_ceiling, date_ceiling_method: rd.date_ceiling_method } : {}) }
        : rd)(RD.get(r.rid as number), chasidutCopyOf.get(x.id))),
      ...(x.c ? passOf(x.c.arch) : x.y ? ytPassOf(x.y.arch) : x.d ? (x.d.arch.pass ? { pass: x.d.arch.pass as PassFields } : {}) : passOf(chasidutCopyOf.get(x.id), 'from_chasidut_copy')),
      // the event is not copied onto a canonical row (2026-12-18): a canonical HM part's copy can name another evening's
      // key than its sibling parts, and an HM row has no event of its own to agree with; only chasidut rows carry it; a chazara is no part of the farbrengen it reviews (`farbrengen`)
      ...(x.c ? eventOf(x.c.arch) : x.y?.arch.event_key ? eventOf(x.y.arch) : x.d?.arch.event ? { event: x.d.arch.event as EventFields } : {}),
    };
  });
  const canon = details.filter((d) => d.canonical);
  const secs = (ds: RecordingDetail[]): number => ds.reduce((s, d) => s + (d.duration_s ?? 0), 0);
  /**
   * The headline rule (types.ts `Totals`): canonical and not a duplicate (teacher file or zichronos copy). A zichronos
   * piece is inside its full recording, so it counts only where that recording does not: never in the archive's
   * headline, for a speaker only when the full recording is another speaker's, for a subject only when the full
   * recording does not carry the subject (or one under it).
   */
  // chasidut stubs (under 2 minutes), items the site titles נמחק (deleted) and items an override names as another
  // chasidut item's duplicate (../chasidut/data/overrides/duplicates.json) are kept but counted nowhere, like a copy
  const cWeak = rows.filter((x) => x.c?.arch.quality.some((q) => q === 'stub' || q === 'deleted' || q === 'duplicate')).map((x) => x.id);
  // ytchassidus stubs (under 2 minutes, outside a short-by-nature playlist) likewise (archive_ids `quality` `stub`)
  const yWeak = rows.filter((x) => x.y?.arch.quality.includes('stub')).map((x) => x.id);
  const kWeak = rows.filter((x) => x.k?.arch.quality.includes('stub')).map((x) => x.id);
  const dWeak = rows.filter((x) => x.d?.arch.quality.includes('stub')).map((x) => x.id);
  const dups = new Set([...duplicateOf.keys(), ...zCopyOf.keys(), ...cWeak, ...yWeak, ...kWeak, ...dWeak]);
  const uncounted = new Set([...dups, ...zPieceOf.keys()]);
  const counted = details.filter((d) => d.canonical && !dups.has(d.id));
  const DET = new Map(details.map((d) => [d.id, d]));
  /** The full recording a zichronos piece is part of, or undefined. */
  const fullOf = (d: RecordingDetail): RecordingDetail | undefined => {
    const f = zPieceOf.get(d.id);
    return f === undefined ? undefined : DET.get(f);
  };
  /** Distinct speakers, the Rebbe left out: he is not counted among the teachers (owner decision 23). */
  const totalsOf = (ds: RecordingDetail[]): Totals => ({
    recordings: ds.length, hours: hours(secs(ds)),
    speakers: new Set(ds.filter((d) => !d.rebbe_speaks).map((d) => d.speaker_id).filter((x) => x !== null)).size,
  });

  // ---- speakers
  const bySpeaker = new Map<number, RecordingDetail[]>();
  for (const d of details) if (d.speaker_id !== null) {
    const l = bySpeaker.get(d.speaker_id);
    if (l) l.push(d);
    else bySpeaker.set(d.speaker_id, [d]);
  }
  const speakerSlug = (name: string | null, fixed?: string): string => fixed || latinSlug(name ?? '');
  // every speaker is unified's, Rabbi Baras (9001) and the other source teachers included (2026-12-21); Baras keeps
  // the slug in ../baras/sync.json so his URL (/speakers/9001-rabbi-baras) never moves with his English name
  const speakerRows = inp.speakers.rows.map((s) => ({
    id: s.speaker_id, name_he: s.name_he, name_en: s.name_en, name_en_method: (s.name_en_method ?? null) as NameEnMethod | null, is_person: s.is_person, role: s.role ?? 'teacher', otzer_term_ids: s.otzer_term_ids ?? [],
    hm_author_ids: s.hm_author_ids ?? [], otzer_classes: s.otzer_classes, hm_items: s.hm_items,
    slug: s.speaker_id === inp.baras.speakerId ? inp.barasSpeaker.slug : undefined,
    sites: (s.sites ?? []).filter((x) => linkable(x.url) !== null).map((x) => ({ kind: x.kind, url: x.url, name: { he: x.name_he, en: x.name_en } })),
  })).sort((a, b) => a.id - b.id);
  const speakers: Speaker[] = speakerRows.map((s) => {
    const ds = bySpeaker.get(s.id) ?? [];
    const cs = ds.filter((d) => d.canonical);
    const slug = speakerSlug(s.name_en, s.slug);
    return {
      id: s.id, name_he: s.name_he, name_en: s.name_en, name_en_method: s.name_en_method, slug, path: slug ? `/speakers/${s.id}-${slug}` : `/speakers/${s.id}`,
      is_person: s.is_person, role: s.role, recordings: ds.length, canonical: cs.length, hours: hours(secs(cs)),
      total: totalsOf(cs.filter((d) => !dups.has(d.id) && (!zPieceOf.has(d.id) || fullOf(d)?.speaker_id !== d.speaker_id))),
      by_src: { hm: 0, otzer: 0, gurari: 0, baras: 0, zichronos: 0, chasidut: 0, ytchassidus: 0, yoelchazara: 0, ...Object.fromEntries(SRCS.map((k) => [k, ds.filter((d) => d.src === k).length])) } as Record<Src, number>,
      otzer_term_ids: s.otzer_term_ids, hm_author_ids: s.hm_author_ids, otzer_classes: s.otzer_classes, hm_items: s.hm_items,
      ...(s.sites.length ? { sites: s.sites } : {}),
    };
  });
  const knownSpeakers = new Set(speakers.map((s) => s.id));
  for (const d of details) if (d.speaker_id !== null && !knownSpeakers.has(d.speaker_id)) warnings.push(`${d.id}: speaker ${d.speaker_id} is not in speakers`);

  // ---- subjects
  const subRows = SIDS.map(() => ({ all: 0, canon: 0, secs: 0, sp: new Set<number>() }));
  for (const d of details) for (const i of d.f) {
    const a = subRows[i] as (typeof subRows)[number];
    a.all++;
    if (d.canonical) {
      a.canon++;
      a.secs += d.duration_s ?? 0;
      if (d.speaker_id !== null && !d.rebbe_speaks) a.sp.add(d.speaker_id);
    }
  }
  // headline totals: each counted row counts once for every subject it carries and every ancestor of those
  const parentIdx = SIDS.map((s) => {
    const p = (ALL.get(s) as USubject).parent_sid;
    return p === null ? null : (SI.get(p) ?? null);
  });
  const lineage = new Map<number, number[]>();
  const lineageOf = (i: number): number[] => {
    let l = lineage.get(i);
    if (l) return l;
    l = [i];
    const seen = new Set([i]);
    for (let p = parentIdx[i] ?? null; p !== null && !seen.has(p); p = parentIdx[p] ?? null) {
      seen.add(p);
      l.push(p);
    }
    lineage.set(i, l);
    return l;
  };
  const tot = SIDS.map(() => ({ n: 0, secs: 0, sp: new Set<number>() }));
  for (const d of counted) {
    const all = new Set<number>();
    for (const i of d.f) for (const a of lineageOf(i)) all.add(a);
    const full = fullOf(d);
    if (full) for (const i of full.f) for (const a of lineageOf(i)) all.delete(a);
    for (const a of all) {
      const t = tot[a] as (typeof tot)[number];
      t.n++;
      t.secs += d.duration_s ?? 0;
      if (d.speaker_id !== null && !d.rebbe_speaks) t.sp.add(d.speaker_id);
    }
  }
  const ALSO_IN = new Map(inp.workRelations.relations.filter((x) => ALL.has(x.work) && ALL.has(x.also_in)).map((x) => [x.work, {
    sid: x.also_in, relation: x.relation, section: x.also_in_section && ALL.has(x.also_in_section) ? x.also_in_section : null,
  }]));
  for (const x of inp.workRelations.relations) if (!ALL.has(x.work) || !ALL.has(x.also_in)) warnings.push(`vocab/work_relations.json: ${x.work} or ${x.also_in} is not a subject`);
  const subjects: Subject[] = SIDS.map((s, i) => {
    const row = ALL.get(s) as USubject;
    const slug = subjectSlug(s, row.key);
    const a = subRows[i] as (typeof subRows)[number];
    const parent = row.parent_sid === null ? null : (SI.get(row.parent_sid) ?? null);
    if (row.parent_sid !== null && parent === null) warnings.push(`subject ${s}: parent ${row.parent_sid} is missing`);
    return {
      i, sid: s, key: row.key, facet: row.facet as Facet, label_he: row.label_he, label_en: row.label_en, parent, n: row.n ?? null,
      ord: ORD.get(s) as number, aliases: row.aliases ?? [], slug, path: subjectPath(s, row.facet, slug),
      recordings: a.all, canonical: a.canon, hours: hours(a.secs), speakers: a.sp.size,
      total: { recordings: (tot[i] as (typeof tot)[number]).n, hours: hours((tot[i] as (typeof tot)[number]).secs), speakers: (tot[i] as (typeof tot)[number]).sp.size },
      ...(row.facet === 'piece' ? { kind: pieceKind(s, row.label_he, ownerOf(s)) } : {}),
      ...(row.short_method ? { short: { he: row.short_he ?? null, en: row.short_en ?? null, method: row.short_method } } : {}),
      ...(row.cal_kind ? { cal_kind: row.cal_kind } : {}),
      // d1-13: team 5's level and ord method, carried as they are
      ...(row.level ? { level: row.level as SectionLevel } : {}),
      ...(row.ord_method && row.ord != null ? { ord_method: row.ord_method as NonNullable<Subject['ord_method']> } : {}),
      // upstream-gaps row 22: vocab/work_relations.json, on the work that is also printed in another
      ...(ALSO_IN.has(s) ? { also_in: ALSO_IN.get(s) as NonNullable<Subject['also_in']> } : {}),
    };
  });
  const subjectBySid = new Map(subjects.map((s) => [s.sid, s]));
  const subjectParentSid = new Map(SIDS.map((s) => [s, (ALL.get(s) as USubject).parent_sid]));

  // ---- series: unified series, then teacher folders
  const bySeries = new Map<string, RecordingDetail[]>();
  for (const d of details) if (d.series_id !== null) {
    const l = bySeries.get(d.series_id);
    if (l) l.push(d);
    else bySeries.set(d.series_id, [d]);
  }
  const byPart = (ds: RecordingDetail[]): number[] =>
    [...ds].sort((a, b) => (a.part_no ?? 0) - (b.part_no ?? 0) || a.o - b.o).map((d) => d.o);
  // Book order of a section: its chain of ancestors, root first; each step is [0, sibling ord] for a
  // work, rebbe or named (front-matter) section and [1, n] for a numbered section, so front matter
  // comes before chapter 1 and chapter 6 before chapter 10.
  const secKey = new Map<Sid, number[]>();
  const sectionKey = (sid: Sid): number[] => {
    let k = secKey.get(sid);
    if (k) return k;
    const chain: Sid[] = [];
    for (let x: Sid | null = sid; x !== null && !chain.includes(x); x = (ALL.get(x) as USubject | undefined)?.parent_sid ?? null) chain.unshift(x);
    k = chain.flatMap((x) => {
      const m = /:(\d+)$/.exec(x);
      return (ALL.get(x) as USubject).facet === 'section' && m ? [1, Number(m[1])] : [0, ORD.get(x) ?? 0];
    });
    secKey.set(sid, k);
    return k;
  };
  const cmpKey = (a: number[], b: number[]): number => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) if ((a[i] as number) !== (b[i] as number)) return (a[i] as number) - (b[i] as number);
    return a.length - b.length;
  };
  const firstSection = (d: RecordingDetail): number[] | null => {
    let best: number[] | null = null;
    for (const s of d.section) if (ALL.has(s)) {
      const k = sectionKey(s);
      if (best === null || cmpKey(k, best) < 0) best = k;
    }
    return best;
  };
  /**
   * HM and otzer series mostly on sections: by section, then rows on that section alone first, then
   * part, then id (types.ts `Series.order`). In both sources `part_no` is the part within a class
   * (a chapter), so part order alone plays chapter 10 before 6. Teacher folders keep part order.
   */
  const memberOrder = (ds: RecordingDetail[], src: Src): { r: number[]; order: 'section' | 'part' } => {
    if (src !== 'hm' && src !== 'otzer') return { r: byPart(ds), order: 'part' };
    const keyed = ds.map((d) => ({ d, k: firstSection(d) }));
    if (keyed.filter((x) => x.k !== null).length * 2 <= ds.length) return { r: byPart(ds), order: 'part' };
    keyed.sort((a, b) => {
      if (a.k === null || b.k === null) return a.k === b.k ? (a.d.part_no ?? 0) - (b.d.part_no ?? 0) || a.d.o - b.d.o : a.k === null ? 1 : -1;
      return cmpKey(a.k, b.k) || a.d.section.length - b.d.section.length || (a.d.part_no ?? 0) - (b.d.part_no ?? 0) || a.d.o - b.d.o;
    });
    return { r: keyed.map((x) => x.d.o), order: 'section' };
  };
  const unifiedSeriesIds = new Set(inp.series.rows.map((s) => s.ser_id));
  const series: Series[] = [];
  for (const s of [...inp.series.rows].sort((a, b) => a.ser_id - b.ser_id)) {
    const id = String(s.ser_id);
    const ds = bySeries.get(id) ?? [];
    const sep = s.src === 'otzer' ? '|' : '/';
    const links: SeriesLink[] = [];
    for (const l of inp.seriesLinks.rows) {
      const other = l.otzer_ser_id === s.ser_id ? l.hm_ser_id : l.hm_ser_id === s.ser_id ? l.otzer_ser_id : null;
      if (other !== null && unifiedSeriesIds.has(other)) links.push({ id: String(other), tier: l.tier, share: l.share, files_matched: l.files_matched });
    }
    // team 4 (d1-12): the order is unified `placements.series_pos` (section or parsha, then class, then part)
    const posOf = (d: RecordingDetail): number | undefined => d.series_pos;
    const mo = s.series_pos_method && ds.every((d) => posOf(d) !== undefined)
      ? { r: [...ds].sort((a, b) => (posOf(a) as number) - (posOf(b) as number)).map((d) => d.o), order: (s.series_pos_method === 'class_part' ? 'part' : 'section') as 'section' | 'part' }
      : memberOrder(ds, s.src);
    series.push({
      id, kind: 'series', src: s.src, speaker_id: s.speaker_id, work: s.work, section_scope: s.section_scope ?? [], label: s.label,
      label_parts: s.label.split(sep).map((p) => p.trim()).filter((p) => p.length > 0), hm_category_id: s.hm_category_id,
      units: s.units, count: ds.length, hours: hours(secs(ds)), r: mo.r, order: mo.order, links, path: `/series/${id}`, teacher: null,
      lang: s.lang === null ? null : (LANG[s.lang] ?? null), segments: s.path, series_no: s.series_no, series_note: s.series_note,
      name: s.name ?? null, name_method: s.name ? (s.name_method as SeriesNameMethod) : null,
      start_section: s.start_section ?? null, end_section: s.end_section ?? null, sections_covered: s.sections_covered ?? null,
      span_recordings: s.span_recordings ?? null, span_method: (s.span_method ?? null) as SeriesSpanMethod | null,
      series_ord: s.series_ord ?? null, series_ord_method: (s.series_ord_method ?? null) as 'speaker_work_span' | null,
      ...(s.series_method ? { series_method: s.series_method as SeriesMethod, order_method: (s.series_pos_method ?? null) as SeriesOrderMethod | null } : {}),
      // row 26: an HM copy no recording has as its series names the series its recordings are in
      ...(s.mirror_of != null && unifiedSeriesIds.has(s.mirror_of) && s.mirror_method ? { mirror_of: String(s.mirror_of), mirror_method: s.mirror_method } : {}),
    });
  }
  // A gurari hemshech folder's course folder (pipeline d1-6, `../gurari/data/hemshech_maamarim.json`).
  const COURSE = new Map(inp.gurariHemshech.folders.map((f) => [f.folder_path, { path: f.course_path, name: f.course_name }]));
  const courseOf = (t: string, folder: string): { course?: { path: string; name: string } } => {
    const c = t === 'gurari' ? COURSE.get(folder) : undefined;
    return c ? { course: c } : {};
  };
  for (const t of [inp.baras, inp.gurari, chan.t]) {
    for (const fo of [...t.folders.rows].sort((a, b) => a.key - b.key)) {
      const id = `${t.name[0]}-${b36(fo.key)}`;
      const ds = bySeries.get(id) ?? [];
      // a channel series is a folder only where it holds rows: the rest of its messages are gurari rows, in gurari's folders
      if (t.name === 'mgourarie' && ds.length === 0) continue;
      // channel rows filed in a gurari folder widen its part range and fill its missing parts (pipeline d1-14)
      const added = ds.filter((d) => d.src === 'mgourarie' && t.name !== 'mgourarie').map((d) => d.teacher?.part_number).filter((n): n is number => typeof n === 'number');
      const missing = (fo.missing_parts.match(/\d+/g) ?? []).map(Number).filter((n) => !added.includes(n));
      const pmin = [fo.part_min, ...added].filter((n): n is number => n !== null);
      const pmax = [fo.part_max, ...added].filter((n): n is number => n !== null);
      series.push({
        id, kind: 'teacher_folder', src: t.name, speaker_id: t.speakerId, work: split(fo.u_work).at(-1) ?? null, section_scope: [],
        label: teacherFolderLevels(fo.folder_path, relabelOf(fo)).join('/'), label_parts: teacherFolderLevels(fo.folder_path, relabelOf(fo)),
        hm_category_id: null, units: null, count: ds.length, hours: hours(secs(ds)), r: byPart(ds), order: 'part', links: [],
        path: `/teachers/${t.name}/${b36(fo.key)}`, lang: LANG[fo.language] ?? null, segments: null, series_no: null, series_note: null,
        name: teacherFolderName(fo.folder_path, relabelOf(fo)), name_method: teacherFolderName(fo.folder_path, relabelOf(fo)) === null ? null : 'teacher_folder',
        start_section: null, end_section: null, sections_covered: null, span_recordings: null, span_method: null,
        series_ord: null, series_ord_method: null, series_method: null, order_method: null,
        teacher: {
          collection: fo.collection, folder_path: fo.folder_path, language: LANG[fo.language] ?? null, book: nz(fo.book),
          series: nz(fo.series), part_min: pmin.length ? Math.min(...pmin) : null, part_max: pmax.length ? Math.max(...pmax) : null,
          missing_parts: missing,
          ...courseOf(t.name, fo.folder_path),
          ...(fo.series_name === undefined ? {} : {
            series_name: nz(fo.series_name), series_no: fo.series_no ?? null,
            series_no_method: nz(fo.series_no_method) as 'folder_name' | null,
            book_dibur: nz(fo.book_dibur), book_year: fo.book_year ?? null, book_year_he: nz(fo.book_year_he),
            book_year_method: nz(fo.book_year_method) as 'book_name' | null,
            series_has_book: fo.series_has_book ?? null, series_is_book: fo.series_is_book ?? null,
          }),
        },
      });
    }
  }

  // ---- chasidut series (pipeline d1-15): the site's subcategory (else category) per speaker, ../chasidut/data/series;
  // members in `series_pos` order (the site's upload order, which is its own list order)
  for (const cs of [...inp.chasidut.series.rows].sort((a, b) => a.key - b.key)) {
    const id = `c-${b36(cs.key)}`;
    const ds = bySeries.get(id) ?? [];
    if (ds.length === 0) continue;
    const name = nz(cs.name);
    series.push({
      id, kind: 'series', src: 'chasidut', speaker_id: cs.speaker_id, work: cs.work !== undefined ? nz(cs.work) : (cs.sids.find((x) => x.startsWith('work:')) ?? null), section_scope: [],
      label: [cs.category, cs.sub_label ?? cs.sub_name].filter((p) => p).join(' / '), label_parts: [cs.category, cs.sub_label ?? cs.sub_name].filter((p) => p),
      hm_category_id: null, units: null, count: ds.length, hours: hours(secs(ds)),
      // `series_pos` is the hemshech's order (section_ord: maamar section, then part) or the site's upload order
      r: [...ds].sort((a, b) => (a.series_pos ?? 0) - (b.series_pos ?? 0) || a.o - b.o).map((d) => d.o), order: cs.order_method === 'section_ord' ? 'section' : 'part', links: [],
      path: `/series/${id}`, teacher: null, lang: cs.lang ? (LANG[cs.lang] ?? null) : null, segments: null, series_no: null, series_note: null,
      name, name_method: name ? (cs.name_method as SeriesNameMethod) : null,
      ...(cs.shape ? { shape: cs.shape as SeriesShape, shape_method: (cs.shape_method || null) as 'category_map' | 'subcategory_map' | null } : {}),
      start_section: null, end_section: null, sections_covered: null, span_recordings: null, span_method: null,
      series_ord: null, series_ord_method: null,
    });
  }

  // ---- ytchassidus series (2026-12-21): a playlist per speaker, ../ytchassidus/data/series; members in `series_pos`
  // order (the playlist's own order)
  for (const ys of [...inp.ytchassidus.series.rows].sort((a, b) => a.key - b.key)) {
    const id = `y-${b36(ys.key)}`;
    const ds = bySeries.get(id) ?? [];
    if (ds.length === 0) continue;
    const name = nz(ys.name);
    series.push({
      id, kind: 'series', src: 'ytchassidus', speaker_id: ys.speaker_id, work: nz(ys.work), section_scope: [],
      label: ys.name, label_parts: [ys.name],
      hm_category_id: null, units: null, count: ds.length, hours: hours(secs(ds)),
      r: [...ds].sort((a, b) => (a.series_pos ?? 0) - (b.series_pos ?? 0) || a.o - b.o).map((d) => d.o), order: 'part', links: [],
      path: `/series/${id}`, teacher: null, lang: ys.lang ? (LANG[ys.lang] ?? null) : null, segments: null, series_no: null, series_note: null,
      name, name_method: name ? (ys.name_method as SeriesNameMethod) : null,
      ...(ys.shape ? { shape: ys.shape as SeriesShape, shape_method: (ys.shape_method || null) as 'playlist_map' | 'playlist_rule' | null } : {}),
      start_section: null, end_section: null, sections_covered: null, span_recordings: null, span_method: null,
      series_ord: null, series_ord_method: null,
    });
  }

  // ---- yoelchazara series (2026-12-23): the chazaras of one year's farbrengens, ../yoelchazara/data/series; members in
  // `series_pos` order (by the farbrengen's day)
  for (const ks of [...inp.yoelchazara.series.rows].sort((a, b) => a.key - b.key)) {
    const id = `k-${b36(ks.key)}`;
    const ds = bySeries.get(id) ?? [];
    if (ds.length === 0) continue;
    series.push({
      id, kind: 'series', src: 'yoelchazara', speaker_id: ks.speaker_id, work: null, section_scope: [], label: ks.name, label_parts: [ks.name],
      hm_category_id: null, units: null, count: ds.length, hours: hours(secs(ds)),
      r: [...ds].sort((a, b) => (a.series_pos ?? 0) - (b.series_pos ?? 0) || a.o - b.o).map((d) => d.o), order: 'part', links: [],
      path: `/series/${id}`, teacher: null, lang: ks.lang ? (LANG[ks.lang] ?? null) : null, segments: null, series_no: null, series_note: null,
      name: ks.name, name_method: ks.name_method as SeriesNameMethod, shape: ks.shape as SeriesShape, shape_method: ks.shape_method as 'source',
      start_section: null, end_section: null, sections_covered: null, span_recordings: null, span_method: null,
      series_ord: null, series_ord_method: null,
    });
  }

  // ---- the copied Drives' series (2026-12-25): one folder's files by one teacher, ../<project>/data/series; members in `series_pos` order
  for (const p of inp.drives) for (const s of [...p.series.rows].sort((a, b) => a.key - b.key)) {
    const id = `d-${b36(s.key)}`;
    const ds = bySeries.get(id) ?? [];
    if (ds.length === 0) continue;
    series.push({
      id, kind: 'series', src: p.src, speaker_id: s.speaker_id, work: nz(s.work), section_scope: [], label: s.name, label_parts: [s.name],
      hm_category_id: null, units: null, count: ds.length, hours: hours(secs(ds)),
      r: [...ds].sort((a, b) => (a.series_pos ?? 0) - (b.series_pos ?? 0) || a.o - b.o).map((d) => d.o), order: 'part', links: [],
      path: `/series/${id}`, teacher: null, lang: s.lang ? (LANG[s.lang] ?? null) : null, segments: null, series_no: null, series_note: null,
      name: s.name, name_method: s.name_method as SeriesNameMethod, shape: s.shape as SeriesShape, shape_method: 'folder_subjects',
      start_section: null, end_section: null, sections_covered: null, span_recordings: null, span_method: null,
      series_ord: null, series_ord_method: null,
    });
  }

  // ---- units.json (titles from unified `classes`, where the title rule lives)
  const UCL = new Map(inp.classes.rows.map((c): [number, { title: string; method: TitleMethod }] => [c.uid, { title: c.title, method: c.title_method }]));
  const UCX = new Map(inp.classes.rows.map((c) => [c.uid, c]));     // team 4 (d1-12): the class columns
  const unitFields = (uid: number): Partial<Unit> => {
    const c = UCX.get(uid);
    if (!c || c.class_method === undefined) return {};
    return {
      class_method: c.class_method, l: c.lang ? (LANG[c.lang] ?? null) : null, work: c.work ?? null,
      work_method: (c.work_method ?? null) as 'members_all' | 'members_most' | null, piece_sid: c.piece_sid ?? null, primary_parts: c.primary_parts ?? 0,
      run: c.run_no && c.runs && c.run_method && c.run_method !== 'introduction' ? { no: c.run_no, of: c.runs, method: c.run_method } : null,
    };
  };
  const unitMembers = new Map<number, { o: number; ord: number }[]>();
  for (const d of details) for (const u of d.units) {
    const l = unitMembers.get(u.uid);
    if (l) l.push({ o: d.o, ord: u.ord });
    else unitMembers.set(u.uid, [{ o: d.o, ord: u.ord }]);
  }
  const cmA = inp.classMatches.rows.filter((c) => c.tier === 'A').sort((a, b) => a.uid - b.uid);
  const units: Unit[] = [...unitSrc.keys()].sort((a, b) => a - b).map((uid) => {
    const mem = (unitMembers.get(uid) ?? []).sort((a, b) => a.ord - b.ord);
    const ds = mem.map((m) => details[m.o] as RecordingDetail);
    const spk = new Set(ds.map((d) => d.speaker_id));
    const src = unitSrc.get(uid) as 'hm' | 'otzer';
    let named: { title: string; method: TitleMethod }, pdf: string | null = null, courtesy: string | null = null, courtesyUrl: string | null = null, match: number | null = null;
    if (src === 'otzer') {
      const sh = SH.get(uid - 1_000_000);
      named = UCL.get(uid) ?? { title: (sh?.display_title ?? '').trim() || (ds[0]?.title ?? String(uid)), method: 'source' };
      pdf = linkable(httpsOrNull(sh?.pdf));
      courtesy = nz(sh?.courtesy);
      courtesyUrl = linkable(httpsOrNull(sh?.courtesy_url));
      const m = cmA.find((c) => c.uid === uid);
      match = m?.hm_category_id != null && unitSrc.has(m.hm_category_id) ? m.hm_category_id : null;
    } else {
      named = UCL.get(uid) ?? { title: HC.get(uid)?.title ?? String(uid), method: 'source' };
      const m = cmA.find((c) => c.hm_category_id === uid);
      match = m && unitSrc.has(m.uid) ? m.uid : null;
    }
    return {
      uid, src, title: named.title, title_method: named.method, speaker_id: spk.size === 1 ? ([...spk][0] ?? null) : null, r: mem.map((m) => m.o), hours: hours(secs(ds)),
      pdf, courtesy, courtesy_url: courtesyUrl, match, path: `/c/${uid}`, ...unitFields(uid),
    };
  });

  // ---- courses.json (team 4, d1-12): unified `courses`, members by `placements.course_id`
  // A pass is a course (series replan 2026-12 item 2): a row with a pass belongs to it, not to its unified course.
  const PASS = new Map<string, CArchiveIds>();
  for (const a of [...inp.chasidut.archiveIds.rows].sort((x, y) => x.key - y.key)) if (a.pass_key && a.pass_course != null && !PASS.has(a.pass_key)) PASS.set(a.pass_key, a);
  for (const d of details) {
    const pa = d.pass ? PASS.get(d.pass.key) : undefined;
    if (pa && pa.pass_course != null) d.course = { id: pa.pass_course, method: 'pass' };
  }
  const byCourse = new Map<number, number[]>();
  for (const d of details) if (d.course) {
    const l = byCourse.get(d.course.id);
    if (l) l.push(d.o);
    else byCourse.set(d.course.id, [d.o]);
  }
  const courses: Course[] = [...inp.courses.rows].sort((a, b) => a.course_ord - b.course_ord).map((c) => ({
    id: c.key, speaker_id: c.speaker_id, method: c.course_method, name: c.name, work: c.work,
    r: (byCourse.get(c.key) ?? []).sort((a, b) => a - b), missing_parts: c.missing_parts, ord: c.course_ord,
    // upstream-gaps row 21: what the course is keyed on, and its English name (unified courses.py `course_names`)
    key: c.course_key,
    ...(c.subject !== undefined ? { subject: c.subject, year: c.year ?? null, name_en: c.name_en ?? null, name_en_method: c.name_en_method ?? null } : {}),
  }));
  // chasidut courses no HM/otzer recording is in (archive_ids `course_join` new): their key, name and subject from the data
  const UCOURSE = new Set(courses.map((c) => c.id));
  // and the channel's (ytchassidus archive_ids, the same columns), after chasidut's
  // (`pass_*` of a copied Drive's row is one object)
  const NEWC = new Map<number, Pick<YArchiveIds, 'course' | 'course_key' | 'course_method' | 'course_name' | 'unified_speaker_id' | 'work' | 'year' | 'pass_year' | 'pass_work' | 'pass_cycle'> | CArchiveIds>();
  const byKey = (x: { key: number }, y: { key: number }): number => x.key - y.key;
  for (const a of [...[...inp.chasidut.archiveIds.rows].sort(byKey), ...[...inp.ytchassidus.archiveIds.rows].sort(byKey),
    ...inp.drives.flatMap((d) => [...d.archiveIds.rows].sort(byKey)).map((a) => ({ ...a, pass_year: a.pass?.year ?? null, pass_work: a.pass?.work ?? '', pass_cycle: a.pass?.cycle ?? '' }))]) if (a.course != null && !UCOURSE.has(a.course) && !NEWC.has(a.course)) NEWC.set(a.course, a);
  const topWork = (sid: Sid | null): Sid | null => {
    let w: Sid | null = null;
    for (let p: Sid | null = sid, i = 0; p !== null && i < 12; p = ALL.get(p)?.parent_sid ?? null, i++) if (p.startsWith('work:')) w = p;
    return w;
  };
  const posOfPass = new Map(details.filter((d) => d.pass).map((d) => [d.o, (d.pass as PassFields).pos]));
  let cOrd = courses.reduce((m, c) => Math.max(m, c.ord), 0);
  for (const [id, a] of [...NEWC].sort((x, y) => cmp(String(x[1].course_key), String(y[1].course_key)) || x[0] - y[0])) {
    const ck = a.course_key ?? '';
    const subject = a.course_method === 'piece' || a.course_method === 'section' || a.course_method === 'series_section' ? ck.slice(2)
      : a.course_method === 'series_work' ? (a.work.find((w) => ck === `w:${w}:`) ?? null)
      : a.course_method === 'pass' ? nz(a.pass_work) : a.course_method === 'work_year' ? (a.work.find((w) => ck === `w:${w}:${a.year[0] ?? ''}`) ?? null) : null;
    const rs = byCourse.get(id) ?? [];
    if (rs.length === 0) continue;
    courses.push({
      id, speaker_id: a.unified_speaker_id as number, method: a.course_method as string, name: nz(a.course_name), work: topWork(subject),
      r: rs.sort((x, y) => (a.course_method === 'pass' ? (posOfPass.get(x) ?? 0) - (posOfPass.get(y) ?? 0) : 0) || x - y), missing_parts: null, ord: ++cOrd, key: ck, subject,
      year: a.course_method === 'work_year' ? (a.year[0] ?? null) : a.course_method === 'pass' && a.pass_year != null ? `year:${a.pass_year}` : null,
      name_en: null, name_en_method: null, ...(a.course_method === 'pass' && a.pass_cycle ? { cycle: a.pass_cycle } : {}),
    });
  }
  let passOrd = courses.reduce((m, c) => Math.max(m, c.ord), 0);
  for (const [pk, a] of [...PASS].sort((x, y) => cmp(x[0], y[0]))) {
    const id = a.pass_course as number;
    courses.push({
      id, speaker_id: a.unified_speaker_id as number, method: 'pass', name: nz(a.pass_name), work: nz(a.pass_work),
      r: (byCourse.get(id) ?? []).sort((x, y) => (posOfPass.get(x) ?? 0) - (posOfPass.get(y) ?? 0) || x - y), missing_parts: null, ord: ++passOrd,
      key: `pass:${pk}`, subject: nz(a.pass_work), year: a.pass_year != null ? `year:${a.pass_year}` : null,
      name_en: nz(a.pass_name_en), name_en_method: a.pass_name_en ? 'work_year_label' : null, ...(a.pass_cycle ? { cycle: a.pass_cycle } : {}),
    });
  }

  // ---- pieces
  const canonBySubject = new Map<number, RecordingDetail[]>();
  for (const d of canon) for (const i of d.f) {
    const l = canonBySubject.get(i);
    if (l) l.push(d);
    else canonBySubject.set(i, [d]);
  }
  const UPIECE = new Map(inp.pieces.rows.map((p) => [p.sid, p]));
  // A piece's owner is its rebbe or work: since d1-7 a piece may hang under its work's volume section
  // (unified owner decision 4), so a `sec:` parent is followed up to the work.
  const pieceOwner = (sid: Sid): Sid | null => {
    let p = subjectParentSid.get(sid) ?? null;
    while (p !== null && p.startsWith('sec:')) p = subjectParentSid.get(p) ?? null;
    return p;
  };
  const pieces: Piece[] = subjects.filter((s) => s.facet === 'piece').map((s) => {
    const cs = canonBySubject.get(s.i) ?? [];
    const y = Number(s.sid.split(':')[2]);
    const up = UPIECE.get(s.sid);
    const extSrc = up?.ext_url ? up.ext_refs?.find((x) => x.url === up.ext_url)?.src : undefined;
    return {
      sid: s.sid, i: s.i, label_he: s.label_he, owner: pieceOwner(s.sid), year: Number.isInteger(y) && y > 0 ? y : null,
      r: cs.map((d) => d.o), speakers: [...new Set(cs.map((d) => d.speaker_id).filter((x): x is number => x !== null))].sort((a, b) => a - b),
      kind: pieceKind(s.sid, s.label_he, pieceOwner(s.sid)),
      ...(ALL.get(s.sid)?.label_year !== undefined ? { label_year: ALL.get(s.sid)?.label_year ?? null } : {}),
      ...(up?.ext_url && (extSrc === 'chabadorg' || extSrc === 'chabadlibrary') ? { ext_url: up.ext_url, ext_src: extSrc } : {}),
      ...(up?.work && up.work_method ? { work_method: up.work_method } : {}),
      // upstream-gaps row 22: team 5's section and ord, carried as they are
      ...(up?.section && up.section_method ? { section: up.section, section_method: up.section_method } : {}),
      ...(up?.ord != null && up.ord_method ? { ord: up.ord, ord_method: up.ord_method } : {}),
    };
  });

  // ---- source trees
  const cats = new Set<number>();
  for (const d of details) for (const p of d.hm_paths) for (const c of p) cats.add(c);
  for (const s of series) if (s.hm_category_id !== null) for (const c of HC.get(s.hm_category_id)?.path_ids ?? []) cats.add(c);
  const hmCategories: HmCategory[] = [...cats].filter((c) => HC.has(c)).sort((a, b) => a - b).map((c) => {
    const h = HC.get(c) as NonNullable<ReturnType<typeof HC.get>>;
    const u = HCS.get(c);
    return {
      id: c, title: h.title, parent: h.parent_id, lang: h.lang === 'en' || h.lang === 'yi' ? h.lang : null, series_id: h.series_id,
      ...(u?.label_script ? { script: u.label_script } : {}), ...(u?.label_no != null ? { no: u.label_no } : {}),
    };
  });
  const TAX = ['oz_litwork', 'oz_topic', 'oz_presenter', 'oz_lang'] as const;
  const termIds = new Set<number>();
  const otzerTerms: OtzerTerm[] = [];
  for (const tax of TAX) for (const t of inp.otzerTerms[tax] ?? []) termIds.add(t.id);
  for (const tax of Object.keys(inp.otzerTerms)) if (!(TAX as readonly string[]).includes(tax)) warnings.push(`otzer terms: taxonomy ${tax} left out`);
  for (const tax of TAX) for (const t of inp.otzerTerms[tax] ?? []) {
    const p = inp.otzerTermParent[String(t.id)] ?? null;
    otzerTerms.push({ id: t.id, title: t.name, parent: p !== null && termIds.has(p) ? p : null, taxonomy: tax });
  }
  otzerTerms.sort((a, b) => a.id - b.id);

  // ---- sources/zichronos-subjects.json (pipeline d1-11): Rabbi Seligson's index with the archive's sids
  const zRefs = new Map<number, Inputs['zichronos']['subjectRefs']['rows']>();
  for (const r of [...inp.zichronos.subjectRefs.rows].sort((a, b) => a.pos - b.pos)) {
    const l = zRefs.get(r.subject_key) ?? [];
    l.push(r);
    zRefs.set(r.subject_key, l);
  }
  const zichronosSubjects: ZichronosSubject[] = [...inp.zichronos.subjects.rows].sort((a, b) => a.subject_no - b.subject_no).map((zs) => ({
    key: zs.key, no: zs.subject_no, name: zs.name, kind: zs.kind, month_key: nz(zs.month_key), month_name: nz(zs.month_name),
    day: zs.day, end_month_key: nz(zs.end_month_key), end_day: zs.end_day, heb_year: zs.heb_year, heb_year_end: zs.heb_year_end,
    calendar_method: nz(zs.calendar_method), cal: zs.cal_sids, cal_method: zs.cal_sids_method || null,
    year: zs.year_sids, year_method: zs.year_sids_method || null,
    topics: zs.topic_sids ?? [], topic_speakers: zs.topic_speaker_ids ?? [], topic_method: zs.topic_sids_method || null,
    refs: (zRefs.get(zs.key) ?? []).flatMap((r) => {
      const row = ROW.get(`z-${r.recording_id}`);
      if (!row) {
        warnings.push(`zichronos subject ${zs.name}: reference ${r.n} resolves to no recording`);
        return [];
      }
      return [{ pos: r.pos, n: r.n, label: r.label, id: row.id, o: row.o, label_parts: r.label_parts, label_minutes: r.label_minutes, label_heb_years: r.label_heb_years }];
    }),
  }));

  return {
    rows, details, duplicates: dups, uncounted, calOf: new Map(details.filter((d) => d.src === 'zichronos').map((d) => [d.id, new Set(d.cal)])), zichronosSubjects, subjects, subjectBySid, subjectParentSid, speakers, series, units, courses,
    clusters: [...clusters.values()].sort((a, b) => a.id - b.id), pieces, hmCategories, otzerTerms,
  };
}

/**
 * Split slice rows into parts of at most `SLICE_PART_ROWS` rows, closing a part early before the row that
 * would take its rows past `SLICE_PART_BYTES` (types.ts; d1-13, so no part passes the 5 MiB budget).
 */
function paginate<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
  let bytes = 0;
  for (const r of rows) {
    const n = Buffer.byteLength(JSON.stringify(r)) + 2;
    if (cur.length && (cur.length === SLICE_PART_ROWS || bytes + n > SLICE_PART_BYTES)) {
      out.push(cur);
      cur = [];
      bytes = 0;
    }
    cur.push(r);
    bytes += n;
  }
  if (cur.length) out.push(cur);
  return out.length ? out : [[]];
}

// ---------------------------------------------------------------------------
// Emitters
// ---------------------------------------------------------------------------

function emitAll(inp: Inputs, m: Model, policy: Inputs['policy'], opts: BuildOptions, files: Map<string, unknown>, warnings: string[]): void {
  const { details } = m;
  const n = details.length;
  const ordOf = new Map(details.map((d) => [d.id, d.o]));

  // recordings/index.json
  const index: RecordingIndex = {
    n,
    id: details.map((d) => d.id),
    t: details.map((d) => d.title),
    sp: details.map((d) => d.speaker_id),
    d: details.map((d) => d.duration_s),
    l: details.map((d) => d.l),
    src: details.map((d) => d.src),
    f: details.map((d) => d.f),
    se: details.map((d) => d.series_id),
    p: details.map((d) => d.part_no),
    c: details.map((d) => (d.canonical ? null : (ordOf.get(d.cluster?.canonical ?? '') ?? null))),
    u: details.map((d) => d.units[0]?.uid ?? null),
    pl: details.map((d) => (d.play ? 1 : 0)),
    tr: details.map((d) => (d.transcript ? 1 : 0)),
    dup: details.map((d) => (m.duplicates.has(d.id) ? 1 : 0)),
    pc: details.map((d) => (d.zichronos?.piece_of ? (ordOf.get(d.zichronos.piece_of.id) ?? null) : null)),
  };
  files.set(DATA_FILES.index, index);

  // recordings/audio.json
  const LINK_PREFIXES = ['https://chassidus-content.com/yi/player/', 'https://chassidus-content.com/en/player/', 'https://otzerhachassidus.com/play/', 'https://drive.google.com/file/d/', 'https://zichronos.app/', CHASIDUT_PAGE, YOUTUBE_WATCH];
  const audio: AudioIndex = { n, play_bases: [], pb: [], pu: [], link_bases: [], lb: [], lu: [], dl: [] };
  const base = (list: string[], b: string): number => {
    let i = list.indexOf(b);
    if (i < 0) i = list.push(b) - 1;
    return i;
  };
  for (const d of details) {
    if (d.play) {
      const origin = /^https:\/\/[^/]+\//.exec(d.play.url)?.[0] ?? '';
      audio.pb.push(base(audio.play_bases, origin));
      audio.pu.push(d.play.url.slice(origin.length));
    } else {
      audio.pb.push(null);
      audio.pu.push(null);
    }
    if (d.link) {
      const pre = LINK_PREFIXES.find((p) => d.link?.url.startsWith(p)) ?? /^https:\/\/[^/]+\//.exec(d.link.url)?.[0] ?? '';
      audio.lb.push(base(audio.link_bases, pre));
      audio.lu.push(d.link.url.slice(pre.length));
    } else {
      audio.lb.push(null);
      audio.lu.push(null);
    }
    audio.dl?.push(d.download ? 1 : 0);
  }
  files.set(DATA_FILES.audio, audio);

  // recordings/detail/<nnn>.json
  for (let first = 0; first < n; first += DETAIL_CHUNK_SIZE) {
    const chunk = first / DETAIL_CHUNK_SIZE;
    const c: DetailChunk = { chunk, first, rows: details.slice(first, first + DETAIL_CHUNK_SIZE) };
    files.set(`recordings/detail/${String(chunk).padStart(3, '0')}.json`, c);
  }

  files.set(DATA_FILES.speakers, m.speakers);
  files.set(DATA_FILES.subjects, m.subjects);
  files.set(DATA_FILES.series, m.series);
  files.set(DATA_FILES.pieces, m.pieces);
  files.set(DATA_FILES.clusters, m.clusters);
  files.set(DATA_FILES.units, m.units);
  if (m.courses.length) files.set(DATA_FILES.courses, m.courses);
  // row 26: retired series ids that resolve to a series the build has
  const liveSeries = new Set(m.series.map((s) => s.id));
  const retired: RetiredSeries[] = [
    ...inp.seriesRetired.map((x) => ({ id: String(x.ser_id), to: String(x.to), since: x.since, rule: x.rule })),
    ...inp.drives.flatMap((d) => d.seriesRetired).map((x) => ({ id: `d-${b36(x.key)}`, to: `d-${b36(x.to)}`, since: x.since, rule: x.rule })),
  ].filter((x) => liveSeries.has(x.to) && !liveSeries.has(x.id));
  if (retired.length) files.set(DATA_FILES.seriesRetired, retired);
  // retired speaker addresses (2026-12-22): the page his old id or name had, by the rule that makes the live ones
  const speakerPath = new Map(m.speakers.map((s) => [s.id, s.path]));
  const livePaths = new Set(speakerPath.values());
  const gone = inp.speakersRetired.flatMap((x): RetiredSpeaker[] => {
    const slug = latinSlug(x.name_en);
    const path = slug ? `/speakers/${x.speaker_id}-${slug}` : `/speakers/${x.speaker_id}`;
    const to = speakerPath.get(x.to);
    return to === undefined || livePaths.has(path) ? [] : [{ id: x.speaker_id, path, to, reason: x.reason }];
  });
  if (gone.length) files.set(SPEAKERS_RETIRED_FILE, gone);
  files.set(DATA_FILES.hmCategories, m.hmCategories);
  files.set(DATA_FILES.otzerTerms, m.otzerTerms);
  // hemshechim.json (pipeline d1-6): the hand-made maamar list, without its matching rules.
  const hemshechim: Hemshech[] = inp.hemshechim.hemshechim.map((h) => ({
    key: h.key, work: h.work, name: h.name, years: h.years,
    maamarim: h.maamarim.map((x) => ({
      key: x.key, he: x.he, en: x.en, year: x.year ?? null, when: x.when ?? null, basis: x.basis ?? null, uncertain: x.uncertain ?? null,
    })),
  }));
  files.set(DATA_FILES.hemshechim, hemshechim);
  const bl = inp.basiLegani;
  const pieceSids = new Set(m.pieces.map((p) => p.sid));
  for (const sid of [bl.hemshech, ...bl.maamarim.map((x) => x.piece)]) if (!pieceSids.has(sid)) warnings.push(`vocab/basi_legani.json: ${sid} is not in pieces.json`);
  const basiLegani: BasiLegani = { hemshech: bl.hemshech, cal: bl.cal, first_year: bl.first_year, chapters: bl.chapters, maamarim: bl.maamarim };
  files.set(DATA_FILES.basiLegani, basiLegani);
  files.set(DATA_FILES.zichronosSubjects, m.zichronosSubjects);

  // search/entities.json
  const labels = (xs: (string | null)[]): string[] => [...new Set(xs.filter((x): x is string => !!x).map(normalize).filter((x) => x.length > 0))];
  const canonBySeries = new Map<string, number>();
  for (const d of details) if (d.canonical && d.series_id !== null) canonBySeries.set(d.series_id, (canonBySeries.get(d.series_id) ?? 0) + 1);
  const entities: SearchEntity[] = [
    ...m.speakers.map((s): SearchEntity => ({ k: 'speaker', id: s.id, he: s.name_he, en: s.name_en, n: labels([s.name_he, s.name_en]), path: s.path, r: s.canonical })),
    ...m.subjects.map((s): SearchEntity => ({
      k: 'subject', id: s.i, facet: s.facet, he: s.label_he, en: s.label_en, n: labels([s.label_he, s.label_en, ...s.aliases]), path: s.path, r: s.canonical,
    })),
    ...m.series.map((s): SearchEntity => {
      const he = s.name || s.label;
      return { k: 'series', id: s.id, he, en: null, n: labels([he]), path: s.path, r: canonBySeries.get(s.id) ?? 0 };
    }),
  ];
  files.set(DATA_FILES.entities, entities);

  // follow/<chapter>.json: which classes read from it (only books and languages in config/follow.json)
  const follow = buildFollow(opts.sitesRoot, details, m.subjects, followLangs(opts.sitesRoot));
  for (const c of follow) files.set(followPath(c.sec), c);

  // calendar/tanya-yomi.json (d1-10): unified tanya_yomi/ with its rids as ordinals, and each chapter's portions
  const ordOfRid = new Map(m.details.filter((d) => d.src === 'hm' || d.src === 'otzer').map((d) => [d.ids.rid, d.o]));
  const tanyaYomi: TanyaYomi = { portions: [], by_sid: {} };
  for (const t of inp.tanyaYomi.rows) {
    const r = t.rids.map((x) => ordOfRid.get(x)).filter((o): o is number => o !== undefined).sort((a, b) => a - b);
    if (r.length !== t.rids.length) warnings.push(`tanya_yomi ${t.tyid}: a rid is not a recording`);
    tanyaYomi.portions.push({ tyid: t.tyid, cycle: t.cycle, ord: t.ord, cal: t.cal, from: t.from, until: t.until, chapters: t.chapters, r });
    for (const c of t.chapters) if (c.sid !== null) (tanyaYomi.by_sid[c.sid] ??= []).push(t.tyid);
  }
  const classesOf = portionClasses(tanyaYomi.portions, follow, details);
  for (const p of tanyaYomi.portions) {
    const x = classesOf.get(p.tyid);
    if (x?.he) p.he = x.he;
    if (x?.classes.length) p.classes = x.classes;
  }
  files.set(DATA_FILES.tanyaYomi, tanyaYomi);

  // calendar/luach.json, calendar/counts.json
  const luach = buildLuach(new Set(m.subjects.map((s) => s.sid)), inp.vocab, { from: opts.luachFrom, years: opts.luachYears ?? 3, tanyaYomi: tanyaYomi.portions });
  files.set(DATA_FILES.luach, luach);
  const cal: Record<Sid, CalRoleCounts> = {};
  const parsha: Record<Sid, number> = {};
  for (const d of details) {
    if (!d.canonical) continue;
    for (const [c, role] of Object.entries(d.cal_role)) (cal[c] ??= { occasion: 0, delivered: 0, both: 0 })[role]++;
    for (const p of d.parsha) parsha[p] = (parsha[p] ?? 0) + 1;
  }
  const roles: Record<Sid, CalRoleRows> = {};
  const byRole: Record<Sid, { about: number; said: number }> = {};
  for (const d of details) {
    for (const [c, role] of Object.entries(d.cal_role)) {
      if (role !== 'occasion') (roles[c] ??= { delivered: [], both: [] })[role].push(d.o);
      if (d.canonical && !m.duplicates.has(d.id) && !(d.zichronos?.piece_of && m.calOf.get(d.zichronos.piece_of.id)?.has(c))) {
        const b = (byRole[c] ??= { about: 0, said: 0 });
        if (role !== 'delivered') b.about++;
        if (role !== 'occasion') b.said++;
      }
    }
  }
  const sortRec = <T>(o: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(o).sort((a, b) => cmp(a[0], b[0])));
  const counts: CalendarCounts = { cal: sortRec(cal), parsha: sortRec(parsha), roles: sortRec(roles), by_role: sortRec(byRole) };
  files.set(DATA_FILES.calendarCounts, counts);

  // slices/speaker/<id>.json
  for (const s of m.speakers) {
    if (s.recordings < 20) continue;
    const parts = paginate(details.filter((d) => d.speaker_id === s.id));
    parts.forEach((rows, i) => {
      const slice: SpeakerSlice = { speaker_id: s.id, part: i + 1, parts: parts.length, rows };
      files.set(speakerSlicePath(s.id, i + 1), slice);
    });
  }
  // slices/work/<slug>.json: each top-level work, its subtree by parent chain
  const children = new Map<Sid, Sid[]>();
  for (const [s, p] of m.subjectParentSid) if (p !== null) {
    const l = children.get(p);
    if (l) l.push(s);
    else children.set(p, [s]);
  }
  for (const w of m.subjects) {
    if (w.facet !== 'work' || w.sid.includes('/')) continue;
    const sub = new Set<number>();
    const stack = [w.sid];
    while (stack.length) {
      const s = stack.pop() as Sid;
      const subj = m.subjectBySid.get(s);
      if (!subj || sub.has(subj.i)) continue;
      sub.add(subj.i);
      stack.push(...(children.get(s) ?? []));
    }
    const rows = details.filter((d) => d.f.some((i) => sub.has(i)));
    if (rows.length === 0) continue;
    const subjectList = [...sub].sort((a, b) => a - b);
    const parts = paginate(rows);
    parts.forEach((part, i) => {
      const slice: WorkSlice = { sid: w.sid, slug: w.slug, part: i + 1, parts: parts.length, subjects: subjectList, rows: part };
      files.set(workSlicePath(w.slug, i + 1), slice);
    });
  }
  void policy;
  void warnings;
}

// ---------------------------------------------------------------------------
// Writing and the manifest
// ---------------------------------------------------------------------------

function writeAll(inp: Inputs, m: Model, policy: Inputs['policy'], opts: BuildOptions, files: Map<string, unknown>): Manifest {
  const datasets = [
    inp.recordings, inp.speakers, inp.subjects, inp.subjectSources, inp.series, inp.seriesLinks, inp.clusters, inp.classMatches,
    inp.otzerMedia, inp.otzerShiurim, inp.hmItems, inp.hmCategories, inp.mediaHead, inp.crosswalk,
    inp.gurari.files, inp.gurari.folders, inp.gurari.audio, inp.baras.files, inp.baras.folders, inp.baras.audio, inp.tanyaYomi,
    inp.mgourarie.files, inp.mgourarie.series, inp.mgourarie.place, inp.mgourarie.audio,
    inp.zichronos.recordings, inp.zichronos.installments, inp.zichronos.subjects, inp.zichronos.subjectRefs, inp.zichronos.archiveIds,
    ...(inp.chasidut.archiveIds.rows.length ? [inp.chasidut.items, inp.chasidut.archiveIds, inp.chasidut.series, inp.chasidut.r2] : []),
    ...(inp.ytchassidus.archiveIds.rows.length ? [inp.ytchassidus.items, inp.ytchassidus.archiveIds, inp.ytchassidus.series, inp.ytchassidus.r2] : []),
    ...(inp.yoelchazara.archiveIds.rows.length ? [inp.yoelchazara.items, inp.yoelchazara.archiveIds, inp.yoelchazara.series, inp.yoelchazara.links] : []),
    ...inp.drives.flatMap((d) => (d.archiveIds.rows.length ? [d.items, d.archiveIds, d.series, d.pieces, d.hemshechMaamarim, d.playlists].filter((x) => x.rows.length) : [])),
    ...(inp.placements.rows.length ? [inp.classes, inp.placements, inp.courses] : []),
    inp.recordingFacts, inp.recordingDates, inp.classNames, inp.classRounds,
  ];
  const inputs: ManifestInput[] = datasets.map((d) => ({ path: d.path, rows: d.rows.length, sha256: d.sha256 }));
  const audioModes = modes(policy);
  const build = sha256(
    [...inputs.map((i) => i.sha256), ...inp.fileHashes, ...[...files.keys()].filter((p) => p.startsWith('follow/')).sort(cmp).map((p) => sha256(dump(files.get(p)))), JSON.stringify(policy), PIPELINE_VERSION, `luach:${opts.luachFrom}:${opts.luachYears ?? 3}`].join('\n'),
  ).slice(0, 16);

  rmSync(opts.out, { recursive: true, force: true });
  const listed: ManifestFile[] = [];
  for (const path of [...files.keys()].sort(cmp)) {
    const bytes = Buffer.from(dump(files.get(path)), 'utf8');
    const abs = join(opts.out, path);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, bytes);
    listed.push({ path, bytes: bytes.length, sha256: sha256(bytes) });
  }

  const d = m.details;
  const canon = d.filter((x) => x.canonical);
  const secs = (ds: RecordingDetail[]): number => ds.reduce((s, x) => s + (x.duration_s ?? 0), 0);
  const byFacet = Object.fromEntries(FACETS.map((f) => [f, m.subjects.filter((s) => s.facet === f && s.recordings > 0).length])) as Record<Facet, number>;
  const counts: ManifestCounts = {
    recordings: d.length,
    by_src: Object.fromEntries(SRCS.map((s) => [s, d.filter((x) => x.src === s).length])) as Record<Src, number>,
    canonical: canon.length,
    playable: d.filter((x) => x.play !== null).length,
    hours: hours(secs(d)),
    canonical_hours: hours(secs(canon)),
    speakers: m.speakers.filter((s) => !isRebbe(s)).length,
    subjects: m.subjects.length,
    by_facet: byFacet,
    series: m.series.filter((s) => s.kind === 'series').length,
    teacher_folders: m.series.filter((s) => s.kind === 'teacher_folder').length,
    units: m.units.length,
    clusters: m.clusters.length,
    pieces: m.pieces.length,
    headline: { recordings: canon.filter((x) => !m.uncounted.has(x.id)).length, hours: hours(secs(canon.filter((x) => !m.uncounted.has(x.id)))) },
  };
  const manifest: Manifest = { schema: SCHEMA_VERSION, build, inputs, counts, audio: audioModes, files: listed };
  writeFileSync(join(opts.out, DATA_FILES.manifest), dump(manifest));
  void AUDIO_MARKERS;
  void onHosts;
  return manifest;
}
