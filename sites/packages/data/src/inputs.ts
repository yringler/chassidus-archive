/**
 * The committed inputs of the pipeline (docs/data-layer.md#inputs): their row shapes,
 * as far as the pipeline reads them, and one loader that checks every shard hash.
 * Rows are third-party data; only the fields named here are used.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readDataset, readJson, sha256, type Dataset } from './io';
import { DRIVE_SRCS, type DriveSrc, type AudioPolicy, type AudioStatus, type CalRole, type ClassDate, type ClassKind, type ClassName, type ClassRound, type FillMethod, type HemshechPlace, type HmEvent, type Lesson, type Occasion, type SectionStart, type SiteConfig, type SpeakerRole, type SpeakerSiteKind, type StatedDateMethod, type TanyaChapter, type TanyaCycle, type TanyaPortion } from './types';

/**
 * unified `recording_facts/` (data gaps 3, 9, 13, 15, 16, 17; `../unified/docs/recording-facts.md`): per-recording
 * facts with their methods, one row per recording that has at least one. Corrections to existing columns
 * (`part_no`, `title`, `rebbe`, the filled facets) are already in `recordings/`; these say how they were made.
 */
export interface URecordingFacts {
  rid: number;
  part_no_method: 'otzer_title_chelek' | 'otzer_parts_list' | 'hm_title' | null;
  /** otzer: position in its class once the parts are in `part_no` order; null for HM and a class of one. */
  class_ord: number | null;
  title_method: 'strip_bidi' | 'strip_bidi_rlo_part' | 'transcript' | null;
  source_title: string | null;
  facet_fill_method: Record<string, FillMethod> | null;
  rebbe_method: 'piece_owner' | 'work_author' | null;
  source_rebbe: string[] | null;
  class_kind: ClassKind | null;
  class_kind_method: 'title' | 'hm_event_label' | 'class_parts' | null;
  occasion: Occasion | null;
  lesson: Lesson | null;
  audio_status: AudioStatus | null;
  audio_status_method: 'hm_media_head' | null;
}

export interface URecording {
  rid: number;
  src: 'hm' | 'otzer';
  otzer_media_id: number | null;
  otzer_shiur_id: number | null;
  hm_item_id: number | null;
  hm_category_ids: number[] | null;
  title: string;
  speaker_id: number | null;
  speaker_method: 'author' | 'term' | 'override' | 'folder' | 'none';
  lang: string | null;
  spoken_lang: string | null;
  /** How `spoken_lang` is known (data-gaps gap 14); absent in builds before it. */
  spoken_lang_method?: string | null;
  duration_s: number | null;
  part_no: number | null;
  rebbe: string[] | null;
  work: string[] | null;
  section: string[] | null;
  parsha: string[] | null;
  cal: string[] | null;
  year: string[] | null;
  genre: string[] | null;
  topics: string[] | null;
  persons: string[] | null;
  cal_role: Record<string, CalRole> | null;
  piece_sid: string | null;
  piece_method: 'dibur_year' | 'dibur_only' | 'none' | 'hm_label' | 'title' | 'hemshech' | 'hm_title' | 'folder_ambiguous' | 'split' | 'override' | 'transcript' | null;
  /** The piece sid the recording's own evidence names, before cross-site identity. Added in pipeline d1-6. */
  piece_raw_sid?: string | null;
  series_id: number | null;
  cluster_id: number | null;
  xmatch_tier: 'A' | 'B' | 'C' | 'X' | null;
  flags: string[] | null;
  /** A trailing part marker of the title (unified; text_fields.title_part). Absent on teacher rows. */
  title_stem?: string | null;
  title_part?: number | null;
  title_part_method?: 'hash' | 'part_word' | 'chelek' | 'hm_file_part' | null;
  /** Sefer HaMitzvos: the mitzvos the title names (unified; text_fields.mitzvos). */
  mitzvos?: { p: number[]; n: number[] } | null;
  mitzvos_method?: 'title' | null;
  /** `talk` on a niggun whose title says so (unified; text_fields.is_talk). */
  audio_kind?: 'talk' | null;
  audio_kind_method?: 'title' | 'override' | null;
  /** unified `tanya_cycle` (HM daily-Tanya rows); absent on teacher rows built here. */
  tanya_cycle?: TanyaCycle | null;
  /** unified `hm_event` (HM rows); absent on teacher rows built here. */
  hm_event?: HmEvent | null;
  /** unified `tanya_portion` (HM daily-Tanya rows, pipeline d1-10) and its method (`tanya_yomi_schedule`); absent on teacher rows built here. */
  tanya_portion?: TanyaPortion | null;
  tanya_portion_method?: 'tanya_yomi_schedule' | null;
}

/**
 * unified `recording_dates/` (gap 1, `scripts/dates.py`, `../unified/docs/class-dates.md`): when the class was
 * given, one row per recording with a stated date or a ceiling. A side dataset of `recordings/` since pipeline
 * d1-13 (the columns were on recordings in team 2's branch; `recordings/` is at its size limits).
 */
export interface URecordingDates {
  rid: number;
  taught_year: number | null;
  recorded_date: string | null;
  recorded_cal: string | null;
  date_precision: 'day' | 'hebrew_year' | null;
  date_method: StatedDateMethod | null;
  date_ceiling: string | null;
  date_ceiling_method: ClassDate['ceiling_method'];
}

export interface USpeaker {
  speaker_id: number;
  name_he: string | null;
  name_en: string | null;
  /** How `name_en` is known (data-gaps gap 18); absent in builds before it. */
  name_en_method?: string | null;
  otzer_term_ids: number[] | null;
  hm_author_ids: number[] | null;
  otzer_classes: number | null;
  hm_items: number | null;
  is_person: boolean;
  /** Absent in builds before 2026-12-24. */
  role?: SpeakerRole;
  /** `exact`, `strong`, `otzer_only`, `hm_only`, `override`, `ambiguous`, or `source_teacher` (2026-12-21: a teacher
   * from another source, unified/scripts/source_speakers.py). */
  method?: string;
  /** The source teachers of this speaker (`baras:1`, `ytchassidus:<n>`, `chasidut:<n>`); absent in builds before 2026-12-21. */
  source_ids?: string[];
  /** His own websites, by hand; absent in builds before 2026-12-28. */
  sites?: { kind: SpeakerSiteKind; url: string; name_en: string; name_he: string }[];
}

export interface USubject {
  key: number;
  sid: string;
  facet: string;
  label_he: string | null;
  label_en: string | null;
  parent_sid: string | null;
  /** A numbered section's number (unified `n`); absent on pieces added here. */
  n?: number | null;
  /** A piece: whether `label_he` already spells the piece's year (unified `label_year`); null on other facets, absent on pieces added here. */
  label_year?: boolean | null;
  /** cal: subjects only: unified `cal_kind` (month, date, named_date, named); null elsewhere. */
  cal_kind?: 'month' | 'date' | 'named_date' | 'named' | null;
  aliases: string[] | null;
  /** A short label and where it comes from (unified `short_he`, `short_en`, `short_method`). */
  short_he?: string | null;
  short_en?: string | null;
  short_method?: 'vocab' | 'work_prefix' | 'year_section' | 'volume' | null;
  /**
   * Team 5 (data gaps 6, 7): how `label_he` was chosen (unified `label_method`: `vocab`, `source`, `sid`,
   * `section_labels`, `hemshech`, `volume_labels`, `section_word`, `sicha`, ...; see unified/docs/sections.md).
   */
  label_method?: string | null;
  /** A section's depth in its work (unified `level`: `volume`, `part`, `chapter`, `maamar`, `sicha`, ...); null on other facets. */
  level?: string | null;
  /**
   * The row's place among the rows with the same `parent_sid`, from 1 (unified `ord`), and how it was decided
   * (unified `ord_method`: `vocab`, `number`, `front_matter`, `occasion`, `ext_ord`, `label`). The build's
   * sibling order (`Subject.ord`) follows it when present. Absent in older builds and on pieces added here.
   */
  ord?: number | null;
  ord_method?: string | null;
}

