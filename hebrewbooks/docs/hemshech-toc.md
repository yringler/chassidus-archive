# The Kehot מפתח of Hemshech Samach-Vav and Ayin-Beis

Kehot's editions of the two hemshechim open with a *מפתח*: for each maamar, its number, opening words, a one-line summary, when it was said, and the page it starts on (for Ayin-Beis also the range of the hemshech's running sections). The publisher's foreword says the list is copied from the Rayatz's own list of the maamarim. We read the מפתח pages of the HebrewBooks uploads of these editions into [`../data/hemshech_toc.json`](../data/README.md#hemshech_tocjson) (154 rows) and compared them with our hand-made order in `unified/data/vocab/hemshechim.json` (a draft for owner review, which this project does not change).

## What the מפתח contains

| Hemshech | HebrewBooks id | מפתח pages (PDF) | Rows | Years | Printed pages |
|---|---|---|---|---|---|
| Samach-Vav | 58811 ספר המאמרים תרס"ו | 5–7 | 61 (א–סא) | 5666: 41, 5667: 15, 5668: 5 | א–תשז |
| Ayin-Beis ח"א | 58807 | 7–8 | 31 (א–לא) | 5672: 17, 5673: 14 | א–שיז |
| Ayin-Beis ח"ב | 58808 | 5–6 | 25 (לב–נו) | 5673: 16, 5674: 9 | שלג–תרכא |
| Ayin-Beis ח"ג | 58809 | 5–6 | 37 (נז–צג) | 5674: 20, 5675: 17 | תרלה–א׳מט |

- **Samach-Vav** runs from יו"ט של ר"ה (ליל ב׳ דר"ה 5666) to השמים כסאי (וארא 5668), then סא *השלמת הדרוש*, which a footnote says "was not said; written as the close of all the topics". After it comes an unnumbered line `[קיצור ורישומי דברים לסיום ההמשך]`, page תשכא, which is not a maamar and not a row. Two footnotes on page 6 (kept in `volumes.json` `notes`) say that between Devarim and Re'eh 5666 there were maamarim that are not part of the hemshech, of which only transcripts (הנחות) exist, which the Rebbe had not seen, so their openings could not be established, and refer for Devarim 5666 … Vayera 5667 to סה"ש תש"ג p. 66.
- **Ayin-Beis** numbers its maamarim and pages straight through the three volumes. The three volumes on HebrewBooks reach no. צג (וישב יעקב, Vayeshev 5675, section שפ). The first-edition foreword in vol. 1 (5737) says the hemshech has **144** maamarim, said 5672–5676, plus a part that was not said; the rest (nos. צד–קמד and the unsaid part) must be in a further volume that we did not look for. We list only 5672–5673, so this does not affect the comparison below.
- Every Ayin-Beis row gives its section range, and the ranges are contiguous from א to שפ (380 sections): the build checks this, which also checks the OCR of every range.
- Spellings to know when matching: Kehot writes 5674 `תרד״ע` and 5675 `העת״ר`, page 672 `תערב`, section 304 `דש`, and abbreviates the occasions (`תו״מ` Tazria-Metzora, `אחו״ק` Acharei-Kedoshim, `בוב״ח`/`בהב״ח` Behar-Bechukosai, `מטו״מ`, `נצו״י`, `ויק״פ`, `תשא, פ״פ` Ki Sisa, Parshas Parah, `ש״ח` Shabbos Chanukah, `עחה״ש` erev Shavuos, `שחהמ״ס`/`שחוהמ״ס` Shabbos Chol Hamoed Sukkos).

## Against `vocab/hemshechim.json`

Made with a hand-made crosswalk ([`../data/vocab_crosswalk.json`](../data/README.md#vocab_crosswalkjson): one row per entry of ours, its מפתח row(s), a match verdict and an occasion verdict); `python3 -I hebrewbooks/scripts/compare.py` checks the crosswalk against both files and prints these counts.

| | Samach-Vav | Ayin-Beis |
|---|---|---|
| Our entries | 42 (19 `uncertain`) | 43 (13 `uncertain`) |
| מפתח rows in the years we list | 61 (5666–5668) | 47 (5672–5673; 46 more for 5674–5675) |
| Our entries that match one row | 37 | 39 |
| … that are two rows (we merged two maamarim) | 2 | 0 |
| … that match probably (same verse, other opening words) | 1 | 0 |
| … with no row in the מפתח | 2 | 4 |
| מפתח rows our list has | 42 | 39 |
| מפתח rows missing from our list | **19** | **8** |
| Our occasion agrees | 19 | 29 |
| … agrees and settles an `uncertain` entry | 11 | 8 |
| … was empty or a guess, the מפתח gives it | 4 | 1 |
| … disagrees with the מפתח | **6** | **1** |
| Our entries out of מפתח order | **6** | 0 |

### Samach-Vav

**Order.** Our 1–8 and 15–27 follow the מפתח exactly. The entries that would have to move:

- **החודש הזה** (our 13, `פרשת החודש`): the מפתח has it as no. יט, said on **בא**, before ויולך (בשלח, כ) and זאת חקת (תשא/פרה, כא). We put it after both.
- **Tishrei 5667.** Ours: תקעו, אשריכם (`יום הכיפורים`), בסוכות תשבו – ביום השמיני, קדוש אתה (`שמיני עצרת`). The מפתח: מב תקעו (ליל ב׳ דר"ה), מג **קדוש אתה (יום ב׳ דר"ה)**, מד בסוכת תשבו (ליל ב׳ דסוכות), מה ביום השמע"צ (שמע"צ), מו **אר"ע אשריכם ישראל (נח)**.
- **Spring 5667.** Ours: כל השונה הלכות, אנכי, היושבת בגנים, כה אמר, והי׳ אור הלבנה – אם בחקתי, אם בחקותי, בשעה שהקדימו, פנים בפנים. The מפתח: מט והי׳ אור הלבנה (תזו"מ), נ כה גו׳ בריתי יומם ולילה (אחו"ק), נא כל השונה הלכות (אמור), נב אם בחוקותי (בהב"ח), נג בששה"ק (במדבר, עחה"ש), נד אנכי הוי׳ אלקיך (ליל א׳ דחה"ש), נה פנים בפנים (ליל ב׳ דחה"ש), נו אין עומדין להתפלל (נשא).

**Splits.** Two of our entries are two maamarim each: `ואברהם זקן – ויתן לך` (מפתח י חיי שרה, יא תולדות) and `בסוכות תשבו – ביום השמיני` (מד, מה).

**Occasions that differ (6):** החודש (ours פרשת החודש, מפתח בא); כי עמך מקור חיים (ours ניסן, מפתח ויק"פ); אשריכם (ours יום הכיפורים, מפתח נח); קדוש אתה (ours שמיני עצרת from an HM title, מפתח יום ב׳ דר"ה); והי׳ אור הלבנה (ours בחוקותי, מפתח תזו"מ; ours names it with `– אם בחקתי תלכו`, which the מפתח has as a separate maamar, and which ours also lists separately); פנים בפנים (ours ואתחנן from the verse, מפתח ליל ב׳ דחה"ש).

**Settled.** The מפתח confirms 11 of our `uncertain` occasions as they stand (ויצא, ויולך, זאת חקת, וידבר קדושים, ויקח קרח, אז ישיר, אחרי, ויאמר לך לך תרס"ז, והוי׳ אמר המכסה, אם בחקותי, and the ואברהם זקן split) and fills 4 that were empty (כל השונה הלכות אמור, אנכי ליל א׳ דחה"ש, כה אמר אחו"ק, קדש ישראל שמות תרס"ח).

**Probable.** Our `כה אמר ה׳` (5667) is the מפתח's `כה גו׳ בריתי יומם ולילה` (Yirmiyahu 33:25 opens `כה אמר ה׳ אם לא בריתי יומם ולילה`); the crosswalk marks it `probable`.

**Ours, not in the מפתח (2):** היושבת בגנים (5667) and והי׳ כי תבוא תרס"ז. The מפתח's 5667 ends with אין עומדין להתפלל (נשא). Both may be maamarim of that year outside the hemshech; whether their recordings are mis-dated was not checked.

**In the מפתח, missing from ours (19):**

- 5666 (14): ט כי ידעתיו (וירא); יג וישלח יעקב; יד נר חנוכה (וישב ושבת חנוכה); טו ויגש אליו; טז יהודה אתה (ויחי ר"ח שבט); יז וילך איש מבית לוי (שמות); יח כי כאשר השמים (וארא); כח וידבר במדבר סיני; כט ועשית חג שבועות (ליל א׳ דחה"ש); ל השמים מספרים (ליל ב׳ דחה"ש); לא נשא את ראש; לב וראיתם אותו (שלח); לה כי מראש צורים (בלק); לו תתן אמת ליעקב (פנחס).
- 5667 (1): נו אין עומדין להתפלל (נשא). (No. מה ביום השמע"צ is counted as matched, inside our merged בסוכות entry.)
- 5668 (4): נז ויגש אליו יהודה; נח הקבצו ושמעו בני יעקב (ויחי); ס השמים כסאי (וארא); סא השלמת הדרוש (not said).

### Ayin-Beis

**Order and occasions.** Our 39 matched entries are in מפתח order (nos. א–לא, לב–לו, לח, מד, מה). One occasion differs: פדה בשלום 5673 (ours י"ט כסלו; מפתח **כ׳ כסלו, וישב**; the 5675 פדה בשלום, no. צב, is the one the מפתח dates י"ט כסלו). The מפתח settles 8 `uncertain` entries (בשעה שהקדימו, עוטה אור ליל ב׳ דחג השבועות, ויחן יום ב׳ דחג השבועות, ובראשי חדשיכם, אנכי ליל ב׳ דחה"ש, ואשים דברי בפיך יום ב׳ דחה"ש בסעודה, והי׳ עקב, שופטים תרע"ג) and fills one (אני לדודי: ours `עשרת ימי תשובה?`, מפתח יום ב׳ דר"ה).

**Ours, not in the מפתח (4):** ויגש, יהודה אתה, ואלה שמות – וידבר, מצה זו (all 5673, all `uncertain`). The מפתח goes straight from לא ולא יכול יוסף (ויגש 5673) to לב ועשית חג שבועות (Shavuos 5673), with section קכו followed by קכז: the hemshech has no maamar between Vayigash and Shavuos 5673. These four are other maamarim of that winter, or recordings filed under the hemshech by mistake.

**In the מפתח, missing from ours (8, all 5673):** לז זאת חקת (חקת); לט וידבר פנחס; מ וידבר המטות (מטות); מא אלה מסעי; מב אלה הדברים; מג ואתחנן; מו כי תצא; מז את הוי׳ האמרת (תבוא). Plus 46 maamarim of 5674–5675 (nos. מח–צג), years our list does not cover.

### What this means for the draft

- Each change above is the owner's call: `hemshechim.json` is not edited here. The crosswalk gives, per entry, the מפתח number to cite in a `basis` (e.g. "Kehot מפתח, HB 58811 no. יט") and the occasion to replace an inferred `when`.
- Our list was built from recordings, so a maamar nobody recorded (or whose recordings are titled differently) is missing from it. The 27 missing rows are a list to check against the `other classes` that `unified/scripts/hemshech.py` prints; we did not check whether recordings exist for them.
- The 6 entries with no row are worth a look in the other direction: their recordings may be claimed by the wrong hemshech entry.

## Method

1. **Capture** (`scripts/fetch_toc.py`, rules in [`../raw/README.md`](../raw/README.md)): 18 single-page PDFs from `beta.hebrewbooks.org/pagefeed/`, owner-approved on 2026-12-11 while a permission request to the site is pending.
2. **The pages are scans.** Contrary to the first survey, which took 58811 for a born-digital PDF, `pdffonts` shows the fonts are not embedded and the text is an OCR layer: `כו׳` comes out as `כר`, `ע״ס` as `ע״ם`, page `רפ` as `רם`. So the text cannot be used as is.
3. **Parse by position** (`scripts/tocparse.py`, tests in `scripts/test_tocparse.py`). `pdftotext -layout` scrambles the four columns, so the parser reads `pdftotext -bbox` word boxes, reverses each word (the boxes give letters in visual order), puts the brackets back, groups words into lines by height, and splits each line into columns by position: the leftmost word if it lies under `עמוד` is the page; clusters reaching to the right margin are the text; what lies between is the occasion. A line starting with `<numeral>.` opens a row; a wrapped row's occasion and page are on its last line, so a line after one that had a page also opens a row (two rows whose number the OCR lost). A centred line like `תרס״ז` is a year heading. Smaller type (footnotes) ends the table.
4. **Normalise** (`scripts/build.py`): `כר` → `כו׳` and `וגר` → `וגו׳` as whole words, ASCII `'` `"` → `׳` `״`, a comma's spacing. The text before the first `כו׳` is `dibur`, after it `summary`; an Ayin-Beis row's trailing `(…־…)` is `sections`.
5. **Check every row by eye.** Each מפתח page was rendered from the same PDF (`pdftoppm -r 220`, a few lines at 400 dpi) and every row's number, opening words, summary, occasion, sections and page compared with the parsed text. 70 fields in 51 of the 154 rows differed, and one year heading (`חער״ג` for `תער״ג`); each is in `data/toc_corrections.json` with the OCR text it replaces, and the build fails if that text changes or a correction goes unused. The 103 rows without corrections were checked and needed none.
6. **Machine checks** in the build: row numbers run 1, 2, 3 … through each hemshech; printed pages rise; Ayin-Beis sections are contiguous; each volume's offset agrees with its anchors. All pass.
7. **PDF page** = printed page + the volume's offset, read off anchor pages whose running page number and opening maamar agree with a מפתח row (`volumes.json` `anchors`). For Ayin-Beis two anchors per volume (first text page and one deep inside) agree; Samach-Vav has one anchor (PDF 569 = printed תקסא, the start of כל השונה הלכות), so a plate inserted before or after it would shift some rows. `pdf_page_method: offset_measured`.

**Not verified:** the `summary` text is the OCR text plus the corrections; its letters were compared with the image but a misreading that makes another real word in small print could remain. Where in doubt (`למדרי׳`, `בהב״ח`, `כה גו׳`), the page was zoomed to 400 dpi.
