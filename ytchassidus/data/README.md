# ytchassidus/data: columns

Sharded datasets (`ids-*.jsonl` + `manifest.json`, integer key first) are written by `scripts/shards.py` (same format as `otzer/data/README.md`); small tables are JSON. Built from the channel's listings (`../raw/README.md` C1, C2, and each resync's `fetch.py update`) and the watch pages the audio pass and the metadata pass read (C4, C5). `audio_pass/` is written by the owner's audio pass (C3). `build.py` always starts from the committed data, so a rebuild or resync needs no old capture ([../docs/resync.md](../docs/resync.md)).

## items/ (key `n`), `scripts/build.py`

One row per video the channel has listed on its Videos tab (12,790 on 2026-12-18) or Live tab (2 more), including videos since removed (`status`).

| Column | Meaning |
|---|---|
| `n` | Stable integer key. Oldest first at the first build (listing order reversed); a video keeps its `n` on every rebuild and resync; new videos get the next numbers, oldest first. |
| `video_id` | YouTube id (`https://www.youtube.com/watch?v=<id>`). |
| `title` | Title as listed at the last sync, trimmed. Untrusted text. |
| `duration_s` | Duration in whole seconds, from the listing. |
| `views` | View count at the last sync. |
| `likes`, `comments` | Counts on the watch page when it was read (`meta_seen`); null without one. |
| `upload_date`, `upload_date_method` | Upload day. `watch_page`: the exact day YouTube gives on the watch page (from `raw/yt_meta/`, or `audio_pass.yt_upload_date`, which the same yt-dlp call reads). `listing_relative`: the listing's "N years/months/weeks ago" converted at the capture that first listed the video (`first_seen`), so up to a year early for older videos (YouTube rounds down). **Not** the date the class was taught. |
| `upload_ts` | Upload time, Unix seconds, from the watch page; null without one. |
| `tab` | `videos` or `streams` (only on the Live tab). |
| `live_status` | From the watch page (`not_live`, `was_live`, …) where it was read, else as listed (mostly null). |
| `status` | `live`, or `removed`: the last sync's tabs did not list it (its other fields stay as last seen, its R2 copy stays). |
| `first_seen`, `last_seen`, `removed_seen` | The first sync that listed the video (2026-12-18 for the first capture's 12,792), the last that did, and the first that did not since. |
| `speaker_id`, `speaker_method` | Unified speaker (`unified/data/speakers/`). `title_rule`: the title names exactly one (`scripts/rules.py`, `docs/speakers.md`); `playlist`: the title names nobody and the video's playlists agree on one (`rules.playlist_speaker`). |
| `speakers_named` | Unified speakers the title names when it names 2+. |
| `co_speakers`, `co_new_speakers` | A joint class (method `title_first_of_several`, 2026-12-30): `speaker_id` or `new_speaker` is the one the title names first, these the others, as unified ids and as `new_speakers/` ids. `[]` otherwise. |
| `new_speaker`, `new_speaker_method` | A teacher not in the archive: local id in `new_speakers/`; methods as `speaker_method`. At most one of `speaker_id` / `new_speaker` is set. |
| `playlists` | `[[playlist_id, position], …]`: every playlist of the channel that holds the video, 1-based position, as of the last time that playlist was read (`playlists.fetched`). |
| `meta_seen` | The day the video's watch page was read (C4, C5); null if never. |
| `yt_language` | YouTube's own guess of the spoken language (the watch page's `language`, the same as its speech-recognition track). A guess: Yiddish classes come out `de` or `nl`, some Hebrew ones `ar`. |
| `caption_langs` | Languages of caption tracks the uploader added; null if none. |
| `chapters` | Number of chapters the description defines (rows in `chapters/`); null if none. |
| `has_description` | True if the description has text after the donation appeal is removed (`descriptions/`), false if not; null without a watch page. |

## playlists/ (key `pn`), `scripts/build.py`

One row per playlist the Playlists tab has listed (524 on 2026-12-18). `pn` is stable: tab order at the first capture, then the next numbers for new playlists.

`playlist_id`, `title`, `tab_order` (on the last sync's tab; null when removed), `videos` (entries in the playlist when last read), `captured` (read at least once), `fetched` (the day it was last read), `status` (`live` or `removed`: gone from the tab), `on_videos_tab` / `not_on_videos_tab` (entries that are / are not channel videos in `items/`), `hours` (of the entries in `items/`), `speaker_ids` / `new_speakers` (up to 5 most common, `{id: videos}`, from the title rule), `speaker` / `speaker_method` (the playlist's teacher, `u:<speaker_id>` or `n:<new speaker id>`, method `title` or `members`; see `docs/speakers.md`).

