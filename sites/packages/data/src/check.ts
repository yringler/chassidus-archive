/**
 * Hand-written runtime checks of the output types (docs/data-layer.md#verify: no schema
 * library). Each checker mirrors one interface of types.ts: exact keys, `null` where the
 * type allows it, literal unions. `verify` runs them on a sample of every file.
 */
import { FACETS } from './types';

export type Check = (v: unknown, at: string, errs: string[]) => void;

const fail = (errs: string[], at: string, what: string, v: unknown): void => {
  if (errs.length < 50) errs.push(`${at}: expected ${what}, got ${JSON.stringify(v)?.slice(0, 80)}`);
};

export const str: Check = (v, at, e) => void (typeof v === 'string' || fail(e, at, 'string', v));
export const num: Check = (v, at, e) => void ((typeof v === 'number' && Number.isFinite(v)) || fail(e, at, 'number', v));
export const int: Check = (v, at, e) => void (Number.isInteger(v) || fail(e, at, 'integer', v));
export const bool: Check = (v, at, e) => void (typeof v === 'boolean' || fail(e, at, 'boolean', v));
export const nul = (c: Check): Check => (v, at, e) => (v === null ? undefined : c(v, at, e));
export const lit = (...xs: readonly (string | number)[]): Check => (v, at, e) =>
  void (xs.includes(v as string) || fail(e, at, xs.join('|'), v));
export const arr = (c: Check): Check => (v, at, e) => {
  if (!Array.isArray(v)) return fail(e, at, 'array', v);
  v.forEach((x, i) => c(x, `${at}[${i}]`, e));
};
export const rec = (c: Check, key?: Check): Check => (v, at, e) => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return fail(e, at, 'object', v);
  for (const [k, x] of Object.entries(v)) {
    key?.(k, `${at} key`, e);
    c(x, `${at}.${k}`, e);
  }
};
export const obj = (shape: Record<string, Check>, optional: readonly string[] = []): Check => (v, at, e) => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return fail(e, at, 'object', v);
  const o = v as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!(k in shape)) fail(e, `${at}.${k}`, 'no such key', o[k]);
  for (const [k, c] of Object.entries(shape)) {
    if (!(k in o)) {
      if (!optional.includes(k)) fail(e, `${at}.${k}`, 'a key', undefined);
      continue;
    }
    c(o[k], `${at}.${k}`, e);
  }
};
const union = (...cs: Check[]): Check => (v, at, e) => {
  for (const c of cs) {
    const x: string[] = [];
    c(v, at, x);
    if (x.length === 0) return;
  }
  fail(e, at, 'one of the union members', v);
};

const src = lit('hm', 'otzer', 'gurari', 'baras', 'zichronos', 'mgourarie', 'chasidut', 'ytchassidus', 'yoelchazara', 'mayonei', 'heichalmonsey', 'alperowitz', 'klyne', 'greenwald', 'kaplan', 'dalfin', 'emunas', 'shaarhayichud');
const audioSrc = lit('r2', 'hm', 'otzer', 'zichronos');
const mode = lit('play', 'link', 'hide');
const lang = lit('he', 'yi', 'en');
const facet = lit(...FACETS);
const bilingual = obj({ he: str, en: str });
const bySrc = obj({ hm: int, otzer: int, gurari: int, baras: int, zichronos: int, mgourarie: int, chasidut: int, ytchassidus: int, yoelchazara: int, mayonei: int, heichalmonsey: int, alperowitz: int, klyne: int, greenwald: int, kaplan: int, dalfin: int, emunas: int, shaarhayichud: int }, ['zichronos', 'mgourarie', 'chasidut', 'ytchassidus', 'yoelchazara', 'mayonei', 'heichalmonsey', 'alperowitz', 'klyne', 'greenwald', 'kaplan', 'dalfin', 'emunas', 'shaarhayichud']);
const totals = obj({ recordings: int, hours: num, speakers: int });

export const PlaySourceC = obj({ src: audioSrc, url: str, mime: str, kbps: nul(num), id: str });

export const ManifestC = obj({
  schema: lit(1),
  build: str,
  inputs: arr(obj({ path: str, rows: int, sha256: str })),
  counts: obj({
    recordings: int, by_src: bySrc, canonical: int, playable: int, hours: num, canonical_hours: num, speakers: int, subjects: int,
    by_facet: obj(Object.fromEntries(FACETS.map((f) => [f, int]))), series: int, teacher_folders: int, units: int, clusters: int, pieces: int,
    headline: obj({ recordings: int, hours: num }),
  }, ['headline']),
  audio: obj({ r2: mode, hm: mode, otzer: mode, zichronos: mode }, ['zichronos']),
  files: arr(obj({ path: str, bytes: int, sha256: str })),
});

