# Heichal Menachem Monsey

Classes given at Heichal Menachem in Monsey, from its Drive "שיעורי חסידות - בהיכל מנחם מאנסי" and the YouTube channel @heichalmenachemmonsey. Teachers: named in most folder and file names. The Drive is the main source; the channel is for what the Drive lacks.

Drive: 1437 files, last modified 2017-12-21 to 2026-12-23 (2017: 3, 2018: 32, 2019: 128, 2021: 223, 2022: 632, 2023: 111, 2024: 101, 2025: 85, 2026: 122). Channel: 1649 videos, 1891 hours, listing dates 2012-12-25 to 2026-12-24 (approximate).

**Status, 2026-12-26:** every audio and video file of the Drive (1,428) is compared by audio and copied: `data/audio/files/` says for each whether it is in R2 (`uploaded`) or a copy of a recording the archive has (`held`, `same_as`). Of the channel's 1,649 videos 724 (970.4 h) are neither on the Drive nor in the archive (`data/youtube/drive_cover/`, by title and length); the audio pass (2026-12-26) downloaded those and a sample of 150 covered ones and compared each by audio: 383 videos (508.6 h) are in R2, 491 (597.2 h) are copies of recordings the archive has and are held (`data/youtube/audio_pass/`, `data/youtube/r2/`; 157 uploads that only partly match a recording wait for the transcripts, [TODO.md](TODO.md)). The videos are not in `data/archive_ids/` yet, and their spoken language is not detected yet.

| Path | What |
|---|---|
| [data/](data/README.md) | `items/` (one row per file and video), the Drive catalog, `sync_state.json`, `source.json` |
| [docs/survey.md](docs/survey.md) | What the source holds, how active it is, what is measured and what is estimated |
| [docs/resync.md](docs/resync.md) | How to bring it up to date |
| [raw/README.md](raw/README.md) | How to recapture the listings |
| `sync.json` | Settings read by [drive-sync](../drive-sync/README.md) and ytchassidus/scripts |
| `scripts/build_catalog.py` | raw captures → `data/` (the rules are in `drive-sync/scripts/source_catalog.py`) |
