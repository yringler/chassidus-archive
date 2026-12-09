# scripts/

These are the scripts that produced `raw/` and `data/`. Paths resolve relative to the `otzer/` folder, so the scripts run from anywhere. They need Python 3 with the standard library only; the Playwright scripts need Node with `playwright` and Chromium.

| Script | Does | Reads → Writes |
|---|---|---|
| `walk_media.sh` | Walks the REST media endpoint, pages 1..106, with a 1.2 s delay between pages. Skips pages it already has | web → `raw/rest-media/pN.json` |
| `pw_probe.js` | Opens `/play/` in headless Chromium, clicks a filter, and logs the AJAX traffic | web → `raw/ajax/pw_log.json`, `pw_resp_*.json` |
| `pw_enum.js [tax]` | Runs `oz_play_query` from inside a real page for every term of `tax` (default `oz_presenter`). Resumable | `data/taxonomy/terms.json`, web → `raw/ajax/enum_<tax>.json` |
| `parse_bf.py <html>` | Extracts the inline `var browseFilter = {...}` JSON from a `/play/` page | html → stdout / module |
| `walk_tax.py <tax,...>` | Fetches `/play/?filter[tax][]=slug` for each term and records `results_count` | `data/taxonomy/terms.json`, web → `data/taxonomy/term_counts.json` |
| `build_catalog.py` | Joins the REST media data with the AJAX class metadata and assigns `head_id`. Deterministic | `raw/rest-media/`, `raw/ajax/enum_oz_presenter.json` → `data/catalog/{media,shiurim}.{csv,json}` |
| `head_sample.py N [seed]`, `head_sample2.py` | Sends HEAD requests to a sample of media URLs, the second one stratified by year and format | `data/catalog/media.json` → `data/hosting/head_sample.json` |

`build_catalog.py` does not write `data/catalog/by_presenter.csv`. That file was produced ad hoc.
