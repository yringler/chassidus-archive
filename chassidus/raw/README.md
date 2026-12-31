# raw/: how to recapture

Raw captures are **not committed**. This folder holds only these recapture rules and [`SHA256SUMS`](SHA256SUMS). Everything else under `raw/` is gitignored: recapture into it with the commands below. Anything you capture is untrusted third-party content: parse it as data and never execute it. The processed catalog is in [`../data/`](../data/README.md); the findings are in [`../docs/`](../docs/).

The original captures were made during the 2026-12-09 audit. Audio was never stored (copyrighted; see [audio.md](../docs/media/audio.md#legal)), and neither was the 4.2 MB JS bundle (see [stack-and-hosting.md](../docs/stack-and-hosting.md#re-fetching-the-bundle)).

## General rules

- No login, cookies or special headers are needed anywhere. The catalog is static JSON on `https://json.heichalapp.com` (public Cloudflare R2, CORS `*`).
- Use `curl -sS --compressed` (responses are zstd/gzip). Unknown keys return R2's 6.5 KB **HTML** 404 page, so check the status before parsing.
- Rate: at most about 2 requests per second; the audit scripts sleep 400–600 ms between requests. Nothing was rate-limited at that pace.
- The app appends `?timestamp=<cache-version>` as a cache-buster; leave it off, the server ignores it.
- Paths below are relative to `raw/`; scripts are in `../scripts/audit/` and write to the current directory, so run them from inside `raw/`.

## Comparing a recapture with the original

`SHA256SUMS` lists every former capture: `sha256(bytes)  sha256(canonical JSON, or -)  bytes  path`. **The original JSON captures were re-indented** (so their byte hashes will not match a fresh `curl`): the `samples/` files with `json.dumps(d, indent=2, ensure_ascii=False) + "\n"`, `probes/` with `indent=0` plus a final newline, and the network log with `indent=1, ensure_ascii=False`. Compare JSON by the canonical hash, which ignores formatting and key order:

```sh
python3 -c "import json,sys,hashlib; print(hashlib.sha256(json.dumps(json.load(open(sys.argv[1],encoding='utf-8')),ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest())" samples/json-cdn/items/11013.json
```

The catalog is republished daily (see `cache-version`), so expect content differences.

## Full-catalog captures (C0–C5): `../work/raw/`, read by `scripts/build_catalog.py`

The full crawl of 2026-12-09/10 lives in `chassidus/work/`, which is gitignored as a whole: `work/raw/` holds the captures, `work/state/` the logs (`<phase>.log`, `requests.log`), checkpoints (`c2.json`, `c3.json`) and `<phase>.done` markers. Run `python3 -I scripts/fetch_catalog.py <phase>` for C0, C1, C2, C3, C4 in that order (C5 can run alongside C2: another host), then `cv`; each run stops after `--max-minutes` (default 100) and resumes from its capture, so re-run it until its log says `DONE`. Then `python3 -I scripts/build_catalog.py --verify`.

- **Client:** one sequential client per host, at most **2.5 requests per second** to `json.heichalapp.com` and **2 per second** to `media.heichalapp.com`; in practice about 1.8 per second (latency bound). User-Agent `Mozilla/5.0 (compatible; archive-catalog/1.0)` (a browser string until 2026-12-31), `Accept-Encoding: gzip`. A JSON-CDN answer counts as 200 only if the body parses as JSON (404s are R2's HTML page).
- **Stop guard:** on HTTP 429, 403, 5xx, a Cloudflare challenge page, or 3 network errors in a row, back off 30 s, 60 s, 120 s, 240 s, 480 s, and abort on the sixth. Nothing was rate-limited during the crawl; the only backoffs were a local bug (a `filePath` with spaces made an invalid URL, now encoded).
- **Format:** JSONL, one line per request, `{"k": key, "status": int, "t": iso-time, "body": parsed JSON or null}`; the last line per key wins. Item bodies are stored with `upcomingSoundtracks` reduced to `{categoryId: currentTrackPosition}`.

**Usually this is not needed:** `python3 -I scripts/fetch_catalog.py update` reads only what is new, into `work/update/raw/` in the same format (about 2,700 requests at 2 a second at most and 1,000 `HEAD`s, 32 minutes), and `build_catalog.py update` merges it into the committed data ([../docs/resync.md](../docs/resync.md)). The full crawl below is for once a year.

| Phase | Capture | Requests | Expected at capture |
|---|---|---|---|
| C0 curated snapshot | `c0.jsonl` (keys = URL paths, plus `cache-version@end` from the `cv` phase) | 13 + 1 | `cache-version` `2026-12-09T10:15:02.972Z` at start and end; `config/he`, `weekly-categories/he`, `holiday-categories/he` are 404 |
| C1 item scan | `items.jsonl` (key = item id) | 34,068 | `GET /items/{id}` for 1–27,500, then 46,500 upward until 1,000 404s in a row (stopped at 50,217), then every 20th id of 27,501–46,499 and ±1,000 around each hit (one hit, 45,301). 27,021 × 200, 7,047 × 404. Highest item 49,217 |
| C2 categories | `categories.jsonl` (key = category id) | 14,658 | Seeds: roots 1, 96, 378, every item's categories, CATEGORY link targets, and the ids in the C0 files; then breadth-first over `subCategories[].id` (all inlined levels) and `path[].id`. 14,567 × 200, 91 × 404; no composite `a-b` id was referenced |
| C3 reconciliation | `pages.jsonl` (key = `<category>/<page>`), plus items with `"src":"c3"` in `items.jsonl` | 224 | 185 categories whose `totalSoundtracks` disagreed with the items listing them: all their pages (186 × 200). The pages named 38 item ids that C1 had not found; all 38 are 404 again |
| C4 authors | `authors.jsonl` (keys `en`, `he`, `yi`, then the author id) | 195 | 192 author ids (184 in the indexes, 8 more only on items); 188 × 200, 4 × 404 |
| C5 audio HEAD | `media_head.jsonl` (key = item id; `url` per line) | 26,178 | `HEAD https://media.heichalapp.com/{filePath}{fileName}.mp3` (both URL-encoded) for every item with a file, including the 38 page-only items: 26,178 files, 26,077 × 200, 101 × 404 |

## samples/json-cdn/: catalog endpoint samples

**The path mirrors the URL**: `samples/json-cdn/X.json` is `GET https://json.heichalapp.com/X`. Recapture any of them with:

```sh
mkdir -p samples/json-cdn/categories/19270/pages
curl -sS --compressed -o samples/json-cdn/categories/19270/pages/1.json https://json.heichalapp.com/categories/19270/pages/1
```

| Former file | What it shows | Expected at capture |
|---|---|---|
| `cache-version.json` | Global content version | `{"timestamp":"2026-12-09T10:15:02.972Z"}` (changes daily around 10:00–10:15 UTC; served as text/plain) |
| `config/en.json`, `config/yi.json` | Library roots, sidebar colors | `availableLibraries` `{"en":1,"yi":96,"he":378}`; `weeklyCategoryId` 102, `holidayCategoryId` 103 |
| `home-content/en.json`, `home-content/yi.json` | Daily studies + featured categories | en: 3 `dailyStudies`, 4 `suggestions`; yi: 5 and 6 |
| `weekly-categories/yi.json` | Current parsha subtree | 1 node: `132` "מקץ" (changes weekly) |
| `holiday-categories/yi.json` | Current holiday subtree | 1 node: `47689` "כסלו" (changes with the calendar) |
| `categories/1.json`, `96.json`, `378.json` | Library roots: English, Yiddish, Lashon Kodesh | 6, 8 and 1 direct sub-categories; children inlined 2 levels deep |
| `categories/97.json` | A Yiddish section (ספרים) | 9 sub-categories, 2 inlined levels |
| `categories/19270.json` + `19270/pages/1.json`, `/2.json` | Leaf category, 25 items per page | `totalSoundtracks` 29, `totalPages` 2; page 1 has 25 items, page 2 has 4, page 3 is a 404 |
| `categories/29151.json` + `29151/pages/1.json` | Small leaf category | 4 items on 1 page |
| `categories/8-97.json` | Author-scoped virtual category (author 8 × category 97) | `totalSubCategories` 9, 5 inlined |
| `items/11013.json` | Full item record with `topics` and `upcomingSoundtracks` | `filePath` `11/11013/`, `duration` 1132 |
| `items/48000.json` | Link item | `linkType` `SOUNDTRACK`, `linkTarget` 47999 |
| `items/49208.json` | Link item | `linkType` `CATEGORY`, `linkTarget` 63616 |
| `authors/en.json`, `he.json`, `yi.json` | Speaker indexes grouped by letter (key misspelled `latter`) | en: 18 speakers, 4,453 classes; yi: 175 speakers, 9,995 classes; he: 27 empty letter groups. 184 unique speakers. Stale: last modified 2026-03-16 |
| `authors/8.json` | Speaker detail (Reb Yoel Kahn) | `itemsCount` `{"en":0,"he":0,"yi":"3431"}` (a string) |

## probes/item-id-random-sample.json: random item-ID sample

- **Fetch:** `mkdir -p data && node ../scripts/audit/probe.js 150 50500 run1` (writes `data/probe_run1.json`; rename it). Node 18+.
- **Request:** `GET https://json.heichalapp.com/items/{id}` for 150 random IDs in 1..50,500, 450 ms apart. Records `{id, status, linkType, hasFile, author, lang, dur}`.
- **Expected at capture:** 82 of 150 returned 200 (80 with a file, 2 links), 68 were 404. A new run draws different random IDs, so compare rates, not rows. Used for [size-estimates.md](../docs/catalog/size-estimates.md); `probe2.js` (items in a range) and `probec.js` (categories) print their stats to stdout only.

## network-log/network-log.json: browsing session

- **Fetch:** `OUT=network-log.json node ../scripts/audit/cap.js https://chassidus.com/ https://chassidus-content.com/yi/authors https://chassidus-content.com/yi/authors/8 https://chassidus-content.com/yi/category/29151 https://chassidus-content.com/yi/player/11013 https://chassidus-content.com/en/category/2` (Playwright, headless Chromium; waits for network idle plus 3 s on each page).
- **Format:** `cap.js` writes a plain array of `{type:"req"|"res", url, method|status, headers, body?}`. Static assets (png/jpg/svg/fonts/css) are skipped and JSON/text bodies are cut at 3,000 characters. The original was then wrapped as `{generated, note, pages_visited[], entries[]}`.
- **Expected at capture:** 458 entries (230 requests, 228 responses). Hosts: images.heichalapp.com 239, json.heichalapp.com 104, chassidus-content.com 36, api.chassidus-content.com 32, Google Analytics/Tag Manager 31, LogRocket ingest 12, chassidus.com 2, media.heichalapp.com 2.

## screenshots/: page screenshots and text

- **Fetch:** the same `cap.js` run also writes `shot_<n>.png`, `shot_<n>.txt` (first 3,000 characters of the page text) and `links_<n>.txt` per URL. The originals were renamed `yi-authors-index`, `yi-author-8`, `yi-category-29151`, `yi-player-11013` and `en-category-2` (`.png` + `.txt`).
- **Quirk:** Hebrew in the extracted text can come out visually reversed with bidi control marks (e.g. the player title).

## site/chassidus-content.com-index.html: the SPA shell

- **Fetch:** `curl -sS -L https://chassidus.com/ -o site/chassidus-content.com-index.html` (`chassidus.com` 301-redirects to `https://chassidus-content.com/`).
- **Expected at capture:** 4,202 bytes, the same for every path. It references the bundle `/_expo/static/js/web/entry-9e14e00c0b0755cc1e025f3c5e3f3c28.js`; a new hash means a new app build.