Membership with positions is on `items.playlists`. Counts are over live videos. `speaker_ids` / `new_speakers` ties are ordered by id.

## playlist_extra/ (key `xn`)

Playlist entries that are not videos on the channel's tabs (other channels' or unlisted videos): `pn`, `position`, `video_id`. 31 rows.

## descriptions/ (key `dn`), `scripts/build.py`

The watch page's description, one row per part (most have one), for videos whose description has text: `dn` (row number in `n`, `part` order; not stable, join on `n`), `n`, `part` (1, 2, …: a description longer than 1,700 characters is cut at a line end), `text`, `text_method`. `watch_page`: as the uploader typed it; `watch_page_donation_removed`: the channel's donation appeal (the lines "To donate or for dedications to continue the holy work", "לנדבות והקדשות להמשיך את עבודת הקודש" and its cardknox or square link) was removed, nothing else (`rules.strip_donation`, tests in `scripts/test_rules.py`). On 2026-12-20, of 6,132 watch pages read, about half carried the appeal and 1,547 had other text. Untrusted text.

## chapters/ (key `cn`), `scripts/build.py`

The chapters YouTube reads from a description's timestamps: `cn` (row number, not stable; join on `n`), `n`, `i` (1-based), `start_s`, `end_s`, `title` (untrusted). 300 videos on 2026-12-20.

## sync_state.json

Every listing capture built into `data/`: `syncs` (capture time, `kind` full or update, videos listed, `new`, `removed`, `returned`, `title_edits`, playlists on the tab, read, new and removed), `last_listing`, `items`, `live`, `removed`, `max_n`, `playlists`, `with_watch_page`, `watch_page_dates`. [../docs/resync.md](../docs/resync.md).

## new_speakers/

