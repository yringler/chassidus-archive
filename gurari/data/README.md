# data/

These are the processed outputs. Large tables are sharded JSONL (format below); small ones are CSV (UTF-8 with a BOM) or JSON (UTF-8, Hebrew unescaped).

Everything under `catalog/` is rebuilt by `scripts/build_catalog.py` from the Drive crawl and size probe (not committed; how to recapture them is in [../raw/README.md](../raw/README.md)). Do not edit it by hand; fix the script and re-run it. In path order, rows are sorted with a natural sort (`Shiur 2` before `Shiur 10`). How the derived fields are worked out is in [../docs/catalog.md](../docs/catalog.md).

## Format: sharded JSONL tables

The large tables are stored as sharded JSONL so that no committed file is over 256 KB, in the same format as [otzer/data/](../../otzer/data/README.md) and [unified/data/](../../unified/data/README.md). `drive-sync/scripts/tables.py` writes and reads them (on top of `shards.py`, a verbatim copy of `unified/scripts/shards.py`), so every writer and reader uses one helper.

```
data/catalog/files/manifest.json              one row per Drive file (679 rows, 7 shards), key key = hash_key(drive_id)
data/catalog/files/ids-<min>-<max>.jsonl      ...
data/catalog/series/manifest.json             one row per folder holding files (93 rows, 1 shard), key key = hash_key(folder_drive_id)
data/audio/files/manifest.json                one row per synced file (5 rows so far, 1 shard), key key = hash_key(drive_id)
data/audio/header_survey/manifest.json        header facts for every gurari and baras file (878 rows, 5 shards), key key = hash_key(drive_id)
data/audio/source_probe_sample.json           25-file probe sample (small JSON, 83 KB)
data/audio/normalize_sample.json              25-file normalize sample (small JSON, 114 KB)
data/catalog/folders.csv                      every Drive folder (small; committed CSV with BOM)
data/audio/sync_log.csv                       one line per real sync run (small; appended)
data/overrides.json                           human decisions
data/sync_state.json                          the scrape point: when Drive was last crawled, and how to resync
data/export/                                  gitignored: full CSV exports (see below)
```

- **A table** is a folder holding `manifest.json` plus shards named `ids-<key_min>-<key_max>.jsonl`. One record per line, UTF-8 **without** BOM, LF line ends, written as `json.dumps(r, ensure_ascii=False, separators=(',',':'))`. Every record has every column, in the manifest's `fields` order; a missing value is `null`, an empty text is `""`; numbers stay numbers, `warnings` stays a list and `ok` a boolean.
- **The key column `key`** is the first column of every record: `key = int(sha1(<id>)[:10], 16)`, a 40-bit integer from the row's string id, the `hash_key` rule of `unified/scripts/ids.py`. The id is `drive_id` for files, audio files and the header survey, and `folder_drive_id` for series (`folder_path` is empty for the root, so it cannot be hashed). The id itself stays a column and is still the stable key to join on; `key` exists because shards need an integer to sort and range by. The writer fails on a hash collision or a repeated id.
- **Order.** Records are sorted by `key`, which scatters them. To get the old order (by path, natural sort), load with `tables.load(project_dir, "files")` (or `"series"`, `"audio_files"`), which re-sorts.
- **Caps.** A shard is at most 256 KB and a line at most 2,000 characters; a manifest at most 40 KB. Catalog and audio file tables hold 100 rows per shard (their rows run to about 1,500 characters), series and the header survey 200. The writer checks the caps before writing anything; `python3 drive-sync/scripts/tables.py verify --project gurari` re-checks every table (sizes, hashes, row counts, key order, `key` = hash of the id).
- **manifest.json** has no timestamps, so a rebuild from the same captures gives identical bytes. Fields: `dataset` (the folder name), `key` and `sorted_by` (`key`), `format` (`jsonl`), `shard_rows`, `rows`, `bytes`, `fields` (column order), `built_by` (the writing script), and `shards`: per shard `file`, `rows`, `key_min`, `key_max`, `bytes`, `sha256`.
- **CSV.** Full CSV exports (UTF-8 with BOM, `warnings` joined with `; `, booleans `yes`/`no`, `null` empty) of `files`, `series` and `audio_files` are written to the gitignored `data/export/` by every build and sync, or on demand with `python3 drive-sync/scripts/tables.py export --project gurari`. They have the old columns (no `key`) and the old row order, byte for byte what used to be committed as `catalog/files.csv`, `catalog/series.csv` and `audio/files.csv`.
- **In R2** the catalog stays one JSON file per table: `gurari/catalog/files.json` and `series.json`, the rows in path order without `key`. `files.json` adds one column the committed shards lack, `public_url` (as in `audio/files` below; empty unless the manifest records the file as uploaded). It is left out of the shards because percent-encoded Hebrew would push rows past the 2,000-character line cap. Public read: `https://chassidus.torahlearningtools.com/gurari/catalog/files.json`.

```sh
# One file by drive_id (key is first on the line, drive_id second)
grep -rh '"drive_id":"1w4Fb1w_JiPwjj4vsmXo77F7HGfUpqhAW"' gurari/data/catalog/files/
# Which shard holds a drive_id
python3 -c "import sys; sys.path.insert(0,'drive-sync/scripts'); import tables; k=tables.hash_key('1w4Fb1w_JiPwjj4vsmXo77F7HGfUpqhAW'); import json; m=json.load(open('gurari/data/catalog/files/manifest.json')); print(next(s['file'] for s in m['shards'] if s['key_min']<=k<=s['key_max']))"
```

```python
import sys; sys.path.insert(0, 'drive-sync/scripts')
import tables
files = tables.load('gurari', 'files')         # list of dicts, in path order, with `key`
series = tables.load('gurari', 'series')
audio = tables.load('gurari', 'audio_files', default=[])
```