export const RecordingIndexC = obj({
  n: int, id: arr(str), t: arr(str), sp: arr(nul(int)), d: arr(nul(num)), l: arr(nul(lang)), src: arr(src), f: arr(arr(int)),
  se: arr(nul(str)), p: arr(nul(num)), c: arr(nul(int)), u: arr(nul(int)), pl: arr(lit(0, 1)), tr: arr(lit(0, 1)), dup: arr(lit(0, 1)),
  pc: arr(nul(int)),
}, ['dup', 'pc']);

export const AudioIndexC = obj({
  n: int, play_bases: arr(str), pb: arr(nul(int)), pu: arr(nul(str)), link_bases: arr(str), lb: arr(nul(int)), lu: arr(nul(str)), dl: arr(lit(0, 1)),
}, ['dl']);

const sids = arr(str);
const zPieceMethod = lit('derived_exact_at', 'derived_nearest_at');
export const ZichronosFieldsC = obj({
  site_id: str, n: nul(str), listing: lit('full', 'short', 'hebrew', 'in_full', 'same_as'), desc: nul(str), is_full: bool,
  rebbe_voice: bool, spotify_url: nul(str), feed_date: nul(str), feed_order: int, parts: nul(int),
  installments: arr(obj({ i: int, title: str, at_sec: num, end_sec: num, pieces: arr(str), piece_method: nul(zPieceMethod) })),
  piece_of: nul(obj({ id: str, at_sec: nul(num), installment: nul(int), method: nul(zPieceMethod) })),
  same_as: nul(str),
  year_place: nul(obj({
    month_key: str, month_name: str, month_order: int, day: nul(int), day_order: int, method: lit('source', 'derived_title_site_rule'), cal: str,
  })),
  subjects: arr(int), subject_cal: sids, subject_year: sids, subject_topics: sids, subject_speakers: arr(int), title_heb_years: arr(int), title_greg_years: arr(int),
  shelf: nul(obj({ shelf: str, group: nul(str), order: nul(num) })),
});
export const ZichronosSubjectC = obj({
  key: int, no: int, name: str, kind: lit('date', 'occasion', 'month', 'year', 'topic'), month_key: nul(str), month_name: nul(str),
  day: nul(int), end_month_key: nul(str), end_day: nul(int), heb_year: nul(int), heb_year_end: nul(int), calendar_method: nul(str),
  cal: sids, cal_method: nul(lit('derived_calendar_key', 'hand_occasion_table')), year: sids, year_method: nul(lit('derived_year_number')),
  topics: sids, topic_speakers: arr(int), topic_method: nul(lit('derived_exact_name', 'hand_topic_table', 'hand_no_match')),
  refs: arr(obj({ pos: int, n: str, label: str, id: str, o: int, label_parts: arr(int), label_minutes: nul(int), label_heb_years: arr(int) })),
});
/** `RecordingDetail.chasidut` (pipeline d1-15). */
export const ChasidutFieldsC = obj({
  site_id: int, kind: lit('video', 'audio'), status: lit('live', 'removed'), last_seen: nul(str), page_url: str, description: nul(str), added: nul(str), views: nul(int),
  category: nul(str), subcategory_id: nul(int), area: nul(obj({ key: str, method: lit('subcategory_map', 'item_map') })), speaker_method: nul(str), speaker_title: obj({ name: str, method: lit('title_speaker', 'title_speaker_name', 'title_speaker_surname', 'title_name_normalised', 'title_surname_unique', 'title_first_name_alias', 'title_name_hand') }), speaker_name: obj({ name: str, method: lit('title_speaker', 'title_name_grouped') }),
  subject_methods: rec(lit('transcript', 'item_map', 'category_map', 'subcategory_map', 'subcategory_rule', 'title_classifier', 'title_day', 'subject_parent', 'work_parent', 'work_author', 'work_rebbe', 'work_genre', 'farbrengen_class_year',
    'dibur_subcategory', 'dibur_title', 'dibur_title_new', 'ls_title', 'hemshech', 'hemshech_maamar', 'piece_section', 'category_genre',
    'dibur_subcategory_variant', 'dibur_title_variant', 'dibur_title_speaker', 'dibur_subcategory_speaker', 'dibur_title_other_section', 'title_section',
    // 2026-12-21 (../chasidut/scripts/archive_rules.py memory_words, class_on_topics)
    'title_genre_word', 'title_chazara', 'yoelchazara_match', 'title_topic_class_on')),
  quality: arr(lit('stub', 'deleted', 'no_audio', 'duplicate')), audio_status: lit('ok', 'pending'), audio_url_method: nul(lit('r2_upload')),
  same_as: nul(obj({ rid: int, rids: arr(int), method: lit('size_otzer_A', 'audio_hm', 'size_otzer_B', 'duration_run', 'audio_hm_unclear', 'owner_override', 'audio_check', 'transcript_check', 'event_parts', 'event_audio', 'event_audio_longer', 'class_audio'), tier: lit('A', 'B') })),
}, ['speaker_title', 'speaker_name']);
/** `RecordingDetail.ytchassidus` (2026-12-21). */
export const YtchassidusFieldsC = obj({
  video_id: str, status: lit('live', 'removed'), upload_date: nul(str), upload_date_method: lit('watch_page', 'listing_relative'), views: nul(int),
  playlist: nul(int), speaker_method: nul(lit('title_first_of_several', 'title_rule', 'playlist', 'title_speaker_name', 'title_name_normalised', 'title_first_name_alias', 'title_name_hand', 'title_name_en', 'title_surname_channel', 'desc_speaker_name', 'desc_name_normalised', 'desc_first_name_alias', 'desc_name_hand', 'desc_name_en',
    // 2026-12-22: a person's decision on a name or a video, and an archive speaker's other spelling of his surname
    'title_name_owner', 'video_map', 'title_surname_alias', 'desc_surname_alias')),
  speaker_name: obj({ name: str, method: lit('new_speaker_title_rule', 'new_speaker_playlist') }),
  subject_methods: rec(lit('playlist_map', 'playlist_rule', 'title_classifier', 'title_genre_word', 'title_chazara', 'yoelchazara_match', 'title_day', 'subject_parent', 'work_parent', 'work_author', 'work_rebbe', 'work_genre', 'farbrengen_class_year',
    // 2026-12-21, ../ytchassidus/docs/archive-ingest.md "Data gaps the mini-sites found"
    'title_work_alias', 'title_parsha_word', 'title_parsha_bare', 'title_day_window', 'title_topic_class_on', 'ls_title', 'title_mitzva',
    'hemshech', 'hemshech_maamar', 'dibur_title', 'dibur_title_variant', 'dibur_title_speaker', 'dibur_title_other_section',
    'dibur_title_en', 'dibur_title_en_variant', 'dibur_title_en_speaker', 'piece_section', 'work_parsha_section', 'maamar_year_rebbe', 'title_work_over_playlist', 'title_hadran', 'title_sefer_year', 'title_year_over_playlist', 'dibur_words_year', 'sefer_year_section', 'hemshech_work', 'ls_playlist', 'from_contained_copy', 'transcript')),
  quality: arr(lit('stub', 'removed', 'no_audio')), audio_status: lit('ok', 'copy', 'none'), audio_url_method: nul(lit('r2_upload')),
  same_as: nul(obj({ src: str, id: int, rid: nul(int), method: str, tier: lit('A', 'B'), score: nul(num) })),
}, ['speaker_name']);
/** `RecordingDetail.farbrengen` and `.yoelchazara` (2026-12-23). */
export const FarbrengenC = obj({
  key: nul(str), label: str, label_he: str, method: nul(lit('title', 'audio_match', 'audio_match_hm', 'tape_note', 'file_name', 'folder_year', 'hm_file_name')),
  days: arr(obj({ year: int, cal: str, part: str, date: str })), days_method: nul(lit('source_link', 'parsha_shabbos', 'parsha_shabbos_over_link', 'occasion_day', 'hm_file_date')),
});
export const YoelchazaraFieldsC = obj({
  origin: lit('podcast', 'gdrive', 'r2_archive'), source_title: str, title_method: lit('source', 'tape'), index_url: nul(str), youtube_ids: arr(str), provided_by: nul(str),
  tape: nul(obj({ folder: str, no: nul(int), name: str, side: lit('A', 'B'), note: str })),
  quality: arr(lit('partial', 'missing', 'missing_end', 'missing_beginning', 'incomplete', 'mostly_inaudible', 'blank', 'stub', 'removed')), speech_s: int, superseded: bool,
  subject_methods: rec(lit('title', 'audio_match', 'audio_match_hm', 'tape_note', 'file_name', 'folder_year', 'source', 'farbrengen_named_day', 'farbrengen_month')),
  audio_status: lit('ok', 'pending', 'failed'), same_as: nul(obj({ src: lit('hm', 'otzer', 'chasidut', 'yt', 'yoelchazara'), ids: arr(str), method: str, own_audio_s: nul(int) })),
});
/** `RecordingDetail.drive` (2026-12-25). */
export const DriveFieldsC = obj({
  path: str, video_id: nul(str), status: lit('live', 'removed'), title_method: lit('file_name', 'folder_and_file', 'series_and_file', 'video_title', 'playlist_and_title', 'series_and_title', 'source', 'hand'),
  speaker_method: nul(lit('file_name', 'folder_name', 'video_title', 'playlist_name', 'folder_map', 'from_contained_copy', 'source')), speaker_name: nul(str), place: nul(obj({ en: str, he: str })),
  subject_methods: rec(lit('source', 'timings', 'hand', 'folder_map', 'title_classifier', 'title_chapter', 'transcript_read', 'title_mitzva', 'title_parsha_section', 'title_english_day', 'farbrengen_class_year', 'class_day', 'work_parent', 'work_author', 'work_rebbe', 'work_genre', 'piece_section', 'from_contained_copy',
    'hemshech', 'hemshech_maamar', 'dibur_title', 'dibur_title_new', 'dibur_title_variant', 'dibur_title_speaker', 'dibur_title_other_section')),
  quality: arr(lit('stub')), playlists: arr(obj({ pn: int, name: str })),
  same_as: nul(obj({ src: str, id: int, method: lit('audio_longer', 'transcript_longer', 'audio_partial', 'audio_unclear', 'audio_longer_other_teacher'), tier: lit('A', 'B'), score: nul(num) })),
}, ['playlists']);
const tanyaChapter = obj({ sid: nul(str), unit: str, part: lit('whole', 'start', 'middle', 'end') });
export const RecordingDetailC = obj({
  id: str, o: int, src, title: str, speaker_id: nul(int), co_speakers: arr(int), rebbe_speaks: bool, speaker_method: lit('title_first_of_several', 'folder', 'author', 'term', 'override', 'none', 'sync', 'source', 'text_name', 'title_full_name', 'title_surname_unique', 'title_name_normalised', 'title_first_name_alias', 'title_name_hand'),
  lang: nul(str), spoken_lang: nul(str), spoken_lang_method: nul(lit('from_contained_copy', 'otzer_lang', 'hm_library_en', 'otzer_match', 'override', 'text_language_word', 'archive_match', 'speaker_majority', 'series_majority', 'owner_override', 'owner_default', 'audio_check', 'playlist_map', 'playlist_language_word', 'youtube_de_nl', 'youtube_en_latin_title', 'chasidut_match', 'audio_lid', 'audio_tiebreak', 'audio_lid_v3', 'transcript_he_yi', 'transcript_read', 'transcript_words', 'transcript_excerpts', 'same_recording', 'audio_and_teacher', 'teacher_language', 'source_language', 'source_language_copy', 'none_niggun', 'folder_name', 'playlist_name', 'inferred', 'gurari_row', 'series_siblings', 'source', 'default_en')), l: nul(lang), duration_s: nul(num), part_no: nul(num),
  rebbe: sids, work: sids, section: sids, parsha: sids, cal: sids, year: sids, genre: sids, topics: sids, persons: sids,
  cal_role: rec(lit('occasion', 'delivered', 'both')), piece_sid: nul(str),
  piece_method: nul(lit('dibur_year', 'dibur_only', 'none', 'hm_label', 'title', 'teacher', 'hemshech', 'hm_title', 'folder_ambiguous',
    'chabadorg_title_year', 'chabadorg_toc_parsha', 'chabadorg_translit_year', 'cl_opening_year', 'cl_heading', 'toc_number', 'hb_opening', 'hm_lehavin', 'ls_sicha',
    'dibur_subcategory', 'dibur_title', 'dibur_title_new', 'ls_title', 'subcategory_map', 'subcategory_rule', 'item_map', 'category_map', 'title_classifier',
    'dibur_subcategory_variant', 'dibur_title_variant', 'dibur_title_speaker', 'dibur_subcategory_speaker', 'dibur_title_other_section',
    // 2026-12-22 (../unified/data/overrides/pieces.json, recordings.json)
    'split', 'override', 'transcript')), f: arr(int), series_id: nul(str),
  tanya_cycle: nul(obj({ cycle: lit('regular', 'leap'), method: lit('hm_category_title'), hm_category_id: int })),
  hm_event: nul(obj({ label: str, label_method: lit('leaf', 'month_parent', 'parent_tail'), name: nul(str), hm_category_id: int, adar: lit('regular', 'second') }, ['adar'])),
  tanya_portion: nul(obj({ tyid: int, chapters: arr(tanyaChapter) })),
  part_no_method: lit('otzer_title_chelek', 'otzer_parts_list', 'hm_title', 'title_chelek', 'title_dash_run', 'title_part_word', 'title_number', 'tape_order'),
  class_kind: obj({ kind: lit('summary', 'supplement', 'course_part'), method: lit('title', 'hm_event_label', 'class_parts') }),
  occasion: obj({ label: str, cal: nul(str), method: lit('cal', 'hm_event_label') }),
  lesson: obj({ key: str, no: int, side: lit('a', 'b'), method: lit('hm_file_lesson_side', 'hm_file_lead_side', 'hm_file_part_side') }),
  audio_status: obj({ status: lit('dead', 'dead_has_copy'), method: lit('hm_media_head') }),
  fills: rec(lit('section_parent', 'piece_work', 'piece_rows', 'cluster', 'title_work', 'work_genre', 'oz_subject_ideas', 'title_parsha', 'yoelchazara_match', 'hm_file_name')),
  title_method: lit('strip_bidi', 'strip_bidi_rlo_part', 'transcript', 'class_name'),
  class_name: obj({
    method: lit('built', 'labelled', 'built_day', 'labelled_day'), source_title: str, label: str, label_method: lit('pass', 'series_no', 'taught_year', 'source'),
    part_method: lit('source', 'counted', 'single', 'class_no', 'hand', 'none'), source_part_no: nul(num),
  }, ['source_part_no']),
  round: obj({ key: str, about: str, no: nul(int), ord: int, he: str, en: str, year: nul(int), method: lit('pass', 'series_no', 'taught_year', 'source') }),
  refiled: obj({ method: lit('transcript'), source_piece_sid: nul(str), source_section: nul(str), source_title: nul(str) }, ['source_section']),
  rebbe_method: lit('piece_owner', 'work_author'),
  cluster: nul(obj({ id: int, kind: lit('cross_site', 'hm_same_url', 'hm_same_md5', 'otzer_same_md5', 'hm_same_name', 'gurari_crosswalk', 'chasidut_match', 'ytchassidus_match', 'yoelchazara_match', 'drive_match'), canonical: str, members: arr(str) })),
  canonical: bool, xmatch_tier: nul(lit('A', 'B', 'C', 'X')), flags: arr(str), units: arr(obj({ uid: int, ord: int, pos: int, primary: bool }, ['pos', 'primary'])),
  series_ids: arr(obj({ id: str, method: lit('own', 'class_primary', 'cluster') })), series_pos: int, course: obj({ id: int, method: str }),
  ids: obj({
    rid: nul(int), otzer_media_id: nul(int), otzer_shiur_id: nul(int), hm_item_id: nul(int), hm_category_ids: arr(int),
    otzer_term_ids: arr(int), drive_id: nul(str), teacher_key: nul(int),
  }),
  hm_paths: arr(arr(int)), dead: bool, play: nul(PlaySourceC), alts: arr(PlaySourceC), link: nul(obj({ src, url: str })),
  download: bool,
  teacher: nul(obj({
    collection: nul(str), folder_path: str, filename: str, language_label: nul(str), audience: nul(str), track: nul(str),
    venue: nul(str), subject: nul(str), book: nul(str), series: nul(str), perek: nul(str), part_number: nul(num),
    part_suffix: nul(str), part_ref: nul(str), recorded_date: nul(str), hebrew_date: nul(str), taught_year: nul(int), warnings: arr(str),
    drive_modified: nul(str), drive_modified_at: nul(str), duplicate_of: nul(str),
    class_date: nul(str), class_time: nul(str), class_date_method: nul(lit('file_name', 'hebrew_date')),
    source_id: str, posted_at: nul(str), telegram_url: str,
  }, ['drive_modified', 'drive_modified_at', 'duplicate_of', 'class_date', 'class_time', 'class_date_method', 'source_id', 'posted_at', 'telegram_url'])),
  transcript: bool,
  hemshech: obj({ hemshech: str, maamar: nul(str), method: lit('opening', 'opening_other_year', 'piece', 'hm_category', 'opening_unquoted', 'title', 'none') }),
  title_part: obj({ stem: str, n: int, method: lit('hash', 'part_word', 'chelek', 'hm_file_part') }),
  mitzvos: obj({ p: arr(int), n: arr(int), method: lit('title') }),
  audio_kind: obj({ kind: lit('talk'), method: lit('title', 'override') }),
  zichronos: ZichronosFieldsC,
  chasidut: ChasidutFieldsC,
  ytchassidus: YtchassidusFieldsC,
  yoelchazara: YoelchazaraFieldsC, farbrengen: FarbrengenC, drive: DriveFieldsC,
  class_date: obj({
    taught_year: nul(int), recorded_date: nul(str), recorded_cal: nul(str), precision: nul(lit('day', 'hebrew_year')),
    method: nul(lit('hm_filename_date', 'hm_filename_farbrengen', 'hm_filename_year', 'title_date', 'title_year',
      'filename_date', 'filename_year', 'id3_year', 'cluster', 'desc_gregorian_weekday', 'desc_gregorian', 'title_hebrew_date',
      'title_hebrew_year', 'desc_hebrew_date', 'desc_hebrew_year', 'title_bare_year', 'desc_bare_year', 'title_shnas_year', 'title_short_year', 'desc_short_year', 'from_chasidut_copy', 'from_contained_copy', 'farbrengen_year', 'playlist_year', 'drive_file_name', 'drive_folder_name', 'video_title', 'playlist_name', 'title_day_and_upload',
      'title_year_reupload', 'desc_year_reupload')),
    ceiling: nul(str), ceiling_method: nul(lit('otzer_upload', 'id3_date', 'id3_year', 'hm_file_modified', 'site_added', 'youtube_upload_day', 'listing_capture_day', 'source_file_date', 'youtube_upload_date')),
  }),
  pass: obj({ key: str, year: int, pos: int, method: lit('section_restart', 'section_restart_upload', 'date_in_pass', 'from_chasidut_copy'), work: str, cycle: str }, ['work', 'cycle']),
  section_starts: arr(obj({ sid: str, s: num })),
  event: obj({ key: str, method: lit('occasion_year', 'occasion_year_upload_day', 'occasion_year_part_split', 'occasion_upload_day', 'occasion_upload_day_part_split', 'from_chasidut_copy') }),
}, ['rebbe_speaks', 'co_speakers', 'hemshech', 'title_part', 'mitzvos', 'audio_kind', 'tanya_cycle', 'hm_event', 'tanya_portion', 'zichronos', 'chasidut', 'ytchassidus', 'yoelchazara', 'farbrengen', 'drive',
  'part_no_method', 'class_kind', 'occasion', 'lesson', 'audio_status', 'fills', 'title_method', 'class_name', 'round', 'refiled', 'rebbe_method',
  'series_ids', 'series_pos', 'course', 'class_date', 'spoken_lang_method', 'pass', 'event', 'section_starts']);

