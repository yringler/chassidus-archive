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
| `dup_ambiguous` | Whether a tier-B cross-site pair is one recording (per otzer class with tier-B files) | 5 | 1.0 | first_2min_both | 445 | 247.2 |
| `hm_credit_no_match` | Which HM item, if any, a credited otzer file is (per class) | 4 | 0.8 | first_2min | 53 | 37.3 |
| `speaker_conflict` | Who is speaking, where a file name, ID3 or identical bytes disagree with the catalog | 5 | 0.5 | first_2min | 57 | 37.7 |
| `speaker_unknown` | Speaker of an otzer no-speaker class or an HM author-0 item | 2 | 0.5 | first_2min | 2,243 | 188.3 |
| `speaker_identity` | Whether two HM authors (Piekarski 14/70, Wolosow 217/218) are one person | 4 | 0.5 | first_2min_both | 2 | 1.4 |
| `piece_dibur_only` | Which year's maamar it is (words match an HM piece, year or owner does not, or several do) | 3 | 1.0 (0.3 with ד"ה) | first_2min | 455 | 338.5 |
| `piece_unmatched` | Which maamar or sicha it is | 3 | 1.0 (0.3 with ד"ה) | first_2min | 257 | 188.4 |
| `no_work` | The sefer being taught | 2 | 1.0 | first_2min | 3,708 | 1,620.0 |
| `no_section` | The chapter or section being taught | 1 | 1.0 | first_2min | 2,834 | 874.4 |
| `lang_suspect` | Spoken language (a lang_conflict pair, or a language_series review row) | 3 | 0.25 | first_2min | 35 | 31.4 |
| `series_unplaced` | Which HM series an otzer series with no tier-A file belongs to | 4 | 0.5 | first_2min | 0 | 0 |
| `near_dup_within` | Same lecture or different, for a within-site near pair | 2 | 0.8 | first_2min_both | 68 | 60.0 |
| `possible_mislabel` | Which section a near pair filed in two places really is | 3 | 1.0 | full | 19 | 13.0 |

Rows: 9,810. Need: first_2min 9,276, first_2min_both 515, full 19. Hours count each row's representative file once per reason.

## Top 100

| rank | rid | score | reasons (leverage) | need | title |
|---|---|---|---|---|---|
| 1 | 1006568 | 37.746 | dup_ambiguous 21, no_work 21 | first_2min_both | מצות ידיעת השם – חלק א' |
| 2 | 1006629 | 28.54 | hm_credit_no_match 20, no_work 27 | first_2min | משיח ותחיית המתים – חלק א' |
| 3 | 1005739 | 24.416 | dup_ambiguous 8, piece_dibur_only 15 | first_2min_both | המשך תרס"ו ד"ה ויולך ה' מסלול אחרת – חלק א' |
| 4 | 1012885 | 24.126 | dup_ambiguous 8, piece_dibur_only 12 | first_2min_both | המשך תרס"ו ד"ה יום טוב של ר"ה – חלק א |
| 5 | 1005793 | 23.502 | dup_ambiguous 13 | first_2min_both | המשך תרס"ו ד"ה אלה תולדות נח – חלק ב' |
| 6 | 1002627 | 22.927 | dup_ambiguous 7, piece_dibur_only 10 | first_2min_both | ספר המאמרים מלוקט ד"ה פדה בשלום תשכ"ו – חלק א' |
| 7 | 1009626 | 22.297 | dup_ambiguous 11 | first_2min_both | המשך תרס"ו ד"ה זאת חוקת – חלק ב' |
| 8 | 1005754 | 22.155 | dup_ambiguous 6, piece_unmatched 13 | first_2min_both | המשך תרס"ו ד"ה ושבתה הארץ – חלק א' |
| 9 | 1000656 | 20.85 | dup_ambiguous 9 | first_2min_both | דרך מצותיך שורש מצות התפילה – חלק ט"ו |
| 10 | 1012945 | 20.85 | dup_ambiguous 9 | first_2min_both | ד"ה באתי לגני תשל"א – חלק ב' |
| 11 | 1005810 | 20.363 | dup_ambiguous 5, piece_dibur_only 9 | first_2min_both | המשך תרס"ו ד"ה ויאמר ה' לך לך – חלק א' |
| 12 | 1006181 | 20.036 | dup_ambiguous 5, piece_dibur_only 7 | first_2min_both | המשך תער"ב ד"ה כי תצא – חלק א' |
| 13 | 1006596 | 20.0 | dup_ambiguous 8 | first_2min_both | ישראל ואורייתא – חלק ז' |
| 14 | 1009610 | 19.599 | dup_ambiguous 5, piece_dibur_only 5 | first_2min_both | ספר המאמרים עטר"ת ד"ה וירח ה' – חלק א' |
| 15 | 1007485 | 19.272 | hm_credit_no_match 13, piece_dibur_only 13 | first_2min | לקוטי תורה פרשת ברכה ד"ה מזמור שיר (השני) – חלק א' |
| 16 | 1005337 | 19.037 | dup_ambiguous 7 | first_2min_both | דרך מצותיך מצות אחדות השם – חלק ג' |
| 17 | 1009619 | 19.037 | dup_ambiguous 7 | first_2min_both | ספר המאמרים תרס"ה ד"ה וכל העם רואים – חלק א' |
| 18 | 1011118 | 18.798 | hm_credit_no_match 12, piece_unmatched 12 | first_2min | ספר המאמרים תרנ"ט ד"ה החלצו – חלק א' |
| 19 | 1006213 | 18.6 | dup_ambiguous 4, piece_dibur_only 8 | first_2min_both | המשך תער"ב ד"ה ואלה שמות העת"ר – חלק א' |
| 20 | 1006757 | 18.095 | dup_ambiguous 3, no_work 3 | first_2min_both | הקשר בין תורת הסוד והגאולה – חלק א' |
| 21 | 1001950 | 17.925 | dup_ambiguous 6 | first_2min_both | קונטרס עץ החיים – חלק ט"ו |
| 22 | 1002504 | 17.925 | dup_ambiguous 6 | first_2min_both | ספר המאמרים מלוקט ד"ה גל עיני תשל"ז – חלק ב' |
| 23 | 1005678 | 17.925 | dup_ambiguous 6 | first_2min_both | ספר המאמרים תרס"ה ד"ה וכל העם רואים את הקולות – חלק א' |
| 24 | 1006010 | 16.938 | dup_ambiguous 3, piece_dibur_only 11 | first_2min_both | המשך תרס"ו ד"ה יו"ט של ראש השנה – חלק א' |
| 25 | 1002079 | 16.61 | dup_ambiguous 5 | first_2min_both | ספר המאמרים מלוקט ד"ה אני לדודי תשכ"ו – חלק א' |
| 26 | 1006143 | 16.61 | dup_ambiguous 5 | first_2min_both | המשך תרס"ו ד"ה בשעה שהקדימו תרס"ז – חלק ב' |
| 27 | 1006639 | 16.61 | dup_ambiguous 5 | first_2min_both | משיח ותחיית המתים – חלק ח' |
| 28 | 1007583 | 16.61 | dup_ambiguous 5 | first_2min_both | תורה אור פרשת וארא ד"ה וארא אל אברהם – חלק ט"ו |
| 29 | 20108 | 16.5 | no_work 4, speaker_conflict 4, speaker_unknown 4 | first_2min | א חסידישע דאווענען |
| 30 | 1006542 | 15.915 | dup_ambiguous 3, piece_unmatched 5 | first_2min_both | ספר המאמרים מלוקט ד"ה וחזקת תשכ"ח – חלק א' |
| 31 | 1012866 | 15.915 | dup_ambiguous 3, piece_unmatched 5 | first_2min_both | המשך תרס"ו ד"ה החודש – חלק א |
| 32 | 26466 | 15.615 | no_work 1, speaker_identity 56 | first_2min_both | Torah Ohr - Vayishlach  |
| 33 | 1002354 | 15.61 | hm_credit_no_match 7, piece_dibur_only 7 | first_2min | ליקוטי תורה פרשת אמור ד"ה ונקדשתי בתוך בנ"י – חלק א' |
| 34 | 102 | 15.51 | speaker_identity 108 | first_2min_both | אלה פקודי - ג. - #1 |
| 35 | 1006158 | 15.251 | dup_ambiguous 3, piece_unmatched 3 | first_2min_both | המשך תרס"ו ד"ה תקעו תרס"ז – חלק א' |
| 36 | 1002469 | 15.0 | dup_ambiguous 4 | first_2min_both | ספר המאמרים מלוקט ד"ה ביום עשתי עשר תשל"א – חלק ו' |
| 37 | 1002864 | 15.0 | dup_ambiguous 4 | first_2min_both | ספר המאמרים מלוקט ד"ה גדול יהיה תשכ"ב – חלק ג' |
| 38 | 1004424 | 15.0 | dup_ambiguous 4 | first_2min_both | המשך תרס"ו ד"ה כי המצוה הזאת – חלק ב' |
| 39 | 1005702 | 15.0 | dup_ambiguous 4 | first_2min_both | ספר המאמרים תרס"ה ד"ה נשא את ראש – חלק ד' |
| 40 | 1006114 | 15.0 | dup_ambiguous 4 | first_2min_both | המשך תרס"ו ד"ה כי עמך – חלק ד' |
| 41 | 1006304 | 15.0 | dup_ambiguous 4 | first_2min_both | המשך תרס"ו ד"ה כי המצוה – חלק ב' |
| 42 | 1006660 | 15.0 | dup_ambiguous 4 | first_2min_both | אמונה בענין שכר ועונש – חלק ב' |
| 43 | 1007544 | 15.0 | dup_ambiguous 4 | first_2min_both | ספר המאמרים תרס"ה ד"ה ואל מי תדמיוני – חלק ב' |
| 44 | 1008373 | 14.0 | dup_ambiguous 2, no_work 2 | first_2min_both | סוד החמור שמלך המשיח עתיד להגלות עליו – חלק א' |
| 45 | 1008347 | 12.99 | dup_ambiguous 2, piece_unmatched 5 | first_2min_both | ספר המאמרים תרמ"ג ד"ה האומנם – חלק א' |
| 46 | 1001925 | 12.925 | dup_ambiguous 3 | first_2min_both | ספר המאמרים תרס"ב ד"ה וירד השם על הר סיני – חלק ג' |
| 47 | 1002436 | 12.925 | dup_ambiguous 3 | first_2min_both | ספר המאמרים מלוקט ד"ה בראשית ברא תשל"ח – חלק א' |
| 48 | 1002642 | 12.925 | dup_ambiguous 3 | first_2min_both | ספר המאמרים מלוקט ד"ה פתח אליהו תשט"ו – חלק ו' |
| 49 | 1002847 | 12.925 | dup_ambiguous 3 | first_2min_both | ספר המאמרים מלוקט ד"ה אני לדודי תשכ"ו – חלק א' |
| 50 | 1005782 | 12.925 | dup_ambiguous 3 | first_2min_both | המשך תרס"ו ד"ה כי המצוה – חלק ג' |
| 51 | 1006125 | 12.925 | dup_ambiguous 3 | first_2min_both | המשך תרס"ו ד"ה ושבתה הארץ – חלק ב' |
| 52 | 1006201 | 12.925 | dup_ambiguous 3 | first_2min_both | המשך תער"ב ד"ה שופטים – חלק ב' |
| 53 | 1006208 | 12.925 | dup_ambiguous 3 | first_2min_both | המשך תער"ב ד"ה ועתה ישראל – חלק ב' |
| 54 | 1006245 | 12.925 | dup_ambiguous 3 | first_2min_both | תניא פרק ח' – חלק א' |
| 55 | 1006401 | 12.925 | dup_ambiguous 3 | first_2min_both | ליקוטי תורה שיר השירים ד"ה קול דודי – חלק ט' |
| 56 | 1009257 | 12.925 | dup_ambiguous 3 | first_2min_both | תורה אור פרשת בא ד"ה בעצם היום הזה – חלק א' |
| 57 | 1012789 | 12.925 | dup_ambiguous 3 | first_2min_both | זאת חוקת התורה תשכ"ט – חלק ב |
| 58 | 1012970 | 12.925 | dup_ambiguous 3 | first_2min_both | המשך תרס"ו ד"ה כי עמך – חלק ב |
| 59 | 1006293 | 12.59 | hm_credit_no_match 4, piece_dibur_only 5 | first_2min | המשך תרס"ו ד"ה אלה הדברים – חלק א' |
| 60 | 1006590 | 12.571 | no_work 39 | first_2min | ישראל ואורייתא – חלק א' |
| 61 | 1005461 | 12.3 | hm_credit_no_match 4, piece_dibur_only 4 | first_2min | לקוטי תורה פרשת ואתחנן ד"ה וידעת היום – חלק א' |
| 62 | 1004007 | 12.0 | piece_unmatched 8 | first_2min | סידור עם דא"ח עבדים היינו – חלק א' |
| 63 | 1001550 | 11.519 | lang_suspect 267, piece_unmatched 19 | first_2min | ספר המאמרים תרנ"ז ד"ה וידעת (מאסקווא) – חלק א' |
| 64 | 19600 | 11.0 | no_work 2, speaker_conflict 2, speaker_unknown 2 | first_2min |  התוועדות ר''ח מנחם אב |
| 65 | 1006799 | 11.0 | dup_ambiguous 1, no_work 4 | first_2min_both | שיעור בהגדה של פסח – חלק א' |
| 66 | 1006662 | 10.63 | hm_credit_no_match 5 | first_2min | אמונה בענין שכר ועונש – חלק ד' |
| 67 | 48406 | 10.5 | no_section 4, speaker_conflict 4 | first_2min | 1-LeHuvin Inyan Neiros Chanuka (5726) |
| 68 | 48407 | 10.5 | no_section 4, speaker_conflict 4 | first_2min | 2-LeHuvin Inyan Neiros Chanuka (5726) |
| 69 | 48408 | 10.5 | no_section 4, speaker_conflict 4 | first_2min | 3-LeHuvin Inyan Neiros Chanuka (5726) |
| 70 | 48409 | 10.5 | no_section 4, speaker_conflict 4 | first_2min | 4-LeHuvin Inyan Neiros Chanuka (5726) |
| 71 | 48410 | 10.5 | no_section 4, speaker_conflict 4 | first_2min | 5-LeHuvin Inyan Neiros Chanuka (5726) |
| 72 | 1006810 | 10.4 | hm_credit_no_match 2, no_work 2 | first_2min | התפקיד של משה ואהרן – חלק א' |
| 73 | 1004287 | 10.033 | lang_suspect 60, piece_dibur_only 21 | first_2min | המשך תרס"ו ד"ה יו"ט של ר"ה – חלק א' |
| 74 | 1000266 | 10.0 | dup_ambiguous 2 | first_2min_both | דרך מצותיך מצות השבתת שאור ואכילת מצה – חלק ב' |
| 75 | 1001671 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים תש"ט ד"ה קול דודי – חלק ג' |
| 76 | 1001681 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים ת"ש ד"ה למרבה המשרה – חלק ג' |
| 77 | 1001909 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים תרס"ב ד"ה והר סיני עשן כולו – חלק ד' |
| 78 | 1002155 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה ואשה אחת תשמ"ו – חלק ב' |
| 79 | 1002172 | 10.0 | dup_ambiguous 2 | first_2min_both | תורה אור פרשת בראשית ד"ה להבין הטעם שנשתנה יצירת גוף האדם – חלק א' |
| 80 | 1002515 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה קדושים תהיו תשכ"א – חלק ג' |
| 81 | 1002532 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה זאת חוקת התורה תשכ"ט – חלק א' |
| 82 | 1002562 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה ואלה המשפטים תשמ"א – חלק ח' |
| 83 | 1002723 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק א' – חלק ג' |
| 84 | 1002899 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה כי ישאלך בנך תשל"ח – חלק א' |
| 85 | 1003883 | 10.0 | dup_ambiguous 2 | first_2min_both | קונטרס העבודה פרק ב' – חלק ז' |
| 86 | 1004821 | 10.0 | dup_ambiguous 2 | first_2min_both | אגרת הקודש סימן כ"ה – חלק א' |
| 87 | 1005512 | 10.0 | dup_ambiguous 2 | first_2min_both | דרך מצותיך מצות אחדות השם (הקדמה) – חלק ב' |
| 88 | 1005909 | 10.0 | dup_ambiguous 2 | first_2min_both | קונטרס התפלה פרק י"א – חלק א' |
| 89 | 1006073 | 10.0 | dup_ambiguous 2 | first_2min_both | המשך תרס"ו ד"ה ויתן לך – חלק ב' |
| 90 | 1006152 | 10.0 | dup_ambiguous 2 | first_2min_both | המשך תרס"ו ד"ה כי המצוה – חלק ה' |
| 91 | 1006242 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק ז' – חלק א' |
| 92 | 1006244 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק ז' – חלק ג' |
| 93 | 1006248 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק ט' – חלק א' |
| 94 | 1006250 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק י' – חלק א' |
| 95 | 1006253 | 10.0 | dup_ambiguous 2 | first_2min_both | תניא פרק י"ב – חלק א' |
| 96 | 1006290 | 10.0 | dup_ambiguous 2 | first_2min_both | המשך תרס"ו ד"ה ומקנה רב – חלק ב' |
| 97 | 1006476 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה החודש תשמ"ז – חלק ב' |
| 98 | 1006485 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה ונחה תשי"ד – חלק ג' |
| 99 | 1006716 | 10.0 | dup_ambiguous 2 | first_2min_both | ספר המאמרים מלוקט ד"ה פדה בשלום תשל"ט – חלק א' |
| 100 | 1006807 | 10.0 | dup_ambiguous 2 | first_2min_both | לקוטי שיחות חלק ט"ז פרשת וארא שיחה ה' (האם המכות היו גם בחומר היולי) – |

## Note

Every recording gains from a transcript for other uses: search, summaries, tags, quotes. This list ranks only by what a transcript settles in the taxonomy.
