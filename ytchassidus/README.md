# ytchassidus: the @chassidus YouTube channel

This project catalogs the YouTube channel **@chassidus** ("Chassidus - חסידות", `UCrYrnsQfzb7ahszC2kSfzBA`): shiurim and farbrengens of many teachers, uploaded 2013–2026. The catalog comes from the channel's listings (Videos, Live and Playlists tabs, and every playlist). The audio pass, run on the owner's computer because YouTube answers datacenter addresses with a bot check, adds each video's watch page and audio: exact upload dates, descriptions and chapters, the audio check against the archive, and an mp3 in R2. Resync: [docs/resync.md](docs/resync.md).

- **Size:** **12,792 videos, 10,484 hours** (12,790 on the Videos tab, 2 more on the Live tab; no Shorts). 524 playlists hold 11,656 of the videos. Upload years (approximate) 2014–2026, most from 2020 on.
- **Speakers:**
  - 9,540 videos (7,855 h) are by teachers already in the archive (from the title, or the video's playlist).
  - 2,139 videos (1,331 h) are by **78 teachers the archive does not have**: Yaakov Winner 120 h, Yosef Katzman 98 h, Meir Ashkenazi 77 h, Zalman Leib Markowitz 63 h, Naftali Erlanger 61 h, …
  - 1,113 (1,298 h) name nobody by `rules.py`; 460 of them (451 h) name an archive speaker in another spelling or in the description, and are credited in `data/archive_ids/` since 2026-12-22 ([docs/archive-ingest.md](docs/archive-ingest.md)).
  - Largest known teachers: R' Yossi Paltiel (~730 videos, 631 h), R' Chaim Shalom Deitsch, R' Yoel Kahn, R' Mendel Wechter, R' Yosef Klein, R' YY Jacobson. Details: [docs/speakers.md](docs/speakers.md).
- **New vs held:** **about 7,170 h is new to the archive (6,757–7,822 h)**; about 3,300 h (2,662–3,728) is held somewhere ([docs/overlap.md](docs/overlap.md)).
  - Until about 2021 the channel and video.chasidut.net are the same publisher's two outlets: same titles, same upload days, durations 1 s apart. chasidut accounts for ~2,530 h of the held part.
  - Direct copies of otzer and HM: ~290 h. gurari: 35 h.
  - Uploads from 2022 on are almost all new.
  - Direction (who had it first) for the 2,483 likely copies, where dates can tell: archive earlier 571, YouTube earlier 237 (mostly the same publisher posting to both a few days apart), the rest undecidable.

**Start here.** `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| One row per video: title, duration, views, upload date (exact or approximate, with method), speaker (with method), new teacher, playlists, status (live/removed), first and last seen, watch-page fields | `data/items/` |
| Descriptions (donation appeal removed) and chapters | `data/descriptions/`, `data/chapters/` |
| **How to resync** (new videos, removals, edits; only what's new goes through the audio pass) | [docs/resync.md](docs/resync.md), `data/sync_state.json` |
| The 524 playlists: size, hours, teacher; entries that are not channel videos | `data/playlists/`, `data/playlist_extra/` |
| Teachers not in the archive | `data/new_speakers.json`, [docs/speakers.md](docs/speakers.md) |
| How speakers are read from titles and playlists, aliases, what is left | [docs/speakers.md](docs/speakers.md) |
| **What the archive already has**: per-video matches, the estimate with range, by speaker, source, year; who had it first; the audio-check sample to run elsewhere | `data/overlap_items/`, `data/overlap.json`, `data/overlap_strata.json`, [docs/overlap.md](docs/overlap.md) |
| **Audio check and R2 copy** (batch pass on the owner's computer): per-video state, verdict, candidates and scores, R2 key and hashes; the sample's pairs; rates and the corrected estimate | `data/audio_pass/`, `data/audio_checks/`, `data/audio_checks.json`, [docs/overlap.md](docs/overlap.md) "Audio check" |
| Which videos of another source's channel we already have, without downloading them | [docs/drive-cover.md](docs/drive-cover.md), `scripts/drive_cover.py` |
| **How to run the audio pass** (Windows steps, r2.env, commands, time, bot check, commit after each batch) | [docs/audio-check-runbook.md](docs/audio-check-runbook.md) |
| **How the videos enter the archive's sites**: subjects from playlists, series, class dates, language, duplicates by the audio pass, coverage by speaker, review queue, owner decisions | [docs/archive-ingest.md](docs/archive-ingest.md), `data/archive_ids/`, `data/series/`, `data/archive_review/`, `data/archive_map.json`, `data/archive_ids.json` |
| **Where the audio is in R2**: readable folders, the id → key map, how a new upload gets its place | [docs/r2-layout.md](docs/r2-layout.md), `data/r2/`, `data/r2_layout/`, `data/layout_names.json` |
| All counts | `data/summary.json` |
| Column definitions | [data/README.md](data/README.md) |
| How to recapture (yt-dlp, rate, expected counts, the bot check); captures not committed | [raw/README.md](raw/README.md) |

## Not done yet

- **Audio check of the overlap and the R2 copy** (INGESTING.md §2–3). Built and tested, **pending run**: it cannot run from a cloud container, so the owner runs it in batches on their own computer ([docs/audio-check-runbook.md](docs/audio-check-runbook.md)). It downloads every video's audio, compares it with its archive candidates, uploads a derived 64 kbps mono mp3 to R2 `ytchassidus/staging/` (all but audio-confirmed chasidut.net copies; owner, 2026-12-18) and records each video in `data/audio_pass/`. The sample (198 videos, seed 20261218, `data/audio_checks/`) is its first batch.
- **Watch pages of the ~3,250 videos the audio pass did before it recorded them** (`scripts/meta_pass.py`, raw/README.md C5): their descriptions and chapters. Their exact dates are already in (`audio_pass.yt_upload_date`).

## How to update

From the monorepo root (needs `pip install yt-dlp` and Node for `--js-runtimes node`):

A resync (new videos since the last sync) is [docs/resync.md](docs/resync.md): `fetch.py update`, `build.py update`, `overlap.py`, the audio pass, `build.py meta`. A full recapture:

```sh
python3 -I ytchassidus/scripts/fetch.py all      # tabs + 524 playlists, ~50 min, resumable
python3 -I ytchassidus/scripts/build.py
python3 -I ytchassidus/scripts/overlap.py
python3 -I ytchassidus/scripts/test_rules.py
python3 -I ytchassidus/scripts/test_build.py
```

| Script | Does |
|---|---|
| `scripts/fetch.py` | Listings into `raw/` through yt-dlp `--flat-playlist` (no watch pages); `update` for a resync |
| `scripts/build.py` | Committed data + captures → `data/items/`, `playlists/`, `playlist_extra/`, `descriptions/`, `chapters/`, `new_speakers.json`, `summary.json`, `sync_state.json` (modes `full`, `update`, `meta`); tests in `scripts/test_build.py` |
| `scripts/r2_layout.py`, `scripts/r2_move.py` | The readable R2 key of each upload, and the move from `staging/` to it; tests in `scripts/test_r2_layout.py` |
| `scripts/meta_pass.py` | Watch-page metadata for videos the audio pass did not record (owner's computer) |
| `scripts/rules.py` | The text rules: speaker from a title (Hebrew and English), new teachers, a playlist's teacher; tests in `scripts/test_rules.py` |
| `scripts/overlap.py` | Duration and title matching against chasidut, HM, otzer, gurari and the others, with shifted controls; the estimate |
| `scripts/audio_check.py` | `draw` the audio-check sample; `run` the batch pass (below); `build` verdicts, rates, the corrected estimate into `data/audio_checks*` |
| `scripts/audio_pass.py` | The batch pass (`audio_check.py run`, owner's computer): download → compare → mp3 → R2 → verify → delete → `data/audio_pass/` |
| `scripts/test_audio_check.py` | Offline tests of both, including one whole batch with fakes |
| `scripts/shards.py` | Sharded JSONL writer and `verify` |
