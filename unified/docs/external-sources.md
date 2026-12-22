# External maamar lists: linked to the piece layer (pipeline d1-7; Melukat openings d1-8)

The repo holds three external lists of maamarim, each built from its own capture and committed as data:

- [chabadorg/](../../chabadorg/README.md): chabad.org Torah Texts. It has tables of contents with article ids.
- [chabadlibrary/](../../chabadlibrary/README.md): chabadlibrary.org. It has book trees and the opening words of each maamar's first page.
- [hebrewbooks/](../../hebrewbooks/README.md): the Kehot מפתח of both hemshechim, read once by hand.

The `ext_sources` stage (`scripts/ext_sources.py`, run after `pieces`) reads those committed `data/` folders (never a raw capture) and does three things:

1. It writes one row per list entry to `data/ext_maamarim/`.
2. It links entries of different lists that are the same maamar.
3. It matches entries to the pieces (maamarim) of `data/pieces/` and to recordings that had no piece. A match fills a piece's work, year, volume, order and a link to the text.

The column definitions are in [data/README.md](../data/README.md). The self-tests run with `python3 -I scripts/test_ext_sources.py`.

**Why it is derived from text.** None of the three sites shares an id with chassidus.com or otzer. The only things that join a list entry to a recording are the maamar's opening words (its ד"ה) and its year. For about 430 English titles, a transliteration of the opening is all there is. Every derived field records its method, and a match is taken only when it is the unique candidate.

## The entries (`ext_maamarim/`)

**[V]** 2,679 entries in 2,221 groups (a group is one maamar across lists; 2,283 in d1-7, before the Melukat first pages).

| src | list | entries | url |
|---|---|---|---|
| chabadorg | melukat | 218 | article |
| chabadorg | toras_menachem (`מאמר …` articles only) | 116 | article |
| chabadorg | torah_or | 154 | article |
| chabadorg | likkutei_torah | 274 | article |
| chabadorg | lessons (Lessons in Sefer HaMaamarim) | 19 | article |
| chabadlibrary | melukat | 214 | page |
| chabadlibrary | ayin_beis | 141 | page |
| chabadlibrary | toras_menachem (genre maamar) | 938 | page |
| chabadlibrary | sefer_hamaamarim_rayatz | 75 | page |
| chabadlibrary | toras_shmuel | 160 | page |
| chabadlibrary | maamarei_admur_hazaken | 187 | page |
| chabadlibrary | kuntres_umaayan | 29 | page |
| hebrewbooks | samach_vav, ayin_beis (מפתח rows) | 61, 93 | none: deep links need the site's written consent |

The fields below are derived from text. The method of each is in the column named in brackets.

- **Opening** (`opening_method`):
  - `co_title`: Melukat and Toras Menachem titles `מאמר <opening> <year>` (327).
  - `co_leaf_title`: a Torah Ohr or Likkutei Torah leaf title is its opening (335). Titles starting ביאור, קיצור, הוספה or הגהה are `kind` `biur`.
  - `co_lessons_chapter` (19).
  - `cl_first_page_words`: chabadlibrary `openings/` (752; 540 before d1-8 added the 212 Melukat first pages).
  - `cl_heading`: the heading is the opening, not a date line (305).
  - `hb_dibur`: the מפתח (154).
- **Year** (`year_method`):
  - `cl_volume_year`: the Toras Menachem volume (1,360).
  - `cl_heading_year` (341).
  - `co_title_year` (334).
  - `hb_toc` (154).
  - `co_title_en_year` (12).
  - `cl_heading_carried`: an Ayin-Beis heading with no year takes the one before (9).
  - A year is read in any letter order. העת"ר is 5675, שי"ת is 5710, and the Rayatz spellings are listed in `_YEAR_SPECIAL`.
- **Occasion** (`occasion_method`):
  - `cl_heading`: the date line without `בס"ד.` (1,319).
  - `hb_said` (153).
  - `co_subtitle_en` (18).
  - Its `cal:` and `parsha:` sids come from the same title rule the subjects stage uses (`occasion_sids_method` `title_rule`, 1,049 entries).
