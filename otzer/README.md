# otzer — אוצר החסידות (otzerhachassidus.com)

This folder holds research into **otzerhachassidus.com**, a Hebrew/Yiddish Chassidus audio-shiur site, done in preparation for migrating its content into another app. It contains no audio. Everything here came from public pages and APIs on 2026-12-09.

**Start here.** Look up your question in this table and open the file it points to. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| The headline numbers (classes, files, GB, hours, speakers) | [docs/overview.md](docs/overview.md) |
| Server, DNS, CMS, plugins, where the audio is stored | [docs/hosting.md](docs/hosting.md) |
| Page types, URL patterns, how `/play` works, internal endpoints | [docs/site-structure.md](docs/site-structure.md) |
| How to re-crawl or enumerate everything (REST, AJAX, bot gate) | [docs/enumeration.md](docs/enumeration.md) |
| Media formats, bitrates, sizes, totals | [docs/media-files.md](docs/media-files.md) |
| Breakdown by speaker, subject, language, topic, book, year | [docs/catalog-summary.md](docs/catalog-summary.md) |
| Problems and risks for a migration (rights, encoding, part linking) | [docs/migration-notes.md](docs/migration-notes.md) |
| **One row per class (shiur)**, with taxonomy, part count and PDF | `data/catalog/shiurim/` (JSONL shards + `manifest.json`) |
| **One row per file** (audio, PDF, image), with URL, size and duration | `data/catalog/media/` (JSONL shards + `manifest.json`) |
| The class IDs of one speaker | `data/catalog/shiurim/by_presenter.json` |
| Totals per speaker | `data/catalog/by_presenter.csv` |
| Column definitions, shard layout and lookup recipes (by id, by `head_id`, by speaker, load all) | [data/README.md](data/README.md) |
| The catalogs as CSV, for Excel | run `python3 scripts/export_csv.py` → `data/export/` (not committed) |
| Every taxonomy term (speaker, book, topic, language), with ID and slug | `data/taxonomy/terms.json` |
| HEAD-request results on sampled media files | `data/hosting/head_sample.json` |
| How to recapture the raw API responses and page snapshots (not committed): URLs, scripts, rate, expected counts | [raw/README.md](raw/README.md) |
| The scripts that produced all of the above | [scripts/README.md](scripts/README.md) |

## Quick facts
- **3,095 classes** (shiurim), made of about **8,786 audio parts**.
- **58 speakers.** Languages: Lashon HaKodesh, Yiddish, English.
- **About 8,970 audio files, about 220–225 GB, about 6,000+ hours.** Plus 1,035 PDFs.
- The site runs **WordPress 5.9** on Namecheap shared hosting.
- The audio is in **Linode Object Storage**: `https://us-east-1.linodeobjects.com/ba754db94f9340e79835a5550ed2f3c9/YYYY/MM/<file>.mp3`
- A **shiur ID** is the WordPress attachment ID of its first part. In the media catalog, `head_id` links each part to its shiur.

## Conventions
- **[V]** marks a verified fact. **[E]** marks an estimate.
- Speaker, book, topic and title fields are **Hebrew, UTF-8**.
- The catalogs are **JSONL shards** of 200 rows (`ids-<min>-<max>.jsonl`) with a `manifest.json`; no committed data file is over 256 KB. See [data/README.md](data/README.md).
- CSVs (`by_presenter.csv` and the exports) carry a UTF-8 BOM so Excel opens them correctly.
- **Raw captures are not committed.** `raw/` holds only the recapture rules ([raw/README.md](raw/README.md)) and `raw/SHA256SUMS`, the hashes of the 2026-12-09 captures. The fetch scripts write into the gitignored `raw/` and `scripts/build_catalog.py` reads from there.
- Paths in these docs are relative to this `otzer/` folder.
