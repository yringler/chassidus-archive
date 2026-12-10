# data/

These are the processed outputs. Each JSON file holds the same rows as the CSV of the same name. The CSVs are UTF-8 with a BOM; the JSON is UTF-8 with Hebrew unescaped. Empty numeric fields are blank in the CSV and `null` in the JSON.

Everything under `catalog/` is rebuilt by `scripts/build_catalog.py` from `raw/drive_tree.json` and `raw/drive_sizes.json`. Do not edit it by hand; fix the script and re-run it. Rows are sorted by path with a natural sort (`Shiur 2` before `Shiur 10`). How the derived fields are worked out is in [../docs/catalog.md](../docs/catalog.md).

## catalog/files.csv / .json — one row per Drive file (679 rows)
| Column | Meaning |
|---|---|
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
| `language` | `yi`, `en` or `he`, from the folder names. Empty when no folder names a language |
| `language_label` | The Hebrew word that set `language` (`אידיש`, `אנגלית`) |
| `audience` | `אנ"ש`, `ישיבה` or `קהל` (a public shul class). Empty when the folders don't say |
| `track` | `עיון` (in-depth) or `גירסא` (straight reading), from the two `אנגלית - אנ"ש` collections. Empty elsewhere |
| `venue` | Place named in the collection: `היכל מנחם מונסי` or `נייאק` |
| `subject` | Broad category: `תניא`, `מאמרים`, `לקוטי שיחות`, `מועדים`, `גמרא`, `שונות` |
| `book` | The work studied, normalized so it matches across collections (`''` written as `"`, `ד"ה` dropped, re-teach year in brackets dropped). For a standalone maamar this is the maamar's heading and year |
| `series` | Name of the folder the file sits in, verbatim |
| `part_number` | Shiur number parsed from the filename (`Shiur 9`, `שיעור 6`, `שעור1`, `7.mp3`, `MG 16`). Empty when the name has none |
| `part_ref` | What follows the number, outer brackets removed: pages or sections (`1-6`, `2a`, `Perek 4 (2)`), a Hebrew date, or a note (`missing`) |
| `recorded_date` | ISO date from `SoundRecord-YYYY-MM-DD-…` filenames. Empty otherwise |
| `title` | Human title: `<series without leading "N. "> - שיעור N (part_ref)`, or the series plus the cleaned filename when there is no number |
| `r2_audio_key` | `gurari/audio/` + `drive_path` with the extension replaced by `.mp3`. Where the normalized audio goes. Empty for non-audio files. Unique |
| `inferred_fields` | Derived fields that are a guess rather than read off a folder name (`subject`, `audience`) |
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

## catalog/series.csv / .json — one row per folder that directly holds files (93 rows)
| Column | Meaning |
|---|---|
| `folder_path` | Folder path; joins to `files.folder_path` |
| `folder_drive_id` | Drive ID of the folder |
| `folder_drive_url` | Link to the folder in Google Drive |
| `collection`, `language`, `language_label`, `audience`, `track`, `venue`, `subject`, `book`, `series` | As in `files` |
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

<!-- The audio/... sections are added by the audio pipeline. -->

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

## audio/files.csv / .json — sync status, one row per synced Drive file

Written by `drive-sync/scripts/sync.py` at the end of every real (non-dry) run, from the R2 manifest (`<r2_prefix>catalog/manifest.json`, the record of what is uploaded). There is one row per `drive_id` the sync has handled: uploaded, skipped as not audio, or failed. Files not yet synced have no row. `drive-sync/scripts/build_todo.py` reads `drive_id`, `ok` and `warnings` from the JSON for the review queue. In the JSON, `warnings` is a list and `ok`/`correction_pass` are booleans. In the CSV, `warnings` is joined with `; ` and booleans are `yes`/`no`. The manifest schema is in [drive-sync/docs/sync.md](../../drive-sync/docs/sync.md).

| Column | Meaning |
|---|---|
| `drive_id` | Google Drive file ID; joins to `catalog/files.drive_id` |
| `drive_path` | The file's Drive path when it was last synced |
| `status` | `uploaded` (normalized MP3 is in R2), `skipped` (not audio; nothing uploaded) or `failed` (nothing uploaded yet; retried on the next run). A failed update of an uploaded file stays `uploaded`, with `last_error` |
| `r2_audio_key` | Key of the normalized MP3 in R2. Empty unless `uploaded` |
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
| `catalog_files` | Rows in `catalog/files.json` |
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
| `drive.drive_id`, `drive.name`, `drive.path` | From that project's `raw/drive_tree.json` |
| `drive.name_extension` | Extension in the Drive name, lowercased; `null` when the name has none (a few baras files) |
| `drive.icon_type` | MIME type of Drive's icon |
| `drive.served_content_type`, `drive.drive_size` | From `raw/drive_sizes.json` |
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

## audio/header_survey.json — header-level facts for every file (gurari 679, baras 199)

Written by `scripts/audio_header_survey.py`, which uses HTTP Range requests for the first 256 KB and the last 128 bytes of each file, so the audio itself is never downloaded. It is parsed with the same code as `probe()`. Top level: `generated_by`, `projects`, `files`.

| Field | Meaning |
|---|---|
| `project`, `drive_id`, `name`, `path`, `size`, `served_content_type` | From the project's `raw/` files |
| `sniffed_format` | As in `probe` |
| `id3v2` | List of leading ID3v2 tags: `version`, `size`, `pictures`, `encodings` (text encodings used by its frames), `frame_ids`, `issues` (text problems found) |
| `id3v1` | True if the file ends in an ID3v1 tag |
| `first_frame` | First MPEG frame that is followed by another valid one: `offset`, `version` (`1`/`2`/`2.5`), `layer`, `sample_rate`, `bitrate_kbps`, `mode` |
| `xing`, `lame` | As in `probe.mp3`, read from that first frame; `null` if absent |
| `wav_fmt`, `wav_issues` | WAV `fmt` fields and header problems, as in `probe.wav` |
| `mp4_brand` | MP4 major brand (`3gp4` = phone recorder) |
| `est_duration_s` | Seconds. MP3: Xing frame count when present, else audio bytes × 8 ÷ the first frame's bitrate (exact for CBR). WAV: data bytes ÷ (rate × block size). `null` for MP4 and AMR, which need the whole file |
| `error` | Present only if the file could not be fetched or parsed |

