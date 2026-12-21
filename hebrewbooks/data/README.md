# data/

Small JSON files (UTF-8, Hebrew unescaped, no BOM). `hemshech_toc.json` is built; the other three are hand-made inputs, and `sync_state.json` (hand) records the capture.

| File | Made by | What |
|---|---|---|
| `hemshech_toc.json` | `scripts/build.py` | one row per maamar in the Kehot מפתח (table of contents) of each volume: 154 rows (Samach-Vav 61, Ayin-Beis 93). About 90 KB, one row per line |
| `volumes.json` | hand | the four HebrewBooks volumes: which PDF pages hold the מפתח, the printed-page offset and the anchor pages that measured it, the year in force at the top of the מפתח, the מפתח's footnotes |
| `toc_corrections.json` | hand | 71 corrections of OCR misreadings, each checked against an image of the printed page; applied and verified by `build.py` |
| `vocab_crosswalk.json` | hand | each entry of `unified/data/vocab/hemshechim.json` → its מפתח row(s), with a match and an occasion verdict; checked and counted by `scripts/compare.py` |
| `sync_state.json` | hand | the scrape point: when the מפתח pages were captured, and why there is nothing to resync |

Do not edit `hemshech_toc.json` by hand. To fix a row, add or change an entry in `toc_corrections.json` and run `python3 -I hebrewbooks/scripts/build.py` (it needs the captures in `raw/`; see [../raw/README.md](../raw/README.md)).

## `hemshech_toc.json`

`{"about": …, "rows": [ … ]}`. Rows are in volume order, then in מפתח order. Every row has every column; a missing value is `null`.

| Column | Type | Meaning |
|---|---|---|
| `hemshech` | text | `samach-vav` or `ayin-beis`: the `key` of the hemshech in `unified/data/vocab/hemshechim.json` |
| `book_id` | int | HebrewBooks id of the volume: 58811 (ספר המאמרים תרס"ו), 58807 / 58808 / 58809 (בשעה שהקדימו תער"ב ח"א–ח"ג) |
| `volume` | int | חלק of the hemshech in this edition: 1 for 58811 (one volume); 1, 2, 3 for Ayin-Beis |
| `no` | int | number of the maamar in the מפתח. Ayin-Beis numbers run on across the three volumes (vol. 2 starts at 32, vol. 3 at 57) |
| `no_he` | text | the same number as a Hebrew numeral, as printed (`יא`, `טו`) |
| `dibur` | text | the opening words (דבור המתחיל) as printed, up to the first `כו׳`. Abbreviations are kept (`יו״ט של ר״ה`, `בששה״ק`). For two rows the opening words include a `כו׳` (Samach-Vav כז `כי תבואו כו׳ ושבתה`) or have none (סא `השלמת הדרוש`), set by hand |
| `summary` | text | the one-line description printed after `כו׳` (column `תוכן התחלת המאמר`), without the closing dash and without the Ayin-Beis section range |
| `said` | text | `זמן אמירתו` as printed: the weekly parsha (often abbreviated: `תו״מ`, `אחו״ק`, `מטו״מ`, `נצו״י`), a holiday (`ליל ב׳ דר״ה`, `שמע״צ`, `ליל ב׳ דחה״ס`), or both (`כ׳ כסלו, וישב`). `null` for Samach-Vav סא, which was not said |
| `year` | int | Hebrew year of the maamar, 5666 … 5675 |
| `year_he` | text | that year as printed in the מפתח's heading (Kehot spells 5674 `תרד״ע` and 5675 `העת״ר`) |
| `year_method` | text | where `year` comes from: `toc_heading` (under a year heading on the מפתח page); `book_title` (58811 rows before the first heading: the volume is ספר המאמרים תרס"ו); `foreword` (58807 rows before the first heading: the foreword says the hemshech starts on Shavuos 5672); `carried_from_previous_volume` (58808 and 58809 rows before their first heading continue the last heading of the previous volume's מפתח) |
| `sections` | text | Ayin-Beis (`null` for Samach-Vav, whose מפתח has no sections): the range of the hemshech's running section numbers (סעיפים) the maamar covers, as printed (`א־ד`, `קנח־קסא`; `דש` is how Kehot writes 304) |
| `section_first`, `section_last` | int | Ayin-Beis (else `null`): that range as numbers. The build checks that each range starts one after the previous one ended |
| `page_printed` | text | `עמוד`: printed page where the maamar starts, a Hebrew numeral as printed (`קכה`; after 999 `א׳ב` = 1002) |
| `page_printed_n` | int | the same as a number. Pages run on across the Ayin-Beis volumes (vol. 2 starts at שלג = 333) |
| `pdf_page` | int | PDF page of the HebrewBooks upload where the maamar starts = `page_printed_n` + the volume's `offset` in `volumes.json` (58811 +8, 58807 +8, 58808 −326, 58809 −628). The viewer URL is `https://hebrewbooks.org/pdfpager.aspx?req=<book_id>&pgnum=<pdf_page>` (deep links need the site's consent, see [../README.md](../README.md)) |
| `pdf_page_method` | text | `offset_measured`: printed page + an offset read off anchor pages (`volumes.json` `anchors`): each anchor's running page number and opening maamar agree with its row. One offset per volume, so a plate or blank inserted mid-volume would shift the rows after it. For 58807–58809 an anchor at the first text page and one deep in the volume agree; 58811 has one anchor (PDF 569 = printed תקסא), so its rows before and after that page rest on it alone |
| `toc_pdf_page` | int | the PDF page of the מפתח this row is printed on |
| `source_url` | text | that page as a single-page PDF: `https://beta.hebrewbooks.org/pagefeed/hebrewbooks_org_<book_id>_<toc_pdf_page>.pdf` |
| `text_method` | text | `ocr_text_layer`: the text is HebrewBooks' OCR layer of the scanned page, read by position (`scripts/tocparse.py`) and normalised by the generic rules in `build.py` (`כר` → `כו׳`, `וגר` → `וגו׳`, ASCII quotes → `׳ ״`); `ocr_text_layer+visual_fix`: the same, plus at least one field corrected by hand from the page image (`toc_corrections.json`). Every row was compared by eye with the page image, so `ocr_text_layer` means "checked, nothing to fix", not "unchecked" |
| `fixed_fields` | list | which fields `toc_corrections.json` changed for this row (`no`, `dibur`, `summary`, `said`, `sections`, `page_printed`) |
| `note` | text | the מפתח's footnote for this row, where its opening words carry a `*` (Samach-Vav א and סא); else `null`. Footnotes on a range of rows are in `volumes.json` `notes` |

