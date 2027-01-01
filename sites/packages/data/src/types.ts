/**
 * The frozen contract of `dist/data/v1/` (docs/data-layer.md) and of the two
 * hand-edited config files and the mini-site registry.
 *
 * Owned by package P0. Do not edit after phase 0: if something here is wrong,
 * stop and report it; the lead changes it once for everyone (docs/build-plan.md).
 * Changes since are additive only: optional keys marked "added in pipeline d1-3" (or d1-4), present in
 * every real build from then on and absent in the fixture.
 *
 * Conventions for every file below:
 * - JSON, UTF-8, Hebrew unescaped, no BOM.
 * - A missing value is `null`, never `""`, and never an absent key, unless the
 *   key is marked optional (`?`). Empty lists are `[]`.
 * - Strings from the data are untrusted third-party text: escape on output.
 * - Lists of recordings inside one build use ordinals (`Ordinal`); anything kept
 *   across builds uses `RecordingId`.
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** `manifest.json` `schema`. Changes only with a breaking change, which also changes the folder (`v2`). */
export const SCHEMA_VERSION = 1;

/** Rows per `recordings/detail/<nnn>.json` chunk. */
export const DETAIL_CHUNK_SIZE = 500;

/** Path of the detail chunk holding an ordinal, relative to `dist/data/v1/`: `recordings/detail/007.json`. */
export function detailChunkPath(ordinal: Ordinal): string {
  return `recordings/detail/${String(Math.floor(ordinal / DETAIL_CHUNK_SIZE)).padStart(3, '0')}.json`;
}

/** Fixed paths of the single files in `dist/data/v1/`. */
export const DATA_FILES = {
  manifest: 'manifest.json',
  index: 'recordings/index.json',
  audio: 'recordings/audio.json',
  speakers: 'speakers.json',
  subjects: 'subjects.json',
  series: 'series.json',
  pieces: 'pieces.json',
  clusters: 'clusters.json',
  units: 'units.json',
  hmCategories: 'sources/hm-categories.json',
  otzerTerms: 'sources/otzer-terms.json',
  entities: 'search/entities.json',
  luach: 'calendar/luach.json',
  calendarCounts: 'calendar/counts.json',
  /** The maamarim of each hemshech, in order (`Hemshech`). Added in pipeline d1-6; absent in older builds and the fixture. */
  hemshechim: 'hemshechim.json',
  /** The Rebbe's Basi LeGani maamarim by chapter (`BasiLegani`). Added 2026-12-23; absent in older builds and the fixture. */
  basiLegani: 'basi-legani.json',
  /** Every Tanya Yomi portion with the chapters it covers and its daily recordings (`TanyaYomi`). Added in pipeline d1-10; absent in older builds and the fixture. */
  tanyaYomi: 'calendar/tanya-yomi.json',
  /** Rabbi Seligson's subject index of zichronos.app with its calendar/year sids and references (`ZichronosSubject[]`). Added in pipeline d1-11; absent in older builds and the fixture. */
  zichronosSubjects: 'sources/zichronos-subjects.json',
  /** Every course (`Course[]`, in `ord` order). Added by team 4 (d1-12); absent in older builds and the fixture. */
  courses: 'courses.json',
  /** Series ids no build makes any more and the series their recordings are in now (`RetiredSeries[]`). Added in row 26; absent in older builds and the fixture. */
  seriesRetired: 'series-retired.json',
} as const;

/**
 * Speaker page addresses a decision retired and where the speaker is now (`RetiredSpeaker[]`, 2026-12-22); absent in older builds
 * and the fixture. Not in `DATA_FILES`: browser bundles carry that whole object, and only the site builds read this file.
 */
export const SPEAKERS_RETIRED_FILE = 'speakers-retired.json';

/**
 * Most rows per slice part. A slice with more rows (or more than `SLICE_PART_BYTES` of them) is
 * paged: parts are numbered from 1, each holds at most this many rows in ordinal order, and every
 * part carries `part` and `parts`.
 */
export const SLICE_PART_ROWS = 3000;

/**
 * Bytes of rows per slice part (pipeline d1-13): a part also closes before the row that would take its
 * rows past this, so no part passes the 5 MiB file budget (the rest of the file, `subjects` included, is
 * well under the 512 KiB left). `SLICE_PART_ROWS` is therefore a maximum: read `parts`, never assume
 * a part's row count.
 */
export const SLICE_PART_BYTES = 4.5 * 1024 * 1024;

/**
 * Paths of slice parts. Part 1 is `slices/speaker/<speaker_id>.json` / `slices/work/<slug>.json`
 * (so a reader that ignores paging still gets the first rows and learns `parts`); part p ≥ 2 is
 * `slices/speaker/<speaker_id>.<p>.json` / `slices/work/<slug>.<p>.json`.
 */
export function speakerSlicePath(id: SpeakerId, part = 1): string {
  return `slices/speaker/${id}${part > 1 ? `.${part}` : ''}.json`;
}
export function workSlicePath(slug: string, part = 1): string {
  return `slices/work/${slug}${part > 1 ? `.${part}` : ''}.json`;
}

/** Rabbi Baras is unified speaker 9001, a source teacher (`source_ids` ['baras:1'], unified/scripts/source_speakers.py; the
 * data layer made this row itself before 2026-12-21). gurari files are speaker 73 (`../gurari/sync.json`). */
export const BARAS_SPEAKER_ID = 9001;

/**
 * Rabbi Michoel A. Seligson, the speaker of zichronos.app, is unified speaker 98 ("Reb Michoel Seligson",
 * who also has HM items); the site's 7 clips of the Rebbe's own voice are speaker 87 ("The Rebbe").
 * From `../zichronos/data/archive_ids` `unified_speaker_id` (a hand table in zichronos/scripts/rules.py).
 */
export const SELIGSON_SPEAKER_ID = 98;

// ---------------------------------------------------------------------------
// Primitive ids and enums
// ---------------------------------------------------------------------------

/**
 * A recording id. The unified `rid` in decimal (`"5411"`, `"1004280"`: HM item id,
 * or otzer media id + 1,000,000), or `g-<k>` / `b-<k>` for a gurari or baras file,
 * `k` = the file's shard `key` in base 36, or `z-<site id>` for a zichronos.app recording
 * (`z-35780854-2212`, `z-en-1101`, `z-join-3-tamuz`: the site's own stable `id`, `[a-z0-9-]`;
 * pipeline d1-11). Stable across builds.
 */
export type RecordingId = string;

/**
 * Position of a recording in the build's sort order (unified ids numerically, then
 * `b-`, then `g-`, each by key, then `z-` by the zichronos shard key), from 0. Valid only within one build (`manifest.build`).
 */
export type Ordinal = number;

/** Position of a subject in `subjects.json` (subjects sorted by `sid`, code-point order), from 0. */
export type SubjectIndex = number;

/** A subject id as `../unified/data` defines it: `work:tanya/likkutei_amarim`, `sec:tanya/likkutei_amarim:27`, `cal:03-19`, `piece:rebbe:5724:…`. */
export type Sid = string;

/** Unified `speaker_id`; Rabbi Baras is `9001`. */
export type SpeakerId = number;

/**
 * A series id: the unified `ser_id` in decimal (`"614"`, `"1000218"`), or a
 * teacher-archive folder `g-<k>` / `b-<k>` (`k` = the folder's shard `key` in base 36).
 */
export type SeriesId = string;

/** A class (multi-part unit): HM category id, or otzer `shiur_id` + 1,000,000. */
export type UnitId = number;

/** Unified `cluster_id` (the smallest rid in the cluster). */
export type ClusterId = number;

/**
 * Where the recording's row comes from. `zichronos` (zichronos.app, `../zichronos/data/`) added in pipeline d1-11;
 * `mgourarie` (R' Gourarie's Telegram channel, `../mgourarie/data/`: only the recordings gurari does not have,
 * speaker 73 like gurari) in pipeline d1-14;
 * `chasidut` (video.chasidut.net, `../chasidut/data/`: every item with audio, its derived ids in `archive_ids/`) in
 * pipeline d1-15; `ytchassidus` (the @chassidus YouTube channel, `../ytchassidus/data/`: every video, its derived ids in
 * `archive_ids/`) on 2026-12-21; `yoelchazara` (R' Yoel Kahn's chazaras: a podcast of them, a Google Drive of tapes and the index
 * otzar-reb-yoel's own files, `../yoelchazara/data/`, ids `k-<n in base 36>`) on 2026-12-23.
 */
export type Src = 'hm' | 'otzer' | 'gurari' | 'baras' | 'zichronos' | 'mgourarie' | 'chasidut' | 'ytchassidus' | 'yoelchazara' | DriveSrc;
/**
 * The sources copied as they are (2026-12-25): one source per project folder, one row kind (`RecordingDetail.drive`), ids `d-<key in base 36>`.
 * Six Google Drives, with the YouTube channels of mayonei and heichalmonsey (2026-12-26: a video is a row like a Drive file), and
 * `dalfin` (Rabbi Chaim Dalfin's YouTube channel, 2026-12-26: videos only, no Drive). `emunas` (2026-12-30) is not copied but linked
 * (`../linked/README.md`): the same row kind, made from the package the source publishes, its audio on the source's own host. So is
 * `shaarhayichud` (2026-12-30, shaarhayichudresources.com).
 */
export type DriveSrc = 'mayonei' | 'heichalmonsey' | 'alperowitz' | 'klyne' | 'greenwald' | 'kaplan' | 'dalfin' | 'emunas' | 'shaarhayichud';
export const DRIVE_SRCS: readonly DriveSrc[] = ['mayonei', 'heichalmonsey', 'alperowitz', 'klyne', 'greenwald', 'kaplan', 'dalfin', 'emunas', 'shaarhayichud'];

/**
 * Rows per source (`Speaker.by_src`, `ManifestCounts.by_src`). `zichronos` is present in every build
 * from pipeline d1-11 and absent in older builds and the fixture.
 */
export type SrcCounts = Record<Exclude<Src, 'zichronos' | 'mgourarie' | 'chasidut' | 'ytchassidus' | 'yoelchazara' | DriveSrc>, number> & Partial<Record<DriveSrc, number>> & { zichronos?: number; mgourarie?: number; chasidut?: number; ytchassidus?: number; yoelchazara?: number };

/**
 * Where an audio file is served from: the owner's R2 bucket, HM's media host, otzer's Linode bucket,
 * zichronos.app's hosts (anchor.fm → cloudfront, audio.zichronos.app, one megaphone file; pipeline d1-11).
 */
export type AudioSource = 'r2' | 'hm' | 'otzer' | 'zichronos';

/** `play`: embed a player; `link`: no player, link to the source site; `hide`: neither. */
export type AudioMode = 'play' | 'link' | 'hide';

/** Normalized language: `he` (לשון הקודש), `yi`, `en`. */
export type LangCode = 'he' | 'yi' | 'en';

/** Interface (chrome) languages. */
export type UiLang = 'he' | 'en';

/** The `facet` column of `../unified/data/subjects/` (the `cal:` sids are facet `calendar`, `person:` sids facet `person`). */
export type Facet =
  | 'rebbe'
  | 'work'
  | 'section'
  | 'piece'
  | 'chumash'
  | 'parsha'
  | 'calendar'
  | 'year'
  | 'genre'
  | 'topic'
  | 'tag'
  | 'person';

export const FACETS: readonly Facet[] = [
  'rebbe', 'work', 'section', 'piece', 'chumash', 'parsha', 'calendar', 'year', 'genre', 'topic', 'tag', 'person',
];

/** `cal_role` of a `cal` sid on a recording: the class is about the day, was said on it, or both. */
export type CalRole = 'occasion' | 'delivered' | 'both';

/** Unified confidence tiers. */
export type Tier = 'A' | 'B' | 'C' | 'X';

/**
 * How a recording's speaker was set: unified `speaker_method` (`author`, `term`, `none`, or `override`: a decision in
 * `../unified/data/overrides/attributions.json`, e.g. HM items 48310–48319 moved from Charitonov to Kaplan), `sync` for a teacher-archive file, or
 * `source` for a zichronos row (the source's `speaker`, mapped to a unified speaker by the hand table
 * `UNIFIED_SPEAKERS` in `../zichronos/scripts/rules.py`, archive_ids `unified_speaker_method` `hand_table`; pipeline d1-11)
 * For a chasidut row (2026-12-18, from `chasidut.speaker_method`, archive_ids): `source` when the site's own teacher
 * list gives the speaker (`site_teacher_list`, mapped to a unified speaker by ../chasidut/scripts/rules.py), `text_name`
 * when the title and description name exactly one archive speaker (rules.py `speaker_from_text`), `title_full_name` /
 * `title_surname_unique` when a speaker-less row's title names an archive speaker by full name or by a surname
 * only one archive speaker has (archive_rules.title_speaker: `title_speaker_name`, `title_speaker_surname`; also
 * archive_ids `title_surname_unique`, the surname in another spelling), `title_name_normalised` (the name in another
 * spelling: גולדברג / גאלדבערג), `title_first_name_alias` (through a short form of a first name: צבי / הערשל),
 * `title_name_hand` (a typo the chasidut hand map names; archive_rules.NAME_HAND), `title_first_of_several` (a joint class: the
 * first of the speakers its title names, the others in `co_speakers`; also on ytchassidus rows), `folder` (Heichal Menachem
 * files it among the Rebbe's own stories; unified `speakers.py`), `none` with no speaker. Before
 * 2026-12-18 every chasidut row read `source`.
 */
export type SpeakerMethod = 'author' | 'term' | 'override' | 'none' | 'sync' | 'source' | 'text_name' | 'title_full_name' | 'title_surname_unique' | 'title_name_normalised' | 'title_first_name_alias' | 'title_name_hand' | 'title_first_of_several' | 'folder';

/**
 * Unified `piece_method`, or `teacher` when the piece came from a teacher file's `u_piece`.
 * `hemshech`, `hm_title` and `folder_ambiguous` added in pipeline d1-6 (unified/docs/maamarim.md).
 */
/**
 * How a chasidut row's piece was found (`../../chasidut/scripts/archive_place.py`, `archive_ids.py`): the maamar its
 * subcategory or title's ד"ה names (`dibur_subcategory`, `dibur_title`; `dibur_title_new` for a piece unified does not
 * have, in `../../chasidut/data/pieces`), a Likkutei Sichos volume and sicha (`ls_title`), its hemshech maamar's piece
 * (`hemshech`), or the subcategory map and rule and title classifier (`subcategory_map`, `subcategory_rule`,
 * `item_map`, `category_map`, `title_classifier`).
 */
export type ChasidutPieceMethod = 'dibur_subcategory' | 'dibur_title' | 'dibur_title_new' | 'ls_title' | 'subcategory_map'
  | 'subcategory_rule' | 'item_map' | 'category_map' | 'title_classifier'
  // 2026-12-18 (../../chasidut/docs/archive-ingest.md): the ד"ה matched a piece's opening by spelling variant
  // (`dibur_subcategory_variant`, `dibur_title_variant`, archive_rules.words_variant), or the one piece with that opening
  // in another section of the same work (`dibur_title_other_section`); or, of several pieces the words fit equally,
  // the one the row's speaker has recordings on (`dibur_title_speaker`, `dibur_subcategory_speaker`).
  | 'dibur_subcategory_variant' | 'dibur_title_variant' | 'dibur_title_other_section' | 'dibur_title_speaker'
  | 'dibur_subcategory_speaker';
export type PieceMethod = 'dibur_year' | 'dibur_only' | 'none' | 'hm_label' | 'title' | 'teacher' | 'hemshech' | 'hm_title' | 'folder_ambiguous'
  | ChasidutPieceMethod
  // Added in pipeline d1-7 (unified/docs/external-sources.md): placed by an external maamar list; `hm_lehavin` a להבין as its own piece.
  | 'chabadorg_title_year' | 'chabadorg_toc_parsha' | 'chabadorg_translit_year' | 'cl_opening_year' | 'cl_heading' | 'toc_number' | 'hb_opening' | 'hm_lehavin'
  // Team 5 (unified/docs/sections.md): a Likkutei Sichos sicha, named by volume, parsha or day and number (sichos.py).
  | 'ls_sicha'
  // 2026-12-22 (unified/scripts/pieces.py): `split` a recording that unified/data/overrides/pieces.json assigns
  // to its own maamar where two open with the same words; `override` the piece unified/data/overrides/recordings.json gives one recording.
  | 'split' | 'override'
  // 2026-12-24 (texts/docs/follow-torah-or.md, follow-likkutei-torah.md): the maamar the class's transcript reads, where the source names another; see `refiled`.
  | 'transcript';

/**
 * Tier-A cluster kinds (the only tier the sites use). `gurari_crosswalk`: an HM row with
 * no unified cluster that a gurari file joins through a tier-A crosswalk row; its id is the
 * HM rid and the HM row is canonical. `hm_same_name` (data gap 10, `unified/scripts/pairing.py`):
 * two HM uploads of one recording, the same file name (words in any order) with the publisher's
 * recording code and lengths within 5 s, whose bytes differ (a second upload). `chasidut_match` (pipeline d1-15):
 * an otzer or HM row with no unified cluster that a video.chasidut.net item joins (`../chasidut/data/archive_ids`
 * `same_as_tier` A: an otzer file of the same bytes plus a tag, or an HM copy confirmed by audio); its id is the
 * archive rid, which stays canonical.
 */
export type ClusterKind = 'cross_site' | 'hm_same_url' | 'hm_same_md5' | 'otzer_same_md5' | 'hm_same_name' | 'gurari_crosswalk' | 'chasidut_match' | 'ytchassidus_match'
  // 2026-12-23: files of R' Yoel Kahn's chazaras the audio found to be one recording (../yoelchazara/data/audio_pairs), with HM's where it has it
  | 'yoelchazara_match'
  // 2026-12-25: a copied Drive's longer version of a recording, confirmed by audio (<project>/data/archive_ids `same_as` tier A)
  | 'drive_match';

/** A Hebrew/English pair where both are required. */
export interface Bilingual {
  he: string;
  en: string;
}

// ---------------------------------------------------------------------------
// manifest.json
// ---------------------------------------------------------------------------

export interface Manifest {
  schema: typeof SCHEMA_VERSION;
  /** Hex sha256 (first 16 characters) over every input manifest's shard hashes and the audio policy: same inputs, same id. */
  build: string;
  /** Each input dataset that went into the build. */
  inputs: ManifestInput[];
  counts: ManifestCounts;
  /** The audio policy modes this build was made with (the link templates stay in `config/audio-policy.json`). `zichronos` from pipeline d1-11. */
  audio: Record<Exclude<AudioSource, 'zichronos'>, AudioMode> & { zichronos?: AudioMode };
  /** Every other file in `dist/data/v1/`, sorted by path. */
  files: ManifestFile[];
}

