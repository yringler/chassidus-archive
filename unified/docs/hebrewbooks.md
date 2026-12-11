# HebrewBooks.org as a metadata source

A survey made on 2026-12-11 (about 40 page loads by hand-driven headless Chromium and curl, at least 2 s apart; two single-page PDF samples; no full PDFs). It asks whether hebrewbooks.org can fill the gaps in our maamar ("piece") and work metadata. A separate survey covers chabadlibrary.org (a text site); where the two meet is noted under [Complementing chabadlibrary.org](#complementing-chabadlibraryorg).

> **Update, 2026-12-11.** The owner approved one small capture of the מפתח pages of 58811 and 58807–58809 while the permission request is pending; the result, 154 maamarim compared with `vocab/hemshechim.json`, is in [`hebrewbooks/`](../../hebrewbooks/README.md). It corrects two points below: the 58811 pages are **scans with an OCR text layer** (fonts not embedded; `כו׳` reads as `כר`), not born-digital, and the offset is measured (+8 for 58811). The 22-row check below is superseded by [`hebrewbooks/docs/hemshech-toc.md`](../../hebrewbooks/docs/hemshech-toc.md).

## Verdict

**Useful, but only with permission, and mainly for three things:**

1. **Maamar lists with occasion and page, for the volumes Kehot uploaded as born-digital PDFs.** The 2018 Sefer HaMaamarim תרס"ו (HebrewBooks id 58811) opens with a *מפתח* that lists each maamar with its number, opening words, a one-line summary, when it was said, and its printed page. The PDF has a real text layer, so the list can be extracted as text. Checked against our hand-made `vocab/hemshechim.json`, its first 22 rows confirm 15 of our Samach-Vav maamarim, settle 4 of our `uncertain` occasions, split one entry we merged, correct one order and add 7 maamarim we don't list (details under [Coverage checks](#coverage-checks)). This is the strongest source we have seen for priority 1, at least for the hemshechim.
2. **Bibliographic facts and edition lists** (priority 3). Every book page has title, author (normalised with the Rebbe's title in brackets), place, Gregorian year, page count, and often an OCLC number and a National Library of Israel (ULI) record. Most Chabad works are there in several editions (Sefer HaMaamarim: 97 hits, Likkutei Sichos 1–39 complete, Tanya in 7+ historical editions, Likkutei Torah in 9 entries).
3. **Page anchors** (priority 4). Every page of every book has a stable viewer URL (`pdfpager.aspx?req=<id>&pgnum=<n>`), so a TOC's printed page plus a per-volume offset gives a deep link to where a maamar starts.

**Not useful for:**

- **Sefer structure as data** (priority 2). There is no TOC in HTML. The book page's `תוכן` field is a one-phrase description (`מאמרי חסידות`), not a table of contents. Structure exists only inside the PDFs.
- **Anything at scale without the owners' consent.** The Terms of Use (19 Nov 2025) forbid scripts, robots or crawlers that "scrape the Services or otherwise access or copy any Work" (§4b), creating "any database of Works" (§2c), bypassing access controls such as captchas (§4c; the site sits behind a Cloudflare challenge), and **deep-linking to any page without written consent** (§4i). That last clause covers the "read the sefer" link we'd want on class pages. robots.txt itself only disallows `/download.aspx`.
- **Old scans.** Older uploads (e.g. 31623, the 1991 תרס"ו, 702 pages) are page images. HebrewBooks runs its own OCR for search, but we did not check for a text layer in them and assume none until a sample shows one. Some 2006 uploads are partial: 15714 (`ספר המאמרים עטר"ת`) has 57 pages and eight user reports of missing pages, and five titles carry `(בחלקה)`. The flag is not reliable: 15714 lacks it.
- **The Rebbe's own Sefer HaMaamarim by year.** Only *Melukat* (4 volumes, 25068–25071) and two *Toras Menachem – Sefer HaMaamarim Melukat* volumes turned up; no year volumes (תשי"א…) were found.

**What to do next:** write to the site (the Terms give `info@hebrewbooks.org` as the contact) asking for (a) permission to deep-link book pages and pages from our class pages, and (b) permission, or a metadata export, for the catalog fields and the TOC pages of a fixed list of about 100 Chabad volumes. Until then, treat this survey as the whole of our use. The same bibliographic facts can come legally from the open library records HebrewBooks itself points to (OCLC/WorldCat and the NLI catalog), keyed by the ids on each book page.

## What the site offers

| What | URL pattern | Notes |
|---|---|---|
| Book page | `https://hebrewbooks.org/<id>` | HTML. Fields: `כותר` (Hebrew title), `מחבר` (author, e.g. `שניאורסאהן, שלום דובער בן שמואל (אדמו"ר רש"ב)`), `Title`/`Author` (romanised, often empty), PDF size, `מקום דפוס`/`Pub. Place`, `שנת דפוס` (Hebrew year, often empty), `Pub. Date` (Gregorian year), `Pages דפים` (PDF page count), `OCLC ID`, `ULI Entry` (NLI record id, linked to `primo.nli.org.il`), `Source`, `Catalog Info` (Dewey, e.g. `296.672 -- Hassidism - Habad.`), `תוכן` (short description), and user feedback (missing pages, wrong file). |
| Page viewer | `https://hebrewbooks.org/pdfpager.aspx?req=<id>&pgnum=<n>` | `n` is the PDF page, 1…`Pages`, not the printed page. The page title says `(page n of N)`. |
| One page as PDF | `https://beta.hebrewbooks.org/pagefeed/hebrewbooks_org_<id>_<n>.pdf` | What the viewer embeds. 40–50 KB a page. Served to curl without the challenge. PDF metadata `Title` repeats the book title and `ID# <id> page <n>`. |
| One page as image | `https://beta.hebrewbooks.org/pagepngs/<id>_<n>_<width>_0.png` | Used for hover previews (width 300, 600). |
| Search inside a book (OCR) | `https://hebrewbooks.org/pdfpager.aspx?sits=1&req=<id>&st=<words>` | Returns the first hit page and a `ddlHilites` drop-down that lists every PDF page with a hit. `st=תוכן` in 58811 listed pages 3–7, 29, 47, 252 … (front matter, then running text). The phrase `ביום השמיני עצרת` was "Not found" though the maamar is on the TOC, so phrase search is unreliable (likely niqqud/quote forms or OCR gaps). |
| Full PDF | `https://download.hebrewbooks.org/downloadhandler.ashx?req=<id>` | 49 MB for 58811. Not used. robots.txt disallows `/download.aspx`. |
| Search (title, author) | `POST /home.aspx` (ASP.NET WebForms, `__VIEWSTATE`) | No GET form found. 20 rows a page, further pages by `__doPostBack('ctl00$cpMstr$GridView1','Page$N')`. Row: id, title, author, place, and the Hebrew print year when known. Substring match: author `שניאורסאהן` finds the Rashab, Rayatz and the Rebbe but not the Alter Rebbe (`שניאור זלמן בן ברוך`). |
| Browse a category | `GET /chabad` (also `/chassidus`, letter pages `/aleph` …) | One static page. `/chabad` lists **609** books (290 KB) but only ids 4580–31700: it was last updated around 2011 and misses every later upload (all the 58xxx Kehot volumes). |
| Bulk metadata, sitemap, API | none found | `sitemap.xml` returned the Cloudflare challenge to curl. The mobile apps must use an API, but §4h forbids reverse-engineering it. |

**Access.** `www.hebrewbooks.org` answers plain HTTP clients with a Cloudflare "Just a moment…" page (HTTP 403, 5 KB). Headless Chromium with a normal user agent gets through after 2–4 s. Pages take about 1–3 s. `beta.hebrewbooks.org` (page PDFs and images) and `download.hebrewbooks.org` are served directly.

## Are the TOCs machine-readable?

Only where the PDF has a text layer, and then only after layout work.

- **58811 (Kehot, Brooklyn, 2018, 973 pages)** is a born-digital PDF: `pdffonts` shows embedded-name fonts (FrankRuehl, Times) with Unicode maps, and `pdftotext -layout` gives clean Hebrew. PDF page 3 is the publisher's foreword (it says the volume opens with a *מפתח המאמרים עם תוכן התחלת המאמר*, copied from the Rayatz's list). PDF page 5 is that מפתח: four columns, `דבור המתחיל` (number), `תוכן התחלת המאמר` (opening words + `כו׳` + summary), `זמן אמירתו`, `עמוד` (Hebrew numeral). For example:

  ```
  ‫א‬      ‫ליל ב׳ דר״ה‬     ‫יו״ט* של ר״ה כו׳ תכלית בריאת העולמות ונשמות ‪-‬‬     ‫א‪.‬‬
  ‫יד‬     ‫יום ב׳ דר״ה‬     ‫זה היום כו׳ עליות דג״ע והביטול בין מדרי׳ למדדי׳ ‪-‬‬  ‫ב‪.‬‬
  ```

  Parsing quirks: Unicode bidi marks (U+202A–U+202C) around every run; brackets come out mirrored (`)מהורש״ב(`); a long summary wraps, putting the occasion and page on the next line (entries ד, ו, ז, יב, טז, כב on that page); `כו׳` separates the opening words from the summary, which is what lets a parser keep only the ד"ה.
- **The older Kehot scans** (31xxx, "נ.י.", 1990s) and the 2006 uploads (15xxx–16xxx) were not sampled. They are probably image-only; the in-book OCR search would still find a TOC page, but its text is not exposed to us.
- **Printed page vs PDF page.** The TOC gives printed pages in Hebrew numerals; the viewer counts PDF pages. The offset (front matter) must be measured once per volume, by reading the running page number in the text layer of one page. We did not take a third sample to measure it for 58811.

## Coverage checks

Search hits by title (`כותר`), 2026-12-11. Ids are HebrewBooks ids.

| Query | Hits | Chabad items found |
|---|---|---|
| `ספר המאמרים` | 97 | Rashab 46, Rayatz 41, the Rebbe 8 (Melukat), Maharash 2. Three upload families: 42 in 31xxx (older Kehot printings, "נ.י."), 20 in 588xx (new Kehot editions, "ברוקלין", 2014–2018), 20 in 15xxx–16xxx (2006 uploads, some partial), 15 others |
| Hemshech Samach-Vav | — | 31623 `ספר המאמרים תרס"ו` (1991, 702 pp); **58811** `ספר המאמרים תרס"ו` (2018, 973 pp, text layer); 58847 `ספר המאמרים תרס"ו - תרס"ז` |
| Hemshech Ayin-Beis (`בשעה שהקדימו`) | — | 31687, 31616, 31609 (ח"א–ח"ג, older); 58807, 58808, 58809 (ח"א–ח"ג, Brooklyn); 38858 `ספר המאמרים תרע"ב-תרע"ו` |
| `לקוטי תורה` + author `שניאור זלמן` | 9 | 14963, 16093 (New York); 48131 and by book 49434–49437 (Zhitomir: במדבר, דברים, ויקרא, שיר השירים); 49433 דברים with R' Shmuel Sofer's corrections; 58812 (Brooklyn, תשע"ז) |
| `תורה אור` | 37 | 16069 (New York, תשס"א), 33328 (Lvov); the rest are other works of that name |
| `תניא` | 38 | 19 by the Alter Rebbe: historical editions (Zolkiew 43319, 43884; Shklov 43320; Slavita 24555; Vienna 43723; Vilna 66136; Brooklyn 49432), Mahadura Kamma 16085, per-section volumes with variants 19787–19792, Yiddish 43255–6; plus Mondshine's bibliography of Tanya editions 24552 and commentaries |
| `לקוטי שיחות` | 80 | Volumes 1–39 complete as 14924–14962 (plus a second vol. 5, 15778), mostly uploaded תשס"ו |
| `המשך` + author `שניאורסאהן` | 1 | 57653 (Maharash, וככה תרל"ז). The hemshechim are filed under `ספר המאמרים`, not `המשך` |
| author `אדמו"ר רש"ב` | 69 | |

**The Samach-Vav מפתח against `vocab/hemshechim.json`.** PDF page 5 of 58811 lists maamarim 1–22 (Rosh Hashana to Vayakhel-Pekudei 5666). Our `samach-vav` list has 42 entries for the whole hemshech; its 5666 entries 1–14 cover the same span.

| Kehot no. | ד"ה (Kehot) | זמן אמירתו | עמוד | Ours |
|---|---|---|---|---|
| 1–8 | יו"ט של ר"ה … ויאמר וגו׳ לך | ליל ב׳ דר"ה … לך | א … עח | 1–8, same order and occasions |
| 9 | כי ידעתיו | וירא | צא | **missing** |
| 10, 11 | ואברהם זקן; ויתן לך | חיי שרה; תולדות | קד; קיג | one entry, 9 `ואברהם זקן – ויתן לך` (`uncertain`): Kehot has two maamarim |
| 12 | ויצא יעקב | ויצא | קכה | 10 (`uncertain`): confirmed |
| 13–18 | וישלח יעקב, נר חנוכה, ויגש אליו, יהודה אתה, וילך איש מבית לוי, כי כאשר השמים | וישלח … וארא | קלה–קצד | **missing** (6) |
| 19 | החודש הזה | בא | רה | 13 `פרשת החודש`: Kehot gives Bo and puts it **before** ויולך; we put it after זאת חוקת |
| 20 | ויולך הוי׳ את הים | בשלח | ריח | 11 (`uncertain`): confirmed |
| 21 | זאת חקת | תשא, פ"פ | רל | 12 `פרשת פרה` (`uncertain`): confirmed (Ki Sisa, Parshas Parah) |
| 22 | כי עמך מקור חיים | ויק"פ | רמ | 14 `ניסן` (`uncertain`): Kehot says Vayakhel-Pekudei |

So of 22 rows: 15 match our entries (4 of them `uncertain` and now settled), 7 are missing, 1 of our entries is two maamarim, and 1 is out of order. Our list may leave out maamarim nobody recorded; whether those 7 have recordings among the "other classes" `hemshech.py` prints was not checked. In `subjects/`, 2,350 rows are pieces, but only 17 are `piece:hemshech_samach_vav:` and 10 `piece:hemshech_ayin_beis:`; 212 are `piece:rashab:` and 71 `piece:rayatz:`. A full מפתח for each Sefer HaMaamarim year would give those owners and years a canonical list to match against.

## Fields this would fill

None of these exist yet in `unified/data/`; the names are proposals in the style of the existing `*_method` columns.

| HebrewBooks field | Our field | Method value we'd record |
|---|---|---|
| Book id, `כותר`, `מחבר`, `Pub. Date`, `מקום דפוס`, `Pages` | a new `vocab/editions.json` (or `editions` on `works.json`): `{work, hb_id, title_he, rebbe, place, year, pages, partial}` | `edition_method: hb_catalog` (copied from the book page); `partial: true` from `(בחלקה)` or user reports |
| `OCLC ID`, `ULI Entry` | `editions[].oclc`, `editions[].nli` | `hb_catalog`; better re-read from WorldCat/NLI (`edition_method: nli_record`) |
| מפתח row: number, ד"ה | hemshech entry `he`, order, and new piece `aliases`; `basis` in `hemshechim.json` | `toc_method: hb_textlayer` (born-digital PDF) or `hb_ocr` (scan, if ever allowed); `basis: "Kehot מפתח, HB 58811 no. 9"` |
| מפתח `זמן אמירתו` | hemshech entry `when`; piece `cal`/`parsha` | `when_method: toc` (replaces an inferred `when` and clears `uncertain`) |
| מפתח `עמוד` + per-volume offset | `pieces[].page` (printed) and `pieces[].hb_page` (PDF page) | `page_method: hb_toc_offset` (offset measured from one page's running number) |
| Viewer URL | a link on a class or piece page, built from `hb_id` + `hb_page` | none (derived); needs the site's written consent (§4i) |

A recording would still get its maamar through `piece_method`; this only gives the pieces it matches against a canonical list, an occasion and a page.

## Complementing chabadlibrary.org

HebrewBooks has the printed books: page images, printed page numbers, editions, print years and library ids. A text site has the words, usually split by maamar or sicha. The two fit together: the text site can give the list of maamarim and their opening words where HebrewBooks has only images, and HebrewBooks gives the printed volume, page and edition that a citation ("ספר המאמרים תרס"ו ע׳ רה") and a "read the sefer" link need. Where both list the same volume, matching their ד"ה lists is an independent check on each.

## Licensing and robots

- **robots.txt** (last modified 2012): `User-agent: *` / `Disallow: /download.aspx`. Nothing else.
- **Terms of Use** (`/virtmedia/TermsofUse111925_.html`, updated 19 Nov 2025): personal, educational or scholarly use only (§2); no "database of Works" (§2c); redistribution only of "an insubstantial portion", free, with the license attached (§3); no automated scraping or copying (§4b); no bypassing captchas or limits (§4c); **no deep links without written consent** (§4i); no framing or mirroring (§4k); no reverse engineering (§4h); some Works are there "under license from the copyright owners" (§1). The Kehot editions are copyrighted, and HebrewBooks shows them under such a license.
- What this means for us: bibliographic facts (title, author, year, page count) and a list of maamar titles with pages are facts, not the Work, but collecting them by script still runs into §4b, and the Cloudflare challenge is an access control in the sense of §4c. Ask first.

## Proposed recapture rule (only with written permission)

In the style of `*/raw/README.md`, for a future `hebrewbooks/` project. **Don't run it until the site has agreed in writing**; record the permission (date, who, scope) at the top of that README.

### `raw/book/<id>.html`: one book page per volume

- **Fetch:** `node scripts/pw_books.js --ids <file>` (Playwright, headless Chromium; one page, one tab; waits out the "Just a moment…" page, then 3 s). Ids come from a hand-made `data/volumes.json` (work, volume, HB id), not from crawling: start from the ids under [Coverage checks](#coverage-checks).
- **Request:** `GET https://hebrewbooks.org/<id>`. Normal browser user agent, no cookies kept between runs.
- **Rate:** one request at a time, at least 3 s apart; at most 150 a run. Stop on a 403, 429 or 5xx after the challenge, or a page without `Sefer Detail` in its title.
- **Expected:** 25–30 KB of HTML each. Fields as in the table above.

### `raw/toc/<id>_<n>.pdf`: the מפתח pages of each volume

- **Fetch:** `python3 -I scripts/fetch_toc.py`, reading `data/volumes.json`, where each volume lists its TOC pages (`toc_pages: [5, 6, 7]`) and one anchor page (`anchor_page`, a page whose printed number is known). Find them once by hand in the viewer, or with the in-book search (`pdfpager.aspx?sits=1&req=<id>&st=מפתח`) and its hit list.
- **Request:** `GET https://beta.hebrewbooks.org/pagefeed/hebrewbooks_org_<id>_<n>.pdf` (no challenge on this host).
- **Rate:** 3 s apart; only the listed pages, never a whole book.
- **Expected:** 40–50 KB a page; a born-digital volume gives text with `pdftotext -layout`. If `pdffonts` lists no fonts, the page is an image: mark the volume `toc_method: none` and don't OCR it here.
- **Quirks:** strip U+202A–U+202E; swap mirrored brackets; join wrapped rows (a row with no page number continues on the next line); a printed page in Hebrew numerals becomes a PDF page by the volume's offset, measured from `anchor_page`.

## Captures of this survey

Not committed and not kept: the pages fetched for this survey are in a session scratch folder only. To repeat a check, open the URLs above in a browser.
