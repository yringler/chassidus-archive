# Heichal Menachem Monsey

Classes given at Heichal Menachem in Monsey, from its Drive "שיעורי חסידות - בהיכל מנחם מאנסי" and the YouTube channel @heichalmenachemmonsey. Teachers: named in most folder and file names. The Drive is the main source; the channel is for what the Drive lacks.

Drive: 1444 files, last modified 2017-12-21 to 2026-12-30 (2017: 3, 2018: 32, 2019: 128, 2021: 223, 2022: 632, 2023: 111, 2024: 101, 2025: 85, 2026: 129). Channel: 1649 videos, 1891 hours, listing dates 2012-12-25 to 2026-12-24 (approximate).

**Status, 2026-12-26:** every audio and video file of the Drive (1,428) is compared by audio and copied: `data/audio/files/` says for each whether it is in R2 (`uploaded`) or a copy of a recording the archive has (`held`, `same_as`). Of the channel's 1,649 videos 724 (970.4 h) are neither on the Drive nor in the archive (`data/youtube/drive_cover/`, by title and length); the audio pass (2026-12-26) downloaded those and a sample of 150 covered ones and compared each by audio: 383 videos (508.6 h) are in R2, 491 (597.2 h) are copies of recordings the archive has and are held (`data/youtube/audio_pass/`, `data/youtube/r2/`; 157 uploads that only partly match a recording wait for the transcripts, [TODO.md](TODO.md)). Since 2026-12-26 the videos are in `data/archive_ids/` with the Drive files, and everything copied sits in R2 under readable folders, `<prefix>audio/<speaker>/<work>/…`, by the rule the other copied sources use (`data/r2_layout/`, [drive-sync/docs/r2-layout.md](../drive-sync/docs/r2-layout.md)). Spoken language is not detected yet.

| Path | What |
|---|---|
| [data/](data/README.md) | `items/` (one row per file and video), the Drive catalog, `sync_state.json`, `source.json` |
| `data/archive_ids/`, `data/r2/`, `data/r2_layout/` | The archive's fields per file and video, where each is in R2, the readable key map ([data/README.md](data/README.md)) |
| [TODO.md](TODO.md) | Open work, with the uploads the audio check flagged |
| [docs/survey.md](docs/survey.md) | What the source holds, how active it is, what is measured and what is estimated |
| [docs/resync.md](docs/resync.md) | How to bring it up to date |
| [raw/README.md](raw/README.md) | How to recapture the listings |
| `sync.json` | Settings read by [drive-sync](../drive-sync/README.md) and ytchassidus/scripts |
| `scripts/build_catalog.py` | raw captures → `data/` (the rules are in `drive-sync/scripts/source_catalog.py`) |
