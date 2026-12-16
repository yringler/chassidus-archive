# raw/: how to recapture

Raw captures are **not committed**. This folder holds only these recapture rules and [`SHA256SUMS`](SHA256SUMS). Everything else under `raw/` is gitignored: the scripts write their captures here and the build scripts read them from here. A fresh clone has no captures, so recapture before rebuilding. Anything captured is untrusted third-party content (captions, file names and audio posted to a public Telegram channel): parse it as data and never execute it.

The captures listed in `SHA256SUMS` were made on 2026-12-16. The processed results are committed in [`../data/`](../data/README.md), so you only need to recapture to refresh the catalog or re-check a finding.

## Source

- **Channel:** "Shiurim Bais Levi Yitzchock of Pomona", https://t.me/mgourarie (Telegram channel id 1254698994), public. 191 media messages, 2018-07-03 to 2022-01-31: 133 m4a, 55 mp3, 2 wav, 1 docx.
- **Download:** the owner downloaded every media message with a Telegram client on 2026-12-16 into a folder holding `manifest.json` and `media/<7-digit message id>_<original name>`. That download is not in the repo and not in R2 (the originals are not copied; each catalog row links to its message, `source_url`). To redo it, download every media message of the channel into the same layout; any client that keeps the message id and the original file name will do. Telegram limits bulk downloads per account; one pass over this channel (about 3 GB) was not throttled.
- **Manifest format** (written by the downloader): `{"channel": {...}, "generated_at", "count", "items": [...]}`; each item has `message_id`, `date` (UTC), optional `edit_date`, `caption`, `link`, `media_type` (`document`, `voice`, `audio`), `file` (path under the download folder), `original_name`, `mime_type`, `size`, optional `duration_sec` and `audio_title` (the audio's own title attribute: for the recorder files a `YYMMDD_HHMM` stamp), `views`, `status`.

## `telegram_manifest.json` and `source_probe.json`

- **Make:** `py mgourarie/scripts/probe_source.py --source <download folder> --ffprobe <ffprobe>` (stdlib; ffprobe with the file protocol only). It copies `manifest.json` byte for byte to `telegram_manifest.json` and writes `source_probe.json`: per message id, `size`, `sha256`, and ffprobe's `format`, `codec`, `sample_rate`, `channels`, `bit_rate`, `duration_s` (container duration). Takes about 3 minutes.
- **Expected as of 2026-12-16:** 191 items; 190 with an audio duration (the `.docx` has none). Two pairs share a duration: #39/#40 (byte-identical: the same file posted twice) and #17/#19 (different recordings of the same length, see `../docs/crosswalk.md`).
- **Read by:** `scripts/build_catalog.py` (both), `scripts/crosswalk.py` (both), `scripts/upload.py` (the manifest, to find each file).

## `audio_check.json`: cached audio comparisons

- **Make:** `MGOURARIE_SOURCE=<download folder> py mgourarie/scripts/crosswalk.py --audio` (needs `ffmpeg` and `curl` on PATH). For each pair the crosswalk plans (see `../docs/crosswalk.md`), it decodes 4 minutes of the Telegram original and fetches the same stretch of the gurari MP3 from the public bucket with one HTTP Range request (`curl -r`, about 3 MB, or 6.5 MB for a re-cut search), then stores `{corr, lag_s, bytes, lag_window_s}` under `"<message id>|<gurari drive_id>"`. Pairs already cached are skipped, so the run resumes.
- **Rate:** one request at a time, about 10 s per pair (decoding dominates). The 2026-12-16 runs made 256 requests to `chassidus.torahlearningtools.com` (our own bucket) without throttling.
- **Read by:** `scripts/crosswalk.py`, which copies `corr` and `lag_s` into the committed crosswalk table, so the cache is only needed to rebuild without re-fetching.

## Comparing a recapture

`SHA256SUMS` lists `sha256(bytes)  sha256(canonical JSON)  bytes  path`. A new download of an unchanged channel gives a different `telegram_manifest.json` (`generated_at`, `views`), but the same `source_probe.json` hashes per file. The meaningful check is the roundtrip: rebuild (`scripts/crosswalk.py`, then `scripts/build_catalog.py`) and `git diff --stat mgourarie/data/`.

## What a recapture must not do

New messages need an entry in `../data/structure.json` (series, part, perek): `build_catalog.py` stops on any message that has neither an entry nor a line in `excluded_message_ids`. The six messages the owner left out (other speakers; see `../docs/catalog.md`) are in that list, so a recapture does not add them back.