export const DetailChunkC = obj({ chunk: int, first: int, rows: arr(RecordingDetailC) });

export const SpeakerC = obj({
  id: int, name_he: nul(str), name_en: nul(str), name_en_method: nul(lit('hm_author', 'id3_artist', 'override', 'source', 'transliteration')), slug: str, path: str, is_person: bool, role: lit('rebbe', 'rebbe_collection', 'collection', 'teacher'), recordings: int, canonical: int, hours: num,
  by_src: bySrc, otzer_term_ids: arr(int), hm_author_ids: arr(int), otzer_classes: nul(int), hm_items: nul(int), total: totals,
  sites: arr(obj({ kind: lit('website', 'youtube'), url: str, name: obj({ he: str, en: str }) })),
}, ['total', 'name_en_method', 'role', 'sites']);

export const SubjectC = obj({
  i: int, sid: str, key: int, facet, label_he: nul(str), label_en: nul(str), parent: nul(int), n: nul(int), ord: int, aliases: arr(str),
  slug: str, path: str, recordings: int, canonical: int, hours: num, speakers: int, total: totals,
  kind: lit('maamar', 'sicha', 'category', 'label'), cal_kind: lit('month', 'date', 'named_date', 'named'),
  short: obj({ he: nul(str), en: nul(str), method: lit('vocab', 'work_prefix', 'year_section', 'volume') }),
  level: lit('volume', 'rebbe', 'year', 'book', 'parsha', 'hilchos', 'maamar', 'front_matter', 'named', 'chapter', 'os', 'siman', 'seif', 'mishna'),
  ord_method: lit('front_matter', 'number', 'vocab', 'occasion', 'ext_ord', 'label'),
  also_in: obj({ sid: str, relation: lit('same_maamarim'), section: nul(str) }),
}, ['total', 'kind', 'n', 'cal_kind', 'short', 'level', 'ord_method', 'also_in']);

