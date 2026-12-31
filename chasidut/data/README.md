# data/

Processed catalog of video.chasidut.net (and the chasidut.net WordPress front), built from the captures described in [`../raw/README.md`](../raw/README.md). From the monorepo root:

```sh
python3 -I chasidut/scripts/build.py       # items/, subcategories/, categories.json, teachers.json, wordpress.json, summary.json, sync_state.json
python3 -I chasidut/scripts/build.py update   # the same from the committed tables + raw/update/ (fetch.py update; ../docs/resync.md)
python3 -I chasidut/scripts/overlap.py     # overlap_items/, overlap.json, overlap_speakers.json (reads items/, otzer/data/catalog, unified/data)
python3 -I chasidut/scripts/audio_check.py # audio_checks/, audio_checks.json (from the frozen sample and raw/audio_check.json)
python3 -I chasidut/scripts/audio_check.py --hm-pass build   # hm_pass/, hm_pass.json (from raw/hm_pass/, committed rows for pairs not on disk; --items new by default); then overlap.py again
python3 -I chasidut/scripts/test_build.py  # parser tests + checks of the committed tables
```

The same captures give byte-identical output.

## Layout

```
data/items/manifest.json          one row per live item page: 12,068 videos + 36 audio (12,104 rows), key `key`
data/subcategories/manifest.json  one row per subcategory (697), key `sub_id`
data/overlap_items/manifest.json  one row per item the archive has or probably has (1,311), key `key`
data/audio_checks/manifest.json   one row per pair compared by audio (561: 190 sampled items × their candidates and decoys), key `n`
data/categories.json              the 29 categories: site count, pages, items, subcategories, hours
data/teachers.json                the site's 10 teacher lists (= uploader accounts) with the unified speaker id
data/new_speakers.json            hand-made (2026-12-21): title names no archive speaker had, with local ids; unified makes them speakers (20,000 + id)
data/overlap.json                 the tests (size, duration runs, single durations) with controls; in_archive / probably / new totals by teacher list and category
data/overlap_speakers.json        the same by speaker, plus the per-speaker hours floor
data/hm_pass/manifest.json        one row per pair of the HM audio pass (every unmatched non-Deitsch item × its HM candidates; one row per item with no candidate or no audio), key `n`
data/hm_pass.json                 the HM pass's rule, population, stage counts, stage-1 miss check, results by speaker and category, HM-vs-site trims, run log
data/audio_checks.json            the audio check's sample sizes, populations, rates per stratum, corrected estimate, calibration, HM-vs-site differences
data/wordpress.json               chasidut.net's WordPress posts, pages and categories (2 + 3 + 1)
data/summary.json                 counts, hours, sizes and quirk counts of this build (the numbers in ../README.md)
data/archive_ids/manifest.json    one row per item: its archive ids, each derived one with its method (12,104), key `key` as items
data/series/manifest.json         one row per series (the site's subcategory, else category, per speaker; 1,726), key `key`
data/pieces/manifest.json         one row per maamar or sicha an item names that unified has no piece for (101), key `key`
data/archive_review/manifest.json the ingest's review queue (one row per item and question), key `key`
data/archive_ids.json             the ingest's counts by method; `speaker_names`: the title names' matches, ambiguous names and groups of spellings, by name; `event_parts`: the event rule's counts and `to_settle` (below the review kinds)
data/event_audio/manifest.json    one row per event group checked by audio (2026-12-22; chasidut and YouTube copies against HM, otzer or chasidut.net, and extras), key `n`: the verdict the pairing reads
data/event_audio_files/manifest.json one row per file of a checked group: coverage, missing stretches, where it was met, offsets, scores; key `k` (= n × 100 + the file's place)
data/event_audio.json             the event audio check's calibration (known-same and known-different pairs, the threshold grid), thresholds and verdict counts
data/archive_map.json             hand map: the 29 categories and 212 subcategories (by id) to unified sids, areas, category flags (`title_day`, `short_ok`, `maamarim`, `genre`, `shape`), series shapes by subcategory (`series_shapes`), with the vocabulary gaps
data/overrides/                   read by archive_ids.py: spoken_lang/ (shards: `key` item key, `lang`, `method` audio_check, `series`), spoken_lang.json (the owner's hand decisions, method owner_override, `items` {key: {lang, method, note}}; wins over spoken_lang/), spoken_lang_series/ (shards, `key` a rank: undecided series first, then by hours; per series: decided lang or owner review, the sampled rows, per-clip labels, model, conf), duplicates.json (item key -> rid of the archive recording, r, offset_s, windows, parts; checked_different, unclear, decoys), transcript_duplicates.json (item key -> rid: pairs of transcript_checks/ the owner approved merging, written by hand); written by scripts/audio_overrides.py (docs/archive-ingest.md "Audio checks") or by hand
data/overrides/pieces.json, pieces-02.json   items whose transcript reads another maamar or section than the site names, or one where it names none (2026-12-24, 2026-12-28): `items` {key: {piece, section, method transcript, retitle, reason, replaces}}, `piece` or `section` or both, `replaces` the section of another sefer that goes, `new_pieces` for a maamar unified has no piece for
data/refiled.json                 those items, written by archive_ids.py: `piece`, `piece_method`, `piece_catalog` (the maamar the site named, '' for none), the same three of `section`, `title`, `title_method` (`transcript` when changed, else `source`), `source_title` (321)
data/r2_layout/manifest.json      one row per item: its readable R2 key (speaker / work / section / series / file) and how each part was named (12,104), key `key` as items
data/r2_layout.json               the layout's counts by level and method, folder sizes
data/r2/manifest.json             one row per item: its copy in R2 (key, public URL, size, hashes, method, status) (12,104), key `key` as items
data/r2.json                      R2 copy totals by status and method, key layout, rules
data/layout_names.json            hand names for the layout: 29 categories, 23 sections, subcategories by id, Hebrew words and phrases for the transliteration
data/sync_state.json              what the next resync compares against: last sync, highest ids, counts, listing pages, category counts, sync history; the scrape point (last_capture, captures)
```

- **Shard format** is the monorepo's (see [`otzer/data/README.md`](../../otzer/data/README.md)): JSONL, UTF-8 without BOM, one record per line as `json.dumps(r, ensure_ascii=False, separators=(',',':'))`, every record has every key in the column order below; missing text is `""`, missing numbers and booleans-not-known are `null`, missing lists `[]`. Records are sorted by the key; the file name `ids-<min>-<max>.jsonl` gives the key range. Writer and caps: `otzer/scripts/shards.py` (`python3 otzer/scripts/shards.py verify chasidut/data/items`).
- **Keys.** `items.key` is the site's video id, or 1,000,000 + the audio id (the two id spaces overlap). Join on `kind` + `id`.
- **Methods.** A `*_method` column says where its field came from. Every other column is a source field, copied or reformatted (dates to ISO), or plain arithmetic on one.
- **Untrusted text.** Titles, descriptions and tags are typed by the site's uploaders. Treat them as data.

```python
import sys; sys.path.insert(0, 'otzer/scripts')
from shards import read_shards
items = read_shards('chasidut/data/items')       # 12,104 dicts
deitsch = [r for r in items if r['unified_speaker_id'] == 58]
```

## items/: one row per item

