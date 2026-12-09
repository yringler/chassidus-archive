# scripts/

These are the scripts that fetch the raw captures and build `data/`. Raw captures are not committed: the fetch scripts write them into `raw/`, which is gitignored apart from its README and SHA256SUMS, and `build_catalog.py` reads them from there. See [../raw/README.md](../raw/README.md) for the recapture rules and expected counts. Paths resolve relative to the `otzer/` folder, so the scripts run from anywhere. They need Python 3 with the standard library only; the Playwright scripts need Node with `playwright` and Chromium.

| Script | Does | Reads → Writes |
|---|---|---|
| `walk_media.sh` | Walks the REST media endpoint, pages 1..106, with a 1.2 s delay between pages. Skips pages it already has | web → `raw/rest-media/pN.json` |
| `pw_probe.js` | Opens `/play/` in headless Chromium, clicks a filter, and logs the AJAX traffic | web → `raw/ajax/pw_log.json`, `pw_resp_*.json` |
| `pw_enum.js [tax]` | Runs `oz_play_query` from inside a real page for every term of `tax` (default `oz_presenter`). Resumable | `data/taxonomy/terms.json`, web → `raw/ajax/enum_<tax>.json` |
| `parse_bf.py <html>` | Extracts the inline `var browseFilter = {...}` JSON from a `/play/` page | html → stdout / module |
| `walk_tax.py <tax,...>` | Fetches `/play/?filter[tax][]=slug` for each term and records `results_count` | `data/taxonomy/terms.json`, web → `data/taxonomy/term_counts.json` |
| `build_catalog.py` | Joins the REST media data with the AJAX class metadata and assigns `head_id`. Writes the sharded catalogs, the speaker lookup and the speaker totals. Deterministic: a rerun gives identical bytes | `raw/rest-media/p*.json`, `raw/ajax/enum_oz_presenter.json` → `data/catalog/media/`, `data/catalog/shiurim/` (incl. `by_presenter.json`), `data/catalog/by_presenter.csv` |
| `shards.py` | Library and CLI for the JSONL shards: `write_shards(dir, rows, key, shard_rows=200)` (clears old `ids-*.jsonl`, writes shards and `manifest.json`, fails on any shard over 256 KB or line over 2,000 characters), `read_shards(dir)`, and `python3 scripts/shards.py verify <dir>...` | `data/catalog/<dataset>/` |
| `export_csv.py` | Writes the full catalogs as CSV with a UTF-8 BOM, for Excel | `data/catalog/{media,shiurim}/` → `data/export/{media,shiurim}.csv` (gitignored) |
| `head_sample.py N [seed]`, `head_sample2.py` | Sends HEAD requests to a sample of media URLs, the second one stratified by year and format | `data/catalog/media/` (via `read_shards`) → `data/hosting/head_sample.json` |

`by_presenter.csv` was first produced ad hoc; `build_catalog.py` now regenerates it byte for byte.
