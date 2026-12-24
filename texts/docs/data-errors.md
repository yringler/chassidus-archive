# Mistakes in the archive's data that the links brought up

Found on 2026-12-22, when the archive's ids were matched to the tables of contents of chabad.org and chabadlibrary.org. They were read from titles, file names and headings; nobody listened. **Fixed the same day**, except for the rows under "Still open". Each fix is in the script, vocabulary or override that builds `unified/data/`, never in the output.

In all, 151 recordings changed maamar or sicha (2477 now has none, and 83 got its first), 1,053 got, lost or changed a Melukat volume, and 14 changed parsha. There were 1,266 maamarim and sichos, and there are as many now: 24 ids went and 24 came. No recording was added or removed.

The rules are described in [sections.md](../../unified/docs/sections.md) section 7 (sefer, parsha, volume, sicha), [maamarim.md](../../unified/docs/maamarim.md) "Splits and joins" and [external-sources.md](../../unified/docs/external-sources.md) "2026-12-22". "Override" below means a hand decision, with its reason, in `unified/data/overrides/recordings.json` (18) or `pieces.json` (26, two of them from before).

## Fixed

| What was wrong | Now | How |
|---|---|---|
| Ayin-Beis ויגש, יהודה אתה, ואלה שמות, מצה זו: listed under 5673 | 5675, after the maamarim of 5673 | `vocab/hemshechim.json` |
| `piece:hemshech_ayin_beis:0:ואלה_שמות_העתר` held two maamarim | וידבר אלקים (1186–1188) has its own piece and section, linked to chabadlibrary 3601330098, and its parsha is Va'era, not Shemos | `vocab/hemshechim.json`; link and parsha by override |
| 1045691, titled תרח״צ, was under 5692 | `piece:rayatz:5698:תקעו_בחודש_שופר` | override |
| 2477, a class on the Sefas Emes, was a maamar of the Maharash | no piece | override |
| Rayatz 5703 יו״ט של ר״ה (19) and יום טוב של ראש השנה; 5687 קרוב השם (4) and קרוב הוי׳ לכל: one maamar, two ids | one each | override, joins |
| `ext_maamarim`: 5700 (or, twice, 5675) for Ayin-Beis headings with ש״ת (Shabbos Teshuvah) or עתר״ו | 12 entries: 5674 (1), 5675 (1), 5676 (10) | rule |
| `piece:torah_or:0:להבין_ביאור_הדברים` (Toldos) was linked to a maamar of Ki Sisa | no link: neither list has it under these words | rule |
| Torah Or מים רבים mixed Noach and Toldos | the 10 of Toldos are `מים_רבים_תולדות` | override, split |
| Likkutei Torah צו את בני ישראל mixed two of Pinchas | 3 are `צו_את_בני_ישראל_ב` | override, split |
| Likkutei Torah ביום השמיני עצרת mixed Sukkos and Shemini Atzeres | 4 are `ביום_השמיני_עצרת_דרושים_לשמיני_עצרת` | override, split |
| Likkutei Torah וידבר ה׳ (Bamidbar) held 2 of Chukas, and Bamidbar's own had two ids | the 2 are under `וידבר_וגו_זאת`; Bamidbar's are one | override |
| Torah Or, Pekudei (11 recordings): it is Likkutei Torah's | `piece:likkutei_torah:0:אלה_פקודי`, with otzer's 23 | rule |
| Likkutei Torah, Parshas Zachor (4): זכור את אשר is Torah Or's | Torah Or, Tetzaveh | rule |
| 280–283, שוש תשיש, were under Vayikra | parsha and section Tazria | override |
| 276–283, אדם כי יקריב (4) and שוש תשיש (4), were on a להבין הטעם of their own because of HM's folder; their titles and file names name the maamar | moved to אדם כי יקריב and שוש תשיש (owner, 2026-12-22) | override |
| `piece:rebbe:5729:זאת_חוקת` was linked to the maamar of Parshas Parah | Melukat's, chabad.org 3140534; its second id is gone (81 recordings) | override |
| Likkutei Sichos v16_09-06 | v8 (2504, 2505: `לקו״ש ח״ח`) | rule |
| v28_devarim, v25_vaera_1, v25_shemos_1 | v29_devarim, v26_vaera_1, v26_shemos_1 | override |
| v19_12-19 | v19_12_1 (Elul, sicha 1) | rule |
| v4_10-12_12 | v4_10-12 | rule |
| v20_03-19 mixed two sichos | the 6 titled `י״ט כסלו ב׳` are v20_03-19_2 | rule |
| v7_07-15, v25_03-25, v28_masei each held another sicha | 2176 is v7_07-22, 49209 is v25_04-02, 47957 is v28_matos-masei | override |
| v29_ki_seitzei mixed two sichos | 1045994–96 are v29_ki_seitzei_3, 25720 is v29_ki_seitzei_2 | rule; override |
| 5733 באתי לגני mixed otzer's מאמר א׳ and מאמר ב׳ | 1004707–09 are `באתי_לגני_מאמר_ב` | override, split |
| יו״ט של ר״ה, 5732 and 5733: one maamar | `piece:rebbe:5733:יוט_של_רה` (15 recordings) | override |
| Sefer HaMaamarim Melukat: volumes of two editions | the four-volume edition for all | rule |

