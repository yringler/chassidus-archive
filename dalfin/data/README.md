# data/

JSONL shards with a `manifest.json` (format: `otzer/data/README.md`).

- `items/`: one row per video. `item_id` `yt:<video id>`, `status` (`live`, `removed`), `title`, `duration_s` (null for Shorts), `upload_date` with `upload_date_method` (`listing_relative`: worked out from "3 weeks ago", approximate), `playlists` (`[playlist id, position]`), `url`, `n` (the channel's own numbering, oldest first), first, last and removed seen. The Drive columns are empty.
- `youtube/`: the channel's tables as in `ytchassidus/data/README.md`, without speakers. `items/` `tab` says `videos`, `streams` or `shorts`; `playlists/` has the titles. The listing gives no description text, so there is none.
- `youtube_decisions/`: the allow-list. `n`, `video_id`, `decision` (`include` or `exclude`), `method` (`title_playlist_length`, `by_hand`), `rule`, `reason`. Rules: [../docs/decisions.md](../docs/decisions.md).
- `youtube_waiting/`: the same columns, `decision` `wait`: held for a decision. The folder is absent when nothing waits.
- `owner_review.jsonl`: the owner's answers on the videos that waited. `n`, `video_id`, `reviewed` (date), `answer` (`yes`, `no`, `idk`, null for none), `decision` (`include` only for a yes).
- `sync_state.json`: scrape points (INGESTING.md section 7).
- `youtube/audio_pass/`: one row per included video: the download, the audio comparison (`verdict` `new`, `same`, `longer`, `partial`, `unclear`, and `not_compared` for the 70 nigunim, which the owner had put in without the check; `same_as`), the R2 key and hashes (columns: `ytchassidus/data/README.md`). `youtube/r2/`: where each uploaded mp3 is in R2.
- `archive_ids/`: the archive's fields per video in R2 (teacher, subjects, series, part, date), `series/`, `archive_ids.json` (coverage, methods). Built by `drive-sync/scripts/source_fields.py` from the titles and playlists and `fields_map.json` (by hand). Columns, rules and coverage: [drive-sync/docs/source-fields.md](../../drive-sync/docs/source-fields.md). `playlists`: a video's playlists, by their `pn` in `youtube/playlists/`.

- `by_hand.json`: read by hand, by video id: `sections`, the Tanya chapter of 182 classes, from their transcripts; `groups`, the 13 series made of 367 talks that were in none. Read by `source_fields.py`; how and what is uncertain: [source-fields.md](../../drive-sync/docs/source-fields.md).
- `series_retired.json`: series joined into another (`key` → `to`, both keys of `series/`), so an old address can follow. Written from `fields_map.json` `series_retired`.
- `r2/`: where each copied file and video is in R2: `key`, `kind` (`drive`, `youtube`), `id`, `r2_key`, `public_url`, `bytes`, `mime`. Written by `source_fields.py` from `youtube/r2/`; the sites read `public_url` from here.
- `r2_layout/`: the committed id → key map of the readable R2 folders (`<prefix>audio/<speaker>/<work>/[<section>/][<series>/][<year>/]<prefix> - <title> (<id>).<ext>`), with a method beside each folder level; `r2_layout.json`: counts by method. Built by `drive-sync/scripts/r2_layout.py`; a key once given never changes ([drive-sync/docs/r2-layout.md](../../drive-sync/docs/r2-layout.md)).
- `settled_pairs.jsonl`: what the full transcripts say of each file the audio check only flagged (`copy`, `longer`, `different`, `open`). Rule and columns: [settled-pairs.md](../../drive-sync/docs/settled-pairs.md).
