# Reb Shlomo Kaplan

Two Google Drive folders. Teacher: unified speaker 59, from the folder titles.

| Folder | Given in | Files |
|---|---|---|
| שיעורי ר' שלמה קפלן | 770 | 223 |
| שיעורי ר' שלמה קפלן - חסידות (אהלי תורה) | Oholei Torah | 106 |

The place is a field of each folder in `data/source.json` (`place`, `place_method`); a file names its folder in `drive_root`. A maamar taught in both places is two recordings: only sound makes one a copy, never a title.

**The first folder:** 223 mp3 files, 9.8 GB, last modified 2019-07-16 to 2026-07-22 (2019: 25, 2020: 81, 2021: 41, 2022: 7, 2023: 16, 2024: 39, 2025: 7, 2026: 7), in 36 folders: one per maamar, in two groups: מלוקט (183 files) and המשך החודש תרס"ו (40 files).

**The second folder:** 106 mp3 files, 4.1 GB, last modified 2020-09-03 to 2022-06-02, in 15 folders, one per maamar.

**Not public.** The folders are shared with the archive's owner, so they are read through Google Drive for desktop on a computer signed in to that account (`"drive_local": true` in `sync.json`; `drive-sync/scripts/local_drive.py`). Nothing on them is ever changed. The drive gives every file's own Drive id and MD5, so rows and R2 keys are keyed on the Drive id as for the public Drives, and every copy is checked against Drive's MD5. Where the folders are mounted is a setting of the computer and is not committed.

**Status, 2026-12-25:** both folders are compared by audio and copied: 205 files in R2 (122 and 83), 124 held as copies of recordings the archive has (101 and 23). The spoken language is not detected yet.

| Path | What |
|---|---|
| [data/](data/README.md) | `items/` (one row per file), the Drive catalog, `sync_state.json`, `source.json` |
| [docs/survey.md](docs/survey.md) | What the source holds, what is measured and what is estimated |
| [docs/resync.md](docs/resync.md) | How to bring it up to date |
| [raw/README.md](raw/README.md) | How to recapture the listing |
| `sync.json` | Settings read by [drive-sync](../drive-sync/README.md) |
| `scripts/build_catalog.py` | raw capture → `data/` (the rules are in `drive-sync/scripts/source_catalog.py`) |
