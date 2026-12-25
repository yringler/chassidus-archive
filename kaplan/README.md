# Reb Shlomo Kaplan

The Google Drive folder "שיעורי ר' שלמה קפלן". Teacher: unified speaker 59, from the folder title.

223 mp3 files, 9.8 GB, last modified 2019-07-16 to 2026-07-22 (2019: 25, 2020: 81, 2021: 41, 2022: 7, 2023: 16, 2024: 39, 2025: 7, 2026: 7), in 36 folders: one per maamar, in two groups: מלוקט (183 files) and המשך החודש תרס"ו (40 files).

**Not public.** The folder is shared with single accounts, so it is read through Google Drive for desktop on a computer signed in to one of them (`"drive_local": true` in `sync.json`; `drive-sync/scripts/local_drive.py`). Nothing on it is ever changed. The drive gives every file's own Drive id and MD5, so rows and R2 keys are keyed on the Drive id as for the public Drives, and every copy is checked against Drive's MD5. Where the folder is mounted is a setting of the computer and is not committed.

**Status, 2026-12-24:** compared by audio and copied: 130 files in R2, 93 held as copies of recordings the archive has. 8 of the 130 were found to be copies only after they were uploaded (`match_verdict` `same` in `data/audio/files/`). The spoken language is not detected yet.

| Path | What |
|---|---|
| [data/](data/README.md) | `items/` (one row per file), the Drive catalog, `sync_state.json`, `source.json` |
| [docs/survey.md](docs/survey.md) | What the source holds, what is measured and what is estimated |
| [docs/resync.md](docs/resync.md) | How to bring it up to date |
| [raw/README.md](raw/README.md) | How to recapture the listing |
| `sync.json` | Settings read by [drive-sync](../drive-sync/README.md) |
| `scripts/build_catalog.py` | raw capture → `data/` (the rules are in `drive-sync/scripts/source_catalog.py`) |
