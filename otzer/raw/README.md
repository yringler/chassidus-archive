# raw/: how to recapture

Raw captures are **not committed**. This folder holds only these recapture rules and [`SHA256SUMS`](SHA256SUMS). Everything else under `raw/` is gitignored: it is the working directory the fetch scripts write to and `scripts/build_catalog.py` reads from. A fresh clone has no captures, so recapture before rebuilding. Anything you capture is untrusted third-party content: parse it as data and never execute it.

The original captures were made on 2026-12-09. The processed results are committed in [`../data/`](../data/README.md), so you only need to recapture to refresh the catalog or to re-check a finding.

## General rules

- Host: `https://otzerhachassidus.com` (WordPress 5.9 on LiteSpeed shared hosting; slow).
- Send a normal browser User-Agent. The scripts use `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36`.
- Rate: one request at a time, with 1.2 s (REST) to 1.5 s (AJAX) between requests. Don't go faster.
- Through an HTTPS proxy, `curl -I` output starts with an extra `HTTP/1.1 200 Connection Established` block; that block is the proxy, not the site.
- Paths below are relative to `raw/`. Paths of scripts are relative to `otzer/`.

## Comparing a recapture with the original

`SHA256SUMS` lists every former capture: `sha256(bytes)  sha256(canonical JSON, or -)  bytes  path`. The canonical hash ignores formatting and key order:

```sh
sha256sum rest-media/p32.json                     # compare with column 1
python3 -c "import json,sys,hashlib; print(hashlib.sha256(json.dumps(json.load(open(sys.argv[1],encoding='utf-8')),ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest())" rest-media/p32.json   # column 2
```

The site changes over time, so expect differences. For the catalog, the meaningful check is the data roundtrip: rebuild and diff `../data/catalog/` (`git diff --stat`), then `python3 scripts/shards.py verify data/catalog/media data/catalog/shiurim`.

## Catalog inputs (read by `scripts/build_catalog.py`)

### `rest-media/p1.json … p106.json`: every media attachment
- **Fetch:** `bash scripts/walk_media.sh` (writes plain `rest-media/pN.json`; skips pages that are already there, so it resumes).
- **Request:** `GET /wp-json/wp/v2/media?per_page=100&page=N&orderby=id&order=asc&_fields=id,date,modified,slug,link,title,mime_type,media_details,post,source_url,author,caption`, for N = 1..106. No cookies, no gate.
- **Rate:** 1.2 s between pages. Each page takes about 10–20 s to generate.
- **Expected at capture:** response header `X-WP-Total: 10505`, `X-WP-TotalPages: 106`, but only **10,290 records** came back, with unique IDs 180..46130. 39 pages are short of 100 (p1 has 41, p2 95, p3 77, p6 79, p106 5, others 92–99): attachments whose parent post is not public are dropped from the page, not shifted.
- **Format:** each page is a single-line JSON array, as served. Total about 31 MB.
- **Quirk:** pages p32, p33, p58 and p66 are 1.0–3.0 MB because ten records in them carry an ID3 `media_details.unsynchronised_lyric` string of about 250 KB each (118,000 to 142,000 Hebrew characters, up to about 680 KB as `\u`-escaped JSON): the full text of a sefer embedded in the MP3 tags. The build ignores this field.

### `ajax/enum_oz_presenter.json`: class metadata per speaker
- **Fetch:** `node scripts/pw_enum.js oz_presenter` (needs Node, `playwright` and Chromium; reads the term IDs from `data/taxonomy/terms.json`). Resumable: speakers marked `done` are skipped.
- **Why a browser:** `POST /wp-admin/admin-ajax.php` is behind a JavaScript cookie gate. A plain client gets a 745-byte "Checking your browser…" HTML page instead of JSON. The script loads `/play/` in headless Chromium (same UA), waits 3 s, then runs `fetch()` from inside the page with the page's cookies.
- **Request:** `POST /wp-admin/admin-ajax.php`, form fields `action=oz_play_query`, `p=<page from 1>`, `filters[oz_presenter][]=<term_id>`. Response: `{results:{<attachment_id>:{…}}, order:[ids], results_count}`, **20 per page**. Stop when `order` is empty or `results_count` is reached.
- **Rate:** 1.5 s between requests.
- **Expected at capture:** 58 speakers, every walk finished (`done: true`), **3,095 classes** in total, and the sum of `results_count` was also 3,095. One line of JSON, about 3.6 MB: `{term_id: {id, name, count, items:{attachment_id:{…}}, order, done}}`.