export const SeriesC = obj({
  id: str, kind: lit('series', 'teacher_folder'), src, speaker_id: nul(int), work: nul(str), section_scope: arr(str), label: str,
  label_parts: arr(str), hm_category_id: nul(int), units: nul(int), count: int, hours: num, r: arr(int), order: lit('section', 'part'),
  links: arr(obj({ id: str, tier: lit('A', 'B'), share: num, files_matched: int })), path: str,
  lang: nul(lang), segments: nul(arr(obj({ id: int, label: str, seg: nul(str) }))), series_no: nul(int), series_note: nul(str),
  name: nul(str), name_method: nul(lit('source', 'drive_folder', 'piece_label', 'folder_map', 'title_map', 'hand', 'playlist', 'transcript', 'hm_path', 'otzer_work_lang', 'teacher_folder', 'hm_path_work', 'hm_path_less_speaker', 'hm_shelf_speaker', 'otzer_subject_lang', 'site_category_subcategory', 'site_category', 'title_numbered_run', 'playlist_title', 'playlist_title_upload_year',
    'playlist_title_less_speaker', 'playlist_title_less_speaker_upload_year', 'built')),
  series_method: nul(lit('hm_series_label', 'hm_speaker_work', 'hm_class', 'hm_shelf', 'otzer_group', 'otzer_subject')),
  order_method: nul(lit('parsha_class_part', 'section_class_part', 'class_part')),
  start_section: nul(str), end_section: nul(str), sections_covered: nul(int), span_recordings: nul(int),
  span_method: nul(lit('members', 'scope')), series_ord: nul(int), series_ord_method: nul(lit('speaker_work_span')),
  mirror_of: str, mirror_method: lit('members_equal', 'members_subset'),
  shape: nul(lit('course', 'section', 'topic', 'occasion', 'recurring', 'collection')), shape_method: nul(lit('category_map', 'subcategory_map', 'playlist_map', 'playlist_rule', 'source', 'folder_subjects')),
  teacher: nul(obj({
    collection: str, folder_path: str, language: nul(lang), book: nul(str), series: nul(str), part_min: nul(int), part_max: nul(int),
    missing_parts: arr(int), course: obj({ path: str, name: str }),
    series_name: nul(str), series_no: nul(int), series_no_method: nul(lit('folder_name')), book_dibur: nul(str),
    book_year: nul(int), book_year_he: nul(str), book_year_method: nul(lit('book_name')),
    series_has_book: nul(bool), series_is_book: nul(bool),
  }, ['course', 'series_name', 'series_no', 'series_no_method', 'book_dibur', 'book_year', 'book_year_he', 'book_year_method',
    'series_has_book', 'series_is_book'])),
}, ['order', 'lang', 'segments', 'series_no', 'series_note', 'name', 'name_method', 'start_section', 'end_section',
  'sections_covered', 'span_recordings', 'span_method', 'series_ord', 'series_ord_method', 'series_method', 'order_method',
  'mirror_of', 'mirror_method', 'shape', 'shape_method']);