export interface ManifestInput {
  /** Relative to `sites/`: `../unified/data/recordings`. */
  path: string;
  rows: number;
  /** sha256 over the dataset manifest's shard hashes, in shard order. */
  sha256: string;
}

export interface ManifestCounts {
  /** 36,017 on the real data: unified + gurari uploaded + baras uploaded. */
  recordings: number;
  by_src: SrcCounts;
  /** Rows whose index `c` column is null. */
  canonical: number;
  /** Rows whose `play` is not null under this build's policy. */
  playable: number;
  /** Sum of every row's `duration_s` / 3600, one decimal. */
  hours: number;
  /** The same over canonical rows only. */
  canonical_hours: number;
  /** Rows of `speakers.json` that are not the Rebbe's (`isRebbe`): he is not counted among the speakers. */
  speakers: number;
  /** Rows of `subjects.json`. */
  subjects: number;
  /** Subjects per facet that have at least one recording. */
  by_facet: Record<Facet, number>;
  /** Unified series (628). */
  series: number;
  /** Teacher-archive folders in `series.json` (111). */
  teacher_folders: number;
  /** Rows of `units.json` (units with two or more recordings). */
  units: number;
  /** Rows of `clusters.json` (tier A). */
  clusters: number;
  /** Rows of `pieces.json`. */
  pieces: number;
  /**
   * The archive's headline numbers (added in pipeline d1-3; absent in older builds and the fixture):
   * counted recordings (canonical, not a duplicate, not a zichronos piece) and their hours. See `Totals`.
   */
  headline?: { recordings: number; hours: number };
}

/**
 * Headline totals: the one number every site shows for a work, rebbe, section, month,
 * chumash or speaker (docs/data-layer.md#totals). A recording counts when it is
 * **counted** — canonical (`c` is null) and not a duplicate (index `dup` is 0: no teacher-file
 * duplicate, no zichronos copy) — and, for a subject, carries the subject **or any subject under it**
 * (parent chain: a chapter tag counts for its book and work, a work for its rebbe, a day for its month).
 * A zichronos piece (index `pc` set) is inside its full recording, so it counts only where that recording
 * does not: never in `ManifestCounts.headline`, for a speaker only when the full recording is another
 * speaker's, for a subject (and a `by_role` day) only when the full recording does not carry it. A list
 * that leaves out a piece whose full recording it also shows has exactly these counts.
 * Added in pipeline d1-3; the zichronos rules in d1-11.
 */
export interface Totals {
  /** Counted recordings. */
  recordings: number;
  /** Their hours, one decimal. */
  hours: number;
  /** Distinct speakers of them, the Rebbe left out (`isRebbe`). */
  speakers: number;
}

export interface ManifestFile {
  /** Relative to `dist/data/v1/`. */
  path: string;
  bytes: number;
  /** Hex sha256 of the file's bytes. */
  sha256: string;
}

// ---------------------------------------------------------------------------
// recordings/index.json (columnar)
// ---------------------------------------------------------------------------

/**
 * One array per column, every array `n` long, position = ordinal.
 */
export interface RecordingIndex {
  n: number;
  id: RecordingId[];
  /** Title as the source gives it. */
  t: string[];
  sp: (SpeakerId | null)[];
  /** Duration in whole seconds. */
  d: (number | null)[];
  /** `spoken_lang` when set, else the source label mapped to a code; null for a niggun (`spoken_lang_method`
   *  `none_niggun`: a song has no spoken language, so the site's library label is not one). */
  l: (LangCode | null)[];
  src: Src[];
  /** Subject indexes of every facet value and the piece, ascending. */
  f: SubjectIndex[][];
  se: (SeriesId | null)[];
  /** `part_no`. */
  p: (number | null)[];
  /** Ordinal of the canonical member when this row is a non-canonical member of a tier-A cluster; else null. */
  c: (Ordinal | null)[];
  /** The first unit (class) of the row's `units`, by uid; null when the row is in no class of two or more recordings. */
  u: (UnitId | null)[];
  /** 1 when `play` is not null. */
  pl: (0 | 1)[];
  /** 1 when the recording has class notes (`RecordingNotes`), made from its transcript and approved for publishing. */
  tr: (0 | 1)[];
  /**
   * 1 when the row is a teacher-file duplicate (`teacher.duplicate_of` is set, flag
   * `teacher_duplicate`) or, from pipeline d1-11, a zichronos copy (`zichronos.same_as` is set, flag
   * `zichronos_copy`): one recording filed twice, left out of every headline total, so a list
   * that hides copies hides these too. Added in pipeline d1-4; absent in older builds and the fixture.
   */
  dup?: (0 | 1)[];
  /**
   * "Piece of": the ordinal of the full recording this row is a piece of (a zichronos recording with
   * `listing` `in_full`: also contained, from `zichronos.piece_of.at_sec`, inside that recording), else
   * null. A list that shows each recording once leaves out a piece whose full recording it also shows and
   * reaches the piece from it (its `zichronos.installments`); headline totals count the same way (`Totals`).
   * Added in pipeline d1-11; absent in older builds and the fixture.
   */
  pc?: (Ordinal | null)[];
}

// ---------------------------------------------------------------------------
// recordings/audio.json (columnar)
// ---------------------------------------------------------------------------

/**
 * Per row, the play URL and the source link with their common prefixes factored out.
 * play URL = `play_bases[pb[o]] + pu[o]` (both null when `play` is null);
 * link = `link_bases[lb[o]] + lu[o]` (both null when `link` is null).
 */
export interface AudioIndex {
  n: number;
  play_bases: string[];
  pb: (number | null)[];
  pu: (string | null)[];
  link_bases: string[];
  lb: (number | null)[];
  lu: (string | null)[];
  /**
   * 1 when the row's `play` file may be downloaded (`RecordingDetail.download`: the `download` switch of
   * `play`'s source in `config/audio-policy.json`), else 0. Read by the desktop downloader
   * (`../../downloader/`), which offers only these rows for download. Added 2026-12-15; absent in older
   * builds and the fixture.
   */
  dl?: (0 | 1)[];
}

// ---------------------------------------------------------------------------
// recordings/detail/<nnn>.json
// ---------------------------------------------------------------------------

export interface DetailChunk {
  /** `nnn` of the file name. */
  chunk: number;
  /** Ordinal of `rows[0]` (= chunk × 500). */
  first: Ordinal;
  rows: RecordingDetail[];
}

/** A resolved audio file. With a source in `link` or `hide` mode, no PlaySource of it is ever written. */
export interface PlaySource {
  src: AudioSource;
  /** `https:` URL on a host of the audio policy. */
  url: string;
  /** `audio/mpeg` or `audio/wav`; zichronos also `audio/mp4` (M4A, 240 files). */
  mime: string;
  kbps: number | null;
  /** The recording whose file this is (itself, or a tier-A cluster sibling it borrows from). */
  id: RecordingId;
}

/**
 * Where to listen on the source site: the HM player deep link, otzer's `/play/` page, the teacher file on Google Drive,
 * the zichronos.app page (`https://zichronos.app/<n>`; for a copy without a number its original's page, else its
 * Spotify episode page).
 */
export interface SourceLink {
  src: Src;
  url: string;
}

/** A class the recording is in, and its position there. */
export interface UnitRef {
  uid: UnitId;
  /** Position within the class from 1: otzer `part_ids` order; HM `category_positions`, then `part_no`, then id. */
  ord: number;
  /**
   * HM only: the item's position in the category as HM serves it (`category_positions`, from
   * `currentTrackPosition`): an album's track number, which can skip (a track with no audio) where
   * `ord` counts on. Absent when HM gave none. Added in pipeline d1-6; absent in older builds and the fixture.
   */
  pos?: number;
  /**
   * `true` on the row's primary class (unified `placements.class_uid`): of an HM item filed in several
   * categories (an album and a class, a farbrengen under its year and its date), the one under its series,
   * else the smallest, else the one HM lists first. Absent on the others. Added by team 4 (d1-12).
   */
  primary?: true;
}

/** The tier-A cluster a recording belongs to. */
export interface ClusterRef {
  id: ClusterId;
  kind: ClusterKind;
  canonical: RecordingId;
  /** Every member, the canonical one included, in ordinal order. */
  members: RecordingId[];
}

/** The ids the row carries in the source datasets; null where they do not apply. */
export interface SourceIds {
  /** Unified `rid`; null for a teacher file. */
  rid: number | null;
  otzer_media_id: number | null;
  otzer_shiur_id: number | null;
  hm_item_id: number | null;
  /** HM categories the item is filed in, as the item lists them. */
  hm_category_ids: number[];
  /** otzer presenter, language, litwork and topic term ids of the class (`../otzer/data/catalog/shiurim/`); the nodes of `sources/otzer-terms.json` it sits under. */
  otzer_term_ids: number[];
  /** Google Drive file id of a teacher file or a copied Drive's file; null for a `mgourarie` row (its key is `teacher.source_id`) and for a copied source's video (`drive.video_id`). */
  drive_id: string | null;
  /** Shard `key` of a teacher file (`../gurari/data/catalog/files/`; for `mgourarie`, `../mgourarie/data/catalog/files/`). */
  teacher_key: number | null;
}

/**
 * Catalog columns of a gurari or baras file that are not facets, for the teacher
 * mini-sites and the archive's `/teachers/` pages. Empty strings in the catalog become null.
 */
export interface TeacherFields {
  collection: string | null;
  folder_path: string;
  filename: string;
  language_label: string | null;
  audience: string | null;
  track: string | null;
  venue: string | null;
  subject: string | null;
  book: string | null;
  series: string | null;
  perek: string | null;
  part_number: number | null;
  /** baras only (`a`, `b` …); null for gurari. */
  part_suffix: string | null;
  part_ref: string | null;
  /** ISO date when the catalog knows when it was recorded. */
  recorded_date: string | null;
  hebrew_date: string | null;
  taught_year: number | null;
  /** The audio sync's `warnings` for the file. */
  warnings: string[];
  /**
   * Google Drive's "last modified" date of the file as crawled (catalog `drive_modified`,
   * `YYYY-MM-DD`). Drive gives no upload or creation time; for a file never edited after upload
   * this is the upload day. Every teacher file has one. Added in pipeline d1-3.
   */
  drive_modified?: string | null;
  /**
   * The same to the second, from the `Last-Modified` header Drive served when the sync fetched
   * the original (audio `source_drive_last_modified`), as ISO UTC `YYYY-MM-DDTHH:MM:SSZ`; null
   * when the sync did not record it (every baras file, some gurari files). Added in pipeline d1-3.
   */
  drive_modified_at?: string | null;
  /**
   * When this file's original audio is byte-identical (`source_sha256`) to another uploaded file
   * of the same teacher, the id of the one kept (a ` - Copy`, a second upload, or the same file
   * filed in two folders); null otherwise. Duplicates are left out of every headline count
   * (`Totals`); a site should leave them out of lists and feeds. Added in pipeline d1-3.
   */
  duplicate_of?: RecordingId | null;
  /**
   * The day the class was given, ISO `YYYY-MM-DD` (catalog `class_date`): `recorded_date`, else the
   * Gregorian day of a full `hebrew_date`; null when the catalog knows no day. How it was set is in
   * `class_date_method`. Added in pipeline d1-6; absent in older builds and the fixture.
   */
  class_date?: string | null;
  /** `HH:MM` on the recorder's clock (catalog `class_time`), only with `class_date_method` `file_name`. Added in pipeline d1-6; absent in older builds and the fixture. */
  class_time?: string | null;
  /**
   * `file_name`: a recorder's time stamp in the file name; `hebrew_date`: converted from `hebrew_date`
   * by the catalog build (drive-sync/scripts/derived_fields.py); null with no `class_date`.
   * Added in pipeline d1-6; absent in older builds and the fixture.
   */
  class_date_method?: ClassDateMethod | null;
  /**
   * A `mgourarie` row only (pipeline d1-14): the message's `source_id` (`tg:mgourarie/<message_id>`) and when it was
   * posted (UTC ISO). `folder_path` is the gurari folder its series continues, or its own series' layout folder
   * (`../mgourarie/data/catalog/gurari_place/`), and `part_number` is the number in that folder. The row's `link` is
   * the message. A recorder or messenger time stamp is `class_date_method` `file_name`.
   */
  source_id?: string;
  posted_at?: string | null;
  /** A gurari row only (pipeline d1-14): the same recording on R' Gourarie's Telegram channel (the mgourarie crosswalk). */
  telegram_url?: string;
}

/** How a teacher file's `class_date` was set (catalog `class_date_method`). */
export type ClassDateMethod = 'file_name' | 'hebrew_date';

/** `RecordingDetail.class_date`: the unified class-date columns of one recording (gap 1). */
export interface ClassDate {
  /** Hebrew year the class was given (5778); null when no source states one. */
  taught_year: number | null;
  /** ISO Gregorian day (the daytime of the Hebrew day) when the source states the day; else null. */
  recorded_date: string | null;
  /** That day as a calendar subject sid (`cal:10-03` = 3 Tammuz); else null. */
  recorded_cal: string | null;
  precision: 'day' | 'hebrew_year' | null;
  method: StatedDateMethod | null;
  /** ISO day, or `YYYY`, the recording existed by: an upper bound, never the class date. */
  ceiling: string | null;
  ceiling_method: 'otzer_upload' | 'id3_date' | 'id3_year' | 'hm_file_modified' | 'site_added'
    // a ytchassidus row: YouTube's upload day (watch page), else the first capture that listed the video
    | 'youtube_upload_day' | 'listing_capture_day'
    // a yoelchazara row: the day the host stored the file, or its date in the Drive; a copied Drive's file: its date in the Drive
    | 'source_file_date'
    // a copied source's video (2026-12-26): the day YouTube says it was uploaded
    | 'youtube_upload_date' | null;
}

/** unified `recordings.date_method` (rules: `../unified/scripts/dates.py`). */
export type StatedDateMethod =
  | 'hm_filename_date' | 'hm_filename_farbrengen' | 'hm_filename_year' | 'title_date' | 'title_year'
  | 'filename_date' | 'filename_year' | 'id3_year' | 'cluster'
  // pipeline d1-15, chasidut rows (../chasidut/scripts/archive_rules.py)
  | 'desc_gregorian_weekday' | 'desc_gregorian' | 'title_hebrew_date' | 'title_hebrew_year' | 'desc_hebrew_date'
  | 'desc_hebrew_year' | 'title_bare_year' | 'desc_bare_year' | 'title_shnas_year' | 'title_short_year' | 'desc_short_year'
  // a canonical otzer or HM recording that states no date, given the date of its tier-A chasidut copy (2026-12-18)
  | 'from_chasidut_copy'
  // a ytchassidus row: the class year its playlist's title names (../ytchassidus/scripts/ingest_rules.py playlist_class_year)
  | 'playlist_year'
  // a ytchassidus row: a year the title or description states, older than the upload window (ingest_rules.reupload_year)
  | 'title_year_reupload' | 'desc_year_reupload'
  // the longer version of a recording (Cluster.canonical_method), given the day a copy it holds states (chasidut archive_ids carry_contained, 2026-12-22)
  | 'from_contained_copy'
  // a yoelchazara row: the year of the farbrengen it reviews (a chazara was given within days of it; no source states its own day)
  | 'farbrengen_year'
  // a copied Drive's row: the class year or day its file name, or a folder above it, gives (../drive-sync/docs/source-fields.md)
  | 'drive_file_name' | 'drive_folder_name'
  // a copied source's video (2026-12-26): the same rules, read from the video's title, or the title of its smallest playlist
  | 'video_title' | 'playlist_name'
  // a farbrengen's video: the day its title names, in the year of that day's last occurrence, when the video went up within two weeks of it (2026-12-27)
  | 'title_day_and_upload';

/**
 * `RecordingDetail.pass` (2026-12-18): which pass through a work the class belongs to, one speaker's course through
 * the work in one year (../chasidut/data/README.md archive_ids `pass_*`; rule archive_rules.passes). `key`
 * `<work>:<speaker>:<year>` (`.2` for a second pass in a year), `year` the Hebrew year of the pass, `pos` the place
 * in it. `method`: `section_restart` (ordered by its class day), `section_restart_upload` (by its upload day),
 * `date_in_pass` (no section; its day falls in the pass), `from_chasidut_copy` (a canonical recording given its
 * tier-A chasidut copy's pass).
 */
export interface PassFields {
  key: string;
  year: number;
  pos: number;
  method: 'section_restart' | 'section_restart_upload' | 'date_in_pass' | 'from_chasidut_copy';
  /** The work the pass runs through (its sid), and the cycle: one key per speaker and work, shared by that speaker's passes through it (archive_ids `pass_work`, `pass_cycle`; 2026-12-17). Absent in older builds. */
  work?: Sid;
  cycle?: string;
}

/** `RecordingDetail.event` (2026-12-18): the farbrengen a recording is part of, `<speaker>:<occasion cal sid>:<year>`
 * (../chasidut archive_ids `event_*`). Method `occasion_year`; `occasion_year_upload_day` (no speaker: the key adds the
 * upload day, `0:<occasion>:<year>:<YYYY-MM-DD>`); `occasion_year_part_split` (a part number repeated under one key: in
 * upload order each repeat starts the next evening, keyed `.2`, `.3`). `from_chasidut_copy` (a canonical recording given
 * its tier-A chasidut copy's event) is no longer emitted from 2026-12-18: one copy's key put the canonical HM part of an
 * evening on a different event from its sibling parts (farbrengen site data gap), so only chasidut rows carry `event`.
 * From 2026-12-17: the speaker part is `t:<name>` for a row whose title names a speaker the archive has no entry for
 * (`speaker_title`); `occasion_upload_day` (a farbrengen with no class year or no occasion: speaker, occasion or the
 * site's subcategory `sub<id>`, and the upload day) and `occasion_upload_day_part_split`. */
export interface EventFields {
  key: string;
  method: 'occasion_year' | 'occasion_year_upload_day' | 'occasion_year_part_split' | 'occasion_upload_day' | 'occasion_upload_day_part_split' | 'from_chasidut_copy';
}

/** How a class of a repeated series was named (unified `class_names/`, scripts/class_names.py). */
export interface ClassName {
  method: 'built' | 'labelled' | 'built_day' | 'labelled_day';
  source_title: string;
  /** The series as the title says it: a year, a number, or the site. */
  label: string;
  label_method: 'pass' | 'series_no' | 'taught_year' | 'source';
  part_method: 'source' | 'counted' | 'single' | 'class_no' | 'hand' | 'none';
  /** The source's own number, only where `part_no` was replaced: it counted the classes of the series, not the chapter's parts. */
  source_part_no?: number | null;
}