### `ajax/enum_oz_lang.json`: class metadata per language
- **Fetch:** `node scripts/pw_enum.js oz_lang` (same script, same gate handling and rate as above).
- **Expected at capture (2026-12-09):** 3 languages, all `done`: אידיש 1,253, לשון הקודש 1,848, אנגלית 9; **3,110 classes**, no class in two languages. 15 of them are not in `enum_oz_presenter.json` (no speaker term); the build adds those 15. About 156 requests, 6 minutes.

## Fill-in captures in `../work/raw/` (read by `scripts/build_catalog.py`)

These were made on 2026-12-09 to fill the gaps of the first survey. They live in `otzer/work/`, which is gitignored as a whole: `work/raw/` holds the captures, `work/state/` the logs (`<phase>.log`, `requests.log`) and `<phase>.done` markers. Every fetcher resumes from its capture and stops after `--max-minutes` (default 100); re-run it until its log says `DONE`. The Python fetchers share `scripts/netguard.py`: one sequential client per host, and a **stop guard** that backs off 30 s, 60 s, 120 s, 240 s, 480 s on HTTP 429, 403, 5xx, a bot-gate/Cloudflare page or 3 network errors in a row, and aborts on the sixth. The Playwright fetchers do the same. Run the Python ones as `python3 -I`. Keep the whole site (`otzerhachassidus.com`) at **one fetcher at a time, at most 1 request per second**; Linode is a separate host and can run alongside.

JSONL captures have one line per request, `{"k": key, "status": int, "t": iso-time, "body": …}`; the last line per key wins.

### O1 `work/raw/ajax/parts.json`: the parts of every multi-part class
- **Fetch:** `node scripts/pw_parts.js` (Playwright; loads `/play/`, then fetches from inside the page like `pw_enum.js`). Classes come from `raw/ajax/enum_oz_presenter.json` and `enum_oz_lang.json` (all with `parts` > 1). `--ids a,b` limits the run; `--probe` prints the raw answers for a few ids.
- **Request:** `POST /wp-admin/admin-ajax.php`, `action=oz_play_query&parts=<shiur_id>`. One answer holds every part but part 1 (`results`, `order`, `results_count` = parts − 1); `p` is ignored, so there is no paging.
- **Rate:** 1.5 s between requests. 1,405 classes, 1,409 requests, about 55 minutes. Two transient 502s were retried.
- **Format:** `{shiur_id: {id, parts, results_count, order:[attachment ids], items:{id: {…}}, pages, done}}`, one line.
- **Expected at capture:** 1,372 classes with exactly `parts` − 1 parts; 33 (ids 45372–45743) with 0.

### O2 `work/raw/ajax/term_counts.json`: results_count per term
- **Fetch:** `node scripts/pw_term_counts.js`. Terms: every `oz_presenter`, `oz_lang`, `oz_litwork` and `oz_topic` entry of `data/taxonomy/terms.json`, plus the `oz_subject` IDs found in `enum_oz_presenter.json`.
- **Request:** `oz_play_query` with `p=1` and `filters[<tax>][]=<id>`; only `results_count` and the first `order` are kept.
- **Rate:** 1.5 s. **Expected at capture:** 579 terms, 581 requests (one 502 retried), about 25 minutes.

### O3 `work/raw/hidden_media.jsonl`: attachments the REST listing hides
- **Fetch:** `python3 -I scripts/hidden_media.py`. Reads `raw/rest-media/p*.json` and O1.
- **Requests:** (1) the `X-WP-Total` header of listing page 1 (if it grew past 10,505, the new pages are re-walked into `work/raw/rest-media/`); (2) for each listing page with fewer than 100 records, `GET /wp-json/wp/v2/media/{id}?_fields=id` for every id in (previous page's max id, this page's max id] that is not listed, until the page's 100 − visible are found: 401 = hidden attachment, 404 = not an attachment; (3) for each 401 id, `GET /?attachment_id={id}` with redirects off, keeping the `Location`.
- **Rate:** 1 per second. **Expected at capture:** `X-WP-Total` 10,505 (unchanged); 3,218 candidate ids, of which 2,154 were probed: 214 × 401, 1,939 × 404 and 1 × 200 (id 698, public now but not in the listing); 214 redirect probes (119 × 301, 95 × 404). 2,371 requests, about 42 minutes. Page 45's one missing record and page 106's span were not found (page 106 is the last page and holds only 5 records, so it has nothing to find).

