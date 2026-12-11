# raw/: how to recapture

Raw captures are **not committed**. This folder holds only these recapture rules and [`SHA256SUMS`](SHA256SUMS). Everything else under `raw/` is gitignored (root `.gitignore`: `/*/raw/*`): it is the working directory `scripts/fetch.py` writes to and `scripts/build.py` reads from. A fresh clone has no captures, so recapture before rebuilding.

**Untrusted content.** The answers are JSON with HTML and the site's own markers inside (`<h3>`, `[cup]…[/cup]`, `[ftnref_N_M]`). Parse them as data; never render or execute them.

**Copyright.** The library's home page says "(c) כל הזכויות שמורות Library Of Agudas Chassidei Chabad – Ohel Yosef Yitzchak Lubavitch". Most texts are Kehot editions. Only **metadata** is committed in `../data/` (ids, headings, order, page labels, and at most six opening words per maamar), with links back. The first pages captured in `pages/` hold full text and stay here. The owner approved this metadata capture on 2026-12-11. Ask `library@chabad.org` before any full-text capture.

The capture was made on 2026-12-11: 664 in-scope requests (C3 included; plus 162 out-of-scope ones made by a wrong descent rule and discarded), all HTTP 200. See [`../docs/capture.md`](../docs/capture.md).

## General rules

- Host `https://chabadlibrary.org/books/api/`; the only endpoint used is `main?path=<id>`. No robots.txt (404).
- GET only, no cookies, a generic browser User-Agent (`Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36`). Nothing identifying the owner goes in a request.
- The server answers **brotli** whatever `Accept-Encoding` says, and Python's standard library cannot decode it, so `fetch.py` runs `curl --compressed` for each request.
- **Rate:** one request at a time, **2.5 s apart**. The server is IIS on shared hosting.
- **Backoff:** on HTTP 429, 403, 5xx or a non-JSON 200, and after 3 network errors in a row, wait 30 s, 60 s, 120 s, 240 s, 480 s; abort on the sixth.
- **Resumable:** a capture that exists and parses (has `content` or `sections`) is never fetched again. Delete one to refresh it.
- Every request appends a line to `manifest.jsonl`: `url`, `path` (under `raw/`), `status`, `bytes` (decoded), `sha256`, `etag` (weak ETags such as `W/"451-kwN2…"`), `fetched` (UTC). `build.py` takes each capture's `fetched` from its last 200 line.

Run from `chabadlibrary/`: `python3 -I scripts/fetch.py tree`, then `python3 -I scripts/fetch.py openings` (or `all`), then `python3 -I scripts/build.py`.

## Answer shapes