/** Where in a recording a chapter that it is on begins, in seconds. */
export interface SectionStart { sid: Sid; s: number }

/**
 * Which of the times its teacher taught this chapter or maamar a class is from (unified `class_rounds/`). On every class of a
 * thing he taught more than once, whether or not it was renamed (`class_name`). Two classes of one teacher with the same
 * `about` and `key` are of one round: a list with many classes shows a line per round.
 */
export interface ClassRound {
  /** Its place by year among his series of the sefer or maamar (or the source's number, where it numbers most of them); null
   * for one with no year, or of a class or two. `he` and `en` say it. It moves when an earlier one is found: `key` is the id. */
  no: number | null;
  /** Fit for an address: `5773-5774`, `series-2`, `chasidut-net`. */
  key: string;
  /** The maamar or chapter he taught more than once; the sefer, where the class is on no one chapter. */
  about: Sid;
  he: string;
  en: string;
  /** Its place in a list of his series of the sefer or maamar: by year, those with no year last. */
  ord: number;
  /** Its (first) year; null where only a number or the site is known. */
  year: number | null;
  method: ClassName['label_method'];
}

export interface RecordingDetail {
  id: RecordingId;
  o: Ordinal;
  src: Src;
  title: string;
  speaker_id: SpeakerId | null;
  /** The other speakers of a joint class (a farbrengen of two or more), in the title's order: `speaker_id` is the one named first. From archive_ids `co_speakers` (chasidut, ytchassidus); absent on every other recording. Totals and lists by speaker count a joint class once, under `speaker_id`. */
  co_speakers?: SpeakerId[];
  /** The Rebbe's own words (`isRebbe` of the speaker); absent on every other recording. Lists by speaker put him first and apart, and `speakers` counts leave him out. */
  rebbe_speaks?: true;
  speaker_method: SpeakerMethod;
  /** The source site's label (`yi`, `en`, `לשון הקודש`, `אידיש`, `אנגלית`), not the spoken language. */
  lang: string | null;
  /** The spoken language (`yi`, `he`, `en`) where a source or a decision gives it, else null. */
  spoken_lang: string | null;
  /**
   * How `spoken_lang` is known (unified `recordings.spoken_lang_method`, data-gaps gap 14): `otzer_lang` (the
   * otzer class's language term), `hm_library_en` (an item in HM's English Library), `otzer_match` (an HM item
   * matched at tier A to otzer files that agree), `override` (a hand decision); null with `spoken_lang` null
   * (HM's Yiddish library also holds Hebrew classes, so it names no language); `audio_lid`, `audio_tiebreak`,
   * `audio_lid_v3`: heard in the audio (../transcripts/data/lang/, 2026-12-22), over every label but an owner's
   * decision. Teacher and zichronos rows: their catalog's language and method (2026-12-22; null before).
   * Absent in the fixture (older than the field).
   */
  spoken_lang_method?: SpokenLangMethod | null;
  /** As the index `l` column. */
  l: LangCode | null;
  duration_s: number | null;
  part_no: number | null;
  rebbe: Sid[];
  work: Sid[];
  section: Sid[];
  /** Where each of its chapters begins, in the order of the class; only of a linked source that says so (`<source>/data/starts/`). */
  section_starts?: SectionStart[];
  parsha: Sid[];
  cal: Sid[];
  year: Sid[];
  genre: Sid[];
  /** `topic:` and `tag:` sids. */
  topics: Sid[];
  persons: Sid[];
  /** Role of each `cal` sid. */
  cal_role: Record<Sid, CalRole>;
  piece_sid: Sid | null;
  piece_method: PieceMethod | null;
  /** As the index `f` column. */
  f: SubjectIndex[];
  /**
   * HM daily-Tanya rows (`work:tanya/daily`): which yearly cycle the row is, from unified
   * `recordings.tanya_cycle` (parsed there from the HM category titles, `method`
   * `hm_category_title`); null on every other row. Added in pipeline d1-6; absent in older builds
   * and the fixture.
   */
  tanya_cycle?: TanyaCycle | null;
  /**
   * HM rows: the row's HM category name as an event label, and what it says beyond its date and
   * year, from unified `recordings.hm_event`; null on otzer and teacher rows. Added in pipeline
   * d1-6; absent in older builds and the fixture.
   */
  hm_event?: HmEvent | null;
  /**
   * HM daily-Tanya rows (`work:tanya/daily`): the Tanya chapters the day's portion covers and how
   * much of each, from unified `recordings.tanya_portion` (the Tanya Yomi schedule keyed by the
   * row's cycle and `cal` days, method `tanya_yomi_schedule`; never the title). `tyid` is its
   * portion in `calendar/tanya-yomi.json`. null on every other row. Not in `section` or `f`: a
   * portion is part of a chapter, not a class on it. Added in pipeline d1-10; absent in older
   * builds and the fixture.
   */
  tanya_portion?: TanyaPortion | null;
  /*
   * Data gaps 3, 9, 13, 15, 16, 17 (team 3), from unified `recording_facts/`
   * (`../unified/docs/recording-facts.md`). Each key only where set; absent in older builds and the fixture.
   */
  /** How `part_no` was read: `otzer_title_chelek` (the class's titles number every part), `otzer_parts_list`, `hm_title`. */
  part_no_method?: PartNoMethod;
  /** A summary, a supplement (השלמות) or a part of a multi-part class, and how that is known. */
  class_kind?: { kind: ClassKind; method: 'title' | 'hm_event_label' | 'class_parts' };
  /** A farbrengen's occasion: the `cal` subject's label (method `cal`) or the HM event label less its year. */
  occasion?: Occasion;
  /** The two sides (a, b) of one taped lesson, joined by `key`, from the HM audio file name. */
  lesson?: Lesson;
  /** HM answers 404 for the file: `dead` (no copy plays either) or `dead_has_copy`. */
  audio_status?: { status: AudioStatus; method: 'hm_media_head' };
  /** Sids added upstream to `work`, `section`, `parsha`, `cal` or `genre`, each with the rule that added it. */
  fills?: Record<Sid, FillMethod>;
  /** `title` had bidi controls, removed upstream (`strip_bidi`; `strip_bidi_rlo_part`: also `21#` -> `#12`). */
  title_method?: 'strip_bidi' | 'strip_bidi_rlo_part' | 'transcript' | 'class_name';
  /** The teacher taught this more than once, so `title` names the class and its series the same way in every series
   * (`title_method` `class_name`; ../unified/data/class_names, ../unified/docs/class-names.md): what the source said. */
  class_name?: ClassName;
  /** Absent where the teacher taught it once. */
  round?: ClassRound;
  /** The transcript reads another maamar or section than the source names, or one where it names none: what the source
   * said. `source_section` only where the section was refiled, the title only where `title` was changed (`title_method`
   * `transcript`). ../unified/data/overrides/pieces.json and sections_refiled.json; refiled.json in ../chasidut/data and
   * ../ytchassidus/data. */
  refiled?: { method: 'transcript'; source_piece_sid: Sid | null; source_section?: Sid | null; source_title: string | null };
  /** `piece_owner`: `rebbe` was cut to its piece's owner (the row named two Rebbeim). `work_author`: the source gave no
   * Rebbe, or another for a sefer of these years, and `rebbe` is whose sefer it is (../unified/docs/authors.md). */
  rebbe_method?: 'piece_owner' | 'work_author';
  series_id: SeriesId | null;
  /** Tier-A cluster; null when the row is in none. */
  cluster: ClusterRef | null;
  /** True when `cluster` is null or this row is its canonical member. */
  canonical: boolean;
  xmatch_tier: Tier | null;
  /**
   * Unified flag codes (`otzer_no_speaker`, `lang_conflict`, `from_title:piece` …), plus the data
   * layer's own (pipeline d1-3): `piece_not_maamar` (the row's `piece_sid` is a piece whose
   * `kind` is not `maamar`, see `PieceKind`) and `teacher_duplicate` (`teacher.duplicate_of` is set);
   * from d1-11 `zichronos_copy` (`zichronos.same_as` is set) and `zichronos_piece` (`zichronos.piece_of` is set).
   */
  flags: string[];
  /** Every class of two or more recordings the row is in (each is a row of `units.json`), first unit first. One-recording classes are left out. */
  units: UnitRef[];
  /**
   * The series the row belongs to (unified `placements.series_ids`): its own (`series_id`, method `own`)
   * and, on the canonical row of a tier-A cluster, the series of the cluster's other members (method
   * `cluster`: a course mirrored on the other site). Absent when the row is in none. Added by team 4 (d1-12).
   * `class_primary` (row 26): its own series, taken from the series of its primary class because the
   * HM series it listed first only mirrors that one.
   */
  series_ids?: { id: SeriesId; method: 'own' | 'class_primary' | 'cluster' }[];
  /** The row's place in its `series_id` from 1 (unified `placements.series_pos`); `Series.r` follows it. Added by team 4 (d1-12). */
  series_pos?: number;
  /**
   * The course the row is in (`courses.json` `id`; unified `placements.course_id`, `course_method`: `class`,
   * `piece`, `section`, `work_year`, `series`, `unit`, `stem`, or `cluster` on a non-canonical row that takes
   * its canonical member's course). Absent when it is in none. Added by team 4 (d1-12).
   */
  course?: { id: number; method: string };
  ids: SourceIds;
  /** For each HM category of the item: its category ids root-first (titles in `sources/hm-categories.json`). */
  hm_paths: number[][];
  /** True when the row's own HM file answers 404 (`../chassidus/data/hosting/media_head/`). */
  dead: boolean;
  /** The resolved play source under the audio policy, or null. */
  play: PlaySource | null;
  /** The other tier-A cluster members' sources, in preference order; never contains `play`. */
  alts: PlaySource[];
  /** The source site's page for this recording; null with the source in `hide` mode. */
  link: SourceLink | null;
  /** `download` of `play`'s source in the audio policy (true for every source since owner decision 15, 2026-12-15). */
  download: boolean;
  /** Teacher catalog columns; null for unified rows. */
  teacher: TeacherFields | null;
  /** The recording has class notes (`RecordingNotes`; index `tr`). */
  transcript: boolean;
  /**
   * A title that ends in a part marker (unified `title_stem`, `title_part`, `title_part_method`):
   * `stem` is the title without it, `n` the number, `method` `hash` (`… #2`), `part_word`
   * (`… - Part 2`), `hm_file_part` (row 24: HM items of one title with no marker whose file names end in
   * `_part_<n>`). Rows of one unit with the same `stem` are the parts of one story or class.
   * Present only when the title has a marker. Added in pipeline d1-6; absent in older builds and the fixture.
   */
  title_part?: { stem: string; n: number; method: 'hash' | 'part_word' | 'chelek' | 'hm_file_part' };
  /**
   * Sefer HaMitzvos rows: the mitzvos the title names (unified `mitzvos`, method `title`):
   * `p` positive, `n` negative, in title order. Present only when there are any.
   * Added in pipeline d1-6; absent in older builds and the fixture.
   */
  mitzvos?: { p: number[]; n: number[]; method: 'title' };
  /**
   * `talk` on a niggun that is a spoken talk, not a song (unified `audio_kind`: method `title` from the title,
   * `override` where overrides/recordings.json gave the niggun genre:drasha).
   * Present only on those rows. Added in pipeline d1-6; absent in older builds and the fixture.
   */
  audio_kind?: { kind: 'talk'; method: 'title' | 'override' };
  /**
   * When the class was given (gap 1, team 2): unified `recordings.taught_year`, `recorded_date`,
   * `recorded_cal`, `date_precision`, `date_method`, `date_ceiling`, `date_ceiling_method`
   * (`../unified/docs/class-dates.md`). `taught_year` / `recorded_date` are only ever a date a source
   * STATES (`method` says where); `ceiling` is an upper bound (an upload or file time: the class was
   * given on or before it) and must never be shown as the class date. Present on unified rows with a
   * stated date or a ceiling; absent on teacher rows (their dates are in `teacher`), in older builds
   * and the fixture.
   */
  class_date?: ClassDate;
  /** Which pass through its work the class is (`PassFields`); present only where one is known. */
  pass?: PassFields;
  /** The farbrengen the recording is part of (`EventFields`); present only where one is known. */
  event?: EventFields;
  /**
   * The maamar of a hemshech this recording studies (`hemshechim.json`): unified
   * `hemshech_maamarim/`, gurari `data/hemshech_maamarim.json`. Present only on rows of a
   * hemshech's work. Added in pipeline d1-6; absent in older builds and the fixture.
   */
  hemshech?: HemshechPlace;
  /**
   * zichronos.app's own structure of a zichronos row (`src` `zichronos`): listing, number, description,
   * installments with times, the full recording a piece is part of, the original of a copy, the place in
   * the year, Rabbi Seligson's index subjects. Present only on zichronos rows. Added in pipeline d1-11;
   * absent in older builds and the fixture.
   */
  zichronos?: ZichronosFields;
  /**
   * video.chasidut.net's own fields and the methods of every derived one on a `chasidut` row
   * (`../chasidut/data/items`, `archive_ids`). Present only on chasidut rows. Added in pipeline d1-15.
   */
  chasidut?: ChasidutFields;
  /**
   * The @chassidus YouTube channel's own fields and the methods of every derived one on a `ytchassidus` row
   * (`../ytchassidus/data/items`, `archive_ids`). Present only on ytchassidus rows. Added 2026-12-21.
   */
  ytchassidus?: YtchassidusFields;
  /** R' Yoel Kahn's chazaras: what each file reviews and where it comes from. Present only on yoelchazara rows. Added 2026-12-23. */
  yoelchazara?: YoelchazaraFields;
  /** A class from a copied source (`DriveSrc`): its Drive file or YouTube video and how its fields were found. Present only on those rows. Added 2026-12-25; videos 2026-12-26. */
  drive?: DriveFields;
  /**
   * The farbrengen a chazara reviews, day by day (Hebrew day, civil day): on yoelchazara rows and on Heichal Menachem's chazaras.
   * What the recording is about, never an `event` it is part of. Not when the chazara was given (`class_date`). Added 2026-12-23.
   */
  farbrengen?: Farbrengen;
}

/** `RecordingDetail.farbrengen` (2026-12-23): ../yoelchazara/data/README.md `farbrengen_days`. */
export interface Farbrengen {
  /** One key for every chazara of the same farbrengen (`yc:8:5743-03-25`, its days); null where no day is known. */
  key: string | null;
  /** The occasion as the source writes it ("Vayeishev", "Shavuos; Nasso"). */
  label: string;
  /** The same, by the archive's Hebrew names (`וישב`). */
  label_he: string;
  /** How it is known: `title`, `audio_match` (the episode whose audio it shares), `audio_match_hm`, `tape_note` (the Drive's tape index), `file_name`, `folder_year`, `hm_file_name`; null none. */
  method: 'title' | 'audio_match' | 'audio_match_hm' | 'tape_note' | 'file_name' | 'folder_year' | 'hm_file_name' | null;
  /** Each day: Hebrew year, `cal` day sid, the source's letter for one of several farbrengens that day (`''` none), civil day (ISO). */
  days: { year: number; cal: Sid; part: string; date: string }[];
  /** `source_link` (the podcast links the day), `parsha_shabbos` (the Shabbos the parsha was read that year), `parsha_shabbos_over_link`, `occasion_day`, `hm_file_date` (the Hebrew date HM's file name starts with); null with no day. */
  days_method: 'source_link' | 'parsha_shabbos' | 'parsha_shabbos_over_link' | 'occasion_day' | 'hm_file_date' | null;
}

/** `RecordingDetail.yoelchazara` (2026-12-23): `../yoelchazara/data/README.md` "items" and "archive_ids". */
export interface YoelchazaraFields {
  /** Where the file comes from: the podcast, the Google Drive of tapes, or the index site's own bucket. */
  origin: 'podcast' | 'gdrive' | 'r2_archive';
  /** The title or file name at the source; the row's `title` is made from the tape's farbrengen where that is only a tape number (`title_method` `tape`). */
  source_title: string;
  title_method: 'source' | 'tape';
  /** The item on the index site (otzar-reb-yoel), or null for a file it does not list. */
  index_url: string | null;
  /** The same episode on the podcast's YouTube channel. */
  youtube_ids: string[];
  /** Who gave the podcast the tape, as it says. */
  provided_by: string | null;
  tape: { folder: string; no: number | null; name: string; side: 'A' | 'B'; note: string } | null;
  /** `partial`, `missing`, `missing_end`, `missing_beginning`, `incomplete`, `mostly_inaudible` (the source's words), `blank` (no speech above the tape's noise), `stub` (under 2 minutes of speech), `removed`. */
  quality: string[];
  /** Seconds of the file that are not blank tape, by whole minutes: many tapes run on empty after the chazara ends. */
  speech_s: number;
  /** The podcast marks it "(old)": a newer digitization of the same tape follows. */
  superseded: boolean;
  subject_methods: Record<Sid, string>;
  audio_status: string;
  /** The recording it is the same as, by audio: an HM rid, or another chazara's id. `own_audio_s`: seconds this copy has that the main one lacks. */
  same_as: { src: string; ids: RecordingId[]; method: string; own_audio_s: number | null } | null;
}

/**
 * `RecordingDetail.drive` (2026-12-25): `<project>/data/archive_ids`, `../drive-sync/docs/source-fields.md`. A row is a file on the
 * Drive (`video_id` null; `drive_id` its Drive id) or, from 2026-12-26, a video of the source's YouTube channel (`video_id`; `drive_id`
 * null), whose title counts as its file name and whose smallest playlist as its folder: the methods say `video_title` and `playlist_*`.
 * Its `link` is the file on the Drive (where the Drive is open to anyone) or the video on YouTube; it plays from R2 (`<project>/data/r2`).
 */