/** Unified `subject_sources`, as far as the pipeline reads it: the HM categories' title fields. */
export interface USubjectSource {
  key: number;
  src_kind: string;
  src_id: number;
  label_script: 'hebr' | 'latn' | null;
  label_no: number | null;
}

export interface USeries {
  ser_id: number;
  src: 'hm' | 'otzer';
  speaker_id: number | null;
  work: string | null;
  section_scope: string[] | null;
  label: string;
  hm_category_id: number | null;
  units: number | null;
  /** The source's language label (unified `lang`). */
  lang: string | null;
  /** HM: the category path, root first, each category with its seg_type (unified `path`). */
  path: { id: number; label: string; seg: string | null }[] | null;
  /** HM: the number and note of the nearest `Series #n` category (unified `series_no`, `series_note`). */
  series_no: number | null;
  series_note: string | null;
  /** The series' short display name and its rule (unified `name`, `name_method`: `hm_path`, `otzer_work_lang`). */
  name?: string | null;
  name_method?: string | null;
  /**
   * Where the series starts and ends in its work, in book order, and the rank of the series among all
   * series (unified `start_section` … `series_ord_method`, `series_order.py`; pipeline d1-9).
   */
  start_section?: string | null;
  end_section?: string | null;
  sections_covered?: number | null;
  span_recordings?: number | null;
  span_method?: string | null;
  series_ord?: number;
  series_ord_method?: string;
  /** How the series' members were gathered (unified `series_method`; team 4, d1-12). */
  series_method?: string;
  /** How `placements.series_pos` orders the members (unified `series_pos_method`; team 4, d1-12). */
  series_pos_method?: string | null;
  /** An HM copy no recording has as its series: the series its recordings are in (unified `mirror_of`, `mirror_method`; row 26). */
  mirror_of?: number | null;
  mirror_method?: 'members_equal' | 'members_subset' | null;
}

/** A copied source's series that was joined into another: both are `key`s of its `data/series/`. */
export interface DriveSeriesRetired {
  key: number;
  to: number;
  since: string;
  rule: string;
  name: string;
}

/** A series id a rule change retired, and the series its recordings are in now (`../unified/data/series_retired.json`; row 26). */
/** unified `speakers_retired.json`: a speaker id or English name a decision retired. */
export interface USpeakerRetired {
  speaker_id: number;
  name_en: string;
  to: number;
  reason: 'merged' | 'renamed';
  decision: string;
  by: string;
}

export interface USeriesRetired {
  ser_id: number;
  to: number | null;
  to_method: 'members_most' | null;
  to_share: number | null;
  since: string;
  rule: string;
}

/** A class of two or more recordings with its title (`../unified/data/classes`, README "classes"). */
/** unified `class_names/`: the name of a class whose teacher taught the same thing more than once. */
export interface UClassName {
  key: number;
  qid: string;
  title: string;
  title_method: ClassName['method'];
  source_title: string;
  part: number | null;
  part_method: ClassName['part_method'];
  label: string;
  label_method: ClassName['label_method'];
  run: string;
  about: string;
  /** The place in the source's series, only where the parts of a chapter stood in another order. */
  series_pos: number | null;
}

/** unified `class_rounds/`: which of the times its teacher taught a thing a class is from. */
export interface UClassRound extends Omit<ClassRound, 'key'> {
  key: number;
  qid: string;
  /** `ClassRound.key`. */
  round: string;
  run: string;
}

export interface UClass {
  uid: number;
  src: 'hm' | 'otzer';
  title: string;
  title_method: 'source' | 'parts_prefix' | 'part1_marker' | 'chelek_stem' | 'speaker_parent' | 'transcript';
  source_title: string | null;
  parts: number;
  /** Team 4 (d1-12), `unified/scripts/units.py`: how the class was formed, its majority speaker, language, work, piece, runs. */
  class_method?: 'otzer_parts' | 'chelek_run' | 'hm_category';
  speaker_id?: number | null;
  lang?: string | null;
  lang_method?: string | null;
  work?: string | null;
  work_method?: string | null;
  piece_sid?: string | null;
  primary_parts?: number;
  run_no?: number | null;
  runs?: number | null;
  run_method?: 'series_no' | 'title_marker' | 'uid_order' | 'introduction' | null;
}

/** Where a recording sits: its primary class, its place in its series, its course (`../unified/data/placements`; team 4, d1-12). */
export interface UPlacement {
  rid: number;
  class_uid: number | null;
  class_ord: number | null;
  class_method: 'otzer_parts' | 'chelek_run' | 'hm_only' | 'hm_primary' | null;
  series_pos: number | null;
  series_ids: number[] | null;
  series_ids_method: Record<string, 'own' | 'class_primary' | 'cluster'> | null;
  course_id: number | null;
  course_method: string | null;
}

/** One speaker's course (`../unified/data/courses`; team 4, d1-12, `unified/scripts/courses.py`). */
export interface UCourse {
  key: number;
  course_key: string;
  speaker_id: number;
  course_method: string;
  name: string | null;
  work: string | null;
  recordings: number;
  hours: number;
  langs: string[] | null;
  series_ids: number[] | null;
  classes: number[] | null;
  missing_parts: number[] | null;
  missing_method: 'part_numbers' | null;
  course_ord: number;
  course_ord_method: 'speaker_work_place';
  /**
   * The sids the course is keyed on (`courses.py` `keyed_subject`): the piece (`piece`), the section
   * (`section`), or the deepest work (`work_year`) and its year sid; null for the other rules. And an English
   * name where the data has an English label for that subject (`name_en_method`: `subject_label`,
   * `work_year_label`). Absent in older builds.
   */
  subject?: string | null;
  year?: string | null;
  name_en?: string | null;
  name_en_method?: 'subject_label' | 'work_year_label' | null;
}

export interface USeriesLink {
  otzer_ser_id: number;
  hm_ser_id: number;
  files_matched: number;
  share: number;
  tier: 'A' | 'B';
}

export interface UCluster {
  cluster_id: number;
  kind: string;
  member_rids: number[];
  canonical_rid: number;
  tier: 'A' | 'B' | 'C';
  authors_differ: boolean;
  langs_differ: boolean;
  /** Every edge kind in the cluster, joined by `+` (`unified/data/README.md` clusters). */
  method: string;
}

export interface UClassMatch {
  uid: number;
  hm_category_id: number | null;
  tier: 'A' | 'B';
}

export interface OtzerMedia {
  id: number;
  mime: string;
  url: string;
  bitrate_kbps: number | string;
}

export interface OtzerShiur {
  shiur_id: number;
  display_title: string;
  pdf: string;
  courtesy: string;
  courtesy_url: string;
  part_ids: number[];
  presenter_ids: number[];
  lang_ids: number[];
  litwork_ids: number[];
  topic_ids: number[];
}

export interface HmItem {
  id: number;
  audio_url: string | null;
  category_ids: number[] | null;
  category_positions: number[] | null;
}

export interface HmCategoryRow {
  id: number;
  title: string;
  parent_id: number | null;
  lang: string | null;
  path_ids: number[];
  series_id: number | null;
}

export interface MediaHead {
  id: number;
  status: number;
  content_length: number | null;
}