export const PieceC = obj(
  { sid: str, i: int, label_he: nul(str), owner: nul(str), year: nul(int), r: arr(int), speakers: arr(int), kind: lit('maamar', 'sicha', 'category', 'label'),
    label_year: nul(bool), ext_url: str, ext_src: lit('chabadorg', 'chabadlibrary'), work_method: str,
    section: str, section_method: lit('parent', 'recordings'), ord: int, ord_method: str },
  ['kind', 'label_year', 'ext_url', 'ext_src', 'work_method', 'section', 'section_method', 'ord', 'ord_method'],
);

export const ClusterC = obj({
  id: int, kind: lit('cross_site', 'hm_same_url', 'hm_same_md5', 'otzer_same_md5', 'hm_same_name', 'gurari_crosswalk', 'chasidut_match', 'ytchassidus_match', 'yoelchazara_match', 'drive_match'), members: arr(str), canonical: str,
  authors_differ: bool, langs_differ: bool, parts: (v, at, e) => void (v === true || fail(e, at, 'true', v)),
  canonical_method: lit('event_audio_longer'),
}, ['parts', 'canonical_method']);

export const UnitC = obj({
  uid: int, src: lit('hm', 'otzer'), title: str, speaker_id: nul(int), r: arr(int), hours: num, pdf: nul(str), courtesy: nul(str),
  courtesy_url: nul(str), match: nul(int), path: str, title_method: lit('source', 'parts_prefix', 'part1_marker', 'chelek_stem', 'speaker_parent', 'transcript'),
  class_method: lit('otzer_parts', 'chelek_run', 'hm_category'), l: nul(lang), work: nul(str), work_method: nul(lit('members_all', 'members_most')),
  piece_sid: nul(str), primary_parts: int, run: nul(obj({ no: int, of: int, method: lit('series_no', 'title_marker', 'uid_order') })),
}, ['title_method', 'class_method', 'l', 'work', 'work_method', 'piece_sid', 'primary_parts', 'run']);

