# data/

Processed data for the Telegram channel t.me/mgourarie. Large tables are sharded JSONL plus a `manifest.json`, in the monorepo format (written by `drive-sync/scripts/tables.py` on top of `shards.py`; see [gurari/data/README.md](../../gurari/data/README.md#format-sharded-jsonl-tables) for the format: one record per line, UTF-8 without BOM, LF, the integer shard key `key` first, `key = int(sha1(id)[:10], 16)`, at most 256 KB a shard, 2,000 characters a line, 40 KB a manifest). Small files are JSON. Full CSV exports (UTF-8 with BOM) go to the gitignored `data/export/`.

```
data/structure.json                     hand-made: series, part, perek per message; the owner's exclusions
data/unified_map.json                   hand-made: labels -> unified/ subject ids (sids)
data/catalog/files/manifest.json        one row per catalogued message (186 rows), key = hash_key(source_id)
data/catalog/series/manifest.json       one row per series (28 rows), key = hash_key(series_key)
data/catalog/gurari_place/manifest.json one row per catalogued message: where it sits in gurari's Drive tree (186 rows), key = hash_key(source_id)
data/crosswalk/archive/manifest.json    one row per catalogued message: is it already in the archive (186 rows), key = hash_key(source_id)
data/crosswalk/summary.json             crosswalk counts, chance runs, audio checks
data/audio/files/manifest.json          one row per uploaded message, key = hash_key(source_id)
data/audio/sync_log.csv                 one line per real upload run (UTF-8 BOM)
data/sync_state.json                    the scrape point: when the channel was captured, and how to resync
data/export/                            gitignored: files.csv, series.csv, audio_files.csv
```

`source_id` is `tg:mgourarie/<message_id>`: the stable key. Join the three tables on it.

```python
import sys; sys.path.insert(0, 'drive-sync/scripts'); import tables
files = tables.read_table('mgourarie/data/catalog/files')
xw = {r['source_id']: r for r in tables.read_table('mgourarie/data/crosswalk/archive')}
```

## structure.json (hand-made)

Ported on 2026-12-16 from the owner's verified `organize/mapping.py` (outside the repo) and now the source of truth for this source's structure. It wins over the captions, which are wrong in places (notes on the items say where).
- `speakers`: `gourarie`, artist `Reb Moshe Eliyohu Gourarie` (gurari's `sync.json` artist), `unified_speaker_id` 73, `speaker_method` `owner_confirmed` (2026-12-16); `kaplan`, artist `Reb Shlomo Kaplan` (unified's `name_en`), `unified_speaker_id` 59, `speaker_method` `name_unique_in_archive` (the only Shlomo Kaplan in unified/; evidence in `note` and `docs/catalog.md`).
- `series[]`: `key` (the owner's English series name), `category` (`Maamarim`, `Tanya`, `Sichos`, `Moadim`, `Halacha`), `speaker` (a key of `speakers`), `folder` (the English layout folder), `name_en`, and the Hebrew labels written as gurari writes them: `subject`, `book`, `series`.
- `items[]`: `message_id`, `series_key`, and when set: `part_number`, `part_suffix` (`a`/`b` of a split shiur), `part_ref` (perek part, maamar, or the talk's name), `perek` and `perek_part` (Tanya), `path` (only where the layout rule does not give it), `note`, `skip`, `not_hm_item` (an HM item someone checked by ear and found to be a different recording: the crosswalk no longer holds the upload for it).
- `excluded_message_ids`: messages left out, each with the reason (other speakers not identifiable in the archive, and #4). `build_catalog.py` refuses a capture message that is neither an item nor excluded.

## catalog/files/ — one row per catalogued message (186 rows)

Columns that gurari's `catalog/files` also has mean the same thing there (subject, book, series, perek, part_number, part_ref, recorded_date, hebrew_date, taught_year, class_*, title, u_*, r2_audio_key, inferred_fields, flags, notes, excluded); the Drive columns are replaced by Telegram ones.

| Column | Meaning |
|---|---|
| `key` | `hash_key(source_id)` |
| `source_id` | `tg:mgourarie/<message_id>`. The primary key |
| `source_url` | The message, `https://t.me/mgourarie/<id>`: where the original is. Originals are not copied to R2 |
| `message_id` | Telegram message id (integer) |
| `posted_at` | When the message was posted (UTC, ISO), from the capture |
| `date_ceiling` | The class was given by this day: the post date. The upper bound when `class_date` is empty |
| `caption`, `caption_method` | The message's caption, bidi marks removed and newlines shown as ` / ` (`caption`); when it has none, the audio's own title (`audio_title`) or the file name (`file_name`). As posted: it can be wrong, see `notes` |
| `original_name` | File name as posted |
| `telegram_media_type` | `document`, `voice` or `audio` |
| `ext`, `size_bytes`, `sha256` | Of the original as downloaded |
| `source_codec`, `source_duration_s` | ffprobe's codec and container duration of the original |
| `category` | The owner's top level: `Maamarim`, `Tanya`, `Sichos`, `Moadim`, `Halacha` |
| `layout_path` | The owner's English layout (`Tanya/Perek 09/Perek 09 - Part B`), without extension. The R2 key is `mgourarie/audio/` + this + `.mp3` |
| `collection` | The channel's title |
| `language`, `language_method` | `en` from the matched gurari row (`gurari_row`), or the language every matched row of the same series has (`series_siblings`, also listed in `inferred_fields`); empty when neither (no row in the series is in the archive). Since 2026-12-22 the audio's language wins where it heard one (`audio_lid`, `audio_tiebreak`, `audio_lid_v3`, `../../transcripts/scripts/lang_apply.py`); the value before it is in `catalog/language/` |
| `venue` | Empty: the channel's name (Bais Levi Yitzchok of Pomona) is the publisher; where each class was given is not stated |
| `subject`, `book`, `series` | gurari's Hebrew vocabulary (`מאמרים` / `באתי לגני תשי"ט` / `ד"ה באתי לגני תשי"ט`; `תניא` / `לקוטי אמרים` / `Likkutei Amorim`), from `structure.json` |
| `series_en` | The owner's English series name |
| `perek` | Tanya chapter, from `structure.json` |
| `part_number`, `part_suffix`, `part_ref`, `part_method` | From `structure.json` (`part_method` `structure`). For the Tanya series `part_number` is the running number over perek and part in order (1 = perek 1 part A … 46 = perek 17 part B; `part_method` `structure_order`), not the caption's shiur number, which skips and repeats; `part_ref` is `Perek 9 (2)` as gurari writes it |
| `recorded_date`, `class_time`, `recorded_date_method` | Date and time from a time stamp: the recorder's `YYMMDD_HHMM` in the audio's title (`recorder_stamp_title`) or file name (`recorder_stamp_file_name`), or WhatsApp's `AUDIO-YYYY-MM-DD-HH-MM-SS` file name (`messenger_file_name`: when the audio was saved, usually right after the class). Empty otherwise |
| `hebrew_date`, `taught_year` | Empty: no caption names a date the parser can trust |
| `class_date`, `class_date_method` | `recorded_date`; the method says which stamp (the values of `recorded_date_method`) |
| `title` | `<series> - שיעור N[suffix] (<part_ref>)`, as gurari; Tanya `<series> - <part_ref>` (`Likkutei Amorim - Perek 9 (2)`); an unnumbered talk `<series> - <part_ref>` |
| `artist`, `unified_speaker_id`, `speaker_method` | From the series' speaker in `structure.json`: `Reb Moshe Eliyohu Gourarie`, 73, `owner_confirmed` (185 rows); `Reb Shlomo Kaplan`, 59, `name_unique_in_archive` (#5) |
| `u_rebbe` … `u_piece`, `u_method` | Links to unified/ subject ids, as in gurari. `u_method` `gurari_row`: copied from the matched gurari file (same recording, so the same facets); `unified_map`: from `unified_map.json` through `drive-sync/scripts/unified_link.py`; empty: none |
| `in_archive` | `gurari` (the same recording is a gurari file), `hm` (only on chassidus.com), `telegram` (a byte-identical repost of another message), empty (not in the archive: uploaded here unless flagged `possible_hm_duplicate`) |
| `same_as_gurari_drive_id`, `same_as_hm_item_id`, `same_as_unified_rid`, `match_tier` | The matched archive row and the crosswalk tier (see `crosswalk/archive`). A tier C candidate is not a match: `same_as_*` stay empty and its HM item is in `notes` |
| `r2_audio_key` | Set only for audio not already in the archive (and not a possible duplicate): where its normalized MP3 is |
| `inferred_fields`, `flags`, `notes`, `excluded` | As in gurari. Flags: `other_speaker` (#5), `possible_hm_duplicate` (#5, not uploaded), `no_caption`, `caption_corrected` (the structure overrides the caption), `same_duration` (#17/#19), `byte_identical_duplicate` (#40, `excluded` yes), `not_audio` (the `.docx`) |

## catalog/series/ — one row per series (28 rows)

`series_key`, `category`, `layout_folder`, `collection`, `language` (the languages of its rows), `subject`, `book`, `series`, `series_en`, gurari's derived series columns (`series_name` … `series_is_book`, `drive-sync/scripts/derived_fields.py`), `u_*` (from the labels only), `file_count`, `audio_count` (rows with an R2 key), `in_archive_count`, `to_upload_count`, `part_min`, `part_max`, `first_posted`, `last_posted`, `flags` (union of its rows' flags).

## catalog/language/ — the language before the audio (186 rows)

Key `hash_key(source_id)`. A table of its own because `catalog/files/` lines are at the 2,000-character cap. `source_id`, `language`, `language_method` (as in files), `language_catalog`, `language_catalog_method` (the value from `gurari_row` / `series_siblings` before the audio, equal to `language` where the audio did not change it), `language_held` (true where a source's own Yiddish met audio Hebrew: never here). 2026-12-22: 7 rows got a language from the audio, 2 agree, 177 not heard (only the 10 rows the archive did not already hold were read).

## catalog/gurari_place/ — where each message sits in gurari's tree (186 rows)

Written by `scripts/build_catalog.py` (`place_in_gurari`). It is what lets a reader of both catalogs, such as the sites' data build, show a new Telegram recording in the gurari folder its series continues, numbered as gurari numbers that folder. A table of its own because `catalog/files` rows are at the 2,000-character line limit.

| Column | Meaning |
|---|---|
| `key`, `source_id` | The message |
| `series_key` | Its series (`catalog/series`, `structure.json` `series[].key`) |
| `gurari_folder_key`, `gurari_folder_path` | The gurari folder (`gurari/data/catalog/series` `key`, `folder_path`); null and empty when none |
| `gurari_part_number` | Its part number in that folder's numbering; null when not known |
| `gurari_place_method` | `gurari_row`: the same recording is a gurari file (`same_as_gurari_drive_id`); folder and part number are that file's (173). `series_siblings`: not in the archive, but every matched message of its series is in one gurari folder: that folder; the part number is the nearest matched sibling's gurari number plus the difference of the two messages' own `part_number`, left null if that number is already a file of the folder (4: Basi LeGani 5722 parts 4 and 5 after gurari's 1–3; Tanya perek 17 part B, the channel's 46, gurari's 47 because gurari numbers one more class before it; #130's `.docx` notes, with no part number). Excluded rows are never placed this way. Empty: no matched message in the series, or the row is excluded (9: Padah Vesholom 5739 ×3, Basi LeGani 5740 Sikum ×2, Moadim ×2, #5 and the #40 repost) |

## crosswalk/archive/ — is each message already in the archive (186 rows)

Written by `scripts/crosswalk.py`; method and results in [../docs/crosswalk.md](../docs/crosswalk.md).

| Column | Meaning |
|---|---|
| `key`, `source_id`, `message_id`, `layout_path` | The message |
| `tg_duration_s` | Container duration of the original |
| `match` | `gurari`, `hm`, `hm_candidate` (tier C, unconfirmed), `telegram` (#40 = #39) or `none` |
| `gurari_drive_id`, `gurari_drive_path` | The gurari file that is the same recording |
| `gurari_duration_s`, `gurari_duration_source` | Its duration (`decoded` by the gurari sync, or `header_estimate`) |
| `delta_s` | gurari − Telegram duration |
| `audio_corr`, `audio_lag_s` | Loudness-envelope correlation of a 4-minute stretch, and the lag where it peaks (null when not checked) |
| `hm_item_id`, `hm_copy_item_ids`, `hm_tier` | The chassidus.com item, from gurari's own HM crosswalk (`gurari/data/crosswalk/hm`) for a gurari match, or a direct HM match |
| `unified_rid`, `unified_series_id`, `unified_speaker_id` | The unified recording and series of that HM item; the message's speaker (73, or 59 for #5) |
| `tier`, `method`, `evidence` | `A` (`seq_chain`: an in-order run of ≥ 3; or `audio_envelope`: a re-cut copy found by audio), `B` (`duration_book`: the only same-book candidate in the window), `C` (`hm_duration_only`: another speaker's message near one of that speaker's HM items in length, unconfirmed); null for no match |

## crosswalk/summary.json

`window_s`, `min_chain`, `max_gap`, `audio`, `messages_matched_against_gurari` (R' Gourarie's), `hm_candidates` (thresholds, pairs planned and checked), `messages`, `tiers`, `by_category` (`<category>|<tier>`), `candidates_per_message`, `chance_by_shift` and `chance_mean` (tiers found with every duration shifted by ±45/60/90 s), `dropped_by_audio`, `recut_by_audio`, `with_hm`, `delta_s` (range on the duration matches).

## audio/files/ — upload results

Written by `scripts/upload.py` from the R2 manifest (`mgourarie/catalog/manifest.json`, drive-sync's manifest schema keyed by `source_id`). The same columns as gurari's `audio/files` where they exist: `source_id`, `layout_path`, `status`, `r2_audio_key`, `public_url`, `ok`, `warnings`, `last_error`, `source_*` (sniffed format, codec, sample rate, channels, bit rate, decoded duration, size, sha256, loudness, true peak), `output_*` (decoded duration, size, sha256, loudness, true peak), `channel_strategy`, `loudness_mode`, `correction_pass`, `normalizer_version`, `synced_at`.

## audio/sync_log.csv

One line per real upload run: `started_at`, `finished_at`, `elapsed_s`, `args`, `normalizer_version`, `catalog_to_upload`, `manifest_before`, `manifest_after`, `planned`, `done`, `failed`, `bytes_uploaded`, `audio_hours_encoded`.

## unified_map.json (hand-made)

The format of gurari's (`drive-sync/scripts/unified_link.py` docstring). Its label entries are copied from `gurari/data/unified_map.json` so both catalogs link alike; added here: `באתי לגני תש"מ`, `רמב"ם|הלכות בית הבחירה` (#5), the three Likkutei Sichos series, the two Moadim talks, and the Hemshech 5666 shiurim whose maamar the structure names (`ויכולו`, `אלה תולדות נח`, `ביום השמיני`).

## sync_state.json — the scrape point

When this source was last captured, in the form every source project shares ([INGESTING.md §7](../../INGESTING.md#scrape-points-by-source)). Written by hand from `raw/README.md` (the owner's Telegram download of 2026-12-16). After a recapture, add an entry with `shards.record_capture`, which keeps the other keys and recomputes `last_capture`:

```sh
python3 -I -c "import sys; sys.path.insert(0, 'otzer/scripts'); import shards; shards.record_capture('mgourarie/data/sync_state.json', {'captured': '2027-06-01T12:00:00Z', 'kind': 'full', 'what': '...', 'source': '...'})"
```

| Key | Meaning |
|---|---|
| `project`, `site` | this project and the source it captures |
| `last_capture` | UTC time (ISO 8601) of the newest `full` or `update` capture, or its day where only the day is known: the archive's copy of this source is complete up to about then. Read across every source project's `data/sync_state.json`, it answers "until when could the archive hold a copy of something?" |
| `resync` | how to bring this source up to date, and what it costs |
| `written_by` | what writes the file |
| `captures` | one entry per capture, oldest first: `captured` (when; the day where only the day is known), `kind` (`full`: the whole catalog; `update`: an incremental pass against the committed data; `partial`: some fields or some items, which does not move `last_capture`), `what`, `source` (where the time comes from) |
