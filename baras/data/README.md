# data/

These are the processed outputs. Large tables are sharded JSONL (format below); small ones are CSV (UTF-8 with a BOM) or JSON (UTF-8, Hebrew unescaped).

Everything under `catalog/` is rebuilt by `scripts/build_catalog.py` from the Drive crawl and size probe (not committed; how to recapture them is in [../raw/README.md](../raw/README.md)). Do not edit it by hand; fix the script and re-run it. In path order, rows are sorted with a natural sort (`Perek 9` before `Perek 10`). How the derived fields are worked out is in [../docs/catalog.md](../docs/catalog.md).

The columns are the same as in `gurari/data/catalog/`, with the same names and meanings, so the two catalogs can be stacked and queried together. Both catalogs have `perek`, `hebrew_date`, `taught_year` and the `u_*` links to `../unified/`; only this one has `part_suffix`. `language_label`, `track` and `venue` are kept for compatibility and are always empty here.

## Format: sharded JSONL tables

The large tables are stored as sharded JSONL so that no committed file is over 256 KB, in the same format as [otzer/data/](../../otzer/data/README.md) and [unified/data/](../../unified/data/README.md). `drive-sync/scripts/tables.py` writes and reads them (on top of `shards.py`, a verbatim copy of `unified/scripts/shards.py`), so every writer and reader uses one helper.

```
data/catalog/files/manifest.json              one row per Drive file (199 rows, 2 shards), key key = hash_key(drive_id)
data/catalog/files/ids-<min>-<max>.jsonl      ...
data/catalog/series/manifest.json             one row per folder holding files (18 rows, 1 shard), key key = hash_key(folder_drive_id)
data/audio/files/manifest.json                one row per synced file (199 rows, 2 shards), key key = hash_key(drive_id)
data/catalog/folders.csv                      every Drive folder (small; committed CSV with BOM)
data/audio/sync_log.csv                       one line per real sync run (small; appended)
data/overrides.json                           human decisions
data/sync_state.json                          the scrape point: when Drive was last crawled, and how to resync
data/export/                                  gitignored: full CSV exports (see below)
```

- **A table** is a folder holding `manifest.json` plus shards named `ids-<key_min>-<key_max>.jsonl`. One record per line, UTF-8 **without** BOM, LF line ends, written as `json.dumps(r, ensure_ascii=False, separators=(',',':'))`. Every record has every column, in the manifest's `fields` order; a missing value is `null`, an empty text is `""`; numbers stay numbers, `warnings` stays a list and `ok` a boolean.
- **The key column `key`** is the first column of every record: `key = int(sha1(<id>)[:10], 16)`, a 40-bit integer from the row's string id, the `hash_key` rule of `unified/scripts/ids.py`. The id is `drive_id` for files, audio files and the header survey, and `folder_drive_id` for series (`folder_path` is empty for the root, so it cannot be hashed). The id itself stays a column and is still the stable key to join on; `key` exists because shards need an integer to sort and range by. The writer fails on a hash collision or a repeated id.
- **Order.** Records are sorted by `key`, which scatters them. To get the old order (by path, natural sort), load with `tables.load(project_dir, "files")` (or `"series"`, `"audio_files"`), which re-sorts.
- **Caps.** A shard is at most 256 KB and a line at most 2,000 characters; a manifest at most 40 KB. Catalog and audio file tables hold 100 rows per shard (their rows run to about 1,500 characters), series and the header survey 200. The writer checks the caps before writing anything; `python3 drive-sync/scripts/tables.py verify --project baras` re-checks every table (sizes, hashes, row counts, key order, `key` = hash of the id).
- **manifest.json** has no timestamps, so a rebuild from the same captures gives identical bytes. Fields: `dataset` (the folder name), `key` and `sorted_by` (`key`), `format` (`jsonl`), `shard_rows`, `rows`, `bytes`, `fields` (column order), `built_by` (the writing script), and `shards`: per shard `file`, `rows`, `key_min`, `key_max`, `bytes`, `sha256`.
- **CSV.** Full CSV exports (UTF-8 with BOM, `warnings` joined with `; `, booleans `yes`/`no`, `null` empty) of `files`, `series` and `audio_files` are written to the gitignored `data/export/` by every build and sync, or on demand with `python3 drive-sync/scripts/tables.py export --project baras`. They have the old columns (no `key`) and the old row order, byte for byte what used to be committed as `catalog/files.csv`, `catalog/series.csv` and `audio/files.csv`.
- **In R2** the catalog stays one JSON file per table: `baras/catalog/files.json` and `series.json`, the rows in path order without `key`. `files.json` adds one column the committed shards lack, `public_url` (as in `audio/files` below; empty unless the manifest records the file as uploaded). It is left out of the shards because percent-encoded Hebrew would push rows past the 2,000-character line cap. Public read: `https://chassidus.torahlearningtools.com/baras/catalog/files.json`.

