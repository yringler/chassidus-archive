# data/

JSONL shards with a `manifest.json` (format: `otzer/data/README.md`). Titles and paths are the source's own text, untouched. What is derived from them (teacher, subject, date, part, series) is in `archive_ids/`, with a method beside each value.

## items/: one row per Drive file and per video

| Column | Meaning |
|---|---|
| `item_id` | `drive:<drive id>` or `yt:<video id>`: never changes, whatever the file is renamed to |
| `kind` | `drive_audio`, `drive_video`, `drive_other` (documents, pictures, shortcuts), `youtube` |
| `status` | `live`; `removed` when a later listing no longer has it (the row stays) |
| `title`, `path`, `root`, `ext` | file name without extension, full path, Drive root id, extension |
| `content_type`, `size_bytes`, `modified` | as Drive serves the file: measured by a request for its first byte |
| `duration_s`, `upload_date`, `upload_date_method`, `playlists`, `n` | videos only: listed length, date (approximate where the method says so), playlist ids, the channel's own numbering |
| `same_size_items` | how many audio files of this Drive have exactly this size (1: none but itself); a hint of byte-identical copies, not proof |
| `first_seen`, `last_seen`, `removed_seen` | days of the listings |

## Others

- `catalog/files/`: the Drive files in the columns `drive-sync/scripts/sync.py` reads, with `r2_audio_key` (the readable key from `r2_layout/`; before 2026-12-26 `heichalmonsey/staging/<drive id>.<ext>`) and `flags` (`empty_file`, `google_document`, `probe_failed`). `catalog/folders.csv`: the folders.
- `source.json`: each Drive folder's own title and how it was read.
- `sync_state.json`: `last_capture`, `captures` (INGESTING.md section 7).
- `youtube/`: the channel's tables, as in `ytchassidus/data/README.md` (`items/`, `playlists/`, `descriptions/` and so on), without speakers. `drive_cover/`: videos we have already, by title and length (`method` `title_and_length`, not audio): `place` `drive` or `archive`, `item`, `recording` (what the item is a copy of by audio, else the item), `length_diff_s`, `title_score`, `in_sample`; `drive_cover.json`: counts, pass marks and chance rates ([ytchassidus/docs/drive-cover.md](../../ytchassidus/docs/drive-cover.md)).
- `audio/files/` (once the audio is processed): per Drive file the comparison and the copy. `status`: `uploaded` (in R2), `held` (confirmed by audio as a recording we have: `same_as`, `match_score`, `match_method`; never uploaded), `failed`, `skipped`. `match_verdict`: `new`; `same` (all of it is in `same_as`; when that one is longer also `contained_in`); `longer` (it also has `extra_s` seconds of audio `same_as` lacks); `partial`; `unclear`; `too_short` (`drive-sync/scripts/audio_match.py`). `head_s`, `tail_s`: seconds `same_as` has before and after it (below 0: it has more). `matcher`: the version of the rules. A row that is `uploaded` with `match_verdict` `same` was copied before the check found it: a duplicate in R2, waiting for a decision. `method`: `copy` (byte for byte) or `derived_from_...` (mp3, mono, 64 kbps).
- `archive_ids/`: the archive's fields per file and video in R2 (teacher, subjects, series, part, date, place, language), `series/`, `pieces/` and `hemshech_maamarim/` where there are any, `archive_ids.json` (coverage by teacher, methods). Built by `drive-sync/scripts/source_fields.py` from the names and from `fields_map.json` (by hand). Columns, rules and coverage: [drive-sync/docs/source-fields.md](../../drive-sync/docs/source-fields.md). `playlists`: a video's playlists, by their `pn` in `youtube/playlists/`.
- `r2/`: where each copied file and video is in R2: `key`, `kind` (`drive`, `youtube`), `id`, `r2_key`, `public_url`, `bytes`, `mime`. Written by `source_fields.py` from `audio/files/` and `youtube/r2/`; the sites read `public_url` from here.
- `r2_layout/`: the committed id → key map of the readable R2 folders (`<prefix>audio/<speaker>/<work>/[<section>/][<series>/][<year>/]<prefix> - <title> (<id>).<ext>`), with a method beside each folder level; `r2_layout.json`: counts by method. Built by `drive-sync/scripts/r2_layout.py`; a key once given never changes ([drive-sync/docs/r2-layout.md](../../drive-sync/docs/r2-layout.md)).
- `settled_pairs.jsonl`: what the full transcripts say of each file the audio check only flagged (`copy`, `longer`, `different`, `open`). Rule and columns: [settled-pairs.md](../../drive-sync/docs/settled-pairs.md).
