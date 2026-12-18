# ytchassidus: the @chassidus YouTube channel

This project catalogs the YouTube channel **@chassidus** ("Chassidus - חסידות", `UCrYrnsQfzb7ahszC2kSfzBA`): shiurim and farbrengens of many teachers, uploaded 2013–2026. **Metadata only, from the channel's listings** (Videos, Live and Playlists tabs, and every playlist). YouTube answers per-video requests from this container's datacenter address with a bot check, and the catalog does not work around it. So there are no descriptions, exact dates or audio here, and duplicates are estimated, not yet confirmed by audio.

- **Size:** **12,792 videos, 10,484 hours** (12,790 on the Videos tab, 2 more on the Live tab; no Shorts). 524 playlists hold 11,656 of the videos. Upload years (approximate) 2014–2026, most from 2020 on.
- **Speakers:**
  - 9,540 videos (7,855 h) are by teachers already in the archive (from the title, or the video's playlist).
  - 2,139 videos (1,331 h) are by **78 teachers the archive does not have**: Yaakov Winner 120 h, Yosef Katzman 98 h, Meir Ashkenazi 77 h, Zalman Leib Markowitz 63 h, Naftali Erlanger 61 h, …
  - 1,113 (1,298 h) name nobody.
  - Largest known teachers: R' Yossi Paltiel (~730 videos, 631 h), R' Chaim Shalom Deitsch, R' Yoel Kahn, R' Mendel Wechter, R' Yosef Klein, R' YY Jacobson. Details: [docs/speakers.md](docs/speakers.md).
- **New vs held:** **about 7,170 h is new to the archive (6,757–7,822 h)**; about 3,300 h (2,662–3,728) is held somewhere ([docs/overlap.md](docs/overlap.md)).
  - Until about 2021 the channel and video.chasidut.net are the same publisher's two outlets: same titles, same upload days, durations 1 s apart. chasidut accounts for ~2,530 h of the held part.
  - Direct copies of otzer and HM: ~290 h. gurari: 35 h.
  - Uploads from 2022 on are almost all new.
  - Direction (who had it first), where dates can tell: archive earlier 260, YouTube earlier 21, the rest undecidable.

**Start here.** `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| One row per video: title, duration, views, approximate upload date, speaker (with method), new teacher, playlists | `data/items/` |
| The 524 playlists: size, hours, teacher; entries that are not channel videos | `data/playlists/`, `data/playlist_extra/` |
| Teachers not in the archive | `data/new_speakers.json`, [docs/speakers.md](docs/speakers.md) |
| How speakers are read from titles and playlists, aliases, what is left | [docs/speakers.md](docs/speakers.md) |
| **What the archive already has**: per-video matches, the estimate with range, by speaker, source, year; who had it first; the audio-check sample to run elsewhere | `data/overlap_items/`, `data/overlap.json`, `data/overlap_strata.json`, [docs/overlap.md](docs/overlap.md) |
| **Audio check and R2 copy** (batch pass on the owner's computer): per-video state, verdict, candidates and scores, R2 key and hashes; the sample's pairs; rates and the corrected estimate | `data/audio_pass/`, `data/audio_checks/`, `data/audio_checks.json`, [docs/overlap.md](docs/overlap.md) "Audio check" |
| **How to run the audio pass** (Windows steps, r2.env, commands, time, bot check, commit after each batch) | [docs/audio-check-runbook.md](docs/audio-check-runbook.md) |
| All counts | `data/summary.json` |
| Column definitions | [data/README.md](data/README.md) |
| How to recapture (yt-dlp, rate, expected counts, the bot check); captures not committed | [raw/README.md](raw/README.md) |

## Not done yet

- **Audio check of the overlap and the R2 copy** (INGESTING.md §2–3). Built and tested, **pending run**: it cannot run from a cloud container, so the owner runs it in batches on his own computer ([docs/audio-check-runbook.md](docs/audio-check-runbook.md)). It downloads every video's audio, compares it with its archive candidates, uploads a derived 64 kbps mono mp3 to R2 `ytchassidus/staging/` (all but audio-confirmed chasidut.net copies; owner, 2026-12-18) and records each video in `data/audio_pass/`. The sample (198 videos, seed 20261218, `data/audio_checks/`) is its first batch.
- **Descriptions**, for the same reason. Exact upload dates come with the audio pass (`audio_pass.yt_upload_date`).
- **Structure** (work, section, series, language, date taught) and the archive ingest (INGESTING.md §5), R2 copy (§3–4) and resync (§7).

## How to update

From the monorepo root (needs `pip install yt-dlp` and Node for `--js-runtimes node`):

```sh
python3 -I ytchassidus/scripts/fetch.py all      # tabs + 524 playlists, ~50 min, resumable
python3 -I ytchassidus/scripts/build.py
python3 -I ytchassidus/scripts/overlap.py
python3 -I ytchassidus/scripts/test_rules.py
```

| Script | Does |
|---|---|
| `scripts/fetch.py` | Listings into `raw/` through yt-dlp `--flat-playlist` (no watch pages) |
| `scripts/build.py` | `raw/` → `data/items/`, `playlists/`, `playlist_extra/`, `new_speakers.json`, `summary.json` |
| `scripts/rules.py` | The text rules: speaker from a title (Hebrew and English), new teachers, a playlist's teacher; tests in `scripts/test_rules.py` |
| `scripts/overlap.py` | Duration and title matching against chasidut, HM, otzer, gurari and the others, with shifted controls; the estimate |
| `scripts/audio_check.py` | `draw` the audio-check sample; `run` the batch pass (below); `build` verdicts, rates, the corrected estimate into `data/audio_checks*` |
| `scripts/audio_pass.py` | The batch pass (`audio_check.py run`, owner's computer): download → compare → mp3 → R2 → verify → delete → `data/audio_pass/` |
| `scripts/test_audio_check.py` | Offline tests of both, including one whole batch with fakes |
| `scripts/shards.py` | Sharded JSONL writer and `verify` |
