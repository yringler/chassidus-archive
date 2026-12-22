# Mistakes in the archive's data that the links brought up

Found on 2026-12-22, when the archive's ids were matched to the tables of contents of chabad.org and chabadlibrary.org. Agents reported them from titles, file names and headings; nobody listened. **None is fixed yet.** Each is fixed in the script or vocabulary that builds `unified/data/`, not in the output.

| Id or file | What is wrong |
|---|---|
| `unified/data/vocab/hemshechim.json`: ויגש, יהודה אתה, ואלה שמות, מצה זו | listed under 5673 and marked uncertain; chabadlibrary's headings and our titles say העת״ר, 5675 |
| `piece:hemshech_ayin_beis:0:ואלה_שמות_העתר` | holds two maamarim (3601330097 and 3601330098) |
| `piece:rayatz:5692:תקעו_בחודש_שופר` | its one recording (1045691) is titled תרח״צ: it belongs to `piece:rayatz:5698:תקעו_בחודש_שופר` |
| `piece:maharash:5631:קדושים_תהיו` | its recording (2477) is titled שפת אמת: probably the Sefas Emes, not the Maharash |
| Rayatz 5703 יו״ט של ר״ה and יום טוב של ראש השנה; 5687 קרוב השם and קרוב הוי׳ | probably one maamar under two ids |
| `unified/data/ext_maamarim` | the year 5700 for Ayin-Beis headings that say ש״ת (Shabbos Teshuvah) or עתר״ו (5676) |
| `piece:torah_or:0:להבין_ביאור_הדברים` | `ext_refs` leads to Ki Sisa; the recording is on Toldos. Left out of `links/` |
| Torah Or מים רבים; Likkutei Torah צו את בני, ביום השמיני עצרת, וידבר ה׳ | each mixes two maamarim |
| Torah Or, Pekudei; Likkutei Torah, Parshas Zachor | each belongs to the other sefer |
| Likkutei Torah שוש תשיש | under Vayikra; it is in Tazria |
| `piece:rebbe:5729:זאת_חוקת` (78 recordings) | `ext_refs` leads to another maamar of that year; `links/rebbe.jsonl` has the right one |
| Likkutei Sichos v16_09-06, v28_devarim, v25_vaera_1, v25_shemos_1 | the volume: titles or file names say 8, 29, 26 and probably 26 |
| Likkutei Sichos v19_12-19, v4_10-12_12 | a number read as a day: the first is Elul (א), and in the second 12 is part of the date |
| Likkutei Sichos v20_03-19, v7_07-15, v25_03-25, v28_masei, v29_ki_seitzei | each mixes recordings of different sichos |
| 5733 באתי לגני | mixes two maamarim |
| יו״ט של ר״ה 5732 and 5733 | one maamar under two years |
| Sefer HaMaamarim Melukat, volume sections | mix the 4-volume and the 6-volume edition |