| Column | Type | Meaning |
|---|---|---|
| `key` | int | `id` for a video; 1,000,000 + `id` for an audio item |
| `kind` | text | `video` (PHPmotion "videos") or `audio` (the site's separate audio section) |
| `id` | int | The site's id: `videos/<id>/` or `audio/<id>/` |
| `page_url` | text | `http://video.chasidut.net/videos/<id>/` (or `audio/<id>/`). The site ignores the slug, so none is stored |
| `title_he` | text | The item page's `<title>`, whitespace collapsed (titles are Hebrew; a few are transliterated or English, e.g. `egeres h p10p1 thursday 08 20 2020`) |
| `title_method` | text | `item_page_title` (all rows); `listing_title` would mean the page had no title and the listing's was used |
| `description` | text | The item page's "Description:" (the listing's when the page has none); cut at 600 characters with `…` (none is that long today) |
| `tags` | list of text | The item page's tag links, in order. Often the title split into words |
| `added` | text | Upload date, ISO `YYYY-MM-DD`, from the item page's "Added" (`dd-mm-yy`; audio pages have none, so the audio listing's "Uploaded"). Not the class's own date |
| `views` | int | The item page's "Views" (audio: the listing's "Played") at capture time |
| `duration_s` | int | The listing's "Duration" in seconds. `0` on 27 items whose listing says `00:00`. The pages themselves give no duration |
| `member` | text | The uploader account ("Connect with <member>"): `chasidut1`, `chasidut`, `sdbl`, `hachozer`, … |
| `teacher_lists` | list of text | Keys of the site's teacher lists (`videos/load/<key>`) holding the item: `deutch`, `levin`, `hachozer`, `general`, `gopin`, `vechter`, `ofen`, `grarey`, `segal`, `slavitizky`. Each list is one uploader account (see `../docs/survey.md` Speakers) |
| `speaker_he` | text | The speaker: a unified speaker's `name_he` (method `text_name`), the teacher list's name on the site (`site_teacher_list`), or "רבנים שונים" (`site_teacher_list_various`); `""` when unknown |
| `speaker_method` | text | `text_name` (title + description name exactly one archive speaker; rule `scripts/rules.py` `speaker_from_text`; 3,653), `site_teacher_list` (7,686), `site_teacher_list_various` (109), `""` (656) |
| `unified_speaker_id` | int | `unified/data/speakers` `speaker_id` of `speaker_he`; null for "various" and unknown. For a teacher list, the hand match in `build.py` `TEACHERS` |
| `speaker_text_ids` | list of int | Every unified speaker the title + description name (`rules.speaker_from_text`); two or more means a panel or joint farbrengen (51 rows) |
| `list_speaker_differs` | bool | The item is on a named teacher list and the text names a different single speaker (350 rows; the text wins) |
| `categories` | list of text | Category names whose listing holds the item (exactly one for 12,066 videos; `[]` for videos 312 and 3137 and for audio) |
| `subcategory_ids` | list of int | `subcategories.sub_id` of every subcategory listing holding the item (one for 11,397 items, none for 707) |
| `in_recent` | bool | On `videos/load/recent` (all videos) or `audios/load/recent` (all audio) |
| `special` | bool | On `videos/load/special` ("מיוחדים" selection, 212) |
| `listed` | bool | On any listing (all rows today) |
| `mp4_url` | text | The video file named on the page (`http://video.chasidut.net/uploads/<token>.mp4`); `""` for audio |
| `mp4_status` | int | HTTP status of a HEAD of `mp4_url`; null if not HEADed |
| `mp4_bytes` | int | Content-Length of that HEAD when 200 |
| `mp4_modified` | text | Its Last-Modified, ISO UTC |
| `mp3_url`, `mp3_status`, `mp3_bytes`, `mp3_modified` | | The same for the audio file (`uploads/audio/<token>.mp3`), present for video and audio items |
| `zip_url` | text | The "דף מקורות" source sheet (`uploads/mekorot/<token>.zip`) when its HEAD answered 200, else `""`. Every video page links one |
| `zip_status`, `zip_bytes` | int | HEAD status and size of the zip; null where it was not HEADed (only every 10th video id is, see `../raw/README.md`) |
| `hours` | float | `duration_s / 3600` (`hours_method` `listing_duration`, 12,077 rows); for a 0 duration, `mp3_bytes × 8 / (median kbps of items added the same year × 1000) / 3600` (`mp3_bytes_at_year_median_kbps`, an estimate, 25 rows); null if neither (2) |
| `hours_method` | text | `listing_duration`, `mp3_bytes_at_year_median_kbps`, or `""` |
| `status` | text | `live`, or `removed`: a sync found the item page saying "could not be found". A removed row keeps its fields as last seen (its R2 copy stays); counts in the other tables and `summary.json` are over `live` rows ([`../docs/resync.md`](../docs/resync.md#removed-items-stay-in-the-data)) |
| `first_seen` | text | ISO date of the first capture that saw the item: `2026-12-17` for every item of the first full capture (they were there before; `added` says since when), else the sync that found it |
| `last_seen` | text | ISO date of the last capture whose item page or any listing page showed it |
| `removed_seen` | text | ISO date of the first sync that found it removed; `""` while live |
| `page_seen` | text | ISO date of the capture of the item page the page fields (title, description, tags, views, member, media URLs) come from |
| `listing_sig` | text | Fingerprint of its row on the recent list: sha1 of title, description, duration, upload date and tags as the list prints them (not views), first 12 hex digits (`build.py` `listing_sig`). A resync refetches the page of an item whose fingerprint changed. `""` if the item is on no recent list |

## subcategories/: one row per subcategory

| Column | Type | Meaning |
|---|---|---|
| `sub_id` | int | The site's subcategory id (`subcategory/<id>/<slug>`) |
| `name` | text | Its name as the category sidebar shows it (some cut mid-character by the site: `…�`) |
| `slug` | text | Its URL slug |
| `categories` | list of text | The category (by name) whose sidebar lists it; one for every subcategory |
| `pages` | int | Listing pages captured |
| `items` | int | Items whose `subcategory_ids` hold it |
| `url` | text | Listing URL |

## overlap_items/: one row per item the archive has or probably has

Built by `scripts/overlap.py`; the tests, their controls and counts are in `../docs/survey.md` "What the archive already has". Items not listed are new to the archive.

| Column | Type | Meaning |
|---|---|---|
| `key`, `kind`, `id` | | As items |
| `unified_speaker_id` | int | As items |
| `status` | text | `in_archive` (a file-size match, 936, or an HM copy confirmed by audio, 357) or `probably` (an R' Deitsch HM duration run, 6, or an unclear HM-pass item, 12) |
| `method` | text | `size_otzer_A` (otzer filesize − site mp3 bytes in 4,250–4,360; 805), `size_otzer_B` (4,100–4,400 otherwise; 131), `duration_run` (HM recordings 3–4 s longer, in a run, not refuted by the HM pass; 6), `audio_hm` (the HM pass found a same pair; 357), `audio_hm_unclear` (its best pair is unclear; 12) |
| `otzer_media_id` | int | The matched `otzer/data/catalog/media` id (size matches) |
| `rids` | list of int | `unified/data/recordings` rids of the match (up to 6; `audio_hm*`: the HM recordings scored same, or unclear) |
| `hm_rids` | list of int | HM recordings in the same unified cluster as a size-matched otzer recording; `audio_hm*`: as `rids` |
| `size_diff` | int | otzer filesize − site mp3 bytes |
| `dur_diff` | float | otzer length_s − listing duration_s (size matches); HM duration − listing duration (`audio_hm*`) |
| `audio_score` | float | `audio_hm*`: the HM pass score of the best matching pair (`hm_pass.score`); null otherwise |

By the controls in overlap.json about 95 of the 936 size matches and 14.5 of the 56 run rows are chance. The audio check (`audio_checks/`) found 36 of 40 sampled `size_otzer_A` rows, 12 of 20 `size_otzer_B` and 17 of 25 HM-run rows of the old rule to be the same recording. A size or run row is a test result, not a confirmed duplicate. An `audio_hm` row is confirmed by audio, pair by pair (`hm_pass/`). Of the 56 old run rows, 50 were compared by the HM pass: 43 became `audio_hm`, and 7 had every run recording found different, so they were dropped. The 6 left are R' Deitsch's, whom the pass did not compare.

## audio_checks/: one row per compared pair

Built by `scripts/audio_check.py` (rule, seed and windows in its docstring; findings in `../docs/survey.md` "Audio check of the overlap"). The sample was drawn on 2026-12-17 from the overlap_items of that day (before the duration-run rule was narrowed) and is frozen here: a rebuild reads the pairs from these rows. Join `key` to `items`, `rid` to `unified/data/recordings`.

| Column | Type | Meaning |
|---|---|---|
| `n` | int | Row number (the sample's order) |
| `key` | int | `items.key` of the sampled site item |
| `stratum` | text | `a` (size_otzer_A), `b` (size_otzer_B), `c_otzer` / `c_hm` (old duration-run rows whose rids were all otzer / included HM), `d_random` (a uniform draw of items with no overlap row), `d_focus` (new R' Deitsch items in ספר של בינונים, סידור עם דאח, תורה אור) |
| `role` | text | `candidate` (an archive recording the item may be) or `decoy` (the speaker's nearest-duration recording that is no candidate: a known-different pair for calibration) |
| `rid`, `src` | int, text | The archive recording and its source (`otzer`, `hm`); null on the 10 `no_candidate` rows |
| `dur_diff` | int | Archive duration − listing duration, s |
| `method` | text | `envelope_window` (otzer: one 3-minute window ± 60 s), `envelope_hm_profile` (HM: start, middle and end windows, −180…+120 s), `no_candidate` (nothing within the search ranges), `not_compared` |
| `score` | float | Pearson r of the loudness envelopes at the best lag (HM: the second-best window) |
| `offset_s` | float | Archive time − site time at the best lag (HM: the middle window), approximate to a second |
| `win_scores`, `win_offsets` | list | HM: [start, middle, end] window scores and offsets (null where not run); `[]` for otzer |
| `verdict` | text | `same` (score ≥ 0.7), `different` (< 0.4; also every `no_candidate` row), `unclear` |
| `item_verdict` | text | The item's verdict in its stratum: `same` if any candidate is, else `unclear` if any is, else `different` |
| `hours` | float | `items.hours` |
| `bytes_identical` | bool | Strata a, b: 4 KB from the middle of the site mp3 are found in the otzer file at the same offset + the size difference; null elsewhere |
| `head_s`, `tail_s`, `mid_shift_s` | float | HM `same` pairs: start offset (HM audio before the site's first second: its intro), HM − site length after the end window, end − start offset (a cut or insert in between); null when that window did not match |

## transcript_checks/: one row per item compared by transcript

Built by `scripts/transcript_check.py` (rule and thresholds in its docstring; findings in `../docs/archive-ingest.md` "Transcript checks"). Every `size_otzer_B` item of `overlap_items/` against its archive recording. `transcript_checks.json` has the counts, the thresholds and the control.

| Column | Type | Meaning |
|---|---|---|
| `key` | int | `items.key` |
| `rid` | int | The archive recording compared |
| `verdict` | text | `same`, `different`, `unclear` (none so far) or `no_transcript` (a side has none: every column after this is null). A verdict merges nothing: see `overrides/transcript_duplicates.json` |
| `overlap` | float | Distinct five-word runs in both transcripts, over those of the shorter one |
| `offset_s` | float | Archive time − item time, s: the median over the aligned segments |
| `timed` | float | Share of the aligned segments within a second of `offset_s` |
| `segments` | int | Aligned segments: their first words match between the two transcripts |
| `words`, `archive_words` | int | Words in each transcript |
| `dur_diff` | float | Archive file's length − item file's length, s, as transcribed |
| `lang`, `archive_lang` | text | The language each was transcribed in; where they differ no words are expected to match |
| `content_id`, `archive_content_id` | text | The transcripts compared (`content_id` in `../../transcripts/data/files/`) |

## hm_pass/: one row per pair of the HM audio pass

Built by `scripts/audio_check.py --hm-pass` (rule in its "HM pass" section; findings in `../docs/survey.md` "Full HM pass"). Population: every item with no file-size match (`overlap_items` method `size_otzer_*`) whose `unified_speaker_id` is not 58 (R' Deitsch), with or without a speaker. Each item has one row per HM candidate, or one row saying why it has none. Rows are in item-key order, candidates by rank. Join `key` to `items`, `rid` to `unified/data/recordings`, `hm_item_id` to `chassidus/data/catalog/items`. `overlap.py` folds the item verdicts into `overlap_items` (`audio_hm`, `audio_hm_unclear`).

| Column | Type | Meaning |
|---|---|---|
| `n` | int | Row number |
| `key` | int | `items.key` |
| `unified_speaker_id` | int | As items; null for items with no speaker (compared with every HM recording) |
| `group` | text | `speaker` (candidates are that speaker's HM recordings) or `no_speaker` (any speaker's) |
| `in_window` | int | HM recordings with HM duration − listing duration in −180…+120 s; null when the item has no live mp3 or is under 60 s |
| `capped` | bool | `in_window` > 8: only the 8 nearest to +3.8 s were compared |
| `rank` | int | 1 = nearest to +3.8 s; null on `no_candidate` / `no_audio` rows |
| `rid`, `hm_item_id` | int | The HM recording compared |
| `dur_diff` | int | HM duration − listing duration, s |
| `s1_score`, `s1_offset_s` | float | Stage 1: Pearson r of the loudness envelopes of a 90 s site window at 45% against the HM stretch at dur_diff −30…+90 s; offset = HM time − site time |
| `stage2` | text | Why the pair got the three-window profile: `s1_pass` (s1_score ≥ 0.5), `miss_check` (a fixed 5% draw of the rest, to measure stage 1's misses), `""` (not run) |
| `score` | float | The pair's score: stage 2's second-best window where it ran, else `s1_score` |
| `win_scores`, `win_offsets` | list | Stage 2: [start, mid, end] window r and offset; `[]` where stage 2 did not run |
| `method` | text | `envelope_hm_profile` (stage 2), `envelope_s1` (stage 1 only), `no_candidate` (no HM recording in the window), `no_audio` (dead mp3 or under 60 s), `not_compared` (a fetch failed) |
| `verdict` | text | Stage 2: `same` (score ≥ 0.7), `different` (< 0.4), `unclear`. Stage 1 only: `different` (s1 < 0.5). `no_candidate`: `different`. `no_audio`, `not_compared`: `not_compared` |
| `item_verdict` | text | The item's: `same` if any pair is, else `unclear`, else `not_compared`, else `different` |
| `head_s`, `tail_s`, `mid_shift_s` | float | `same` pairs: start-window offset (HM's intro, or minus what HM trimmed from the start), HM − site length after the end window (+ = HM has more at the end), end − start offset (a cut or insert in between); null where that window did not match |
| `hours` | float | `items.hours` |

## archive_ids/: the archive's ids for each item

Built by `scripts/archive_ids.py` (rules in `scripts/archive_rules.py`, tests `scripts/test_archive_ids.py`); how and why: [../docs/archive-ingest.md](../docs/archive-ingest.md). The sites' data build reads it (source `chasidut`, ids `c-<key in base 36>`). Every sid is a `unified/data/subjects` sid, or a piece in `pieces/` (below).

| Column | Type | Meaning |
|---|---|---|
| `key`, `kind`, `id` | int, text, int | As items |
| `unified_speaker_id`, `speaker_method` | int, text | Copied from items; for a speaker-less row whose title names one speaker the archive has (below), that speaker and the `speaker_title_method` it was matched by; else, since 2026-12-21, the one speaker an English name in the title names (`text_name_en`: the channel's name rule, `ytchassidus/scripts/rules.py`, through `archive_rules.ytchassidus_rules`; 'Farbrengen 19 Kislev, Rabbi Yosef klyan 5781'; 61 rows). Since 2026-12-30 the same rule on Hebrew titles (`text_name_channel`), and `title_first_of_several`: a joint class, the one its title names first |
| `co_speakers` | int list | the other speakers of a joint class, unified ids in the title's order (9 rows); `[]` otherwise |
| `speaker_title`, `speaker_title_method` | text | A speaker-less row: the one name its title (else description) gives after 'הרב' / 'ר' (`archive_rules.title_speaker`); a farbrengen's anywhere, another row's only where the site credits the speaker (`title_speaker_spans`, at the end or before a dash; 2026-12-18). 284 rows. How it was matched (`archive_rules.SpeakerNames`, ../docs/archive-ingest.md "Speaker names: one person, several spellings"): `title_speaker` (no archive speaker obviously has it: text only; 140), `title_speaker_name` (the name, two words or more, ends exactly one speaker's name as spelt; 50), `title_speaker_surname` (one word, exactly one speaker's surname as spelt; 34), `title_name_normalised` (another spelling of a speaker's name: the surname's skeleton and first names that fit only that speaker; 26), `title_surname_unique` (one word whose skeleton only one speaker's surname has; 7), `title_first_name_alias` (as title_name_normalised through a short form of a first name, צבי / הערשל; 11), `title_name_hand` (a typo in `archive_rules.NAME_HAND`; 16); `""`. A bare surname matches only when no title or description credits it with another first name. Two names or more: none (review `speaker_title_several`) |
| `speaker_name`, `speaker_name_method` | text | The speaker to show on a speaker-less row whose title names someone no archive speaker obviously is (`speaker_title_method` `title_speaker`; 140 rows, 66 names before 2026-12-21, 42 rows, 20 names since most became unified speakers): `title_speaker` (the title's own spelling) or `title_name_grouped` (one person's spellings shown as one, the fullest: `archive_rules.group_names`; 21 rows, the row's spelling stays in `speaker_title`); `""` otherwise. `unified_speaker_id` stays null; a farbrengen's event key is `t:<speaker_name>` |
| `rebbe` … `piece` | lists | Subject sids by facet: `rebbe`, `work`, `section`, `parsha`, `cal`, `year`, `genre`, `topics` (topic and tag sids), `persons`, `piece` |
| `subject_methods` | object | sid → how it was set: `item_map` (hand, by item, archive_map.json `items`), `category_map`, `subcategory_map` (hand, archive_map.json), `subcategory_rule`, `title_classifier`, `title_day` (a day and its month read from the title in a category marked `title_day`, Hayom Yom: `archive_rules.title_days`; they replace the subcategory's month), `subject_parent` (a piece's section, a piece's or section's works and Rebbe), `work_parent`, `work_rebbe`, `work_genre`, `farbrengen_class_year` (a `genre:farbrengen` row the taxonomy gave no year: `year:<taught_year>`, since a farbrengen's year is when it was held, as unified gives every HM farbrengen; 902 rows); since 2026-12-21 `title_genre_word` (memories are `genre:story`: `archive_rules.memory_words`, not Rosh Hashana's Malchiyos-Zichronos-Shofros) and `title_topic_class_on` ('שיעור ב<topic>': `archive_rules.class_on_topics`; 'שיעור ביג עיקרים' is `topic:yud_gimmel_ikkarim`) |
| `subject_method` | text | The strongest method among the item's sids, `""` when none. From 2026-12-17 `subject_methods` also has the maamar placement (`scripts/archive_place.py`): `dibur_subcategory`, `dibur_title`, `dibur_title_new`, `ls_title`, `hemshech` (pieces), `hemshech_maamar`, `piece_section` (sections), and `category_genre`; from 2026-12-18 `dibur_subcategory_variant`, `dibur_title_variant`, `dibur_title_other_section` (pieces, see `piece_method`) and `title_section` (a named part of a work the title names, unified works.json `title_sections`: Or HaTorah שיר השירים 49, פסח 6, במדבר 3, ענינים 1; Derech Chaim הקדמה 29) (`genre:maamar` from a category's `genre` in archive_map.json, where nothing else gave a genre). An item_map entry may also `drop` sids the category or subcategory gives wrongly |
| `piece_method` | text | How the row's piece was found: `transcript` (2026-12-24: its transcript reads this maamar and the site names another, `overrides/pieces.json`; what the site said is in `refiled.json`; 46), `dibur_subcategory` (the subcategory's words open one existing piece of the row's section, or of its Rebbe's year), `dibur_title` (the title's ד"ה does), `dibur_title_new` (a new piece in `pieces/`), `dibur_subcategory_variant` / `dibur_title_variant` (the words open a piece only as a spelling variant: a final ה added or cut, a final ה/ת, a word cut short, two words typed as one; `archive_rules.words_variant`, tried after the exact comparison; 40), `dibur_title_speaker` / `dibur_subcategory_speaker` (several pieces fit the words equally, and the row's speaker has recordings on exactly one of them, by unified recordings `piece_sid`: that one; 4, R' Kaplan's 3 ששת ימים classes on (א) and R' Ofen's on (ב), the latter confirmed by its HM audio match), `dibur_title_other_section` (the one piece with that opening in another section of the same work, when the row's section is a holiday, the title names the piece's section, or the two are neighbouring parshiyos; the row's section is moved to the piece's, `piece_section`; 35), `ls_title` (Likkutei Sichos volume, parsha and sicha), `hemshech` (its hemshech maamar's piece), or the subject method that gave it (`subcategory_map`, `subcategory_rule`, `item_map`); `""` with no piece |
| `hemshech_key`, `hemshech_maamar`, `hemshech_method`, `hemshech_matched` | text | A row of a hemshech's work, placed by unified's rule (`unified/scripts/hemshech.py` `Placer`, the one HM, otzer and gurari rows go through) with no year: the hemshech, the maamar key (`""` when none), `opening`, `opening_unquoted`, `none`, and the pattern that matched |
| `area`, `area_method` | text | A hand-made group of its category's subcategories (archive_map.json `categories[c].areas`; so far only הלכה: `shabbos`, `moadim`, `tefila_mitzvos`, `other`, labels there); `subcategory_map` (the subcategory's `area`), `item_map` (an item the site filed under no subcategory), `""` |
| `series_key`, `series_method` | text | `sub:<sub_id>:<speaker>` (`subcategory_speaker`), `cat:<category>:<speaker>` (`category_speaker`), or `run:<hash>:<speaker>` (`title_numbered_run`: in a category-level series, 3 or more titles ending "- n" on one stem, `archive_rules.dash_runs`) |
| `series_pos` | int | Place in the series from 1, in upload order (added, then id); in a `title_numbered_run` series whose parts are distinct, in part order; in a `section_ord` series by maamar `ord`, then, for a maamar taught twice in the series (a part number repeats and its rows state two class years or more), by run (`taught_year`, none last), then part, then class date (2026-12-18: R' Yoel Kahn's ושבתה, 5773 parts 1-6 then 5778 parts 1-2) |
| `part_no`, `part_no_method` | int, text | The last "חלק n" of the title (1–199, not after שיחות; `title_chelek`), else a trailing "- n" (digits or a canonical Hebrew numeral, 1–199) on a stem that two or more of the speaker's titles share with distinct numbers (`title_dash_run`, `archive_rules.dash_part`/`dash_runs`) |
| `taught_year`, `recorded_date`, `recorded_cal`, `date_precision` | int, text, text, text | The class's Hebrew year, ISO day, `cal:MM-DD` sid, `day` / `hebrew_year` |
| `date_method` | text | `desc_gregorian_weekday`, `desc_gregorian`, `title_hebrew_date`, `title_hebrew_year`, `desc_hebrew_date`, `desc_hebrew_year`, `title_bare_year`, `desc_bare_year`, `title_shnas_year` ('שנת <year>' in the title with no lower bound on the upload: `archive_rules.shnas_year`; 79), `title_short_year` / `desc_short_year` (a farbrengen's year in two letters, 'סט', 'שע': `archive_rules.short_year`; 48), `""` |
| `date_ceiling`, `date_ceiling_method` | text | The upload day, `site_added`: an upper bound, never the class date |
| `spoken_lang`, `spoken_lang_method` | text | `he`/`yi`/`en`; `text_language_word`, `archive_match`, `speaker_majority`, `series_majority` (a row with none in a series whose rows with a language are 5 or more and 90% one language; 271), `owner_override` / `audio_check` (data/overrides/spoken_lang.json and spoken_lang/, over every rule); since 2026-12-22 `audio_lid`, `audio_tiebreak`, `audio_lid_v3`: heard in the audio (`../../transcripts/data/lang/`, applied 2026-12-22 by `../../transcripts/scripts/lang_apply.py`; see [its doc](../../transcripts/docs/apply.md)), over every rule and `audio_check` (a whisper-small sample per series), not over `owner_override` Since 2026-12-30 also `transcript_words`, `transcript_excerpts` and the estimates `same_recording`, `audio_and_teacher`, `teacher_language` ([Settled](../../transcripts/docs/language.md#settled)): only a song has no language. |
| `spoken_lang_catalog`, `spoken_lang_catalog_method`, `spoken_lang_held` | text, text, bool | the language and method before the audio (equal to `spoken_lang` where the audio did not change it); `spoken_lang_held` true where the source's own Yiddish met audio Hebrew and the catalog value was kept (none here: the rule holds otzer's and the Drive folders' own words) |
| `duration_s` | int | As items |
| `quality` | list | `stub` (under 2 minutes, except in a category marked `short_ok` in archive_map.json: Hayom Yom readings), `deleted` (title נמחק), `no_audio`, `duplicate` (data/overrides/duplicates.json names the item a repeat of another chasidut item: counted nowhere, as a stub) |
| `audio_status` | text | `ok`, `pending`, `lost`, `failed` (data/r2) |
| `audio_url_method`, `audio_bytes` | text, int | `r2_upload` when data/r2 has an `ok` copy, else `""`. The URL itself is data/r2 `public_url` (joined by `key`), not repeated here: readable R2 keys made rows too long for the 2,000-character line limit (2026-12-18) |
| `same_as_rid`, `same_as_rids`, `same_as_method`, `same_as_tier` | int, list, text, text | The archive recording from overlap_items; tier `A` (`size_otzer_A`, `audio_hm`: clustered in the sites) or `B` (`size_otzer_B`, `duration_run`, `audio_hm_unclear`: recorded only); or from data/overrides/duplicates.json (`owner_override`, `audio_check`, tier `A`) or transcript_duplicates.json (`transcript_check`, tier `A`); or `event_audio` (tier `A`, 2026-12-22): an event group the whole-file audio check (`scripts/event_audio.py`, data/event_audio/) found the same recording, or whose copies the other side's audio contains, `same_as_rids` the parts its audio was found in; or `event_audio_longer` (tier `A`, 2026-12-22): this item holds the whole of the recordings in `same_as_rids` and more, and is the main row of their cluster (`main_method`); or `event_parts` (tier `A`, 2026-12-21): a farbrengen whose rows here and the archive's (HM or otzer) rows of one speaker, day and class year add up to the same length within 5% (unified `pairing.event_pairs`, `archive_ids.event_parts`), `same_as_rid` the archive part this item overlaps most and `same_as_rids` every part of the evening; [../../unified/docs/pairing.md](../../unified/docs/pairing.md) "event_parts" |
| `main_method` | text | `event_audio_longer` (2026-12-22): this row, not the archive's, is the canonical row of its cluster, because it holds the whole of what it is the same as and more (owner: "make the longer version the main one"; yes for now, with a TODO: `to_settle` `extra_audio`); `""` else. It keeps what the held copies know and it does not, method `from_contained_copy` in `subject_methods` and `date_method` (`archive_ids.carry_contained`). [../../unified/docs/pairing.md](../../unified/docs/pairing.md) "event_audio_longer" |
| `pass_key`, `pass_year`, `pass_pos` | text, int, int | Which pass through its work the row is: one speaker's course through the work, start to end (`archive_rules.passes`, `archive_ids.passes_and_events`). Key `<work>:<speaker>:<year>` (`tanya/likkutei_amarim:58:5774`; `.2` for a smaller second pass in a year), the year the Hebrew year of the class three quarters through the pass, the place in it from 1. `""`/null where the rule does not hold for the speaker's work or the row is out of order, undated, or in a bulk upload. Rule, counts and examples: ../docs/archive-ingest.md "Passes, Tehillim, Hayom Yom days, events" |
| `pass_method` | text | `section_restart` (ordered by its class day `recorded_date`), `section_restart_upload` (by its upload day), `date_in_pass` (no section of the work; its day falls in one pass, padded 14 days), `""` |
| `pass_work`, `pass_cycle`, `pass_course`, `pass_name`, `pass_name_en` | text, text, int, text, text | The pass as a course (series replan item 2): the work's sid, the cycle (`<work>:<speaker>`, shared by a speaker's passes through one work), the course id (`hash_key('course|<speaker>|pass:<pass_key>')`, unified courses.py's key rule), its name (the work's label and the year, `לקוטי אמרים תשע"ב`; English `Likkutei Amarim 5772`) |
| `course`, `course_key`, `course_method`, `course_join`, `course_name` | int, text, text, text, text | The row's course by unified courses.py's keys (reb-shlomo-kaplan replan item 1; `archive_ids.course_key_of`): its piece (`p:`), its Derech Mitzvosecha section (`c:`), its farbrengen event (`e:<event_key>`), else its deepest work and its one year (`w:`). The id is unified's hash of speaker and key, so a row joins the speaker's existing HM/otzer course (`existing`) or starts one (`new`). None for a row with a pass (the pass is its course), no speaker, or `genre:ideas`. `course_name`: the existing course's name, else the label of the piece, section, work and year, or the event's occasion and year |
| `event_key`, `event_method` | text | A farbrengen (`genre:farbrengen`) with an occasion and a class year: `<speaker>:<most specific cal sid>:<taught_year>` (`58:cal:03-19:5774`); the parts of one farbrengen share it. With no speaker the upload day is added, `0:<cal sid>:<year>:<date_ceiling>` (`occasion_year_upload_day`): rows of different speakers share an occasion and year. Where a part number repeats under one key, the rows in upload order (`date_ceiling`, then key) start a new evening at each repeat, keyed `.2`, `.3` (`occasion_year_part_split`, on every row of a split key). `occasion_year`, `""`. From 2026-12-17: a row with no speaker but a `speaker_title` is keyed `t:<name>:…`; a farbrengen with no class year or no occasion is keyed `<speaker>:<occasion, else sub<subcategory id>, else cat>:<date_ceiling>` (`occasion_upload_day`, `occasion_upload_day_part_split`): every farbrengen row has an event |

## series/: one row per series

`key` (hash of `chasidut-series|<series_key>`), `series_key`, `name` ("category / subcategory", Hebrew as the site writes it), `name_method`, `category`, `sub_id`, `sub_name`, `sub_label`, `speaker_id`, `sids` (the sids every member has), `members`, `hours`, `first_added`, `last_added`, `order_method` (`upload_order`, `title_part` for a run in part order, or `section_ord`: a series most of whose rows are on a hemshech maamar, by the maamar section's `ord`, then `part_no` (none last), then the class date; 2 series). Added 2026-12-17: `shape`, `shape_method` (what the series is: `course` one run through a text, `section` one chapter, parsha or siman across passes, `topic`, `occasion`, `recurring` one text taught again each year, `collection`; `category_map` from the category's `shape` in archive_map.json, `subcategory_map` from `series_shapes`, by subcategory or `<subcategory>:<speaker>`; 24 `course`); `work`, `work_method` (the most specific work every member has, `members_all`: a Tanya chapter series is its part, not `work:tanya`); `lang`, `lang_method` (the `spoken_lang` of more than half its rows, `rows_majority`, after the audio; 1,178 of 1,726 before it). A `title_numbered_run` series (`name_method`) has `sub_id` null and the run's stem in `sub_name`. `sub_label` is `sub_name` as the sidebar shows it, without the site's stray brackets and cut-off tails (`archive_rules.clean_label`: "הלכות מזוזה)" → "הלכות מזוזה"), `""` for a whole-category series; the sites' series labels use it.

## pieces/: maamarim and sichos unified has no piece for

Built by `scripts/archive_ids.py` (`scripts/archive_place.py` `Placer.minted_rows`; rule in ../docs/archive-ingest.md "Maamarim, hemshechim, Likkutei Sichos"). `key` (hash of `chasidut-piece|<sid>`), `sid` (`piece:<work or Rebbe>:<year or 0>:<first three words>`, unified's `subjects.piece_sid`; `_2` when unified has that sid for a maamar of another section), `label_he` (the most common wording of its items' ד"ה, or `חלק <vol> - <parsha> - שיחה <n>` for a sicha), `owner`, `year`, `section`, `parent_sid` (its section, the Rebbe's year section, or the Rebbe), `method` (`dibur_title_new`, `ls_title`, or `transcript` for one that `overrides/pieces.json` names), `items`, `chabadorg_aid` (chabad.org's entry for it, where a hand decision gives one; else null). The sites' data build adds them as piece subjects.

## archive_review/: the ingest's review queue

`key`, `kind` (`no_subject`, `speaker_list_differs`, `speaker_several`, `speaker_name_match` (a speaker set from a title's name by the 2026-12-18 rules, or on a row that is not a farbrengen: `<name> -> speaker <id> (<method>)`), `speaker_name_ambiguous` (a title's name that fits two speakers, another first name, or a surname the texts credit with another first name: `<name>: <why> <candidates>`), `probable_same`, `title_work_differs`, `hemshech_unplaced`, `quality_stub`, `quality_deleted`, `quality_no_audio`, `speaker_title` (a title-derived speaker name to check), `speaker_title_several`, `speaker_title_none`, `duplicate_override`, `event_parts` (an item paired by the event rule: both sums of lengths and the difference), `event_audio` (the same, decided by the audio check: the detail ends with its verdict)), `item_key`, `detail`, `rids`.

`archive_ids.json` `event_parts`: the event rule's counts (`by_method`: items and hours paired by `event_audio` and by `event_parts`; `audio`: the groups by audio verdict), and `to_settle`, the groups it leaves for later, e.g. with transcripts (owner, 2026-12-21): `why` (`near`: sums 5–10% apart; `owner_open`: an event the owner left open, unified `pairing.EVENT_OPEN`; since 2026-12-22 `audio_different`: the audio is not the same recording, `audio_unclear`: paired by lengths, the audio could not confirm, `audio_partial_copy_fuller`: the copy holds audio the other side lacks, so it stays counted, `audio_guard`: an older one-file check blocks it and no whole-file check has been run; `event_day` (2026-12-22): one speaker, day and year in two sources, sums more than 10% apart, not yet checked, or checked `unclear`; `extra_audio` (2026-12-22): paired, the copy is the main row, and `extra` gives the [start, end] s in it that no held recording has: a TODO, pending transcripts, to see what they are), `audio` (the group's audio verdict, or empty), `event` (speaker:day:year, `|` between two days), `copies` (ids here), `copy_s`, `target_src`, `targets` (HM or otzer rids, or c- keys), `target_s`, `diff_s` (targets − copies), `pct`, `note`. Never paired; rebuilt every run ([../../unified/docs/pairing.md](../../unified/docs/pairing.md) "To settle later", "event_audio").

## event_audio/: the event groups checked by audio

Built by `scripts/event_audio.py build` from the envelopes `fetch` saves in raw/event_audio/ (recapture rule C11 in ../raw/README.md); the method, calibration and results: [../../unified/docs/pairing.md](../../unified/docs/pairing.md) "event_audio". Read by `scripts/archive_ids.py` (`event_audio`) and `../../ytchassidus/scripts/archive_ids.py`, which pass the verdicts to unified `pairing.event_pairs`. A group checked once keeps its row (and its `kind` and `origin` as first listed) when later pairing changes the groups the data lists.

| Column | Type | Meaning |
|---|---|---|
| `n` | int | Row key |
| `gid` | text | `<copies joined by +>=<targets joined by +>`: file ids as the sites write them (`c-<b36>` chasidut item, `y-<b36>` YouTube video, the unified rid for HM and otzer) |
| `kind`, `origin` | text, text | `paired` (an `event_parts` pair before the check), `open` (a `to_settle` group: `origin` names its `why`), `extra` (not an event group: `unified hm_long_offset`, `unified 1004863 candidate`, `paltiel 10 Shvat 5785 …`; never applied), `class` (2026-12-22: classes, not events: `class pair` with a part number each or `one without a part number`, `class in parts`, `two uploads` of the channel, or who found the pair; read by `archive_ids.class_audio`) |
| `event` | text | The event key the group came from (`<speaker>:<cal sid>:<year>`, `yt:` for the channel's; `|` between two days) |
| `copy_src`, `copies`, `target_src`, `targets` | text, list, text, list | The two sides: `chasidut` or `yt` copies against `hm`, `otzer`, `chasidut` (or `yt` for the Paltiel extras) |
| `verdict` | text | `same` (every file on both sides full), `partial` (every file on one side full: its audio is contained in the other side), `different` (no file met: not the same recording; it may be the same evening on another device), `unclear`, `not_checked` (a file has no audio to fetch) |
| `why` | text | For `not_checked`: the files with no audio |
| `search` | text | Which reading gave the row: `windows` (120-s windows at one speed) or `elastic` (2026-12-22: chains of 30-s windows over a range of speeds, for a copy played faster or with its pauses trimmed); `""` for `not_checked` |
| `fuller` | text | For `partial`: `target` (the copies are contained) or `copy` (the copy side holds audio the targets lack) |
| `copies_covered` | list | The copies whose state is full: the ones `partial` pairs |
| `targets_met` | list | The targets the copies' audio was found in (full or part) |
| `target_of` | object | copy → the target its audio met over the longest span: the row it joins |
| `copy_met` | object | copy → every target its audio was found in: the targets it joins |
| `gap_targets` | list | Targets of another speaker added because their HM part numbers fill a hole in the group's (R' Yitzchok Goldberg's 3 Tammuz 5781, parts 3, 4, 6: #5 is R' Leibel Altein's) |
| `longer` | object | copy → `{targets, extra, extra_s, cuts_s, target_extra_s, ok, why}` for a copy that is not covered while every target it met is, by it alone (`event_audio.timeline`, read again in 60-s windows every 30 s): `extra` its own stretches [start, end] s, `cuts_s` the small cuts of the targets, `target_extra_s` the longest stretch a target has that the copy lacks; `ok` true when the copy holds the targets whole (then it is paired as the main row), else `why` not |
| `consistent` | float | The lowest share, over the group's files, of neighbouring counted windows whose offsets agree within 30 s |
| `method`, `checked` | text, date | `event_audio`; the day of the check |

`event_audio_files/` (key `k`): `n` (the group), `file`, `side` (`copy`, `target`), `dur_s` (from the envelope), `windows` (compared, flat ones left out), `cover` (counted windows / windows), `state` (`full`: at least half counted and no unmatched stretch of 15 minutes or more; `part`; `none`: at most 10%), `missing` ([start, end] s of the runs of windows that did not count), `met` (other file → [first, last] s of where this file's counted windows landed in it), `offset_s` (other file → median offset, other time − own time), `speed` (elastic rows only: other file → seconds of it per second of this one), `r_med` (median r of counted windows), `r_max_miss` (the best r of a window that did not count).

`event_audio.json`: `calibration` (date, the known-same and known-different pairs with their windows and verdicts, `same_r` and `diff_r` quantiles, `grid`: for each r threshold the share of known-same windows that count and the known-different windows that would, `hit`, `anchor_s`, file states and verdicts of both sets), `thresholds` (`hit` 0.6, `anchor_s` 60, `covered` 0.5, `absent` 0.1, `gap_s` 900, window 120 s from 20 s every 300 s, at least 6; the close reading: 60-s windows every 30 s, `extra_min_s` 60, `unmatched_s` 300), `verdicts` (by `kind`), `elastic` (verdicts of the rows the elastic reading decided), `checked`. `calibration_elastic` (`calibrate-elastic`): the least share of a known-same file its longest chain takes in, and the longest chains of 1,200 pairs of other evenings (`diff_chains`: windows → pairs; `diff_short_rule`, `diff_weak_rule`: how many the rules for short files would pass).

## r2_layout/: the readable R2 key of each item

Built by `scripts/r2_layout.py` (tests `scripts/test_r2_layout.py`); rule, counts and examples: [../docs/r2-layout.md](../docs/r2-layout.md). `upload.py` uploads a new item to `r2_key` and `upload.py relocate` moves a copy there from its flat staging key; `data/r2/` then records it. A row, once written, never changes unless a relayout with a new `layout_version` is run. Removed items keep their rows.

| Column | Type | Meaning |
|---|---|---|
| `key`, `kind`, `id` | int, text, int | As items |
| `r2_key` | text | `chasidutnet/audio/<speaker>/<work>/[<section>/][<series>/][<year>/]<file_name>`: ASCII letters, digits, space and `- _ . , ( ) '`, segments of at most 80 characters, at most 300 in all, unique ignoring case |
| `layout_version` | int | The layout rule the key was made by (`r2_layout.LAYOUT_VERSION`, 1) |
| `speaker_folder`, `speaker_method` | text | unified speakers `name_en` (`speaker_name_en`), `Various Speakers` (`various`: the site's "רבנים שונים" list), `Unknown Speaker` (`unknown`) |
| `work_folder`, `work_method` | text | The leaf work's `label_en` (`work_label`), a topic of the site category (`topic_label`), the category's hand name in `layout_names.json` (`category_hand`), `Uncategorized` (`none`) |
| `section_folder`, `section_method` | text | The most specific section under that work: `label_en` (`section_label`), `short_en` (`section_short`), hand name (`section_hand`); `""` / `none` |
| `series_folder`, `series_method` | text | The site's subcategory: hand name by subcategory id (`hand`), labels of its own sids (`sid_label`), its Hebrew name transliterated (`translit`; `translit_clash` when two subcategories' sid labels would share a folder); `""` with `repeats` (its sids are the folders above), `category` (a whole-category series), `none` (no series) |
| `year_folder`, `year_method` | text | The upload year in a leaf folder of more than 500 files (`upload_year`); `""` / `none` (all rows today) |
| `file_name` | text | `<series_pos, 3 digits> - <title> (<id>).mp3` (`a<id>` for the audio section) |
| `file_prefix_method` | text | `series_pos`, or `upload_date` (`items.added`) for an item in no series |
| `title_method` | text | How the title was made Latin: `translit_dict` (every Hebrew word from a table or a number), `translit_letters` (some by the letter rule), `latin` (already Latin), `none` |
| `assigned` | text | ISO date the row was written |

## r2/: one row per item, its copy in R2

Built by `scripts/upload.py build` from the upload's progress file (`raw/r2_upload/progress.jsonl`, rule C8 in `../raw/README.md`); method, run and checks: [../docs/r2.md](../docs/r2.md). Every item has a row. `r2_key` and `public_url` are the item's **current** location: read them here, never build them.

| Column | Type | Meaning |
|---|---|---|
| `key`, `kind`, `id` | | As items |
| `r2_key` | text | The object's key in bucket `chassidus` (its `r2_layout` key once moved there; a flat staging key `chasidutnet/audio/<id>.mp3` / `a<id>.mp3` before); `""` unless `ok` |
| `public_url` | text | `https://chassidus.torahlearningtools.com/` + `r2_key`, percent-encoded per segment (`r2keys.public_url`); `""` unless `ok` |
| `status` | text | `ok` (in R2, verified), `failed` (fetched but refused or not uploaded; retried by the next run), `lost` (neither mp3 nor mp4 alive, or removed from the site before it was copied), `pending` (not yet attempted; never in a committed build) |
| `method` | text | `copy` (the site's mp3, bytes unchanged), `from_mp4` (mp3 dead or an empty stub: made from the mp4's audio by `ffmpeg_cmd`), `""` (lost) |
| `bytes` | int | Size of the object |
| `sha256`, `md5` | text | Of the object (md5 = its R2 ETag) |
| `duration_s` | float | ffprobe's duration of the object (mp3 demuxer; an estimate for CBR files without a header) |
| `source_url` | text | The file fetched: `mp3_url` (copy) or `mp4_url` (from_mp4); the dead mp3 URL for lost rows |
| `source_bytes` | int | Content-Length of that fetch |
| `source_sha256` | text | sha256 of the fetched file (= `sha256` for a copy) |
| `ffmpeg_cmd` | text | `from_mp4`: the exact command (`source.mp4` → `out.mp3`); `""` otherwise |
| `uploaded_at` | text | ISO UTC time the object was uploaded (a later relocate does not change it) |
| `error` | text | Why a row is `failed` or `lost`; `""` for `ok` |

## Small files

- `categories.json`: list of `{slug, name, site_count (the sidebar's number), pages, items, subcategories, hours}`.
- `teachers.json`: list of `{key, name_he (site), unified_speaker_id, match (exact | spelling | probable), pages, items, hours}`. Items and hours are list membership, not `speaker_he`.
- `new_speakers.json` (hand-made, 2026-12-21; append-only): list of `{new_speaker, name_he, note}`: the full names in `archive_ids` `speaker_name` that were not one of the @chassidus channel's teachers, numbered. Read by `unified/scripts/source_speakers.py`, which makes each a unified speaker (id 20,000 + `new_speaker`, `source_ids` `chasidut:<n>`) or holds it for review ([../../unified/docs/speakers.md](../../unified/docs/speakers.md) "Source teachers": 18 speakers, 5 held). The items find them by name (`SpeakerNames`) once they are speakers.
- `overlap.json`: `size_test`, `duration_runs` (with `refuted_by_hm_pass`), `duration_test` (rule, real count, controls, estimate), `hm_audio_pass` (items compared, `audio_hm` items and hours, unclear, runs refuted), `estimate` (held and new hours per overlap method at its audio-checked rate, [point, low, high], and `total`), `total`, `by_teacher_list`, `by_category` (each row: `group`, `items`, `hours`, `in_archive_items/hours`, `probably_items/hours`, `new_items/hours`), `totals` and `no_speaker` of the per-speaker floor.
- `hm_pass.json`: `rule` (population, candidates, stages, thresholds), `population` (items, hours, no audio, no candidate, capped), `pairs` (counts per stage, stage-1 score histogram by 0.1, verdicts), `miss_check` (stage-1 misses found by the 5% draw, with a Wilson interval; stage-2 outcomes of the passed pairs; lowest stage-1 score of a same pair), `items` (same, unclear, not compared), `hm_vs_site` (quartiles [min, q1, median, q3, max] of head, tail and dur_diff of same pairs; trimmed or odd pairs as [key, rid, dur_diff, head_s, tail_s]), `by_speaker` and `by_category` (items, hours and same / unclear / different / not_compared items and hours; speakers under 20 h with no match summed in one row), `runs` (each fetch run: start, seconds, jobs or pairs, failures, bytes, requests per host).
- `audio_checks.json`: `seed`, `sample_sizes`, `populations` (items and hours of each stratum when drawn; `new_*` by speaker group), `strata` (items, same, different, unclear, `same_rate` with `same_rate_95` Wilson interval, `same_rate_hours`), `estimate` (held items and hours per group as [point, low, high], `total` and `new_by_speaker`), `calibration` (decoy maxima, same minima, byte-check agreement), `hm_vs_site` (head, tail and mid-shift of the same HM pairs).
- `overlap_speakers.json`: `by_speaker` (rows as above, grouped by unified speaker `name_en`, or `speaker_he` when there is no id) and `floor_by_unified_speaker` (items and hours here, archive recordings and hours by source, `new_hours_floor` = max(0, here − archive)).
- `wordpress.json`: `{posts, pages, categories}` of chasidut.net's `/wp-json/wp/v2/`: id, date, link, title (and count for categories).
- `r2_layout.json`: `layout_version`, `root`, `rule`, `items`, counts per `*_method` column, `folders_by_depth`, `series_folder_names` (distinct series folders by method), `hand_tables` (entries in `layout_names.json`), `leaf_folder_files` (max, median, over 200, over 500), `largest_leaf_folders`, `split_by_year`, `over_split_size_unsplit` (leaf folders past 500 that hold earlier flat keys), `removed_items`, `max_key_chars`, `max_segment_chars`.
- `layout_names.json` (hand): `categories` (site category → English), `sections` (sid → English), `subcategories` (subcategory id → series folder name), `words` (Hebrew word or phrase, quotes stripped → Latin; `-` drops the word).
- `summary.json`: capture time, counts per kind, id ranges, dead ids, listing pages, media status counts and bytes, hours by method and by year, mp3 bitrate sample, members.
- `sync_state.json` (`build.py`, both modes): `last_capture` (the newest run of `history`) and `captures` (one entry per run: `captured`, `kind` `full` or `update`, `what`, `source`), the scrape point every source project shares ([INGESTING.md §7](../../INGESTING.md#scrape-points-by-source)); `full_capture` (time of the last full capture), `last_sync` and `history` (one entry per build: `run` (start time), `date`, `mode` (`full`, `update:quick|standard|full`), `requests`, `seconds`, `found`: counts of new, unlisted new, missing from the recent list, removed, edited, mp3s changed, HEADs, category count changes `{slug: [before, now]}`, categories recrawled, ids probed), `highest_live_id` and `probed_to` per kind, `items` live and removed per kind, live `mp3` count and bytes, `listing_pages` per list (not subcategories), `category_counts` (the sidebar's), `category_count_sum`, `subcategories`, `subcategory_listing_pages`. `summary.json` adds `synced` (the last sync's time) and `items_removed`.
- `r2.json` (`upload.py build`): `bucket`, `prefix`, `public_base_url`, `key_layout`, `r2_manifest` (the record in R2), `rule` per method, `totals` (items, bytes, GB, hours of `ok` rows), `by_status_method`, `statuses`, `first_upload` / `last_upload`, `progress_lines`, `retried_items` (fetched twice), `worker_seconds`, `copy_size_differs_from_capture`.