```sh
# One file by drive_id (key is first on the line, drive_id second)
grep -rh '"drive_id":"1Q_PSOpioAbongQ4dbZA2ExSNhKWmhjRP"' baras/data/catalog/files/
# Which shard holds a drive_id
python3 -c "import sys; sys.path.insert(0,'drive-sync/scripts'); import tables; k=tables.hash_key('1Q_PSOpioAbongQ4dbZA2ExSNhKWmhjRP'); import json; m=json.load(open('baras/data/catalog/files/manifest.json')); print(next(s['file'] for s in m['shards'] if s['key_min']<=k<=s['key_max']))"
```

```python
import sys; sys.path.insert(0, 'drive-sync/scripts')
import tables
files = tables.load('baras', 'files')         # list of dicts, in path order, with `key`
series = tables.load('baras', 'series')
audio = tables.load('baras', 'audio_files', default=[])
```

## catalog/files/ — one row per Drive file (199 rows)
| Column | Meaning |
|---|---|
| `key` | `hash_key(drive_id)`: the integer shard key (see Format above). Derived; join on `drive_id` |
| `drive_id` | Google Drive file ID. Stable across renames and moves; the primary key |
| `drive_url` | Link to the original file's page in Google Drive (`https://drive.google.com/file/d/<drive_id>/view`). The original is kept only in Drive |
| `drive_download_url` | Direct download URL of the original bytes, no sign-in; `confirm=t` skips Drive's virus-scan page for large files |
| `drive_path` | Full path under the shared root, including the filename, with segments sanitized (control characters removed, whitespace collapsed, trimmed, `\` and `/` replaced with `-`) |
| `folder_path` | `drive_path` without the filename. Empty for the two files at the root |
| `filename` | Filename exactly as Drive shows it |
| `ext` | Extension, lowercased (`mp3`, `m4a`, `wav`, `amr`). Only set when the text after the last dot is a known media or document extension; empty for the 22 files whose names have none (`Loving G-d, a guide for dummies. Text based class` has no extension, not the extension ` Text based class`) |
| `drive_icon_type` | MIME type of the icon Drive shows (`audio/mp3`, `audio/x-m4a`, `audio/wav`, `application/octet-stream`) |
| `drive_modified_raw` | Drive's "last modified" text as crawled: `M/D/YY`, or `Mon D` for the current year |
| `drive_modified` | The same date as ISO `YYYY-MM-DD`. A `Mon D` date is put in the crawl year, or the year before if that would be after the crawl date |
| `size_bytes` | File size from the download endpoint's `Content-Range` |
| `served_content_type` | `Content-Type` the download endpoint sends, lowercased, parameters dropped |
| `collection` | Top-level folder name, verbatim. Empty for the two files at the root |
| `language` | `en` or empty. No folder names a language, so every `en` is a guess and carries `language` in `inferred_fields`. Empty for the farbrengens and for files in `אמונה ומס'נ` without an English title. Since 2026-12-22 the audio's language where it heard one (then `language` leaves `inferred_fields`) |
| `language_method` | `inferred` (the guess above); `audio_lid`, `audio_tiebreak`, `audio_lid_v3`: heard in the audio (`../../transcripts/data/lang/`, applied 2026-12-22 by `../../transcripts/scripts/lang_apply.py`; see [its doc](../../transcripts/docs/apply.md)); `owner_override`; empty with no language |
| `language_catalog`, `language_catalog_method`, `language_held` | The value before the audio and its method; `language_held` as in gurari (never here: a guess is not held) |
| `language_label` | Kept for compatibility with gurari (the Hebrew word that set `language`). Always empty here |
| `audience` | `ישיבה` for the farbrengens "recorded by bochurim". Empty elsewhere |
| `track`, `venue` | Kept for compatibility with gurari. Always empty here |
| `subject` | Broad category, in gurari's Hebrew vocabulary: `תניא`, `מאמרים`, `שונות`, plus `התוועדות` (farbrengen), which gurari does not have |
| `book` | The work studied, spelled as in gurari so they join: `לקוטי אמרים`, `שער היחוד והאמונה`, `ואתה תצוה`. Empty for farbrengens and miscellaneous talks |
| `series` | Name of the folder the file sits in, verbatim (the collection name for files directly in a collection, empty at the root) |
| `perek` | Tanya chapter, from a `Perek NN` folder or, for four misfiled files, from `ch._18` in the filename. Empty elsewhere |
| `part_number` | Class number parsed from the filename: the leading number of `NN VTZ …`, the running number of `039)_ch._18_…`, `Shiur N`, or a trailing Hebrew letter (`… ומס'נ ג` = 3). Empty when the name has none |
| `part_suffix` | Letter glued to the number (`b` in `08b VTZ 2b`, `47b VTZ`): an add-on to the class with the same number |
| `part_ref` | What follows the number: for VTZ, the maamar section and a note (`2b Rebbe Chossid`, `6b notes`, `answering questions`); for the running-number files, the rest of the title. A trailing ` - Copy` is removed |
| `recorded_date` | ISO date from `MIC-YYYY-MM-DD_HHhMMmSSs` recorder filenames. Empty otherwise |
| `hebrew_date` | Hebrew date or year as written in the filename (`14 Kislev`, `5770`). Never converted to a Gregorian date |
| `taught_year` | Integer Hebrew year of `hebrew_date` when it has one (`5770`); empty otherwise (no conversion from `recorded_date`) |
| `class_date` | ISO date the class was given: `recorded_date`, else the Gregorian day of a full `hebrew_date` (day, month and year). Empty otherwise. Derived; see [Derived columns](#derived-columns) |
| `class_time` | `HH:MM` on the recorder's clock, from the same file-name time stamp as `recorded_date`. Empty otherwise |
| `class_date_method` | How `class_date` was set: `file_name` (a recorder's time stamp in the file name), `hebrew_date` (converted from `hebrew_date`), or empty |
| `title` | Human title; see docs/catalog.md for the rules. Descriptive English titles are kept as written, minus trailing dots; `VTZ` is expanded to `Ve'ateh Tetzaveh` |
| `u_rebbe`, `u_work`, `u_section`, `u_parsha`, `u_cal`, `u_year`, `u_genre`, `u_piece` | Links to `../unified/`: its subject ids (sids) for the facets of the same name, several joined with `;`, empty when nothing applies. Every sid exists in `unified/data/subjects/` (asserted by the build). From `unified_map.json` plus per-row rules (a `perek` gives `sec:tanya/likkutei_amarim:<n>`; a farbrengen's `hebrew_date` gives `cal:MM-DD`); see [../docs/catalog.md](../docs/catalog.md#links-to-unified) |
| `r2_audio_key` | `baras/audio/` + folder path + `/` + stem + `.mp3`. Where the normalized audio goes. Empty for non-audio files (none in this crawl). Unique |
| `inferred_fields` | Derived fields that are a guess rather than read off a folder name (`language`, `subject`, `book`, `perek`, and `u_genre` for the VTZ classes, whose book is itself a guess) |
| `flags` | Semicolon list of anomalies, see below |
| `notes` | Free text explaining the flags (which file it duplicates, what the served type was, etc.) |

**Audio.** A file is audio if its extension is a known audio extension or the download endpoint serves it as `audio/*`. All 199 files are audio by that rule: the extensionless files are served as `audio/mpeg` or `audio/mp4`, and the `.amr` is audio by its extension although it is served as `application/octet-stream`. The real codec is decided later by sniffing the bytes in the audio pipeline, not here.

**R2 key rules.** The stem is the filename minus a real extension (see `ext`); an extensionless name is all stem. Path segments keep their text, including `:`, `?`, `,`, `'` and Hebrew. The only changes are: control characters removed, runs of whitespace collapsed to one space, each segment trimmed, `\` or `/` inside a name replaced with `-`, and trailing dots and spaces stripped from each segment (`…self sacrifice.` → `…self sacrifice.mp3`, `…MISUTERES..MP3` → `…MISUTERES.mp3`). If two rows would get the same audio key (compared case-insensitively), every one of them gets ` [<first 8 characters of drive_id>]` inserted before `.mp3`, and the flag `duplicate_name`; this does not happen in this crawl. The script asserts that the key column is unique. Originals are not copied to R2; they stay in Google Drive, and the `drive_url` / `drive_download_url` columns point to them.

**Flags.** The first five and the last two have the same meaning as in gurari, except that `same_size_duplicate` here compares across formats and folders.
| Flag | Meaning |
|---|---|
| `duplicate_name` | Another file would get the same R2 key; keys carry the ID suffix (none in this crawl) |
| `same_size_duplicate` | Another file anywhere in the archive has exactly the same byte size. Very likely the same file uploaded twice; `notes` names it |
| `likely_same_recording` | Same title in the same folder in a different format (`x.mp3` beside `x.m4a`) (none in this crawl) |
| `mislabeled_type` | The extension says one thing and a specific served type or Drive icon says another (none in this crawl) |
| `no_size` | The size probe failed (none in this crawl) |
| `probe_failed` | The size/type probe got no usable answer (an error, an HTML page, or no `Content-Range`). The row keeps its audio key unless its extension is plainly not audio, and the sync leaves it alone until a probe succeeds (none in this crawl) |
| `generic_content_type` | Has an extension but is served as `application/octet-stream`, so the type is unconfirmed (the `.amr`) |
| `no_extension` | The filename has no real extension; `ext` is empty and the stem is the whole name |
| `possibly_misfiled` | The filename says the file belongs to a different book than its folder (Tanya ch. 18 classes in the VTZ folder) |
| `root_file` | The file sits directly in the shared root, outside any collection |
| `no_part_number` | No class number could be parsed from the filename |
| `no_language` | No language could be set |

## catalog/series/ — one row per folder that directly holds files (18 rows)
| Column | Meaning |
|---|---|
| `key` | `hash_key(folder_drive_id)`: the integer shard key |
| `folder_path` | Folder path; joins to `files.folder_path`. Empty for the root's two loose files |
| `folder_drive_id` | Drive ID of the folder |
| `folder_drive_url` | Link to the folder in Google Drive |
| `collection`, `language`, `language_label`, `audience`, `track`, `venue`, `subject`, `book`, `series`, `perek` | As in `files`, at folder level (`language` is empty for `אמונה ומס'נ`, where it varies by file) |
| `series_name` | `series` without a leading sort number `N. ` (`5. ביום השמיני תרס"ו` → `ביום השמיני תרס"ו`) |
| `series_no` | That sort number (`5`), for the folder's place in its collection; empty when the name has none. `series_no_method` is `folder_name` when it is set |
| `book_dibur`, `book_year`, `book_year_he` | `book` split at a trailing Hebrew year: the opening words (`באתי לגני`), the year as an integer (`5711`) and as written (`תשי"א`). With no trailing year, `book_dibur` is `book` and the other two are empty. `book_year_method` is `book_name` when the year is set |
| `series_has_book`, `series_is_book` | Whether `series_name` already contains `book`, and whether it is `book` itself (quotes and spaces unified, a leading `ד"ה` dropped); empty when there is no `book`. The sites use them to decide whether to print the book beside the folder's name |
| `u_rebbe` … `u_piece` | As in `files`, from the folder's labels only |
| `file_count` | Files directly in the folder |
| `audio_count` | Of those, files with an `r2_audio_key` |
| `total_bytes` | Sum of `size_bytes` |
| `numbered_count` | Files of the folder's own `book` with a `part_number` (the four misfiled Tanya files are left out of this and the next four columns) |
| `part_min`, `part_max` | Lowest and highest `part_number` |
| `missing_parts` | Numbers from 1 to `part_max` that no file has, comma-separated |
| `duplicate_parts` | Part numbers (with suffix) that occur more than once |
| `first_modified`, `last_modified` | Earliest and latest `drive_modified` of the files |
| `flags` | Semicolon list: `part_gaps`, `duplicate_parts`, `mixed_numbering` (some files numbered, some not), and any file flag of `duplicate_name`, `same_size_duplicate`, `likely_same_recording`, `mislabeled_type`, `generic_content_type`, `no_extension`, `possibly_misfiled` found in the folder |

## catalog/folders.csv — every Drive folder (22 rows, including the root)
| Column | Meaning |
|---|---|
| `drive_id` | Drive folder ID |
| `path` | Folder path; empty for the shared root |
| `name` | Folder name as Drive shows it |
| `depth` | 0 for the root, 1 for collections |
| `drive_modified_raw`, `drive_modified` | As in `files` (empty for the root) |
| `child_count` | Entries Drive listed in the folder at crawl time |
| `subfolder_count`, `file_count` | Direct subfolders and direct files |
| `file_count_recursive` | Files anywhere under the folder |
| `bytes_recursive` | Sum of their sizes |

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

The audio-format research (sample probes, normalization tests, header survey covering both projects) is in `gurari/data/audio/`; see [gurari/docs/audio-normalization.md](../../gurari/docs/audio-normalization.md).

<a id="derived-columns"></a>
## Derived columns (pipeline d1-6)

Facts the sites need that the Drive gives only as text in a file or folder name. The sites never parse names (`../../AGENTS.md`, "Data first"), so the catalog build does it once, in `../../drive-sync/scripts/derived_fields.py` (shared with the other teacher catalog, tested by `../../drive-sync/tests/test_derived_fields.py`, which also checks that the committed tables match the rule). Each is computed after `overrides.json` is applied, so a corrected source column is what is parsed, and each records how it was set in a `*_method` column (empty = not set), so a reader can tell a value read off a name from a missing one.

| Column(s) | Source column | Rule | Why the Drive cannot give it directly |
|---|---|---|---|
| `class_date`, `class_time`, `class_date_method` (files) | `recorded_date` and the file name's time stamp; `hebrew_date` | a recorder's time stamp wins (`file_name`); else a `hebrew_date` that is exactly `<day> <month> <year>` is converted to the Gregorian day by the arithmetic Hebrew calendar (`hebrew_date`). A bare year (`5779`) or a day without a year (`14 Kislev`) gives no date. Plain `Adar` in a leap year is ambiguous and gives none | Drive has no recording date; the file name is the only record |
| `series_name`, `series_no`, `series_no_method` (series) | `series` | a leading `<digits>. ` is the sort number; the rest is the name | the folder's place in its collection exists only as that prefix |
| `book_dibur`, `book_year`, `book_year_he`, `book_year_method` (series) | `book` | a trailing `ת…"X` year (gershayim) is the maamar's year, counted by gematria (final letters at their value); the words before it, a leading `ד"ה` dropped, are the opening words | a maamar's heading and year are one folder name |
| `series_has_book`, `series_is_book` (series) | `series_name`, `book` | substring and equality after unifying quotes and spaces and dropping `ד"ה` | — |

**[V]** (2026-12-11 capture): `class_date` on 113 of 199 files, all `file_name` (`MIC-YYYY-MM-DD_HHhMMmSSs`); the two `hebrew_date` values (`14 Kislev`, `5770`) name no single day. No folder has a sort number or a book ending in a year, so `series_no` and `book_year` are empty on all 18; `series_has_book` is false on 15 and empty on 3.

The site build carries these through as `teacher.class_date` / `class_time` / `class_date_method` and `Series.teacher.series_name` … `series_is_book` (`../../sites/docs/data-layer.md`, "Teacher catalog fields").

## unified_map.json — hand-made map to unified/ subject ids

Our labels (`subject|book`, with `*` for any book) → sids and what to derive, read by `scripts/build_catalog.py` through `../drive-sync/scripts/unified_link.py` (shared; its docstring defines the entry keys). An unknown sid fails the build. `gaps` lists what has no sid. Kept under 40 KB.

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

## sync_state.json — the scrape point

When this source was last captured, in the form every source project shares ([INGESTING.md §7](../../INGESTING.md#scrape-points-by-source)). `scripts/build_catalog.py` adds the crawl it read (`crawled_at` of `raw/drive_tree.json`, written at the end of the crawl) on every build, through `drive-sync/scripts/tables.py` `record_crawl`. Every `drive-sync` run re-crawls and rebuilds, so every run records its crawl; a rebuild from the same crawl changes nothing. The captures of 2026-12-10 and 2026-12-11 were added by hand from `audio/sync_log.csv` and `raw/SHA256SUMS` (their `source` says which).

| Key | Meaning |
|---|---|
| `project`, `site` | this project and the source it captures |
| `last_capture` | UTC time (ISO 8601) of the newest `full` or `update` capture, or its day where only the day is known: the archive's copy of this source is complete up to about then. Read across every source project's `data/sync_state.json`, it answers "until when could the archive hold a copy of something?" |
| `resync` | how to bring this source up to date, and what it costs |
| `written_by` | what writes the file |
| `captures` | one entry per capture, oldest first: `captured` (when; the day where only the day is known), `kind` (`full`: the whole catalog; `update`: an incremental pass against the committed data; `partial`: some fields or some items, which does not move `last_capture`), `what`, `source` (where the time comes from) |
