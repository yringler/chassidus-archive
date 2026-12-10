# scripts/

These are the scripts that fetch the raw captures and build `data/`. Raw captures are not committed: the first-survey fetch scripts write them into `raw/`, which is gitignored apart from its README and SHA256SUMS, the fill-in fetchers (O1–O4) write into the gitignored `work/`, and `build_catalog.py` reads both. See [../raw/README.md](../raw/README.md) for the recapture rules and expected counts. Paths resolve relative to the `otzer/` folder, so the scripts run from anywhere. They need Python 3 with the standard library only; the Playwright scripts need Node with `playwright` and Chromium.

| Script | Does | Reads → Writes |
|---|---|---|
| `walk_media.sh` | Walks the REST media endpoint, pages 1..106, with a 1.2 s delay between pages. Skips pages it already has | web → `raw/rest-media/pN.json` |
| `pw_probe.js` | Opens `/play/` in headless Chromium, clicks a filter, and logs the AJAX traffic | web → `raw/ajax/pw_log.json`, `pw_resp_*.json` |
| `pw_enum.js [tax]` | Runs `oz_play_query` from inside a real page for every term of `tax` (default `oz_presenter`). Resumable | `data/taxonomy/terms.json`, web → `raw/ajax/enum_<tax>.json` |
| `parse_bf.py <html>` | Extracts the inline `var browseFilter = {...}` JSON from a `/play/` page | html → stdout / module |
| `walk_tax.py <tax,...>` | Fetches `/play/?filter[tax][]=slug` for each term and records `results_count`. Superseded by `pw_term_counts.js`; its old output file is gone | `data/taxonomy/terms.json`, web → `data/taxonomy/term_counts.json` |
| `pw_parts.js` | O1: the site's parts list (`oz_play_query&parts=<id>`) for every class with more than one part, from inside a real page. Resumable | `raw/ajax/enum_oz_*.json`, web → `work/raw/ajax/parts.json` |
| `pw_term_counts.js` | O2: `results_count` of `oz_play_query` for all 579 taxonomy terms. Resumable | `data/taxonomy/terms.json`, `raw/ajax/enum_oz_presenter.json`, web → `work/raw/ajax/term_counts.json` |
| `hidden_media.py` | O3: re-checks `X-WP-Total`, then probes `/wp-json/wp/v2/media/{id}` for the IDs the listing skips, and the attachment redirect of each hidden one | `raw/rest-media/`, web → `work/raw/hidden_media.jsonl` |
| `http_head.py --host linode\|web` | O4: HEAD every file (a 128 KB range GET plus an in-memory MP3 header parse for the 1,141 files with no metadata) | `data/catalog/media/`, web → `work/raw/http_head.jsonl` |
| `netguard.py` | Shared by the Python fetchers: rate-capped client, stop guard (back off on 429/403/5xx/bot gate, abort after 5 backoffs), resumable JSONL capture, `--max-minutes` | — |
| `verify_catalog.py` | Runs `shards.py verify` on every dataset, `export_csv.py`, and the cross-checks (parts per class, no attachment in two classes, listed + hidden = `X-WP-Total`, HTTP status and size of every file, term counts, `media_id3` ids in `media/` with clean values, plus its tag and Heichal Menachem credit counts). Exit 1 on a hard failure | `data/`, `work/raw/` → report on stdout |
| `build_catalog.py` | Joins the REST media data with the AJAX class metadata, links parts to classes (`head_id`, from O1, else one-part classes, else the old heuristic) and adds the HTTP columns. Writes the sharded catalogs, the ID3 tags (`media_id3/`), the speaker lookup, the speaker totals, `hidden_media/` and `term_counts/`. Deterministic: a rerun gives identical bytes. The `work/raw/` inputs are optional; without them the new columns stay empty | `raw/rest-media/p*.json`, `raw/ajax/enum_oz_{presenter,lang}.json`, `work/raw/{ajax/parts.json,ajax/term_counts.json,hidden_media.jsonl,http_head.jsonl}` → `data/catalog/media/`, `data/catalog/media_id3/`, `data/catalog/shiurim/` (incl. `by_presenter.json`), `data/catalog/hidden_media/`, `data/catalog/by_presenter.csv`, `data/taxonomy/term_counts/` |
| `shards.py` | Library and CLI for the JSONL shards: `write_shards(dir, rows, key, shard_rows=200)` (clears old `ids-*.jsonl`, writes shards and `manifest.json`, fails on any shard over 256 KB or line over 2,000 characters), `read_shards(dir)`, and `python3 scripts/shards.py verify <dir>...` | `data/catalog/<dataset>/` |
| `export_csv.py` | Writes the full catalogs as CSV with a UTF-8 BOM, for Excel | `data/catalog/{media,shiurim}/` → `data/export/{media,shiurim}.csv` (gitignored) |
| `head_sample.py N [seed]`, `head_sample2.py` | Sends HEAD requests to a sample of media URLs, the second one stratified by year and format | `data/catalog/media/` (via `read_shards`) → `data/hosting/head_sample.json` |

`by_presenter.csv` was first produced ad hoc; `build_catalog.py` now regenerates it byte for byte.
