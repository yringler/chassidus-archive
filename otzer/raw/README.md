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
| `tax/<tax>_<id>.html` | Written and deleted again by `python3 scripts/walk_tax.py <tax,...>`; its results go to `data/taxonomy/term_counts.json` | Never kept |

`$UA` is the User-Agent given above.
