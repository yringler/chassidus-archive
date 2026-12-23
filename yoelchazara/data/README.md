# data/: columns

Built by `../scripts/` from the captures in `../raw/`. Sharded tables are JSONL plus a `manifest.json` (format: [otzer/data/README.md](../../otzer/data/README.md)); `''`, `[]` and `null` mean the source or the audio does not say. A `*_method` column says how the column beside it is known. Nothing here is typed by hand: the tables of names are in `../scripts/rules.py`.

`n` (called `key` in the other tables) is a file's number for good. The archive's id for one of our files is `k-` and `n` in base 36.

## items/ (key `n`, 1,022 rows): the catalog

| Column | Meaning |
|---|---|
| `origin`, `id` | `podcast` (feed guid), `gdrive` (Drive file id), `r2_archive`, `heichal` (HM item id), `youtube` (video id) |
| `title`, `path` | as the origin has them; `path` is the Drive folder and file name |
| `audio_url`, `page_url` | the original file and its page at the origin |
| `site_id`, `site_url`, `site_title`, `site_lang`, `site_dup_of` | the same item on the index otzar-reb-yoel, and what it says of it; empty for a file it does not list |
| `bytes`, `mime`, `modified` | from the host's headers; `modified` of a Drive file is the day the folder listing shows |
| `duration_s`, `duration_method` | `decoded` (the whole file was decoded) or `listed` (the index's figure; the 25 YouTube videos) |
| `codec`, `bitrate`, `sample_rate`, `channels` | ffprobe |
| `published` | the feed's date, which the publisher sets to a few days after the farbrengen. Not when anything was published |
| `audio_uploaded` | the day the podcast host stored the audio (in its address) |
| `description`, `provided_by` | the episode's text; who it credits for the tape |
| `youtube_ids` | the same episode on the podcast's YouTube channel (same title) |
| `status`, `first_seen`, `last_seen`, `removed_seen` | `live`, `dead` or `removed`; the captures that listed it |

## audio_pairs/ (key `key`): files that are the same recording, by audio

One row per two files that share audio ([docs/overlap.md](../docs/overlap.md)). `a` and `b` are `n`.

| Column | Meaning |
|---|---|
| `verdict` | `same` (neither has a minute the other lacks), `a_holds_b`, `b_holds_a` (one has all of the other, and more), `overlap` (each has some of its own) |
| `r`, `speed`, `offset_s` | median correlation of the matching windows; how fast `a` runs against `b`; where `a` starts in `b` |
| `a_windows`, `a_hits`, `b_windows`, `b_hits` | one-minute windows of speech, one every 30 s, and how many matched |
| `a_extra`, `a_extra_s`, `b_extra`, `b_extra_s` | stretches `[start, end]` in seconds that only that side has (the first 20), and their sum |

`audio_pairs.json`: the rule, how often chance reaches its thresholds, and the counts, with the pairs heard and found different.

## archive_ids/ (key `key` = `n`, 719 rows): the archive's fields for our own files

| Column | Meaning |
|---|---|
| `title`, `title_method` | `source`: the origin's title. `tape`: the farbrengen and the tape's number and side, for files that are only numbered |
| `unified_speaker_id`, `speaker_method` | 8, R' Yoel Kahn, on every row (`source`) |
| `farbrengen`, `farbrengen_he`, `farbrengen_method` | the farbrengen it reviews, as the source names it, and the same in Hebrew by unified's names. `title`; `audio_match` (the episode it shares its audio with); `audio_match_hm` (the HM file it shares it with); `tape_note` (the uploader's index of the tapes); `file_name`; `folder_year` (only the year) |
| `farbrengen_days`, `farbrengen_days_method` | `[Hebrew year, MM-DD, letter, civil day]`; the letter is the source's, for one of several farbrengens on a day. `source_link` (the link in the episode's description), `parsha_shabbos` (the Shabbos the parsha was read that year), `parsha_shabbos_over_link` (the link was a slip), `occasion_day` |
| `parsha`, `cal`, `year`, `rebbe`, `genre`, `subject_methods` | unified's subject ids, each with its method. `year` is the farbrengen's. `genre` is `genre:chazara` on every row |
| `work`, `section`, `piece`, `topics`, `persons` | empty: no source says which sicha or maamar is where |
| `tape`, `tape_note`, `tape_note_parts` | the Drive's folder, tape number (or name) and side; what the uploader's index says of that number |
| `name_agrees` | whether that note or name agrees with the farbrengen the audio found; `null` where there is only one of them |
| `series_key`, `series_pos`, `series_method` | the year's series, and the place in it by the farbrengen's day |
| `part_no`, `part_no_method` | `title_number` (`(2)` in the title), `tape_order` (the place among the sides of one farbrengen's tapes) |
| `taught_year`, `date_precision`, `date_method` | the farbrengen's year: a chazara was given within days of it. **No source gives the day**, so `recorded_date` is null everywhere |
| `date_ceiling`, `date_ceiling_method` | the day the host stored the file: the recording is not later |
| `spoken_lang`, `spoken_lang_method`, `spoken_lang_catalog` | `archive_match` (HM's copy, whose language was heard in its audio), `source_language` (the index's tag), `source_language_copy` (the tag of a file with the same audio), `owner_default` (nothing else says: Yiddish, owner, 2026-12-23; the audio wins once it is heard); none for a blank tape; the index's own tag |
| `quality`, `superseded` | `partial`, `missing`, `missing_end`, `missing_beginning`, `incomplete`, `mostly_inaudible` as the source says; `blank` (nothing at speaking level: `speech_s` is 0); `stub` (under 2 minutes of speech); `removed`. `superseded`: the podcast marks it "(old)" |
| `same_as_src`, `same_as_ids`, `same_as_id`, `same_as_rid`, `same_as_method`, `same_as_tier` | the recording it is the same as: `hm` (unified rid), `yoelchazara` (`n`), `chasidut` or `yt` (their keys). Tier `A`: confirmed by audio |
| `main_method` | `event_audio_longer`: it holds the whole of the recordings in `same_as_ids`, and more, so it is the main one |
| `same_as_also` | with `main_method`: what it also holds, of other sources: `[source, id]` |
| `own_audio_s` | a copy: seconds it has that the main recording lacks (at most 300) |
| `adds_s` | a longer main recording: seconds it has that the archive's best copy lacks |
| `speech_s` | seconds that are not blank tape, by whole minutes |
| `farbrengen_key` | one key for every chazara of the same farbrengen: `yc:8:<year>-<MM-DD>`, from its days; `''` with no day. What the row is about, not an `event` it is part of |
| `audio_status`, `audio_url`, `audio_url_method`, `audio_bytes`, `audio_mime` | the R2 copy |

`archive_ids.json`: what is new and what is a copy, by origin, the methods' counts, and the **coverage** of every field in rows and hours. `farbrengens.to_settle`: the HM chazaras whose farbrengen rests on HM's file name alone (`links` `farbrengen_method` `hm_file_name`), to check against their transcripts (`rid`, `why`, `farbrengen`, `farbrengen_key`).

## Others

| File | What it holds |
|---|---|
| `links/` (key `n`) | the catalog's HM and YouTube rows and what they are here: `rid`, the `episodes` that are the same recording, the `main` file, and the farbrengen reviewed (`farbrengen`, `farbrengen_he`, `farbrengen_days`, `farbrengen_key`, `parsha`, `cal`), which HM's catalog does not give. `farbrengen_method`: `audio_match`, what those episodes say (205 HM rows); `hm_file_name`, HM's file name, for a row no episode matches (73). With the latter `farbrengen_days_method` may be `hm_file_date` (the name starts with the Hebrew date). Also the YouTube channel's videos that matched (`origin` `yt`, `key` 50,000,000 + ytchassidus's key) |
| `speech/` (key `n`) | seconds of each compared file that are not blank tape |
| `series/` | one series a year, and one for the files with no year |
| `r2_layout/` | the committed map from `n` to its key in R2. A key never changes |
| `r2/`, `r2.json` | every copy: key, address, size, sha256, md5, source, time; totals |
| `other_overlap.json`, `other_matches.json` | the comparison with the archive's other recordings of his: what was heard, what matched |
| `tape_notes.json` | the uploader's index of the tapes, by year and number |
| `calendar.json` | the Hebrew months and each Shabbos's parsha, 5735 to 5755 (`scripts/export_calendar.mjs`, from @hebcal/core) |
| `summary.json`, `sync_state.json` | the catalog's counts; when it was captured |

To record a capture by hand: `python -c "import sys; sys.path.insert(0, 'otzer/scripts'); import shards; shards.record_capture('yoelchazara/data/sync_state.json', {'captured': '<UTC time>', 'kind': 'update', 'what': '...', 'source': '...'})"` (`catalog.py` does it on every build).
