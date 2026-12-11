# The 2026-12-11 capture

*(Updated the same day: two more approved captures, C2b of the five deferred Toras Menachem years and C3 of the Melukat first pages; see "C2b" and "C3" below.)*

What was fetched from chabadlibrary.org/books, what came out of it, how the derived fields were made and how well they work. The survey that led to it is `unified/docs/chabadlibrary.md`; the recapture rule is [`../raw/README.md`](../raw/README.md); the columns are in [`../data/README.md`](../data/README.md). For the comparison with chabad.org's Melukat see `chabadorg/docs/capture.md`.

## Requests

**826 requests**, one at a time, 2.5 s apart, all HTTP 200, no backoff; 664 of them in scope:

| Step | Requests |
|---|---|
| Probes of the root, Rayatz SHM and Toras Menachem (kept as captures) | 3 |
| C1 tree, first run | 246 |
| C1 tree, second run (after the fix below) | 23 |
| C2 Ayin-Beis first pages | 141 |
| C2 Toras Menachem first pages | 199 |
| C2b Toras Menachem first pages, the five deferred years | 259 |
| C3 Melukat first pages | 214 |

**An over-fetch, now discarded.** The first tree run descended into the Rayatz Sefer HaMaamarim by a rule ("descend while no child carries `left`") that does not hold there: the 5692 maamarim carry no `left`, so it walked into them and their pages. It was stopped after **162 out-of-scope requests** (5692 entries and pages). Those captures were deleted and are not in `raw/SHA256SUMS` or the data; the rule was replaced by "descend only into `<h1>`/`<h2>` year headings" (`scripts/fetch.py` `TREE_ONLY`). The requests stay in `raw/manifest.jsonl` (lines with paths no longer under `raw/`).

In-scope total: root 1, book trees 109 (Ayin-Beis 4, Melukat 5, Toras Menachem 74, Rayatz 5, Toras Shmuel 15, Maamarei Admur HaZaken 5, Umaayan 1), first pages 340 (C2), 259 (C2b) and 214 (C3). Sizes: tree answers 1–8 KB, pages 2–6 KB.

## What is committed

| Table | Rows |
|---|---|
| `data/nodes/` | 3,292 nodes: 11 shelves, 73 books, 102 sections, 3,106 entries |
| `data/openings/` | 813 first pages, 752 with an opening (599 / 540 before C3, 340 / 325 before C2b) |

Entries per book: Toras Menachem 2,300 (73 volumes, 5710–5733), Melukat 214, Maamarei Admur HaZaken 187, Toras Shmuel 160, Ayin-Beis 141, Rayatz Sefer HaMaamarim 75 (5689 25, 5692 39, 5693 11), Kuntres Umaayan 29.

Toras Shmuel is not uniform: some volumes list their maamarim directly (תרכ"ט and תרל"ח, 50 each), others list sections one level above them (`מאמרים`, `הנחות`, `הוספות`). Those sections are `entry` rows here, because the capture stopped at the volumes.

## Derived fields

### heading (strip_markup)

Every heading is stored with HTML tags, `<sup>` footnote numbers, `[ftnref…]`/`[ftn…]`/`[cup]` markers, `*` note marks and invisible direction marks removed (`rules.strip_markup`). Examples: `<h2>תרפ"ט</h2>` → `תרפ"ט`; `בס"ד. יום ב' דראש-השנה ה'תשכ"ג*` → `בס"ד. יום ב' דראש-השנה ה'תשכ"ג`; `‏תרל"ט ח"ב` → `תרל"ט ח"ב`. Niqqud is kept (`מַאֲמָר א.`). Some headings are broken in the source: two Toras Menachem headings start inside a `<b>` (`ד.</b> כ"ק אדמו"ר …`), and one splits its date over a `</b>…<b>`; stripping gives readable text in each case.

### page_last (next_sibling_left)

The site gives an entry's first page (`left`) but no last page. `page_last` is the first page of the next entry in the same parent; the entry ends on that page or the one before it. Set for 2,902 entries; empty for the last entry of each parent and where there is no `left` (Rayatz 5692–5693, sections). In Toras Menachem a maamar and the sicha after it can share a page, so `page_last` is a bound, not a fact.