export interface TeacherFile {
  key: number;
  drive_id: string;
  drive_url: string;
  /** Drive's "last modified" date as crawled, `YYYY-MM-DD` (or empty). */
  drive_modified: string;
  folder_path: string;
  filename: string;
  collection: string;
  language: string;
  /** How `language` is known (2026-12-22): `folder_name` (gurari), `inferred` (baras), `owner_override`, or the audio
   * (`audio_lid`, `audio_tiebreak`, `audio_lid_v3`, transcripts/scripts/lang_apply.py); '' with no language. */
  language_method?: string;
  language_label: string;
  audience: string;
  track: string;
  venue: string;
  subject: string;
  book: string;
  series: string;
  perek: string;
  part_number: number | null;
  part_suffix?: string;
  part_ref: string;
  recorded_date: string;
  hebrew_date: string;
  taught_year: number | null;
  /** Derived columns (drive-sync/scripts/derived_fields.py); absent in catalogs built before them. */
  class_date?: string;
  class_time?: string;
  class_date_method?: string;
  title: string;
  u_rebbe: string;
  u_work: string;
  u_section: string;
  u_parsha: string;
  u_cal: string;
  u_year: string;
  u_genre: string;
  u_piece: string;
  /** Semicolon list of catalog anomaly flags. */
  flags: string;
}

export interface TeacherFolderRow {
  key: number;
  folder_path: string;
  collection: string;
  language: string;
  book: string;
  series: string;
  /** Columns `overrides.json` set, `;`-joined (drive-sync/scripts/overrides.py); absent for a channel. */
  overridden_fields?: string;
  /** Derived columns (drive-sync/scripts/derived_fields.py); absent in catalogs built before them. */
  series_name?: string;
  series_no?: number | null;
  series_no_method?: string;
  book_dibur?: string;
  book_year?: number | null;
  book_year_he?: string;
  book_year_method?: string;
  series_has_book?: boolean | null;
  series_is_book?: boolean | null;
  u_work: string;
  part_min: number | null;
  part_max: number | null;
  missing_parts: string;
}

export interface TeacherAudio {
  key: number;
  status: string;
  public_url: string | null;
  output_duration_s: number | null;
  output_size_bytes: number | null;
  warnings: string[] | null;
  /** sha256 of the original file's bytes. */
  source_sha256?: string | null;
  /** The HTTP `Last-Modified` Drive served for the original (`Mon, 09 Mar 2026 10:11:12 GMT`). */
  source_drive_last_modified?: string | null;
}

/** unified `pieces/`: one row per maamar, with the sids that name it elsewhere. Added in pipeline d1-6. */
export interface UPiece {
  key: number;
  sid: string;
  alias_sids: string[];
  /** The work the piece is filed under, and how that was decided (`sid`, `recordings`, or an external list's method). Added in pipeline d1-7. */
  work?: string | null;
  work_method?: string | null;
  /** The maamar's text online (chabad.org preferred, then chabadlibrary). Added in pipeline d1-7. */
  ext_url?: string | null;
  /** Every external list entry of the maamar (`src` `chabadorg` | `chabadlibrary` | `hebrewbooks`). Added in pipeline d1-7. */
  ext_refs?: { src: string; list: string; ext_id: string; url: string | null; method: string | null }[] | null;
  /**
   * Team 5 (data gaps 7, 8, 11; unified/docs/sections.md): how `label_he` was chosen (`sicha`, `vocab`, `votes`,
   * `title`, `sid`, `source`, `override`: ../unified/data/overrides/pieces.json `label_he`), an English label and its method (`sicha`, `vocab`), the rebbe the piece is by and
   * how (`owner`), the section it sits in and how (`parent`: its parent subject is the section; `recordings`: the
   * section most of its recordings carry), and its place among its siblings (`ord`, `ord_method`: `occasion`,
   * `ext_ord`, `label`). Absent in older builds.
   */
  label_method?: string | null;
  label_en?: string | null;
  label_en_method?: string | null;
  rebbe?: string | null;
  rebbe_method?: string | null;
  section?: string | null;
  section_method?: 'parent' | 'recordings' | null;
  ord?: number | null;
  ord_method?: string | null;
}

/** unified `tanya_yomi/` (pipeline d1-10): one row per Tanya Yomi portion (`../unified/docs/tanya-yomi.md`). */
export interface UTanyaYomi {
  tyid: number;
  cycle: 'regular' | 'leap';
  ord: number;
  cal: string[];
  from: string;
  until: string | null;
  chapters: TanyaChapter[];
  method: 'tanya_yomi_schedule';
  /** unified rids of the portion's daily-Tanya recordings. */
  rids: number[];
}

/** unified `hemshech_maamarim/` (pipeline d1-6). */
export interface UHemshechMaamar {
  rid: number;
  hemshech: string;
  work: string;
  maamar: string | null;
  method: 'opening' | 'opening_other_year' | 'piece' | 'hm_category' | 'title' | 'none';
  matched: string | null;
}

/** `../gurari/data/hemshech_maamarim.json` (pipeline d1-6). */
export interface TeacherHemshech {
  files: (Omit<UHemshechMaamar, 'rid'> & { drive_id: string })[];
  folders: { folder_path: string; course_path: string; course_name: string }[];
}

/**
 * `../unified/data/vocab/work_relations.json`: relation `same_maamarim`: every maamar of `work` is also printed
 * in `also_in` (in `also_in_section`, the series of `rebbe`); neither is a part of the other.
 */
export interface WorkRelationsVocab {
  relations: { work: string; relation: 'same_maamarim'; also_in: string; also_in_section?: string | null; rebbe?: string | null }[];
}

/** `../unified/data/vocab/hemshechim.json`: the hand-made maamar list (its matching rules are not read here). */
export interface HemshechVocab {
  hemshechim: {
    key: string;
    work: string;
    name: { he: string; en: string };
    years: { he: string; en: string };
    maamarim: { key: string; he: string; en: string; year?: number; when?: { he: string; en: string }; basis?: string; uncertain?: string }[];
  }[];
}

/** `../unified/data/vocab/basi_legani.json`: the Rebbe's Basi LeGani maamarim by chapter of the hemshech. */
export interface BasiLeganiVocab {
  hemshech: string;
  cal: string;
  first_year: number;
  chapters: number;
  maamarim: { year: number; chapter: number; piece: string }[];
}

/** `../zichronos/data/recordings/` (pipeline d1-11; columns in ../zichronos/data/README.md), as far as the pipeline reads it. */
export interface ZRecording {
  key: number;
  id: string;
  n: string;
  title: string;
  desc: string;
  speaker: string;
  voice: string;
  lang: string;
  lang_method: string;
  listing: 'full' | 'short' | 'hebrew' | 'in_full' | 'same_as';
  is_full: boolean;
  page_url: string;
  page_opens_id: string;
  dur_sec: number;
  audio_url: string;
  audio_bytes: number | null;
  audio_content_type: string;
  spotify_url: string;
  feed_date: string;
  parts: number | null;
  in_id: string;
  at_sec: number | null;
  in_installment: number | null;
  in_installment_method: '' | 'derived_exact_at' | 'derived_nearest_at';
  same_id: string;
  shelf: string;
  shelf_group: string;
  shelf_order: number | null;
  year_month_key: string;
  year_month_name: string;
  year_month_order: number | null;
  year_day: number | null;
  year_day_order: number | null;
  year_method: '' | 'source' | 'derived_title_site_rule';
  title_heb_years: number[];
  title_greg_years: number[];
  subject_keys: number[];
  feed_order: number;
}

/** `../zichronos/data/installments/`. */
export interface ZInstallment {
  recording_id: string;
  i: number;
  title: string;
  at_sec: number;
  end_sec: number;
  piece_ids: string[];
  piece_method: '' | 'derived_exact_at' | 'derived_nearest_at';
}