- **same_as** (`same_as_method`) records two entries of different lists that are one maamar:
  - `opening_year`: openings that agree, the same year, unique in each list. Since d1-8 the two Melukat lists are paired this way first. 435 pairs (242 in d1-7).
  - `opening_seq_year` (d1-8): one opening twice in a year (`פדה בשלום` 5741, `אתם נצבים` 5739, `שובה ישראל` 5737), as many times in both Melukat lists and agreeing with nothing else left: zipped in book order. 12 pairs.
  - `opening_seq_book` (d1-8): a chabadlibrary Melukat heading with no year (the year is on a second heading line of the page, `אור לערב חג הסוכות, ה'תשל"ו`), by the same rule against the chabad.org Melukat entries left in any year. 5 pairs.
  - `seq_year`: chabad.org and chabadlibrary Melukat entries still unpaired, zipped in book order within a year, in years where both lists have the same number left. 4 pairs (152 in d1-7, when chabadlibrary Melukat had no openings; see "Melukat alignment" below).
  - `listed_twice`: one maamar listed twice in chabad.org Toras Menachem (פתח אליהו 5715, על כן קראו 5713). 2 pairs.

**Openings agree** (`agree`) when the first min(3, both lengths) words are equal by spelling skeleton (`wskel`). The skeleton:
- drops quotes;
- unifies final letters;
- writes the Name's spellings as ה;
- drops a word-final יה's ה;
- drops ו and י after a word's first letter;
- expands the ABBREV list.

