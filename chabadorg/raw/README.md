# raw/: how to recapture

Raw captures are **not committed**. This folder holds only these recapture rules and [`SHA256SUMS`](SHA256SUMS). Everything else under `raw/` is gitignored (root `.gitignore`: `/*/raw/*`): it is the working directory `scripts/fetch.py` writes to and `scripts/build.py` reads from. A fresh clone has no captures, so recapture before rebuilding.

**Untrusted content.** Everything here is third-party JSON with HTML inside (titles, and in `content/` the full text). Parse it as data; never render or execute it.

**Copyright.** chabad.org's [Copyright Policy](https://www.chabad.org/library/article_cdo/aid/77062/jewish/Copyright-Policy.htm): the content belongs to its authors and publishers (mostly Kehot) and/or Chabad.org, all rights reserved; republishing needs their permission. Only **metadata** (ids, titles, the tree, URLs) is committed in `../data/`, with links back. The text in `content/` stays here. The owner approved this metadata capture on 2026-12-11.

The capture was made on 2026-12-11: **18 requests, all HTTP 200**, about 2.3 MB.

## General rules

- Base URL `https://www.chabad.org/api/v2/chabadorg/torahtexts/`. robots.txt disallows `/api/` but explicitly allows this path, with `Crawl-delay: 5`. The HTML pages are behind a Cloudflare challenge; don't try them.
- GET only, no cookies, header `Accept: application/json`, a generic browser User-Agent (`Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36`). Nothing identifying the owner goes in a request.
- **Rate:** one request at a time, **at least 5 s apart** (the script waits 5.5 s).
- **Backoff:** the client is `../../otzer/scripts/netguard.py`. On HTTP 429, 403, 5xx, a Cloudflare challenge page or 3 network errors in a row it waits 30 s, 60 s, 120 s, 240 s, 480 s and aborts on the sixth.
- **Resumable:** a capture that exists and parses is never fetched again. To refresh one, delete it.
- Every request appends a line to `manifest.jsonl`: `url`, `path` (under `raw/`), `status`, `bytes`, `sha256`, `etag` (this API sends none), `fetched` (UTC). `build.py` takes each capture's `fetched` from its last 200 line.

Run from `chabadorg/`: `python3 -I scripts/fetch.py`, then `python3 -I scripts/build.py`.

## R1 `categories.json` and `books.json`: the library index

- **Request:** `GET …/categories?id=5477787`, then `GET …/books`.
- **Expected at capture:** 5 categories (996 bytes); **66 books** (24,538 bytes). `books?cat=` ignores `cat`, so `books` is the whole list.

## R2 `nav/<book_aid>.json`: the table of contents of one book

- **Request:** `GET …/book-navigation/<book_aid>` for the 11 books in `scripts/fetch.py` `BOOKS`. Every id was checked against `books.json` before the capture; all 11 are listed there.
- **Expected at capture:**

| book_aid | Book | Bytes | Nodes (incl. the book) | Leaves |
|---|---|---|---|---|
| 3139962 | Sefer Hamaamarim Melukat | 80,542 | 231 | 218 |
| 2988329 | Toras Menachem – Hisvaaduyos | 1,368,160 | 3,373 | 3,335 |
| 5899302 | Torah Ohr | 48,830 | 186 | 154 |
| 5899303 | Likkutei Torah | 78,454 | 313 | 274 |
| 6484400 | Likkutei Sichot | 350,106 | 1,302 | 1,262 |
| 5742 | Hayom Yom | 141,486 | 400 | 385 |
| 5878334 | Derech Mitzvosecha | 21,483 | 76 | 75 |
| 3819651 | Tanya Hashalem | 11,830 | 58 | 57 |
| 3797971 | Lessons in Sefer HaMaamarim | 24,903 | 61 | 55 |
| 6969418 | Lessons in Sefer HaMaamarim – Festivals | 50,245 | 129 | 116 |
| 531523 | Lessons in Sefer HaMaamarim – Wedding Discourses | 2,176 | 5 | 4 |

## R3 `content/<aid>.json`: five Melukat maamarim (text; never committed)

- **Request:** `GET …/book-content/<aid>` for the first maamar leaf of each of the first five months of Melukat (תשרי … שבט): 3140357, 3140393, 3140409, 3140437, 3140447. Fetched only to compare their date line with chabadlibrary.org's heading (see `../docs/capture.md`). 21–45 KB each.

## Quirks

- An unknown route returns an empty 404; a known route with a missing id returns `application/problem+json`.
- Hebrew-only books have no `native-*` keys. Derech Mitzvosecha and Tanya Hashalem carry their **English** name in `hebrew-title` at the book level.
- Leaves have no `children` key, or `children: []`, or `book-depths: []`.
- Article ids are not in book order: walk `children` in the order given (`ord` in the data).
- The book node's `parent-id` is a category (5477787 or 5477788), not a node.
- `books.json` `volumes` is the number of top-level children for most books, but Hayom Yom says 1 and has 16.
- A Melukat text's date line is `<p class="title"><b>…</b></p>` with a `<co:footnote>` inside it.
