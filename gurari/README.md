# gurari: Rabbi Gurari's shiurim (Google Drive archive)

This project archives a public Google Drive folder of Chassidus shiurim by Rabbi Gurari, in Yiddish and English. The Drive is his students' (they record the classes and share them; owner, 2026-12-20), and they update it often, so the project is a **live mirror**, not a snapshot. [`../drive-sync/`](../drive-sync/README.md) re-crawls the Drive, rebuilds the catalog, and uploads normalized MP3s to Cloudflare R2. Each run does only what changed since the last one.

- **Source:** https://drive.google.com/drive/folders/1hvkOnA0XSVtn0nLgzfQX90g3E-rRmcHr (public, no sign-in needed)
- **Public URL:** `https://chassidus.torahlearningtools.com/gurari/…` serves the bucket (`public_base_url` in `sync.json`). Each uploaded file's full URL is `public_url` in `data/audio/files/` and in `https://chassidus.torahlearningtools.com/gurari/catalog/files.json`.
- **R2:** bucket `chassidus`, prefix `gurari/`. `gurari/audio/<Drive path>.mp3` holds the normalized audio, and `gurari/catalog/` holds the catalog and manifest. **Originals are not copied.** They stay in Drive, and every catalog row links to its original.

**Start here.** Find your question in this table and open the file it points to. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| **What still needs a human:** owner questions, decisions taken, review queue | [TODO.md](TODO.md) |
| How the Drive is organized, how each catalog field is derived, anomalies | [docs/catalog.md](docs/catalog.md) |
| Audio problems in the sources and the output spec (96 kbps mono MP3, −18 LUFS), with measurements | [docs/audio-normalization.md](docs/audio-normalization.md) |
| **One row per Drive file**: taxonomy, perek, part number, taught date/year, unified sids (`u_*`), Drive links, R2 key, flags | `data/catalog/files/` (sharded JSONL) |
| One row per folder of shiurim, with part ranges and gaps | `data/catalog/series/` |
| Every folder in the tree | `data/catalog/folders.csv` |
| What was uploaded, with per-file audio results and warnings | `data/audio/files/` |
| Header-level facts (format, ID3, bitrate, duration estimate) of every gurari and baras file | `data/audio/header_survey/` |
| History of sync runs | `data/audio/sync_log.csv` |
| Human decisions re-applied on every rebuild | `data/overrides.json` |
| **Links to unified/** (`u_rebbe`, `u_work`, `u_section`, … sids): the hand-made label map, method, gaps | `data/unified_map.json`, [docs/catalog.md](docs/catalog.md#links-to-unified) |
| Column definitions, the shard format (JSONL + `manifest.json`, key `key` = hash of `drive_id`), CSV exports | [data/README.md](data/README.md) |
| How to recapture the Drive crawl and size probe (not committed), expected counts, quirks | [raw/README.md](raw/README.md) |
| **Same recordings on chassidus.com (HM) and in unified/**: method, windows, chance rates, coverage | [docs/hm-crosswalk.md](docs/hm-crosswalk.md) |
| One row per Drive file with an HM match: HM item, unified rid/series, tier, evidence | `data/crosswalk/hm/` |
| Drive folder ↔ HM series ↔ unified series coverage | `data/crosswalk/series/` |
| How to run a sync | [../drive-sync/docs/sync.md](../drive-sync/docs/sync.md) |
| Sync settings (Drive root, R2 prefix, ID3 artist/album) | `sync.json` |
| The taxonomy rules for this archive | `scripts/build_catalog.py` |

## Quick facts (crawl of 2026-12-10)
- **679 files in 108 folders, 16.7 GB.** 670 are named `.mp3` and 9 are `.wav`. One "`.mp3`" is really a PDF. [V]
- **About 492 audio hours** [E], from a header survey of every file.
- **In R2 (sync finished 2026-12-10):** 669 audio files under `gurari/audio/`, 487.1 hours of normalized audio (-18 LUFS, 96 kbps mono MP3), 21.2 GB. Not in R2: the PDF, and the 9 Nyack MP3 copies excluded in `data/overrides.json` (the WAV-derived versions are kept). A read-only `--reconcile` found no orphans and no missing objects. [V]
- **Collections:** `אידיש - היכל מנחם מונסי` 187 files, `תניא - אנגלית` 161, the English אנ"ש classes 248 (127 גירסא + 121 עיון), `אידיש - ישיבה` 43, and smaller ones. See docs/catalog.md.
- **Language:** en 425, yi 241, 13 unknown. [V]

- **263 of the 678 audio files are the same recordings as chassidus.com (Heichal Menachem) items** (author 73 = unified speaker 73). 240 are in tier A (an in-order run of at least 3) and 23 in tier B; shifted-duration control runs found no false matches. See docs/hm-crosswalk.md.

## How to update
```sh
set -a; source /path/outside/repo/r2.env; set +a
python3 drive-sync/scripts/sync.py --project gurari --dry-run      # see what changed
python3 drive-sync/scripts/sync.py --project gurari --max-hours 2  # do it, rerun until done
```
Then commit the changed `data/` and `TODO.md` (not `raw/`: captures are gitignored; `raw/SHA256SUMS` records past ones). Full CSVs land in the gitignored `data/export/`.

## Conventions
- **[V]** marks a verified fact. **[E]** marks an estimate.
- Names and paths are Hebrew/Yiddish/English, UTF-8. CSVs carry a UTF-8 BOM; JSONL shards do not.
- `drive_id` is the stable key (the shards' integer `key` is derived from it). R2 keys follow Drive paths and move when the owner renames or moves a file.
