# Transcript priority

Which recordings a transcript would settle the most taxonomy questions for. Data: `data/transcript_priority/` (one row per recording with a reason, key `rid`); code: `scripts/transcripts.py`.

## Scoring

Each open question sits on one representative recording: an otzer class's first part, a pair's first `rid`, a series' first file. Per reason *r* on a row:

- *W_r*: the SPEC §7 weight;
- *T_r*: trust, how far the opening minutes of a transcript settle that reason;
- *lev_r*: the number of recordings the answer settles (`reason_leverage`).

`score` = Σ_r W_r · T_r · (1 + log2 lev_r). One big reason no longer multiplies the small ones on the same row (the first version used gain × the largest leverage, which put whole unplaced series on top). `gain` = Σ_r W_r · T_r, `leverage` = the largest lev_r, `rank` by score, then `rid`. `need` is the strongest of the row's needs: `full` > `first_2min_both` > `first_2min`.

Dropped before scoring:
- `series_unplaced` when the representative file already has a work and a section or piece: its title places it, and a transcript would not say which HM series it is. This drops every series_unplaced reason today; the 26 unplaced otzer series (YK's 6718–6756 Tanya set among them, series 1006718) stay listed in `summary.json` `series_unplaced`.
- `no_section` when the file has a piece or a ד"ה in its title (the maamar is named).

## Reasons

| Reason | What a transcript resolves | W | T | need | rows | hours |
|---|---|---|---|---|---|---|
| `dup_ambiguous` | Whether a tier-B cross-site pair is one recording (per otzer class with tier-B files) | 5 | 1.0 | first_2min_both | 421 | 228.7 |
| `hm_credit_no_match` | Which HM item, if any, a credited otzer file is (per class) | 4 | 0.8 | first_2min | 53 | 37.3 |
| `speaker_conflict` | Who is speaking, where a file name, ID3 or identical bytes disagree with the catalog | 5 | 0.5 | first_2min | 57 | 37.7 |
| `speaker_unknown` | Speaker of an otzer no-speaker class or an HM author-0 item that is not a niggun (2026-12-22: a transcript of a song names no speaker) | 2 | 0.5 | first_2min | 2,243 | 188.3 |
| `speaker_identity` | Whether two HM authors (Piekarski 14/70, Wolosow 217/218) are one person | 4 | 0.5 | first_2min_both | 2 | 1.4 |
| `piece_dibur_only` | Which year's maamar it is (words match an HM piece, year or owner does not, or several do) | 3 | 1.0 (0.3 with ד"ה) | first_2min | 465 | 345.8 |
| `piece_unmatched` | Which maamar or sicha it is | 3 | 1.0 (0.3 with ד"ה) | first_2min | 263 | 192.5 |
| `no_work` | The sefer being taught | 2 | 1.0 | first_2min | 3,708 | 1,620.0 |
| `no_section` | The chapter or section being taught | 1 | 1.0 | first_2min | 2,834 | 874.4 |
| `lang_suspect` | Spoken language (a lang_conflict pair, or a language_series review row) | 3 | 0.25 | first_2min | 35 | 31.4 |
| `series_unplaced` | Which HM series an otzer series with no tier-A file belongs to | 4 | 0.5 | first_2min | 0 | 0 |
| `near_dup_within` | Same lecture or different, for a within-site near pair | 2 | 0.8 | first_2min_both | 68 | 60.0 |
| `possible_mislabel` | Which section a near pair filed in two places really is | 3 | 1.0 | full | 19 | 13.0 |

Rows: 9,806. Need: first_2min 9,296, first_2min_both 491, full 19. Hours count each row's representative file once per reason.

2026-12-22: niggunim (`genre:niggun` and no genre of speech, `../../transcripts/scripts/lang_apply.py` `is_niggun`) no longer get `speaker_unknown`: it fell from 2,242 rows to 568 (57.1 h), and the table from 8,839 rows to 7,168 (need first_2min 6,900, first_2min_both 257, full 11). The counts above are from an earlier build.

**Kept elsewhere, because they come from projects built after this one:** `event_parts.to_settle` in chasidut's and ytchassidus's `data/archive_ids.json` (one evening or two), and `farbrengens.to_settle` in yoelchazara's (73 HM chazaras whose farbrengen rests on a file name; [docs](../../yoelchazara/docs/archive-ingest.md)). The bulk transcription queue takes all of them before the rows here.

## Top 100

| rank | rid | score | reasons (leverage) | need | title |
|---|---|---|---|---|---|
| 1 | 1006568 | 37.746 | dup_ambiguous 21, no_work 21 | first_2min_both | מצות ידיעת השם – חלק א' |
| 2 | 1006629 | 28.54 | hm_credit_no_match 20, no_work 27 | first_2min | משיח ותחיית המתים – חלק א' |
| 3 | 1005739 | 24.416 | dup_ambiguous 8, piece_dibur_only 15 | first_2min_both | המשך תרס"ו ד"ה ויולך ה' מסלול אחרת – חלק א' |
| 4 | 1012885 | 24.126 | dup_ambiguous 8, piece_dibur_only 12 | first_2min_both | המשך תרס"ו ד"ה יום טוב של ר"ה – חלק א |
| 5 | 1005793 | 23.502 | dup_ambiguous 13 | first_2min_both | המשך תרס"ו ד"ה אלה תולדות נח – חלק ב' |
| 6 | 1009626 | 22.297 | dup_ambiguous 11 | first_2min_both | המשך תרס"ו ד"ה זאת חוקת – חלק ב' |
| 7 | 1005754 | 22.155 | dup_ambiguous 6, piece_unmatched 13 | first_2min_both | המשך תרס"ו ד"ה ושבתה הארץ – חלק א' |
| 8 | 1000656 | 20.85 | dup_ambiguous 9 | first_2min_both | דרך מצותיך שורש מצות התפילה – חלק ט"ו |
| 9 | 1012945 | 20.85 | dup_ambiguous 9 | first_2min_both | ד"ה באתי לגני תשל"א – חלק ב' |
| 10 | 1005810 | 20.363 | dup_ambiguous 5, piece_dibur_only 9 | first_2min_both | המשך תרס"ו ד"ה ויאמר ה' לך לך – חלק א' |
| 11 | 1006596 | 20.0 | dup_ambiguous 8 | first_2min_both | ישראל ואורייתא – חלק ז' |
| 12 | 1007485 | 19.272 | hm_credit_no_match 13, piece_dibur_only 13 | first_2min | לקוטי תורה פרשת ברכה ד"ה מזמור שיר (השני) – חלק א' |
| 13 | 1002627 | 19.037 | dup_ambiguous 7 | first_2min_both | ספר המאמרים מלוקט ד"ה פדה בשלום תשכ"ו – חלק א' |
| 14 | 1005337 | 19.037 | dup_ambiguous 7 | first_2min_both | דרך מצותיך מצות אחדות השם – חלק ג' |
| 15 | 1009619 | 19.037 | dup_ambiguous 7 | first_2min_both | ספר המאמרים תרס"ה ד"ה וכל העם רואים – חלק א' |
| 16 | 1011118 | 18.798 | hm_credit_no_match 12, piece_unmatched 12 | first_2min | ספר המאמרים תרנ"ט ד"ה החלצו – חלק א' |
| 17 | 1006213 | 18.6 | dup_ambiguous 4, piece_dibur_only 8 | first_2min_both | המשך תער"ב ד"ה ואלה שמות העת"ר – חלק א' |
| 18 | 1006757 | 18.095 | dup_ambiguous 3, no_work 3 | first_2min_both | הקשר בין תורת הסוד והגאולה – חלק א' |
| 19 | 1001950 | 17.925 | dup_ambiguous 6 | first_2min_both | קונטרס עץ החיים – חלק ט"ו |
| 20 | 1002504 | 17.925 | dup_ambiguous 6 | first_2min_both | ספר המאמרים מלוקט ד"ה גל עיני תשל"ז – חלק ב' |
| 21 | 1005678 | 17.925 | dup_ambiguous 6 | first_2min_both | ספר המאמרים תרס"ה ד"ה וכל העם רואים את הקולות – חלק א' |
| 22 | 1006010 | 16.938 | dup_ambiguous 3, piece_dibur_only 11 | first_2min_both | המשך תרס"ו ד"ה יו"ט של ראש השנה – חלק א' |
| 23 | 1002079 | 16.61 | dup_ambiguous 5 | first_2min_both | ספר המאמרים מלוקט ד"ה אני לדודי תשכ"ו – חלק א' |
| 24 | 1006143 | 16.61 | dup_ambiguous 5 | first_2min_both | המשך תרס"ו ד"ה בשעה שהקדימו תרס"ז – חלק ב' |
| 25 | 1007583 | 16.61 | dup_ambiguous 5 | first_2min_both | תורה אור פרשת וארא ד"ה וארא אל אברהם – חלק ט"ו |
| 26 | 20108 | 16.5 | no_work 4, speaker_conflict 4, speaker_unknown 4 | first_2min | א חסידישע דאווענען |
| 27 | 1006542 | 15.915 | dup_ambiguous 3, piece_unmatched 5 | first_2min_both | ספר המאמרים מלוקט ד"ה וחזקת תשכ"ח – חלק א' |
| 28 | 1009610 | 15.915 | dup_ambiguous 3, piece_dibur_only 5 | first_2min_both | ספר המאמרים עטר"ת ד"ה וירח ה' – חלק א' |
| 29 | 1012866 | 15.915 | dup_ambiguous 3, piece_unmatched 5 | first_2min_both | המשך תרס"ו ד"ה החודש – חלק א |
| 30 | 26466 | 15.615 | no_work 1, speaker_identity 56 | first_2min_both | Torah Ohr - Vayishlach  |
| 31 | 102 | 15.51 | speaker_identity 108 | first_2min_both | אלה פקודי - ג. - #1 |
| 32 | 1006158 | 15.251 | dup_ambiguous 3, piece_unmatched 3 | first_2min_both | המשך תרס"ו ד"ה תקעו תרס"ז – חלק א' |
| 33 | 1002469 | 15.0 | dup_ambiguous 4 | first_2min_both | ספר המאמרים מלוקט ד"ה ביום עשתי עשר תשל"א – חלק ו' |
| 34 | 1002864 | 15.0 | dup_ambiguous 4 | first_2min_both | ספר המאמרים מלוקט ד"ה גדול יהיה תשכ"ב – חלק ג' |
| 35 | 1005702 | 15.0 | dup_ambiguous 4 | first_2min_both | ספר המאמרים תרס"ה ד"ה נשא את ראש – חלק ד' |
| 36 | 1008373 | 14.0 | dup_ambiguous 2, no_work 2 | first_2min_both | סוד החמור שמלך המשיח עתיד להגלות עליו – חלק א' |
| 37 | 1001925 | 12.925 | dup_ambiguous 3 | first_2min_both | ספר המאמרים תרס"ב ד"ה וירד השם על הר סיני – חלק ג' |
| 38 | 1002436 | 12.925 | dup_ambiguous 3 | first_2min_both | ספר המאמרים מלוקט ד"ה בראשית ברא תשל"ח – חלק א' |
| 39 | 1002642 | 12.925 | dup_ambiguous 3 | first_2min_both | ספר המאמרים מלוקט ד"ה פתח אליהו תשט"ו – חלק ו' |
| 40 | 1002847 | 12.925 | dup_ambiguous 3 | first_2min_both | ספר המאמרים מלוקט ד"ה אני לדודי תשכ"ו – חלק א' |
| 41 | 1005782 | 12.925 | dup_ambiguous 3 | first_2min_both | המשך תרס"ו ד"ה כי המצוה – חלק ג' |
| 42 | 1006125 | 12.925 | dup_ambiguous 3 | first_2min_both | המשך תרס"ו ד"ה ושבתה הארץ – חלק ב' |
| 43 | 1006201 | 12.925 | dup_ambiguous 3 | first_2min_both | המשך תער"ב ד"ה שופטים – חלק ב' |
| 44 | 1006208 | 12.925 | dup_ambiguous 3 | first_2min_both | המשך תער"ב ד"ה ועתה ישראל – חלק ב' |
| 45 | 1006245 | 12.925 | dup_ambiguous 3 | first_2min_both | תניא פרק ח' – חלק א' |
| 46 | 1006401 | 12.925 | dup_ambiguous 3 | first_2min_both | ליקוטי תורה שיר השירים ד"ה קול דודי – חלק ט' |
| 47 | 1009257 | 12.925 | dup_ambiguous 3 | first_2min_both | תורה אור פרשת בא ד"ה בעצם היום הזה – חלק א' |
| 48 | 1012789 | 12.925 | dup_ambiguous 3 | first_2min_both | זאת חוקת התורה תשכ"ט – חלק ב |
| 49 | 1012970 | 12.925 | dup_ambiguous 3 | first_2min_both | המשך תרס"ו ד"ה כי עמך – חלק ב |
| 50 | 1006293 | 12.59 | hm_credit_no_match 4, piece_dibur_only 5 | first_2min | המשך תרס"ו ד"ה אלה הדברים – חלק א' |
| 51 | 1006590 | 12.571 | no_work 39 | first_2min | ישראל ואורייתא – חלק א' |
| 52 | 1002354 | 12.184 | hm_credit_no_match 7 | first_2min | ליקוטי תורה פרשת אמור ד"ה ונקדשתי בתוך בנ"י – חלק א' |
| 53 | 1004007 | 12.0 | piece_unmatched 8 | first_2min | סידור עם דא"ח עבדים היינו – חלק א' |
| 54 | 1001550 | 11.519 | lang_suspect 267, piece_unmatched 19 | first_2min | ספר המאמרים תרנ"ז ד"ה וידעת (מאסקווא) – חלק א' |
| 55 | 19600 | 11.0 | no_work 2, speaker_conflict 2, speaker_unknown 2 | first_2min |  התוועדות ר''ח מנחם אב |
| 56 | 1006799 | 11.0 | dup_ambiguous 1, no_work 4 | first_2min_both | שיעור בהגדה של פסח – חלק א' |
| 57 | 1006662 | 10.63 | hm_credit_no_match 5 | first_2min | אמונה בענין שכר ועונש – חלק ד' |
| 58 | 48406 | 10.5 | no_section 4, speaker_conflict 4 | first_2min | 1-LeHuvin Inyan Neiros Chanuka (5726) |
| 59 | 48407 | 10.5 | no_section 4, speaker_conflict 4 | first_2min | 2-LeHuvin Inyan Neiros Chanuka (5726) |
| 60 | 48408 | 10.5 | no_section 4, speaker_conflict 4 | first_2min | 3-LeHuvin Inyan Neiros Chanuka (5726) |
| 61 | 48409 | 10.5 | no_section 4, speaker_conflict 4 | first_2min | 4-LeHuvin Inyan Neiros Chanuka (5726) |
| 62 | 48410 | 10.5 | no_section 4, speaker_conflict 4 | first_2min | 5-LeHuvin Inyan Neiros Chanuka (5726) |
| 63 | 1006810 | 10.4 | hm_credit_no_match 2, no_work 2 | first_2min | התפקיד של משה ואהרן – חלק א' |
| 64 | 1004287 | 10.033 | lang_suspect 60, piece_dibur_only 21 | first_2min | המשך תרס"ו ד"ה יו"ט של ר"ה – חלק א' |
| 65 | 1000266 | 10.0 | dup_ambiguous 2 | first_2min_both | דרך מצותיך מצות השבתת שאור ואכילת מצה – חלק ב' |
| 66 | 1001671 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים תש"ט ד"ה קול דודי – חלק ג' |
| 67 | 1001681 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים ת"ש ד"ה למרבה המשרה – חלק ג' |
| 68 | 1001909 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים תרס"ב ד"ה והר סיני עשן כולו – חלק ד' |
| 69 | 1002155 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה ואשה אחת תשמ"ו – חלק ב' |
| 70 | 1002172 | 10.0 | dup_ambiguous 2 | first_2min_both | תורה אור פרשת בראשית ד"ה להבין הטעם שנשתנה יצירת גוף האדם – חלק א' |
| 71 | 1002515 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה קדושים תהיו תשכ"א – חלק ג' |
| 72 | 1002532 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה זאת חוקת התורה תשכ"ט – חלק א' |
| 73 | 1002562 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה ואלה המשפטים תשמ"א – חלק ח' |
| 74 | 1002723 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק א' – חלק ג' |
| 75 | 1002899 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה כי ישאלך בנך תשל"ח – חלק א' |
| 76 | 1003883 | 10.0 | dup_ambiguous 2 | first_2min_both | קונטרס העבודה פרק ב' – חלק ז' |
| 77 | 1004821 | 10.0 | dup_ambiguous 2 | first_2min_both | אגרת הקודש סימן כ"ה – חלק א' |
| 78 | 1005909 | 10.0 | dup_ambiguous 2 | first_2min_both | קונטרס התפלה פרק י"א – חלק א' |
| 79 | 1006073 | 10.0 | dup_ambiguous 2 | first_2min_both | המשך תרס"ו ד"ה ויתן לך – חלק ב' |
| 80 | 1006115 | 10.0 | dup_ambiguous 2 | first_2min_both | המשך תרס"ו ד"ה כי עמך – חלק ה' |
| 81 | 1006152 | 10.0 | dup_ambiguous 2 | first_2min_both | המשך תרס"ו ד"ה כי המצוה – חלק ה' |
| 82 | 1006242 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק ז' – חלק א' |
| 83 | 1006244 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק ז' – חלק ג' |
| 84 | 1006248 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק ט' – חלק א' |
| 85 | 1006250 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק י' – חלק א' |
| 86 | 1006253 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק י"ב – חלק א' |
| 87 | 1006290 | 10.0 | dup_ambiguous 2 | first_2min_both | המשך תרס"ו ד"ה ומקנה רב – חלק ב' |
| 88 | 1006476 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה החודש תשמ"ז – חלק ב' |
| 89 | 1006485 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה ונחה תשי"ד – חלק ג' |
| 90 | 1006716 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה פדה בשלום תשל"ט – חלק א' |
| 91 | 1006807 | 10.0 | dup_ambiguous 2 | first_2min_both | לקוטי שיחות חלק ט"ז פרשת וארא שיחה ה' (האם המכות היו גם בחומר היולי) – |
| 92 | 1007537 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים תרס"ה ד"ה וכל העם רואים את הקולות – חלק א' |
| 93 | 1007544 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים תרס"ה ד"ה ואל מי תדמיוני – חלק ב' |
| 94 | 1007608 | 10.0 | dup_ambiguous 2 | first_2min_both | המשך תרס"ו ד"ה יום טוב של ראש השנה – חלק ט"ו |
| 95 | 1008691 | 10.0 | dup_ambiguous 2 | first_2min_both | סדר מועדי חודש תשרי ע"פ תורת החסידות – חלק ב' |
| 96 | 1009453 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה פדה בשלום תשמ"א – חלק א' |
| 97 | 1009615 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים עטר"ת ד"ה וידבר אלקים – חלק א' |
| 98 | 1010706 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה פדה בשלום תשכ"ב – חלק א' |
| 99 | 1012743 | 10.0 | dup_ambiguous 2 | first_2min_both | בשעה שעלה משה תשכ"ה – חלק ג' |
| 100 | 1013071 | 10.0 | dup_ambiguous 2 | first_2min_both | ד"ה וידבר אלקים תשכ"ח – חלק א |

## Note

Every recording gains from a transcript for other uses: search, summaries, tags, quotes. This list ranks only by what a transcript settles in the taxonomy.
