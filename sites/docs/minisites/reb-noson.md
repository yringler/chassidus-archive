# reb-noson — ר' נתן גורארי'

Spec for the mini-site at `/reb-noson/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site folder: [../../minisites/sites/reb-noson/](../../minisites/sites/reb-noson/README.md). Approved by the owner on 2026-12-21 ("Paltiel, Klyne, Noson Gurary: get own") under the AGENTS.md rule "Speaker mini-sites": unified speaker 47 has 262.8 counted hours after the @chassidus YouTube ingest (`ytchassidus`, 125 of his rows).

**Not to be confused with Reb Moshe Eliyohu Gourarie** (`gurari`, built from his students' Drive archive). This site is speaker 47, Reb Noson Gurary, slug `reb-noson`; its about page says so and links to `/gurari/`.

## Audience
Yiddish listeners who want his farbrengens: Chai Elul, Yud-Tes Kislev, Chof-Daled Teves, Lag BaOmer, Yud-Beis Tammuz, year after year. Second, a listener getting ready for a Yom Tov who wants his class for it. Third, someone learning Tanya from chapter one or a maamar of Torah Or with him, or his course on the Thirteen Principles of Faith (in Yiddish, and once in English).

## Purpose
The archive's speaker page is an outline by subject of 281 canonical rows from four sources; his farbrengens are spread over it by day, and nothing shows that the same days come back every year. He teaches by the Chassidic year: a farbrengen on each of its days, a class before each Yom Tov, and, beside them, two sefarim and two subject courses. The site is organized that way: **farbrengens by occasion, then year**; **the year by month and day**; the **sefarim by chapter and parsha**; **subjects**; and **by the year given** (244 of 281 rows state one, enough to browse by).

## Data selection
`{"speaker": 47}` over the default sources (hm, otzer, chasidut and, since 2026-12-21, ytchassidus), canonical rows. `ytchassidus` is listed outright until it is a default mini-site source (another agent's work); the three defaults are listed with it, so no `sources_note` is needed. Name from `speakers.json` (`name_from: "speaker"`). Every count below was measured on the current data build in `sites/dist/data/v1/` and printed by the site build **[V]**.

| Slice | Rule (fields) | Count |
|---|---|---|
| All | `speaker(47)`, canonical | **[V]** 281 rec / 262.8 h (build prints 281 / 263 h); HM 133, chasidut 79, ytchassidus 63, otzer 6; `l` yi 271, en 10; all playable. 94 more rows are copies |
| Farbrengens | `genre:farbrengen` | **[V]** 74 / 97.9 h (HM 43, chasidut 20, ytchassidus 11): 36 farbrengens (occasion × `class_date.taught_year`) on 17 occasions plus 2 rows with no day. 18 Elul 13 rows, 19 Kislev 13, 24 Teves 11, Lag BaOmer 6, 1 Elul 5, 12 Tammuz 4 … |
| The year | any `cal` (any `cal_role`) | **[V]** 165 / 180 h on 11 months; 6 rows on a season only (Bein HaMetzarim 5, Sefiras HaOmer 1) |
| Sefarim | not a farbrengen, a `work` | **[V]** 82 / 61 h: Tanya Likkutei Amarim 39 (chapters 1–6 and 14, a 1–17 overview, the title page; 9 with no chapter), Igeres HaKodesh 1, Torah Or 29 (15 parshiyos, then the Chanuka and Purim maamarim), Likkutei Torah 11 (Tzav: Sheshes Yamim, 8 classes), Shaarei Orah 1, Kuntres HaTefila 1 |
| Subjects | not a farbrengen, no `work`, no `cal` | **[V]** 49 / 33 h: Thirteen Principles 16 (`topic:yud_gimmel_ikkarim`; HM 9 Yiddish 5779, YouTube 2 Yiddish 5779 and 5 English 5781), tefila 6, emuna and achdus Hashem 3, Shabbos 2, kivrei tzaddikim 2, stories 3 (`genre:story`), more 2, no subject 15 |
| By year given | `class_date.taught_year` | **[V]** 244 / 225 h, 17 years 5769–5785 (5780: 53, 5779: 37, 5782: 34); 37 undated |
| English | `l` = en | **[V]** 10 / 9 h |

74 + 82 + 76 + 49 = 281: each row has one shelf (`lib.shelfOf`: farbrengen, else sefer, else the year, else subject); the year's pages also show the farbrengens and sefer classes that carry a `cal`. The sefarim and subjects pages fail the build if a row of their shelf falls in no group.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/` | `site:home` | hero (archive total and this collection's), a line on how he teaches, six doors (each counts the rows of the page it opens), "start here" (3 recordings, draft for owner review), and the farbrengens' occasions in the order of the year, each with its years, linking to its group on `/farbrengens/` |
| `/farbrengens/` | `site:farbrengens` | 18 closed groups, one per occasion (the row's first `cal` in calendar order); inside, one heading per year held, its recordings in order |
| `/year/` | `site:year` | month tiles (recordings, hours, how many at farbrengens); the year as a grid of days (`yearCalGrid`), each day linking to its heading on the month page; the season-only rows under their season |
| `/year/:month/` | `site:year` | 11 pages: the month's recordings under their day, named day, season or "During the month" (`lib.headIn`), farbrengens first, each row labelled with its year; prev/next month |
| `/sefarim/` | `site:groups` (`shelf: sefer`) | Tanya by chapter (each linking `/tanya/likkutei-amarim/<n>/`), Igeres HaKodesh, Torah Or and Likkutei Torah by parsha then maamar (`split: parsha`: `parsha`, else `piece_sid`, else `section`), other sefarim |
| `/subjects/` | `site:groups` (`shelf: subject`) | the groups above, first match wins |
| `/years/`, `/years/:year/` | `site:years` | the years as a grid (`yearGrid`); a year: farbrengens, sefarim, for the day, subjects |
| `/english/` | `site:list` | the 10 English recordings by year |
| `/about/` | `prose` | draft, for owner review |

36 pages **[V]**, 1.6 MB; no `page/` directory; the largest list is the 23 Pesach rows on `/year/07/`.

Not built, on purpose: a course page per series. His series are mostly one source's folders of 1–5 rows (`site_category_subcategory`, `playlist_title`); the only runs of 8 or more are the Thirteen Principles (HM unit 19154, 9), Tanya Likkutei Amarim (HM series 719, 14) and Sheshes Yamim (8), and each already sits whole under its subject, chapter or parsha heading.

## Visual theme: the farbrengen table
A slate-blue header with a copper rule, warm table-linen paper, copper for the years and the lamp (the playing row). Headings in Noto Serif Hebrew, body IBM Plex Sans Hebrew. Month tiles and the day grid make the calendar the way in. Gurari's site is green with Frank Ruhl: the two Gourarie sites look different on purpose.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-blue wa-light`; `brand_key` `#34495e` (brand-scale passes: 6.19:1 on fill-normal).
- **Fonts:** `noto-serif-hebrew`, `ibm-plex-sans-hebrew`.

## Data gaps (fix upstream, never in the site)
1. **Farbrengens counted twice across sources (open, needs a listen).** Six farbrengens are on HM in parts and again whole on chasidut.net or YouTube, same occasion, year and length, and are not clustered: 19 Kislev 5776 (HM 13011–13013 / c-6z2, c-6z5), 24 Teves 5781 (HM 13355–13357 / y-2eu), Lag BaOmer 5777 (HM 12029–12031 / c-89l), 1 Elul 5774 (HM 12299–12301 / c-5mk, c-5n3), 18 Elul 5777 (HM 12333–12335, 8,873 s / c-8n9, 8,847 s), 18 Elul 5781 (HM 12314–12315, 7,935 s / y-47r, 7,820 s). Together about 15.2 h. Pairing a whole evening with its parts needs the audio pass (tier B by summed length).
2. **Tanya chapter 1, otzer parts 2–4 not clustered (open).** otzer 1009312–1009314 run 11–12 s shorter than HM 5959–5961 (the usual HM offset); part 1 (1009311 / 5958) is clustered, these three are not: 3.1 h counted twice. With gap 1, his counted total may be about 244 h rather than 262.8, under the 250-hour line; the owner approved the site regardless.
3. **YouTube rows with a parsha but no section or piece (open).** 10 Torah Or rows from the "נקודה לפרשה תורה אור" and "תורה אור" playlists carry `parsha` but no `section` and no `piece_sid`; 4 more (Purim Chayav Inish parts 1 and 4, Likkutei Torah Rosh Hashana Tiku, Elul part 2) carry neither. The site files the first group by parsha and the rest under "No chapter or parsha in the data".
4. **Tanya rows with no work or no chapter (open).** y-1ve and y-1x5 (Likkutei Amarim chapters 7 and 15, 5780) have no `work`, so they sit under Subjects, "No subject in the data"; the 9 rows of the playlist "ספר התניא הרב נתן גורארי" have `work:tanya` but no `section`.
5. **Thirteen Principles not tagged on chasidut (open).** c-9jt, c-9km (tagged `topic:achdus_hashem`), c-9p9 and c-9td (no topic) are classes of the same course, 5779; they are not under the Thirteen Principles heading. Whether they and HM 5183–5912 are one course in two sources is unchecked (lengths do not match).
6. **Memories of the Rebbe not tagged (open).** Only 6 rows carry `genre:story`; at least 5 more are memories or stories (c-ans, c-aqe, c-b6g, y-1ic, y-1n4) and have no genre.
7. **Season subjects with no month (open).** `cal:bein_hametzarim` and `cal:sefiras_haomer` have no `Subject.parent`; rows tagged with one alone (6) are on `/year/` under "Seasons", not on a month page.
8. **Doubled label (open).** `sec:likkutei_torah:sefer_vayikra` is labelled "Sefer Sefer Vayikra" / "ספר ספר ויקרא". The site does not show book-level sections, so it is not seen here.
9. **A maamar as a section (open).** `sec:torah_or:חייב_אינש` (`level` parsha, no English label) is the maamar חייב אינש (ב), beside `sec:torah_or:megillas_esther` on the same rows; the site files those rows by `piece_sid`.
10. **One English row to check.** c-ahd (Tanya chapter 3 part 1, chasidut) is `l` en by `text_language_word`, in a series whose other row is Yiddish.
11. **One farbrengen on two days.** y-47r carries `cal:12-18` (18 Elul) and `cal:01-01` (Rosh Hashana); the site files a farbrengen by its first day in the order of the year, so it shows under Rosh Hashana.
12. **No biography field (open, as for every speaker).** `/about/` is hand content, marked draft; it says only what one of his recordings states (his shlichus in Buffalo, y-4iw).

## Acceptance
- 281 rows, 262.8 h (build prints 281 / 263 h). **[V]**
- Door counts equal the page totals: farbrengens 74, the year 165, sefarim 82, subjects 49, by year 244, English 10. **[V]**
- `check:consumable` (mini) 0 failures, `check:pages` 0 lists over 2 pages; no `page/` directory. **[V]**
