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
| All counts | `data/summary.json` |
| Column definitions | [data/README.md](data/README.md) |
| How to recapture (yt-dlp, rate, expected counts, the bot check); captures not committed | [raw/README.md](raw/README.md) |

## Not done yet

- **Audio check of the overlap** (INGESTING.md §2). Cannot run from a cloud container; the sample (198 videos, seed 20261218) is in [docs/overlap.md](docs/overlap.md). It needs a machine on a home connection.
- **Descriptions and exact dates**, for the same reason.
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
| `scripts/shards.py` | Sharded JSONL writer and `verify` |
