# When each class was given (gap 1)

The speaker mini-sites could not show a "latest", a "current course" or a by-year page, because no field said when a class was given. `recordings.year` is the year of the **text** (the maamar's year, the sicha's date), not of the class. This adds the class date to `recordings`, from what the two sources state, and keeps it apart from upload times, which only bound it.

Rule: [`scripts/dates.py`](../scripts/dates.py), called once by the `recordings` stage (a marked hook; hook 2 of the order in [scripts/README.md](../scripts/README.md)). Tests: `python3 -I scripts/test_dates.py`. Since pipeline d1-13 the columns are a dataset of their own, `data/recording_dates/` (key `rid`, the rows with a date or a ceiling: 35,126), split off `recordings/` by `dates.split` so that a `recordings/` shard stays under 256 KB with every team's columns: [data/README.md](../data/README.md#recording_dates-key-rid-gap-1-a-dataset-of-its-own-since-pipeline-d1-13). After the merge with team 6's clusters, the `cluster` method gives 325 rows and 11,000 have `taught_year` (summary `dates_*`); the counts below are from the team's own build. Counts are from the build of 2026-12-14 (summary `dates_*`).

## What each source has, and what it means

| Source | Field | Committed? | What it means |
|---|---|---|---|
| otzer | `media.date` / `shiurim.date` (upload time) | yes, `otzer/data/catalog/` | When the file reached the site. 7,228 of 8,971 audio files were uploaded in 2013–2014, most of them older recordings: **an upper bound, not the class date** |
| otzer | ID3 `year` (TYER), `date` (TDAT), `time` (TIME) | **added**: `otzer/data/catalog/media_dates/` (896 rows), from a new capture (O5, below) | When the file was made or tagged, often a batch (149 of Reb Yoel Kahn's files say 16 November 2006). An upper bound. A Hebrew year here (35 files) is a class year only when it is later than 5752 |
| otzer | title and file name | yes | For a few speakers the class's Hebrew date: `הגה״ח הרב וועכטר שליט״א – י״ד טבת תשפ״ד – שיעור …`, `…-הרב-פרקש-שנת-תשפד.wav` |
| HM | a date field | **none exists**: `/items/{id}` has no created or published date (`chassidus/docs/api/json-cdn.md`) | — |
| HM | `hosting/media_head.last_modified` (R2 `Last-Modified`) | yes | When the audio file was last written: 17,303 files share 3 June 2024, the bulk upload. An upper bound |
| HM | `items.file_name` | yes | Most speakers' series: `<text title>_<text year>_page_<n>_<speaker>_<CLASS YEAR>_<series code>_part_<n>`. A year **after** the speaker's name is the class's (`bachodesh_hashlishi_5729_page_299_reb_yoel_kahn_5778_mr187-d`: text 5729, class 5778); one before it is the text's. The Rebbe's own talks are named by their Hebrew date (`5739-12-06d Sicha 3`); chassidim's farbrengens (series code `his<n>`) by the occasion (`19_kislev_5756_01_…_his210`) |
| HM | item title | yes | The farbrengens' occasion date (`י״ט כסלו ה׳תשנ״ו`); otherwise text dates |

No HM source gives the date for the rest: an HM class whose file name has no year after the speaker's name has only its ceiling.

### The O5 capture (the one recapture)

The ID3 date tags were in the original REST captures (`media_details`) but the first build kept nine other tags, and the captures are not committed. They were recaptured on 2026-12-14 under the rules of `otzer/raw/README.md`: the same REST listing with `_fields=id,date,media_details`, one request at a time 1.2 s apart, the browser User-Agent of the rules, through `netguard.py`'s stop guard; 106 requests, about 2 minutes. Only the id, the upload time and the three date tags are stored. Every upload time matched the committed `media.date`. Steps: `python3 -I otzer/scripts/fetch_media_dates.py`, then `python3 -I otzer/scripts/build_media_dates.py`.

## The columns

| Column | Meaning |
|---|---|
| `taught_year` | Hebrew year the class was given (5778), or null |
| `recorded_date` | ISO Gregorian date when the source states the day, else null. It is the Gregorian date of the Hebrew day's **daytime**: an evening farbrengen "of 24 Tevet" took place on the evening before |
| `recorded_cal` | The same day as a calendar subject sid (`cal:10-03` = 3 Tammuz), else null |
| `date_precision` | `day` or `hebrew_year` (null with no stated date) |
| `date_method` | How it was read (below). Only stated dates; never an upload time |
| `date_ceiling` | ISO date (or `YYYY`) the recording already existed by: the class was given **on or before** it. Never the class date |
| `date_ceiling_method` | `otzer_upload`, `id3_date`, `id3_year`, `hm_file_modified`: the earliest over the row and its tier-A duplicates (the same audio) |

## The rules (`date_method`)

In order of preference: a positional HM file-name rule wins; otherwise a day beats a year, and the title beats the file name.

| Method | Rule | Rows |
|---|---|---|
| `hm_filename_date` | The Rebbe's own talks (speaker 87, `REBBE_SPEAKERS`): the file is named by the talk's Hebrew date, `5739-12-06d Sicha 3` (months from Tishrei; `06b` is Adar II; a plain 06 or 13 in a leap year is Adar I or II by the row's `cal` day) or `12-14-5739_14_adar,_5739_1_krma` (the month by name). The recording is of that talk, so this is the recording's date | 5,958 (5,949 day, 9 year: a leap-year Adar with no `cal` day) |
| `hm_filename_farbrengen` | A chassidim's farbrengen (`his<n>` series code; HM folders `התוועדות חסידים`, `התוועדויות`): the occasion that starts the name, with its day when a day and month stand before the year | 1,650 (1,323 day) |
| `hm_filename_year` | The first year 5700+ **after** the speaker's surname (the item's HM author `name_en`) in the file name | 2,442 |
| `title_date`, `title_year` | A Hebrew year later than 5752 in the title (with the day and month right before it, when there are) | 63, 8 |
| `filename_date`, `filename_year` | The same in the file name (otzer URL, HM file name) | 431, 88 |
| `id3_year` | otzer: an ID3 `year` that is a Hebrew year later than 5752 | 35 |
| `cluster` | Copied from a tier-A duplicate (the same audio) that has a stated date | 272 |

**Why 5752.** The Rebbe's last talks were in Adar I 5752, and every other author studied in these archives is earlier, so a later year cannot be a text's year: it is the year of the class (or of the speaker's farbrengen) wherever it stands. It must be written as a year (a 4-digit 5xxx, or letters with a quote mark, an `ה'` prefix, or right after `שנת` or a month name), so `תעשה` in `ששת ימים תעשה מלאכה` is not 5775. Years up to 5752 are read only by position in an HM file name, never from a title, where they are text years.

**Checks.** A stated date after the row's ceiling is dropped (one day of grace for the evening before a Hebrew day): 0 rows now. Before the Sicha Yomi rule it caught 666: speaker 215 (Sicha Yomi) names each file and title by the day the daily sicha is **scheduled** for (`5787-03-25`, June 2027), not when it was recorded, so that speaker is skipped (`SCHEDULE_SPEAKERS`). The leading date of another speaker's file is the text's: Reb Gershon Avtzon's `5716-11-10a_sichos_related_to_women_10_shevat,_5716_…` is a class on the sicha of 10 Shevat 5716, so `hm_filename_date` is for the Rebbe's own recordings only.

## Coverage

All recordings: **10,947 of 35,149 (31%) have `taught_year`, 7,775 to the day**; 35,048 have a ceiling (101 HM files with no HTTP answer have none). Without the Rebbe and Sicha Yomi: 4,989 of 28,201 (18%). HM 10,112 of 26,178; otzer 835 of 8,971.

The 12 speaker sites (rows of the site's speaker):

| Site | Rows | `taught_year` | day | Years | Ceiling | Methods |
|---|---|---|---|---|---|---|
| reb-chaim-shalom | 1,616 (303 HM, 1,313 otzer) | 116 (7%) | 6 | 5768–5782 | 1,616 | hm_filename_year 110, hm_filename_farbrengen 6 |
| gopin | 1,200 (321, 879) | 16 (1%) | 2 | 5759–5773 | 1,200 | id3_year 11, hm_filename_farbrengen 4, hm_filename_year 1 |
| ofen | 735 (139, 596) | 102 (14%) | 10 | 5759–5787 | 735 | hm_filename_farbrengen 85, hm_filename_year 16, filename_year 1 |
| reb-leibel | 1,049 (637, 412) | 421 (40%) | 65 | 5745–5787 | 1,047 | hm_filename_year 228, cluster 126, hm_filename_farbrengen 67 |
| wechter | 858 (163, 695) | 603 (70%) | 483 | 5780–5785 | 858 | filename_date 426, hm_filename_year 116, title_date 57, title_year 3, filename_year 1 |
| reb-shlomo-kaplan | 471 (471, 0) | 254 (54%) | 12 | 5774–5785 | 471 | hm_filename_year 231, hm_filename_farbrengen 20, cluster 3 |
| reb-fishel | 690 (690, 0) | 275 (40%) | 28 | 5757–5787 | 686 | hm_filename_year 231, hm_filename_farbrengen 41, cluster 2, filename_year 1 |
| jacobson | 462 (420, 42) | 37 (8%) | 10 | 5755–5776 | 453 | hm_filename_year 26, hm_filename_farbrengen 10, filename_year 1 |
| baruch-wilhelm | 716 (0, 716) | 0 | 0 | — | 716 | — |
| reb-meilich | 591 (313, 278) | 22 (4%) | 8 | 5758–5776 | 591 | hm_filename_farbrengen 13, id3_year 8, title_date 1 |
| farkash | 542 (90, 452) | 89 (16%) | 24 | 5772–5786 | 542 | filename_year 65, hm_filename_farbrengen 22, filename_date 2 |
| reb-zushe | 275 (4, 271) | 5 (2%) | 2 | 5768–5779 | 275 | hm_filename_year 2, hm_filename_farbrengen 2, id3_year 1 |
| **12 sites** | **9,205** (3,551, 5,654) | **1,940 (21%)** | 650 | 5745–5787 | 9,190 | hm_filename_year 961, filename_date 428, hm_filename_farbrengen 270, cluster 131, filename_year 69, title_date 58, id3_year 20, title_year 3 |

What this lets a site do: a by-year page and a "latest" for Wechter, Kaplan, Reb Fishel and Reb Leibel (40–70% dated, and their recent classes are the dated ones); a "latest uploaded" for any speaker from `date_ceiling`, labeled as an upload date. Reb Baruch Wilhelm (otzer only, no dates in titles, file names or tags) and the otzer side of Reb Chaim Shalom, Gopin, Ofen, Reb Meilich and Reb Zushe have only the upload ceiling, mostly 2013–2014.

## Spot check: 20 random rows against their source

Drawn from the 12 sites' rows with a fixed seed (`random.seed(20261214)`): 14 dated, 6 undated. Each was read against its title, file name and upload or file time. **20 of 20 agree.**

| rid | Source evidence | Result | Check |
|---|---|---|---|
| 2395 | `…_reb_yossi_jacobson_5757_lsp137_part_2` | 5757, hm_filename_year | right |
| 6935 | `…_reb_mendel_wechter_5782_ik50_part_12` | 5782 | right |
| 11833 | `…_page_88a_reb_fishel_oster_5783_lt209-d` | 5783 | right |
| 1330 | `ki_imcha_haselicha_5709_page_215_reb_leibel_altein_5765_ryy11` | 5765 (5709 is the maamar's) | right |
| 1045944 | otzer `…-שליט״א-כ״ט-ניסן-תשפ״ה-מאמר-…`, uploaded 2025-05-08 | 2025-04-27, filename_date | right (29 Nisan 5785) |
| 990 | `acharie_havayeh_5666-5668_page_430_reb_leibel_altein_5767_rsb021` | 5767 | right |
| 4478 | `kuntres_umaayon_maamar_5_reb_chaim_shalom_deutch_5777_rsb066` | 5777 | right |
| 3872 | `hamanas_elukus_page_44b_reb_shlomo_kaplan_5778_dm45-d` | 5778 | right |
| 1046016 | title `… כ״ח סיון תשפ״ה – לומדים תניא פרק ל״ה`, uploaded 2025-06-26 | 2025-06-24, title_date | right |
| 1045412 | title `… י״ד טבת תשפ״ד – שיעור בעניין התפילה`, uploaded 2024-03-03 | 2023-12-26 | right (10 Tevet 5784 was 22 December 2023) |
| 2175 | `bereshis_chelek_30_…_reb_yossi_jacobson_5757_lsp140` | 5757 | right |
| 6924 | `emunah_sipurei_tzadikim_reb_mendel_wechter_5782_ik51` | 5782 | right |
| 1045770 | otzer `…-כ״ג-חשון-תשפ״ה-ליקוטי-שיחות-…`, uploaded 2024-11-25 | 2024-11-24 | right |
| 47629 | `Shemos - … - Reb Fishel Oster - 5786 - TO203` | 5786 | right |
| 5396 | `yom_tov_shel_rosh_hashana_5666-5668_page_1_reb_meilich_zwiebel_rsb078` | none (5666–5668 is the hemshech) | right |
| 1003372 | otzer `תורה-אור-אלה-תולדות-יצחק-2-הרחש-דיישט-3.mp3` | none, ceiling 2013-12-24 | right |
| 1003742 | otzer `אגרת-התשובה-פרק-ז-3-הרחש-דייטש-.mp3` | none, ceiling 2013-12-29 | right |
| 5231 | `shaar_hayichud_chapter_6_reb_meilich_zwiebel_tamz02` | none | right |
| 1045393 | otzer `הגה״ח-הרב-ווכטר-שליט״א-מאמר-הרבי-הריי״צ-תרצ״ב-…` | none (תרצ"ב is the maamar's) | right |
| 3367 | `likutei_amarim_chapter_6_page_10a_reb_fishel_oster_tafo1-d` | none | right |

Also checked by hand: 8712 `12-14-5741_14_adar_i,_5741_krsic` → 1981-02-18 (`cal:13-14`, 14 Adar I 5741); 24404 `5730-01-06f Sicha 6` → 1969-09-18; 12181 `3_tamuz_5775_01_reb_leibel_altein_his064` → 2015-06-20 (a Shabbos, Gimmel Tammuz 5775). The calendar conversion is tested against known dates in `test_dates.py`.

## What it gets wrong or cannot know

- **`id3_year` is the weakest method.** Reb Zalman Gopin's 11 files of Hemshech 5666 carry ID3 `5766`: a class year (the hemshech's centenary) or a typo for the text's 5666; the tag cannot tell. Kept, and marked by its method.
- **A farbrengen's day is the occasion's** (`19_kislev_5778`): a farbrengen for Yud-Tes Kislev may have been held on a night near it.
- **A file can name another speaker.** 48314 is filed under Reb Shalom Charitonov but its name says `reb_shlomo_kaplan_5784`; the year (`filename_year`, later than 5752) is the file's, whoever spoke.
- **A cluster copy** assumes tier-A duplicates are the same audio (same URL, same MD5, or a tier-A cross-site match).
- **Hebrew years only.** A `hebrew_year` spans two Gregorian years; `recorded_date` is null then. Sort by `taught_year`, then `recorded_date`.
- **Nothing for 69% of rows.** Most otzer classes and most HM classes outside the speakers' newer series state no date anywhere; for them `date_ceiling` is all there is, and it is an upload time.

## Not done

- No date is inferred for an undated part from its series or course: a course can run across years (Reb Leima Wilhelm's `rsb068` has 5777 and 5778 parts).
- HM publishes no date; a later recapture cannot add one. A daily recapture of the HM catalog would date newly added items by their first appearance (another ceiling).