- `path=` (empty): `{sections: {type: "full", data: [{id, heading, parent_id}]}}`, 84 nodes: 11 shelves (`parent_id` 0) and 73 books.
- `path=<id>`: `{content: {tree, type, data}, sections}`. `tree` is the breadcrumb list `[{id, heading}]`, root first. `type` is `children` (`data` = `[{id, heading, left?: {id, heading}}]`, `left` = the child's first leaf, usually its first page), `page` (`data` = `{text, haoros}`) or `childrenPages` (the text of a whole entry).

## C1 `tree/<id>.json` (and `tree/root.json`): the book trees, down to the entry lists

`python3 -I scripts/fetch.py tree`. Fetches the root, then (110 requests in all):

| Book | id | Fetched | Requests | Expected at capture |
|---|---|---|---|---|
| המשך תער"ב (Ayin-Beis) | 3600000000 | book + its 3 parts | 4 | parts of 73, 67, 1 entries = 141 |
| מאמרים מלוקטים (Melukat) | 1500000000 | book + 4 parts | 5 | 52, 57, 61, 44 = 214 entries |
| תורת מנחם | 1400000000 | book + its 73 volumes | 74 | 73 volumes (5710–5733), 2,300 entries |
| ספר המאמרים (Rayatz) | 2700000000 | book, and only the children headed `<h1>`/`<h2>` (years) | 5 | תרפ"ט 25; תרצ"ב-תרצ"ג → תרצ"ב 39, תרצ"ג 11 |
| תורת שמואל | 2000000000 | book + 14 volumes | 15 | 14 volumes by year |
| מאמרי אדה"ז | 2100000000 | book + 4 volumes | 5 | 4 volumes |
| קונטרס ומעין | 4400000000 | book | 1 | 29 maamarim |

Entries (maamarim, sichos, chapters) are listed in their parent's answer and are **not** fetched themselves; a Melukat entry would return the whole maamar (`childrenPages`, about 40 KB).

## C2 `pages/<left id>.json`: the first page of selected maamarim (text; never committed)

`python3 -I scripts/fetch.py openings`, after C1. Fetches `path=<left.id>` for:

- **Ayin-Beis:** every entry of the three parts: **141** pages.
- **Toras Menachem:** the entries classified `maamar` (see `../data/README.md`, `genre`) in the years our English recording titles need, whole years only, at most **200** pages. The years come from `unified/data/recordings`: titles with an English opening followed by `(57xx)` with a year ≤ 5733 (the last Toras Menachem year on the site), e.g. `1-VeNacha Oluv (5714)`. Years are taken in order of how many such recordings they have, and a year that would take the total past 200 is skipped. At capture: 29 (opening, year) pairs in 11 years; opened 5714, 5715, 5716, 5718, 5724, 5726 (**199** pages); deferred 5713, 5725, 5729, 5731, 5732. The genre rule was refined after the capture (`משיחות`, numbered sections, a kind word inside the maamar block), so a fresh run selects 195 of those 199 entries for the same six years; the other 4 are now `sicha`/`other` and keep their captured page.

Pages are 2–6 KB. 340 requests.

**C2b (2026-12-11, approved):** `python3 -I scripts/fetch.py years 5713 5725 5729 5731 5732` fetches the first pages of every Toras Menachem `maamar` entry of the years given, whole years, with no cap: **259** pages (31, 62, 54, 53, 59), the same URL, rate and backoff as C2. Volumes 51–73 are Word exports (mso comments, a page-number `<h2>` before the heading); `rules.opening_words` strips both.

**C3 (2026-12-11, approved):** `python3 -I scripts/fetch.py melukat` fetches the first page (`left` id) of every entry of the four Melukat parts (1500360001, 1500370001, 1500380001, 1500390001): **214** pages, the same URL, rate (2.5 s) and backoff as C2, all HTTP 200. Expected: 212 openings; the two pages without one are the note `הערות לד"ה באתי לגני, תשי"ג` and the bracketed רשימה of ויקהל 5711. Melukat quirks, handled by `rules.opening_words`: a page may open with `<h3>` headings (date line, `מכ"ק אדמו"ר שליט"א`) and a line `הנחה בלתי מוגה`, both skipped; the first word of the maamar is often bold on its own (`<b>ויאמר</b> גו'`), which is accepted as the opening's first line.

## Not fetched (deferred)

Likkutei Torah and Torah Ohr columns, the first pages of all other Toras Menachem maamarim (the five deferred years were fetched in C2b), the other books' entries, Likkutei Sichos 30–39 pages, Igros Kodesh, any full text.

## Quirks

- Headings carry stray HTML (`<h1>תרצ"ב-תרצ"ג</h1>`), footnote anchors (`[ftnref_572_1]`), `*` note marks and sometimes niqqud (`מַאֲמָר א.`).
- The Rayatz maamarim of 5692–5693 carry no `left`. Kuntres Umaayan entries' `left` is their first chapter (`פֶּרֶק א`), not a page.
- Toras Menachem volumes 1–30 use one id block each, 31–50 two (maamarim in one, everything else in the other), 51–73 the `112000xxxxx` range with no block. See `../docs/capture.md`.
- A Toras Menachem entry's `left` is its first page, which can also hold the end of the previous entry.
- Ids are not documented by the site; treat them as opaque keys that may change on a re-import.