/** `../zichronos/data/subjects/`. */
export interface ZSubject {
  key: number;
  subject_no: number;
  name: string;
  kind: 'date' | 'occasion' | 'month' | 'year' | 'topic';
  month_key: string;
  month_name: string;
  day: number | null;
  end_month_key: string;
  end_day: number | null;
  heb_year: number | null;
  heb_year_end: number | null;
  calendar_method: string;
  cal_sids: string[];
  cal_sids_method: '' | 'derived_calendar_key' | 'hand_occasion_table';
  year_sids: string[];
  year_sids_method: '' | 'derived_year_number';
  /** A `topic` subject's archive subjects (unified topic/person/work/tag/parsha sids) and unified speakers it is about. */
  topic_sids: string[];
  topic_speaker_ids: number[];
  topic_sids_method: '' | 'derived_exact_name' | 'hand_topic_table' | 'hand_no_match';
}

/** `../zichronos/data/subject_refs/`. */
export interface ZSubjectRef {
  subject_key: number;
  pos: number;
  n: string;
  label: string;
  recording_id: string;
  label_parts: number[];
  label_minutes: number | null;
  label_heb_years: number[];
}

/** `../zichronos/data/archive_ids/`: the archive's ids for each recording (pipeline d1-11). */
export interface ZArchiveIds {
  key: number;
  id: string;
  unified_speaker_id: number;
  unified_speaker_method: 'hand_table';
  year_cal_sid: string;
  year_cal_method: '' | 'derived_calendar_key';
  subject_cal_sids: string[];
  subject_year_sids: string[];
  /** `genre:story` on every recording (the archive owner's statement about the collection), plus `genre:rebbe_voice` on the clips of the Rebbe's own voice. */
  genre_sids: string[];
  genre_method: 'source_owner_statement' | 'source_owner_statement+source_voice';
  /** The `topic_sids` / `topic_speaker_ids` of the recording's index subjects, in order, without repeats. */
  subject_topic_sids: string[];
  subject_speaker_ids: number[];
}

export interface Zichronos {
  recordings: Dataset<ZRecording>;
  installments: Dataset<ZInstallment>;
  subjects: Dataset<ZSubject>;
  subjectRefs: Dataset<ZSubjectRef>;
  archiveIds: Dataset<ZArchiveIds>;
}

/**
 * `../chasidut/data/items/`: video.chasidut.net's own fields, as far as the pipeline reads them (columns in
 * ../chasidut/data/README.md). Source text: the data layer copies it, never parses it.
 */
export interface CItem {
  key: number;
  kind: 'video' | 'audio';
  id: number;
  page_url: string;
  title_he: string;
  description: string;
  added: string;
  views: number | null;
  duration_s: number | null;
  member: string;
  categories: string[];
  subcategory_ids: number[];
  special: boolean;
  /** `live`, or `removed` (gone from the site at a resync; the row and our R2 copy stay). Absent before the resync columns. */
  status?: string;
  /** Resync day the item was last seen on the site. */
  last_seen?: string;
}

/** `../chasidut/data/archive_ids/`: the archive's ids for each item, every derived one with its method (chasidut/scripts/archive_ids.py). */
export interface CArchiveIds {
  key: number;
  kind: 'video' | 'audio';
  id: number;
  unified_speaker_id: number | null;
  speaker_method: string;
  /** The other speakers of a joint class (unified ids), in the title's order. */
  co_speakers: number[];
  /** A name a speaker-less row's title gives (archive_rules.title_speaker; farbrengens only before 2026-12-18), and how it was used: `title_speaker` (no match), `title_speaker_name`, `title_speaker_surname`, `title_name_normalised`, `title_surname_unique`, `title_first_name_alias`, `title_name_hand`; absent in older builds. */
  speaker_title?: string;
  speaker_title_method?: string;
  /** The name to show where no archive speaker obviously has the title's name: `title_speaker` (the title's spelling) or `title_name_grouped` (one person's spellings as one; archive_rules.group_names), else ''; absent in older builds. */
  speaker_name?: string;
  speaker_name_method?: string;
  rebbe: string[];
  work: string[];
  section: string[];
  parsha: string[];
  cal: string[];
  year: string[];
  genre: string[];
  topics: string[];
  persons: string[];
  piece: string[];
  subject_methods: Record<string, string>;
  subject_method: string;
  /** How the row's piece was found (archive_place.py, 2026-12-17): `dibur_subcategory`, `dibur_title`, `dibur_title_new` (a piece in `../chasidut/data/pieces`), `ls_title`, `hemshech`, or a subject method (`subcategory_map` …); `''` with no piece. Absent in older builds. */
  piece_method?: string;
  /** The hemshech maamar (unified hemshech.py `Placer`, as for HM, otzer and gurari rows): `Hemshech.key`, `HemshechMaamar.key`, the method and what matched; `''` when the row is in no hemshech's work. */
  hemshech_key?: string;
  hemshech_maamar?: string;
  hemshech_method?: string;
  hemshech_matched?: string;
  /** A hand-made group of the category's subcategories (archive_map.json `areas`), `''` when none; `area_method` `subcategory_map` / `item_map`. */
  area: string;
  area_method: string;
  series_key: string;
  series_method: string;
  series_pos: number | null;
  part_no: number | null;
  part_no_method: string;
  taught_year: number | null;
  recorded_date: string | null;
  recorded_cal: string | null;
  date_precision: 'day' | 'hebrew_year' | null;
  date_method: string;
  date_ceiling: string | null;
  date_ceiling_method: string;
  spoken_lang: string | null;
  spoken_lang_method: string;
  duration_s: number | null;
  quality: string[];
  audio_status: string;
  /** Before 2026-12-18 the R2 URL itself; now absent: read `../chasidut/data/r2` `public_url` (Chasidut.r2). */
  audio_url?: string;
  /** `r2_upload` when `../chasidut/data/r2` has an ok copy. */
  audio_url_method: string;
  audio_bytes: number | null;
  same_as_rid: number | null;
  same_as_rids: number[];
  same_as_method: string;
  same_as_tier: '' | 'A' | 'B';
  /** `event_audio_longer` (2026-12-22): this item holds the whole of what it is the same as, and more, and is the cluster's canonical row; `''` else. */
  main_method?: string;
  /** Which pass through a work the row is (archive_rules.passes): `<work>:<speaker>:<year>`, `''` when none; added 2026-12-18. */
  pass_key?: string;
  pass_year?: number | null;
  pass_pos?: number | null;
  /** `section_restart` (ordered by its class day), `section_restart_upload` (by its upload day), `date_in_pass`, `''`. */
  pass_method?: string;
  /** The pass as a course (2026-12-17): the work's sid, the speaker × work cycle key, the course id (unified courses.py key rule, course_key `pass:<pass_key>`), its name (the work's label and the year) and English name. */
  pass_work?: string;
  pass_cycle?: string;
  pass_course?: number | null;
  pass_name?: string;
  pass_name_en?: string;
  /** The row's course (2026-12-17, reb-shlomo-kaplan replan item 1): unified courses.py's key rule over the row (`course_key` `p:`, `c:`, `w:`, or `e:<event_key>`), its id the hash unified gives the speaker and key, so it joins an existing HM/otzer course (`course_join` `existing`) or starts one (`new`); `course_method` `piece`, `section`, `work_year`, `event`; null with a pass (the pass is its course). */
  course?: number | null;
  course_key?: string;
  course_method?: string;
  course_join?: string;
  course_name?: string;
  /** A farbrengen's event: `<speaker>:<occasion cal sid>:<taught_year>` (no speaker: `:<upload day>` added; a split evening: `.2` …), `''` when none; method `occasion_year`, `occasion_year_upload_day`, `occasion_year_part_split`. */
  event_key?: string;
  event_method?: string;
}

