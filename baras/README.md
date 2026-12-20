# baras: Rabbi Baras's classes (Google Drive archive)

This project archives a public Google Drive folder of classes by Rabbi Baras a"h, who passed away a few years ago. His students recorded the classes and keep the Drive (owner, 2026-12-20). Mostly English: Tanya, a long series on the maamar ואתה תצוה, אמונה ומסירות נפש, and farbrengens. Like [gurari/](../gurari/README.md), it is a **live mirror** kept current by [`../drive-sync/`](../drive-sync/README.md). The sources here are messier, mixing MP3, M4A, WAV, AMR and files with no extension, so every file's format is detected from its bytes.

- **Source:** https://drive.google.com/drive/folders/1xupXpJj5t6jA83oAa3G_940JfYAiSC18 (public, no sign-in needed)
- **Public URL:** `https://chassidus.torahlearningtools.com/baras/…` serves the bucket (`public_base_url` in `sync.json`). Each uploaded file's full URL is `public_url` in `data/audio/files/` and in `https://chassidus.torahlearningtools.com/baras/catalog/files.json`.
- **R2:** bucket `chassidus`, prefix `baras/`. `baras/audio/<Drive path>.mp3` holds the normalized audio, and `baras/catalog/` holds the catalog and manifest. **Originals are not copied.** They stay in Drive, and every catalog row links to its original.

**Start here.** Find your question in this table and open the file it points to. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| **What still needs a human:** owner questions, decisions taken, review queue | [TODO.md](TODO.md) |
| How the Drive is organized, how each field is derived, anomalies, differences from gurari | [docs/catalog.md](docs/catalog.md) |
| The audio output spec and source problems (shared with gurari) | [../gurari/docs/audio-normalization.md](../gurari/docs/audio-normalization.md) |
| **One row per Drive file**: taxonomy, perek, part, recorded date, taught year, unified sids (`u_*`), Drive links, R2 key, flags | `data/catalog/files/` (sharded JSONL) |
| One row per folder of classes | `data/catalog/series/` |
| Every folder in the tree | `data/catalog/folders.csv` |
| What was uploaded, with per-file audio results and warnings | `data/audio/files/` |
| History of sync runs | `data/audio/sync_log.csv` |
| Human decisions re-applied on every rebuild | `data/overrides.json` |
| **Links to unified/** (`u_rebbe`, `u_work`, `u_section`, … sids): the hand-made label map, method, gaps | `data/unified_map.json`, [docs/catalog.md](docs/catalog.md#links-to-unified) |
| Column definitions, the shard format (JSONL + `manifest.json`, key `key` = hash of `drive_id`), CSV exports | [data/README.md](data/README.md) |
| How to recapture the Drive crawl and size probe (not committed), expected counts, quirks | [raw/README.md](raw/README.md) |
| How to run a sync | [../drive-sync/docs/sync.md](../drive-sync/docs/sync.md) |
| Sync settings | `sync.json` |
| The taxonomy rules for this archive | `scripts/build_catalog.py` |

## Quick facts (crawl of 2026-12-10)
- **199 files in 22 folders, 3.7 GB.** By format: MP3 120, M4A 53, 22 with no extension (MP3 or M4A inside), WAV 3, AMR 1. [V]
- **About 103 audio hours** [E].
- **Collections:** Tanya 135 files (Likutei Amarim perek 18–30, plus Shaar Hayichud), Ve'ateh Tetzaveh 51, אמונה ומס'נ 8, farbrengens 3, and 2 loose files.
- **113 dictaphone files** are named `MIC-YYYY-MM-DD_…`, recorded 2008–2011. Their dates are in `recorded_date`.

## How to update
```sh
set -a; source /path/outside/repo/r2.env; set +a
python3 drive-sync/scripts/sync.py --project baras --dry-run
python3 drive-sync/scripts/sync.py --project baras --max-hours 2
```
Then commit the changed `data/` and `TODO.md` (not `raw/`: captures are gitignored; `raw/SHA256SUMS` records past ones). Full CSVs land in the gitignored `data/export/`.

## Conventions
The same as gurari: **[V]** verified, **[E]** estimated, UTF-8, CSVs with BOM (JSONL shards without), and `drive_id` is the stable key (the shards' integer `key` is derived from it).