export interface DriveFields {
  /** The file's path on the Drive (folders, then the file name), as the Drive has it; `''` for a video. */
  path: string;
  /** The YouTube video id of a video row (its link `https://www.youtube.com/watch?v=<id>`); null for a file on the Drive. */
  video_id: string | null;
  /** `live`, or `removed` (gone from the Drive or the channel at a resync: the row and its R2 copy stay, the link goes). */
  status: 'live' | 'removed';
  /**
   * `file_name`; `folder_and_file` / `series_and_file` where the file name alone says nothing ('05'). A video: `video_title`, and
   * `playlist_and_title` / `series_and_title` the same way.
   */
  title_method: 'file_name' | 'folder_and_file' | 'series_and_file' | 'video_title' | 'playlist_and_title' | 'series_and_title' | 'source' | 'hand';
  /** Where the teacher's name was read: the file name or a folder (a video: its title, `video_title`, or its playlist's, `playlist_name`), a folder given by hand (`folder_map`: every one of dalfin's videos), or the recording it holds. */
  speaker_method: 'file_name' | 'folder_name' | 'video_title' | 'playlist_name' | 'folder_map' | 'from_contained_copy' | 'source' | null;
  /** Who the names give where that is no one speaker of the archive (two teachers, or a name not placed): show the name. */
  speaker_name: string | null;
  /** Where it was taught, where the folders are by place. */
  place: Bilingual | null;
  subject_methods: Record<Sid, string>;
  /** `stub`: under two minutes, left out of totals and lists like a copy. */
  quality: string[];
  /** The playlists of the source's channel a video is in, in the channel's order, with the channel's own titles (2026-12-27); absent where there are none and on a file of the Drive. */
  playlists?: Array<{ pn: number; name: string }>;
  /** What the audio found this file holds of a recording here: `audio_longer` (tier A, clustered, this one is the main row); `audio_partial`, `audio_unclear`, `audio_longer_other_teacher` (tier B, recorded only). */
  same_as: { src: string; id: number; method: string; tier: 'A' | 'B'; score: number | null } | null;
}

/** `RecordingDetail.ytchassidus` (2026-12-21): `../ytchassidus/data/README.md` "items" and "archive_ids". */
export interface YtchassidusFields {
  /** The YouTube video id; the recording id is `y-<n in base 36>`, its `link` `https://www.youtube.com/watch?v=<id>`. */
  video_id: string;
  /** `live`, or `removed` (gone from the channel at a resync: the row and its R2 copy stay, the link goes). */
  status: 'live' | 'removed';
  /** Upload day (ISO): an upper bound of the class date, never the class date; `upload_date_method` `watch_page`
   * (exact) or `listing_relative` (the listing's "N years ago": the real day is up to a year later). */
  upload_date: string | null;
  upload_date_method: string;
  views: number | null;
  /** The playlist the row's series is (`pn` in ../ytchassidus/data/playlists), or null. */
  playlist: number | null;
  /** items `speaker_method`: `title_rule`, `playlist`, or null. */
  speaker_method: string | null;
  /** A teacher the archive has no speaker for (`speaker_id` stays null): show the name. Method `new_speaker_title_rule` / `new_speaker_playlist`. */
  speaker_name?: { name: string; method: string };
  /** How each facet sid was set: `playlist_map`, `playlist_rule`, `title_classifier`, `title_genre_word`, `title_day`, `subject_parent`, `work_parent`, `work_rebbe`, `work_genre`, `farbrengen_class_year`. */
  subject_methods: Record<Sid, string>;
  /** `stub`, `removed`, `no_audio` (archive_ids `quality`); a stub is left out of totals and lists like a copy. */
  quality: string[];
  /** `ok` (an R2 copy: `play`), `copy` (a copy of a chasidut.net item: plays from it), `none`. */
  audio_status: string;
  audio_url_method: 'r2_upload' | null;
  /** The recording the audio pass found this video the same as: tier A clustered (`audio_<src>`), tier B recorded only (`audio_<src>_unclear`); or, method `event_parts` (tier A, 2026-12-21), one farbrengen in parts on one side and whole or cut differently on the other, `id` the part it overlaps most; `event_audio` (tier A, 2026-12-22), the same confirmed by the whole-file audio check. */
  same_as: { src: string; id: number; rid: number | null; method: string; tier: 'A' | 'B'; score: number | null } | null;
}

/** `RecordingDetail.chasidut` (pipeline d1-15): `../chasidut/data/README.md` "items" and "archive_ids". */
export interface ChasidutFields {
  /** The site's id and kind (`video`, or `audio` for its small audio section); the recording id is `c-<key in base 36>`. */
  site_id: number;
  kind: 'video' | 'audio';
  /** `live`, or `removed`: gone from the site at a resync (items `status`). A removed item keeps its row and R2 audio,
   * loses its `link` (the page is gone) and carries the flag `chasidut_removed`. */
  status: 'live' | 'removed';
  /** The last resync day the site still listed the item (items `last_seen`), or null. */
  last_seen: string | null;
  /** The item page (plain http: the site serves no https). Also the row's `link`. */
  page_url: string;
  description: string | null;
  /** Upload day (ISO): an upper bound of the class date, never the class date. */
  added: string | null;
  views: number | null;
  category: string | null;
  subcategory_id: number | null;
  /**
   * A hand-made group of the category's subcategories (archive_ids `area`, labels in ../chasidut/data/archive_map.json
   * `categories[c].areas`; so far only הלכה: `shabbos`, `moadim`, `tefila_mitzvos`, `other`), or null. Method:
   * `subcategory_map` (the subcategory's area) or `item_map` (the item's own).
   */
  area: { key: string; method: 'subcategory_map' | 'item_map' } | null;
  /** items `speaker_method`: `text_name`, `site_teacher_list`, `site_teacher_list_various`, or null. */
  speaker_method: string | null;
  /**
   * The speaker a speaker-less row's title (else description) names after 'הרב' (2026-12-17, farbrengen replan
   * item 4; from 2026-12-18 every speaker-less row; ../chasidut archive_rules.title_speaker): `title_speaker` (a name
   * no archive speaker obviously has: text only), else how it was matched to one speaker (`speaker_id` is set):
   * `title_speaker_name`, `title_speaker_surname`, `title_name_normalised`, `title_surname_unique`,
   * `title_first_name_alias`, `title_name_hand` (archive_rules.SpeakerNames).
   */
  speaker_title?: { name: string; method: 'title_speaker' | 'title_speaker_name' | 'title_speaker_surname' | 'title_name_normalised' | 'title_surname_unique' | 'title_first_name_alias' | 'title_name_hand' };
  /** The speaker a speaker-less row's title names when no archive speaker obviously has it (archive_ids
   * `speaker_name`; 2026-12-18): show it as the speaker; `speaker_id` stays null. Method `title_speaker` (the title's
   * own spelling) or `title_name_grouped` (one person's spellings shown as one, archive_rules.group_names; the row's
   * own spelling is `speaker_title.name`). */
  speaker_name?: { name: string; method: 'title_speaker' | 'title_name_grouped' };
  /** How each facet sid was set: `item_map` (hand, by item), `category_map`, `subcategory_map`, `subcategory_rule`, `title_classifier`, `title_day`, `subject_parent`, `work_parent`, `work_rebbe`, `work_genre`, `farbrengen_class_year` (a farbrengen's `year` sid is its class year `taught_year`, where the site's taxonomy gave none; 2026-12-18); from 2026-12-17 also the maamar placement (../chasidut/scripts/archive_place.py): `dibur_subcategory`, `dibur_title`, `dibur_title_new`, `ls_title`, `hemshech` (a piece), `hemshech_maamar`, `piece_section` (a section), and `category_genre` (`genre:maamar` from archive_map.json). */
  subject_methods: Record<Sid, string>;
  /** `stub` (under 2 minutes), `deleted` (the title says נמחק): left out of totals and lists like a copy (index `dup`). */
  quality: string[];
  /** `ok` (copied to R2: `play` is ../chasidut/data/r2 `public_url`), `pending` (not copied yet: no `play`, the row links to its page). */
  audio_status: string;
  audio_url_method: 'r2_upload' | null;
  /** The archive recording this item is the same as, and how that is known (`size_otzer_A`, `audio_hm`, `audio_check`, `transcript_check`, `owner_override`, `event_parts` cluster: tier A; `size_otzer_B`, `duration_run`, `audio_hm_unclear`: tier B, not clustered). `event_parts` (2026-12-21, unified pairing.event_pairs): one farbrengen in parts on one side and whole or cut differently on the other; `rid` is the part this item overlaps most, `rids` every part. `event_audio` (2026-12-22, chasidut event_audio.py): the same, confirmed by the whole-file audio check; `rids` the parts its audio met. */
  same_as: { rid: number; rids: number[]; method: string; tier: 'A' | 'B' } | null;
}

// ---------------------------------------------------------------------------
// zichronos.app (pipeline d1-11): `RecordingDetail.zichronos`, sources/zichronos-subjects.json
// ---------------------------------------------------------------------------

/**
 * Where zichronos.app lists a recording (`../zichronos/data/recordings` `listing`, the site's app.js rule on
 * source fields): `full` (≥ 15 min or in parts), `short`, `hebrew` (the Hebrew series): the 492 the site lists
 * on their own; `in_full` (a piece also inside a full recording, `piece_of`; reached from it), `same_as` (a
 * second copy of another recording, `same_as`; not listed).
 */
export type ZichronosListing = 'full' | 'short' | 'hebrew' | 'in_full' | 'same_as';

/** How a zichronos piece was matched to an installment of its full recording (`in_installment_method`). */
export type ZichronosPieceMethod = 'derived_exact_at' | 'derived_nearest_at';

/** One installment (chapter) of a zichronos recording (`../zichronos/data/installments`, source `topics`). */
export interface ZichronosInstallment {
  /** 1-based; the site's share link is `https://zichronos.app/<n>-<i>`. */
  i: number;
  /** As the source gives it. */
  title: string;
  /** Start and end, seconds from the start of the recording (end: the next installment's start, or the duration). */
  at_sec: number;
  end_sec: number;
  /** The separately posted piece(s) that are this installment (their recording ids; usually 0 or 1). */
  pieces: RecordingId[];
  /** How `pieces` were matched; null with none. */
  piece_method: ZichronosPieceMethod | null;
}

/** `RecordingDetail.zichronos`: the columns of `../zichronos/data/` for one recording (`../zichronos/data/README.md`). */
export interface ZichronosFields {
  /** The site's `id`; the recording id is `z-<site_id>`. */
  site_id: string;
  /** Rabbi Seligson's number, shown as "No. N" (`155`, `795-1`, `4-he`); null on 20 copies. Not unique. */
  n: string | null;
  listing: ZichronosListing;
  /** The site's description (may hold newlines); null when empty. */
  desc: string | null;
  /** app.js `isFull`: in parts or at least 15 minutes. */
  is_full: boolean;
  /** True on the 7 clips of the Rebbe's own voice (source `voice` `rebbe`; speaker 87). */
  rebbe_voice: boolean;
  /** The episode on Spotify for Podcasters; null for the archive files not in the feed. */
  spotify_url: string | null;
  /** When the feed item was last re-posted (ISO date): **not** a recording date (the source has none). */
  feed_date: string | null;
  /** 1-based position in the site's episodes.json (newest re-post first, then the archive files). */
  feed_order: number;
  /** The source's `parts` (the number of installments the site counts); null when unset. */
  parts: number | null;
  /** This recording's installments in order; `[]` for most. */
  installments: ZichronosInstallment[];
  /**
   * A piece (`listing` `in_full`): the full recording that contains it (also index `pc`), where it starts in
   * it, and which of its installments it is (null and method null for 3 that match none within 20 s). null otherwise.
   */
  piece_of: { id: RecordingId; at_sec: number | null; installment: number | null; method: ZichronosPieceMethod | null } | null;
  /** A copy: the recording with the same content (this row has flag `zichronos_copy` and index `dup` 1); else null. */
  same_as: RecordingId | null;
  /**
   * The month and day of the Hebrew year the site files it under (its title rule, ported in
   * `../zichronos/scripts/rules.py`, or 2 source fields), and the same as the archive's calendar sid
   * (`cal`: a day `cal:03-19`, Zos Chanuka `cal:04-02`, the month as a whole `cal:03`). null with no month.
   * `month_key` is the site's (`tishri` … `elul`, one `adar`); `day` 1–30 or null (the month as a whole);
   * `day_order` the site's sort value (0 the month as a whole, 32 Zos Chanuka).
   */
  year_place: {
    month_key: string;
    month_name: string;
    month_order: number;
    day: number | null;
    day_order: number;
    method: 'source' | 'derived_title_site_rule';
    cal: Sid;
  } | null;
  /** Keys of Rabbi Seligson's index subjects that list it (rows of `sources/zichronos-subjects.json`), in index order. */
  subjects: number[];
  /** The calendar and year sids those subjects give (`ZichronosSubject.cal` / `year`), without repeats. */
  subject_cal: Sid[];
  subject_year: Sid[];
  /** The archive subjects (topic, person, work, tag, parsha sids) its index topic subjects are about (`ZichronosSubject.topics`), without repeats; the row's `topics`/`persons`/`work`/`parsha` facets carry them. */
  subject_topics: Sid[];
  /** Unified speakers its index topic subjects are about (`ZichronosSubject.topic_speakers`): a person the stories are about who is also a speaker in the archive (Rabbi Yoel Kahan, 8). Not the recording's speaker. */
  subject_speakers: number[];
  /** Hebrew (5400–5799) and Gregorian years named in the title, method `derived_title_regex`: what a story is about, never a recording date. Not in the `year` facet. */
  title_heb_years: number[];
  title_greg_years: number[];
  /** The site's hand-made home-page shelf (`chanuka`, `none`), its group and order; null when none. */
  shelf: { shelf: string; group: string | null; order: number | null } | null;
}

/**
 * Kind of a subject of Rabbi Seligson's index (`../zichronos/data/subjects` `kind`, derived from the name by
 * `../zichronos/scripts/rules.py`): a day of the year, a named day or season, a month, a Hebrew year, or anything else.
 */
export type ZichronosSubjectKind = 'date' | 'occasion' | 'month' | 'year' | 'topic';

/** One reference of an index subject to a recording (`../zichronos/data/subject_refs`). */
export interface ZichronosSubjectRef {
  pos: number;
  /** The number referenced, as the index gives it (`448`, `146-1`). */
  n: string;
  /** The index's note on it, exactly as given (`5689, overview, 3 parts`). */
  label: string;
  id: RecordingId;
  o: Ordinal;
  /** Parsed from `label` (method `derived_label_regex`): every "N parts", "N minutes", the Hebrew years named. */
  label_parts: number[];
  label_minutes: number | null;
  label_heb_years: number[];
}

/**
 * `sources/zichronos-subjects.json`: the 237 subjects of Rabbi Seligson's index (zichronos.app `subjects.json`),
 * in the index's order, each with its place in the year and the archive's sids for it. Recordings carry the
 * sids in their `cal` / `year` facets, and a topic's archive subjects (`topics`, pipeline d1-12) in their
 * `topics` / `persons` / `work` / `parsha` facets. Added in pipeline d1-11.
 */
export interface ZichronosSubject {
  /** `../zichronos/data/subjects` `key` (also in `ZichronosFields.subjects`). */
  key: number;
  /** 1-based position in the index. */
  no: number;
  name: string;
  kind: ZichronosSubjectKind;
  /** The site's month key, Rabbi Seligson's spelling, 1 = Tishrei … 12 = Elul; null when none. */
  month_key: string | null;
  month_name: string | null;
  day: number | null;
  /** For a span, its last day (`Chanukah`: `tevet` 2). */
  end_month_key: string | null;
  end_day: number | null;
  heb_year: number | null;
  heb_year_end: number | null;
  /** How the place was read from the name (`derived_numeric_day`, `derived_named_occasion` …); null for a plain topic. */
  calendar_method: string | null;
  /** The archive's calendar sids (`cal:03-25`, `cal:bein_hametzarim`) and how they were set; `[]` / null for topics and years without a month. */
  cal: Sid[];
  cal_method: 'derived_calendar_key' | 'hand_occasion_table' | null;
  /** The archive's year sids (`year:5741`); `[]` / null for topics. */
  year: Sid[];
  year_method: 'derived_year_number' | null;
  /** For a `topic`: the archive subjects it is about (`person:rashi`, `work:hayom_yom`, `tag:עיריית_ליובאוויטש`), and unified speakers it is about; `[]` when nothing in the archive is the same thing. */
  topics: Sid[];
  topic_speakers: number[];
  /** `derived_exact_name` (its English name equals one archive subject's label after normalizing), `hand_topic_table` (by hand), `hand_no_match` (read by hand: no archive subject is the same thing); null for non-topics. */
  topic_method: 'derived_exact_name' | 'hand_topic_table' | 'hand_no_match' | null;
  refs: ZichronosSubjectRef[];
}

/**
 * How a recording was placed in a hemshech (`../../unified/scripts/hemshech.py`): its title's opening
 * words against a maamar's patterns (`opening`; `opening_other_year` when only a maamar of another year
 * matched), its piece sid, an HM category title, a pattern on the whole title, or nothing (`none`).
 */
export type HemshechMethod = 'opening' | 'opening_other_year' | 'piece' | 'hm_category' | 'opening_unquoted' | 'title' | 'none';

export interface HemshechPlace {
  /** `Hemshech.key`. */
  hemshech: string;
  /** `HemshechMaamar.key`; null when nothing placed the row (`method` `none`). */
  maamar: string | null;
  method: HemshechMethod;
}

// ---------------------------------------------------------------------------
// hemshechim.json (pipeline d1-6)
// ---------------------------------------------------------------------------

/** One maamar of a hemshech, from the hand-made `../../unified/data/vocab/hemshechim.json` (its matching rules left out). */
export interface HemshechMaamar {
  key: string;
  he: string;
  en: string;
  /** Hebrew year the maamar was said. */
  year: number | null;
  /** Occasion or parsha. */
  when: Bilingual | null;
  /** Why it stands here in the order. */
  basis: string | null;
  /** Set when its place in the order is still to be checked. */
  uncertain: string | null;
}

export interface Hemshech {
  key: string;
  /** Work sid. */
  work: Sid;
  name: Bilingual;
  years: Bilingual;
  /** In delivery order (a draft for owner review). */
  maamarim: HemshechMaamar[];
}

/** `basi-legani.json`: hand-made in `../../unified/data/vocab/basi_legani.json`. Every `piece` is in `pieces.json`. */
export interface BasiLegani {
  /** The Previous Rebbe's hemshech of 5710. */
  hemshech: Sid;
  /** The day it is learned: 10 Shevat. */
  cal: Sid;
  /** The year of chapter 1; the count goes round after `chapters` years. */
  first_year: number;
  chapters: number;
  /** By year. */
  maamarim: { year: number; chapter: number; piece: Sid }[];
}

// ---------------------------------------------------------------------------
// speakers.json
// ---------------------------------------------------------------------------

/** `Speaker.name_en_method` (data-gaps gap 18). */
export type NameEnMethod = 'hm_author' | 'id3_artist' | 'override' | 'source' | 'transliteration';