/** `../chasidut/data/series/`: one row per series (the site's subcategory, else category, and the speaker). */
export interface CSeries {
  key: number;
  series_key: string;
  name: string;
  name_method: string;
  category: string;
  sub_id: number | null;
  sub_name: string;
  /** `sub_name` without the site's stray brackets and cut-off tails (archive_rules.clean_label); absent in older builds. */
  sub_label?: string;
  speaker_id: number | null;
  sids: string[];
  members: number;
  hours: number;
  first_added: string;
  last_added: string;
  order_method: string;
  /** Series replan item 1 (2026-12-17): `course`, `section`, `topic`, `occasion`, `recurring`, `collection`; method `category_map` / `subcategory_map`. */
  shape?: string | null;
  shape_method?: string;
  /** The most specific work every member has (method `members_all`); `''` when none. */
  work?: string;
  work_method?: string;
  /** The `spoken_lang` of more than half the rows (method `rows_majority`), else null. */
  lang?: string | null;
  lang_method?: string;
}

/** `../chasidut/data/pieces/`: a maamar or sicha a chasidut item names that unified has no piece for (archive_place.py). */
export interface CPiece {
  key: number;
  sid: string;
  label_he: string;
  owner: string;
  year: number | null;
  section: string | null;
  parent_sid: string;
  /** `dibur_title_new`, `ls_title` or `transcript`. */
  method: string;
  items: number;
}

/** `../chasidut/data/refiled.json`, `../ytchassidus/data/refiled.json`: an item whose transcript reads another maamar or
 * section than its source names, with what the source said ('' where it said nothing). At least one of the two is there. */
export interface CRefiled {
  piece?: string;
  piece_method?: 'transcript';
  piece_catalog?: string;
  section?: string;
  section_method?: 'transcript';
  section_catalog?: string;
  title: string;
  title_method: 'transcript' | 'source';
  source_title: string;
}

/** `../chasidut/data/r2/`: one row per item's copy on R2 (chasidut/scripts/upload.py); the only source of its URL. */
export interface CR2 {
  key: number;
  status: string;
  public_url: string;
  bytes: number | null;
}

/** video.chasidut.net (`../chasidut/data/`), added in pipeline d1-15. Empty datasets when the project has not built them. */
export interface Chasidut {
  items: Dataset<CItem>;
  archiveIds: Dataset<CArchiveIds>;
  refiled: Record<string, CRefiled>;
  series: Dataset<CSeries>;
  pieces: Dataset<CPiece>;
  r2: Dataset<CR2>;
}

/**
 * `../ytchassidus/data/items/`: the @chassidus YouTube channel's own fields, as far as the pipeline reads them (columns
 * in ../ytchassidus/data/README.md). Source text: the data layer copies it, never parses it.
 */
export interface YItem {
  n: number;
  video_id: string;
  title: string;
  duration_s: number | null;
  views: number | null;
  upload_date: string;
  /** `watch_page` (the exact day) or `listing_relative` (the listing's "N years ago": a lower bound only). */
  upload_date_method: string;
  status: string;
  last_seen: string;
  new_speaker: number | null;
}

/** `../ytchassidus/data/archive_ids/`: the archive's ids for each video, every derived one with its method (ytchassidus/scripts/archive_ids.py). */
export interface YArchiveIds {
  key: number;
  video_id: string;
  unified_speaker_id: number | null;
  /** How `unified_speaker_id` was found (2026-12-21): `items` (the items' own unified speaker), `source_teacher` (the channel's
   * new teacher has a unified row of its own), `source_teacher_merged` (unified matched the new teacher to an existing
   * speaker); `''` none. Absent in older builds. */
  unified_speaker_method?: string;
  /** items `speaker_method` (or, for a new teacher, `new_speaker_method`): `title_rule` (the title names the teacher) or `playlist` (its playlists agree on one); `''` none. */
  speaker_method: string;
  /** The other speakers of a joint class (unified ids), in the title's order. */
  co_speakers: number[];
  /** A teacher the archive has no speaker for (../ytchassidus/data/new_speakers/): the name, `''` when none. */
  speaker_title: string;
  speaker_title_method: string;
  speaker_name: string;
  new_speaker: number | null;
  rebbe: string[];
  work: string[];
  section: string[];
  parsha: string[];
  cal: string[];
  year: string[];
  genre: string[];
  topics: string[];
  persons: string[];
  piece: string[];
  subject_methods: Record<string, string>;
  subject_method: string;
  playlist_pn: number | null;
  series_key: string;
  series_method: string;
  series_pos: number | null;
  part_no: number | null;
  part_no_method: string;
  taught_year: number | null;
  recorded_date: string | null;
  recorded_cal: string | null;
  date_precision: 'day' | 'hebrew_year' | null;
  date_method: string;
  date_ceiling: string | null;
  date_ceiling_method: string;
  spoken_lang: string | null;
  spoken_lang_method: string;
  duration_s: number | null;
  /** `stub` (under 2 minutes, not in a short-by-nature playlist), `removed` (gone from the channel), `no_audio` (no R2 copy). */
  quality: string[];
  /** `ok` (an R2 copy: `r2`, YR2), `copy` (an audio-confirmed copy of a chasidut.net item: not copied, plays from it), `none`. */
  audio_status: string;
  /** `r2_upload` when `audio_status` is `ok`. */
  audio_url_method: string;
  audio_bytes: number | null;
  /** The source of the recording the audio pass found this video the same as (`hm`, `otzer`, `chasidut`, `gurari`, `zichronos`, …), `''` none. */
  same_as_src: string;
  /** Its id there: otzer/HM unified rid, chasidut items `key`, gurari catalog `key`, zichronos recordings `key`. */
  same_as_id: number | null;
  /** Every part of the evening an `event_parts` / `event_audio` copy is the same as (2026-12-21). */
  same_as_ids?: number[];
  same_as_rid: number | null;
  same_as_method: string;
  same_as_tier: '' | 'A' | 'B';
  same_as_score: number | null;
  /** `event_audio_longer` (2026-12-22): this row holds the whole of what it is the same as, and more, and is the cluster's canonical row; `''` else. */
  main_method?: string;
  pass_key: string;
  pass_year: number | null;
  pass_pos: number | null;
  pass_method: string;
  pass_work: string;
  pass_cycle?: string;
  /** The row's course (2026-12-22, ytchassidus/scripts/ingest_rules.py course_key): chasidut's key rule and methods, then
   * `series_section`, `series_work`, `stem`, `series` from the channel's playlists and numbered titles; a pass is its own course (`pass`). */
  course?: number | null;
  course_key?: string;
  course_method?: string;
  course_join?: string;
  course_name?: string;
  event_key: string;
  event_method: string;
}

/** `../ytchassidus/data/series/`: one row per series (a playlist and a speaker). */
export interface YSeries {
  key: number;
  series_key: string;
  name: string;
  name_method: string;
  pn: number;
  playlist_id: string;
  playlist_title: string;
  speaker_id: number | null;
  new_speaker: number | null;
  sids: string[];
  members: number;
  hours: number;
  first_upload: string;
  last_upload: string;
  order_method: string;
  shape: string | null;
  shape_method: string;
  work: string;
  lang: string | null;
  lang_method: string;
}

/** `../ytchassidus/data/r2/`: one row per video's copy on R2 (ytchassidus/scripts/audio_pass.py); the only source of its URL. */
export interface YR2 {
  key: number;
  public_url: string;
  bytes: number;
}

/** The @chassidus YouTube channel (`../ytchassidus/data/`). Empty datasets when the project has not built them. */
export interface Ytchassidus {
  items: Dataset<YItem>;
  archiveIds: Dataset<YArchiveIds>;
  series: Dataset<YSeries>;
  /** The hemshech maamar a video studies (2026-12-22), by unified's placing rule; `n` is the video's key. */
  hemshechMaamarim: Dataset<{ n: number; hemshech: string; maamar: string | null; method: HemshechPlace['method'] }>;
  refiled: Record<string, CRefiled>;
  r2: Dataset<YR2>;
}

/** `../yoelchazara/data/items/`: the catalog of R' Yoel Kahn's chazaras, as far as the pipeline reads it. */
export interface KItem {
  n: number;
  origin: string;
  id: string;
  title: string;
  page_url: string;
  site_url: string;
  youtube_ids: string[];
  provided_by: string;
  status: string;
}

