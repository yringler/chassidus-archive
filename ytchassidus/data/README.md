# ytchassidus/data: columns

Sharded datasets (`ids-*.jsonl` + `manifest.json`, integer key first) are written by `scripts/shards.py` (same format as `otzer/data/README.md`); small tables are JSON. Built from listings only (see `../raw/README.md`), except `audio_pass/`, which the owner's audio pass writes (C3): there are no descriptions here, and exact dates only in `audio_pass.yt_upload_date`.

## items/ (key `n`), `scripts/build.py`

One row per video on the channel's Videos tab (12,790) and Live tab (2 more).

| Column | Meaning |
|---|---|
| `n` | Stable integer key. Oldest first at the first build (listing order reversed); a video keeps its `n` on every rebuild; new videos get the next numbers. |
| `video_id` | YouTube id (`https://www.youtube.com/watch?v=<id>`). |
| `title` | Title as listed, trimmed. Untrusted text. |
| `duration_s` | Duration in whole seconds, from the listing. |
| `views` | View count at capture. |
| `upload_date`, `upload_date_method` | Approximate upload day. `listing_relative`: the listing's "N years/months/weeks ago" converted at capture time, so it is about a year off for older videos. **Not** the date the class was taught. |
| `tab` | `videos` or `streams` (only on the Live tab). |
| `live_status` | As listed (mostly null). |
| `speaker_id`, `speaker_method` | Unified speaker (`unified/data/speakers/`). `title_rule`: the title names exactly one (`scripts/rules.py`, `docs/speakers.md`); `playlist`: the title names nobody and the video's playlists agree on one (`rules.playlist_speaker`). |
| `speakers_named` | Unified speakers the title names when it names 2+ (then `speaker_id` is null). |
| `new_speaker`, `new_speaker_method` | A teacher not in the archive: local id in `new_speakers.json`; methods as `speaker_method`. At most one of `speaker_id` / `new_speaker` is set. |
| `playlists` | `[[playlist_id, position], …]`: every playlist of the channel that holds the video, 1-based position. |

## playlists/ (key `pn`), `scripts/build.py`

One row per playlist on the Playlists tab (524), `pn` = tab order.

`playlist_id`, `title`, `tab_order`, `videos` (entries in the playlist), `captured`, `on_videos_tab` / `not_on_videos_tab` (entries that are / are not channel videos in `items/`), `hours` (of the entries in `items/`), `speaker_ids` / `new_speakers` (up to 5 most common, `{id: videos}`, from the title rule), `speaker` / `speaker_method` (the playlist's teacher, `u:<speaker_id>` or `n:<new speaker id>`, method `title` or `members`; see `docs/speakers.md`).

Membership with positions is on `items.playlists`.

## playlist_extra/ (key `xn`)

Playlist entries that are not videos on the channel's tabs (other channels' or unlisted videos): `pn`, `position`, `video_id`. 31 rows.

## new_speakers.json

Teachers named on the channel who are not unified speakers: provisional local ids (append-only), the channel's spellings, videos and hours. See `docs/speakers.md`.

## overlap_items/, overlap.json, overlap_strata.json, `scripts/overlap.py`

Which videos copy something the archive's sources hold (chasidut.net, HM, otzer, gurari, …), by duration and title against shifted-offset controls, with direction evidence. Columns and method: `docs/overlap.md`.

## audio_pass/ (key `n`), `scripts/audio_pass.py`

One row per video (all 12,792): the audio pass's state (`pending` until a batch reaches it), the verdict against the archive, every candidate compared with its scores, and the video's mp3 in R2 (`ytchassidus/staging/<video_id>.mp3`, method `derived_from_youtube_audio`) with sha256 and md5. Written by the owner's runs ([docs/audio-check-runbook.md](../docs/audio-check-runbook.md)) after every batch. Columns: [docs/overlap.md](../docs/overlap.md#audio_pass-key-n-one-row-per-video-scriptsaudio_passpy).

## audio_checks/ (key `n`), audio_checks.json, `scripts/audio_check.py`

The audio-check sample (seed 20261218, strata a–f): one row per (video, archive file) pair with the verdict `build` fills from `audio_pass/`; and the summary: populations, sample rates, the full pass's rates by group, the corrected held / new hours, calibration, how copies differ from the YouTube audio, R2 totals. Status `pending run` until results are pushed. Columns: [docs/overlap.md](../docs/overlap.md) "Columns".

## summary.json

Counts of this build: items, hours, speaker coverage by method, playlists, by upload year, by speaker.
