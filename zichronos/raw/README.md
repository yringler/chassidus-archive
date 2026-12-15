# raw/: how to recapture

Raw captures are **not committed**. This folder holds only these recapture rules and [`SHA256SUMS`](SHA256SUMS). Everything else under `raw/` is gitignored (root `.gitignore`: `/*/raw/*`): it is the working directory `scripts/fetch.py` writes to and `scripts/build.py` reads from. A fresh clone has no captures, so recapture before rebuilding.

**Untrusted content.** Everything here is third-party content: titles and descriptions typed by the site's editors, and the site's own JavaScript. Parse it as data; never execute or render it. `app.js` is captured only so a reader can check the rules ported to `scripts/rules.py` and the endpoints listed in [`../docs/site.md`](../docs/site.md).

The captures listed in `SHA256SUMS` were made on **2026-12-14**.

## General rules

- Host `https://zichronos.app`. **robots.txt: none** (`/robots.txt` answers 200 with the single-page app's HTML shell, like every unknown path). No sitemap. No sign-in, no cookies, no API key.
- GET (site files) and HEAD (audio) only, one connection, **one request at a time, at least 0.6 s apart** (`DELAY` in fetch.py), User-Agent `Mozilla/5.0 (compatible; archive-catalog/1.0)`. Nothing identifying the owner goes in a request.
- **Backoff:** on HTTP 429/5xx and network errors, wait 5, 15, 45, 120 s, then record the failure.
- Every request appends a line to `manifest.jsonl`: `url`, `path` or `method`/`id`, `status`, `bytes`, `sha256` (site files), `final_host` (audio), `fetched` (UTC). `build.py` takes `captured` from the last 200 line for `episodes.json`.
- Run from the monorepo root: `python3 -I zichronos/scripts/fetch.py site`, then `python3 -I zichronos/scripts/fetch.py audio` (or `all`), then `python3 -I zichronos/scripts/build.py` and `python3 -I zichronos/scripts/test_rules.py`.

## C1 site files: `fetch.py site` (5 requests, a few seconds)

| File | URL | Expected 2026-12-14 |
|---|---|---|
| `robots.txt` | `/robots.txt` | 200, 8,013 bytes of HTML (no robots file) |
| `index.html` | `/` | 200, 8,013 bytes, the SPA shell (title, meta description "more than 1,200 recordings since 5778 (2017)") |
| `app.js` | `/app.js` | 200, 51,225 bytes; fetches only `/episodes.json` and `/subjects.json` |
| `episodes.json` | `/episodes.json` | 200, 598,323 bytes, `application/json`, `cache-control: public, max-age=60`; **916** objects, 916 distinct `id`s |
| `subjects.json` | `/subjects.json` | 200, 27,260 bytes; **237** subjects, **439** references, all resolving to an `n` in episodes.json |

A non-JSON answer for a `.json` file stops the run. The shape of both files is in [`../docs/site.md`](../docs/site.md).

## C2 audio metadata: `fetch.py audio` (916 HEAD requests, ≈ 50 minutes)

- **Request:** `HEAD <url>` for every `url` in `episodes.json`, following redirects with HEAD (anchor.fm play URLs 302 to `d3ctxlq1ktw2nl.cloudfront.net`; megaphone 302s to `dcs-cached.megaphone.fm`; audio.zichronos.app answers directly). **No audio bytes are downloaded.**
- **Format:** `audio_head.json` = `{id: {url, status, final_url, ok, bytes, content_type, last_modified, etag}}`, indent 1, sorted keys. `ok` = 200 with a `Content-Length` and a non-text type.
- **Resumable:** ids already `ok` with the same URL are skipped; the file is saved every 50 requests. Pass a number (`fetch.py audio 10`) to do only that many.
- **Rate:** the 0.6 s floor, but each redirect is a second round trip through slow CDNs, so a full run took about 50 minutes (≈ 3 s per recording).
- **Expected 2026-12-14:** **916 probed, all 200 and `ok`**, 19,500,214,501 bytes in all; `audio/mpeg` 676, `audio/mp4` 240 (`audio_head` in [`../data/summary.json`](../data/summary.json)).

## Quirks

- **`date` is not a recording date** (app.js says so): it is the date a feed item was last re-posted for its season; archive files have none.
- **`n` is not unique** and is `null` for 20 copies; the site's first owner of a number wins (`page_opens_id`).
- `parts`, `topics` and `in`/`at` disagree in a few dozen places (docs/site.md, "Parts").
- `id` numbers of feed items are byte sizes at posting; a re-hosted file can differ by a few hundred bytes (`48539792-2022` is now 48,540,141 bytes on audio.zichronos.app).
- Cloudfront `last_modified` is the upload time of the file, close to `date`; it is kept in the capture but not in `data/`.

## Comparing a recapture with the original

`SHA256SUMS` lists every former capture: `sha256(bytes)  sha256(canonical JSON, or -)  bytes  path`. The canonical hash ignores formatting and key order:

```sh
cd zichronos/raw
sha256sum episodes.json                       # column 1
python3 -I -c "import json,sys,hashlib; print(hashlib.sha256(json.dumps(json.load(open(sys.argv[1],encoding='utf-8')),ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest())" episodes.json   # column 2
```

The site changes often (`max-age=60`; feed items are re-posted each season), so expect new hashes. The meaningful check is the data roundtrip: run `build.py`, then `git diff --stat zichronos/data/` and the tests. With unchanged captures the build is byte-identical.