/** `../yoelchazara/data/archive_ids/`: the archive's ids for each of our own files (yoelchazara/scripts/archive_ids.py). */
export interface KArchiveIds {
  key: number;
  origin: 'podcast' | 'gdrive' | 'r2_archive';
  title: string;
  title_method: 'source' | 'tape';
  unified_speaker_id: number;
  rebbe: string[];
  parsha: string[];
  cal: string[];
  year: string[];
  genre: string[];
  subject_methods: Record<string, string>;
  farbrengen: string;
  farbrengen_he: string;
  farbrengen_method: string;
  farbrengen_days: [number, string, string, string][];
  farbrengen_days_method: string;
  tape: { folder: string; tape: number | null; name: string; side: 'A' | 'B' } | null;
  tape_note: string;
  series_key: string;
  series_pos: number | null;
  part_no: number | null;
  part_no_method: string;
  taught_year: number | null;
  recorded_date: string | null;
  recorded_cal: string | null;
  date_precision: 'day' | 'hebrew_year' | null;
  date_method: string;
  date_ceiling: string | null;
  date_ceiling_method: string;
  spoken_lang: string | null;
  spoken_lang_method: string;
  duration_s: number | null;
  /** Seconds that are not blank tape, by whole minutes. */
  speech_s: number;
  quality: string[];
  superseded: boolean;
  audio_status: string;
  audio_url: string;
  audio_url_method: string;
  audio_bytes: number | null;
  audio_mime: string;
  /** `hm` or `otzer` (a unified rid), `chasidut`, `yt` (their keys), `yoelchazara` (a key of this table), `''` none. */
  same_as_src: string;
  same_as_ids: number[];
  same_as_method: string;
  same_as_tier: '' | 'A';
  /** `event_audio_longer`: this row holds the whole of what it is the same as, and more, and is the main one. */
  main_method: string;
  /** With `main_method`: what it also holds, of other sources than `same_as_src`: [source, id]. */
  same_as_also: [string, number][];
  /** A copy: seconds it has that the main recording lacks. */
  own_audio_s: number | null;
  farbrengen_key: string;
}

/** `../yoelchazara/data/links/`: the archive's other copies of these chazaras (`origin` `heichal`, `yt`, …), and what each reviews. */
export interface KLink {
  key: number;
  origin: string;
  id: string;
  rid: number | null;
  farbrengen: string;
  farbrengen_he: string;
  /** `audio_match` (the episode it is the same recording as), `hm_file_name`, `''` none. */
  farbrengen_method: string;
  farbrengen_days: [number, string, string, string][];
  farbrengen_days_method: string;
  farbrengen_key: string;
  parsha: string[];
  cal: string[];
}

export interface KSeries {
  key: number;
  series_key: string;
  name: string;
  name_method: string;
  speaker_id: number;
  shape: string;
  shape_method: string;
  lang: string | null;
}

/** R' Yoel Kahn's chazaras (`../yoelchazara/data/`, 2026-12-23). Empty datasets when the project has not built them. */
export interface Yoelchazara {
  items: Dataset<KItem>;
  archiveIds: Dataset<KArchiveIds>;
  series: Dataset<KSeries>;
  links: Dataset<KLink>;
}

/** `../<project>/data/archive_ids/` of a copied source (drive-sync/scripts/source_fields.py, 2026-12-25): ytchassidus' columns, with
 * `same_as`, `pass` and `event` one object each (null where there is nothing). A row is a file on the Drive (`drive_id`, items
 * `drive:<drive_id>`) or, from 2026-12-26, a video of the source's channel (`video_id`, items `yt:<video_id>`; `drive_id` `''`), whose
 * title is its file name and smallest playlist its folder (methods `video_title`, `playlist_*`). Where its audio is: `r2/` (`DriveR2`). */
export interface DArchiveIds extends Pick<YArchiveIds, 'key' | 'unified_speaker_id' | 'speaker_name' | 'rebbe' | 'work' | 'section' | 'parsha' | 'cal' | 'year' | 'genre' | 'topics' | 'persons' | 'piece'
  | 'subject_methods' | 'series_key' | 'series_method' | 'series_pos' | 'part_no' | 'part_no_method' | 'taught_year' | 'recorded_date' | 'recorded_cal' | 'date_precision' | 'date_method' | 'date_ceiling' | 'date_ceiling_method'
  | 'spoken_lang' | 'spoken_lang_method' | 'quality' | 'audio_status' | 'audio_bytes' | 'course' | 'course_key' | 'course_method' | 'course_name'> {
  /** The Drive file's id; `''` for a video. */
  drive_id: string;
  /** A linked source's own id of the class (../linked/README.md); absent in the copied ones. */
  item_id?: string;
  /** The YouTube video id; `''` for a Drive file. */
  video_id: string;
  title: string;
  title_method: 'file_name' | 'folder_and_file' | 'series_and_file' | 'video_title' | 'playlist_and_title' | 'series_and_title' | 'source' | 'hand';
  speaker_method: '' | 'file_name' | 'folder_name' | 'video_title' | 'playlist_name' | 'folder_map' | 'from_contained_copy' | 'source';
  duration_s: number;
  place: string;
  place_he: string;
  audio_mime: string;
  same_as: { src: string; id: number; method: string; tier: 'A' | 'B'; score?: number; main_method?: string; extra_s?: number } | null;
  pass: { key: string; year: number; pos: number; method: string; work?: string; cycle?: string } | null;
  event: { key: string; method: string } | null;
  /** A video's playlists on its channel (`pn` in `../<project>/data/youtube/playlists`), all of them, not only the one that names its series; null or absent for a Drive file. */
  playlists?: number[] | null;
}

/** `../<project>/data/r2/` of a copied source (2026-12-26): where each recording's audio is now, by archive_ids `key`. The R2 keys
 * will be renamed: only this table changes then, so the sites read the address here, never from archive_ids. */
export interface DriveR2 {
  key: number;
  kind: 'drive' | 'youtube' | 'linked';
  /** The Drive id or the video id. */
  id: string;
  r2_key: string;
  public_url: string;
  bytes: number;
  mime: string;
}

/** One copied source (`../<project>/data/`): its files and videos, their fields, its series and the maamarim it names that unified has no piece for. */
export interface DriveProject {
  src: DriveSrc;
  /** The Drive is open to anyone: a Drive file's row links to its file (sync.json `drive_public`, default true). A video always links to YouTube. */
  open: boolean;
  /** `item_id` `drive:<id>` (a file; `path` its folders and name) or `yt:<id>` (a video, `kind` `youtube`; `path` null, `url` its watch page). */
  items: Dataset<{ item_id: string; kind?: string; path: string | null; status: string; url: string }>;
  archiveIds: Dataset<DArchiveIds>;
  series: Dataset<Pick<YSeries, 'key' | 'series_key' | 'name' | 'name_method' | 'speaker_id' | 'sids' | 'work' | 'lang' | 'shape' | 'shape_method'>>;
  pieces: Dataset<CPiece>;
  hemshechMaamarim: Dataset<{ key: number; hemshech: string; maamar: string | null; method: HemshechPlace['method'] }>;
  r2: Dataset<DriveR2>;
  /** Of a linked source that has a teacher twice on one chapter: which time a class is from. No rows in the others. */
  rounds: Dataset<UClassRound>;
  /** Of a linked source: from which second a class is on each of its chapters, where it says so. No rows in the others. */
  starts: Dataset<{ qid: string; starts: SectionStart[] }>;
  /** The channel's playlists, their titles as the channel has them; no rows for a source with no channel. */
  playlists: Dataset<{ pn: number; title: string }>;
  /** Series that were joined into another (`series_retired.json`, from `fields_map.json`); empty when there are none. */
  seriesRetired: DriveSeriesRetired[];
}