## `volumes.json`

`{"about", "volumes": [ … ]}`, one object per volume: `book_id`, `hemshech`, `volume`, `title_he` (HebrewBooks' title), `edition`, `toc_pages` (PDF pages of the מפתח), `year_at_start` (`he`, `year`, `method`: the year in force before the first heading), `offset` (PDF page − printed page), `anchors` (`pdf_page`, `printed`, `seen`: what on that page fixed the offset), `notes` (the מפתח's footnotes, transcribed from the page image: `page`, `attached_to`, `text`), and for 58811 `trailer` (the unnumbered closing line `[קיצור ורישומי דברים לסיום ההמשך]` on page תשכא, not a maamar and not a row).

## `toc_corrections.json`

`{"about", "checked", "corrections": [ … ]}`. One object per corrected field: `book_id`; `key` (the row's `no_he`, or for `field: heading` the OCR text of the year heading); `field` (`no`, `dibur`, `summary`, `said`, `sections`, `page_printed`, `heading`); `ocr` (what the parser produced after the generic normalisations); `value` (the printed text). The build fails if a correction's `ocr` no longer matches, or if a correction is unused.

## `vocab_crosswalk.json`

`{"about", "columns", "rows": [ … ]}`, one row per maamar entry of `hemshechim.json` (85): `hemshech`, `key`, `toc_no` (list of matching `no`), `match` (`same`, `split`, `probable`, `none`), `when` (`same`, `settled`, `filled`, `differs`, `n/a`), `comment`. The column definitions are in the file. Findings: [../docs/hemshech-toc.md](../docs/hemshech-toc.md).

## `sync_state.json`

When this source was last captured, in the form every source project shares ([INGESTING.md §7](../../INGESTING.md#scrape-points-by-source)). Written by hand from `raw/README.md`. The capture is the 18 requests the owner approved; a printed table of contents does not change, so there is nothing to resync. After a recapture, add an entry with `shards.record_capture`, which keeps the other keys and recomputes `last_capture`:

```sh
python3 -I -c "import sys; sys.path.insert(0, 'otzer/scripts'); import shards; shards.record_capture('hebrewbooks/data/sync_state.json', {'captured': '2027-06-01T12:00:00Z', 'kind': 'full', 'what': '...', 'source': '...'})"
```

| Key | Meaning |
|---|---|
| `project`, `site` | this project and the source it captures |
| `last_capture` | UTC time (ISO 8601) of the newest `full` or `update` capture, or its day where only the day is known: the archive's copy of this source is complete up to about then. Read across every source project's `data/sync_state.json`, it answers "until when could the archive hold a copy of something?" |
| `resync` | how to bring this source up to date, and what it costs |
| `written_by` | what writes the file |
| `captures` | one entry per capture, oldest first: `captured` (when; the day where only the day is known), `kind` (`full`: the whole catalog; `update`: an incremental pass against the committed data; `partial`: some fields or some items, which does not move `last_capture`), `what`, `source` (where the time comes from) |