/** series-retired.json (row 26). */
export const RetiredSeriesC = obj({ id: str, to: str, since: str, rule: str });

/** speakers-retired.json (2026-12-22). */
export const RetiredSpeakerC = obj({ id: int, path: str, to: str, reason: lit('merged', 'renamed') });

export const CourseC = obj({
  id: int, speaker_id: int, method: str, name: nul(str), work: nul(str), r: arr(int), missing_parts: nul(arr(int)), ord: int,
  key: str, subject: nul(str), year: nul(str), name_en: nul(str), name_en_method: nul(lit('subject_label', 'work_year_label')), cycle: str,
}, ['key', 'subject', 'year', 'name_en', 'name_en_method', 'cycle']);

export const BasiLeganiC = obj({ hemshech: str, cal: str, first_year: int, chapters: int, maamarim: arr(obj({ year: int, chapter: int, piece: str })) });

const textPair = arr(nul(str));
const links = arr(obj({ site: str, url: str }));
export const GuideC = obj({
  id: str, site: str, slug: str, speaker_id: int, piece_sid: str, by: textPair, title: textPair, line: textPair, overview: textPair, links,
  classes: arr(obj({ id: str, n: int, title: textPair, rough: bool })),
  chapters: arr(obj({
    n: int, sid: str, title: textPair, line: nul(textPair), overview: textPair, links, seconds: num, questions: arr(obj({ q: textPair, section: str })),
    terms: arr(obj({ key: str, term: textPair, gloss: textPair })),
    sections: arr(obj({
      key: str, on_text: bool, title: textPair, summary: nul(textPair), in_maamar: nul(textPair), opening: nul(str), starts: nul(obj({ id: str, s: num })),
      blocks: arr(obj({
        key: str, kind: lit('explanation', 'question', 'mashal', 'story', 'practice', 'aside', 'text'), title: nul(textPair), question: nul(textPair), text: nul(textPair), source: nul(textPair),
        audio: arr(obj({ id: str, s: num, e: num, role: lit('main', 'again', 'unclear') })),
        phrases: arr(obj({ he: str, tr: nul(str) })),
      }, ['phrases'])),
    })),
  }, ['sid'])),
}, ['by']);