### genre in Toras Menachem: the id block holds only in volumes 31–50

The survey guessed that "maamarim and sichos are told apart by their id block" in every volume. **It does not hold across volumes.** The 73 volumes come in three id shapes:

| Volumes | Years | Ids | What the ids say |
|---|---|---|---|
| 1–30 (30 volumes) | 5710–5720 | one 4-digit block per volume (`14 0016 xxxx`) | nothing: maamarim, sichos, letters share one block in delivery order |
| 31–50 (20 volumes) | 5721–5727 | **two** blocks per volume (vol 35: 0266 and 0267) | one block holds the maamarim, the other everything else |
| 51–73 (23 volumes) | 5728–5733 | the `112000xxxxx` range, no block | nothing |

So `genre` has two methods (`rules.classify_tm_volume`):

- **`cl_id_block`** (volumes 31–50, 670 entries): the block in which most headings are bare date lines is the maamar block. An entry there with a bare date line is a `maamar`; every other entry takes the kind its heading names, or `sicha` if it names none.
- **`cl_heading_type_word`** (volumes 1–30 and 51–73, 1,630 entries): a heading that starts (after `בס"ד.`/`ב"ה.`) with a kind word is that kind: `שיחת`/`משיחת`/`משיחות` sicha, `ר"ד` reshimas_devarim, `ברכת` bracha, `נוסח` telegram, `מכתב` letter, `דף השער`/`מפתחות` front_matter, `הוספה`/`הערות`/… other; a numbered section (`ד. …`) is other. **A bare date line is a maamar.**

Result: 938 maamar, 992 sicha, 159 reshimas_devarim, 111 telegram, 43 bracha, 31 front_matter, 16 letter, 10 other.