/** `RecordingDetail.spoken_lang_method` (data-gaps gap 14). */
export type SpokenLangMethod = 'otzer_lang' | 'hm_library_en' | 'otzer_match' | 'override'
  // pipeline d1-15, chasidut rows (../chasidut/data/README.md archive_ids `spoken_lang_method`)
  | 'text_language_word' | 'archive_match' | 'speaker_majority'
  // 2026-12-25, a copied Drive's row: the language of the recording it holds the whole of
  | 'from_contained_copy'
  // owner 2026-12-23: R' Yoel Kahn's chazaras with nothing else to say it are Yiddish; the audio wins over it
  | 'owner_default'
  // 2026-12-17: the series' language for a row with none (`series_majority`); ../chasidut/data/overrides/spoken_lang.json
  | 'series_majority' | 'owner_override' | 'audio_check'
  // 2026-12-21, ytchassidus rows (../ytchassidus/data/README.md archive_ids `spoken_lang_method`)
  | 'playlist_map' | 'playlist_language_word' | 'youtube_de_nl' | 'youtube_en_latin_title' | 'chasidut_match'
  // 2026-12-22: heard in the audio (../transcripts/data/lang/, transcripts/scripts/lang_apply.py), which wins over the
  // labels and rules above but not over an owner's decision for the recording
  | 'audio_lid' | 'audio_tiebreak' | 'audio_lid_v3'
  // a held row settled by full transcripts (../transcripts/data/held_language.jsonl, carried in data/lang/)
  | 'transcript_he_yi' | 'transcript_read'
  // owner 2026-12-30: every class has a language (../transcripts/data/settled_language.jsonl, transcripts/docs/language.md).
  // Read in the transcript; then three estimates, for a recording with no usable transcript yet
  | 'transcript_words' | 'transcript_excerpts'
  | 'same_recording' | 'audio_and_teacher' | 'teacher_language'
  // owner 2026-12-22: a niggun has no spoken language: spoken_lang null. By genre:niggun and no genre of speech, or a
  // farbrengen's track whose title says it is singing
  | 'none_niggun'
  // 2026-12-22, teacher and zichronos rows: their catalogs' language (gurari/baras `language_method`, mgourarie,
  // ../zichronos/data/recordings `lang_method`)
  | 'folder_name' | 'inferred' | 'gurari_row' | 'series_siblings' | 'source' | 'default_en'
  // 2026-12-23, yoelchazara rows: the index's own language tag, of the file or of one it shares its audio with
  | 'source_language' | 'source_language_copy'
  // 2026-12-26, a copied source's video: the language word of its smallest playlist's title (a Drive file's folder: `folder_name`)
  | 'playlist_name';

/**
 * Who a speaker row is (unified `speakers.role`, 2026-12-24): `rebbe` the Rebbe; `rebbe_collection` his own sichos filed
 * under a program's name (Sicha Yomi); `collection` a name that is no one person (Various, Maros Kodesh); `teacher`.
 */
export type SpeakerRole = 'rebbe' | 'rebbe_collection' | 'collection' | 'teacher';

/**
 * Is this row the Rebbe's own words? He is not one of the teachers: no list, rank, chart or count of speakers holds
 * him; every site shows him apart and first (owner decision 23). Recordings: `RecordingDetail.rebbe_speaks`.
 */
export const isRebbe = (s: { role?: SpeakerRole } | null | undefined): boolean => s?.role === 'rebbe' || s?.role === 'rebbe_collection';

export type SpeakerSiteKind = 'website' | 'youtube';

/** One of a speaker's own places on the web (unified `speakers.sites`): his website or his channel, not a source of ours as such. */
export interface SpeakerSite {
  kind: SpeakerSiteKind;
  /** Absolute http(s) address, never on a host in `NO_LINK_HOSTS`. */
  url: string;
  name: Bilingual;
}

export interface Speaker {
  id: SpeakerId;
  name_he: string | null;
  name_en: string | null;
  /**
   * How `name_en` is known (unified `speakers.name_en_method`, data-gaps gap 18): `hm_author` (HM's English
   * name, "Reb …"), `id3_artist` (an otzer-only speaker, from its files' ID3 artist tags, "Rabbi …"),
   * `override` (a hand decision); `source` (a source teacher's own English name: Rabbi Baras's sync.json, the
   * @chassidus channel's English titles); `transliteration` (a source teacher with no English in its source: the
   * Hebrew word by word, unified/scripts/source_speakers.py WORDS). Absent in the fixture.
   */
  name_en_method?: NameEnMethod | null;
  /** From `name_en`; `""` when there is none (the path is then the id alone). */
  slug: string;
  /** Archive path: `/speakers/<id>-<slug>`, or `/speakers/<id>`. */
  path: string;
  is_person: boolean;
  /** Absent in the fixture (then a `teacher`). */
  role?: SpeakerRole;
  /** Every row with this speaker. */
  recordings: number;
  /** Canonical rows. */
  canonical: number;
  /** Hours of canonical rows, one decimal. */
  hours: number;
  /** Headline totals (`Totals`): counted rows of this speaker. Added in pipeline d1-3. */
  total?: Totals;
  /** Rows per source (zero where none; `zichronos` from pipeline d1-11). */
  by_src: SrcCounts;
  otzer_term_ids: number[];
  hm_author_ids: number[];
  /** Source counts from `../unified/data/speakers/` (0 for a source teacher). */
  otzer_classes: number | null;
  hm_items: number | null;
  /** His own websites, in the order to show them. Absent when none is known. */
  sites?: SpeakerSite[];
}

// ---------------------------------------------------------------------------
// subjects.json
// ---------------------------------------------------------------------------

/** unified subjects `level` (team 5, `unified/scripts/sections.py` LEVELS). */
export type SectionLevel = 'volume' | 'rebbe' | 'year' | 'book' | 'parsha' | 'hilchos' | 'maamar' | 'front_matter' | 'named' | 'chapter' | 'os' | 'siman' | 'seif' | 'mishna';

export interface Subject {
  i: SubjectIndex;
  sid: Sid;
  /** Unified subject `key` (40-bit sha1 of the sid); a teacher-added piece uses the same rule. */
  key: number;
  facet: Facet;
  label_he: string | null;
  label_en: string | null;
  /** Parent subject (from `parent_sid`), or null. */
  parent: SubjectIndex | null;
  /**
   * A numbered section's number (chapter, siman), from unified `n` (the number the classifier
   * parsed when it built the sid); null on every other subject. Show it, never parse a label.
   * Added in pipeline d1-5; absent in older builds and the fixture.
   */
  n?: number | null;
  /**
   * A short label for a place whose context already names what the label repeats (unified
   * `short_he`, `short_en`, `short_method`): `vocab` (curated: `מדע` / `Madda` for the Rambam's
   * Sefer HaMadda) or `work_prefix` (a section label that repeated its work's name, which is
   * dropped), or `year_section` (a Sefer HaMaamarim year or Rebbe section: `תרנ"ט` / `5659`, the
   * Rebbe's name; added in pipeline d1-8), or `volume` (a volume of a work: `חלק ב'` / `Vol. 2`; team 5, see
   * unified/docs/sections.md). Either language may be null: show the label there. Present only when there is one.
   * Added in pipeline d1-6; absent in older builds and the fixture.
   */
  short?: { he: string | null; en: string | null; method: 'vocab' | 'work_prefix' | 'year_section' | 'volume' };
  /** Position among its siblings from 1: numeric for numbered sections, vocab order for works, parshiyos, months; else label order. */
  ord: number;
  /**
   * How unified ordered this subject among its siblings (unified subjects `ord_method`, team 5): `front_matter`,
   * `number`, `vocab`, `occasion`, `ext_ord`, `label`. Present where unified gives an `ord` (pipeline d1-13).
   */
  ord_method?: 'front_matter' | 'number' | 'vocab' | 'occasion' | 'ext_ord' | 'label';
  /**
   * A section's level in its work (unified subjects `level`, team 5): `volume`, `rebbe`, `year`, `book`,
   * `parsha`, `hilchos`, `maamar` (a hemshech maamar: the section is one maamar), `front_matter`, `named`,
   * and for numbered sections the work's division: `chapter`, `os`, `siman`, `seif`, and `mishna` (a Pirkei Avos
   * mishna, under its chapter: unified row 27). Sections only (pipeline d1-13).
   */
  level?: SectionLevel;
  aliases: string[];
  /** The part of the sid after the facet prefix with `:` turned into `/` when ASCII; else `k` + base-36 `key`. Unique per facet. */
  slug: string;
  /**
   * Archive path. rebbe `/seforim/<id>`; work `/seforim/w/<slug>`; section `/seforim/s/<slug>`;
   * piece `/seforim/p/<slug>`; chumash `/parsha/<chumash>`; parsha `/parsha/<chumash>/<parsha>`;
   * calendar month `/calendar/<month id>`, day `/calendar/<month id>/<day>`, named day `/calendar/<name>`;
   * year `/years/<year>`; topic `/topics/<slug>`; tag `/topics/t/<slug>`; person `/people/<slug>`;
   * genre `/genres/<slug>`.
   */
  path: string;
  /** Every row tagged with it (copies and teacher files included). */
  recordings: number;
  /** Canonical rows. */
  canonical: number;
  /** Hours of canonical rows, one decimal. */
  hours: number;
  /** Distinct speakers of canonical rows, the Rebbe left out (`isRebbe`). */
  speakers: number;
  /**
   * Headline totals (`Totals`) over this subject and every subject under it. **Use these for any
   * headline number** (cards, maps, page heads); `recordings`/`canonical`/`hours` above count the
   * subject's own tag only. Added in pipeline d1-3.
   */
  total?: Totals;  /**
   * Pieces only: what the piece is (`PieceKind`, the same as its `pieces.json` row), so a view
   * that draws pieces from `subjects.json` alone (explore's Seforim map) can leave out the HM
   * category names and mis-parsed labels. Added in pipeline d1-4; absent on other facets and in
   * older builds.
   */
  kind?: PieceKind;
  /**
   * `cal:` subjects only: what the subject is, from unified `cal_kind` (the calendar vocabulary,
   * not the label): `month` (`cal:03`), `date` (`cal:03-05`, labelled with its date, `5 Kislev`),
   * `named_date` (a fixed date the vocabulary names, labelled with the name: `cal:03-25`
   * Chanuka), `named` (a named day with no fixed date, `cal:shabbos_shuva`). A view that
   * shows "days with a name of their own" reads this, never the label. Absent on other facets.
   * Added in pipeline d1-6; absent in older builds and the fixture.
   */
  cal_kind?: CalKind;
  /**
   * Works only: another work that prints the same maamarim (unified `vocab/work_relations.json`, relation
   * `same_maamarim`): `sid` the other work, `section` where in it (null: all of it). Neither work is a part of
   * the other (no `parent` joins them), so a site may show this work beside or under `sid`, never as a part of it.
   * Sefer HaMaamarim Melukat → the Rebbe's Sefer HaMaamarim (`work:sefer_hamaamarim_rebbe`). Added in the upstream-gaps round (row 22).
   */
  also_in?: { sid: Sid; relation: 'same_maamarim'; section: Sid | null };
}

/** `RecordingDetail.tanya_cycle`: unified `recordings.tanya_cycle` as is. */
export interface TanyaCycle {
  cycle: 'regular' | 'leap';
  /** Always `hm_category_title`: a `שנה מעוברת` / `Leap` or `שנה פשוטה` / `Regular` category title on the row's path. */
  method: 'hm_category_title';
  /** The category whose title said it. */
  hm_category_id: number;
}

/**
 * One Tanya unit a Tanya Yomi portion covers (unified `tanya_yomi.chapters`, `../unified/docs/tanya-yomi.md`).
 * `part`: `whole` (the portion is the whole unit: the chapter's classes are on the same text), `start`
 * (from the unit's start, ending inside it), `end` (from inside it to its end), `middle` (inside it):
 * anything but `whole` means the portion is a part of the chapter, and the chapter's classes a superset.
 */
export interface TanyaChapter {
  /** The chapter's section sid (`sec:tanya/likkutei_amarim:5`); null for the Approbation, which has no subject. */
  sid: Sid | null;
  /** hebcal's unit name: `LA 5`, `IK 27`, `LA, Compiler's Foreword`, `LA, Approbation`. */
  unit: string;
  part: TanyaPart;
}

export type TanyaPart = 'whole' | 'start' | 'middle' | 'end';

/** Data gaps (team 3), unified `recording_facts/`: see `RecordingDetail.part_no_method` and the fields after it. */
export type PartNoMethod = 'otzer_title_chelek' | 'otzer_parts_list' | 'hm_title' | 'title_chelek'
  // a chasidut row: a trailing '- n' that two or more of the speaker's titles share (../chasidut/scripts/archive_rules.py dash_runs)
  | 'title_dash_run'
  // a ytchassidus row: 'Part 2', 'Class Three', '#4', 'שיעור ב' (../ytchassidus/scripts/ingest_rules.py part_word)
  | 'title_part_word'
  // a yoelchazara row: '(1)', '(b)' in an episode's title; the place among the sides of one farbrengen's tapes
  | 'title_number' | 'tape_order';
export type ClassKind = 'summary' | 'supplement' | 'course_part';
export type FillMethod = 'section_parent' | 'piece_work' | 'piece_rows' | 'cluster' | 'title_work' | 'work_genre' | 'oz_subject_ideas' | 'title_parsha'
  // 2026-12-23: an HM chazara given the parsha and days of the episode the audio found it the same as (../yoelchazara/data/links)
  // or that HM's own file name gives, where no episode is the same recording
  | 'yoelchazara_match' | 'hm_file_name';
export type AudioStatus = 'dead' | 'dead_has_copy';
export interface Occasion {
  label: string;
  /** The one `cal` day sid the farbrengen was held on (method `cal`); null for `hm_event_label`. */
  cal: Sid | null;
  method: 'cal' | 'hm_event_label';
}
export interface Lesson {
  /** Shared by the two sides: `<first HM category>:<lesson>`. */
  key: string;
  /** The lesson number (`lesson_149`) or the part number of a `…_part_2a` file. */
  no: number;
  side: 'a' | 'b';
  method: 'hm_file_lesson_side' | 'hm_file_lead_side' | 'hm_file_part_side';
}

/** `RecordingDetail.tanya_portion`: unified `recordings.tanya_portion` as is. */
export interface TanyaPortion {
  /** The portion's `TanyaYomiPortion.tyid`. */
  tyid: number;
  /** In book order; two when the portion spans a chapter boundary. */
  chapters: TanyaChapter[];
}

/** From second `[0]` to second `[1]` the class says characters `[2]`..`[3]` of the paragraph's `text`. */
export type FollowRead = [s: number, e: number, c0: number, c1: number];

/** One stay of a class on a paragraph: `s` its first reading, `e` the end of its last. What follows until the next stay is explanation, or anything else. */
export interface FollowVisit { s: number; e: number; p: number; reads: FollowRead[] }

/**
 * `follow/<work>.<section>.json` (2026-12-23; without the text since 2026-12-24): a chapter or maamar of a printed text and
 * the classes that read from it. The text itself and the words they read are on the texts' Worker (`SiteConfig.texts`), at
 * `file`; pages load it from there. Built from `../texts/data/` (`src/follow.ts`) for the books and languages in
 * `config/follow.json`, only classes whose playing file is the one that was timed. No files when no language is open.
 */
export interface FollowChapter {
  /** `<work>:<section>`, as in ../texts/data. */
  sec: string;
  /** The book: a key of `texts` in ../texts/data/manifest.json (`tanya`, `torah_or`). */
  book: string;
  /** Its place in the book, from 0. */
  n: number;
  /** The subjects this is the text of: a chapter's `sec:`, a maamar's `piece:` sids. A biur may have none. */
  sids: Sid[];
  /** A maamar's title, and the parsha or part it is in. Null for a chapter of Tanya, which its subject names. */
  title_he: string | null;
  part: { he: string; en: string } | null;
  /** Path of its page on the mini-sites' host. Null when no site has one for it. A chapter with no class has no page either. */
  page: string | null;
  /** Path of its file on the texts' Worker (`TextChapter`). */
  file: string;
  /** The edition its text is from, as a reader is told of it, and that edition's terms. */
  edition: { en: string; he: string };
  copyright: string;
  license: string;
  /** Only on a text that was read from a scan of the edition and not taken from Sefaria: misreadings may be left, and a page says so. */
  scan?: true;
  /** How many paragraphs it has; they are numbered from 1. */
  paras: number;
  /**
   * Only in a text of verses with a commentary (Tehillim): the paragraph each verse is, from verse 1 on. The paragraphs after it, up to
   * the next, are the comments on it. Pages then name a line by its verse and not by its paragraph.
   */
  verses?: number[];
  classes: FollowPlace[];
}
/**
 * What a class does in a chapter (../texts/docs/follow-roles.md). `main`: it is on this chapter. `runs_on`: it is on the one before or after,
 * and goes on into this one or finishes it first. One that only refers to a chapter (`turns_to` in ../texts/data) is not a class on it, and
 * is not in its list (the owner, 2026-12-28).
 */
export type FollowRole = 'main' | 'runs_on';
export interface FollowPlace {
  /** The recording. */
  o: number;
  role: FollowRole;
  /** Unless `role` is `main`: the chapter the class is on (`sec`). */
  on?: string;
  visits: { s: number; e: number; p: number }[];
  /** From which second to which he stays in this chapter, without reading from another between. */
  stays: [number, number][];
  /** When it moves to another chapter, and which (`sec`); also to one that it only refers to. */
  away: [number, string][];
}

/** One file of the texts' Worker (apps/texts): a chapter or maamar, and the classes' places in this very text. */
export interface TextChapter {
  sec: string;
  title_he: string | null;
  text_id: string;
  credit: TextCredit;
  /**
   * `id`: the line's permanent id in the package. `breaks`: characters after which a line of print begins. `verse`: the verse it is, or is
   * on; `by`: whose comment on it this is, absent on the verse itself.
   */
  lines: { id: string; p: number; text: string; breaks?: number[]; verse?: number; by?: 'rashi' }[];
  /** `audio_url`: the file that was timed; the seconds are true of no other copy. Only sure places, only languages open in config/follow.json. */
  classes: { qid: string; lang: LangCode; audio_url: string; audio_sha256: string | null; visits: FollowVisit[] }[];
}
export interface TextCredit { source: string; edition: string; copyright: string; license: string }

/**
 * `calendar/tanya-yomi.json`: every Tanya Yomi portion of both cycles (unified `tanya_yomi/`, 744),
 * with its daily-Tanya recordings as ordinals, and each chapter's portions. A chapter page lists
 * `by_sid[sid]`'s portions (the daily classes inside the chapter); a day's portion is the luach's
 * `learning.tanya.portion.tyid`. Added in pipeline d1-10.
 */
export interface TanyaYomi {
  portions: TanyaYomiPortion[];
  /** Chapter sid → the `tyid`s of the portions that cover it, ascending (regular cycle first). */
  by_sid: Record<Sid, number[]>;
}