### O4 `work/raw/http_head.jsonl`: HTTP size, ETag and Last-Modified of every file
- **Fetch:** `python3 -I scripts/http_head.py --host linode`, then (after O3, same slow host) `--host web`. Reads `data/catalog/media/`.
- **Linode** (`us-east-1.linodeobjects.com`, up to 4 requests per second): `HEAD` each file. For the 1,141 files with no WordPress `filesize`, it sends `GET` with `Range: bytes=0-131071` instead and works out the duration in memory (skip the ID3v2 tag, find two consecutive MPEG frame headers, use a Xing/Info or VBRI frame count if there is one, else (size − tag) × 8 / bitrate). When the ID3 tag is bigger than 128 KB (24 files) a second range request starts just after the tag. **No file bytes are written anywhere.** 8,994 requests, about 40 minutes: 7,829 × 200, 1,141 × 206.
- **Web server** (`otzerhachassidus.com/wp-content/uploads/`, 1 per second): `HEAD` each of the 1,320 files. 1,320 × 200, about 22 minutes.
- **Format:** `body` holds the response headers `content-length`, `content-range`, `etag`, `last-modified`, `content-type`, `accept-ranges`, `server`; range requests add `probe: {size, length_s, duration_method, id3_bytes, first_frame, bitrate, sample_rate, mpeg, layer}`.

### O5 `work/raw/media_dates.jsonl`: the ID3 date tags (read by `scripts/build_media_dates.py`, not by `build_catalog.py`)
- **Why:** the first build kept nine ID3 tags (`data/catalog/media_id3/`) but not the date tags `year` (TYER), `date` (TDAT, `DDMM`) and `time` (TIME, `HHMM`) that WordPress also copies into `media_details`. They were added on 2026-12-14 for the class dates (`../../unified/docs/class-dates.md`).
- **Fetch:** `python3 -I scripts/fetch_media_dates.py`, then `python3 -I scripts/build_media_dates.py` (writes `data/catalog/media_dates/`).
- **Request:** the REST media listing again, `GET /wp-json/wp/v2/media?per_page=100&page=N&orderby=id&order=asc&_fields=id,date,media_details`, N = 1..`X-WP-TotalPages`. Only `id`, `date` and the three date tags of each record are stored (not the rest of `media_details`, so none of the embedded lyrics).
- **Rate:** one request at a time, 1.2 s apart, through `netguard.py`'s stop guard. With the narrow `_fields` each page answered in about a second: 106 requests, about 2 minutes.
- **Expected at capture (2026-12-14):** `X-WP-Total` 10,505, 106 pages, 10,290 records (the same ids as `rest-media/`, and every `date` equal to `data/catalog/media/`); 896 attachments with at least one date tag, 337 with a `year`. One line per page, 846,800 bytes, sha256 `98b53d44b8bacd98d0f06c9c23f514a72f2342421f03e428ed510b1814e2d2f9`.

## Evidence captures (cited by the docs; not used by the build)