export const HemshechC = obj({
  key: str, work: str, name: bilingual, years: bilingual,
  maamarim: arr(obj({ key: str, he: str, en: str, year: nul(int), when: nul(bilingual), basis: nul(str), uncertain: nul(str) })),
});

export const HmCategoryC = obj({
  id: int, title: str, parent: nul(int), lang: nul(lit('en', 'yi')), series_id: nul(int), script: lit('hebr', 'latn'), no: int,
}, ['script', 'no']);
export const OtzerTermC = obj({ id: int, title: str, parent: nul(int), taxonomy: lit('oz_litwork', 'oz_topic', 'oz_presenter', 'oz_lang') });

const entityBase = { he: nul(str), en: nul(str), n: arr(str), path: str, r: int };
export const SearchEntityC = union(
  obj({ k: lit('speaker'), id: int, ...entityBase }),
  obj({ k: lit('subject'), id: int, facet, ...entityBase }),
  obj({ k: lit('series'), id: str, ...entityBase }),
);

const tanyaClass = obj({ o: int, s: int, e: int });
const reading = nul(obj({
  label: bilingual, sids: arr(str), halachos: arr(obj({ he: str, en: str, chapters: arr(int), label_he: str })), brief: bilingual,
  portion: obj({ cycle: lit('regular', 'leap'), cycle_year: int, tyid: int, cal: arr(str), chapters: arr(tanyaChapter), r: arr(int), he: tanyaClass, classes: arr(tanyaClass) }, ['he', 'classes']),
}, ['halachos', 'brief', 'portion']));
const luachEvent = obj({
  desc: str, he: str, cat: str, chag: bool, erev: bool, day: nul(int), only: nul(lit('diaspora', 'israel')), sid: nul(str),
  name: bilingual, base: str, kinds: arr(str),
}, ['name', 'base', 'kinds']);
export const LuachC = obj({
  from: str, to: str,
  days: arr(obj({
    d: str, hy: int, cal: str, hd: bilingual, dm: bilingual, month: bilingual, parsha: arr(str), parsha_il: arr(str), named: arr(str),
    learning: obj({ rambam1: reading, rambam3: reading, tanya: reading }), events: arr(luachEvent),
  }, ['events', 'dm', 'month'])),
});