/** A class on a day's portion, and the seconds to hear it from and to: where it comes to the portion, and where it goes on to what follows it. */
export interface TanyaYomiClass { o: Ordinal; s: number; e: number }

export interface TanyaYomiPortion {
  /** 1000 × cycle number (1 regular, 2 leap) + `ord`; + 500 + `ord` of the 29th for a 29+30 portion. */
  tyid: number;
  cycle: 'regular' | 'leap';
  /** The day's place in its cycle, 1 = 19 Kislev (for a 29+30 portion, the 29th's). */
  ord: number;
  /** The day sid(s): one, or the 29th and 30th of Cheshvan or Kislev learned together in a 29-day month. Adar I is `cal:13`. */
  cal: Sid[];
  /** hebcal's reference (Sefaria numbering) of the paragraph the portion starts at: `LA 33:6`. */
  from: string;
  /** The next portion's start (exclusive); null on 18 Kislev, which runs to the end of Kuntres Acharon. */
  until: string | null;
  chapters: TanyaChapter[];
  /** The daily-Tanya recordings of the portion (both languages), ordinals ascending. */
  r: Ordinal[];
  /** For a Hebrew reader: a Hebrew class that reads the portion, since the daily series has none (`tanya-class.ts`). Absent when there is none. */
  he?: TanyaYomiClass;
  /** Other teachers' classes that read the portion, one for each teacher and language (`he` is one of them), Yiddish, Hebrew, then English. Absent when there are none. */
  classes?: TanyaYomiClass[];
}

/** `DailyReading.portion` (Tanya only): the day's Tanya Yomi portion in the data's terms. */
export interface LuachTanyaPortion {
  /**
   * The cycle that applies to the date: `leap` when the Hebrew year in which the current cycle began
   * (the last 19 Kislev on or before the date) is a leap year. Not the leap status of the date's own
   * year: 1 Tishrei – 18 Kislev belong to the cycle begun the year before.
   */
  cycle: 'regular' | 'leap';
  /** The Hebrew year in which the cycle began. */
  cycle_year: number;
  /** The portion's `TanyaYomiPortion.tyid`. */
  tyid: number;
  /** The day sid(s) under which the portion is filed in that cycle (recordings `cal`): the day's own, or on the 29th of a 29-day Cheshvan or Kislev the 29th and 30th. */
  cal: Sid[];
  /** As `TanyaYomiPortion.chapters`: the chapter sid(s) with `part`. */
  chapters: TanyaChapter[];
  /** The day's own daily-Tanya recordings (ordinals): `TanyaYomiPortion.r`. */
  r: Ordinal[];
  /** `TanyaYomiPortion.he` and `.classes`. */
  he?: TanyaYomiClass;
  classes?: TanyaYomiClass[];
}

/** `RecordingDetail.hm_event`: unified `recordings.hm_event` as is (`../unified/data/README.md`). */
export interface HmEvent {
  /** The category name: the leaf of the row's `התוועדות חסידים` path (else its first path), with its parent where `label_method` says. */
  label: string;
  /** `leaf` (the leaf title), `month_parent` (`<parent> · <month leaf>`), `parent_tail` (`<leaf> · <parent after ' - '>`). */
  label_method: 'leaf' | 'month_parent' | 'parent_tail';
  /** What `label` says beyond its Hebrew year and the row's dates (`מלוה מלכה`); null when nothing is left. Always a parse of `label`. */
  name: string | null;
  /** The leaf category the label was taken from. */
  hm_category_id: number;
  /** Only on Hayom Yom rows on a day of Adar (2026-12-22): the Adar of a regular year, or Adar II, as the HM category titles say; the calendar day is one for both. */
  adar?: 'regular' | 'second';
}

/** `Subject.cal_kind`. */
export type CalKind = 'month' | 'date' | 'named_date' | 'named';

// ---------------------------------------------------------------------------
// series.json
// ---------------------------------------------------------------------------

export interface SeriesLink {
  id: SeriesId;
  /** A = "the same series", B = "may be the same". */
  tier: 'A' | 'B';
  share: number;
  files_matched: number;
}

/** Folder columns of a teacher-archive series (`../gurari/data/catalog/series/`). */
export interface TeacherFolder {
  collection: string;
  folder_path: string;
  language: LangCode | null;
  book: string | null;
  series: string | null;
  part_min: number | null;
  part_max: number | null;
  missing_parts: number[];
  /**
   * The folder's course: its ancestor at depth 3 of the Drive tree (collection / book / run), so the
   * maamar folders of one run of classes share it (`../gurari/data/hemshech_maamarim.json` `folders`;
   * hemshech folders only). Added in pipeline d1-6; absent in older builds, the fixture and other folders.
   */
  course?: { path: string; name: string };
  /**
   * The folder name (`series`) without its leading sort number `N. ` (catalog `series_name`);
   * null when the folder has no name of its own. Added in pipeline d1-6; absent in older builds and the fixture.
   */
  series_name?: string | null;
  /** That sort number (`5. ביום השמיני תרס"ו` → 5), for ordering inside a collection; null when none. Added in pipeline d1-6; absent in older builds and the fixture. */
  series_no?: number | null;
  /** `folder_name` when `series_no` is set (read off the folder name by the catalog build), else null. Added in pipeline d1-6; absent in older builds and the fixture. */
  series_no_method?: 'folder_name' | null;
  /** `book` without a trailing Hebrew year: a maamar's opening words (`באתי לגני`), else the book itself. Added in pipeline d1-6; absent in older builds and the fixture. */
  book_dibur?: string | null;
  /** The year `book` ends in, as an integer (5711), and as written (`תשי"א`); null when it ends in none. Added in pipeline d1-6; absent in older builds and the fixture. */
  book_year?: number | null;
  book_year_he?: string | null;
  /** `book_name` when `book_year` is set (read off `book` by the catalog build), else null. Added in pipeline d1-6; absent in older builds and the fixture. */
  book_year_method?: 'book_name' | null;
  /** True when `series_name` already contains the book (quotes and spaces unified, ד"ה dropped); null with no book. Added in pipeline d1-6; absent in older builds and the fixture. */
  series_has_book?: boolean | null;
  /** True when `series_name` (ד"ה dropped) is the book itself; null with no book. Added in pipeline d1-6; absent in older builds and the fixture. */
  series_is_book?: boolean | null;
}

export interface SeriesSegment {
  /** HM category id. */
  id: number;
  label: string;
  seg: string | null;
}

/**
 * `hm_path`: the HM series category's title after its parent category's (unified `series.name`).
 * `otzer_work_lang`: the otzer group's work label and language (unified `series.name`).
 * `teacher_folder`: the folder's own and its parent folder's names, the last two levels of the teacher
 * catalog's `folder_path` (packages/data `teacherFolderName`; the catalog cannot be rebuilt here).
 * Team 4 (d1-12): `hm_path_work`: an HM `Series #n` under a teacher's category, named by the work (or
 * section, or piece) above the teacher (`תניא - לקוטי אמרים / Series #1`); `hm_shelf_speaker`: a shared
 * shelf's series of one speaker (`שיעורים מיוחדים / ר' אשר פרקש`); `otzer_subject_lang`: an otzer group of
 * classes with no work, by otzer's subject label and language (`פרשה ומועדים (אידיש)`). Row 24:
 * `hm_path_less_speaker`: a teacher's category under a work, section or piece, named by that parent alone
 * (`Tanya - Likutei Amarim`; the teacher is `speaker_id`).
 */
export type SeriesNameMethod = 'transcript' | 'hm_path' | 'otzer_work_lang' | 'teacher_folder' | 'hm_path_work' | 'hm_path_less_speaker' | 'hm_shelf_speaker' | 'otzer_subject_lang'
  // pipeline d1-15: a video.chasidut.net series, named by the site's category and subcategory (`תניא - ספר של בינונים / פרק יב`) or category
  | 'site_category_subcategory' | 'site_category'
  // a numbered run of titles ("גנזים באנגלית - 1" … "- 34") in a series the site made from a whole category (archive_rules.dash_runs)
  | 'title_numbered_run'
  // a ytchassidus series: the playlist's title (with the upload year where a playlist-speaker series ran past 400)
  | 'playlist_title' | 'playlist_title_upload_year'
  // the playlist's title less the words naming its teacher (ingest_rules.name_less_speaker, 2026-12-21)
  | 'playlist_title_less_speaker' | 'playlist_title_less_speaker_upload_year'
  // a yoelchazara series: 'חזרות מהתוועדויות הרבי, תשמ"ג', by the farbrengens' year
  | 'built'
  // a copied Drive's series: the folder's name less its teacher, the maamar the whole folder is, or a name given by hand
  | 'drive_folder' | 'piece_label' | 'folder_map'
  // a linked source's series (../linked/README.md)
  | 'source'
  // a run of videos whose titles state their place in it ("Maamar Zochor 1934 #5"): its name in fields_map.json `course` (2026-12-27)
  | 'title_map'
  // recordings of one subject put together by hand from their titles, where the channel has no playlist for them: <source>/data/by_hand.json (2026-12-31)
  | 'hand'
  // a copied source's series of videos (2026-12-26): its playlist's title less its teacher
  | 'playlist';

/**
 * How a series' members were gathered (unified `series.series_method`; team 4, d1-12):
 * `hm_series_label` (an HM `Series #n` category), `hm_speaker_work` (a teacher's category under a work),
 * `hm_class` (one HM class with no series that is a speaker's course: `unified/data/vocab/class_series.json`),
 * `hm_shelf` (one speaker's recordings on a shared shelf, by hand in that file), `otzer_group` (otzer classes
 * by speaker, work and language), `otzer_subject` (otzer classes with no work, by speaker, otzer subject and language).
 */
/** A series id a rule change retired (unified `series_retired.json`, row 26): `to` is the series its recordings are in now. */
export interface RetiredSeries {
  id: SeriesId;
  to: SeriesId;
  since: string;
  rule: string;
}

/** A speaker page address no build makes any more (unified `speakers_retired.json`, 2026-12-22): `path` was his page, `to` is the page of the speaker who has him now (`merged`) or his own under a new name (`renamed`). */
export interface RetiredSpeaker {
  id: SpeakerId;
  path: string;
  to: string;
  reason: 'merged' | 'renamed';
}

export type SeriesMethod = 'hm_series_label' | 'hm_speaker_work' | 'hm_class' | 'hm_shelf' | 'otzer_group' | 'otzer_subject';

/**
 * How `Series.r` is ordered when it comes from unified `placements.series_pos` (team 4, d1-12):
 * `parsha_class_part` (more than half the members carry a parsha: parsha in book order, then section,
 * then class, then part), `section_class_part` (by first section in book order, then class, then part),
 * `class_part` (class, then part). Classes in one place go by hemshech maamar, then first recording.
 */
export type SeriesOrderMethod = 'parsha_class_part' | 'section_class_part' | 'class_part';

/** `Series.shape` (chasidut series). */
export type SeriesShape = 'course' | 'section' | 'topic' | 'occasion' | 'recurring' | 'collection';

/**
 * How a series' span (`start_section`, `end_section`, `sections_covered`) was found (unified `span_method`):
 * `members`: from the `section` of its member recordings (those whose series is this one), keeping
 * only sections of the series' work and, per recording, the most specific; `scope`: no member carries a
 * section of the work, so the sections on the HM category path (`section_scope`).
 */
export type SeriesSpanMethod = 'members' | 'scope';

export interface Series {
  id: SeriesId;
  kind: 'series' | 'teacher_folder';
  src: Src;
  speaker_id: SpeakerId | null;
  work: Sid | null;
  /** The sections the series covers (unified `section_scope`); empty when it is not limited to sections. */
  section_scope: Sid[];
  /** The source label as is: an HM category path or an otzer synthetic label. */
  label: string;
  /** `label` split on ` / ` (HM, teacher folders) or ` | ` (otzer). For display; read the fields below for its structure. */
  label_parts: string[];
  /**
   * The series' language: the HM category's library or the otzer classes' language (unified
   * `lang`, mapped to a code); a teacher folder's `teacher.language`. Added in pipeline d1-5.
   */
  lang?: LangCode | null;
  /**
   * HM: the category path, root first, each category with its type (unified `path`; `seg` is
   * subject_sources `seg_type`: structural, rebbe, work, section, piece, speaker, series, …);
   * null for otzer series and teacher folders. Added in pipeline d1-5.
   */
  segments?: SeriesSegment[] | null;
  /** HM: the number and the words after it of the series' `Series #n` category (unified `series_no`, `series_note`). Added in pipeline d1-5. */
  series_no?: number | null;
  series_note?: string | null;
  /**
   * The series' short display name, the one every site shows for it (search, filters, lists, page
   * titles); `label` and `label_parts` are the full source text. HM: its own category's title after
   * its parent's (`ויאמר גו' מחר חדש - תשמ"ה / Series #2`, `Kuntres uMayon / Reb Leibel Altein`);
   * otzer: the work's label and the classes' language (`תניא (אידיש)`); teacher folder: its own
   * folder's name after its parent folder's (`Likutei Amarim / Perek 29`). null when there is none
   * (the teacher's root folder).
   * Added in pipeline d1-6; absent in older builds and the fixture.
   */
  name?: string | null;
  /** How `name` was made (`SeriesNameMethod`). Added in pipeline d1-6; absent in older builds and the fixture. */
  name_method?: SeriesNameMethod | null;
  /**
   * Where the series starts and ends in its work: the first and last section sid of its span in book
   * order (the order of `Subject.ord`: front matter such as הקדמה before chapter 1, then numbered sections
   * ascending), and how many distinct sections the span holds (unified `start_section`, `end_section`,
   * `sections_covered`). A series on Likkutei Amarim chapters 9–16: `sec:tanya/likkutei_amarim:9`,
   * `sec:tanya/likkutei_amarim:16`, 6. null when no member and no `section_scope` names a section of
   * its work (a series on a maamar, a work without sections) and for teacher folders.
   * Added in pipeline d1-9; absent in older builds and the fixture.
   */
  start_section?: Sid | null;
  end_section?: Sid | null;
  sections_covered?: number | null;
  /** `members` spans: the member recordings that carry a section of the work (of `count`); null otherwise. Added in pipeline d1-9; absent in older builds and the fixture. */
  span_recordings?: number | null;
  /** How the span was found (`SeriesSpanMethod`); null with no span. Added in pipeline d1-9; absent in older builds and the fixture. */
  span_method?: SeriesSpanMethod | null;
  /**
   * The series' rank among all HM and otzer series, 1 first (unified `series_ord`): by speaker (most
   * recordings in unified `recordings/` first, no speaker last), then `work` in book order, then
   * `start_section` in book order (no span first), then `series_no` (unnumbered last), then size
   * (largest first), then id. Sort by it to list series in reading order; the series of one speaker
   * (and of one speaker and work) are contiguous. null for teacher folders, which the unified build
   * does not read. Added in pipeline d1-9; absent in older builds and the fixture.
   */
  series_ord?: number | null;
  /** The rule `series_ord` follows: `speaker_work_span`; null for teacher folders. Added in pipeline d1-9; absent in older builds and the fixture. */
  series_ord_method?: 'speaker_work_span' | null;
  /** How the series' members were gathered (`SeriesMethod`); null for teacher folders. Added by team 4 (d1-12); absent in older builds and the fixture. */
  series_method?: SeriesMethod | null;
  /**
   * An HM copy of a course that no recording has as its series (HM files many maamarim twice, by
   * volume and by parsha): the series its recordings are in, and how it was found (`members_equal`: the
   * same recordings, `members_subset`: fewer). Absent on every other series (unified `mirror_of`,
   * `mirror_method`; row 26).
   */
  mirror_of?: SeriesId;
  mirror_method?: 'members_equal' | 'members_subset';
  /**
   * How `r` is ordered when it follows unified `placements.series_pos` (`SeriesOrderMethod`): section (or
   * parsha), then class, then part, so the parts of one class are never interleaved with another's. null
   * for teacher folders and builds before it (then `order` says how the data build sorted). Added by team 4 (d1-12).
   */
  order_method?: SeriesOrderMethod | null;
  hm_category_id: number | null;
  /** Classes in the series (unified `units`); null for teacher folders. */
  units: number | null;
  /** Rows in the series. */
  count: number;
  hours: number;
  /** Ordered members, by the rule in `order` (`part_no`, then id, in builds before d1-3). */
  r: Ordinal[];
  /**
   * How `r` is ordered (pipeline d1-3; otzer series too from d1-4). `section`: an HM or otzer series whose members mostly carry a
   * section — by section in book order (front matter such as הקדמה first, then numbered sections
   * ascending; a row on several sections goes under its first, after the rows on that section
   * alone), then `part_no` (the part within the chapter), then id. `part`: `part_no`, then id
   * (teacher folders, and HM and otzer series not on sections).
   */
  order?: 'section' | 'part';
  /**
   * What a chasidut series is (2026-12-17, ../chasidut archive_map.json, series replan item 1): `course` (one run
   * through a text), `section` (one chapter, parsha or siman across passes), `topic`, `occasion`, `recurring` (one
   * text taught again each year), `collection`. `shape_method`: `category_map` (its category's) or `subcategory_map`
   * (a subcategory override). Absent on hm, otzer and teacher series, where every `kind` `series` is a course.
   */
  shape?: SeriesShape | null;
  shape_method?: 'category_map' | 'subcategory_map' | 'playlist_map' | 'playlist_rule' | 'source' | 'folder_subjects' | null;
  /** Matched series on the other site (`../unified/data/series_links/`). */
  links: SeriesLink[];
  /** `/series/<id>`, or `/teachers/<gurari|baras|mgourarie>/<k>`. */
  path: string;
  teacher: TeacherFolder | null;
}

// ---------------------------------------------------------------------------
// pieces.json
// ---------------------------------------------------------------------------