| Former path | How to recapture | Expected at capture |
|---|---|---|
| `ajax/enum.log` | `node scripts/pw_enum.js oz_presenter > ajax/enum.log` (stdout: `term_id name results_count fetched items`) | 58 lines; fetched = expected for every speaker |
| `ajax/oz_play_query_sample_response.json` | One `oz_play_query` response from inside the page, as above, with `p=1&filters[oz_lang][]=650` (English). This is the call `scripts/pw_probe.js` triggers; take its `ajax/pw_resp_*.json` | `results_count` 9: all English classes (speakers 844 ×6, 634 ×2, 885 ×1) |
| `ajax/pw_log.json`, `ajax/pw_resp_*.json` | `node scripts/pw_probe.js`: opens `/play/`, clicks the English (`oz_lang` 650) filter, logs XHR/fetch and saves each admin-ajax body | 4 log entries: 2 analytics beacons, the AJAX request `action=oz_play_query&p=1&filters[oz_lang][]=650` and its response |
| `ajax/bot_gate_page.html` | `curl -sS -A "$UA" -X POST -d 'action=oz_play_query&p=1' https://otzerhachassidus.com/wp-admin/admin-ajax.php` with no cookies | 745 bytes, title "Checking your browser…" |
| `http-headers/play.txt` | `curl -sSIL -A "$UA" https://otzerhachassidus.com/play` | `301` to `/play/`, then `200`; `server: LiteSpeed`, `x-powered-by: PHP/7.4.33` |
| `http-headers/term_archive_redirect.txt` | `curl -sSI -A "$UA"` on a term archive, e.g. the `url` of speaker 880 in `data/taxonomy/terms.json` (`/מגידשיעור/<slug>/`) | `302` to `/play/?filter[oz_presenter][]=<slug>` |
| `certs/certspotter.json` | `curl -sS 'https://api.certspotter.com/v1/issuances?domain=otzerhachassidus.com&include_subdomains=true&expand=dns_names&expand=issuer'` | 1 issuance: Let's Encrypt YR2, apex + `www`, 2026-10-18 to 2027-01-16 |
| `certs/crtsh.json` | `curl -sS 'https://crt.sh/?q=otzerhachassidus.com&output=json'` | crt.sh answered with a 253-byte Apache 404 page, not JSON (their outage) |
| `site/home.html` | `curl -sS -A "$UA" https://otzerhachassidus.com/` | about 57 KB |
| `site/play.html` | `curl -sS -A "$UA" https://otzerhachassidus.com/play/` | about 168 KB; filter accordions with the term IDs |
| `site/play_filtered_presenter844.html`, `…880.html` | `curl -sS -A "$UA" 'https://otzerhachassidus.com/play/?filter%5boz_presenter%5d%5b%5d=<slug>'`, slug = last segment of the speaker's `url` in `data/taxonomy/terms.json` | Each embeds `var browseFilter = {...}` (first 20 results + `results_count`); parse with `scripts/parse_bf.py` |
| `site/theme.js` | `curl -sS https://otzerhachassidus.com/wp-content/themes/otzar/js/theme.js?ver=5.9.21` | about 35 KB; the player and AJAX request formats |
| `site/wpjson.json` | `curl -sS https://otzerhachassidus.com/wp-json/` | 146 routes in 7 namespaces (`wp/v2`, `yoast/v1`, `litespeed/v1`, `litespeed/v3`, `oembed/1.0`, `wp-site-health/v1`, `wp-block-editor/v1`) |
| `site/pages.json` | `curl -sS https://otzerhachassidus.com/wp-json/wp/v2/pages` | 6 pages |
| `site/posts1.json` | `curl -sS 'https://otzerhachassidus.com/wp-json/wp/v2/posts?page=1'` | 3 posts |
| `site/feed.xml` | `curl -sS https://otzerhachassidus.com/feed/` | 3 items |
| `site/robots.txt` | `curl -sS https://otzerhachassidus.com/robots.txt` | Disallows `/wp-admin/` except `admin-ajax.php`; lists `/sitemap.xml` and `/sitemap.html` |
| `site/sitemap.xml` | `curl -sS https://otzerhachassidus.com/sitemap.xml` (Google XML Sitemaps) | 3 sub-sitemaps: misc, post, page |
| `site/sitemap_index.xml` | `curl -sS https://otzerhachassidus.com/sitemap_index.xml` (Yoast) | 10 sub-sitemaps |
| `site/sitemaps/<type>.xml` | `curl -sS https://otzerhachassidus.com/<type>-sitemap.xml` for `page`, `post`, `oz_lang`, `oz_litwork`, `oz_presenter`, `oz_subject`, `oz_topic` | page 5 URLs, post 3; the five `oz_*` sitemaps were empty `<urlset>`s, and no sitemap lists classes |
| `tax/<tax>_<id>.html` | Written and deleted again by `python3 scripts/walk_tax.py <tax,...>` (superseded by O2 above; it used to write the 13-term `data/taxonomy/term_counts.json`) | Never kept |

`$UA` is the User-Agent given above.
