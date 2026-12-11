# chabad.org Torah Texts as a metadata source

Assessed 2026-12-11 from `https://www.chabad.org/torah-texts/?cat=5477787` ("Chassidic Texts"). About 32 requests in all, one at a time with at least 5 s between them; the captures stayed in a scratch folder and nothing was committed. Other agents are assessing chabadlibrary.org (text) and hebrewbooks.org (scans). Where this source complements them is noted below.

## Verdict

**Useful for:**

- **The Rebbe's maamarim in Sefer HaMaamarim Melukat.** It gives a canonical list of 211 maamarim, each with opening words, year and Hebrew month, a stable article id, and the full Hebrew text with footnotes. The first line of each text gives the date or occasion of delivery.
- **Ids and URLs for "read the maamar" links.** Every node in every book (volume, chapter, maamar, letter, sicha) has a numeric `article-id`, and `https://www.chabad.org/<article-id>` is its public page.
- **Sefer structure, with stable ids for each unit.** This covers Torah Ohr and Likkutei Torah (parsha → maamar, with opening words), Likkutei Sichos (39 volumes, 1,262 sichos), Igros Kodesh (30 volumes, 11,522 letters), Toras Menachem Hisvaaduyos (37 years, 3,335 entries, 116 of them maamarim titled by year), Hayom Yom (by day), and several Tanya editions.
- **English titles, and full English text for the translated works.** These are the Lessons in Sefer HaMaamarim series, Lessons in Tanya, Hayom Yom and the Sichos in English books.
- **Full Hebrew text** of the works listed above, for later work matching transcripts to sources.

**Not useful for:**

- **The Rebbe Rashab's hemshechim.** המשך תרס"ו and המשך תער"ב are not among the 66 listed books, and neither is any other Rashab or Rebbe Maharash work. `unified/data/vocab/hemshechim.json` cannot be checked here. That needs chabadlibrary.org or hebrewbooks.org.
- **Volume and page numbers of the printed sefer.** Melukat is arranged by month, not by printed volume, and no node carries a page number. The month does map onto our four volumes, as shown below.
- **Per-year Sefer HaMaamarim** (5711, 5712, …), apart from 5 maamarim in the Lessons series. Toras Menachem covers the maamarim per year only inside the farbrengens.
- **Delivery dates as structured fields.** A date is a text heading inside the maamar's HTML (`<p class="title"><b>בס"ד. יום ב' דראש-השנה ה'תשכ"ג</b>`), so any use of it is a pipeline step that derives it from text (see the field mapping).

**In short:** this is the best structured, id-bearing list we have found for the Rebbe's own works (Melukat, Likkutei Sichos, Igros Kodesh, Toras Menachem) and for Torah Ohr and Likkutei Torah. It is not a source for earlier Rebbeim's maamarim beyond Torah Ohr and Likkutei Torah.

## How the app gets its data

The page is an Angular app behind a Cloudflare managed challenge. Both a plain `curl` and headless Chromium get the "Just a moment..." page (HTTP 403), and so do `/sitemap_en_index.xml` and the app's static files. Getting past the challenge was not attempted. The app's JSON API is **not** behind the challenge, and robots.txt allows it explicitly:

```
User-agent: *
Disallow: /api/
Allow: /api/v2/chabadorg/torahtexts/
Crawl-delay: 5
```

The endpoint names come from code that already calls the API: the owner's `yringler/sie-epub-maker`, which uses `book-navigation` and `book-content`, and a public GitHub script that uses the same two. The two list endpoints were found by testing a few names. The API answers an unknown route with an empty 404, and a known route with a missing id with `application/problem+json` `{"title":"Not Found","status":404}`; that difference is what showed which names exist. All of the following work with a plain GET, with no cookies and no headers beyond a browser User-Agent.

Base URL: `https://www.chabad.org/api/v2/chabadorg/torahtexts`