export interface Piece {
  sid: Sid;
  i: SubjectIndex;
  label_he: string | null;
  /** The rebbe or work the piece belongs to (its `parent_sid`), or null. */
  owner: Sid | null;
  /** Hebrew year from the sid, or null when the sid has 0. */
  year: number | null;
  /** Canonical recordings of it, in ordinal order. */
  r: Ordinal[];
  /** Distinct speakers of those, ascending. */
  speakers: SpeakerId[];
  /** What the piece is (`PieceKind`). Only `maamar` pieces belong on a maamarim list. Added in pipeline d1-3. */
  kind?: PieceKind;
  /**
   * The label already spells `year` (unified subjects `label_year`), so a year mark beside it would
   * repeat it. null when the piece has no year; absent on a piece only a teacher file names. Added in
   * pipeline d1-6; absent in older builds and the fixture.
   */
  label_year?: boolean | null;
  /**
   * The maamar's text online (unified pieces `ext_url`: chabad.org preferred, then chabadlibrary), and which
   * site it is on, for a "read the maamar" link. Present only when the data has one. Added in pipeline d1-7.
   */
  ext_url?: string;
  ext_src?: 'chabadorg' | 'chabadlibrary';
  /**
   * How the piece's work (its `owner` when that is a work) was decided (unified pieces `work_method`): `sid`
   * (the sid names it), `recordings` (inferred from its recordings: a page says so), or an external list's
   * method. Present only when the piece has a work. Added in pipeline d1-7.
   */
  work_method?: string;
  /**
   * The section the piece sits in (unified pieces `section`), and how: `parent` (its subject's parent is that
   * section) or `recordings` (the section most of its recordings carry). Present only when the data has one.
   * Added in the upstream-gaps round (row 22).
   */
  section?: Sid;
  section_method?: 'parent' | 'recordings';
  /**
   * Its place among its siblings (unified pieces `ord`, the same order as its `Subject.ord`), and the sort key
   * (`ord_method`: `occasion`, `ext_ord`, `label` …). Present where unified gives one. Added in the upstream-gaps round.
   */
  ord?: number;
  ord_method?: string;
}

/**
 * `maamar`: a maamar (or other discourse) with an owner rebbe or work.
 * `sicha`: a sicha filed under Likkutei Sichos.
 * `category`: an HM leaf-category name parsed as a piece (`piece:none:…`, no owner): sicha topics,
 * niggun albums, farbrengen dates, stories.
 * `label`: a mis-parsed label: a speaker's series name (`ר' יואל כהן - Series #1`) or a range of
 * chapters (`כמה פרקים`, `תניא פרקים א-יז`).
 */
export type PieceKind = 'maamar' | 'sicha' | 'category' | 'label';

// ---------------------------------------------------------------------------
// clusters.json
// ---------------------------------------------------------------------------

export interface Cluster {
  id: ClusterId;
  kind: ClusterKind;
  members: RecordingId[];
  canonical: RecordingId;
  authors_differ: boolean;
  langs_differ: boolean;
  /**
   * Data gap 10: true when the cluster joins an HM recording to two or more otzer files of one
   * class that are its parts cut apart (unified cluster `method` has `part_sum`): those members are
   * pieces of the canonical recording, not whole copies. Absent otherwise.
   */
  parts?: true;
  /**
   * Why a chasidut item or a channel video is the canonical row (2026-12-22): `event_audio_longer`, it holds the whole of
   * every other member and more (its archive_ids `main_method`; owner's rule: the longer version is the main one). Absent
   * otherwise: the archive's recording is canonical.
   */
  canonical_method?: 'event_audio_longer';
}

// ---------------------------------------------------------------------------
// units.json
// ---------------------------------------------------------------------------

/** `transcript` (2026-12-24): every part reads another maamar than the source's title names. */
export type TitleMethod = 'transcript' | 'source' | 'parts_prefix' | 'part1_marker' | 'chelek_stem' | 'speaker_parent';

export interface Unit {
  uid: UnitId;
  src: 'hm' | 'otzer';
  /** otzer `display_title`, or the HM category title; see `title_method`. */
  title: string;
  /**
   * Where `title` comes from. `source`: the source's class title as it is. `parts_prefix`: the
   * source title was its part 1's title ("… - חלק א'"), so the build took what every part's
   * title shares, less the part marker. `part1_marker`: the parts share less than that, so only
   * the title's explicit part-1 marker was dropped (unified `classes`, `../unified/scripts/class_titles.py`; docs/data-layer.md "Class titles").
   * Added in pipeline d1-5; absent in older builds and the fixture.
   */
  title_method?: TitleMethod;
  speaker_id: SpeakerId | null;
  /** Members in class order. */
  r: Ordinal[];
  hours: number;
  /** otzer class PDF. */
  pdf: string | null;
  courtesy: string | null;
  courtesy_url: string | null;
  /** The tier-A matched class on the other site (`../unified/data/class_matches/`). */
  match: UnitId | null;
  /** `/c/<uid>`. */
  path: string;
  /**
   * How the class was formed (unified `classes.class_method`): `otzer_parts` (an otzer shiur's parts list),
   * `chelek_run` (single-part otzer shiurim of one speaker whose titles share a stem and end in `חלק <n>`,
   * joined: `title_method` `chelek_stem`), `hm_category`. Added by team 4 (d1-12); absent in older builds and the fixture.
   */
  class_method?: 'otzer_parts' | 'chelek_run' | 'hm_category';
  /** The members' language (unified `classes.lang`, method `members_all` or `members_most`). Added by team 4 (d1-12). */
  l?: LangCode | null;
  /** The most specific work every member (`members_all`) or most members (`members_most`) carry (unified `classes.work`, `work_method`). Added by team 4 (d1-12). */
  work?: Sid | null;
  work_method?: 'members_all' | 'members_most' | null;
  /** The piece more than half the members carry (unified `classes.piece_sid`). Added by team 4 (d1-12). */
  piece_sid?: Sid | null;
  /** Recordings whose primary class this is (`UnitRef.primary`). Added by team 4 (d1-12). */
  primary_parts?: number;
  /**
   * A run of a maamar the speaker taught more than once in this source (unified `classes.run_no`, `runs`,
   * `run_method`: `series_no` (HM Series #1/#2), `title_marker` (otzer `מסלול אחרת`), `uid_order`). null with
   * one run, and on an introduction to the maamar (unified `run_method` `introduction`, data gap 23: it is not
   * a run, and the other classes are numbered without it). Added by team 4 (d1-12).
   */
  run?: { no: number; of: number; method: 'series_no' | 'title_marker' | 'uid_order' } | null;
}

// ---------------------------------------------------------------------------
// courses.json (team 4, d1-12)
// ---------------------------------------------------------------------------

/** One speaker's course (unified `courses/`, `unified/scripts/courses.py`): what he taught, in `ord` order. */
export interface Course {
  /** unified `courses.key`. */
  id: number;
  speaker_id: SpeakerId;
  /** `class`, `piece`, `section`, `work_year`, `series`, `unit` or `stem` (the rule that keyed it); `event` (a farbrengen,
   * chasidut and channel rows); `series_section`, `series_work` (2026-12-22, channel rows: a playlist on one section or
   * one sefer, ../ytchassidus archive_ids `course_method`); `pass` (2026-12-17): one
   * pass of a speaker through a work in one year (chasidut archive_ids `pass_*`), `id` its `pass_course`, `key` `pass:<pass key>`,
   * `r` in pass order (`pass.pos`), `cycle` the speaker × work key its passes share. A row with a pass has the pass as its
   * `RecordingDetail.course` (`method` `pass`). */
  method: string;
  name: string | null;
  /** The top work the course sits under; null when none. */
  work: Sid | null;
  /** The course's rows (canonical and not), ordinals, in ordinal order. */
  r: Ordinal[];
  /** Part numbers from 1 to the highest that no canonical member carries (method `part_numbers`); null with no numbers. */
  missing_parts: number[] | null;
  /** Rank of the course among all courses (unified `course_ord`, method `speaker_work_place`). */
  ord: number;
  /** unified `courses.course_key`: the rule's key (an opaque string to compare, never to parse). Added in the upstream-gaps round (row 21). */
  key?: string;
  /**
   * The subject the course is keyed on (unified `courses.subject`): the piece (`method` `piece`), the section
   * (`section`) or the deepest work (`work_year`); null for the other rules. Added in the upstream-gaps round.
   */
  subject?: Sid | null;
  /** A `work_year` course's year sid (`year:5749`); null otherwise. Added in the upstream-gaps round. */
  year?: Sid | null;
  /**
   * An English name, where the data has an English label for what the course is keyed on (unified
   * `courses.name_en`), and how (`name_en_method`): `subject_label` (the piece's or section's `label_en`),
   * `work_year_label` (the work's `label_en` and the year's). null otherwise; `name` is never translated.
   * Added in the upstream-gaps round.
   */
  name_en?: string | null;
  name_en_method?: 'subject_label' | 'work_year_label' | null;
  /** A `pass` course's cycle (`PassFields.cycle`). */
  cycle?: string;
}

// ---------------------------------------------------------------------------
// sources/hm-categories.json, sources/otzer-terms.json
// ---------------------------------------------------------------------------

export interface HmCategory {
  id: number;
  title: string;
  parent: number | null;
  /** HM library: `en` (English Library) or `yi`. */
  lang: 'en' | 'yi' | null;
  /** HM `series_id` of the category, when it is a series. */
  series_id: number | null;
  /**
   * The script of `title` (unified `subject_sources.label_script`): `hebr` with a Hebrew letter,
   * else `latn`; absent when it has neither. Not the library: 17 Yiddish-library albums have
   * English titles. Added in pipeline d1-6; absent in older builds and the fixture.
   */
  script?: 'hebr' | 'latn';
  /**
   * The number `title` starts with (`9 - Making Chassidim` → 9; unified `subject_sources.label_no`):
   * the publisher's order of sibling categories, which HM serves nowhere else. Present only when
   * the title has one. Added in pipeline d1-6; absent in older builds and the fixture.
   */
  no?: number;
}

export interface OtzerTerm {
  id: number;
  title: string;
  parent: number | null;
  taxonomy: 'oz_litwork' | 'oz_topic' | 'oz_presenter' | 'oz_lang';
}

// ---------------------------------------------------------------------------
// search/entities.json
// ---------------------------------------------------------------------------

interface EntityBase {
  he: string | null;
  en: string | null;
  /** Every label and alias in both languages through `@tlt/data-client`'s `normalize`, deduplicated. */
  n: string[];
  /** Archive path. */
  path: string;
  /** Recordings (canonical). */
  r: number;
}

export interface SpeakerEntity extends EntityBase {
  k: 'speaker';
  id: SpeakerId;
}

export interface SubjectEntity extends EntityBase {
  k: 'subject';
  id: SubjectIndex;
  facet: Facet;
}

export interface SeriesEntity extends EntityBase {
  k: 'series';
  id: SeriesId;
}

export type SearchEntity = SpeakerEntity | SubjectEntity | SeriesEntity;

// ---------------------------------------------------------------------------
// calendar/luach.json, calendar/counts.json
// ---------------------------------------------------------------------------

export interface LuachDay {
  /** Civil date, `YYYY-MM-DD`. */
  d: string;
  /** Hebrew year (the day's date, sunset ignored). */
  hy: number;
  /** `cal:<MM>-<DD>` (Tishrei = 01, Adar and Adar II = 06, Adar I = 13). */
  cal: Sid;
  /** The Hebrew date for display, from `@hebcal/core`: `כ״ט כסלו תשפ״ז`, `29 Kislev 5787`. */
  hd: Bilingual;
  /**
   * The day and month of `hd` without the year (`כ״ט כסלו`, `29 Kislev`), and the month alone
   * (`כסלו`, `Kislev`), from the same `@hebcal/core` date: read these, never split `hd`.
   * Added in pipeline d1-5; absent in older builds and the fixture.
   */
  dm?: Bilingual;
  month?: Bilingual;
  /** Parsha sids of the coming Shabbos, diaspora schedule (two for a double parsha; empty on a yom tov Shabbos). */
  parsha: Sid[];
  /** The same, Israel schedule. */
  parsha_il: Sid[];
  /** Named days with no fixed date that fall on this date (`cal:shabbos_shuva`). */
  named: Sid[];
  /** The day's portions of the daily learning cycles, from `@hebcal/learning`. */
  learning: DailyLearning;
  /**
   * Every named day `@hebcal/core` gives for this date (`HebrewCalendar.getHolidaysOnDate`, both
   * schedules), in its order: holidays and their eves, Rosh Chodesh, Chanukah days, fasts, special
   * Shabbosos, modern days. 30 Kislev has Rosh Chodesh Teves and Chanukah day 6. Added in
   * pipeline d1-3; absent in older builds and the fixture.
   */
  events?: LuachEvent[];
}

export interface LuachEvent {
  /** hebcal's `getDesc()`: stable English name, also the English display (`Chanukah: 7 Candles`, `Rosh Chodesh Tevet`). */
  desc: string;
  /** hebcal's Hebrew `render('he')`, nikud stripped: `חנוכה: ז׳ נרות`. */
  he: string;
  /** hebcal's categories joined with `/`: `holiday/major`, `holiday/minor`, `roshchodesh`, `holiday/fast`, `holiday/modern`, `holiday/shabbat` … */
  cat: string;
  /** True for a yom tov (hebcal `CHAG`: work forbidden) in the schedule(s) the event applies to. */
  chag: boolean;
  /** True for an eve (hebcal `EREV`: the event begins that evening, as `Erev Pesach`, `Chanukah: 1 Candle`). */
  erev: boolean;
  /** Chanukah: the day of Chanukah (1–8) the date is; else null. */
  day: number | null;
  /** `diaspora` or `israel` when the event is on this date in one schedule only; null for both. */
  only: 'diaspora' | 'israel' | null;
  /** The archive's `cal:` named-day sid for the event (`cal:rosh_chodesh`, `cal:parshas_zachor`), or null. */
  sid: Sid | null;
  /**
   * The event's name without the year, from hebcal's objects, not its strings: a
   * `RoshHashanaEvent` (the one event hebcal renders with its year, `Rosh Hashana 5787`) is its
   * `basename()` and that name's Hebrew (`Rosh Hashana`, `ראש השנה`); every other event is `desc`
   * and `he`. Added in pipeline d1-6; absent in older builds and the fixture.
   */
  name?: Bilingual;
  /**
   * hebcal's `basename()`: the holiday the event is a day of (`Chanukah` for every Chanukah day
   * and its eve, `Pesach` for `Erev Pesach` … `Pesach VIII`, `Rosh Hashana` for both days).
   * Added in pipeline d1-6; absent in older builds and the fixture.
   */
  base?: string;
  /**
   * The names of hebcal's `flags` set on the event (`getFlags()`), in hebcal's bit order:
   * `CHAG`, `EREV`, `CHANUKAH_CANDLES`, `MINOR_HOLIDAY`, `MODERN_HOLIDAY`, `YOM_KIPPUR_KATAN`,
   * `BEHAB`, `ROSH_CHODESH` … For an event in both schedules, the diaspora event's flags. A site
   * tests these, never `desc`. Added in pipeline d1-6; absent in older builds and the fixture.
   */
  kinds?: string[];
}

/**
 * Daily cycles per date. `rambam1` and `rambam3` are the one- and three-chapter Rambam
 * cycles (`DailyLearning.lookup('rambam1' | 'rambam3', hd)`); `tanya` is Tanya Yomi, the
 * Chabad yearly cycle from 19 Kislev (`'tanyaYomi'`), giving where the day's portion begins.
 * Hayom Yom has no cycle in `@hebcal/learning`: its entry is the Hebrew date itself (`cal`).
 */
export interface DailyLearning {
  rambam1: DailyReading | null;
  rambam3: DailyReading | null;
  tanya: DailyReading | null;
}

export interface DailyReading {
  /** `@hebcal/learning`'s `render('he')` (nikud stripped) and `render('en')`: `הלכות שחיטה פרק יג`, `Ritual Slaughter 13`. */
  label: Bilingual;
  /**
   * Rambam only: each halachos the portion covers, with its Hebrew name (`הלכות שחיטה`), Hebcal's
   * English (`Ritual Slaughter`), the chapters, and a Hebrew label with gematria chapters
   * (`הלכות נחלות פרק ו–ח`). Show `he` in both interface languages. Added in pipeline d1-3.
   */
  halachos?: RambamPortion[];
  /**
   * The archive's section sids the portion covers, in order (`sec:rambam/…:13`,
   * `sec:tanya/likkutei_amarim:4`); empty when the reading maps to no subject in `subjects.json`.
   * Tanya since d1-10: every chapter of `portion.chapters` that has a sid (before, only the chapter
   * the portion starts in).
   */
  sids: Sid[];
  /**
   * Tanya only: hebcal's brief rendering, the portion without the cycle's name
   * (`renderBrief`: `Likkutei Amarim 33`, where `label` is `Tanya: Likkutei Amarim 33`).
   * Added in pipeline d1-6; absent in older builds and the fixture.
   */
  brief?: Bilingual;
  /**
   * Tanya only: the portion in the data's terms (cycle, `tyid`, chapters with `part`, the day's
   * recordings), from unified `tanya_yomi/`. A site lists (a) the day's portion classes from `r` and
   * (b) the whole-chapter classes from each `chapters[].sid`'s subject. Added in pipeline d1-10;
   * absent in older builds and the fixture, and on a day the schedule data does not cover.
   */
  portion?: LuachTanyaPortion;
}

export interface RambamPortion {
  /** The halachos' Hebrew name as hebcal gives it, nikud stripped: `הלכות שחיטה` (a few portions are not halachos, such as the introduction). */
  he: string;
  /** Hebcal's English name: `Ritual Slaughter`. */
  en: string;
  /** Chapters of the portion, ascending (empty when hebcal gives none). */
  chapters: number[];
  /** Hebrew display: `הלכות נחלות פרק ו–ח`, `הלכות שחיטה פרק יג`. */
  label_he: string;
}

export interface Luach {
  /** First and last civil date, inclusive; consecutive days, three years from the build's start date. */
  from: string;
  to: string;
  days: LuachDay[];
}

export interface CalRoleCounts {
  occasion: number;
  delivered: number;
  both: number;
}

/** Canonical recordings per `cal` sid by role, and per parsha sid. */
export interface CalendarCounts {
  cal: Record<Sid, CalRoleCounts>;
  parsha: Record<Sid, number>;
  /**
   * Per `cal` sid (days, months, named days), the ordinals of every row (copies included) by
   * role, so a view can split any filtered list into "about the day" (role `occasion` or `both`)
   * and "said on the day" (`delivered` or `both`) without fetching detail rows. Rows tagged with
   * the sid that are in neither list have role `occasion`. Ascending. Added in pipeline d1-3.
   */
  roles?: Record<Sid, CalRoleRows>;
  /**
   * Per `cal` sid, headline counts by role over counted rows (`Totals` rule: canonical, no
   * teacher duplicates): `about` = occasion + both, `said` = delivered + both. Added in pipeline d1-3.
   */
  by_role?: Record<Sid, { about: number; said: number }>;
}

export interface CalRoleRows {
  /** Rows with role `delivered`. */
  delivered: Ordinal[];
  /** Rows with role `both`. */
  both: Ordinal[];
}

// ---------------------------------------------------------------------------
// slices/
// ---------------------------------------------------------------------------