export interface Crosswalk {
  drive_id: string;
  unified_rid: number | null;
  tier: 'A' | 'B' | 'C';
}

export interface Vocab {
  months: { id: string; num: number }[];
  parshiyos: { id: string; en: string; chumash: string; aliases: string[] }[];
  chumashim: { id: string }[];
  works: { id: string }[];
  rebbes: { id: string }[];
}

export interface OtzerTermsFile {
  [taxonomy: string]: { id: number; name: string }[];
}

export interface Teacher {
  name: 'gurari' | 'baras' | 'mgourarie';
  files: Dataset<TeacherFile>;
  folders: Dataset<TeacherFolderRow>;
  audio: Dataset<TeacherAudio>;
  speakerId: number;
  artist: string;
}

/**
 * A catalog keyed by `source_id` rather than a Drive id (`../mgourarie/data/`, a Telegram channel): one row per
 * message. The columns the sites need mean what gurari's do (`../mgourarie/data/README.md`).
 */
export interface ChannelFile {
  key: number;
  /** `tg:mgourarie/<message_id>`: the stable key the other tables join on. */
  source_id: string;
  /** The message: where the original is. */
  source_url: string;
  posted_at: string;
  original_name: string;
  collection: string;
  language: string;
  /** `gurari_row`, `series_siblings`, or the audio (`audio_*`, 2026-12-22). */
  language_method?: string;
  venue: string;
  subject: string;
  book: string;
  series: string;
  series_en: string;
  perek: string;
  part_number: number | null;
  part_suffix: string;
  part_ref: string;
  recorded_date: string;
  hebrew_date: string;
  taught_year: number | null;
  class_date: string;
  class_time: string;
  class_date_method: string;
  title: string;
  unified_speaker_id: number;
  u_rebbe: string;
  u_work: string;
  u_section: string;
  u_parsha: string;
  u_cal: string;
  u_year: string;
  u_genre: string;
  u_piece: string;
  /** The gurari file that is the same recording (the crosswalk); empty when none. */
  same_as_gurari_drive_id: string;
  flags: string;
  excluded: string;
}

/** `catalog/series/` of a channel: one row per series, keyed by `series_key`. */
export interface ChannelSeries {
  key: number;
  series_key: string;
  layout_folder: string;
  collection: string;
  language: string;
  subject: string;
  book: string;
  series: string;
  series_en: string;
  series_name: string;
  series_no: number | null;
  series_no_method: string;
  book_dibur: string;
  book_year: number | null;
  book_year_he: string;
  book_year_method: string;
  series_has_book: boolean | null;
  series_is_book: boolean | null;
  u_work: string;
  part_min: number | null;
  part_max: number | null;
}

/** `catalog/gurari_place/` of a channel: the gurari folder a message's series continues, and its number there. */
export interface ChannelPlace {
  key: number;
  source_id: string;
  series_key: string;
  gurari_folder_key: number | null;
  gurari_folder_path: string;
  gurari_part_number: number | null;
  gurari_place_method: '' | 'gurari_row' | 'series_siblings';
}

export interface ChannelAudio extends TeacherAudio {
  source_id: string;
}

/** A teacher's archive keyed by `source_id` (pipeline d1-14: `mgourarie`). */
export interface Channel {
  name: 'mgourarie';
  files: Dataset<ChannelFile>;
  series: Dataset<ChannelSeries>;
  place: Dataset<ChannelPlace>;
  audio: Dataset<ChannelAudio>;
  artist: string;
}

export interface Summary {
  datasets: Record<string, number>;
}

export interface USectionRefiled { section: string; section_catalog: string[]; method: 'transcript' }

export interface Inputs {
  recordings: Dataset<URecording>;
  speakers: Dataset<USpeaker>;
  subjects: Dataset<USubject>;
  subjectSources: Dataset<USubjectSource>;
  series: Dataset<USeries>;
  classes: Dataset<UClass>;
  classNames: Dataset<UClassName>;
  classRounds: Dataset<UClassRound>;
  /** Added by team 4 (d1-12); empty when the unified build predates it. */
  placements: Dataset<UPlacement>;
  courses: Dataset<UCourse>;
  seriesLinks: Dataset<USeriesLink>;
  /** Row 26: retired series ids (`../unified/data/series_retired.json`); empty when the unified build predates it. */
  seriesRetired: USeriesRetired[];
  /** 2026-12-28: by rid, the section a recording's transcript reads and the ones its source gave
   * (`../unified/data/sections_refiled.json`); empty when the unified build predates it. */
  sectionsRefiled: Record<string, USectionRefiled>;
  /** 2026-12-22: retired speaker addresses (`../unified/data/speakers_retired.json`); empty when the unified build predates it. */
  speakersRetired: USpeakerRetired[];
  clusters: Dataset<UCluster>;
  classMatches: Dataset<UClassMatch>;
  otzerMedia: Dataset<OtzerMedia>;
  otzerShiurim: Dataset<OtzerShiur>;
  hmItems: Dataset<HmItem>;
  hmCategories: Dataset<HmCategoryRow>;
  mediaHead: Dataset<MediaHead>;
  crosswalk: Dataset<Crosswalk>;
  hemshechMaamarim: Dataset<UHemshechMaamar>;
  /** Added in pipeline d1-6. */
  pieces: Dataset<UPiece>;
  /** Added in pipeline d1-10. */
  tanyaYomi: Dataset<UTanyaYomi>;
  /** Data gaps (team 3): unified `recording_facts/`. */
  recordingFacts: Dataset<URecordingFacts>;
  /** Gap 1 (team 2), split off in d1-13: unified `recording_dates/`. */
  recordingDates: Dataset<URecordingDates>;
  gurariHemshech: TeacherHemshech;
  hemshechim: HemshechVocab;
  basiLegani: BasiLeganiVocab;
  /** `../unified/data/vocab/work_relations.json` (hand-made, data gap 17): how two works a row carries together relate. Empty when absent. */
  workRelations: WorkRelationsVocab;
  gurari: Teacher;
  baras: Teacher;
  /** `baras/sync.json` `speaker`: the slug Rabbi Baras's URL keeps (`rabbi-baras`). His names (no a"h / ע"ה, owner decision 17)
   * reach the sites through unified's speaker 9001, which reads the same file. */
  barasSpeaker: { name_en: string; name_he: string; slug: string };
  /** Pipeline d1-14: R' Gourarie's Telegram channel, the recordings gurari does not have. */
  mgourarie: Channel;
  /** Added in pipeline d1-11. */
  zichronos: Zichronos;
  /** Added in pipeline d1-15: video.chasidut.net. */
  chasidut: Chasidut;
  /** The @chassidus YouTube channel (2026-12-21). */
  ytchassidus: Ytchassidus;
  /** R' Yoel Kahn's chazaras (2026-12-23). */
  yoelchazara: Yoelchazara;
  drives: DriveProject[];
  vocab: Vocab;
  otzerTerms: OtzerTermsFile;
  otzerTermParent: Record<string, number | null>;
  summary: Summary;
  policy: AudioPolicy;
  site: SiteConfig;
  /** sha256 of every single-file input (vocab, terms, sync, config), in a fixed order. */
  fileHashes: string[];
}

