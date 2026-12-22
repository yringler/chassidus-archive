# chabadlibrary.org/books: what it can give our metadata

Survey of 2026-12-11. About 60 requests in total (49 to the JSON API, the rest to static pages), at least 2 s apart, with a generic browser User-Agent. Nothing is committed from the site: the captures stayed in a scratch folder outside the repo. Claims are marked **[V]** (seen in a response), **[E]** (estimate) or **[G]** (guess still to check).

## Verdict

**Useful, for the right books.** `https://chabadlibrary.org/books/` ("ספריית ליובאוויטש", run by the Library of Agudas Chassidei Chabad at 770) is an Angular app over a small JSON API that serves the whole book tree and the full text, node by node. It is the best source we have seen for the **canonical order, occasion, year and page of the maamarim in the books it carries**, and the openings (ד"ה) can be read from the first page of each maamar.

- **Good for (need 1, maamarim):** Hemshech Ayin-Beis (all 141 maamarim in order, with occasion, year and first page), the Rebbe's maamarim (Sefer HaMaamarim Melukat, 214 maamarim; Toras Menachem vols 1–73, 5710–5733, where maamarim and sichos are told apart by their id block), the Frierdiker Rebbe's Sefer HaMaamarim for 5689 and 5692–5693 only, Kuntres Umaayan, Toras Shmuel (14 volumes by year), Maamarei Admur HaZaken (4 volumes).
- **Good for (need 2, structure):** Tanya (parts → chapters), Torah Ohr and Likkutei Torah (parsha → page column), Likkutei Sichos vols 30–39 (volume → parsha → sicha → page), Toras Menachem (volume → event).
- **Not good for:** **Hemshech Samach-Vav is not on the site**, nor the Rebbe Rashab's Sefer HaMaamarim by year, nor Likkutei Sichos vols 1–29, nor the Rebbe's Sefer HaMaamarim by year (only Melukat and Toras Menachem up to 5733). Likkutei Torah and Torah Ohr have no maamar nodes: their openings are bold text inside the page text. There are **no lemmas, morphology or name annotations** (need 3): the text is plain HTML with a few markers. The site has **no API for names**; places only appear in headings (`ריגא`, `אָטוואָצק`).
- **Text (need 4):** the full text and the footnotes (haoros) are served, which would let us match transcripts to sources later, but the site says "כל הזכויות שמורות". Use the text to derive metadata (openings, cross-references); don't republish it, and ask the library before any full-text capture (see Licensing).

## What the site is

| URL | What |
|---|---|
| `https://chabadlibrary.org/` | Library home page (windows-1255 HTML): links to the catalog, the books, exhibitions. Footer: "(c) כל הזכויות שמורות Library Of Agudas Chassidei Chabad - Ohel Yosef Yitzchak Lubavitch, 770 Eastern Parkway", contact `library@chabad.org`. |
| `https://chabadlibrary.org/books/` | The text library ("ספרי חב"ד - עם מנוע חיפוש"). An Angular SPA (`main.<hash>.js`, about 270 KB) on IIS + Express. A node's page is `/books/<id>`; search is `/books/search?phrase=…&section_id=…&offset=…`. |
| `https://chabadlibrary.org/catalog/` | A PHP bibliographic catalog of the physical library (title, author, print place, print year, size, notes). Not the same data; of little use to us (author entries are of printed books, e.g. `שניאורסון משיקובסקי, זלדה; פנאי; תשכז; רמת גן`). |

No `robots.txt` (404) and no `sitemap.xml` (404) **[V]**.

### The book tree

Every node is `{id, heading, parent_id}`. The root call returns the top two levels: **11 top-level shelves and 73 books, 84 nodes** **[V]**. Shelves: one per Rebbe from the Baal Shem Tov to the Rebbe, plus `אוצר החסידים` and `מסביב לחסידות` (history, memoirs, exhibitions).

Selected books and their next levels **[V]**:

| Book (id) | Children | Below that |
|---|---|---|
| תניא (3400000000) | 5 parts: ליקוטי אמרים, שער היחוד והאמונה, אגרת התשובה, אגרת הקדש, קונטרס אחרון | `פרק א` … (Likkutei Amarim: 53 chapters); a chapter is a leaf with text |
| תורה אור (3900000000) | 31 parshiyos and additions (`בראשית` … `הוספות מגלת אסתר`), each with `left` = first column (`א,א`) | columns `ח,ג`, `ח,ד` … (leaves) |
| ליקוטי תורה (4000000000) | 41 entries: `פרשה בשלח` … `פרשה וזאת הברכה`, `דרושים לר"ה`, `שיר השירים`, the `הוספות` | columns `כ א` … `כט ד` (Naso: 40) (leaves) |
| המשך תער"ב (3600000000) | `חלק ראשון` (73), `חלק שני` (67), `חלק שלישי` (1) | one node per maamar, heading = the date line, `left` = first page; then pages |
| קונטרס ומעין (4400000000) | 29: `מַאֲמָר א.` … | `פֶּרֶק א` … |
| ספר המאמרים, Rayatz (2700000000) | 2: `תרפ"ט`, `תרצ"ב-תרצ"ג` | 5689: 25 maamarim, headed by their ד"ה (`הוי' יחתו מריביו`, `עלה אלקים`, `בסוכות תשבו` …); 5692: 39 and 5693: 11, headed by date and place (`בס"ד. יום א' דר"ה תרצ"ב, אָטואָצק.`) |
| ספר השיחות, Rayatz (4300000000) | 3 volumes: `תר"פ-תרפ"ז`, `תרפ"ח-תרצ"א`, `תש"ו-ה'שי"ת` | |
| תורת שמואל (2000000000) | 14 volumes by year (`תרכ"ז`, `תרכ"ט`, `תרל"א ח"א` …) | |
| אור התורה (1800000000) | only 5: `במדבר כרך א`–`ד`, `דברים כרך א` | |
| מאמרי אדה"ז (2100000000) | 4: `תקס"ו ח"א`, `תקס"ו ח"ב`, `תקס"ט`, `תקע"ב` | |
| מאמרים מלוקטים (1500000000) | `חלק א`–`ד`: 52, 57, 61, 44 = **214 maamarim**, in calendar order | heading = date line (`בס"ד. יום ב' דראש-השנה ה'תשכ"ג`), `left` = first page; the node itself returns the whole maamar (type `childrenPages`) |
| תורת מנחם (1400000000) | **73 volumes**, `– א – שנת ה'שי"ת` … `עג - שנת תשל"ג - חלק רביעי` | one node per event (maamar, sicha, letter, telegram, reshima), heading = date line, `left` = first page |
| לקוטי שיחות (1300000000) | only vols **30–39** (`כרך ל` … `כרך לט`) | parsha → `שיחה א`, `שיחה ב` … (`left` = first page) → pages |

Headings are mostly "label" text with stray HTML (`<h2>תרפ"ט</h2>`) and footnote markers (`[ftnref_572_1]`). Some are spelled with niqqud (`מַאֲמָר א.`).

### Ids

Ids look like `BBVVVVSSSS`: book number, a 4-digit block, a 4-digit sequence (`3601330004` = Ayin-Beis, block 0133, entry 4; `1301410018` = Likkutei Sichos vol 30, block 0141). Later additions use `112000xxxxx` (`11200009791` = Toras Menachem vol 51). **[V]** In Toras Menachem a volume mixes two blocks: in vol 35 (5723 I) the maamarim are block 0266 (`1402660002` Rosh Hashana, `1402660014` Shabbos Shuva, …) and the sichos, letters and reports block 0267 (`1402670001 בס"ד. שיחת יום ב' דראש השנה`). **[G]** This holds in the other volumes; it would tell a maamar from a sicha without reading the heading. The ids are not documented by the site, so treat them as opaque keys that may change on a re-import.

## How to fetch

All under `https://chabadlibrary.org/books/` (the SPA's `<base href="/books/">`). Plain GET, no cookies, no gate, no key. Responses are JSON, served brotli-compressed (`curl --compressed`), with an ETag **[V]**.

| Endpoint | Returns |
|---|---|
| `api/main?path=` (or `path=/`) | `{sections: {type: "full", data: [84 nodes]}}`, about 6 KB |
| `api/main?path=<id>` | `{content: {tree, type, data}, sections: {type: "limited", data}}`. `tree` = breadcrumbs `[{id, heading}]` root first. `type`: `children` (`data` = `[{id, heading, left?: {id, heading}}]`, `left` = the entry's first leaf, usually its first page), `page` (`data = {text, haoros}`, a leaf), `childrenPages` (`{text, haoros}` for a whole entry, e.g. a Melukat maamar, 40 KB). `sections` = the shelf list for the side menu. |
| `api/search?phrase=<words>&section_id=<id>&offset=<n>` | `{count, results: [{mafteach_id, tree: "book > part > entry > page", text: snippet}]}`, 25 per page. `section_id` must be a non-zero node id (0 gives 0 hits). Single words work (`תרס"ו` in the Rebbe's shelf: 260 hits; `שהקדימו` in the Rashab's: 9) **[V]**; a multi-word phrase gave 0 hits in both tries **[G]** (abbreviations in the text, or the phrase handling; untested further). |
| `api/statistics?phrase=` | Meant to give hit counts per shelf; returned `[]` for every phrase tried, also in the browser **[V]**. |

Text markup **[V]**: `<h2>`/`<h3>` headings (the date line of a maamar), `[cup]word[/cup]` around the first word of a maamar (a drop cap), `<b>` for the ד"ה in Likkutei Torah / Torah Ohr, `<i>`, `[ftnref_N_M]` footnote anchors in `text`, and `[ftn_N_M]) …` footnotes in `haoros` after a `**********` line. A Melukat maamar's footnotes cite its sources and the maamarim it builds on (`[ftn_3_2]) סה"מ ה'תש"ג ס"ע 26 ואילך.`), a ready list of cross-references. No lemmas, roots, part-of-speech or tagged names anywhere.

Sizes: a `children` response 1–8 KB, a page 2–5 KB, a `childrenPages` entry about 40 KB **[V]** (49 responses, 380 KB). **[E]** The whole tree is of the order of 100,000 nodes (about 250 id blocks of a few hundred nodes each, plus the `112000…` range reaching at least 19,489). A full-text crawl at 1 request per 2.5 s would take about 3 days; the metadata crawls below take 1–3 hours.

## Licensing and politeness

- **"(c) כל הזכויות שמורות"** on the library home page **[V]**. Most texts are Kehot editions (copyrighted typesetting, notes and haoros). There is no robots.txt, no terms page and no API documentation: the API is the SPA's own backend, not a published service.
- **[E]** Facts (which maamar is on which page, its date and opening words, the order of the hemshech) are bibliographic metadata and fine to record with attribution. The text and haoros are not ours to republish. Keep any text capture in `raw/` (gitignored), commit only derived fields (openings of a few words, years, page numbers, cross-reference keys), and cite the library.
- Before a full-text capture, write to `library@chabad.org`. The metadata crawls are small enough not to need it, but asking is cheap and the library may have a dump.
- Rate: the server (IIS on shared hosting, `h:\root\home\chabadlibrary-001\…` in its error page) is not built for load. One request at a time, 2.5 s apart.

## Coverage checks against our data

### Hemshech Ayin-Beis vs `vocab/hemshechim.json`

**[V]** The site lists **141 entries** (73 + 67 + 1); our list has **43**, 13 of them marked `uncertain`. The site's order is delivery order with each entry's occasion and year in its heading, and the opening is the first words of the entry's first page. It settles several of our open questions:

| Our entry (`hemshechim.json`) | Our `when` / `uncertain` | Site (entry, heading, first page, opening) |
|---|---|---|
| 1 בשעה שהקדימו | שבועות 5672 | 1, `חה"ש, תער"ב`, p. א, `[cup]בשעה[/cup] שהקדימו ישראל נעשה לנשמע` |
| 2 עוטה אור כשלמה | `שבועות?`, "occasion not in the data" | 2, `ליל ב' דחה"ש, תער"ב`, p. ח, `עוטה אור כשלמה נוטה שמים כיריעה` |
| 3 ויחן שם ישראל | `שבועות?`, "it may be a Yisro maamar of 5673" | 3, `יום ב' דחה"ש, תער"ב`, p. טו, `ויחן שם ישראל נגד ההר`: Shavuos 5672, not Yisro |
| 4 נשא את ראש | נשא 5672 | 4, `ש"פ נשא, וש"פ בהעלותך, תער"ב`, p. יח (said over two Shabbosos) |
| 8 מי מנה עפר יעקב | בלק 5672, by verse | 8, `ש"פ בלק, תער"ב`, p. מז, `מי מנה עפר יעקב ומספר את רובע ישראל` |

The site also dates the maamarim that otzer tags 5672, which is what our `opening_other_year` rows of ויגש, יהודה אתה, ואלה שמות and מצה זו needed: they are of 5675, in part 2 (`ויגש`: entry 19, 3601330095, `ש"פ ויגש, העת"ר`). Corrected 2026-12-22: this said entry 34 and תער"ג, and our list had them under 5673 ([maamarim.md](maamarim.md)). Part 2 runs from `ליל ב' דר"ה, העת"ר` to `ש"פ וירא, עתר"ו` (5676) and part 3 is the one written addendum (`המשך בכתב, שלא נאמר`).

### Hemshech Samach-Vav

**[V] Not on the site.** The Rebbe Rashab's shelf has only המשך תער"ב, קונטרס ומעין, שו"ת תורת שלום and אגרות קודש. `המשך תרס"ו` appears only as citations in other books (search). Our 42-entry list (19 uncertain) gets nothing from here; gurari's numbering stays its basis.

### Sefer HaMaamarim by year

- Rebbe Rashab: none. **Frierdiker Rebbe: 5689, 5692, 5693 only** (25 + 39 + 11). Our `piece:rayatz:*` subjects (71) cover 18 years; only 5692 overlaps: our 5 pieces (`תקעו בחודש שופר`, `וידעת היום`, `דעו כי הוי'`, `איש יהודי היה`, `שיר המעלות`) against the site's 39 entries, whose headings give date and place but not the opening, so a match needs each entry's first page.
- The Rebbe: no per-year Sefer HaMaamarim, but **Melukat (214) and Toras Menachem (5710–5733)**. Example: our `piece:rebbe:5723:יבחר_לנו` (`יבחר לנו - תשכ"ג`) is Melukat vol 1 entry 1 (`יום ב' דראש-השנה ה'תשכ"ג`, p. 1, `[cup]יבחר[/cup] לנו את נחלתינו`) and Toras Menachem vol 35 entry 1 (p. 3). Toras Menachem vol 35 has 9 maamarim (Rosh Hashana to Zos Chanuka 5723) **[V]**; our data has 13 `piece:rebbe:5723:*` subjects for the whole year, 4 of them `לגירסא` variants. Our Rebbe pieces run 5711–5749; the site's Toras Menachem stops at 5733 (vol 73), so 5734–5749 (252 of our 542 Rebbe pieces by year) would rest on Melukat alone.

### Likkutei Torah and Torah Ohr

**[V]** The tree goes parsha → column, so it gives each parsha's column range (LT Naso: 40 column nodes from `כ א`; Behaalosecha starts at `כט ג`) but not the maamarim. The ד"ה are the `<b>` runs in the column text (`<b>נשא את ראש בני גרשון וגו'</b>`). Our `piece:likkutei_torah:0:*` (203) and `piece:torah_or:0:*` (173) carry no year and no position; a crawl of LT and TO columns (about 1,700 requests **[E]**) would give every maamar's opening, parsha and first column, so each piece gets a column and an order.

### Tanya and Likkutei Sichos

Tanya: parts and chapters as we already have them (`sec:tanya/likkutei_amarim:27`), with chapter text **[V]**. Likkutei Sichos: vols 30–39 only, each as parsha → `שיחה א/ב/ג` with first page; our `sec:likkutei_sichos:v<n>` and 17 `piece:likkutei_sichos:*` would get sicha numbers for those 10 volumes only.

## Proposed recapture rule

A new top-level project `chabadlibrary/` (same layout as the others) owns the capture; `unified/` reads its `data/`. Rule for `chabadlibrary/raw/README.md`:

### General rules
- Host `https://chabadlibrary.org/books/api/`. GET only, no cookies. `curl --compressed` (brotli). Generic browser User-Agent.
- One request at a time, **2.5 s** between requests; back off 30 s, 60 s, 120 s … on 429, 403 or 5xx and stop after the sixth.
- Captures are untrusted third-party content (HTML inside JSON): parse as data, never render or execute. Text is copyrighted: captures stay in `raw/` (gitignored); only derived fields are committed.

### C1 `raw/tree/<id>.json`: the book tree down to the entry level
- **Fetch:** `python3 -I scripts/fetch_tree.py --books <ids>` (resumable: skips ids already captured).
- **Request:** `GET api/main?path=<id>`, starting at `path=` (84 nodes) and walking `children`. Stop descending at a node whose children are pages (all headings are page or column numbers: Hebrew letters or digits, with `,`/space and a column letter in LT/TO), and keep that node's `children` as the page list.
- **Books, first pass:** 3600000000 (Ayin-Beis), 1500000000 (Melukat), 1400000000 (Toras Menachem), 2700000000 (SHM Rayatz), 4400000000 (Umaayan), 2000000000 (Toras Shmuel), 2100000000 (Maamarei Admur HaZaken), 1300000000 (LS 30–39), 3400000000 (Tanya), 3900000000 / 4000000000 (TO / LT parsha level).
- **Expected at survey:** root 84 nodes; Ayin-Beis parts 73/67/1; Melukat 52/57/61/44; Toras Menachem 73 volumes; SHM Rayatz 25/39/11; Tanya Likkutei Amarim 53 chapters; LT 41 entries, TO 31. **[E]** 400–600 requests, about 25 minutes.

### C2 `raw/openings/<id>.json`: the first page of every maamar
- **Fetch:** `python3 -I scripts/fetch_openings.py` (reads C1).
- **Request:** for each maamar entry, `api/main?path=<left.id>` (its first page; for a `childrenPages` entry such as Melukat, the entry itself).
- **Expected:** Ayin-Beis 141, Melukat 214, Toras Menachem maamarim **[E]** about 700, SHM Rayatz 75, Umaayan 29, Toras Shmuel and Maamarei Admur HaZaken **[E]** a few hundred. **[E]** 1,200–1,600 requests, about 1 hour; 3–40 KB each.

### C3 `raw/columns/<id>.json`: LT and TO column text (for the bold ד"ה)
- **Request:** every column node under 3900000000 and 4000000000 from C1. **[E]** About 1,700 requests, 75 minutes, 2–5 KB each.

Full text of everything (about 100,000 nodes, 3 days) only after asking the library.

## Which of our fields each source field fills

New committed table `chabadlibrary/data/entries/` (one row per maamar/sicha/chapter entry), then joined in `unified/`:

| Source field | Our field | Method we'd record |
|---|---|---|
| node `id`, `tree` | `cl_id`, `cl_path` (book → volume → entry): the canonical key of a maamar | `cl_tree` (source fact) |
| position in the parent's `children` | `order` within the hemshech / volume (fills `hemshechim.json` order, `sec:` numbering) | `cl_order` (source fact) |
| entry heading (`ש"פ בלק, תער"ב`) | `year` (`year:5672`), `cal` / `parsha` sids (`parsha:balak`), `when` in `hemshechim.json` | `cl_heading` (parsed from the heading with `norm.find_year` and the calendar and parsha vocab; a derivation, documented with counts) |
| `left.heading` | `page_first` (and `page_last` = the next entry's first page) | `cl_left` (source fact) |
| first words of the first page (after `<h3>`, `[cup]…[/cup]` + the next words) | `opening` (the ד"ה), and from it the piece key `piece:<work-or-rebbe>:<year>:<first three normalized words>` | `cl_opening` (derived from text, in one script with tests) |
| `<b>` runs in LT/TO columns | LT/TO maamar `opening`, `parsha`, `column_first` for `piece:likkutei_torah:0:*`, `piece:torah_or:0:*` | `cl_bold_opening` (derived from text) |
| Toras Menachem id block (0266 vs 0267) | `genre` (`genre:maamar` vs sicha) | `cl_id_block` (a structural fact, **[G]** to verify on every volume) |
| `haoros` citations of `סה"מ …`, `לקו"ת …`, `ד"ה …` | links between pieces (a maamar's sources) | `cl_haoros_ref` (derived from text; later) |
| place in heading (`ריגא`, `אָטוואָצק`) | delivery place of a Rayatz maamar | `cl_heading` |

How it closes gaps 1–2 of `sites/docs/source-comparison.md`: a recording's `piece_sid` (otzer `piece:rashab:5672:…` or HM `piece:hemshech_ayin_beis:0:…`) maps to one `cl_id` when the opening's first words and the year agree, a new `piece_method` value `cl_opening_year`, or `cl_opening` when only the words agree (several site entries, or no year). Two piece sids that map to the same `cl_id` are one maamar. For Ayin-Beis this replaces the hand-made order and occasions of `hemshechim.json` with the site's 141 entries; the `starts` patterns stay as they are (they match recording titles, not the book).