## catalog/files/ — one row per Drive file (679 rows)
| Column | Meaning |
|---|---|
| `key` | `hash_key(drive_id)`: the integer shard key (see Format above). Derived; join on `drive_id` |
| `drive_id` | Google Drive file ID. Stable across renames and moves; the primary key |
| `drive_url` | Link to the original file's page in Google Drive (`https://drive.google.com/file/d/<drive_id>/view`). The original is kept only in Drive |
| `drive_download_url` | Direct download URL of the original bytes, no sign-in; `confirm=t` skips Drive's virus-scan page for large files |
| `drive_path` | Full path under the shared root, including the filename, with segments sanitized (see the R2 key rules below) |
| `folder_path` | `drive_path` without the filename |
| `filename` | Filename exactly as Drive shows it |
| `ext` | Extension, lowercased (`mp3`, `wav`) |
| `drive_icon_type` | MIME type of the icon Drive shows (`audio/mpeg`, `audio/mp3`, `audio/wav`, `application/pdf`) |
| `drive_modified_raw` | Drive's "last modified" text as crawled: `M/D/YY`, or `Mon D` for the current year |
| `drive_modified` | The same date as ISO `YYYY-MM-DD`. A `Mon D` date is put in the crawl year, or the year before if that would be after the crawl date |
| `size_bytes` | File size from the download endpoint's `Content-Range` |
| `served_content_type` | `Content-Type` the download endpoint sends |
| `collection` | Top-level folder name, verbatim |
| `language` | `yi`, `en` or `he`, from the folder names, or heard in the audio. Empty when neither gives one |
| `language_method` | `folder_name`; `audio_lid`, `audio_tiebreak`, `audio_lid_v3`: heard in the audio (`../../transcripts/data/lang/`, applied 2026-12-22 by `../../transcripts/scripts/lang_apply.py`; see [its doc](../../transcripts/docs/apply.md)), which win over the folder; `owner_override` (an override file); empty with no language |
| `language_catalog`, `language_catalog_method`, `language_held` | The folder's value and method before the audio (equal to `language` where the audio did not change it); `language_held` true where the folder says Yiddish and the audio Hebrew, the folder's value kept until a transcript settles it (none on 2026-12-22) |
| `language_label` | The Hebrew word that set `language` (`אידיש`, `אנגלית`) |
| `audience` | `אנ"ש`, `ישיבה` or `קהל` (a public shul class). Empty when the folders don't say |
| `track` | `עיון` (in-depth) or `גירסא` (straight reading), from the two `אנגלית - אנ"ש` collections. Empty elsewhere |
| `venue` | Place named in the collection: `היכל מנחם מונסי` or `נייאק` |
| `subject` | Broad category: `תניא`, `מאמרים`, `לקוטי שיחות`, `הדרנים` (the Rebbe's hadran on the Rambam), `מועדים`, `גמרא`, `שונות` |
| `book` | The work studied, normalized so it matches across collections (`''` written as `"`, `ד"ה` dropped, re-teach year in brackets dropped). For a standalone maamar this is the maamar's heading and year |
| `series` | Name of the folder the file sits in, verbatim |
| `perek` | Tanya chapter(s) (סימן for אגרת הקודש), Tanya books only: `7`, a range `18-25`, or `3,5`. From the file name (`Perek 7 (2)`, `Perek 3 (2). Perek 4 (1)` → `3-4`, `Perokim 1-12`, `פרקים יח-כה`), else the folder name (`אגרת הקודש סימן כו` → `26`; `פרקים יח ואילך` names none), else the file's tier A/B HM match (`perek` then listed in `inferred_fields`). As in `../baras/` |
| `part_number` | Shiur number parsed from the filename (`Shiur 9`, `שיעור 6`, `שעור1`, `7.mp3`, `MG 16`). Empty when the name has none |
| `part_ref` | What follows the number, outer brackets removed: pages or sections (`1-6`, `2a`, `Perek 4 (2)`), a Hebrew date, or a note (`missing`) |
| `recorded_date` | ISO date from `SoundRecord-YYYY-MM-DD-…` filenames. Empty otherwise |
| `hebrew_date` | Hebrew date or year the file name gives for the class (`23 Shevat 5782`, `9 Nissan 5782`, `5779` from `(5779)`), as written. Never converted. As in `../baras/` |
| `taught_year` | Integer Hebrew year the class was given: the year of `hebrew_date`, else a bracketed re-teach year on the file or a folder (`(תשפ"ו)`, `(ה'תשפ"ד)`, `(תש"פ)`; a bracket holding only a year, 5700 or later). The maamar's own year in `book` is never a teaching year (rule B3 keeps it in `book` and `u_year`) |
| `class_date` | ISO date the class was given: `recorded_date`, else the Gregorian day of a full `hebrew_date` (day, month and year). Empty otherwise. Derived; see [Derived columns](#derived-columns) |
| `class_time` | `HH:MM` on the recorder's clock, from the same file-name time stamp as `recorded_date`. Empty otherwise |
| `class_date_method` | How `class_date` was set: `file_name` (a recorder's time stamp in the file name), `hebrew_date` (converted from `hebrew_date`), or empty |
| `title` | Human title: `<series without leading "N. "> - שיעור N (part_ref)`, or the series plus the cleaned filename when there is no number |
| `u_rebbe`, `u_work`, `u_section`, `u_parsha`, `u_cal`, `u_year`, `u_genre`, `u_piece` | Links to `../unified/`: that project's subject ids (sids) for the facets of the same name (`rebbe`, `work`, `section`, `parsha`, `cal`, `year`, `genre`, `piece_sid` in `unified/data/recordings/`), several joined with `;`. Empty when nothing applies. Every sid but a piece id exists in `unified/data/subjects/` (the build asserts it); piece ids follow unified's `piece_sid` rule. From `unified_map.json` plus per-row rules; see [../docs/catalog.md](../docs/catalog.md#links-to-unified). Our Hebrew labels are not changed |
| `r2_audio_key` | `gurari/audio/` + `drive_path` with the extension replaced by `.mp3`. Where the normalized audio goes. Empty for non-audio files. Unique |
| `inferred_fields` | Derived fields that are a guess rather than read off a folder name (`subject`, `audience`, `perek` from the HM crosswalk, `u_piece` where `unified_map.json` marks it a guess) |
| `flags` | Semicolon list of anomalies, see below |
| `notes` | Free text explaining the flags (which file it duplicates, what the filename says is missing, etc.) |

**R2 key rules.** Path segments keep their Hebrew and their quote characters. The only changes are: control characters removed, runs of whitespace collapsed to one space, each segment trimmed, and `\` or `/` inside a name replaced with `-`. If two rows would get the same audio key (same name in one folder, or `x.wav` beside `x.mp3`), every one of them gets ` [<first 8 characters of drive_id>]` inserted before `.mp3`, and the flag `duplicate_name`. The script asserts that the key column is unique. Originals are not copied to R2; they stay in Google Drive.

**Flags.**
| Flag | Meaning |
|---|---|
| `duplicate_name` | Another file in the same folder has the same name (or the same stem with a different audio extension); keys carry the ID suffix |
| `same_size_duplicate` | Another file of the same extension has exactly the same byte size. Very likely the same file uploaded twice; `notes` names it |
| `likely_same_recording` | A WAV and an MP3 with the same part number whose sizes differ by the 1411.2/128 kbps ratio (±0.2%). The MP3 is probably an encode of the WAV |
| `mislabeled_type` | Name says audio but the served type or the Drive icon says otherwise |
| `no_size` | The size probe failed |
| `probe_failed` | The size/type probe got no usable answer (an error, an HTML page, or no `Content-Range`). The row keeps its audio key unless its extension is plainly not audio, and the sync leaves it alone until a probe succeeds |
| `unsorted_folder` | Under a folder whose name says it is not yet organized (`לא מסודר`, `לא כ"כ מסודר`) |
| `name_says_missing` | The filename itself says part of the shiur, or another shiur, is missing |
| `no_part_number` | No shiur number could be parsed from the filename |
| `no_language` | No folder on the path names a language |

## catalog/series/ — one row per folder that directly holds files (93 rows)
| Column | Meaning |
|---|---|
| `key` | `hash_key(folder_drive_id)`: the integer shard key |
| `folder_path` | Folder path; joins to `files.folder_path` |
| `folder_drive_id` | Drive ID of the folder |
| `folder_drive_url` | Link to the folder in Google Drive |
| `collection`, `language`, `language_label`, `audience`, `track`, `venue`, `subject`, `book`, `series` | As in `files` |
| `perek` | The chapter(s) the folder name gives (`אגרת הקודש סימן כו`, `... פרקים ד-ה`); empty otherwise |
| `series_name` | `series` without a leading sort number `N. ` (`5. ביום השמיני תרס"ו` → `ביום השמיני תרס"ו`) |
| `series_no` | That sort number (`5`), for the folder's place in its collection; empty when the name has none. `series_no_method` is `folder_name` when it is set |
| `book_dibur`, `book_year`, `book_year_he` | `book` split at a trailing Hebrew year: the opening words (`באתי לגני`), the year as an integer (`5711`) and as written (`תשי"א`). With no trailing year, `book_dibur` is `book` and the other two are empty. `book_year_method` is `book_name` when the year is set |
| `series_has_book`, `series_is_book` | Whether `series_name` already contains `book`, and whether it is `book` itself (quotes and spaces unified, a leading `ד"ה` dropped); empty when there is no `book`. The sites use them to decide whether to print the book beside the folder's name |
| `u_rebbe` … `u_piece` | As in `files`, from the folder's labels only (no per-file chapter, date or file-name entry) |
| `file_count` | Files directly in the folder |
| `audio_count` | Of those, files with an `r2_audio_key` |
| `total_bytes` | Sum of `size_bytes` |
| `numbered_count` | Files with a `part_number` |
| `part_min`, `part_max` | Lowest and highest `part_number` |
| `missing_parts` | Numbers from 1 to `part_max` that no file has, comma-separated |
| `duplicate_parts` | Part numbers that occur more than once |
| `first_modified`, `last_modified` | Earliest and latest `drive_modified` of the files |
| `flags` | Semicolon list: `unsorted_folder`, `part_gaps`, `duplicate_parts`, `mixed_numbering` (some files numbered, some not), and any file flag of `duplicate_name`, `same_size_duplicate`, `likely_same_recording`, `mislabeled_type` found in the folder |

## catalog/folders.csv — every Drive folder (108 rows, including the root)
| Column | Meaning |
|---|---|
| `drive_id` | Drive folder ID |
| `path` | Folder path; empty for the shared root |
| `name` | Folder name as Drive shows it |
| `depth` | 0 for the root, 1 for collections |
| `drive_modified_raw`, `drive_modified` | As in `files` |
| `child_count` | Entries Drive listed in the folder at crawl time |
| `subfolder_count`, `file_count` | Direct subfolders and direct files |
| `file_count_recursive` | Files anywhere under the folder |
| `bytes_recursive` | Sum of their sizes |

<a id="derived-columns"></a>
## Derived columns (pipeline d1-6)

Facts the sites need that the Drive gives only as text in a file or folder name. The sites never parse names (`../../AGENTS.md`, "Data first"), so the catalog build does it once, in `../../drive-sync/scripts/derived_fields.py` (shared with the other teacher catalog, tested by `../../drive-sync/tests/test_derived_fields.py`, which also checks that the committed tables match the rule). Each is computed after `overrides.json` is applied, so a corrected source column is what is parsed, and each records how it was set in a `*_method` column (empty = not set), so a reader can tell a value read off a name from a missing one.

| Column(s) | Source column | Rule | Why the Drive cannot give it directly |
|---|---|---|---|
| `class_date`, `class_time`, `class_date_method` (files) | `recorded_date` and the file name's time stamp; `hebrew_date` | a recorder's time stamp wins (`file_name`); else a `hebrew_date` that is exactly `<day> <month> <year>` is converted to the Gregorian day by the arithmetic Hebrew calendar (`hebrew_date`). A bare year (`5779`) or a day without a year (`14 Kislev`) gives no date. Plain `Adar` in a leap year is ambiguous and gives none | Drive has no recording date; the file name is the only record |
| `series_name`, `series_no`, `series_no_method` (series) | `series` | a leading `<digits>. ` is the sort number; the rest is the name | the folder's place in its collection exists only as that prefix |
| `book_dibur`, `book_year`, `book_year_he`, `book_year_method` (series) | `book` | a trailing `ת…"X` year (gershayim) is the maamar's year, counted by gematria (final letters at their value); the words before it, a leading `ד"ה` dropped, are the opening words | a maamar's heading and year are one folder name |
| `series_has_book`, `series_is_book` (series) | `series_name`, `book` | substring and equality after unifying quotes and spaces and dropping `ד"ה` | — |

**[V]** (2026-12-11 capture, unchanged from 2026-12-10): `class_date` on 105 of 679 files: 97 `file_name` (`SoundRecord-YYYY-MM-DD-HH-MM-SS`), 8 `hebrew_date` (`23 Shevat 5782` → 2022-01-25 … `11 Nissan 5782` → 2022-04-12; the one bare year, `5779`, gives none). `series_no` on 12 of 93 folders (the `המשך תרס"ו` folders, `1.` … `7.`). `book_year` on 64 folders (`באתי לגני תשי"א` → 5711; `המשך תרס"ו` → 5666, a hemshech's year; `הדרן על הרמב"ם תשמ"ו` → 5746); the other 29 have a book with no year (`דרך מצותיך`, `לקוטי אמרים`) or none. `series_has_book` true on 66 (53 of them `series_is_book`), false on 25, empty on 2. The conversion agrees with ICU's Hebrew calendar on every day of 5600–5900.

The site build carries these through as `teacher.class_date` / `class_time` / `class_date_method` and `Series.teacher.series_name` … `series_is_book` (`../../sites/docs/data-layer.md`, "Teacher catalog fields").

<!-- The audio/... sections are added by the audio pipeline. -->

## unified_map.json — hand-made map to unified/ subject ids

Our distinct labels (`subject|book`, a `series` folder name, a file name) → sids, plus what to derive (the maamar year and piece id from `book` or `series`, chapter and volume sections). Read by `scripts/build_catalog.py` through `../drive-sync/scripts/unified_link.py`, whose docstring defines the entry keys. Every sid in it must exist in `../unified/data/subjects/` or `../unified/data/vocab/`, or the build fails. `gaps` lists what has no sid. Kept under 40 KB.

## overrides.json — human decisions, re-applied on every catalog build
The catalog is regenerated from a fresh Drive crawl on every sync, so decisions are kept here and not in the generated tables. See the docstring of `drive-sync/scripts/overrides.py` for the full format.
- `folders.<folder_path>` and `files.<drive_id>` take `set` (field → value; a file entry beats a folder entry), `exclude` (true = keep the row, but don't upload it, and remove it from R2), `ack_flags` (flags a person has reviewed) and `note`.
- Identity, Drive and R2-key fields can't be overridden; the build fails if you try. An entry whose file or folder no longer exists in Drive prints a warning.

Columns that overrides add to `files` (`series` gets the last three):
| Column | Meaning |
|---|---|
| `excluded` | `yes` if a person excluded the file; the sync skips it and deletes any uploaded copy |
| `acked_flags` | Flags a person has reviewed. They stay in `flags` but leave the TODO.md queue |
| `overridden_fields` | Which derived fields came from overrides.json rather than the builder |
| `override_note` | The reason recorded with the decision |

## audio/files/ — sync status, one row per synced Drive file

Written by `drive-sync/scripts/sync.py` at the end of every real (non-dry) run, from the R2 manifest (`<r2_prefix>catalog/manifest.json`, the record of what is uploaded). There is one row per `drive_id` the sync has handled: uploaded, skipped as not audio, or failed. Files not yet synced have no row. `drive-sync/scripts/build_todo.py` reads it for the audio triage of the review queue (`ok`, `status`, `quarantined`, `warnings`, and the source duration, sample rate and channels for the clipped fraction). In the shards `warnings` is a list and `ok`/`quarantined`/`correction_pass` are booleans; in the CSV export `warnings` is joined with `; ` and booleans are `yes`/`no`. Rows written before the sync recorded them have no `attempts`, `quarantined` or `source_drive_last_modified` column yet; the next real run writes every column. The manifest schema is in [drive-sync/docs/sync.md](../../drive-sync/docs/sync.md).

| Column | Meaning |
|---|---|
| `key` | `hash_key(drive_id)`: the integer shard key |
| `drive_id` | Google Drive file ID; joins to `catalog/files.drive_id` |
| `drive_path` | The file's Drive path when it was last synced |
| `status` | `uploaded` (normalized MP3 is in R2), `skipped` (not audio; nothing uploaded) or `failed` (nothing uploaded yet; retried on the next run). A failed update of an uploaded file stays `uploaded`, with `last_error` |
| `r2_audio_key` | Key of the normalized MP3 in R2. Empty unless `uploaded` |
| `public_url` | Public URL of the normalized MP3: `public_base_url` from `sync.json` + `r2_audio_key`, percent-encoded per path segment (`drive-sync/scripts/project.py` `public_url`). Set only when `uploaded` |
| `ok` | `normalize()`'s verdict: false when 1 s or more of the source could not be decoded (the salvaged rest is still uploaded), and always false for `skipped`/`failed` |
| `warnings` | The normalizer's warnings (clipped source, low sample rate, partly damaged, loudness off target…), or `skipped: …` for a skipped file |
| `skip_reason` | Why a file was skipped, e.g. `source is not decodable audio (not_audio:pdf)` |
| `last_error` | The last processing error. For an `uploaded` file, the R2 copy is from the previous source version and the update is retried next run |
| `attempts` | Failures in a row on the current source version; reset when the source changes |
| `quarantined` | `True` after 3 failures on the same source: later runs skip it until the source changes or the sync runs with `--retry-quarantined` |
| `missing_since` | When the sync first saw that an uploaded file had disappeared from Drive. It stays in R2 unless the sync runs with `--prune` and the file is still missing on a crawl at least 24 h later with its folder still listed |
| `source_format` | Format sniffed from the bytes: `mp3`, `wav`, `mp4`, `amr`, or `pdf`/`html`/… for skipped files |
| `source_codec`, `source_sample_rate`, `source_channels`, `source_bit_rate` | From ffprobe on the downloaded original |
| `source_duration_s` | Decoded duration of the original, seconds |
| `source_drive_last_modified` | The `Last-Modified` header Drive served for the original (second precision). A change means the file was replaced, even with the same size and date |
| `source_size_bytes`, `source_sha256` | Size and SHA-256 of the downloaded original (the size equals `catalog/files.size_bytes`; the sync checks this) |
| `source_loudness_I`, `source_true_peak` | Original's integrated loudness (LUFS) and true peak (dBTP) |
| `output_duration_s`, `output_size_bytes`, `output_sha256` | The uploaded MP3 |
| `output_loudness_I`, `output_true_peak` | The uploaded MP3's loudness (target −18 LUFS ±1) and true peak |
| `channel_strategy` | `mix` (downmix to mono), `left`/`right` (one channel used), `native` (kept stereo) |
| `loudness_mode` | `linear_gain` or `loudnorm_dynamic` |
| `correction_pass` | True if a second encode was needed to land on the loudness target |
| `normalizer_version` | `normalize_audio.VERSION` that made the output. A different current version makes the sync re-encode |
| `synced_at` | UTC time of the last change to this row |

## audio/sync_log.csv — one row per real sync run (appended)

| Column | Meaning |
|---|---|
| `started_at`, `finished_at` | UTC, ISO 8601 |
| `elapsed_s` | Wall time of the run |
| `args` | Command-line arguments |
| `normalizer_version` | `normalize_audio.VERSION` during the run |
| `catalog_files` | Rows in `catalog/files/` |
| `manifest_before`, `manifest_after` | Entries in the R2 manifest before and after |
| `planned` | Planned actions, `action=count;…`: `new`, `retry`, `changed`, `reencode`, `move`, `retag`, `move_retag`, `delete_excluded`, `delete_not_audio`, `delete_pruned`, `check_excluded` (excluded but never recorded as uploaded: remove any stray object at its key), `drop`, `noop`, `skipped_unchanged`, `excluded`, `kept_deleted`, `kept_not_audio` (no longer audio by name/type; kept without `--prune`), `quarantined`, `probe_failed` (size probe failed; left alone), `reappeared` |
| `done` | Outcomes, `outcome=count;…`: the action names, plus `skipped` (not audio), `unchanged_source` (Drive date changed but the bytes did not, so no re-encode), `deleted`, `dropped`, `excluded` (`check_excluded` found nothing to remove), `failed`, `not_started` / `not_uploaded` (the run was aborted or lost its lock before the file started or before its upload) |
| `failed` | Files that failed this run (they are retried next run, until quarantined) |
| `bytes_downloaded`, `bytes_uploaded` | Bytes fetched from Drive and written to R2 |
| `audio_hours_encoded` | Hours of source audio encoded this run |
| `stopped_early` | `yes` if `--max-hours` or a signal stopped the run before all planned jobs started |

## audio/source_probe_sample.json — survey of 25 sample source files (gurari and baras)

Written by `scripts/audio_sample_run.py` (probe step) using `drive-sync/scripts/normalize_audio.py`. Metadata only, no audio bytes. Why each file was picked is in `drive.why_sampled`; findings are in [../docs/audio-normalization.md](../docs/audio-normalization.md).

Top level: `generated_by`, `module`, `tool_versions` (ffmpeg/ffprobe version lines, libav* versions, LAME and soxr library versions, Python), `files` (list).

Each entry of `files`:

| Field | Meaning |
|---|---|
| `drive.project` | `gurari` or `baras`: which archive the file belongs to |
| `drive.drive_id`, `drive.name`, `drive.path` | From that project's Drive crawl (its `raw/README.md`; the same values as `catalog/files`) |
| `drive.name_extension` | Extension in the Drive name, lowercased; `null` when the name has none (a few baras files) |
| `drive.icon_type` | MIME type of Drive's icon |
| `drive.served_content_type`, `drive.drive_size` | From the size probe (as `catalog/files.served_content_type`, `size_bytes`) |
| `drive.drive_modified` | Drive's date text as crawled |
| `drive.why_sampled` | Why this file is in the sample |
| `probe_seconds` | Wall time `probe()` took, run 4 at a time |
| `probe` | The return value of `normalize_audio.probe()`, with `path` set to `null`. Fields below |

`probe` fields (also what `normalize()` returns as `source` and `output`):

| Field | Meaning |
|---|---|
| `size`, `sha256` | Bytes and SHA-256 of the file |
| `sniffed_format` | Format read from the bytes, not the name: `mp3`, `wav`, `mp4` (M4A/AAC), `amr`, `aiff`, `ogg`, `flac`, `matroska`, `aac` (ADTS), `asf`, `caf`; or a non-audio kind `pdf`, `html`, `zip`, `playlist`, `unknown` |
| `is_audio` | True when ffmpeg decoded at least one sample |
| `issues` | Short codes for everything notable, listed in the table below |
| `container`, `codec`, `sample_rate`, `channels`, `channel_layout`, `bit_rate` | From ffprobe (first audio stream). `bit_rate` in bit/s |
| `streams` | Counts of `audio`, `video` and `attached_pic` streams |
| `bitrate_mode` | `CBR` or `VBR` (MP3: from the bitrate of every frame), `lossless` (PCM/FLAC), else `null` |
| `duration_declared` | Seconds a player is likely to show. `duration_declared_source` says where it came from: `xing` (MP3 Info/Xing frame count), `ffprobe_estimate_from_bitrate` (MP3 without one: size ÷ bitrate), `wav_header`, `amr_frame_count`, `container_header` (MP4 etc.) |
| `duration_decoded` | Seconds of audio ffmpeg actually decoded (sample count ÷ sample rate) |
| `decode_errors` | `count` and `first` (up to 10) of ffmpeg's error-level messages while decoding with `-err_detect ignore_err`; `warnings_count` / `first_warnings` for warning-level ones (harmless ones such as "Estimating duration from bitrate" are left out) |
| `lost_audio_estimate_s` | Estimate of seconds of audio lost or damaged: the largest of (structural duration − decoded duration), (decode errors × one frame), (non-zero junk bytes ÷ byte rate). 0 for a clean file |
| `mp3` | MP3 only, from a pure-Python frame walk: `audio_frames`, `versions` (`MPEG1 L3`, `MPEG2 L3`…), `sample_rates`, `channel_modes`, `bitrate_histogram_kbps` ({kbps: frames}), `bitrate_mode`, `avg_bitrate_kbps`, `xing` ({`type` `Xing`/`Info`, `frames`, `bytes`, `toc`, `quality`} or `null`), `vbri`, `lame` ({`encoder`, `delay`, `padding`} from the LAME/Lavc tag), `junk_bytes` (non-zero bytes between frames that are not audio), `zero_padding_bytes` (zero runs, e.g. after an ID3 tag; harmless), `junk_regions` (first 10 {`offset`, `bytes`}), `midstream_tags` (ID3/APE/RIFF signatures found inside the audio, a sign of concatenated files), `duration_structural` (frames × samples per frame ÷ rate, minus LAME delay+padding), `frame_duration_s` |
| `wav` | WAV only: `fmt` (the header fields as written), `chunks`, `data_bytes_header`, `data_bytes_present`, `duration_from_data`, `duration_players_may_show` (data bytes ÷ the header's byte_rate, which is what a player trusting a wrong byte_rate shows), `issues` (`block_align_wrong`, `byte_rate_wrong`, `riff_size_mismatch`, `data_truncated`, `data_size_unset`), `info_tags` |
| `amr` | AMR only: `variant` (`AMR-NB`/`AMR-WB`), `frames`, `frame_types` ({mode: count}), `truncated_last_frame`, `duration_structural` (frames × 20 ms) |
| `tags` | `id3v2`: list of ID3v2 tags at the start of the file, each with `version`, `size`, `padding_bytes`, `pictures`, `picture_bytes`, `issues`, and `frames` ({`id`, `size`, `encoding` `latin1`/`utf16`/`utf16be`/`utf8`, `value` (first 300 chars), `lang`/`desc` for COMM and TXXX, `mime` for APIC, `issues`}). `id3v1`: the 128-byte trailer decoded ({`title`, `artist`, `album`, `year`, `comment`, `genre_index`, `track`, `version`}) or `null`. `ape`, `lyrics3`: present or not. `riff_info` (WAV LIST/INFO), `container_tags` (MP4 etc., from ffprobe). `issues`: tag problems, see below |
| `channels_analysis` | `classification`: `mono`, `dual_mono` (two identical channels, side ≤ −40 dB below mid), `near_mono_stereo` (side between −40 and −3 dB below mid: one voice picked up by two mics or joint-stereo noise), `real_stereo` (side within 3 dB of mid), `dead_channel` (one channel ≥ 20 dB quieter), `multichannel`. `L_rms_db`, `R_rms_db`, `mid_rms_db`, `side_rms_db` (RMS of L, R, (L+R)/2, (L−R)/2 in dBFS), `side_minus_mid_db`, `encode_strategy` (`mix` = downmix to mono, `left`/`right` = use one channel, `native` = keep stereo) |
| `loudness` | EBU R128 of the signal that would be encoded (`measured_on`: `mono`, `mono_downmix`, `native_channels`, `left_channel`, `right_channel`): `I` integrated LUFS, `TP` true peak dBTP, `LRA` LU, `threshold` (relative gate, LUFS) |
| `peak_dbfs` | Sample peak of that signal |
| `clipped_samples` | Samples at 0 dBFS (after conversion to 16-bit), summed over channels |
| `background_lufs_p10` | 10th percentile of the 400 ms momentary loudness (gaps between words): a rough background-noise level |
| `snr_estimate_db` | `loudness.I − background_lufs_p10`. Below 15 dB the file gets the `noisy` issue |
| `silence` | Runs of ≥ `min_s` (2 s) below `threshold_db` (−50 dBFS): `leading_s`, `trailing_s`, `internal_count`, `internal_total_s`, `longest_internal_s`. Reported only; nothing is trimmed |

Issue codes in `issues`: `not_audio:<kind>`, `no_audio_stream`, `decode_failed`, `decoded_zero_samples`, `decode_errors`, `junk_bytes_between_frames`, `tags_inside_audio_stream`, `mixed_sample_rates`, `no_xing_header` (CBR MP3 without an Info frame: players estimate the duration from size), `no_xing_header_vbr` (VBR without one: players show a wrong duration and seek badly), `xing_frame_count_wrong`, `wav:<issue>`, `declared_duration_mismatch` (declared and decoded differ by more than max(1 s, 1%)), `has_video_stream`, `attached_picture`, `true_peak_over_0dBFS`, `clipping` (more than 0.01% of samples at full scale), `leading_silence` / `trailing_silence` (≥ 5 s), `low_sample_rate` (< 32 kHz), `very_quiet` (I < −35 LUFS), `noisy`, `channels:<classification>` for `dual_mono`, `dead_channel`, `real_stereo`, and `tag:<issue>`: `multiple_id3v2_tags`, `embedded_picture`, `id3v1_present`, `id3v1:<text issue>`, `riff_info_tags`, `junk:empty_value`, `junk:zero_date` (`0000`), `junk:title_has_file_extension`, `junk:trial_software_tag` (encoder field reads "… Trial Version"), and text problems `text:replacement_char`, `text:question_marks_lossy_conversion` (`???` where Hebrew used to be), `text:control_chars`, `text:utf8_hebrew_read_as_latin1`, `text:cp1255_hebrew_read_as_latin1` (mojibake).

## audio/normalize_sample.json — `normalize()` run over the same 25 files

Written by `scripts/audio_sample_run.py` (normalize step). Outputs went to a scratch directory and were deleted; only these facts are kept.

Top level:

| Field | Meaning |
|---|---|
| `target` | `normalize_audio.TARGET`: the output spec |
| `tool_versions` | As above. Output bytes are only reproducible with the same ffmpeg, LAME and soxr versions |
| `timing` | `jobs` (files run in parallel), `wall_seconds`, `audio_hours` (decoded source audio), `wall_seconds_per_audio_hour` (throughput at that parallelism), `sum_per_file_seconds`, `per_file_seconds_per_audio_hour` (single-file cost, roughly CPU seconds since each ffmpeg is single-threaded) |
| `determinism` | Files normalized a second time into a different path: `drive_id`, `first_sha256`, `rerun_sha256`, `identical`, `serial_seconds` (the rerun alone, nothing else running), `audio_seconds` |
| `files` | One entry per sample file, below |

Each entry of `files`:

| Field | Meaning |
|---|---|
| `drive` | Same as in `source_probe_sample.json` |
| `tags_in` | Tags passed to `normalize()` for this test (filename as title, folder as album, `drive:<id>` as comment); the real run takes them from the catalog |
| `error` | The `NormalizeError` message, or `null` |
| `seconds` | Wall time of `normalize()` (4 files ran at once) |
| `ok` | `normalize()`'s verdict: output written and verified, and less than 1 s of source audio lost |
| `warnings` | Human-readable warnings (damaged source, very quiet, noisy, clipped, upsampled, dropped channel, MP3 true-peak overshoot, unsupported tag value…) |
| `params` | What was done: the `TARGET` fields, `bitrate_kbps` and `channels` actually used, `channel_strategy`, `loudness_mode` (`linear_gain` = one fixed gain, `loudnorm_dynamic` = ffmpeg loudnorm's dynamic mode), `linear_gain_db`, `measured` (pass-1 `I`/`TP`/`LRA`/`threshold` fed to loudnorm), `loudnorm_offset` (the `offset` passed to loudnorm: pass-1 `target_offset`, plus the miss if a correction pass ran), `correction_pass` (true if loudnorm missed by more than 0.8 LU and the file was encoded a second time), `first_pass_output_I` (the first encode's loudness when a correction ran), `filter_chain` (the exact ffmpeg filter graph of the final encode), `loudnorm_reported_mode`, `tags_written` (ID3 frame → value), `output_full_scale_samples` (decoded output samples at 0 dBFS: MP3 overshoot) |
| `verification` | `passed`, `problems` (hard failures; empty when passed) and `loudness_within_tolerance` (output I within ±1 LU of the target: −16 LUFS when these samples were made, −18 from normalizer VERSION 2 on; a miss is a warning, not a failure) |
| `source`, `output` | Short probe summaries: `sniffed_format`, `is_audio`, `codec`, `sample_rate`, `channels`, `bit_rate`, `bitrate_mode`, `duration_declared`, `duration_decoded`, `lost_audio_estimate_s`, `loudness`, `peak_dbfs`, `clipped_samples`, `background_lufs_p10`, `snr_estimate_db`, `silence`, `issues`, `size`, `sha256`, `decode_error_count`, `channel_classification` |

`synthetic_tests`: the same per-file fields (without `drive` and `tags_in`, with `file` and `size` instead) for 7 hand-made test files. They are copies of one sample MP3 with 2 KB garbled (`small_damage`), 80 KB garbled (`big_damage`), 40 KB cut out (`hole`) or cut in half (`truncated`), plus a fake HTML page, an empty file and an `#EXTM3U` playlist, all named `.mp3`.

## audio/header_survey/ — header-level facts for every file (gurari 679, baras 199)

Written by `scripts/audio_header_survey.py`, which uses HTTP Range requests for the first 256 KB and the last 128 bytes of each file, so the audio itself is never downloaded. It is parsed with the same code as `probe()`. A sharded table (878 rows, 200 per shard; format above), one row per file of both projects; the former top-level `generated_by` is the manifest's `built_by`, and `projects` is the set of `project` values. A file whose fetch failed would have an extra `error` column (none did).

| Field | Meaning |
|---|---|
| `key` | `hash_key(drive_id)`: the integer shard key |
| `project`, `drive_id`, `name`, `path`, `size`, `served_content_type` | From that project's Drive crawl and size probe (`name`/`path` as Drive shows them; `size` and `served_content_type` as `catalog/files.size_bytes`, `served_content_type`) |
| `sniffed_format` | As in `probe` |
| `id3v2` | List of leading ID3v2 tags: `version`, `size`, `pictures`, `encodings` (text encodings used by its frames), `frame_ids`, `issues` (text problems found) |
| `id3v1` | True if the file ends in an ID3v1 tag |
| `first_frame` | First MPEG frame that is followed by another valid one: `offset`, `version` (`1`/`2`/`2.5`), `layer`, `sample_rate`, `bitrate_kbps`, `mode` |
| `xing`, `lame` | As in `probe.mp3`, read from that first frame; `null` if absent |
| `wav_fmt`, `wav_issues` | WAV `fmt` fields and header problems, as in `probe.wav` |
| `mp4_brand` | MP4 major brand (`3gp4` = phone recorder) |
| `est_duration_s` | Seconds. MP3: Xing frame count when present, else audio bytes × 8 ÷ the first frame's bitrate (exact for CBR). WAV: data bytes ÷ (rate × block size). `null` for MP4 and AMR, which need the whole file |
| `error` | Present only if the file could not be fetched or parsed |


## hemshech_maamarim.json — which maamar of a hemshech each file studies (pipeline d1-6)

Written by `scripts/hemshech_maamarim.py` (stdlib only; `--check` rebuilds in memory and compares) from `catalog/files/`, `catalog/folders.csv` and `../../unified/data/vocab/hemshechim.json`. Do not edit by hand. Small JSON, one row per line.

- `files`: one row per catalog file whose `u_work` holds `work:hemshech_samach_vav` or `work:hemshech_ayin_beis` (84, all Samach-Vav): `drive_id`, `hemshech`, `work`, `maamar` (a key of the unified list; null when nothing places the file), `method`, `matched`. The rule is unified's, imported from `../../unified/scripts/hemshech.py` (`Placer.place`) and documented with unified's `hemshech_maamarim/` in [../../unified/data/README.md](../../unified/data/README.md): opening words of `title` against the list's patterns, with `u_year`; then the first `u_piece`; then a pattern on the whole title. A teacher file has no HM categories. **[V]** 44 `opening`, 30 `title`, 9 `piece`, 1 `none` (`תרס"ו - על הסדר - Shiur Sikkum on the first 4 Maamorim`, a summary class across maamarim). The 75 files the hemshechim mini-site shows (the 9 yeshiva-Yiddish MP3 copies are excluded by `overrides.json`) land exactly where the site's own matching put them before d1-6.
- `folders`: one row per folder holding such a file (13): `folder_path`, `course_path` and `course_name`: the folder's ancestor at depth 3 in `folders.csv` (itself when it is shallower), i.e. collection / book / run of classes. The run `אנגלית - אנ"ש - עיון/המשך תרס"ו/תרס"ו - על הסדר` keeps one folder per maamar (`1. ד"ה יום טוב של ראש השנה תרס"ו` … `7. אלה תולדות נח תרס"ו`), so its 7 folders are one course; the 2024 re-teach (`… (ה'תשפ"ד)`) is another. A lookup in the folder tree, not a parse of the folder names. It replaces the hemshechim mini-site's "first three parts of the folder path" (`label_parts.slice(0, 3)`); same groups, **[V]** 5 courses.

## crosswalk/ — the same recordings on chassidus.com (HM) and in unified/

Written by `scripts/hm_crosswalk.py` (stdlib only; `--check` rebuilds in memory and compares) from `catalog/files/`, `audio/files/`, `audio/header_survey/`, `chassidus/data/catalog/` + `hosting/media_head/`, and `unified/data/recordings|series|transcript_priority/`. Method, windows and chance rates: [../docs/hm-crosswalk.md](../docs/hm-crosswalk.md). Two sharded tables in the format above (200 rows per shard; check with `python3 drive-sync/scripts/shards.py verify gurari/data/crosswalk/hm gurari/data/crosswalk/series`) and one small JSON.

```
data/crosswalk/hm/manifest.json       one row per Drive file with a tier A or B HM match (262 rows), key key = hash_key(drive_id)
data/crosswalk/series/manifest.json   one row per Drive folder x HM sequence group (108 rows), key key = hash_key("<folder_path>|<seq group>")
data/crosswalk/summary.json           counts, windows, chance-rate runs, unified gains (what the doc quotes)
```

### crosswalk/hm/ — one row per matched Drive file (262 rows: A 239, B 23)
`key` is the same `hash_key(drive_id)` as in `catalog/files/`, so the two join on `key` or on `drive_id`. Tier C (in the window, nothing else agrees) is counted in `summary.json` and `series/` but not written: shifted-duration runs produce more C than the real run.

| Column | Meaning |
|---|---|
| `key` | `hash_key(drive_id)` |
| `drive_id`, `drive_path` | The Drive file, as in `catalog/files/` |
| `hm_item_id` | The matched HM item (`chassidus/data/catalog/items` `id`) |
| `hm_title` | Its title, trimmed |
| `hm_category_id`, `hm_category_path` | Its main category: the one under `ספרים`/`Seforim` with the deepest path, else the first that is not a calendar/parsha/topic/Trending listing; path titles joined with ` / ` |
| `hm_author_id` | HM author: 73 (Reb Moshe Eliyohu Gourarie) for every row so far |
| `hm_copy_item_ids` | Other HM items that are the same recording re-uploaded (same library and part number, duration within 2 s), e.g. a `Trending` copy or a second category's copy. List, maybe empty |
| `unified_rid`, `unified_series_id`, `unified_speaker_id` | The HM item's row in `unified/data/recordings` (rid = HM item id); `null` if unified has none |
| `drive_duration_s`, `drive_duration_source` | The Drive duration that matched, and where it came from: `decoded` (`audio/files.source_duration_s`, preferred) or `header_estimate` (`audio/header_survey.est_duration_s`) |
| `hm_duration_s` | HM `duration_s` (whole seconds) |
| `hm_upload_batch` | `legacy` (HM media `Last-Modified` before 2024-07-01, HM's bulk upload of 2024-06-03) or `plain` (uploaded later). Sets the window |
| `delta_s` | `hm_duration_s − drive_duration_s`. Legacy: +2.3…+4.3; plain: −0.7…+0.7 |
| `tier` | `A`: in a sequence of ≥ 3 Drive parts that line up with ≥ 3 HM items of one series, in order, each step at most 4 places on either side, all in the window. `B`: not in such a sequence, but the only recording in the window (after folding re-uploads) and the titles agree |
| `method` | `seq_chain` (A), `unique_titled` (B, one candidate), `titled_among_several` (B, several candidates in the window and exactly one with title agreement) |
| `evidence` | `; `-joined: chain length and HM sequence group, and every agreement found: `part N`, `perek N of la/shy/it/ik` (same Tanya book and chapters), `ref 3-4` (seif range), `words …` (shared Hebrew heading words), `transliterated heading`, `latin …` (shared Latin file-name words), `year 57xx`; and disagreements `part N!=M`, `year differs` |

### crosswalk/series/ — Drive folder ↔ HM series coverage (108 rows)
One row per (Drive folder, HM sequence group) pair with at least one A/B match; one row per Drive folder with none (`hm_*` null); one row per HM sequence group that no folder matched (`folder_path` null). An HM sequence group is the unified series of the item if it has one, else its main category; `English Library / Trending` is split by title (Tanya Shiur, Basi L'gani, Hadran, …).

| Column | Meaning |
|---|---|
| `key` | `hash_key("<folder_path>|<sequence group>")` (`None` for a missing side) |
| `folder_path`, `collection`, `language` | The Drive folder, as in `catalog/series/` |
| `drive_audio_files` | Audio files in the folder with a duration |
| `hm_group_id`, `hm_group_kind` | The unified series id (`unified_series`) or HM category id (`hm_category`) |
| `hm_group_label` | The series label or category path; a Trending group adds ` [<first title>]` |
| `hm_lang` | HM library of the group: `yi` or `en` |
| `unified_series_id` | Set when the group is a unified series |
| `hm_group_items` | Items of the HM pool in the group |
| `hm_group_items_matched` | Of those, matched by this folder (copies included); for an HM-only row, matched by any folder |
| `tier_a`, `tier_b`, `tier_c` | Drive files of the folder whose best match falls in this group, per tier |
| `median_delta_s` | Median `delta_s` of the A/B matches |
| `status` | `matched`, `drive_only` (no HM copy found), `hm_only` (no Drive copy found), `hm_copies_only` (every item is a re-upload of an item matched elsewhere) |

### crosswalk/summary.json
`windows_s`, `legacy_before`, `min_chain`, `max_gap`; input counts (`drive_audio_files_with_duration`, `drive_duration_sources`, `hm_pool_items`, `hm_pool_by_author`, `hm_pool_by_lang_batch`); `tiers` (real run, C included) and `rows_written`; `chance_by_shift` (tier counts with every Drive duration shifted by ±45, ±60, ±90 s), `chance_mean`, `chance_rate` (= chance mean ÷ real count), `chance_extended` (22 shifts, ±30…±180 s); `delta_s_tier_a` per batch; `by_collection` (files per tier, `-` = no candidate); `hm_items_matched_incl_copies`, `hm_items_unmatched`, `hm_unmatched_by_group`; `unified` (speaker-73 recordings with no work / no section and how many the crosswalk covers; `transcript_priority` rows covered, by reason).

## sync_state.json — the scrape point

When this source was last captured, in the form every source project shares ([INGESTING.md §7](../../INGESTING.md#scrape-points-by-source)). `scripts/build_catalog.py` adds the crawl it read (`crawled_at` of `raw/drive_tree.json`, written at the end of the crawl) on every build, through `drive-sync/scripts/tables.py` `record_crawl`. Every `drive-sync` run re-crawls and rebuilds, so every run records its crawl; a rebuild from the same crawl changes nothing. The captures of 2026-12-10 and 2026-12-11 were added by hand from `audio/sync_log.csv` and `raw/SHA256SUMS` (their `source` says which).

| Key | Meaning |
|---|---|
| `project`, `site` | this project and the source it captures |
| `last_capture` | UTC time (ISO 8601) of the newest `full` or `update` capture, or its day where only the day is known: the archive's copy of this source is complete up to about then. Read across every source project's `data/sync_state.json`, it answers "until when could the archive hold a copy of something?" |
| `resync` | how to bring this source up to date, and what it costs |
| `written_by` | what writes the file |
| `captures` | one entry per capture, oldest first: `captured` (when; the day where only the day is known), `kind` (`full`: the whole catalog; `update`: an incremental pass against the committed data; `partial`: some fields or some items, which does not move `last_capture`), `what`, `source` (where the time comes from) |