export function loadInputs(sitesRoot: string): Inputs {
  const ds = <T>(rel: string): Dataset<T> => readDataset<T>(sitesRoot, rel);
  const optDs = <T>(rel: string): Dataset<T> =>
    existsSync(join(sitesRoot, rel, 'manifest.json')) ? ds<T>(rel) : { path: rel, rows: [], sha256: '' };
  const fileHashes: string[] = [];
  const json = <T>(rel: string): T => {
    const v = readJson<T>(join(sitesRoot, rel));
    fileHashes.push(sha256(JSON.stringify(v)));
    return v;
  };
  const vocabFile = <T>(name: string): T => json<T>(`../unified/data/vocab/${name}.json`);
  const cal = vocabFile<{ months: Vocab['months'] }>('calendar');
  const par = vocabFile<{ parshiyos: Vocab['parshiyos']; chumashim: Vocab['chumashim'] }>('parshiyos');
  const works = vocabFile<{ works: Vocab['works'] }>('works');
  const rebbes = vocabFile<{ rebbes: Vocab['rebbes'] }>('rebbes');
  const gSync = json<{ unified_speaker_id: number; artist: string }>('../gurari/sync.json');
  const bSync = json<{ artist: string; speaker?: { name_en: string; name_he: string; slug: string } }>('../baras/sync.json');
  const speakers = ds<USpeaker>('../unified/data/speakers');
  // Rabbi Baras is unified's source teacher `baras:1` (speaker 9001 since 2026-12-21; before, this build made his row)
  const barasId = speakers.rows.find((s) => (s.source_ids ?? []).includes('baras:1'))?.speaker_id;
  if (barasId === undefined) throw new Error('unified/data/speakers has no row for source teacher baras:1 (Rabbi Baras)');
  const teacher = (name: 'gurari' | 'baras', speakerId: number, artist: string): Teacher => ({
    name,
    files: ds(`../${name}/data/catalog/files`),
    folders: ds(`../${name}/data/catalog/series`),
    audio: ds(`../${name}/data/audio/files`),
    speakerId,
    artist,
  });
  return {
    recordings: ds('../unified/data/recordings'),
    speakers,
    subjects: ds('../unified/data/subjects'),
    subjectSources: ds('../unified/data/subject_sources'),
    series: ds('../unified/data/series'),
    classes: ds('../unified/data/classes'),
    classNames: ds('../unified/data/class_names'),
    classRounds: ds('../unified/data/class_rounds'),
    placements: optDs('../unified/data/placements'),
    courses: optDs('../unified/data/courses'),
    seriesLinks: ds('../unified/data/series_links'),
    seriesRetired: existsSync(join(sitesRoot, '../unified/data/series_retired.json'))
      ? json<{ retired: USeriesRetired[] }>('../unified/data/series_retired.json').retired : [],
    sectionsRefiled: existsSync(join(sitesRoot, '../unified/data/sections_refiled.json'))
      ? json<{ items: Record<string, USectionRefiled> }>('../unified/data/sections_refiled.json').items : {},
    speakersRetired: existsSync(join(sitesRoot, '../unified/data/speakers_retired.json'))
      ? json<{ retired: USpeakerRetired[] }>('../unified/data/speakers_retired.json').retired : [],
    clusters: ds('../unified/data/clusters'),
    classMatches: ds('../unified/data/class_matches'),
    otzerMedia: ds('../otzer/data/catalog/media'),
    otzerShiurim: ds('../otzer/data/catalog/shiurim'),
    hmItems: ds('../chassidus/data/catalog/items'),
    hmCategories: ds('../chassidus/data/catalog/categories'),
    mediaHead: ds('../chassidus/data/hosting/media_head'),
    crosswalk: ds('../gurari/data/crosswalk/hm'),
    hemshechMaamarim: ds('../unified/data/hemshech_maamarim'),
    pieces: ds('../unified/data/pieces'),
    tanyaYomi: ds('../unified/data/tanya_yomi'),
    recordingFacts: ds('../unified/data/recording_facts'),
    recordingDates: ds('../unified/data/recording_dates'),
    gurariHemshech: json<TeacherHemshech>('../gurari/data/hemshech_maamarim.json'),
    hemshechim: vocabFile<HemshechVocab>('hemshechim'),
    basiLegani: vocabFile<BasiLeganiVocab>('basi_legani'),
    workRelations: existsSync(join(sitesRoot, '../unified/data/vocab/work_relations.json')) ? vocabFile<WorkRelationsVocab>('work_relations') : { relations: [] },
    gurari: teacher('gurari', gSync.unified_speaker_id, gSync.artist),
    baras: teacher('baras', barasId, bSync.artist),
    barasSpeaker: bSync.speaker ?? { name_en: bSync.artist, name_he: 'הרב בראס', slug: '' },
    mgourarie: {
      name: 'mgourarie',
      files: ds('../mgourarie/data/catalog/files'),
      series: ds('../mgourarie/data/catalog/series'),
      place: ds('../mgourarie/data/catalog/gurari_place'),
      audio: ds('../mgourarie/data/audio/files'),
      artist: json<{ artist: string }>('../mgourarie/sync.json').artist,
    },
    zichronos: {
      recordings: ds('../zichronos/data/recordings'),
      installments: ds('../zichronos/data/installments'),
      subjects: ds('../zichronos/data/subjects'),
      subjectRefs: ds('../zichronos/data/subject_refs'),
      archiveIds: ds('../zichronos/data/archive_ids'),
    },
    chasidut: {
      items: optDs('../chasidut/data/items'),
      archiveIds: optDs('../chasidut/data/archive_ids'),
      series: optDs('../chasidut/data/series'),
      pieces: optDs('../chasidut/data/pieces'),
      refiled: existsSync(join(sitesRoot, '../chasidut/data/refiled.json')) ? json<{ items: Record<string, CRefiled> }>('../chasidut/data/refiled.json').items : {},
      r2: optDs('../chasidut/data/r2'),
    },
    ytchassidus: {
      items: optDs('../ytchassidus/data/items'),
      archiveIds: optDs('../ytchassidus/data/archive_ids'),
      series: optDs('../ytchassidus/data/series'),
      hemshechMaamarim: optDs('../ytchassidus/data/hemshech_maamarim'),
      r2: optDs('../ytchassidus/data/r2'),
      refiled: existsSync(join(sitesRoot, '../ytchassidus/data/refiled.json')) ? json<{ items: Record<string, CRefiled> }>('../ytchassidus/data/refiled.json').items : {},
    },
    yoelchazara: {
      items: optDs('../yoelchazara/data/items'),
      archiveIds: optDs('../yoelchazara/data/archive_ids'),
      series: optDs('../yoelchazara/data/series'),
      links: optDs('../yoelchazara/data/links'),
    },
    drives: DRIVE_SRCS.map((src): DriveProject => ({
      src,
      // a linked source has no sync.json: its items link to its own pages
      open: existsSync(join(sitesRoot, `../${src}/sync.json`)) ? json<{ drive_public?: boolean }>(`../${src}/sync.json`).drive_public ?? true : true,
      items: optDs(`../${src}/data/items`),
      archiveIds: optDs(`../${src}/data/archive_ids`),
      series: optDs(`../${src}/data/series`),
      pieces: optDs(`../${src}/data/pieces`),
      hemshechMaamarim: optDs(`../${src}/data/hemshech_maamarim`),
      r2: optDs(`../${src}/data/r2`),
      rounds: optDs(`../${src}/data/rounds`),
      starts: optDs(`../${src}/data/starts`),
      playlists: optDs(`../${src}/data/youtube/playlists`),
      seriesRetired: existsSync(join(sitesRoot, `../${src}/data/series_retired.json`))
        ? json<{ retired: DriveSeriesRetired[] }>(`../${src}/data/series_retired.json`).retired : [],
    })),
    vocab: { months: cal.months, parshiyos: par.parshiyos, chumashim: par.chumashim, works: works.works, rebbes: rebbes.rebbes },
    otzerTerms: json<OtzerTermsFile>('../otzer/data/taxonomy/terms.json'),
    otzerTermParent: json<{ parent: Record<string, number | null> }>('../unified/data/otzer_term_tree.json').parent,
    summary: json<Summary>('../unified/data/summary.json'),
    policy: json<AudioPolicy>('config/audio-policy.json'),
    site: json<SiteConfig>('config/site.json'),
    fileHashes,
  };
}