| Endpoint | Returns |
|---|---|
| `GET /categories?id=5477787` | The 5 top-level categories. `[{article-id, name, short-name, subtitle, sort}]`. The `id` value does not change the answer. |
| `GET /books?cat=5477787` (same as `GET /books`) | All 66 listed books, whatever `cat` is: `[{article-id, name, description, tag, categories:[{article-id, sort}], book-url, photo-url, volumes}]`. `volumes` is the number of top-level children, e.g. Melukat 12 (its months). The client filters by `categories`. |
| `GET /book-navigation/{bookId}` | The whole table of contents in one response, nested: `{article-id, parent-id, native-title?, hebrew-title, hebrew-title-2, native-title-2?, toc-native-title?, toc-hebrew-title, native-subtitle?, hebrew-subtitle?, native-groups-label, hebrew-groups-label, is-group-numeric?, book-depths, children-depth, use-in-header?, children:[same shape]}`. `native-*` (English) is missing for Hebrew-only books. The response size ranges from 11 KB (Chabad.org Tanya) to 2.8 MB (Igros Kodesh). Any book article id works, including books that are not in `/books`: Sefer HaSichos 5701 (`3375856`), for example. A non-book id returns the problem+json 404. |
| `GET /book-content/{articleId}` | The text of one leaf: `{article-id, verses:[{index?, hebrew:{text, number?}, native:{text, number?}, commentators?}], glossary-items, style-sheets, languages:["he"…]}`. The text is HTML. Footnotes are inline `<co:footnote>` elements (namespace `www1.chabadonline.com/alpha1`). A Melukat maamar is a single `verse` (43 KB for יבחר לנו תשכ"ג). |

Public page for any node: `https://www.chabad.org/<article-id>` (the short form that sie-epub-maker resolves), or `https://www.chabad.org/torah-texts/<bookId>/<slug>` for a book (`book-url`). For readers these are ordinary links. The challenge only affects automated clients.

## The category tree

The tree has only one level of categories. A book can sit in more than one category, so the counts per category add up to more than 66.

| id | Category | Books |
|---|---|---|
| 5477786 | Classic Texts | 13 |
| 7628105 | Midrash & Aggadah | 20 |
| 5477789 | Jewish Law | 6 |
| 5477787 | **Chassidic Texts** | 26 |
| 5477788 | **The Rebbe** | 15 |

The 26 Chassidic Texts books: Lessons in Tanya (6237), Chabad.org Tanya (6707382), Tanya Hashalem (3819651), Tzava'at Harivash (145202), Torah Ohr (5899302), Likkutei Torah (5899303), Maamer B'Etzem HaYom HaZeh (5750728), Shaarei Orah (7633788), Flames (63273), Shaar Habitachon (5407154), Derech Mitzvosecha (5878334), Lessons in Derech Mitzvosecha (3101998), Lessons in Heichaltzu (83594), The Soul's Cry (6089286), Online Siddur (1495868), and the Rebbe's books, which are also listed under The Rebbe: Toras Menachem – Hisvaaduyos (2988329), Likkutei Sichot (6484400), Selections from Likkutei Sichos (4970575), **Sefer Hamaamarim Melukat (3139962)**, Lessons in Sefer HaMaamarim (3797971), Lessons in Sefer HaMaamarim – Festivals (6969418), – Wedding Discourses (531523), Sichot Kodesh (7126847), Igrot Kodesh (4643797), On the Essence of Chassidus (4631998), Reshimot on Tanya (2988331). The Rebbe category adds I Will Write It In Their Hearts (2371548), Reshimot (2988330) and Hayom Yom (5742).

Inside a book, the depth is given by `book-depths` and `children-depth`:

| Book | Levels | Top level | Leaves | Leaf title example |
|---|---|---|---|---|
| Sefer Hamaamarim Melukat 3139962 | month → maamar | 12 months (תשרי … אלול) | 218 (211 `מאמר …`, 7 הוספה/רשימה/הערות/סקירה) | `מאמר יבחר לנו את נחלתינו תשכ"ג`, subtitle `קונטרס ראש השנה – תנש"א` |
| Torah Ohr 5899302 | parsha → maamar | 31 | 154 | `השמים כסאי`, `ביאור על הנ"ל` (Hebrew only) |
| Likkutei Torah 5899303 | parsha → maamar | 38, plus additions such as `ויקרא הוספות` | 274 | (Hebrew only) |
| Likkutei Sichot 6484400 | volume → sicha | 39 (חלק א …) | 1,262 | `ויקרא (ב)`, subtitle `לקוטי שיחות - חלק ז` |
| Igrot Kodesh 4643797 | volume → letter | 30 (כרך א …) | 11,522 | `מכתב רא` (letter number only, no recipient or date in the title) |
| Toras Menachem 2988329 | year → entry | 37 (התוועדויות תש"י …) | 3,335 (964 `שיחת…`, 116 `מאמר…`, 150 telegrams, letters …) | `משיחת ש"פ יתרו, מבה"ח אדר, ה'שי"ת`, subtitle `בלתי מוגה` |
| Lessons in Sefer HaMaamarim 3797971 | maamar → section | 5 | 55 | `Basi Legani - 5711` / `באתי לגני תשי"א` → `Chapter 1` / `באתי לגני - אות א` |
| Hayom Yom 5742 | date range → day | 16 | ≈ 380 | `Hayom Yom: Kislev 19` / `יט כסלו` |
| Chabad.org Tanya 6707382 | chapter → part | 13 | 24 | `Chapter 1` / `פרק א` (only the first chapters so far; use 6237 or 3819651 for the whole Tanya) |

## Coverage checks

### Sefer HaMaamarim Melukat against our data

Our data has `work:sefer_hamaamarim_melukat` with 1,277 otzer and 1,302 HM recordings, four volume sections `sec:sefer_hamaamarim_melukat:v1`–`v4` (תשרי-חשון, כסלו-שבט, אדר-סיון, תמוז-אלול), and 542 `piece:rebbe:<year>:<words>` rows, all parented to `rebbe:rebbe` with no work or volume. chabad.org's months fall into our volumes like this:

| Volume | Months on chabad.org | Leaves |
|---|---|---|
| v1 | תשרי 36, חשון 16 | 52 |
| v2 | כסלו 28, טבת 10, שבט 28 | 66 |
| v3 | אדר 12, ניסן 20, אייר 10, סיון 14 | 56 |
| v4 | תמוז 14, מנחם אב 18, אלול 12 | 44 |

The 211 maamarim span 5711–5751: 24 in the 5710s, 48 in the 5720s, 83 in the 5730s, 54 in the 5740s and 2 in the 5750s. Six (opening words, year) pairs occur twice, for example `שובה ישראל תשל"ז` and `פדה בשלום תשמ"א`. Some are a maamar and a second maamar of the same year, so the article id, not the words, is the key.

A test match: the recording `title_stem` against the leaf title, comparing the first two words of the opening (with yud and vav dropped and אלקים/אלוקים merged) and the year.

- Of 2,579 Melukat recordings, **2,092 (81%) match one chabad.org maamar** on words and year: otzer 1,122 of 1,277, HM 970 of 1,302. Another 54 match on words only.
- 131 of the 211 maamarim have at least one matched recording. **103 of them have both otzer and HM recordings**, so they would join the two sources under one id (gap 2 in `sites/docs/source-comparison.md`). 16 have otzer recordings only and 12 HM only.
- Misses are mostly English titles (`1-VeNacha Oluv (5714)`, `Ki Yisholcho (5738)`), which need the HM English label mapping, and opening words that differ (`זאת חוקת - תשכ"ט` is `וידבר … זאת חוקת תשכ"ט` on chabad.org).
- 222 of our 542 `piece:rebbe:*` rows match a Melukat maamar on year and first two words. That would give those pieces a work (Melukat), a volume (from the month) and an id. Pieces that do not match are maamarim outside Melukat, such as `piece:rebbe:5718:חייב_אדם_לבסומי`, or other spellings of the opening words.

The test lives only in the scratch script. A pipeline version needs a test file and a doc, per AGENTS.md.

### Hemshechim

Neither המשך תרס"ו nor המשך תער"ב is in `/books` or in either relevant category, and no Rashab book is listed at all. Unlisted books can still be fetched by id (Sefer HaSichos 5701 is one), but there is no endpoint that lists or searches them, and the sitemap is behind the challenge. `vocab/hemshechim.json` therefore cannot be checked against this source. The per-year Toras Menachem maamarim (116) and Melukat do overlap with the Rebbe's maamarim that the hemshech vocab does not cover.

## Licensing and politeness

- robots.txt allows `/api/v2/chabadorg/torahtexts/` and asks for `Crawl-delay: 5`. All other `/api/` paths are disallowed. The HTML pages are not disallowed, but they are behind Cloudflare's bot challenge, which says automated clients are not wanted there.
- Copyright: the [Copyright Policy](https://www.chabad.org/library/article_cdo/aid/77062/jewish/Copyright-Policy.htm) says content belongs to the author, the publisher (mostly Kehot) and/or Chabad.org. Sharing requires credit and a link back. Republishing on a website or in print requires asking Chabad.org first. The Hebrew version adds that the text must not be changed. A third-party script that uses the API reports HTTP 429 at about 25 requests per second.
- What this allows: committing **metadata** (ids, titles, the tree, months, years) with attribution and links is reasonable. **Full text** may be fetched for local matching, but must not be committed or republished. Keep it in a gitignored work folder, like every other raw capture.

## Proposed recapture rule

This section is written in the style of the repo's `*/raw/README.md` files, for a future fetch script. It would go in the `raw/README.md` of whichever project takes it on.

### `chabadorg/books.json` and `chabadorg/categories.json`: the library index

- **Fetch:** `python3 -I scripts/fetch_chabadorg.py index` (not written yet).
- **Request:** `GET https://www.chabad.org/api/v2/chabadorg/torahtexts/categories?id=5477787` and `GET …/books`. No cookies, browser User-Agent.
- **Expected at assessment (2026-12-11):** 5 categories; 66 books (24,538 bytes), 26 in Chassidic Texts and 15 in The Rebbe.

### `chabadorg/nav/<bookId>.json`: the table of contents of one book

- **Request:** `GET …/book-navigation/<bookId>`, one request per book. The book ids to fetch are listed explicitly in the script, starting with 3139962, 5899302, 5899303, 6484400, 4643797, 2988329, 3797971, 6969418, 531523, 5742, 6237 and 3819651.
- **Expected:** Melukat 80,542 bytes, 12 months, 218 leaves; Torah Ohr 48,830 bytes, 154 leaves; Likkutei Torah 78,454 bytes, 274 leaves; Likkutei Sichot 350,106 bytes, 1,262 leaves; Igros Kodesh 2,758,404 bytes, 11,522 leaves; Toras Menachem 1,368,160 bytes, 3,335 leaves.

### `chabadorg/content/<articleId>.json` (optional, work folder only): the text of one leaf

- **Request:** `GET …/book-content/<articleId>`. For Melukat that is 218 requests, about 20 minutes at the given rate. Fetch other books only when a matching step needs them.

### Rules for all three

- **Rate:** one request at a time, **at least 5 s apart** (the robots `Crawl-delay`). On a 429, 403 or 5xx response, or a Cloudflare HTML page, back off with `netguard.py` (30 s … 480 s, then abort).
- **Quirks:**
  - An unknown route returns an empty 404. A known route with a missing id returns `application/problem+json`.
  - `books?cat=` ignores `cat`.
  - Hebrew-only books have no `native-*` keys.
  - Igros Kodesh nodes carry `is-group-numeric`.
  - Footnotes are `<co:footnote>` elements inside the text HTML.
  - Melukat titles are `מאמר <opening words> <year>` with no ד"ה marker. A few leaves are not maamarim (`הוספה`, `רשימה`, `הערות`, `סקירה`, `רשימת`).
  - Article ids are not in book order: walk `children` in the order given.
- **Untrusted:** everything here is third-party HTML and text. Parse it as data and never execute it.

## Which of our fields each source field would fill

| chabad.org field | Our field | `*_method` we would record |
|---|---|---|
| Melukat leaf `article-id` | new `chabadorg_aid` on `piece:rebbe:*` subjects | `chabadorg_aid_method` = `title_words_year` (first two words of the opening, loosely spelled, plus the year) |
| Melukat month node (`parent-id` → month title) | the piece's parent volume `sec:sefer_hamaamarim_melukat:v1–v4`, and the work | `section_method` = `chabadorg_month` (month → volume, using the table above) |
| leaf `hebrew-title` (`מאמר <words> <year>`) | `label_he`, `aliases`, `label_year` of the piece | `label_method` = `chabadorg_title` |
| `hebrew-subtitle` (`קונטרס ראש השנה – תנש"א`) | new `first_printed` on the piece | `first_printed_method` = `chabadorg_subtitle` |
| date heading in `book-content` (`<p class="title"><b>…`) | new `delivered_he` (date or occasion), plus `cal` and `year` on the piece | `delivered_method` = `chabadorg_text_heading` (derived from text: needs a script, tests and a doc) |
| recording ↔ maamar match | `piece_sid` on recordings | `piece_method` = `chabadorg_title` (a new value next to `dibur_year`, `hm_label` …) |
| Torah Ohr and Likkutei Torah parsha → maamar leaves | `sec:torah_or:*` and `sec:likkutei_torah:*`, `piece:torah_or:*` | `piece_method` = `chabadorg_toc` |
| Likkutei Sichos volume and sicha leaves, Igros Kodesh volume and letter numbers, Hayom Yom days | sections under those works, `short_he`, `n` | `short_method` = `chabadorg_toc` |
| `native-title` (English) | `label_en`, `short_en` | `label_en_method` = `chabadorg_native_title` |
| `https://www.chabad.org/<article-id>` | a new "read" link on class and piece pages | n/a (built from `chabadorg_aid`) |
| `book-content` text | none committed; local transcript matching only | n/a |

## How this complements the other sources

- **chabadlibrary.org:** has the whole Chabad library, including the Rashab hemshechim and the per-year Sefer HaMaamarim. Use it for those. chabad.org adds English titles and translations, public reader-facing URLs, and the Melukat arrangement by month.
- **hebrewbooks.org:** has the printed scans, and with them the volume and page numbers that chabad.org lacks. Use chabad.org's ids and titles as the keys, and hebrewbooks.org for the page citations.
