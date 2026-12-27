# Mayonei Yisroel

Classes of many teachers, from the Drive "מעייני ישראל" and the YouTube channel @mayonaiyisroel. Teachers: named in most folder and file names. The Drive is the main source; the channel is for what the Drive lacks.

Drive: 2509 files, last modified 2022-09-14 to 2026-12-23 (2022: 17, 2023: 350, 2024: 1487, 2025: 341, 2026: 311). Channel: 1159 videos, 1526 hours, listing dates 2022-12-25 to 2026-12-17 (approximate).

**Status, 2026-12-26:** every audio and video file of the Drive (2,496) is compared by audio and copied: `data/audio/files/` says for each whether it is in R2 (`uploaded`) or a copy of a recording the archive has (`held`, `same_as`). One WAV had lost its header; `raw_pcm` in `sync.json` gives its format. Of the channel's 1,159 videos 58 (141.5 h) are neither on the Drive nor in the archive (`data/youtube/drive_cover/`, by title and length); the audio pass (2026-12-26) downloaded those and a sample of 150 covered ones and compared each by audio: 18 videos (19.6 h) are in R2, 190 (296.6 h) are copies of recordings the archive has and are held (`data/youtube/audio_pass/`, `data/youtube/r2/`; 8 uploads that only partly match a recording wait for the transcripts, [TODO.md](TODO.md)). Since 2026-12-26 the videos are in `data/archive_ids/` with the Drive files, and everything copied sits in R2 under readable folders, `<prefix>audio/<speaker>/<work>/…`, by the rule the other copied sources use (`data/r2_layout/`, [drive-sync/docs/r2-layout.md](../drive-sync/docs/r2-layout.md)). Spoken language is not detected yet.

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