Shards (key `new_speaker`; one JSON file until 2026-12-30), 267 rows. Teachers named on the channel whom otzer and HM do not have: local ids (append-only; unified's speaker id is 10,000 + this id), the channel's spellings, videos and hours. See `docs/speakers.md`. Since 2026-12-21 unified reads this file (`unified/scripts/source_speakers.py`): 68 are unified speakers of their own, 8 are merged into existing speakers, 2 are held for review ([../../unified/docs/speakers.md](../../unified/docs/speakers.md) "Source teachers").

## overlap_items/, overlap.json, overlap_strata.json, `scripts/overlap.py`

Which videos copy something the archive's sources hold (chasidut.net, HM, otzer, gurari, …), by duration and title against shifted-offset controls, with direction evidence. Columns and method: `docs/overlap.md`.

## audio_pass/ (key `n`), `scripts/audio_pass.py`

One row per video (all 12,792): the audio pass's state (`pending` until a batch reaches it), the verdict against the archive, every candidate compared with its scores, and the video's mp3 in R2 (`r2_key`, its current key, method `derived_from_youtube_audio`) with sha256 and md5. Written by the owner's runs ([docs/audio-check-runbook.md](../docs/audio-check-runbook.md)) after every batch. Columns: [docs/overlap.md](../docs/overlap.md#audio_pass-key-n-one-row-per-video-scriptsaudio_passpy).

## r2/ (key `key`), `scripts/audio_pass.py`

Where each uploaded mp3 is now, one row per upload (10,100): `key` (items `n`), `video_id`, `r2_key`, `public_url` (percent-encoded per segment), `bytes`, `duration_s` (of the mp3). **The only place to read an address**: never build one from the id. Written with `audio_pass/`, by the audio pass and by `scripts/r2_move.py record`.

## r2_layout/ (key `n`), r2_layout.json, layout_names.json, `scripts/r2_layout.py`

The readable key of each uploaded video ([../docs/r2-layout.md](../docs/r2-layout.md)): `video_id`, `r2_key`, `layout_version`, the folders (`speaker_folder`, `work_folder`, `section_folder`, `series_folder`, `year_folder`; `''` = no such level) each with its `*_method`, `file_name`, `file_prefix_method` (`series_pos`, `upload_date`, `cal_day`), `title_method`, `assigned` (day). A row never changes once assigned. `r2_layout.json`: counts. `layout_names.json`: the hand names; its `about` says how each key is used.

## audio_checks/ (key `n`), audio_checks.json, `scripts/audio_check.py`

The audio-check sample (seed 20261218, strata a–f): one row per (video, archive file) pair with the verdict `build` fills from `audio_pass/`; and the summary: populations, sample rates, the full pass's rates by group, the corrected held / new hours, calibration, how copies differ from the YouTube audio, R2 totals. Status `pending run` until results are pushed. Columns: [docs/overlap.md](../docs/overlap.md) "Columns".

## hemshech_maamarim/ (key `n`), `scripts/archive_ids.py`

The hemshech and the maamar in it that a video studies (2026-12-22), for the rows whose work is a hemshech, by unified's own rule (`hemshech.py` `place`, as unified's and chasidut's rows): `hemshech`, `maamar` (null when the title names none), `method`. The keys are unified's `vocab/hemshechim.json`.

## archive_ids/ (key `n`), `scripts/archive_ids.py`

How each video enters the archive's sites (source `ytchassidus`, id `y-<n in base 36>`), one row per video (all 12,792). Rules, counts and coverage: [docs/archive-ingest.md](../docs/archive-ingest.md). Every derived column has its method next to it.

| Column | Meaning |
|---|---|
| `key`, `video_id` | items `n`, the YouTube id |
| `unified_speaker_id`, `speaker_method` | the archive speaker or null; `speaker_method` how the video's teacher was found: the title (`title_rule`) or its playlists (`playlist`); since 2026-12-22, for a video these leave with nobody, an archive speaker's name in a spelling `rules.py` does not know (`ingest_rules.TitleSpeakers`): `title_speaker_name`, `title_name_normalised`, `title_first_name_alias`, `title_name_hand` (chasidut's matcher), `title_name_en` (English, by sound), `title_surname_channel` (a bare surname the channel uses for one teacher only), or the same from the description (`desc_…`). Also 2026-12-22: `title_name_owner` and `video_map` (a person's decision on a name or a video), `title_surname_alias` / `desc_surname_alias` (a surname `rules.ALIASES` gives to one man). `title_first_of_several` (2026-12-30): a joint class, the one its title names first. The order of the rules: [docs/speakers.md](../docs/speakers.md) |
| `co_speakers` | the other speakers of a joint class, unified ids in the title's order; `[]` otherwise ([docs/speakers.md](../docs/speakers.md) "Joint titles") |
| `unified_speaker_method` | how `unified_speaker_id` was reached (2026-12-21): `items` (the items' unified speaker), `source_teacher` (the video's new teacher has a unified row of its own, `unified/data/speakers` `source_ids` `ytchassidus:<n>`), `source_teacher_merged` (unified matched the new teacher to an existing speaker), `name_rule` (2026-12-22: the `title_name_*` / `desc_*` methods above); `''` none. **[V]** items 9,540, source_teacher 2,060, source_teacher_merged 74, none 1,118 (5 of them name a teacher held for review) |
| `speaker_title`, `speaker_title_method` | the name of the video's new teacher (`new_speakers/`), from the title (`new_speaker_title_rule`) or the playlist (`new_speaker_playlist`); kept when unified has the teacher too |
| `speaker_name`, `new_speaker` | the same name (empty otherwise) and its `new_speakers/` id |
| `rebbe` … `piece` | archive subject ids by facet (unified/data/subjects) |
| `subject_methods`, `subject_method` | per sid: `transcript` (2026-12-24, `overrides/pieces.json`), `playlist_map`, `playlist_rule`, `title_day`, `title_classifier`, `title_genre_word`, `subject_parent`, `work_parent`, `work_rebbe`, `work_genre`, `farbrengen_class_year`; since 2026-12-21 ([docs/archive-ingest.md](../docs/archive-ingest.md) "Data gaps the mini-sites found"): `title_work_alias`, `title_parsha_word`, `title_parsha_bare`, `title_day_window`, `title_topic_class_on`, `ls_title`, `title_mitzva`, `work_parsha_section`, `maamar_year_rebbe`, and chasidut's maamar placement `hemshech`, `hemshech_maamar`, `dibur_title`, `dibur_title_variant`, `dibur_title_speaker`, `dibur_title_other_section`, `piece_section`, with `dibur_title_en*` when the opening came from an English title; since 2026-12-22 ("Data gaps of the mini-site replan"): `title_work_over_playlist`, `title_hadran`, `title_sefer_year`, `sefer_year_section`, `hemshech_work`, `ls_playlist`, `from_contained_copy`; and ("Second round") `title_year_over_playlist` (the maamar's year in the title over the playlist's), `dibur_words_year` (its opening words in the title, within that year); since 2026-12-23 for `genre:chazara`: `yoelchazara_match` (the audio is one of R' Yoel Kahn's chazaras) and `title_chazara` (the title says it is a chazara of a sicha or a farbrengen); per row the first-level source |
| `playlist_pn`, `series_key`, `series_method`, `series_pos` | the playlist its series comes from, the series (`series/`), how, position in it |
| `part_no`, `part_no_method` | "חלק n" of the title (`title_chelek`), else 'Part 2', 'Class Three', '#4', 'שיעור ב' (`title_part_word`, `ingest_rules.part_word`); never a Likkutei Sichos volume (`ingest_rules.ls_part`) |
| `taught_year`, `recorded_date`, `recorded_cal`, `date_precision`, `date_method` | the class date (not the upload date): Hebrew year, Gregorian day, Hebrew day key, `day` / `hebrew_year`, the rule | `title_year_reupload` / `desc_year_reupload` (2026-12-21): a year later than 5752 the title, else the description, states outside the upload's 2-year window (`ingest_rules.reupload_year`).
| `date_ceiling`, `date_ceiling_method` | the upload day (`youtube_upload_day`) or the first capture listing the video (`listing_capture_day`): the class is no later |
| `spoken_lang`, `spoken_lang_method` | he / yi / en; `text_language_word`, `playlist_map`, `playlist_language_word`, `youtube_de_nl`, `youtube_en_latin_title`, `archive_match`, `chasidut_match`, `speaker_majority`, `series_majority`; since 2026-12-22 `audio_lid`, `audio_tiebreak`, `audio_lid_v3`: heard in the audio (`../../transcripts/data/lang/`, applied 2026-12-22 by `../../transcripts/scripts/lang_apply.py`; see [its doc](../../transcripts/docs/apply.md)), over all of these (`archive_match` and `chasidut_match` copy the applied language of the matched row, which may itself be the audio's) Since 2026-12-30 also `transcript_words`, `transcript_excerpts` and the estimates `same_recording`, `audio_and_teacher`, `teacher_language` ([Settled](../../transcripts/docs/language.md#settled)): only a song has no language. |
| `spoken_lang_catalog`, `spoken_lang_catalog_method`, `spoken_lang_held` | the language and method before the audio (equal to `spoken_lang` where the audio did not change it), and true where a source's own Yiddish met audio Hebrew (none here) |
| `duration_s`, `quality` | seconds; `stub`, `removed`, `no_audio` |
| `audio_status`, `audio_url_method`, `audio_bytes` | `ok` (in R2, `r2_upload`), `copy` (plays from the recording it copies), `none`. The address is `r2/` `public_url` (joined by `key`), not repeated here since 2026-12-23: readable keys made rows too long for the 2,000-character line limit, as in chasidut |
| `same_as_src`, `same_as_id`, `same_as_ids`, `same_as_rid`, `same_as_method`, `same_as_tier`, `same_as_score` | the audio pass's match: chasidut item key or unified rid (or gurari/zichronos id), `audio_<src>` (tier A, clustered) or `audio_<src>_unclear` (tier B, not clustered), score. Or `event_audio` (tier A, no score, 2026-12-22): an event group the whole-file audio check (`../../chasidut/scripts/event_audio.py`) found the same recording, or whose copies the other side's audio contains; `same_as_ids` the parts its audio was found in. Or `event_parts` (tier A, no score, 2026-12-21): a farbrengen whose videos and the rows of HM, otzer or chasidut.net of one speaker, day and class year add up to the same length within 5% (unified `pairing.event_pairs`, `archive_ids.event_parts`); `same_as_id` the part the video overlaps most. Or `event_audio_longer` (tier A, 2026-12-22): the video holds the whole of the recordings in `same_as_ids` and more, and is the main row of their cluster (`main_method`). Or `class_audio` (tier A, 2026-12-22): a class, not an event, that the same check compared with a class of its course in another source (`archive_ids.class_pairs`). Or `reupload` (tier A, `same_as_src` `yt`): a second upload of a class the channel already has, `same_as_id` the first video. A Hayom Yom video's tier-B match that cannot be it is dropped since 2026-12-22 (`ingest_rules.hayom_yom_apart`; review kind `probable_cleared`). `same_as_ids`: every recording of that source the video is the same as (every part of the evening for `event_parts`, else `[same_as_id]`, `[]` with none); [../../unified/docs/pairing.md](../../unified/docs/pairing.md) "event_parts" |
| `main_method` | `event_audio_longer` when this video is the canonical row of its cluster (as chasidut's column); `''` else |
| `pass_*`, `event_*` | chasidut's pass and event rules (keys prefixed `yt:`); `pass_cycle` `<work>:<speaker>`, shared with chasidut's passes |
| `course`, `course_key`, `course_method`, `course_join`, `course_name` | the row's course (2026-12-22, `ingest_rules.course_key`): its pass (`pass`, key `pass:<pass_key>`); else chasidut's rule (`piece` `p:`, `section` `c:`, `event` `e:`, `work_year` `w:<work>:<year>`); else, from the channel's own playlists and part numbers, `series_section` (`c:<section>`), `series_work` (`w:<work>:`), `stem` (a numbered run of titles, `t:<stem>`, `|2` from the second run), `series` (`s:yt:<series_key>`). The id is unified's hash of speaker and key, so the row joins his HM, otzer or chasidut.net course of the same key (`course_join` `existing`: one unified has). None for a daily class, no speaker or `genre:ideas` |

## series/ (key `key`), `scripts/archive_ids.py`

One row per series (1,869): `series_key` (`pl:<pn>:<speaker>`), `name` and `name_method` (`playlist_title`, `playlist_title_upload_year` when a playlist of more than 400 splits by year; `playlist_title_less_speaker` and `playlist_title_less_speaker_upload_year` since 2026-12-21: the playlist's title less the words naming the series' teacher, `ingest_rules.name_less_speaker`; `playlist_title` keeps the title as it is), `pn`, `playlist_id`, `playlist_title`, `speaker_id` (also the unified id of a new teacher, since 2026-12-21) / `new_speaker`, `sids`, `members` (item keys in playlist order), `hours`, `first_upload`, `last_upload`, `order_method`, `shape` and `shape_method` (`playlist_map`, `playlist_rule`), `work`, `lang` and `lang_method`.

## archive_review/ (key `key`), `scripts/archive_ids.py`

What the owner may want to check: `kind` (`no_subject`, `probable_same`, `speaker_several`, `title_work_differs`, `quality_stub`, `quality_no_audio`, `event_parts` (a video paired by the event rule: both sums and the difference), `event_audio` (the same, decided by the audio check, ../../chasidut/data/event_audio/), `event_audio_longer` (the video is the main row: it holds the other side whole and more), `class_audio` (a class paired by the audio check) and `class_audio_open` (the two share only part of their audio: left), `reupload` (a second upload of a class the channel has), `event_parts_ambiguous` (a video that fits evenings in two sources: left), `probable_cleared` (a Hayom Yom video's unclear match, to another work or day: dropped), `speaker_name_unmatched` (a name the title or description credits that no archive speaker has: `item_key` is `<n>|<name>`, `detail` the name), `speaker_name_ambiguous` (a name two or more archive speakers have)), `item_key`, `detail`, `ids`.

## overrides/pieces.json, refiled.json

`overrides/pieces.json` (2026-12-24, hand-made): 40 videos whose transcript reads another maamar or section than the title and playlist give, or one where they give none: `items` {n: {`piece`, `section`, `method` `transcript`, `retitle`, `reason`}}, in chasidut's format and read with its code (`../../chasidut/scripts/archive_ids.py` `read_piece_overrides`, `refile`). It gives `archive_ids` the sid with the method `transcript`. `refiled.json`, written by `scripts/archive_ids.py`, keeps what was there before: `piece_catalog`, `section_catalog`, `source_title`. The evidence: [follow-likkutei-torah.md](../../texts/docs/follow-likkutei-torah.md), and for 20 on Derech Chaim [follow-derech-chaim.md](../../texts/docs/follow-derech-chaim.md).

## archive_map.json, archive_ids.json

`archive_map.json`: the hand map from playlists (`pn`) to subjects, shape, language, `short_ok` and `series: false`, plus vocabulary `gaps`; its `about` says how each key is used. `archive_ids.json`: counts of the build, by method, with `coverage_new_recordings` by speaker. `event_parts`: the event rule's counts (`by_method`, `audio`, as chasidut's), and `to_settle`, the groups it leaves for later, e.g. with transcripts (owner, 2026-12-21): `why` (`near`: sums 5–10% apart; `owner_open`: an event the owner left open, unified `pairing.EVENT_OPEN`; since 2026-12-22 `audio_different`, `audio_unclear`, `audio_partial_copy_fuller`, `audio_guard`, `event_day`, `extra_audio` (with `extra`), as in ../../chasidut/data/README.md), `audio` (the group's audio verdict, or empty), `event` (speaker:day:year, `|` between two days), `copies` (ids here), `copy_s`, `target_src`, `targets` (HM or otzer rids, or c- keys), `target_s`, `diff_s` (targets − copies), `pct`, `note`. Never paired; rebuilt every run ([../../unified/docs/pairing.md](../../unified/docs/pairing.md) "To settle later", "event_audio").

## summary.json

Counts of this build over live videos: items, hours, `items_removed`, speaker coverage by method, playlists, `upload_date_methods`, watch pages, descriptions, chapters, by upload year, by speaker. `captured` is the last listing capture.