export const TanyaYomiC = obj({
  portions: arr(obj({
    tyid: int, cycle: lit('regular', 'leap'), ord: int, cal: arr(str), from: str, until: nul(str), chapters: arr(tanyaChapter), r: arr(int), he: tanyaClass, classes: arr(tanyaClass),
  }, ['he', 'classes'])),
  by_sid: rec(arr(int)),
});

const aids = rec(arr(obj({ kind: lit('text', 'guide', 'side'), href: str, name: arr(str), line: arr(str) })));
export const AidsC = obj({ subjects: aids, pieces: aids, recordings: aids, books: arr(obj({ work: str, href: str, texts: int, unit: arr(str) })) });

export const FollowChapterC = obj({
  sec: str, book: str, n: int, sids: arr(str), title_he: nul(str), part: nul(obj({ he: str, en: str })), page: nul(str), file: str, copyright: str, license: str, edition: obj({ en: str, he: str }), scan: bool, paras: int, verses: arr(int),
  classes: arr(obj({
    o: int, role: lit('main', 'runs_on'), on: str, stays: arr(arr(num)), visits: arr(obj({ s: num, e: num, p: int })), away: arr((v, at, e) => void ((Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'string') || fail(e, at, '[second, sec]', v))),
  }, ['on'])),
}, ['verses', 'scan']);

export const CalendarCountsC = obj({
  cal: rec(obj({ occasion: int, delivered: int, both: int })), parsha: rec(int),
  roles: rec(obj({ delivered: arr(int), both: arr(int) })), by_role: rec(obj({ about: int, said: int })),
}, ['roles', 'by_role']);
export const SpeakerSliceC = obj({ speaker_id: int, part: int, parts: int, rows: arr(RecordingDetailC) });
export const WorkSliceC = obj({ sid: str, slug: str, part: int, parts: int, subjects: arr(int), rows: arr(RecordingDetailC) });
