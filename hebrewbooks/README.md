# hebrewbooks: the Kehot מפתח of Hemshech Samach-Vav and Ayin-Beis

This project holds one small capture from hebrewbooks.org: the table-of-contents (מפתח) pages of the Kehot editions of **Hemshech Samach-Vav** (ספר המאמרים תרס"ו, HebrewBooks id 58811) and **Hemshech Ayin-Beis** (בשעה שהקדימו תער"ב ח"א–ח"ג, ids 58807, 58808, 58809), turned into one row per maamar with its number, opening words, summary, occasion, year, printed page and PDF page, and compared with our hand-made maamar order in `unified/data/vocab/hemshechim.json`.

**Permission.** The site's Terms of Use forbid scripted copying and deep links without written consent ([survey](../unified/docs/hebrewbooks.md#licensing-and-robots)). A permission request is pending. On 2026-12-11 the owner approved this capture only: 18 single-page PDFs in 18 requests, 3.5 s apart. Don't widen it, and don't publish deep links built from `pdf_page`, until the site agrees (details in [raw/README.md](raw/README.md)).

**Start here.** `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| **Findings**: what the מפתח lists, and how it differs from `vocab/hemshechim.json` (Samach-Vav: 19 maamarim missing from ours, 6 occasions and 6 places that differ, 2 merged entries; Ayin-Beis: 8 missing in 5672–5673, 4 of ours not in the hemshech) | [docs/hemshech-toc.md](docs/hemshech-toc.md) |
| **One row per maamar** of the מפתח (154: Samach-Vav 61, Ayin-Beis 93 through Vayeshev 5675) | `data/hemshech_toc.json` |
| Column definitions; the inputs `volumes.json` (pages, offsets, anchors, footnotes), `toc_corrections.json` (71 hand corrections of the OCR), `vocab_crosswalk.json` (our entries → מפתח rows) | [data/README.md](data/README.md) |
| How to recapture (URLs, pages, rate, expected sizes, OCR quirks, the permission note) | [raw/README.md](raw/README.md), `raw/SHA256SUMS` |

## Scripts

All Python 3 stdlib; `build.py` also needs poppler's `pdftotext` (`apt-get install poppler-utils`). Run from the repository root.

| Script | Does |
|---|---|
| `scripts/fetch_toc.py` | fetches the pages listed in `data/volumes.json` into the gitignored `raw/toc/`, 3.5 s apart, at most 40 a run; logs each request to `raw/fetch.log` |
| `scripts/tocparse.py` | parses one מפתח page from `pdftotext -bbox` word boxes into rows (columns by position); Hebrew numerals |
| `scripts/build.py` | parses every מפתח page, normalises, applies and verifies `toc_corrections.json`, checks numbering, pages, sections and offsets, writes `data/hemshech_toc.json` (`--check`: compare only) |
| `scripts/compare.py` | checks `data/vocab_crosswalk.json` against both lists and prints the comparison counts |
| `scripts/test_tocparse.py` | tests of the parser and normalisations: `python3 -I hebrewbooks/scripts/test_tocparse.py` |