**How good is the heading rule?** Checked against the block rule on the 670 entries of volumes 31–50, the heading rule agrees on 658 and disagrees on 12. All 12 are bare date lines in the non-maamar block: 7 `ערב ראש השנה` blessings, `ערב חג השבועות`, `חג השבועות`, and three other occasions. So in volumes without blocks it **over-counts maamarim** by short talks headed by a bare date. The first pages show the same thing: of the 116 heading-rule maamarim opened (5714, 5715, 5716, 5718), 9 are not maamarim: five condolence visits (`– בעת ניחום אבלים אצל האדמו"ר …`), three `ערב ראש השנה` blessings and one upsherinish (ל"ג בעומר 5715). The opening rule gives `""` for all nine, so in the opened years an empty `opening_he` marks them. Read `genre = maamar` with method `cl_heading_type_word` as "maamar or short untitled talk", about 92% maamar.

One entry headed as a sicha sits in a maamar block (`1402800132 משיחת ש"פ ויקהל-פקודי …, ה'תשכ"ו`); the heading wins there.

### opening_he (cl_first_page_words)

`rules.opening_words`: after the date heading, skip the status and occasion notes (`(הנחה בלתי מוגה)`, `– לפני התפלה, בחדרו הק' –`, a second heading line in bold). The maamar must then start with its first word marked, either as a `[cup]` drop cap or, on the newer Toras Menachem pages (`<h4 class="page-number">` layout, volumes 38–47 among those opened), as that word alone in its own `<p>` (volumes 38–40 and 45–47 among those opened). Take six words. Anything else gives `""`.

| | Opened | With opening | Without |
|---|---|---|---|
| Ayin-Beis | 141 | 140 | 1: entry 3601330132 `ש"פ תצא, העת"ר`, whose first page is only a verse line (`אחת שאלתי מאת ה' כו'`) with no drop cap |
| Toras Menachem 5714 | 29 | 24 | condolence visits 4, `ערב ראש השנה` 1 |
| 5715 | 26 | 22 | `ערב ראש השנה` 1, upsherinish 1, two `ד. … ואמר מאמר ד"ה …` sicha sections (genre other) |
| 5716 | 30 | 30 | |
| 5718 | 34 | 31 | `ערב ראש השנה` 1, condolence visit 1, `משיחות ש"פ תשא` (genre sicha) |
| 5724 | 38 | 38 | |
| 5726 | 42 | 40 | 1402800002 (יו"ד שבט: the first page starts mid-text), 1402800132 (a sicha) |

**Checked by hand:** the first Ayin-Beis openings match the ones the survey read (`בשעה שהקדימו ישראל נעשה לנשמע ירדו`, `עוטה אור כשלמה …`, `ויחן שם ישראל נגד ההר`, `נשא את ראש בני גרשון …`), and the Toras Menachem openings of the English-title years match the recordings' openings (below). The text is copied as it stands, including the book's spelling: `לםרבה המשרה` with a closed mem, as in the verse.

## The English-title years and what they got

The Toras Menachem years to open came from `unified/data/recordings` (read only; nothing in `unified/` was changed). The rule is `scripts/fetch.py` `english_title_pairs`: recording titles with an English opening followed by `(57xx)`, year ≤ 5733. That gives **29 (opening, year) pairs in 11 years**. The planner counted 28; the extra one is `uLecachtem LaChem` / `uLekachtem LaChem` (5716), the same maamar spelled two ways.

| Year | Pairs (recordings) | Opened? |
|---|---|---|
| 5713 | Al Kein Koru LaYomim (3) | deferred |
| 5714 | Al Shlosha Devarim (5), VeNacha Oluv (49) | yes |
| 5715 | Boruch SheAsah Nisim (41), Posach Eliyahu (10) | yes |
| 5716 | Ashrei Sivchar (20), B'Chof Hei B'Kislev (14), Bereishis (13), Ki Na'ar (24), LeHovin Inyan Rosh HaShana (18), LeMarbeh HaMisroh (12), Padah B'Sholom (12), Shuva Yisroel (16), V'Yakov Noso Sukosa (6), uLecachtem / uLekachtem LaChem (6 + 6) | yes |
| 5718 | Hasom Nafshainu (4) | yes |
| 5724 | Bosi LeGani (43) | yes |
| 5725 | Bosi LeGani (30), Zeh HaYom TeChilas MaAsecha (7) | deferred |
| 5726 | LeHuvin Inyan Neiros Chanuka (20), Podo BeSholom (21) | yes |
| 5729 | BaChodesh HaShlishi (6), BeHaloscho Es HaNeiros (5), Tefilah LeMoshe (12), Vayedaber Zos Chukas HaTorah (3), Zos Chukas (3) | deferred |
| 5731 | ArbaAh Roshei Shonim (14) | deferred |
| 5732 | VeDovid Avdi (12) | deferred |

The cap was 200 first pages, and the 11 years hold 435 maamar entries. The script takes whole years in order of how many recordings need them and skips any year that would go past the cap. It opened **5714, 5715, 5716, 5718, 5724, 5726 (199 entries)** and deferred 5713, 5725, 5729, 5731 and 5732. **185 of the 199 have an opening.** All **19 pairs in the opened years (18 distinct openings) are found** among them, e.g. VeNacha Oluv 5714 → 1400170020 `ונחה עליו רוח הוי' רוח חכמה`, Boruch SheAsah Nisim 5715 → 1400200018 `ברוך שעשה נסים לאבותינו בימים ההם`, Bosi LeGani 5724 → 1402740007 `באתי לגני אחותי כלה, ומבאר בעל`, Podo BeSholom 5726 → 1402780063 `פדה בשלום נפשי מקרב לי כי`. The 10 deferred pairs need about 236 more requests (5713 31, 5725 62, 5729 54, 5731 53, 5732 59 maamar entries by the current rule).

Matching these openings to the recordings is a later step in `unified/`, not done here (it is done there since pipeline d1-7: `unified/docs/external-sources.md`).

## C2b: the deferred years (2026-12-11)

The owner approved the deferred years as one more small capture: `python3 -I scripts/fetch.py years 5713 5725 5729 5731 5732` (whole years, no cap), **259 requests**, 2.5 s apart, all HTTP 200. The pages are 5713 31, 5725 62, 5729 54, 5731 53 and 5732 59 maamar entries.

**A layout change, and the rule fix.** Volumes 51–73 (from about 5729) are Word exports. A page carries mso conditional comments, and an `<h2>` that holds only the page number comes before the `<h1>` heading. So the first version of `opening_words` read the page number as the heading's end and found no opening in any page of 5729, 5731 or 5732. `rules.opening_words` now strips mso comments and digit-only `<h2>` headings first (`MSO_COMMENT_RE`, `H2_PAGE_RE`; `scripts/test_build.py` has a Word-exported page). With the fix, **215 of the 259 have an opening** (5713 23, 5725 62, 5729 43, 5731 41, 5732 46). The ones with none start mid-text or with a sicha.

**All 10 deferred pairs are now placed** by unified's transliteration match (`chabadorg_translit_year`). Examples: Al Kein Koru 5713 → `על כן קראו`, Bosi LeGani 5725 → `באתי לגני`, Zeh HaYom 5725 → `זה היום תחלת`, VeDovid Avdi 5732 → `ודוד עבדי`, ArbaAh Roshei Shonim 5731 → the Melukat piece `ארבעה ראשי שנים`. Tefilah LeMoshe 5729 already had its piece from its HM folder.

## Melukat

4 parts: **52, 57, 61, 44 = 214 entries**, the printed volumes. Each entry is headed by its date line and has its first page (`1`, `10`, `246` …). Three entries are not maamarim: `הערות לד"ה באתי לגני, תשי"ג` (part 2), and two bracketed רשימות of 5711 (part 3: `[בס"ד. ש"פ ויקהל, פ' שקלים, מבה"ח אדר שני, ה'תשי"א]`, `[בס"ד. פורים, ה'תשי"א]`). That leaves **211 maamarim, the same number as chabad.org**. Five headings carry no year (`בס"ד. י"ג תשרי (הילולא דכ"ק אדמו"ר מהר"ש),` ×2, `… הילולא דאדמו"ר מהר"ש נ"ע`, `אור ליום ה' פ' חיי שרה, כ"ף מרחשון`, `אור ליום ג' פ' ויחי, עשרה בטבת, יהפך לשמחה`). The 52/66/56/44 table in `unified/docs/chabad-org-texts.md` is chabad.org's months grouped into volumes, not the printed split; why they differ is in `chabadorg/docs/capture.md`.

## C3: the Melukat first pages (2026-12-11)

The owner approved the Melukat first pages so that unified could align chabad.org's Melukat with this one by opening and year: `python3 -I scripts/fetch.py melukat`, **214 requests**, 2.5 s apart, all HTTP 200, no backoff. **212 of the 214 have an opening**; the two with none are the note `הערות לד"ה באתי לגני, תשי"ג` and the ויקהל 5711 רשימה, whose page starts with its own summary lines. (The Purim 5711 רשימה has an opening; it is still not a maamar.)

**The rule fixes.** Melukat pages differ from Toras Menachem in three ways, each now handled by `rules.opening_words` and tested in `scripts/test_build.py`: (1) the page may open with one or more `<h1>`–`<h3>` heading lines (the date line, `מכ"ק אדמו"ר שליט"א`), which are skipped whole (`HEADING_LINE_RE`); (2) a line `הנחה` or `הנחה בלתי מוגה` is a note, not text (`NOTE_RES`); (3) the first word is often set bold on its own (`<b>ויאמר</b> גו'`), which the first-line test used to reject; a bold word of two or more letters followed by text is now accepted (`BOLD_FIRST_RE`; a Toras Menachem page with `<b>א</b>. ענין`, a section letter, is still rejected). A comma that markup stripping had left after a space is reattached to the word before it.

What the openings bought: unified's Melukat alignment with chabad.org went from 152 pairs by order within a year (10 of them wrong) to 210 of 211 by opening and year; see `unified/docs/external-sources.md` "Melukat alignment".

## Ayin-Beis

3 parts: 73 + 67 + 1 = **141 entries**, as the survey found. All 141 have a first page; 140 have an opening.