The match must be on at least two words, unless one side is a single word. Since d1-8 a bracketed gloss inside an opening is dropped (`מצותה (של נ"ח) משתשקע`; a closing bracket such as `(א)` stays), and ABBREV writes out `א"ר` (אמר ר') and `ת"ר` (תנו רבנן).

## Matching, by method

A piece is matched against the entry groups of its rebbe's books for its year (or of its work when undated). A recording that has no piece is matched only when it sits in a `genre:maamar` path and has exactly one year. Counts are d1-8 (d1-7: 146 / 300 and 40 / 77).

| method | what agreed | pieces placed | recordings (piece_method) |
|---|---|---|---|
| `chabadorg_title_year` | a chabad.org Melukat/TM opening and year | 147 | 302 |
| `chabadorg_toc_parsha` | a Torah Ohr / Likkutei Torah leaf; a tie is broken by the parsha of the piece's recordings, then by its `(א)`/`(ב)` mark | 179 | 356 |
| `chabadorg_translit_year` | an English title (chabad.org's style of transliteration, as HM uses) by transliteration, against that year's openings in any list (mostly chabadlibrary Toras Menachem first pages) | (27 new pieces) | 431 |
| `cl_opening_year` | a chabadlibrary first-page opening and year | 41 | 77 |
| `cl_heading` | a chabadlibrary heading that is the opening | 1 | 2 |
| `toc_number` | a hemshech piece's `list_ref` → the hand-made crosswalk → its מפתח row | 77 | 35 |
| `hb_opening` | a מפתח opening | 1 | 0 |

**Transliteration** (`translit_match`). Both sides become sequences of consonant classes:
- a Hebrew medial ו may drop;
- a doubled letter collapses;
- two classes match when their letter sets overlap.

Each English word must match its Hebrew word within edit distance 1 (exactly, for words of two consonants or fewer). Prefixes ו, ה, ב, ל and ש are tried both ways. The best candidate is accepted when:
- it is the only one that passes; or
- it is exact and the runner-up is not; or
- it beats the runner-up by 2 or more.

Otherwise the recording is left alone.

**Applying.**
- When one group places two pieces, they are joined. `pieces.Joiner` still refuses to join two hemshech maamarim, and the stage refuses pieces whose ordinal marks differ (`כי_תשמע_1` / `_2`: 1 refusal, neither placed).
- A recording placed by its own title gets the group's piece. If the group has none, a new piece is minted in the existing grammar, `piece:<rebbe>:<year>:<opening words>`, with `sid_method` set to the method (27). The sid of an existing recording piece wins over a minted one.
- An otzer recording whose piece was only `none`/`dibur_only` takes the method of the group that placed that piece.
- The pieces gain the following, when they lack them:
  - `work`. A `recordings` work the list agrees with is confirmed: `work_method` becomes the source method.
  - `year`.
  - `volume`.
  - `ext_ord`: the book order.
  - `ext_url`: chabad.org preferred, then chabadlibrary.
  - `ext_refs`: every entry, with src, list, ext_id, url and method.

## Before and after

| | before (d1-6) | after (d1-7) |
|---|---|---|
| recordings with a piece | 8,410 | **[V]** 8,966 |
| pieces | 1,044 | 1,071 (27 minted; 2 joins) |
| pieces with a work | 707 | 854 |
| pieces with a year | 688 | 715 |
| pieces with an external url | 0 | 424 (329 chabad.org) |
| pieces with a volume / a book order | 0 | 227 / 467 |
| Torah Ohr / Likkutei Torah pieces with their order in the book | 0 | 177 of 291 |
| English maamar titles of 5710–5733 with a piece | 50 of 435 | 421 (371 by transliteration) |
| Melukat recordings with a piece / on a Melukat entry | 2,566 / — | 2,566 / 2,310 of 2,579 |

Recordings by `piece_method`:
- otzer `dibur_only` fell from 1,287 to 887;
- otzer `none` fell from 769 to 524;
- HM `hm_title` fell from 124 to 116; those recordings moved to `hm_lehavin`, 8 (owner decision 2, [maamarim.md](maamarim.md)).

The rest are new methods; their counts are in the matching table above.

## Melukat alignment (pipeline d1-8)

chabadlibrary's Melukat entries had no openings in d1-7, so the two Melukat lists (chabad.org 211 maamarim, chabadlibrary 211 maamarim and 3 notes, the same maamarim) were zipped in book order within a year (`seq_year`), only where both lists have the same count in that year: 152 of 211 pairs. The owner approved capturing their first pages (2026-12-11): `chabadlibrary/scripts/fetch.py melukat`, 214 requests at 2.5 s, all HTTP 200 (C3 in [chabadlibrary/raw/README.md](../../chabadlibrary/raw/README.md)). `rules.opening_words` reads 212 of the 214 (Melukat marks the first word in bold after a `הנחה` line, or with a drop cap after two heading lines; the other 2 are a note and a page that opens with a summary line).

`link` now pairs the two lists by opening and year first, then zips what is left:

| | d1-7 | d1-8 |
|---|---|---|
| Melukat maamarim paired across the two lists | 152 (`seq_year`) | **[V]** 210: `opening_year` 189, `opening_seq_year` 12, `opening_seq_book` 5, `seq_year` 4 |
| unpaired | 59 | 1 (`יו"ט של ר"ה` 5732/5733, above) |

The openings also showed that **10 of the 152 `seq_year` pairs were wrong**: in 5731, 5737 and 5727 the two lists order the year's maamarim differently (5731: ארבעה ראשי שנים, פדה בשלום, אמר ר' אלכסנדרי, וידבר אלקים, באתי לגני rotated by one; 5737: באתי לגני, הנני ממטיר, ואלה שמות; 5727: רני ושמחי / הפך ים ליבשה swapped). The other 4 `seq_year` pairs whose openings do not agree are right: `כנשר יעיר` / `כנשר יאיר` (spelling), `באתי לגני` 5711 (chabadlibrary's first line is the preface `כותב כ"ק מו"ח אדמו"ר`), `דבר אל כל עדת` / `דבר אל..קדושים תהיו`, `וידבר ה' אל משה גו' זאת` / `וידבר זאת חוקת`.

What it changed, **[V]** against d1-7: pieces with a volume 227 → 274 (a Melukat piece takes its chabadlibrary part), entries with a piece 739 → 792, recordings with a piece 8,966 → 8,967, pieces placed by `chabadorg_title_year` 146 → 147 and `cl_opening_year` 40 → 41, works confirmed by a list 193 → 195. The new matches: `piece:rebbe:5739:אמר_ר_אושעיא` (no work before; now Melukat, chabad.org 3140417, by the `א"ר` abbreviation), `piece:rebbe:5721:דבר_אל_כל` (Melukat confirmed, chabad.org 3140509), `piece:rebbe:5732:יוט_של_רה` (its list work is now Melukat, chabadlibrary 1500360004, not Toras Menachem). Recordings: one more HM recording placed by `chabadorg_title_year`, one otzer `dibur_only` upgraded. The translit count stays 431. Code: `ext_sources.link`; tests `test_melukat_link` in `scripts/test_ext_sources.py`.

## The 266 pieces whose work came from their recordings

These are the pieces whose `work_method` was `recordings` in d1-6 (owner question 4):

| work | confirmed by a list | the list files it elsewhere | no list entry |
|---|---|---|---|
| sefer_hamaamarim (the Rebbe's, by year) | 0 | 13 (in Toras Menachem) | 195 |
| sefer_hamaamarim_melukat | 43 (`chabadorg_title_year`) | 2 (found in Toras Menachem, not Melukat) | 5 |
| toras_menachem | 3 (`cl_opening_year`) | 1 (Melukat: באתי לגני 5719) | 1 |
| kuntresim | 0 | 2 (Melukat: בורא ניב שפתים 5748, לך אמר ליבי 5720) | 0 |
| maamarei_admur_hazaken | 0 | 0 | 1 |

That is 46 confirmed. The 13 Sefer HaMaamarim pieces "filed elsewhere" are not a contradiction. The Rebbe's Sefer HaMaamarim by year and Toras Menachem are two compilations of the same maamarim, and chabadlibrary lists the second; it has no Sefer HaMaamarim-by-year book. Those pieces keep `work_method` `recordings` and gain `work_list` `toras_menachem`. The five Melukat/kuntresim cases are real disagreements, and they keep the recordings' work. Under owner decision 4, all of them are filed under their work.

## Hemshech lists: review rows, no edits

`vocab/hemshechim.json` is the owner's hand-made list, and this stage does not edit it. Where a source differs, the review stage gets a `hemshech_source_diff` row (`override_file` `data/vocab/hemshechim.json`). **[V]** 194 (189 since 2026-12-22, below) rows:

| override_key | rows | what differs |
|---|---|---|
| `hemshech:<h>/<entry>` | 18 | the crosswalk says our entry differs from its מפתח row (occasion, order, two maamarim in one entry, or no row) |
| `hemshech:samach-vav/toc:<n>` | 19 | a מפתח row no entry of ours references |
| `hemshech:ayin-beis/toc:<n>` | 54 | the same, for Ayin-Beis |
| `hemshech:ayin-beis/cl:<id>` | 103 | a chabadlibrary Ayin-Beis maamar our list lacks, or one of ours chabadlibrary lacks |

## 2026-12-22: years, parshiyos and hand links

Found by the check in [../../texts/docs/data-errors.md](../../texts/docs/data-errors.md). Tests: `scripts/test_ext_sources.py`.

- **Years** (`ext_year`, from the heading). `ש"ת` before a year is Shabbos Teshuvah, not 5700, and `עתר"ו` is 5676. **[V]** 12 Ayin-Beis entries changed: `ש"ת, תרד"ע` 5700 → 5674, `ש"ת, העת"ר` → 5675, ten of `עתר"ו` → 5676.
- **Parsha** (`Matcher.place`). A Torah Or or Likkutei Torah entry whose section is another parsha than the recordings' is refused. Before, a maamar whose opening the list has once took that entry wherever it stood: `piece:torah_or:0:להבין_ביאור_הדברים` (Toldos) was linked to Ki Sisa's 7441012, and has no link now. `כי תשא הוספות` counts as Ki Sisa. This is the one piece that lost a link.
- **A label given by hand** in `overrides/pieces.json` may end in what tells the maamar apart, `מים רבים (תולדות)`. For those labels only, the closing brackets are left out when the words are compared, and the parsha chooses the entry (7440885).
- **Melukat before Toras Menachem** when a Melukat piece fits entries in both.
- **By hand**: `ext` in `overrides/pieces.json` names the entries, 3 pieces. וידבר אלקים 5675 (chabadlibrary 3601330098: a maamar of Shavuos opens with the same words), זאת חוקת 5729 (chabad.org 3140534: the words fit another maamar of that year better) and יו"ט של ר"ה 5733 (chabad.org 3140359 with chabadlibrary 1500360004, which the two lists put in two years).
- **Ayin-Beis**: with the year 5675 corrected in `vocab/hemshechim.json`, ויגש, יהודה אתה, ואלה שמות and מצה זו match by opening and year, and with וידבר אלקים on its own the 5 `hemshech_source_diff` rows of these maamarim closed (194 → 189).

**[V]** Entries with a piece 797 → 810. Pieces with a url 429 → 441, of 1,268: 16 new (the 5 of Ayin-Beis, 9 maamarim split off by hand, and אלה פקודי and ראו כי ה' under Likkutei Torah), one lost, and three ids that had one were joined to others.

## Examples

Right:
- `VeNacha Oluv (5714)` → `piece:rebbe:5714:ונחה_עליו` (`chabadorg_translit_year`).
- `Bosi LeGani (5724)` → `piece:rebbe:5724:באתי_לגני`.
- `Boruch SheAsah`, `uLecachtem`, `Ki Na'ar` resolve the same way (test cases).
- Joined: `piece:rebbe:5740:מרגלא_בפומי_דרבא` + `מרגלא_בפומיה_דרבא` (one chabad.org article). Also joined: `piece:sefer_hamaamarim_melukat:0:ארבעה_ראשי_שנים` + `piece:rebbe:5731:ארבעה_ראשי_שנים`.
- Torah Ohr's `כי תשמע` (א) and (ב) stay two pieces: the ordinal guard refuses the join.

Refused (by test): `Sholom` against {שלום רב, שלם} (two exact candidates); `זה היום מסלול` against `זה היום תחלת`; `כי מראש` against nothing passing.

Doubtful:
- `Zos Chukas (5729)` landed on the existing `piece:rebbe:5729:זאת_חוקת`, while `Vayedaber Zos Chukas HaTorah` minted `piece:rebbe:5729:וידבר_זאת_חוקת` (one piece since 2026-12-22). d1-7 guessed one maamar; the lists show two of 5729 (Parshas Parah and 12 Tammuz), and the first piece's recordings carry both dates. An owner to-do: [maamarim.md](maamarim.md) "To do", item 2.
- `פדה בשלום נפשי` has single-recording pieces minted in several years. Each is right if the year is.
- `piece:rebbe:5720:לך_אמר_ליבי` keeps work `kuntresim`; its list entry is Melukat.

## What is left, and why

- 14 English titles of ≤5733 are not placed: `B'Chof Hei B'Kislev` (5716) and similar. The opening is spelled with letter names (Chof Hei = כ"ה), which the transliteration does not read. Owner to-do 3 in [maamarim.md](maamarim.md).
- `Bosi LeGani 5744` / `5745`: no list in the repo covers those years past Melukat's entries. Owner to-do 4.
- (Paired by hand since 2026-12-22: `piece:rebbe:5733:יוט_של_רה`.) Melukat: 1 of 211 maamarim is not paired across the two lists: `יו"ט של ר"ה` said on ליל ערב ר"ה תשל"ג. chabadlibrary's heading names 5732 first (`כ"ט אלול ה'תשל"ב, ליל ערב ראש השנה ה'תשל"ג`), chabad.org files it under 5733. Its piece takes the chabadlibrary entry (`piece:rebbe:5732:יוט_של_רה`, Melukat). See "Melukat alignment".
- Torah Ohr / Likkutei Torah: 114 of 291 pieces have no order. Their openings match no leaf uniquely, usually a biur or a second maamar with the same opening in that parsha. Owner to-do 5 (chabadlibrary column pages).
- chabadlibrary Toras Menachem: 877 of 1,054 Toras Menachem entries match no piece. Most are maamarim nobody in the two archives teaches.
