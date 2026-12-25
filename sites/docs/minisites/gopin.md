# gopin — ר' זלמן גופין

Spec for the mini-site at `/gopin/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours); verdict: yes, 731.6 h.

## Audience
Listeners who learn Chassidus with Reb Zalman Gopin: a Yiddish listener following his Tanya from chapter 18 or his Hemshech Samach-Vav, a Hebrew listener starting Tanya from chapter 1, someone who wants a short concept class or a class for the coming holiday.

## Purpose
The archive's speaker page is 927 flat rows. He teaches ordered courses, most of them once in Yiddish and once in Hebrew. This site is that course catalogue: a Yiddish track and a Hebrew track, each course with its classes in order, and three views nobody else has: Tanya coverage across both languages, the Samach-Vav depth gauge, and Sefer HaMaamarim by year.

## Data selection
`{"speaker": 40}` (canonical rows only).

| Slice | Filter | Count |
|---|---|---|
| All | `speaker(40)` | **[V]** 927 rec / 731.6 h (build prints 732 h); he 520 / 375.9 h, yi 407 / 355.7 h. Since d1-13: 924 / 728 h (three copies paired, data gap 10) |
| Tanya | `has(work,"work:tanya")` | **[V]** 290 / 257 h: Likkutei Amarim 225 (Hebrew only: ch. 1–8, 25, 31–32; Yiddish only: 34–36, 38–53; both: 18–24, 33, 37; neither: 9–17, 26–30), Shaar HaYichud 51 (he, ch. 1–11 and the intro), Igeres HaKodesh 14 (yi, 20 and 25) |
| Samach-Vav | `has(work,"work:hemshech_samach_vav")` | **[V]** 178 / 181 h; every row placed by `hemshech.maamar`: yi 10 of 42 maamarim (1–8, 12–13), he 7 (1–5, 12, 14) |
| Sefer HaMaamarim | `work:sefer_hamaamarim`, not Melukat | **[V]** 139 rows over 8 years (5643, 5659–5662, 5664, 5665, 5670); Melukat 11 rows, 3 maamarim of the Rebbe |
| Kuntres HaAvoda | `work:kuntres_haavoda` | **[V]** 58 / 10 h, chapters 1–5 |
| Torah Or, Likkutei Torah, Derech Mitzvosecha | | **[V]** 69, 17, 3 |
| Through the year | `has(cal,"*")` | **[V]** 409 rows on 23 days and months (Rosh Hashana 110, Purim 46, Sukkos 44 …) |
| Topics | no `work`, no `cal` | **[V]** 91 rows (89 with a topic) |
| Courses | the sources' own series (`series_method` `hm_series_label`, `hm_speaker_work`, `otzer_group`), rows by `series_ids`, mirrors folded | **[V]** 15 courses (yi 7, he 8); since d1-13 183 rows in no course (yi 99, he 84) |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/` | `site:home` | two track doors (Yiddish / Hebrew, hours, recordings, courses), start here, this season (the visitor's month, from `local_date`), doors into the sefarim and the year |
| `/yi/`, `/he/` | `site:courses` | one track's courses in reading order (`series_ord`), span from `start_section`/`end_section`, classes, parts, hours, local progress; below, the track's rows in no course (yi 101, he 84) in closed groups by sefer (first `work`), the year (`cal`) and topics, so the track's count on the home door is all on the page |
| `/courses/`, `/courses/:series/` | `site:courses`, `site:course` | both tracks side by side; one course: its classes in order, each a closed group of its parts headed by its chapter (`Subject.n`) and `Unit.title` |
| `/tanya/`, `/tanya/:book/:n/` | `site:tanya` | the coverage grid (every numbered chapter of each part, a Yiddish and a Hebrew mark with its parts, gaps shown); a chapter: the two tracks side by side, prev/next, link to `/tanya/<part>/<n>/` |
| `/samach-vav/`, `/samach-vav/:maamar/` | `site:samachvav` | the gauge (42 cells a row per track, from `hemshechim.json`); a maamar: two columns, link to `/hemshechim/samach-vav/m/<key>/` |
| `/rashab/`, `/rashab/:year/` | `site:rashab` | years of Sefer HaMaamarim (year sections, `Subject.short`); a year: its maamarim (`piece_sid`) with "read the maamar" (`Piece.ext_url`); Melukat under its own heading on the index |
| `/kuntres-haavoda/`, `/torah-or/` | `site:work` | per work, its sections (the row's most specific `section`) as closed groups of classes |
| `/moadim/`, `/moadim/:cal/` | `site:moadim` | days by month (the day subject's parent); a day: two columns |
| `/inyanim/`, `/inyanim/:topic/` | `site:inyanim` | topics of 5+ rows as doors, smaller ones in place; each row under its largest topic |
| `/about/` | `prose` | draft from the catalog only, for owner review |

125 pages, 6 MB. No list reaches 2 pages.

## Visual theme: two columns of one page
An open sefer with a Yiddish column and a Hebrew column. Quiet and studious: David Libre headings over Heebo. One colour per track used everywhere (door, grid cell, chip, column rule).

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-purple wa-light`; brand key `#5b2a86` (deep violet; passes the brand-scale check).
- **Fonts:** `david-libre`, `heebo`, `source-serif-4`.
- **Tokens:** `--ms-track-yi` `#8a5a00` (warm ochre; dark `#e3b25c`), `--ms-track-he` `#5b2a86` (dark `#c3a2ec`), `--ms-track-on`, soft tints for the doors, `--ms-gap` for untaught cells; paper surface `#fbf9f4` / `#17141c`.
- **Signature:** the Tanya coverage grid and the Samach-Vav gauge, rows of small cells.
- **Group:** `voices`.

## Data gaps
Switched to the data's fields on 2026-12-14 (`../integration-todo.md`, "Data gaps from the speaker mini-sites"):
1. **Course membership of canonical rows** (row 4, Done): a course's rows are the rows that list its series in `series_ids` (own, or `cluster` for the canonical row of a mirrored course: 1007594 101 rows, 1007585 9, 1008770 7, 1003465 12). The site no longer resolves `Series.r` through `cluster.canonical` to find members; it still maps a mirrored row to its copy's place in `Series.r` to play the course in order, since a row's `series_pos` is its place in its own `series_id` only. Series with the same rows fold into one course (630 / 1007732, 640 / 1007718, 19324 / 1006023); the `Series.links` tier-A join and "the first series' rows" are gone. The new series kinds are left out of the course list on purpose: `hm_class` (an HM class made a series: here it stays a class inside its course, e.g. the ten Samach-Vav maamar classes 30600–30611 inside 1007594) and `otzer_subject` (his parsha and topic talks, still on the track pages by sefer, year and topic).
2. **Unclustered copy** (row 10, Done): HM 6053 / otzer 1007755 are tier A now; ch. 23 lists the part once.
3. **Primary class** (row 12, Done): a row's class is `UnitRef.primary`, not "the unit holding most of his rows".
4. **Classes titled with his name** (row 12, Done): 19166 and 19145 are `סדר השתלשלות` and `השגת החיוב-השגת השלילה` (`title_method` `speaker_parent`); the site's fallback to the first row's title is gone.
6. **Torah Or sections are siblings**: still siblings, but sections now carry `Subject.level`; the Torah Or and Kuntres HaAvoda pages file a row under its section that is not a whole `book`, so a Vaera row goes under Vaera by level rather than by which has fewer recordings. Kuntres HaAvoda rows now carry one chapter each (row 6).

Still open:
5. **Possible duplicates in Torah Or / Likkutei Torah** (1332 / 1007569, 3273 / 54047, 1193 / 34519; class series 34469 was merged into 1332 in row 26, its 8 recordings are there now): not confirmed; for row 10's tier-B pairs and a listen.
6. **Parsha sections parented to their sefer** (`sec:torah_or:vaera` under `sec:torah_or:sefer_shemos`): not in the data; `level` is enough for this site.
7. **Dates**: only 16 of his 924 rows carry a stated year (`class_date.taught_year`), so the site shows none: no "latest" feed or order by when he taught.
8. **Hand content:** the about text (no biography in any source, row 14) and the start-here list (owner review).

## Acceptance
- Home total 927 (canonical), Yiddish 407 and Hebrew 520 on the doors.
- Every count links to the page that lists exactly those rows.
- The Tanya grid shows chapters 9–17 and 26–30 of Likkutei Amarim as gaps.
- The Samach-Vav gauge links each taught maamar to its page and to the hemshechim site's page.

## Replan 2026-12 (accepted 2026-12-17; built, see "Built 2026-12")

**Status: accepted by the owner on 2026-12-17 and built on 2026-12-18 ("Built 2026-12" below); kept as written, as the record of the plan.** Everything above describes the site on its hm + otzer selection (924 rows / 728 h). chasidut.net became a default mini-site source on 2026-12-18 ([chasidut-default.md](chasidut-default.md)); this site is pinned to `"sources": ["hm", "otzer"]` until this replan is accepted and built. With chasidut the selection is **1,188 rows / 1,020.5 h** (+29% rows, +40% hours: chasidut's rows are long, 66 minutes on average). Owner direction (INGESTING.md §6): keep what works, add what is new, or take a fresh look if the new data calls for it.

**Recommendation: extend.** The new rows are more of what the site already organizes: a Yiddish Samach-Vav course (85 rows), a Hebrew pass through Shaar HaYichud (44), Sefer HaMaamarim 5665 (11), festival talks (26) and a few sefer classes. The one new kind is **farbrengens** (46 rows, 81 h), which needs one new page. Two tracks of courses, the Tanya grid, the Samach-Vav gauge and Sefer HaMaamarim by year all still fit. A fresh look would only be worth it if the new data showed another way he taught, as R' Chaim Shalom's did (a yearly cycle, a calendar shiur). It does not. What it does show is the second Yiddish course through Samach-Vav, which deepens the gauge. Three fields are missing upstream, and without them a fifth of the new rows reach no page (§4).

Profile source: data build `3de3fc887b7f9f47` (`sites/dist/data/v1/`), `slices/speaker/40.json` (1,471 rows), the site's `select` with the default sources (`{"speaker": 40}`, canonical rows), plus `chasidut/data/archive_ids/` for his 271 items. Counts are canonical rows unless stated. The sum matches `speakers.json` `total` (1,188 / 1,020.5 h).

### 1. Profile

**By source**

| src | Rows | Hours | Notes |
|---|---:|---:|---|
| otzer | 603 | 427.8 | 276 more are copies (not counted) |
| HM | 321 | 300.6 | all Yiddish |
| chasidut | 264 | 292.1 | 7 more are tier-A copies of otzer recordings (not counted); 3 are tier B (`size_otzer_B`), still counted. No stubs, no נמחק. **None playable**: all 264 have `audio_status` `pending`, `link` to video.chasidut.net |
| **all** | **1,188** | **1,020.5** | |

**Duplicates.** A length test (a chasidut row with an otzer or HM row 1 s shorter to 6 s longer, the HM offset) finds no more than chance: 202 rows have such a partner, against 199 and 201 in the control windows (+50…57 s, −60…−53 s). So there is no hidden HM block like R' Chaim Shalom's. Two specific suspects remain:
- **Shaar HaYichud, chasidut 5773–5774 (44) against the otzer Hebrew course (51).** Same chapters and similar part counts (ch. 3: 6 and 6; ch. 7: 11 and 11). The chasidut lengths run 4–15% longer, which could be the same classes with the video's lead-in kept. Needs an audio check.
- **The 2 Iyar 5773 farbrengen**: HM 12022 + 12023 (7,939 s) and chasidut c-49i + c-49j (7,740 s), the same occasion, year and language, cut differently.

**By language** (`l`)

| | Rows | Hours | Sources |
|---|---:|---:|---|
| Yiddish | 560 | 520.6 | HM 321, chasidut 155, otzer 84 |
| Hebrew | 519 | 374.8 | otzer 519 |
| **none** | **109** | **125.1** | chasidut. `chasidut/data/archive_ids` itself has `spoken_lang` null for them: only 159 of his 271 items name the language in their text (`text_language_word`, all `yi`), and 3 more come from an archive twin (`archive_match`, `he`). `speaker_majority` was not applied: he teaches in both languages. The descriptions of the 109 name places (היכל מנחם בני ברק, אור חיה, ביתר עילית), which suggests Hebrew but does not state it |

Before chasidut the tracks were Yiddish 405 and Hebrew 519.

**By work** (a row counts under each of its works; the chasidut column is the new rows)

| Work (route) | Rows | Hours | chasidut | What chasidut adds |
|---|---:|---:|---:|---|
| Tanya (`/tanya/`) | 341 | 307.0 | 53 | Shaar HaYichud 44 (ch. 1–7 and חינוך קטן, 5773–5774, `l` null on 43), Likkutei Amarim 6 (ch. 46, 48), Igeres HaKodesh 3 (siman 20) |
| Hemshech Samach-Vav (`/samach-vav/`) | 262 | 261.1 | 85 | one series, c-bygsd895 "מאמרי חסידות / המשך תרסו", Yiddish (83; 2 `l` null), 5773–5780: in title order, a course on maamarim 8–10, HaChodesh, Ki Imcha, Vaydaber (Kedoshim), Usfartem and Behar's Ki Savo'u (5773–5778), then from Yom Tov shel Rosh Hashana again: maamarim 1, 2, 4 and 5 (5779–5780). Plus 3 topic classes ("שיעור בנושא …") filed in the same subcategory. **0 of 85 carry `hemshech.maamar`** |
| Sefer HaMaamarim + Melukat (`/rashab/`) | 167 | 143.7 | 17 | 5665: 11 Yiddish classes (5778) with `year:5665` but **no year section and no `piece_sid`**; Melukat 5: יבחר לנו 5723 (section and piece present) |
| Torah Or, Likkutei Torah, Derech Mitzvosecha (`/torah-or/`) | 103 | 61.2 | 14 | LT Rosh Hashana 5, LT Korach 3, TO Megillas Esther 3, DM מחיית עמלק 3 (a new section here); all with `section` |
| Kuntres HaAvoda (`/kuntres-haavoda/`) | 58 | 10.1 | 0 | |
| no work | 257 | 237.3 | 95 | farbrengens 46, festival talks (מועדי השנה) 26, נושאים שונים 13 (עבודת המידות 9), tefila 4 (עלינו לשבח), the Rayatz's שיר המעלות ממעמקים 5688 4 (**a maamar with no work or piece**), 2 others |

**By genre:** maamar 584 (chasidut 113), ideas 143 (none new), **farbrengen 50 / 86.0 h** (chasidut 46 / 81.3 h; was 4 HM rows), none 411.

**By series.** His 264 chasidut rows sit in 43 chasidut series (`name_method` `site_category_subcategory`, `series_method` null). Most are one chapter, one occasion or one talk: Shaar HaYichud ch. 7 (11), ch. 6 (10), Pesach talks (12), Yud-Tes Kislev farbrengens (9). One is a real course, the Samach-Vav subcategory (85). **None of the 264 lists a course series in `series_ids`**, so none joins the site's courses (`COURSE_METHODS`). All 264 fall into the track pages' "in no course" groups.

**By year** (`class_date.taught_year`): chasidut 215 of 264 dated: 5773 22, **5774 66**, 5775 27, 5776 4, 5777 6, 5778 36, 5779 33, 5780 19, 5781 2; 49 undated. A real day (`recorded_date`) on 55. HM and otzer: 18 of 924 dated (otzer 5766 11, HM 5759/5773 6, two carried `from_chasidut_copy`). So **about 20% of the site is dated**, nearly all of it chasidut.

**Calendar** (`cal`): 493 rows (chasidut 85). The largest days: Rosh Hashana 130 (+20), Sukkos 49 (+5), Purim 48 (+2), Shavuos 43 (+4), Pesach 37 (+13), Yud-Tes Kislev 9 (new), Yud-Alef Nissan 8 (new).

**Farbrengens:** 46 chasidut rows in 22 events (`event.key`, method `occasion_year`, on 41 rows; the other 5 are in "התוועדויות / שונות" with no occasion), 5773–5780: Yud-Tes Kislev 9, Yud-Alef Nissan 8, Gimmel Tammuz 7, Sukkos/Simchas Torah 5, Yud-Beis Tammuz 5, other 12. The 4 HM farbrengens (2 Iyar 5773, Motzaei Shabbos Mishpatim 5759) carry no `event`.

**Classes.** Chasidut rows have no `units`, so the site's `classes()` makes each one a lone class titled by its own title. 203 of 264 carry `part_no` (`title_chelek`), and all have `series_pos`.

### 2. The current site against the new data

What happens if the pin is dropped and nothing else changes (rows the route's own filter takes, before → after):

| Route | Before → after | What goes wrong | Verdict |
|---|---|---|---|
| `/` | doors | the Yiddish door 405 → 560; Hebrew stays 519; **109 rows are on neither track door**, so the doors no longer add up to the total. No farbrengen door | **extend** |
| `/yi/` | in no course 99 → **254** | 155 chasidut rows, all in no course, so the Samach-Vav course (83) is listed as loose classes by sefer | **extend** (passes as courses, §3) |
| `/he/` | 84 → 84 | the Hebrew chasidut rows (Shaar HaYichud) have no `l`, so they are missing | needs `spoken_lang` |
| `/courses/`, `/courses/:series/` | 15 courses | unchanged: no chasidut row is in a course | **extend** |
| `/tanya/`, `/tanya/:book/:n/` | 288 → 341 | 52 of the 53 new rows have no `l`; the grid and the two columns filter by `l`, so they **reach no page** | **keep**, needs `spoken_lang` |
| `/samach-vav/` | placed 177, unplaced 0 → **85** | all 85 under "not placed at one maamar": the same failure that broke hemshechim's R2 | **extend**, needs `hemshech.maamar` |
| `/rashab/`, `/rashab/:year/` | 150 → 167 | 11 rows of 5665 have no year section, so they fall under "Year not given" with no maamar | **keep**, needs the section and piece |
| `/torah-or/` | 89 → 103 | 3 DM rows have no `l` | **keep** |
| `/kuntres-haavoda/` | 58 | | **keep** |
| `/moadim/`, `/moadim/:cal/` | 408 → 493 | 41 farbrengens are scattered over the days with the classes; 12 rows have no `l` and are left out of both columns | **keep**, farbrengens under their own subheading |
| `/inyanim/`, `/inyanim/:topic/` | 91 → 117 | 5 farbrengens with no occasion and the 4-row 5688 maamar land here with no topic | **keep**, minus farbrengens |
| missing | | farbrengens (50 / 86 h) have no page of their own | **new** `/farbrengens/` |

Rows that would reach no page at all: the 109 with no language on every track view (they can be reached only on `/moadim/`, `/inyanim/` or `/torah-or/` lists, which are not split by track), and the 85 Samach-Vav rows sit in a catch-all. Nothing overflows 2 pages: the largest list, `/yi/`, at 254 rows in closed groups, stays on one page. Overflow is not the problem; reach is.

### 3. Routes after the replan

All within one page of 200 rows (no route needs a second page) and about 3 screens, rows in closed groups. "Rows" is the largest page of the family.

| Route | Module | Change | Rows (largest page) | Pages |
|---|---|---|---:|---:|
| `/` | `site:home` | track doors Yiddish 560 and Hebrew 519, plus the 109 rows once `spoken_lang` places them (Hebrew up to 628); doors: Tanya 341, Samach-Vav 262 ("three courses, two in Yiddish"), Sefer HaMaamarim 167, Kuntres HaAvoda 58, Torah Or and Likkutei Torah 103, **Farbrengens 50 (new)**, Through the year 493, Topics ~108; start here unchanged, plus "Samach-Vav in Yiddish, 5779" | 0 | 1 |
| `/yi/` | `site:courses` | courses: the 7 HM/otzer courses, and 2 chasidut passes (§4 item 3: Samach-Vav 5773–5778 ~48 rows, 5779–5780 ~35) and Sefer HaMaamarim 5665 (11); in no course, about 160, in closed groups by sefer, farbrengens, the year and topics | ~160 in no course | 1 |
| `/he/` | `site:courses` | the 8 courses, and the Shaar HaYichud 5773–5774 pass (44) if its rows are Hebrew; in no course 84 + up to 65 | ≤ 150 | 1 |
| `/courses/` | `site:courses` | both tracks; a course is a source series (`series_method` in `COURSE_METHODS`) **or a chasidut pass (`pass.key`)**, never a chasidut subcategory by itself | 0 (≈19 cards) | 1 |
| `/courses/:key/` | `site:course` | a pass's page: its classes grouped by `hemshech.maamar` / `section`, parts by `part_no`, then `series_pos` | 101 (1007594, unchanged) | ~19 |
| `/tanya/` | `site:tanya` | unchanged; the Hebrew mark of Shaar HaYichud ch. 1–7 gains the second pass | 0 | 1 |
| `/tanya/:book/:n/` | `site:tanya` | inside a column, groups per course/pass | 22 (Shaar HaYichud 7) | ~60 |
| `/samach-vav/` | `site:samachvav` | **the gauge gets one row per course, not per track**: HM Yiddish (1–8, 12–13), otzer Hebrew (1–5, 12, 14), chasidut Yiddish 5773–5778, chasidut Yiddish 5779–5780. A track row would hide that he taught maamarim 1–5 twice in Yiddish. The unplaced list keeps only the 3 topic classes | 3 unplaced | 1 |
| `/samach-vav/:maamar/` | `site:samachvav` | two columns; in the Yiddish column a group per course | ~50 (Yom Tov shel Rosh Hashana: 19 HM + 13 otzer + ~16 chasidut) | ~22 (was 16) |
| `/rashab/`, `/rashab/:year/` | `site:rashab` | unchanged; 5665 gains 11 once it has the section and pieces | ~16 (5665) | 9 |
| `/kuntres-haavoda/` | `site:work` | unchanged | 58 | 1 |
| `/torah-or/` | `site:work` | unchanged; Derech Mitzvosecha gains the מחיית עמלק section | 103 | 1 |
| `/farbrengens/` | **new** (`site:farbrengens`) | by year (5759, 5773–5780), each year's farbrengens as closed groups (an `event.key` is one farbrengen, headed by its occasion `cal` and its year; parts by `part_no`), a year index on top; rows with no event (5 chasidut, 4 HM) under "Other farbrengens" in their year. Two columns would be half-empty (Yiddish 29, unknown 21 today), so the track is a chip on the group instead | 50 (48 after the 2 Iyar duplicate) | 1 |
| `/moadim/` | `site:moadim` | unchanged; days gain counts | 0 | 1 |
| `/moadim/:cal/` | `site:moadim` | farbrengens of the day under their own subheading in each column, linked to `/farbrengens/#<event>` | 130 (Rosh Hashana, was 110) | ~25 |
| `/inyanim/`, `/inyanim/:topic/` | `site:inyanim` | `genre:farbrengen` leaves for `/farbrengens/`; a new topic door: מידות (9); the 5688 maamar moves to `/rashab/` or a sefer once it has a work | ~108 index, largest topic 66 (tefila) | ~15 |
| `/about/` | `prose` | a paragraph on chasidut.net: the second Yiddish Samach-Vav course (5773–5780), the farbrengens, and that its audio plays from the source until the copies are up | | 1 |

About 140 pages (125 today). `find dist/mini/gopin -type d -name page` should still print nothing.

**Home doors, in order:** the two track doors (Yiddish, Hebrew, hours, recordings, courses); then Tanya, Samach-Vav, Sefer HaMaamarim, Kuntres HaAvoda, Torah Or and Likkutei Torah, **Farbrengens**, Through the year, Topics. Each door's `where` gives its count, and the count links to its page. The Farbrengens door's `where` is `{"has": ["genre", "genre:farbrengen"]}`. Topics' gains `{"not": {"has": ["genre", "genre:farbrengen"]}}`, so the doors still do not double-count farbrengens with Topics. They still double-count with Through the year, as today.

### 4. Fields each page reads, and what is missing upstream

| Page | Fields |
|---|---|
| every list and track view | `l` (from `spoken_lang`), `duration_s`, `play` / `link`, `canonical`, `part_no`, `series_pos` |
| home, `/yi/`, `/he/`, `/courses/…` | `series_ids` + `Series.series_method` / `series_ord` (source courses); **`pass.key` / `pass.year` / `pass.pos`** (chasidut courses); `units` + `UnitRef.primary` + `Unit.title` (HM/otzer classes) |
| `/tanya/…` | `work`, `section`, `Subject.n` / `ord`, `l`, `pass.key` |
| `/samach-vav/…` | **`hemshech.maamar`**, `hemshechim.json`, `l`, `pass.key` |
| `/rashab/…` | `work`, **the year `section`** (`sec:sefer_hamaamarim:rashab:<year>`), **`piece_sid`**, `Piece.ext_url` |
| `/torah-or/`, `/kuntres-haavoda/` | `work`, `section`, `Subject.level` |
| `/farbrengens/` | `genre:farbrengen`, **`event.key`**, `cal`, `class_date.taught_year`, `part_no` |
| `/moadim/…` | `cal`, `Subject.parent` (month), `genre`, `event.key` |
| `/inyanim/…` | `work` (none), `cal` (none), `genre`, `topics` |

**Being carried now** (another agent is bringing `taught_year`, `spoken_lang` and the farbrengen `event_key` into the unified rows; assumed to exist). In this build his rows already show them: `class_date.taught_year` on 215 of 264, `event` on 41 of 46 farbrengens, `spoken_lang` on 155. Carrying them does not fill the gaps below, because the source has no value for those rows.

| # | Field | Coverage now | Needed for | What to do |
|---|---|---|---|---|
| 1 | **`spoken_lang` for his 109 chasidut items** | 162 of 271 items (`text_language_word` 159, `archive_match` 3); 109 null | every track view: tracks, Tanya, Samach-Vav, the day columns | Not derivable from the text: no language word. A listen per subcategory (about 25), recorded as `override` with the subcategory key, in `chasidut/data` (`archive_ids` overrides), with a doc line. `speaker_majority` is wrong for a bilingual speaker, and the venue in the description is not a language statement |
| 2 | **`hemshech.maamar` on chasidut Samach-Vav rows** | 0 of 85 | the gauge, the maamar pages | The same placement unified gives HM/otzer rows (`hemshech.method`), applied to chasidut rows of `work:hemshech_samach_vav`; target 82 (the 3 topic classes stay unplaced). The same gap blocks the hemshechim site (chasidut-default.md) |
| 3 | **`pass` for his works** | 0 of 271 (`pass_key` empty) | chasidut courses on `/yi/`, `/he/`, `/courses/`, the gauge rows | The `section_restart` rule over maamar order once item 2 is in (Samach-Vav: expect a pass 5773–5778 and one 5779–5780), and over section order for Shaar HaYichud (5773–5774) and Sefer HaMaamarim 5665. Where the rule fails, the row stays in no course: no harm |
| 4 | **Sefer HaMaamarim 5665: year section and `piece_sid`** | 0 of 11 (they carry `year:5665` only) | `/rashab/5665/` | Map the subcategory "ספר המאמרים תרסה" to `sec:sefer_hamaamarim:rashab:5665` (`archive_map.json`); pieces by the existing maamar matcher where the titles name them |
| 5 | **שיר המעלות ממעמקים 5688** (the Rayatz) | no `work`, no `piece_sid` (4 rows) | `/rashab/` or a sefer page, instead of topics | A `piece` for the maamar (the hand map of מאמרי חסידות subcategories, reb-chaim-shalom.md §7 item 8) |
| 6 | **`event` on HM farbrengens** | 0 of 4 | `/farbrengens/` | Carry `hm_event` into `event` (one key per farbrengen), or leave them as "Other farbrengens" |
| 7 | **Duplicates**: Shaar HaYichud 5773–5774 (44) against otzer (51), and 2 Iyar 5773 (HM 12022/12023 and c-49i/c-49j) | not checked | the totals, the "second Hebrew pass" | An audio check (the HM pass's fingerprint method) on these 46 chasidut items |
| 8 | **R2 copies** | 0 of 264 playable | playback | Upload (`audio_status`); until then they are listed and link to video.chasidut.net |

Not needed: units for chasidut rows (a pass page groups by maamar or section and orders by `part_no`, both fields), a year view (about 20% of the site is dated), and weekdays.

### 5. Order of work

1. Upstream 1–4 (language, maamar, pass, the 5665 section), then rebuild `chasidut/data` and `npm run build:data`. Items 5–7 can follow.
2. Drop the pin (`sources`, `sources_note`) from `site.json`. Add the Farbrengens door and route, and the `/inyanim/` and Topics-door exclusion. Teach `courses()` to take `pass.key` courses, and give the gauge one row per course.
3. Checks: `npm run check:consumable` with no new failure for gopin; `find dist/mini/gopin -type d -name page` empty; every chasidut row's `data-id` on a page of the site (the check chasidut-default.md used); acceptance: home 1,188 / 1,020.5 h (less any duplicates item 7 confirms), and the track doors add up to the total.

### Decisions for the owner

1. **Keep, extend or fresh?** Recommendation: **extend.** The new rows fit the two tracks, the sefarim and the year. The only new kind is farbrengens, and it gets one page.
2. **What a chasidut "course" is.** Recommendation: **a pass (`pass.key`)**, as decided for R' Chaim Shalom. A chasidut subcategory is a course only through its pass. The Samach-Vav subcategory holds two passes and three topic classes.
3. **The Samach-Vav gauge: one row per track or per course?** Recommendation: **per course** (four rows). He taught maamarim 1–5 twice in Yiddish, and a track row hides that.
4. **Farbrengens:** a new `/farbrengens/` page and home door, or only on the day pages? Recommendation: **both**: the page (50 rows by year and event), and on each day page under its own subheading.
5. **Build now or wait?** Recommendation: **wait for upstream items 1–3.** Without `spoken_lang`, 109 rows (125 h) are on no track, and without `hemshech.maamar` all 85 Samach-Vav rows are "not placed". Building before then would mean reading titles, which AGENTS.md forbids, or shipping a site with a hole. Keep the pin until then.
6. **The Shaar HaYichud pass and the 2 Iyar farbrengen:** count as new before the audio check? Recommendation: **check first** (item 7). Until then the site shows them as separate classes, and the about page does not call Shaar HaYichud a second Hebrew course.
7. **A year view?** Recommendation: **no**, not while only about 20% of his rows are dated. Years appear where the data has them: on farbrengens and on pass courses.

**Owner decision 2026-12-17:** all recommendations in "Replan 2026-12" above accepted as written.

## Built 2026-12

Built 2026-12-18 on data build `e4dc99608d5bf9ba` (`sites/dist/data/v1`), after the audio checks of the same day (`chasidut/docs/archive-ingest.md` "Audio checks"). Site files: `sites/minisites/sites/gopin/` (modules, `site.json`, `test/modules.test.ts`).

**Selection.** `site.json` drops the `"sources": ["hm", "otzer"]` pin and its `sources_note`: `{"speaker": 40}` over the default sources. **1,186 rows / 1,018.3 h**, equal to `speakers.json` `total` (1,186 / 1,018.3 h): otzer 603, HM 321, chasidut 262 (the plan's 264, less c-49i and c-49j, which the audio check found to be HM 12022 / 12023 and the data now pairs). By language (`l`): Yiddish 568 / 530.3 h, Hebrew 602 / 456.1 h (the 83 Shaar HaYichud and other chasidut rows the audio check found Hebrew, `spoken_lang_method` `audio_check`), **none 16 / 31.9 h**, all chasidut.net farbrengens the audio check left for owner review (chasidut/TODO.md item 8). Every chasidut row is playable now (`audio_status` `ok`, from R2). **149 pages** (125 before), 6.7 MB.

**Every row reaches a page.** Checked on the built HTML (a `data-id` per row, scratch script): 1,186 of 1,186, none only on the home page.

### Routes as built

| Route | Module | What changed | Rows (largest page) | Pages |
|---|---|---|---:|---:|
| `/` | `site:home` | track doors Yiddish 568 and Hebrew 602; under them a line for the 16 rows with no language ("all farbrengens, on the Farbrengens page"), so the doors and the total visibly add up; the new **Farbrengens** door (48); Topics' `where` leaves out `genre:farbrengen`; start here gains "Samach-Vav in Yiddish, 5779" (the chasidut.net classes on Yom Tov shel Rosh Hashana, `#r-yi-sc-bygsd895`) | 0 | 1 |
| `/yi/`, `/he/` | `site:courses` | courses unchanged (7 and 8); in no course: yi 262, he 167, in closed groups by sefer, **Farbrengens**, the year and topics; in a group, a subheading per chasidut.net series. The Samach-Vav group is an outline by maamar (`params.outline`), each line linking to that maamar's page at this series' place: listing the 91 rows there put `/yi/` at 473 KB, over the 450 KB page budget | 174 (yi) | 2 |
| `/courses/`, `/courses/:series/` | `site:courses`, `site:course` | unchanged: 15 courses. `courses()` now also takes a chasidut pass (`pass.key`, id `p<course.id>`), a pass page grouping its rows by section; none of his rows has one (below) | 141 | 16 |
| `/tanya/…` | `site:tanya` | unchanged grid; a chapter column has a subheading per course and per chasidut.net series (Shaar HaYichud ch. 1–7 gains the chasidut.net Hebrew course, kept apart from otzer's, as the audio check found it a different course) | 22 | 57 |
| `/samach-vav/` | `site:samachvav` | the gauge has **a row per run** (lib.ts `runs`): the HM Yiddish course (10 of 44 maamarim, 108 rows), the chasidut.net series `c-bygsd895` (14 maamarim, 85 rows; a cell names the years its rows state), the Yiddish classes in no course (2 maamarim, 6 HM `hm_class` rows), the otzer Hebrew course (7, 63). Unplaced: the 3 topic classes | 3 unplaced | 1 |
| `/samach-vav/:maamar/` | `site:samachvav` | a column has a subheading per run (Yom Tov shel Rosh Hashana: Yiddish HM course 19, chasidut.net 16, other 2; Hebrew 11) | 48 | 18 |
| `/rashab/…` | `site:rashab` | 5665 is a year page now (its 11 chasidut rows carry `sec:sefer_hamaamarim:rashab:5665` and their piece); Melukat gains יבחר לנו 5723 | | 10 |
| `/kuntres-haavoda/`, `/torah-or/` | `site:work` | unchanged; Derech Mitzvosecha gains מחיית עמלק | 103 | 2 |
| `/farbrengens/` | **new** `site:farbrengens` | 48 rows / 83.8 h by year (5759, 5773–5780), a year index on top; a closed group per farbrengen (`event.key`, 24 from chasidut.net) headed by its occasions (`cal`) and year, parts by `part_no`, a language chip (or "Language not yet known"); the 4 HM rows (no `event`) as "Other farbrengens" of 5759 and 5773, by class | 48 | 1 |
| `/moadim/…` | `site:moadim` | a day's farbrengens last in each column under their own subheading, each linking to `/farbrengens/#<farbrengen>`; rows with no language below the columns | 130 (Rosh Hashana) | 35 |
| `/inyanim/…` | `site:inyanim` | farbrengens leave for `/farbrengens/` | | 8 |
| `/about/` | `prose` | a paragraph on chasidut.net (the second Yiddish Samach-Vav course, the Shaar HaYichud course, Sefer HaMaamarim 5665, the farbrengens, the 16 rows with no language) | | 1 |

**Rows with no language.** Every two-column view (`lib.ts` `columnsHtml`) lists rows whose `l` is null in a block below the two columns, headed "Language not yet known", instead of guessing a track or dropping them; `/farbrengens/` marks them with a chip. When the owner decides those series (chasidut `data/overrides/spoken_lang.json`), they move to their track with no site change.

### Deviations from the plan, and why

1. **No pass courses.** The plan made his chasidut.net Samach-Vav (two Yiddish passes, 5773–5778 and 5779–5780), Shaar HaYichud (5773–5774) and Sefer HaMaamarim 5665 courses through `pass.key` (upstream item 3). The pass rule does not hold for his works (chasidut/TODO.md item 2: few Samach-Vav maamarim a year with breaks of months; two Shaar HaYichud runs interleaved by date), so no row of his carries `pass`. As the plan allows ("where the rule fails, the row stays in no course"), they stay in no course; `courses()` takes passes, so they become courses when the data has them, with no site change. Not derived in site code: the years are not split into passes on the page.
2. **The gauge: one chasidut.net row, not two.** Without passes, the gauge row for the chasidut.net classes is their series (`c-bygsd895`, a series with `shape` `course`), not a course: the owner's decision 2 keeps a chasidut subcategory from being a course by itself, so it is a gauge row and a subheading, never a course card. Each of its cells names the years its classes state (`class_date.taught_year`), which shows the two passes (maamarim 1–5 in 5779–5780, 8–21 in 5773–5778) without deriving them. The intro says so.
3. **`/yi/` outlines Samach-Vav.** The plan expected passes to take about 94 of the Yiddish rows into course cards; without them `/yi/` listed 262 loose rows and reached 473 KB. The Samach-Vav group is an outline by maamar (each maamar's parts, hours and years, linking to the maamar page at the series' anchor), and the rows are listed on those pages.
4. **Shaar HaYichud is not "a second Hebrew pass" by pass.** The audio check settled the plan's decision 6: the chasidut.net classes are a different course from otzer's. They show as their chasidut.net series (one per chapter) beside the otzer course on each chapter page and under Tanya on `/he/`; the about page calls them a course.
5. **Numbers moved.** 48 farbrengens, not 50: chasidut.net's 2 Iyar 5773 pair (c-49i, c-49j) is now a copy of HM 12022 / 12023, so 44 chasidut rows and the 4 HM rows; 24 events. The no-language rows are 16, not 109 (the audio check placed 83 as Hebrew and 10 as Yiddish by `series_majority`).
6. **Two consumable fixes.** The gauge's four rows of 44 cells are a `[data-sec-index][data-grid]` like the Tanya grid (they are the maamar pages' index; counted as cells they put `/samach-vav/` at R2 5,504), and a chasidut.net series inside a column is one group, so the build closes it on a heavy day page (Rosh Hashana was R1 2,422 with it open).

### Checks (2026-12-18)

`npm run build:mini -- --site gopin` passes (149 pages, 6.7 MB, largest page `/yi/` 334 KB); `find dist/mini/gopin -type d -name page` prints nothing; check:pages 0 lists over 2 pages; check:consumable no cell above the baseline, no gopin failure; check:links 0 broken; check:mini passes; minisites vitest 131 tests pass (8 new in `sites/gopin/test/modules.test.ts`); `tsc --noEmit` clean; `outbound.json` rewritten.

### Left for the owner

- The 16 farbrengens with no language (5773–5780 Yud-Alef Nissan, Sukkos, 14 Kislev, 5 Av, Shavuos, the Purim preparation): chasidut/TODO.md item 8.
- Passes for his works (chasidut/TODO.md item 2), which would turn the chasidut.net Samach-Vav, Shaar HaYichud and 5665 classes into courses.
- The farbrengens with no occasion (3 `occasion_upload_day` events: Pinchas 5773 and 5778, Purim preparation 5775) are headed by their first part's title as chasidut.net gives it.
- Still open from before: the start-here list and the about text (drafts), the Torah Or / Likkutei Torah suspects (data gap 5).

## The @chassidus channel (2026-12-21)

**Taken on 2026-12-22: see "Built 2026-12-22" at the end.** The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site was **pinned** to hm, otzer and chasidut (`sources_note`), so the [V] counts above stand. The channel would add 102 rows (+21% hours), 78 with no language, and the site is built on its language tracks. Take it after the audio language check.

## Replan 2026-12-22: the @chassidus channel (built, see the next section)

Measured on data build `02237714c0e4239a` (commit 1322aa0b) by removing the pin in a scratch copy and building the site. Canonical rows only, so hours are without copies. The file budget, the build order, the owner questions Q1–Q6 and the data gaps G1–G8 are in [ytchassidus-default.md](ytchassidus-default.md#replan-of-the-pinned-sites-2026-12-22).

**It can take the channel now, with two small layout fixes.** The reason for the pin is gone: 92 of the 102 rows now have a language (he 47, yi 45). Nine of the other ten are farbrengens, which have a page of their own whatever the language. **No owner question.**

| | Before | After | New |
|---|---:|---:|---:|
| Recordings / hours | 1,176 / 1,012 | 1,278 / 1,226 | 102 / 213 |
| Files | 170 | 180 | 10 |

All 102 rows are on a page, y-3nf included. Two pages fail `check:consumable` and must be fixed in the same change:
1. `/farbrengens/` (now 92 rows) weighs 3,694 (R1 and R2): close the year groups.
2. `/samach-vav/` weighs 2,446 (R1) and has 12 groups, nearly all of one row (R5): list the new classes that are in no course as one group.

**Data gaps:** ten rows (44 h) with no language; no `course` on the channel's Samach-Vav and Tanya classes (G1).

**Acceptance:** 1,278 rows / 1,226 h, all on a page; no failure in `mini/gopin`; about 180 files. **Effort:** small, about 15 minutes of agent time.

## Built 2026-12-22

Data build `ecb833bca9a7d81a` (commit ca069ac6).

| | Before | After |
|---|---:|---:|
| Recordings / hours | 1,176 / 1,012 | 1,278 / 1,226 |
| Pages / files | 149 / 170 | 159 / 180 |

- The pin and its `sources_note` are gone.
- **`/farbrengens/`** (92 rows): each year is a closed group. In it a farbrengen of one recording is its row, labelled with its occasion; one of several parts has a heading over its parts. Before, every farbrengen was a closed group, so the page would have been mostly one-row groups.
- **`/samach-vav/`:** the 11 channel classes with no maamar in the data are one list, not eleven groups.
- **`/yi/` and `/he/`:** the farbrengens are a line each (occasion, year, count), linking to their place on `/farbrengens/`. This was not in the plan: `/he/` came to 452 KB (limit 450) with every row on it, and is 402 KB now.
- A channel playlist says it is the channel's; the labels said chasidut.net for every series that has a `shape`. The notes on rows with no language no longer name chasidut.net alone.

**Acceptance (measured):** 1,278 rows / 1,226 h, all on a page; 0 failures in `mini/gopin`; 180 files.

**Data gaps:** 10 rows with no language; no `course` on the channel's Tanya classes (G1); **11 Samach-Vav classes (החודש הזה לכם and ויולך, 5666) have no `hemshech` maamar**, so they are not on their maamar's page.

## The channel's courses (2026-12-22)

Data build `e4fa01167fe5ab9f`: 67 of his 103 channel rows now have a `course`, and the 11 Samach-Vav classes of 5783 have their maamar as `section` and `piece_sid`. They still have no `hemshech`.

- **`/samach-vav/`**: those 11 are at their maamarim: 6 on החודש הזה לכם, and 5 on ויולך ה' את הים, which he had no page for. A row with no `hemshech` goes to the maamar that every other row of the archive on its `section` names (`samachvav.ts` `sectionMaamar`). When the data fills `hemshech`, the rule has nothing left to do. The list "not yet placed at a maamar" is down to 3.
- **Classes**: rows in no class and no series whose course is one maamar (`method` `piece`) are one class, per language, with the source's part numbers, holes kept (`lib.ts` `classes`). Before, each part was a group of its own.
- His other channel courses needed nothing: 45 rows are farbrengens, five are Tanya in their chapter, five are Sefer HaMaamarim under their year, and one is a sicha.

1,279 recordings / 1,228 h; 161 pages, 182 files (one page more). y-4zz, part 3 of ויולך, has no language, so it stands apart from the other parts.

## Mayonei Yisroel (2026-12-25)

The `mayonei` project became a default source ([drives-default.md](drives-default.md)): 1,278 → 2,324 recordings, 1,227 → 2,396 h.

- **Farbrengens** have a page a year (`/farbrengens/<year>/`); the index is one line a year. One page of all of them passed the page-size limit.
- **Classes of one recording**: four or more under a heading are one list, not a group each (`lib.ts` `splitSingles`).
- **Samach-Vav**: his Mayonei classes are one row in the gauge.
