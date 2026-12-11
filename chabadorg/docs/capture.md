# The 2026-12-11 capture

What was fetched from the chabad.org Torah Texts API, what came out of it, and what does not agree with chabadlibrary.org. The assessment that led to it is `unified/docs/chabad-org-texts.md`; the recapture rule is [`../raw/README.md`](../raw/README.md); the columns are in [`../data/README.md`](../data/README.md).

## Requests

18 requests, one at a time, 5.5 s apart, all HTTP 200, no backoff: categories (1), books (1), `book-navigation` for 11 books (11), `book-content` for 5 Melukat maamarim (5). About 2.3 MB. The API sends no ETag.

All 11 book ids in the plan were checked against `/books` before their navigation was fetched, and all 11 are there under those ids (Melukat 3139962, Toras Menachem 2988329, Torah Ohr 5899302, Likkutei Torah 5899303, Likkutei Sichot 6484400, Hayom Yom 5742, Derech Mitzvosecha 5878334, Tanya Hashalem 3819651, Lessons in Sefer HaMaamarim 3797971, its Festivals 6969418 and Wedding Discourses 531523 series).

## What is committed

| Table | Rows |
|---|---|
| `data/books.csv` | 66 books |
| `data/nodes/` | 6,134 nodes of 11 books, of which 5,977 leaves |

The five texts in `raw/content/` are not committed and nothing is derived from them in `data/`; they were read only for the comparison below.

## Sefer HaMaamarim Melukat

The book is 12 months → 218 leaves. 211 leaves are maamarim, titled `מאמר <opening words> <year>`. The other 7 are not maamarim:

| aid | Month | Title |
|---|---|---|
| 3140448 | שבט | סקירה ע"ד ס"ת לקבלת פני משיח צדקנו |
| 3140452 | שבט | רשימה באתי לגני תשי"ג |
| 3140454 | שבט | הערות לד"ה באתי לגני תשי"ג |
| 3140455 | שבט | הוספה לד"ה באתי לגני תשי"ג |
| 3140474 | שבט | רשימת מאמר כי תשא תשי"א |
| 3140478 | אדר | רשימה וקבל היהודים תשי"א |
| 3140424 | כסלו | הוספה משיחות ש"פ וישב-מקץ תשכ"ו |

Leaves per month: תשרי 36, חשון 16, כסלו 28, טבת 10, שבט 28, אדר 12, ניסן 20, אייר 10, סיון 14, תמוז 14, מנחם אב 18, אלול 12.

### The volume split: chabad.org's months are not the printed volumes

`unified/docs/chabad-org-texts.md` grouped the months into our four volumes (v1 תשרי–חשון, v2 כסלו–שבט, v3 אדר–סיון, v4 תמוז–אלול) and got **52 / 66 / 56 / 44 leaves**. chabadlibrary.org, which follows the printed book, has **52 / 57 / 61 / 44 entries** (`חלק א`–`ד`, see `chabadlibrary/docs/capture.md`). The second split is the printed one. The two differ for two reasons:

1. **Volume 2 ends at ש"פ בא, ח' שבט, not at the end of Shevat.** chabad.org files the Mishpatim and Shekalim maamarim under שבט, but in print they open volume 3: chabadlibrary's `חלק ג` starts with `ש"פ משפטים, פ' שקלים … תשל"א`, `מוצאי ש"פ משפטים … תשל"ח`, `ש"פ משפטים … תש"מ`, `ש"פ משפטים … תשמ"א` and `[ש"פ ויקהל, פ' שקלים … תשי"א]`. These are chabad.org's שבט leaves `כי תשא תשל"א`, `ואלה המשפטים תשל"ח`, `זה יתנו תש"מ`, `ואלה המשפטים תשמ"א` and `רשימת מאמר כי תשא תשי"א`. Five leaves move from v2 to v3: 66 − 5 = 61, 56 + 5 = 61.
2. **chabadlibrary has 3 of the 7 non-maamar leaves as entries of their own,** and the other 4 not: `הערות לד"ה באתי לגני, תשי"ג` (v2), and the two bracketed רשימות `[בס"ד. ש"פ ויקהל, פ' שקלים …, ה'תשי"א]` and `[בס"ד. פורים, ה'תשי"א]` (v3). The סקירה, the רשימה and הוספה to באתי לגני תשי"ג and the הוספה משיחות וישב-מקץ, all v2 on chabad.org, are not separate entries there. So v2 is 61 − 4 = 57.

Totals: chabad.org 218 leaves = 211 maamarim + 7 others; chabadlibrary 214 entries = the same 211 maamarim + 3 others. Counting by year confirms it: the per-year counts agree except where a chabadlibrary heading has no year (5 headings such as `בס"ד. י"ג תשרי (הילולא דכ"ק אדמו"ר מהר"ש),`) and in 5711 and 5713, where chabadlibrary's extra entries are the three non-maamarim above.

**So:** to map a Melukat maamar to a printed volume, use chabadlibrary's `חלק`, not chabad.org's month. A month→volume table is wrong for the five Mishpatim/Shekalim maamarim.

### Date lines: chabad.org text against chabadlibrary headings

The date or occasion line at the top of each of the five sampled texts (`<p class="title">`, with its `<co:footnote>` removed and markup stripped) against the heading of the chabadlibrary entry:

| chabad.org aid | chabad.org date line | chabadlibrary entry heading | Same? |
|---|---|---|---|
| 3140357 יבחר לנו תשכ"ג | `בס"ד. יום ב' דראש-השנה ה'תשכ"ג` | 1500360002, identical | yes |
| 3140393 מים רבים תשל"ח | `בס"ד. מוצאי ש"פ נח – בחדרו – ה'תשל"ח` | 1500360035, identical | yes |
| 3140409 פדה בשלום תשכ"ב | `בס"ד. ש"פ ויצא, יו"ד כסלו מאמר ג, ה'תשכ"ב` | 1500370002 `בס"ד. ש"פ ויצא, יו"ד כסלו (מאמר ג') ה'תשכ"ב` | punctuation differs |
| 3140437 ויגש אליו יהודה תשכ"ה | `בס"ד. ש"פ ויגש, ז' טבת, ה'תשכ"ה` | 1500370025 `בס"ד. ש"פ ויגש, ה'תשכ"ה` | chabadlibrary omits the date |
| 3140447 לה"ע כתיבת ספר תורה תש"ל | `בס"ד. יום ו' ערב שבת קודש פ' בא, יו"ד שבט, אחרי חצות, תש"ל` | 1500370033, identical | yes |

3 of 5 are identical; the other two are the same occasion written differently. The chabadlibrary heading, which is a structured field there, gives the occasion without reading the chabad.org text; chabad.org sometimes adds the day of the month. The footnote on chabad.org's line says where the maamar was first printed (the same as the node's `subtitle_he`).

## Other books

- **Toras Menachem** (chabad.org): 37 years (`התוועדויות תש"י` … `התוועדויות תשנ"ב`) → 3,335 entries. Only 116 are titled `מאמר …`; the other maamarim are titled by occasion like the sichos (`ש"פ …`, `יום …`), so a title alone does not tell a maamar from a sicha here. `subtitle_he` gives the editing status (`בלתי מוגה` 1,081, `הנחה בלתי מוגה` 608, …). chabadlibrary's Toras Menachem is a different arrangement (73 printed volumes for 5710–5733, see `chabadlibrary/docs/capture.md`).
- **Likkutei Sichot** 39 volumes → 1,262 sichos; **Torah Ohr** 31 parshiyos → 154 maamarim; **Likkutei Torah** 38 → 274; **Hayom Yom** 16 date ranges → 385 days (English titles); **Derech Mitzvosecha** 75 mitzvos; **Tanya Hashalem** 57 (one level); the **Lessons in Sefer HaMaamarim** books: 5 maamarim → 55 chapters, Festivals 12 maamarim → 116 chapters, Wedding Discourses 4 leaves (two maamarim `Lechah Dodi, 5689` and `5714`, customs, foreword), all with English titles and dates in `subtitle_en`.