The same check, run over every recording of Torah Or and Likkutei Torah, found more of the same kind, and these are fixed too:

- 4034 ראו כי ה׳ (Beshalach) is Likkutei Torah's, not Torah Or's: its file name says so (rule).
- 26083 הנה אברם (Lech Lecha) and 83 בחודש השלישי (Yisro) are Torah Or's, as their file names say. The first was under both sefarim, with a maamar of Likkutei Torah; the second had no sefer and no maamar (override).
- 26478 and 47610, ויאמר יעקב, are only in Vayishlach, not also in Lech Lecha (rule).
- Second maamarim that sat with the first: בעצם היום הזה of Lech Lecha (2), כי ביום הזה ב (1), ושאבתם מים בששון א (2), בהעלותך את הנרות ב (9), אם בחוקותי תלכו ב (1), תקעו בחדש שופר ב (1); and אלה מסעי, whose three are now א, ב and ג (override, splits).
- Torah Or ויאמר ה׳ was one id for three maamarim: Noach (1004141), Shemos (1008718), Va'era (1006325–26) (override).

`unified/scripts/verify.py` now checks this (`check_tolt_pieces`): the recordings of one maamar of Torah Or or Likkutei Torah may name only one parsha's section, and only one number (`(א)`, `הב'`). On the data from before the fixes it fails 14 times, 7 of each; now it passes. It sees only what sections and titles say, so it cannot find the first rows below.

The recordings of video.chasidut.net and YouTube get their maamar from these same pieces, so they moved with them (`chasidut/scripts/archive_place.py`; rule and counts in [archive-ingest.md](../../chasidut/docs/archive-ingest.md)). 29 moved to the right maamar, 16 that had none got one, 32 kept theirs and got its section, and 4 lost theirs (below).

## Fixed from the transcripts (2026-12-24)

35 classes on Torah Or read another maamar than the catalogs gave them. The table, the evidence and where the catalogs' own words are kept: [follow-torah-or.md](follow-torah-or.md) "What it found in the catalogs".

## Not a mistake

otzer's 21 recordings of the four 5675 maamarim keep `year` 5672: it is the year otzer gives the whole hemshech, and a recording says what its source says. The maamar's own year, 5675, is in `pieces/`.

## Old page addresses

The pages of maamarim and sections that were joined, split or renamed no longer exist, and nothing redirects from them (owner, 2026-12-22: no redirects).

## Still open

The transcripts will probably settle these (owner, 2026-12-22): they are item 1 of [annotations/TODO.md](../../annotations/TODO.md), with the maamarim each could be. 1003182 left this table on 2026-12-22: its title says (הראשון), the first, and that is where it is.

| Recording or id | What is not known |
|---|---|
| 48847, 47442, 47949, 45297, 48379 | HM titles them only `Likutei Torah`, and the file names (`001_5_`) say nothing. Each stays with the maamar its opening gave: ושאבתם מים בששון, בהעלותך את הנרות, צו את בני ישראל, וידבר ה׳ and תקעו בחדש שופר. Each of those openings has a second maamar. Somebody has to listen. |
| 2212, 1003551–1003553 | ביום השמיני עצרת of Shemini Atzeres: Likkutei Torah has two there and no title says which. No link. |
| chasidut.net 14810, 14812, 14814, 14815 | אלה מסעי with no number; Masei has three. No maamar is set (they were on the undivided one). |
| 6482 | HM's באתי לגני of 10 Shevat 5733: which of the two of that year. It stays with מאמר א׳. |
| 1045773–1045780 | Likkutei Sichos 20, 19 Kislev, with no number (7 recordings). They stay apart from sicha 2. |
| `piece:rebbe:5729:זאת_חוקת`, 13 otzer recordings (1002532–43, 1009450) | otzer calls them Melukat but tags them Parshas Parah. Melukat has only the maamar of Chukas-Balak, so they stay there. |
