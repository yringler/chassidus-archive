# How to enumerate or re-crawl

Crawl gently. The server is slow shared hosting. The original crawl made about one request per 1–2 seconds, sequentially, with a normal browser User-Agent.

## 1. Every file: REST (no gate)
```
GET https://otzerhachassidus.com/wp-json/wp/v2/media?per_page=100&page=N&orderby=id&order=asc
    &_fields=id,date,modified,slug,link,title,mime_type,media_details,post,source_url,author,caption
```
- Pages 1..106. Each response has an `X-WP-Total` header (10,505).
- About 215 attachments never appear, because some pages come back short of 100, likely hidden by parent-post permissions.
- Script: `scripts/walk_media.sh`, which writes to `raw/rest-media/pN.json` (gitignored; see [raw/README.md](../raw/README.md)).

## 2. Class metadata: AJAX (bot-gated)
Send `POST /wp-admin/admin-ajax.php` with these fields:

| Field | Value |
|---|---|
| `action` | `oz_play_query` |
| `p` | page number |
| `filters[oz_presenter][]` | speaker's term ID (other `oz_*` taxonomies also work) |
| `s` | optional free text |
| `parts` | a shiur ID, to expand that class's parts (optional) |

Notes:
- Each page returns 20 results.
- A plain curl gets the "Checking your browser…" page. It works from a real browser session.
- `scripts/pw_enum.js` (Playwright) loads `/play/` and then fires the same requests from inside the page. It walks every speaker until the speaker's `results_count` is reached, and writes to `raw/ajax/enum_oz_presenter.json` (gitignored).
- Enumerating by speaker fetched everything the site reports per speaker: 3,095 results, and every speaker's walk finished.
- The three language filters together report 3,110, which is 15 more. `node scripts/pw_enum.js oz_lang` (2026-12-09, 156 requests) shows why: 15 classes have no speaker term, and no class has more than one language. `build_catalog.py` adds them from `raw/ajax/enum_oz_lang.json`.
- With `parts=<shiur_id>` (and no `p`) the query returns every part of the class except part 1, in one response; `p` is ignored. `scripts/pw_parts.js` runs it for every class with `parts` > 1.

## 3. First 20 results plus a count, no gate
`GET /play/?filter[<tax>][]=<slug>` embeds an inline `var browseFilter = {...}` JSON. `scripts/walk_tax.py` used this to collect per-term counts for 13 terms. It is superseded by `scripts/pw_term_counts.js`, which asks `oz_play_query` (page 1) for every one of the 579 terms and writes `work/raw/ajax/term_counts.json`; the build turns that into `data/taxonomy/term_counts/`.

## 4. Term lists
These are parsed from the filter accordion in the `/play/` HTML and saved to `data/taxonomy/terms.json` as `{tax: [{id, name, url}]}`.

## 5. Building the catalog
Run `python3 scripts/build_catalog.py`. It joins `raw/rest-media/p*.json` with `raw/ajax/enum_oz_presenter.json` and `raw/ajax/enum_oz_lang.json`, plus the captures of the 2026-12-09 fill-in fetches in `work/raw/` (parts lists, HTTP checks, hidden attachments, term counts). None of these are committed, so recapture them first; see [raw/README.md](../raw/README.md). It writes the JSONL shards in `data/catalog/media/`, `data/catalog/shiurim/`, `data/catalog/hidden_media/` and `data/taxonomy/term_counts/`, plus `shiurim/by_presenter.json` and `by_presenter.csv`. The run is deterministic: the same captures give the same bytes. Then run `python3 scripts/verify_catalog.py`, which runs `shards.py verify` on every dataset, `export_csv.py`, and the cross-checks listed in [migration-notes.md](migration-notes.md).

## Done on 2026-12-09
- [x] The `parts=<id>` expansion for every class with more than one part (`scripts/pw_parts.js`, 1,409 requests). It replaced the `head_id` heuristic; see [migration-notes.md](migration-notes.md).
- [x] The language walk, which explains 3,110 vs 3,095.
- [x] `results_count` for every taxonomy term (`scripts/pw_term_counts.js`, 581 requests).
- [x] The attachments the REST listing hides (`scripts/hidden_media.py`, 2,371 requests): 215, so 10,290 + 215 = `X-WP-Total` 10,505.
- [x] An HTTP check of every file (`scripts/http_head.py`): 8,994 requests to Linode, 1,320 to the web server. Sizes, ETags and Last-Modified are in the media catalog.

## Not done yet
- The Wayback CDX history.
- Downloading any media.
