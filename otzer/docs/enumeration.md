# How to enumerate or re-crawl

Crawl gently. The server is slow shared hosting. The original crawl made about one request per 1–2 seconds, sequentially, with a normal browser User-Agent.

## 1. Every file: REST (no gate)
```
GET https://otzerhachassidus.com/wp-json/wp/v2/media?per_page=100&page=N&orderby=id&order=asc
    &_fields=id,date,modified,slug,link,title,mime_type,media_details,post,source_url,author,caption
```
- Pages 1..106. Each response has an `X-WP-Total` header (10,505).
- About 215 attachments never appear, because some pages come back short of 100, likely hidden by parent-post permissions.
- Script: `scripts/walk_media.sh`, which writes to `raw/rest-media/pN.json`.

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
- `scripts/pw_enum.js` (Playwright) loads `/play/` and then fires the same requests from inside the page. It walks every speaker until the speaker's `results_count` is reached, and writes to `raw/ajax/enum_oz_presenter.json`.
- Enumerating by speaker fetched everything the site reports per speaker: 3,095 results, and every speaker's walk finished.
- The three language filters together report 3,110, which is 15 more. Some classes may have no speaker or more than one language; this has not been investigated.

## 3. First 20 results plus a count, no gate
`GET /play/?filter[<tax>][]=<slug>` embeds an inline `var browseFilter = {...}` JSON. `scripts/walk_tax.py` uses this to collect per-term counts into `data/taxonomy/term_counts.json`, which holds only 13 terms (languages and a few speakers).

## 4. Term lists
These are parsed from the filter accordion in the `/play/` HTML and saved to `data/taxonomy/terms.json` as `{tax: [{id, name, url}]}`.

## 5. Building the catalog
Run `python3 scripts/build_catalog.py`. It joins `raw/rest-media/*.json` with `raw/ajax/enum_oz_presenter.json` and writes `data/catalog/{media,shiurim}.{csv,json}`. The run is deterministic: re-running it on the committed raw data reproduces the committed catalogs byte for byte.

## Not done yet
- The `parts=<id>` expansion for each class, which would replace the `head_id` heuristic.
- The Wayback CDX history.
- HEAD requests on every file. Only 36 were sampled; see `data/hosting/head_sample.json`.
- Downloading any media.