/** `slices/speaker/<speaker_id>.json` (and `.<p>.json` parts, see `speakerSlicePath`), for each speaker with at least 20 recordings. */
export interface SpeakerSlice {
  speaker_id: SpeakerId;
  /** This part's number, from 1. */
  part: number;
  /** Number of parts (1 when the slice has at most `SLICE_PART_ROWS` rows). */
  parts: number;
  /** This part's rows, in ordinal order. */
  rows: RecordingDetail[];
}

/** `slices/work/<slug>.json` (and `.<p>.json` parts, see `workSlicePath`), for each top-level work (a `work:` sid with no `/`). */
export interface WorkSlice {
  sid: Sid;
  slug: string;
  /** This part's number, from 1 (paging as `SpeakerSlice`; `workSlicePath`). */
  part: number;
  parts: number;
  /** The work and every subject under it (parent chain), ascending. */
  subjects: SubjectIndex[];
  /** Rows carrying the work or any part of it, in ordinal order (this part's share). `subjects` is repeated in every part. */
  rows: RecordingDetail[];
}

// ---------------------------------------------------------------------------
// The mini-site registry: dist/mini/sites.json
// ---------------------------------------------------------------------------

/** The groups of the collection's index (docs/concept-minisites.md): `rebbe` is the Rebbe's own voice, `voices` one teacher each. */
export type MiniGroup = 'daily' | 'calendar' | 'sefarim' | 'rebbe' | 'voices' | 'table' | 'start';

export type WaTheme = 'default' | 'awesome' | 'shoelace';
export type WaPalette = 'default' | 'bright' | 'shoelace';
export type WaHue = 'red' | 'orange' | 'yellow' | 'green' | 'cyan' | 'blue' | 'indigo' | 'purple' | 'pink' | 'gray';
export type ColorScheme = 'light' | 'dark';

/** The ~1 KB token subset a card is drawn in. The landing page applies `wa` as classes and `vars` as inline custom properties on the card element. */
export interface CardTokens {
  wa: {
    theme: WaTheme;
    palette: WaPalette;
    brand: WaHue;
    scheme: ColorScheme;
  };
  /** Custom properties: brand colours, surface, text and heading font (`--wa-…` or `--ms-…`). */
  vars: Record<`--${string}`, string>;
}

export interface RegistryEntry {
  slug: string;
  name: Bilingual;
  /** The name on the landing page's directory pills: site.json `short_name`, or `name` when the site sets none. */
  short_name: Bilingual;
  /** Other spellings the landing page's filter also matches (site.json `aka`), e.g. "זליגסון" beside "זעליגסאן". */
  aka?: string[];
  /** At most 90 characters each. */
  tagline: Bilingual;
  group: MiniGroup;
  /** Canonical recordings in the site's selection. */
  recordings: number;
  hours: number;
  card: CardTokens;
  /** Rank on the landing page (1 first), or null. */
  featured: number | null;
  /** The landing page's calendar slot. */
  rotate?: { when: 'before_yom_tov' | 'otherwise' };
  /** Interface languages the site offers; chrome defaults to English everywhere (owner decision #9). */
  ui_langs: UiLang[];
  /**
   * The site's pages dedicated to one speaker, so the archive's speaker page can link to each
   * (`minisites/build/generate.ts` `speakerPages`): the site's home when the site is one voice (`group`
   * `voices` or `rebbe`) and one speaker holds more than half of its selected rows, and every page a module marks as one speaker's (a route
   * variable `:speaker` holding a speaker id, or `PageSpec.speaker`: a rambam or tanya teacher, a
   * hemshechim course), first pages only, the shallowest per speaker. Sorted by speaker, then path.
   * Absent in registries written before data-gaps team 1.
   */
  speaker_pages?: SpeakerPage[];
}

/** One `RegistryEntry.speaker_pages` entry. */
export interface SpeakerPage {
  speaker: SpeakerId;
  /** Collection path, the site's slug first: `/rambam/teachers/99/`. */
  path: string;
  /** The page's title (for the site's home, the site's name). */
  title: Bilingual;
}

export interface Registry {
  schema: typeof SCHEMA_VERSION;
  /** `manifest.build` of the data the collection was built from. */
  build: string;
  sites: RegistryEntry[];
}

// ---------------------------------------------------------------------------
// config/audio-policy.json, config/site.json
// ---------------------------------------------------------------------------

export interface AudioSourcePolicy {
  mode: AudioMode;
  download: boolean;
  /** Link template for `link` mode. HM: `{lang}` and `{hm_item_id}` are filled in. */
  link?: string;
}

export interface AudioPolicy {
  sources: Record<AudioSource, AudioSourcePolicy>;
  /** Order in which a tier-A cluster's files are tried for `play`. */
  prefer: AudioSource[];
  /** Rewrites a URL prefix everywhere (for a later R2 mirror of a source). */
  rewrite?: { from: string; to: string }[];
}

export type SiteKey = 'home' | 'archive' | 'explore' | 'mini';

export interface SiteEntry {
  /** Worker name in `wrangler.jsonc`. */
  worker: string;
  /** Hostname, no scheme. */
  host: string;
  /** Extra hostnames routed to the same Worker (none today). */
  aliases: string[];
  name: Bilingual;
}

export interface SiteConfig {
  /** True while the hostnames are placeholders; the owner accepted stack.md's proposal on 2026-12-10 (docs/owner-decisions.md). */
  placeholder: boolean;
  sites: Record<SiteKey, SiteEntry>;
  /** The Worker with the printed texts and the classes' places in them (apps/texts): JSON files that pages load, no pages of its own. */
  texts: Pick<SiteEntry, 'worker' | 'host' | 'aliases'>;
  /** The Worker with the data the phone app downloads (packages/app-data). */
  app_data: Pick<SiteEntry, 'worker' | 'host' | 'aliases'>;
  /** The Worker that searches the class notes by meaning and writes answers (apps/search). Absent: the sites search by words alone. */
  search?: Pick<SiteEntry, 'worker' | 'host' | 'aliases'>;
  /** The shared sign-in (yringler/torahlearningtools `apps/accounts`): `/sign-in?to=<address>` comes back to the address. */
  accounts_host?: string;
  /** Where the MCP server is (apps/search, `/mcp`), which the home page tells people to connect. */
  mcp_host: string;
  /** The owner's R2 bucket host serving gurari and baras audio. */
  audio_host: string;
  /** Where "Something wrong?" on a machine-made text goes, `{id}` = the recording; null: the link is left out. */
  report_url?: string | null;
  /**
   * The page that says what the sites cost and how to help pay; null while it takes no payments, and nothing links to it.
   * Never shown inside our store apps: Google and Apple let only registered nonprofits take donations there.
   */
  support_url?: string | null;
  ui: UiLanguagePolicy;
}

/**
 * Interface language, the same on all four sites (docs/owner-decisions.md #9): one URL per
 * page carrying both chrome string sets; `html[data-ui="he"]` with `dir="rtl"` `lang="he"`
 * selects Hebrew. The choice comes from `?<query_param>=he|en`, then the cookie, then `default`.
 * There are no `/he/` path variants.
 */
export interface UiLanguagePolicy {
  default: 'en';
  available: UiLang[];
  query_param: string;
  cookie: { name: string; domain: string; max_age_days: number };
}

// ---------------------------------------------------------------------------
// Class notes: dist/notes/v1/ (packages/data/src/notes.ts, docs/transcript-features.md)
// ---------------------------------------------------------------------------

/** One text in the two interface languages, [English, Hebrew]. A side is null while that language is not approved. */
export type TextPair = readonly [en: string | null, he: string | null];

/** `outline[].kind` of `../annotations/docs/format.md`. */
export type SectionKind = 'intro' | 'dedication' | 'logistics' | 'reading' | 'explanation' | 'discussion' | 'story' | 'questions' | 'recap'
  | 'sicha' | 'maamar' | 'niggun' | 'lchaim' | 'unclear';
/** `moments[].kind` of the same. */
export type MomentKind = 'story' | 'mashal' | 'example' | 'question' | 'definition' | 'vort' | 'custom' | 'practical' | 'textual_note';

/** A stretch of the outline. Times are whole or tenth seconds of the recording's own file. */
export interface NoteSection {
  s: number;
  e: number;
  kind: SectionKind;
  title: TextPair;
  /** Null when only the title may be shown. */
  gist: TextPair | null;
}

export interface NoteMoment {
  s: number;
  e: number;
  kind: MomentKind;
  title: TextPair;
  gist: TextPair | null;
  /** The lesson as the speaker drew it, or what a mashal stands for. */
  teaches: TextPair | null;
  /** Of a question. */
  answer: TextPair | null;
  /** Of a story: how fully it is told, and how the teller knows it. */
  extent: 'full' | 'brief' | 'alluded' | null;
  basis: 'was_there' | 'heard_from' | 'read' | 'not_said' | null;
  /** Makes sense outside its class: only these go in lists beyond the recording's own page. */
  alone: boolean;
  /** The speaker says he is not sure. */
  hedged: boolean;
}

/** 1 to 3. */
export type Rating = 1 | 2 | 3;

/**
 * How hard a class is to follow (`../annotations/docs/format.md` section 2b). For choosing and ordering among classes that
 * fit a question or a topic; they say nothing about whether one fits. Never add them into one score, and never average or
 * compare them by teacher.
 */
export interface NoteRatings {
  /** What a listener must already know: 3 is the most. */
  background: Rating;
  /** How much is held in mind at once: 3 is the most. */
  complexity: Rating;
  /** How much rests on sefiros, worlds, tzimtzum and the like: 3 is the most. */
  kabbalah: Rating;
  /** How far terms and quotes are opened up: 3 is nearly all, so here 3 is the easiest. */
  explained: Rating;
  /** `transcript`: given by the reader of the whole class. `notes`: given later from the notes alone, so rougher. */
  from: 'transcript' | 'notes';
}

/** `dist/notes/v1/ratings.json`: every recording that has ratings, in one file, for choosing among many. */
export interface NotesRatings {
  build: string;
  ratings: Record<RecordingId, NoteRatings>;
}

/** `dist/notes/v1/<id>.json`. */
export interface RecordingNotes {
  id: RecordingId;
  /** The language spoken, as transcribed. */
  lang: LangCode;
  /** The interface languages that may be shown. */
  langs: UiLang[];
  /** Times and kinds only: the Rebbe's own voice. */
  map: boolean;
  /** The transcript is poor: the notice says so. */
  rough: boolean;
  /** The day the transcript was read, `YYYY-MM-DD`; null when a linked source doesn't say. */
  made: string | null;
  /** Where each class starts, when the recording holds more than one. */
  sessions: number[];
  title: TextPair | null;
  line: TextPair | null;
  summary: TextPair | null;
  /** Absent when nobody has rated it. */
  ratings?: NoteRatings;
  questions: { s: number; q: TextPair }[];
  outline: NoteSection[];
  moments: NoteMoment[];
}

// ---------------------------------------------------------------------------
// guides.json: study guides (packages/data/src/guides.ts, ../../annotations/docs/guides.md)
// ---------------------------------------------------------------------------

/** Published study guides (`Guide[]`); not in `DATA_FILES`: only the site builds read it. Absent in older builds and the fixture. */
export const GUIDES_FILE = 'guides.json';

/** Play `s` to `e` and stop there. `unclear`: the transcript lost the words; the page says so and offers the clip. */
export interface GuideClip { id: RecordingId; s: number; e: number; role: 'main' | 'again' | 'unclear' }

export interface GuideBlock {
  key: string;
  /** `text`: the text itself with the teacher's translation, in `phrases`; its `text` is null. */
  kind: 'explanation' | 'question' | 'mashal' | 'story' | 'practice' | 'aside' | 'text';
  title: TextPair | null;
  question: TextPair | null;
  /** Null when the whole thought is lost: then a clip has the role `unclear`. May hold `*italics*`. */
  text: TextPair | null;
  source: TextPair | null;
  audio: GuideClip[];
  /** Of a `text`: its phrases in order, each with the words he puts it in; null where he reads it and goes on. */
  phrases?: { he: string; tr: string | null }[];
}

export interface GuideSection {
  key: string;
  /** False: a stretch of the class away from the text. */
  on_text: boolean;
  title: TextPair;
  summary: TextPair | null;
  /** What the text itself says; null away from it. */
  in_maamar: TextPair | null;
  /** The first printed words the section explains. */
  opening: string | null;
  /** Null when no class on it was recorded. */
  starts: { id: RecordingId; s: number } | null;
  blocks: GuideBlock[];
}

export interface GuideTerm { key: string; term: TextPair; gloss: TextPair }

export interface GuideChapter {
  n: number;
  /** Of a guide on a sefer: the chapter's subject. */
  sid?: Sid;
  title: TextPair;
  /** Null where the title says it all. */
  line: TextPair | null;
  overview: TextPair;
  links: { site: string; url: string }[];
  /** Class time spent on this chapter. */
  seconds: number;
  questions: { q: TextPair; section: string }[];
  terms: GuideTerm[];
  sections: GuideSection[];
}

export interface Guide {
  id: string;
  /** Its home is `/<site>/guides/<slug>/` on the mini-sites. */
  site: string;
  slug: string;
  speaker_id: SpeakerId;
  /** The maamar, or the sefer (`work:`), it is on. */
  piece_sid: Sid;
  /** Whose it is, short: for a link beside another teacher's guide of the same sefer. */
  by?: TextPair;
  title: TextPair;
  line: TextPair;
  overview: TextPair;
  links: { site: string; url: string }[];
  /** `rough`: the transcript of this class is poor. */
  classes: { id: RecordingId; n: number; title: TextPair; rough: boolean }[];
  chapters: GuideChapter[];
}

// ---------------------------------------------------------------------------
// line-guides.json: the study guides of a linked source, on the lines of the text (packages/data/src/linked.ts)
// ---------------------------------------------------------------------------

/** `LineGuide[]`; not in `DATA_FILES`: only the build of the phone app's data reads it. Absent without the linked sources' packages. */
export const LINE_GUIDES_FILE = 'line-guides.json';

/** The same guide as the `Guide` of this id, as the source has it: which lines of the text (`TextChapter`) each part is on, and when each phrase is said. */
export interface LineGuide { id: string; speaker_id: SpeakerId; chapters: LineGuideChapter[] }
export interface LineGuideChapter {
  /** `FollowChapter.sec`. */
  sec: string;
  title: string;
  overview: string;
  /** The classes it is made of, in order: from when to when each is on this chapter, and the chapter (`sec`) it reads on into. */
  classes: { id: RecordingId; s: number; e: number; on: string | null }[];
  sections: { title: string; summary: string; passages: LinePassage[] }[];
}
export interface LineClip { id: RecordingId; s: number; e: number }
export interface LinePassage {
  /** Ids of lines of the chapter. */
  lines: string[];
  /** The guide has nothing on these lines: no class on them was recorded, or he only read them. */
  skip?: 'no-recording' | 'read-only';
  /** The text phrase by phrase. `en`: the teacher's words for it, with `at`, where he says them. */
  phrases: { he: string; lines: string[]; en?: string; at?: LineClip }[];
  blocks: LineBlock[];
}
export interface LineBlock {
  kind: 'explanation' | 'mashal' | 'question' | 'keyPoint' | 'avodah' | 'digression' | 'recap' | 'story' | 'aside';
  title?: string;
  question?: string;
  askedBy?: string;
  /** May hold `*italics*` and `**bold**`. */
  text: string;
  audio: LineClip[];
  /** Goes on in the paragraph of the block before it. */
  join?: true;
  /** Said elsewhere in the class, and put here for its subject. */
  elsewhere?: true;
}

// ---------------------------------------------------------------------------
// aids.json: what there is to help with a subject (packages/data/src/aids.ts, docs/ai-notes-ux.md)
// ---------------------------------------------------------------------------

/** `Aids`; not in `DATA_FILES`: only the site builds read it. Absent in older builds and the fixture. */
export const AIDS_FILE = 'aids.json';

/** A page on the mini-sites that helps with a subject, with the words of the link to it. */
export interface Aid {
  /** `text`: a chapter or maamar to follow while a class plays; `guide`: a study guide; `side`: the teachers side by side. The last two are written by AI. */
  kind: 'text' | 'guide' | 'side';
  /** Path on the mini-sites' host. */
  href: string;
  name: readonly [en: string, he: string];
  /** What it is, in a sentence about the page: never words from it. */
  line: readonly [en: string, he: string];
}

/** In each list: text, guide, side. What has none is not here; without class notes or an open language a part is empty. */
export interface Aids {
  /** A chapter of Tanya, a mitzvah of Derech Mitzvosecha (its `sec:` sid), or a maamar (its `piece:` sid). */
  subjects: Record<Sid, Aid[]>;
  /** The maamarim again, by the key in the address of their page (`PiecePassages.piece`). */
  pieces: Record<string, Aid[]>;
  /** The text at the first chapter the class reads from, with the class chosen; guides and comparisons it is one of the classes of. */
  recordings: Record<RecordingId, Aid[]>;
  /** The books whose texts have a page that lists them (Tanya's chapters are in its own contents): the page, how many texts it opens, and what they are called. */
  books: { work: Sid; href: string; texts: number; unit: readonly [en: string, he: string] }[];
}

/** `dist/notes/v1/index.json`. */
export interface NotesIndex {
  /** `manifest.build` of the data build that wrote them. */
  build: string;
  /** Each recording that has notes, and the number of parts in its outline (0 when it has a card or moments only). */
  parts: Record<RecordingId, number>;
}

/**
 * `dist/notes/v1/passages.json`: the maamarim whose passages are listed, so that every class on one passage can be put side
 * by side (from the `passages` table of `../annotations/data/README.md`). Read by the mini-sites' page build only.
 */
export type PassagesFile = PiecePassages[];
export interface PiecePassages {
  /** `sha256(piece_sid)`, first 10 hex digits: the maamar's key in the address of its page. */
  piece: string;
  /** In the maamar's order. */
  passages: Passage[];
}
export interface Passage {
  id: string;
  title: TextPair;
  /** The parts of classes that are on it, by recording and then by time. */
  at: { id: RecordingId; s: number; title: TextPair; gist: TextPair | null; rough: boolean }[];
}

/**
 * `dist/notes/v1/stories/index.json`: the stories told inside classes, by teller. Only a story told whole, that makes sense
 * without its class (`NoteMoment.alone`, `extent` full). The stories of one teller are in `stories/<speaker id>.json`.
 */
export interface StoriesIndex {
  build: string;
  /** Most stories first. */
  tellers: { sp: SpeakerId; n: number }[];
}
/** `dist/notes/v1/stories/<speaker id>.json`, by recording and then by time. */
export interface ToldStory {
  id: RecordingId;
  s: number;
  e: number;
  title: TextPair;
  gist: TextPair | null;
  /** The lesson the teller draws, when he draws one. */
  teaches: TextPair | null;
  basis: NoteMoment['basis'];
}
