# raw/: how to recapture

Raw captures are **not committed**. This folder holds only these recapture rules and [`SHA256SUMS`](SHA256SUMS). Everything else under `raw/` is gitignored (root `.gitignore`: `/*/raw/*`): it is the working directory `scripts/fetch_toc.py` writes to and `scripts/build.py` reads from. A fresh clone has no captures, so recapture before rebuilding. The PDFs are third-party content: parse them as data, never execute anything in them.

## Permission and scope

- **Terms of Use.** hebrewbooks.org's Terms of Use (19 Nov 2025) forbid scripts or crawlers that scrape or copy Works (§4b), building a database of Works (§2c) and deep-linking without written consent (§4i); see [../../unified/docs/hebrewbooks.md](../../unified/docs/hebrewbooks.md#licensing-and-robots). A request for permission (email to the site) is **pending**.
- **What the owner approved.** On 2026-12-11 the repository owner read the Terms and approved this one small capture while the request is pending: only the מפתח (table-of-contents) pages of the Kehot editions of Hemshech Samach-Vav (id 58811) and Hemshech Ayin-Beis (58807, 58808, 58809), plus at most one reference page per volume to measure the printed-page offset; at most ~40 requests, at least 3 s apart, a generic user agent, no personal information. **Don't widen it** (more volumes, more pages, the book pages on `hebrewbooks.org`, the full PDFs) until the site has agreed in writing; record that permission (date, who, scope) here.
- **What was taken.** 18 single-page PDFs in 18 requests on 2026-12-11, 01:06–01:09 UTC: the 9 מפתח pages, 7 anchor pages, and 2 discovery probes that turned out to be a foreword (58807 p. 5) and a text page (58807 p. 10). No other host or page was requested.

## `toc/<id>_<n>.pdf`: מפתח and anchor pages

- **Fetch:** `python3 -I hebrewbooks/scripts/fetch_toc.py` fetches every page listed in `data/volumes.json` (`toc_pages` and `anchors[].pdf_page`) that is not already in `raw/toc/`, and appends one line per request to `raw/fetch.log` (UTC time, status, bytes, content type, URL). `--probe <id> <n>` fetches one page (how the מפתח pages were found); `--dry-run` lists what it would fetch. Stdlib only.
- **Request:** `GET https://beta.hebrewbooks.org/pagefeed/hebrewbooks_org_<id>_<n>.pdf`, `n` the PDF page (1-based, as in the viewer's `pgnum`). This host answers plain HTTP clients directly (no Cloudflare challenge, unlike `www.hebrewbooks.org`). No cookies.
- **User agent:** a generic desktop browser string (`Mozilla/5.0 (X11; Linux x86_64) … Chrome/124.0 Safari/537.36`); nothing identifying.
- **Rate:** one request at a time, 3.5 s apart; the script refuses a run of more than 40 requests and stops on any HTTP error or a body that is not a PDF.
- **Pages (16 listed in `volumes.json`, plus the 2 probes):**

  | id | volume | מפתח PDF pages | rows | anchor PDF pages (printed) | offset |
  |---|---|---|---|---|---|
  | 58811 | ספר המאמרים תרס"ו (Samach-Vav, 973 pp.) | 5, 6, 7 | 61 (א–סא) | 569 (תקסא) | +8 |
  | 58807 | בשעה שהקדימו תער"ב ח"א | 7, 8 | 31 (א–לא) | 9 (א), 303 (רצה) | +8 |
  | 58808 | ח"ב | 5, 6 | 25 (לב–נו) | 7 (שלג), 198 (תקכד) | −326 |
  | 58809 | ח"ג | 5, 6 | 37 (נז–צג) | 7 (תרלה), 386 (א׳יד) | −628 |

  Probes: 58807 p. 5 (foreword of the first edition, 5737) and p. 10 (printed ב).
- **Expected:** 18–60 KB a page. Each PDF's metadata `Title` is the book title plus `ID# <id> page <n>`. `pdffonts` lists FrankRuehl and Times **not embedded**: the pages are scans with HebrewBooks' OCR text layer, not born-digital text (the survey in `unified/docs/hebrewbooks.md` took them for born-digital).
- **Quirks of the text layer** (handled in `scripts/tocparse.py` and `scripts/build.py`; see [../docs/hemshech-toc.md](../docs/hemshech-toc.md#method)):
  - `pdftotext -layout` scrambles the columns (bidi runs, the row number sometimes at the start of the text, page and occasion glued together). The parser uses `pdftotext -bbox` word boxes instead: each word's letters come in visual order (reversed) with brackets left as they are, so a word is reversed and `()[]` swapped back.
  - Unicode bidi marks (U+202A–U+202E) around runs: stripped.
  - A wrapped entry has its occasion and page on its last line; the next row starts with a number, or (where the OCR lost the number) on the line after a line that had a page.
  - OCR misreadings: `כו׳` read as `כר` and `וגו׳` as `וגר` (fixed by rule); `ס` and `פ` read as final `ם` (`ע״ם`, `א״ם`, `דחה״ם`, page `רם` for `רפ`); `ה`/`ח`, `ב`/`כ`, `ך`/`ד`, `ו`/`ר`, `ז`/`ן` confused; two row numbers lost; a year heading `תער״ג` read as `חער״ג`. Fixed by hand (`data/toc_corrections.json`, 71 fields).
  - Footnotes (smaller type, 8–9.5 pt) end the table; a folio number alone on a line is skipped.
- **SHA256SUMS:** the PDFs embed the time they were served (`CreationDate`), so a recapture will not match byte for byte. Compare the text instead: column 2 of `SHA256SUMS` is `pdftotext -bbox <file> - | grep -v Date | sha256sum` (the text layer and word boxes without the `CreationDate` and `ModDate` lines), or simply rebuild and check that `python3 -I hebrewbooks/scripts/build.py --check` prints `up to date`.
