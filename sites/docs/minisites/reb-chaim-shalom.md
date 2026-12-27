# reb-chaim-shalom — ר' חיים שלום דייטש

Spec for the mini-site at `/reb-chaim-shalom/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours: he had 967 at first, 4,475 since the chasidut.net ingest; rebuilt 2026-12, see "Built 2026-12").

## Audience
Two groups who learn a sefer through from the beginning with him: Hebrew-speaking listeners of his Otzer HaChassidus classes (1,245 rows) and Yiddish listeners of his Heichal Menachem classes (310 rows). Both want "the next class" of a whole sefer, not a flat list.

## Purpose
A curriculum. The archive's speaker page is one flat list of 1,555 rows, and the topic sites each show a slice of him mixed with other teachers. Here his teaching is about 20 whole-sefer courses, each played chapter → class → part, grouped by the Rebbe whose sefer it is. It also gives a home to the 40% of his hours that no topic site holds (the kuntresim, Derech Chaim, the Mitteler Rebbe's Shaar HaYichud, Siddur im Dach, Derech Mitzvosecha, Or HaTorah), and one hand-made path through his sefarim on avodas hatefila.

## Data selection
`{"speaker": 58}`, canonical rows only. **[V]** = counted on `dist/data/v1/` (build `6643e28c6a227950`).

| Slice | Filter / field | Count |
|---|---|---|
| All | `speaker(58)` | **[V]** 1,555 rec / 966.9 h (1,616 raw); otzer 1,252, HM 303; `l` he 1,245, yi 310 |
| Courses | series with 5+ rows (24, among them the class series `30612`, `30613`, `series_method` `hm_class`, and `1005615`, `otzer_subject`) | **[V]** 24 courses, 1,500 rows / 924 h (pipeline d1-13) |
| Courses in לשון הקודש / אידיש | `Series.lang`, or the class rows' `l` | **[V]** 16 / 7 courses |
| Tanya | `has(work,"work:tanya")` | **[V]** 494 (Likkutei Amarim 306, Igeres HaKodesh 92, Shaar HaYichud 49, Igeres HaTeshuva 26, Kuntres Acharon 18) |
| Sefer HaMaamarim / Melukat | `work:sefer_hamaamarim`, `…_melukat` | **[V]** 301 / 88; series 1004111 (293) holds both |
| Kuntres HaAvoda / HaTefila / UMaayan | `work:kuntres_*` | **[V]** 89 (he 59 in series 1003876, yi 30 in series 30613) / 29 / 46 (series 30612) |
| Siddur im Dach, Derech Mitzvosecha, Derech Chaim, Shaar HaYichud (Mitteler) | `work:` | **[V]** 157, 64, 57, 35 |
| Avodas hatefila | `has(topics,"topic:tefila")` | **[V]** 193 |
| Maamarim | distinct `piece_sid` | **[V]** 120 maamarim, 725 rows |
| Talks (no sefer) | `not has(work,"work:*")` | **[V]** 27 (17 with no genre, 6 farbrengen, 3 drasha, 1 ideas) |
| By Rebbe (`rebbe`) | | **[V]** Alter Rebbe 845, Rashab 209, the Rebbe 189, Tzemach Tzedek 113, Mitteler Rebbe 95, Maharash 51, Rayatz 23, none 30 |

## Pages and navigation

| Route | Module | Content |
|---|---|---|
| `/` | `site:home` | hero (archive total and this collection); "Start here" (three doors from `site.json`: Likkutei Amarim 1003566, Kuntres HaTefila 1005893, the maamar באתי לגני תשי"א); five doors (courses, sefarim, tefila, maamarim, talks); the language switch; the courses by Rebbe |
| `/courses/` | `site:courses` | every course as a numbered card (Hebrew-letter numbers in Hebrew chrome): title, language chip, classes · recordings · hours, coverage ticks, local progress; grouped by Rebbe, whole-sefer courses first |
| `/courses/:course/` | `site:course` | one course: tags (language, Rebbe, "also in Yiddish/Hebrew" by `work`), the coverage bar, progress, play all, then chapters → classes → parts. `:course` is the series id or `u<uid>` for a class with no series |
| `/lashon-hakodesh/`, `/yiddish/` | `site:courses` (`lang`) | the courses of one language |
| `/tefila/` | `site:courses` (`path`) | the avoda path: Kuntres HaTefila → Kuntres HaAvoda → Derech Chaim → Shaar HaYichud (Mitteler) → Siddur → Derech Mitzvosecha. **[G]** The order is a hand list in `site.json`, said on the page; owner to approve |
| `/tefila/all/` | `site:plus` → `shelf` | the 193 `topic:tefila` rows |
| `/sefarim/`, `/sefarim/:key/` | `site:index` | his sefarim (Tanya's five parts at top level; `work:tanya` and `work:kuntresim` skipped, so no row counts twice); each sefer page opens with its courses ("as a course, in order") |
| `/sefarim/tanya/<part>/`, `/<part>/:n/` | `site:toc`, `site:section` | Tanya by part and chapter; Likkutei Amarim chapters ungrouped (`group: none`), the other parts grouped by series |
| `/maamarim/`, `/maamarim/:piece/` | `site:maamarim`, `site:piece` | the 120 maamarim by the sefer they are printed in and year, closed groups with an index; "+N" links to `/maamarim/m/<sha10>/` for other teachers |
| `/sichos/` | `site:plus` → `shelf` | the 27 rows with no sefer, by the calendar |
| `/about/` | `prose` | what is here; sources. **[G]** No biography: it is not in the data; the owner supplies it |

304 pages (+404). Largest list: course 1004111 (293 rows, 2 pages, `data-paged-why`).

## Course order (fields only)
Chapters: a row's sections of the course's work (`section`; one chapter per row since team 5's `section_method` `title_narrow`), the finest level only (a Torah Or row's `book` section is dropped beside its `parsha`, `Subject.level`), in the order the course reaches them (`Series.r`, whose sections follow `Subject.ord` from the root down: the title page and introductions first). A row on two sections (Kuntres UMaayan "ג וד", which spans both) sits under a heading naming both. Rows with no section sit under their maamar (`piece_sid`), after the chapters. Classes and parts: `Series.r`, which follows unified `series_pos` (`Series.order_method`: section → class → part), a row's class its primary unit (`UnitRef.primary`), its part `units[].ord`. A page with more than 8 chapters groups them in runs ("פרק א – פרק ו"); a page with more than 12 rows opens with its groups closed. A course whose rows are 80% or more dated says when it was taught ("Taught 5776–5777", `class_date.taught_year`): 30612, 30613 and 19309.

Coverage: the work's leaf `section` subjects (`Subject.parent`, `facet`), in `Subject.ord` order; a tick is filled when a course row carries that section. Rows tagged with more than 3 sections don't count (they carry the kuntres' range, not a chapter: data gap 3). "Whole sefer" means every section is covered. Over 80 sections (Sefer HaMaamarim): the numbers only.

Rebbe of a course: the `rebbe` that 80% or more of its rows carry; otherwise "several Rebbeim" (only 1004111).

## Visual theme: a seder limud card
A syllabus pinned inside a sefer's cover. A deep ink-blue cover band (header, card tops), cream index cards with faint blue rules and an ochre margin line on a blue-grey page, Frank Ruhl Libre headings over Assistant, ochre only for progress (coverage ticks, heard bars, the playing row). It stays apart from tanya's parchment page (that site's ground is parchment, this one blue-grey with ruled cards) and from reb-yoel's black notice board.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-indigo wa-light`; brand key `#25386b`.
- **Fonts:** `frank-ruhl-libre`, `assistant`.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Frank Ruhl Libre", serif;
  --wa-font-family-body: "Assistant", system-ui, sans-serif;
  --wa-border-radius-scale: 0.35;
  --ms-cover: #1f2f5c; --ms-on-cover: #f6f1e4;
  --ms-ochre: #b5791e; --ms-ochre-text: #8a5a12;
  --ms-line: rgb(37 56 107 / 0.10); --ms-margin: rgb(181 121 30 / 0.55);
}
:where(:root), .wa-light {
  --wa-color-surface-default: #e9edf4; --wa-color-surface-raised: #fdfaf2;
  --wa-color-surface-border: #b9c3d6; --wa-color-text-normal: #18203a;
  --wa-color-text-quiet: #4f5872; --wa-color-text-link: #25386b; --ms-card: #fdfaf2;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #10162a; --wa-color-surface-raised: #1a2138;
  --wa-color-text-normal: #ece7da; --wa-color-text-link: #a9bdf0;
  --ms-card: #1a2138; --ms-cover: #0b1020; --ms-ochre: #e0a54a;
}
```

## Data gaps (for the upstream batch in `unified/`; the site designs around each)
Switched to the data (pipeline d1-12 and d1-13, `sites/docs/integration-todo.md` "Data gaps from the speaker mini-sites"):
1. **Class order within a series** (gap 2). **Done**: `Series.r` follows `placements.series_pos` (`order_method` `section_class_part` / `parsha_class_part`); 0 interleaving classes in every course (1004111 had 118). The course page's own class-first re-sort is gone (`course.ts` `chapters`): chapters are in `Subject.ord`, rows within a chapter in `Series.r`. Since row 20 `series_pos` sorts sections by `Subject.ord` (Likkutei Amarim 1003566 now opens with דף השער, then הקדמת המלקט), so the chapter re-sort by `Subject.ord` is gone: chapters come in `Series.r` order, maamar and "other" groups after them (`course.ts` `chapters`). The built pages are unchanged (Likkutei Torah 1003497 needed one more upstream rule: its Shir HaShirim rows also carry the broad `sefer_devarim` section, which no longer places a row that has a finer one).
2. **Kuntres UMaayan has no series** (gap 4). **Done**: series 30612 (`series_method` `hm_class`). The site's hand list of class courses (`units: [30612, 30613]` in `site.json`) and the class-course code in `lib.ts` / `course.ts` are gone; the course is `/courses/30612/` (was `/courses/u30612/`).
3. **Yiddish Kuntres HaAvoda: no series, no per-row sections** (gaps 4, 6). **Done**: series 30613, and each of its 30 rows is on one chapter (`section_method` `title_narrow`). Its course page now has the chapter outline (פרק א … ז) and the coverage bar (7 of 7: "whole sefer"); `MAX_ROW_SECTIONS` (a row on more than three sections did not count toward coverage) is gone, as no row carries a range now.
4. **Two works had no sections** (gap 6, team 5). **Done in part**: Or HaTorah's 49 rows are on its parts (`section_method` `title`: Inyanim 35, Shir HaShirim 12, Pesach, Bamidbar), so course 1005044 is outlined by part; Kuntres Acharon 15 of 18 are on a siman (course 1003848 by siman, with its coverage bar), 3 still on none (**Open**: no siman evidence), listed by maamar after the simanim.
5. **Language pairing.** No field links "the same sefer in the other language"; the site pairs courses by `Series.work` (a field). Not blocking.
6. **Rows outside any class:** 121 rows have no unit (37 in HM 722); each is shown as a class of one. Every course row now has a `part_no`.
7. **HM series names** (gap 17). **Done**: `Series.name` `תניא - לקוטי אמרים / Series #1` (`name_method` `hm_path_work`). The site still composes its label from `Series.segments` and `series_no` ("תניא - לקוטי אמרים · סדרה 1"), because `name` carries the English token "Series #1" in a Hebrew name; both are fields. A class series (`hm_class`) is titled by its `work` (its category's own title is the range, "פרק א - פרק ז").
8. **Front matter order in coverage bars** (gap 7). **Done**: Likkutei Amarim front matter has `Subject.ord` 1–4 (`ord_method` `front_matter`); the bars and chapter outlines put them first. Book-level sections (`level` `book`) are left out of the bars.
9. **Biography** is not in any source (gap 14); the about page stays a draft.
10. **Igeres HaKodesh rows without their part** (gap 9). **Done**: 1003777, 1003845, 1003846 now carry `work:tanya/igeres_hakodesh` (`fills` `section_parent`) and sit on the sefer board. No site change.
11. **Sefer HaMaamarim and Melukat overlap** (gap 17; integration-todo row 22). **Done** (2026-12-14): `unified/data/vocab/work_relations.json` is carried into `subjects.json` as `Subject.also_in` on the Melukat work (`{sid: work:sefer_hamaamarim, relation: same_maamarim, section: sec:sefer_hamaamarim:rebbe}`); the board shows Melukat as a sub-entry of Sefer HaMaamarim from it, and the `nest` setting is gone from site.json. Pages unchanged.
12. **Dates** (gap 1). 116 of 1,555 rows have a stated year (`class_date.taught_year`: HM file names), all on a few HM classes: only those three courses say when they were taught; no "latest" or by-year page (7%).
13. **Section labels** (gap 7 **Open**): 49 sections archive-wide still have no `label_en`.

## Acceptance
- Home total reads 1,555 / 967 h. **Pass.**
- Likkutei Amarim (1003566) shows 55 of 58 sections and plays in chapter order. **Pass** (no section descends in the built page).
- No class's parts interleave with another's on any course page. **Pass** (all 23 courses checked over the built HTML: every class contiguous, parts ascending).
- Kuntres UMaayan has a course page: `/courses/30612/` (its series since d1-12; was `/courses/u30612/`). **Pass.**
- `find dist/mini/reb-chaim-shalom -type d -name page`: only `courses/1004111/page` (2 pages). **Pass.**
- `npm run check:consumable`: no cell above the baseline; the site adds no failures. **Pass.**

## Review (2026-12-14)

Checked against `sites/dist/data/v1/` (`slices/speaker/58.json`): 1,555 canonical rows / 966.9 h on the home page; 23 courses (21 series of 5+ rows plus classes 30612, 30613) hold 1,489 rows; `/sefarim/` 1,528 rows with a work; `/sichos/` 27 without; `/tefila/all/` 193 (`topic:tefila`); `/maamarim/` 120 maamarim, 725 rows. No in-site link is broken (all 307 pages crawled, anchors included); only `courses/1004111` is paged (2 pages, with its note). Fixed in review:

- "1 classes" / "1 courses" now read "1 class" / "1 course" (שיעור אחד / קורס אחד).
- The course page's pair link read "Also inYiddish"; it has its space.
- The two class courses (Kuntres UMaayan, Kuntres HaAvoda in Yiddish) showed the language twice (title and chip); the chip alone carries it now. The `<title>` keeps it, to tell the two Kuntres HaAvoda courses apart.
- The sefarim board listed Sefer HaMaamarim Melukat as its own top entry beside Sefer HaMaamarim, though 85 of its 88 rows are also in Sefer HaMaamarim's 301; it is a sub-entry now (data gap 11).
- Phone: the home page's Rebbe shelves and language pills broke "125 שעות" across lines; the stats now sit under the name, and the doors are two to a row.

## Replan 2026-12 (accepted, built)

**Status: accepted by the owner (2026-12-18) and built; see "Built 2026-12" at the end.** Everything above "Replan" describes the site as first built on 1,555 rows; it is kept as history. This section replans it for the chasidut.net ingest (pipeline d1-15, [`chasidut/docs/archive-ingest.md`](../../../chasidut/docs/archive-ingest.md)), which is his own site's archive and brings him from 1,555 recordings / 967 h to **8,089 / 4,468 h**. The owner's direction (2026-12-18): with growth this large, replan the site; keep what works, add what is new, or take a fresh look where that serves the new data better. The owner leans towards a fresh look.

**Recommendation: a fresh look at the top level, while keeping the parts that still fit.** The old site was a list of about 20 whole-sefer courses. That model no longer holds. On chasidut.net a "series" is one subcategory per speaker: a Tanya chapter, a Tehillim chapter, a month of Hayom Yom, a farbrengen occasion. It is not a course. Most of what is new (Tehillim, halacha, farbrengens, Hayom Yom) has no sefer at all. The profile below shows how he actually taught. He ran a **yearly cycle through all of Tanya** (5770–5782), a **second daily shiur in maamarim that followed the calendar**, **Tehillim with Rashi** every day for five years, **weekly halacha** classes, and **farbrengens** at the dates of the year. The new site is organized by those programs, by sefer → part → chapter, and by year. The theme, the maamarim and piece pages, the Tanya table of contents and section pages, and the sefarim board are kept and regrouped.

Profile source: `sites/dist/data/v1/` build `68d6e550f444ec7a`, `slices/speaker/58*.json` (4 parts, 9,223 rows), plus `chasidut/data/subcategories` for subcategory names. **Counted** means `canonical` and not flagged `chasidut_stub` / `chasidut_deleted`, the same rule as `speakers.json` `total`. Uncommitted pipeline work in the working tree at the time of writing (the halacha `area` column, `title_numbered_run` series, `item_map`) is noted where it applies. It is not yet in the profiled build.

### 1. Profile

**By source** (all of his rows in the build):

| | Rows | Hours | Counted rows | Counted hours | Notes |
|---|---:|---:|---:|---:|---|
| otzer | 1,313 | – | 1,252 | 698.1 | 755 of the 1,252 (434.9 h) have a tier-A chasidut twin, so the chasidut copy is the non-canonical one (see duplicates) |
| HM | 303 | – | 303 | 268.8 | all Yiddish; 116 carry `taught_year` |
| chasidut | 7,607 | 4,002.7 | 6,534 | 3,501.0 | |
| **all** | 9,223 | | **8,089** | **4,467.9** | = `speakers.json` `total` |

**Duplicates and stubs (chasidut rows):**

| What | Rows | Hours | Field |
|---|---:|---:|---|
| Tier-A twin of an otzer recording (non-canonical) | 787 | 451.4 | `same_as.method` `size_otzer_A` (all of them; his items were not in the HM audio pass) |
| Tier-B probable duplicate, still counted | 122 | 66.4 | `same_as.tier` `B` (about 40% are real duplicates, by the audio check) |
| Stub (under 2 minutes) | 249 | 4.7 | `chasidut_stub`. **224 are Hayom Yom readings** (median 1.6 min), real content the stub rule drops |
| Title נמחק | 37 | 45.5 | `chasidut_deleted`, all farbrengens: hours of audio behind a "deleted" title, to review |
| Two chasidut items in one otzer cluster | 33 pairs | | the site uploaded the same class twice |
| Same title and same length, both canonical | 8 pairs | | not caught |
| **Probable HM duplicates, not measured** | ~30–45 | ~35 | His 113 Yiddish chasidut rows against his HM rows: 46 have an HM row 2–5 s longer (the HM offset), against about 18 expected by chance (the control windows ±50–60 s give 57–61 per 10 s). Mostly Kuntres HaAvoda (19) and Likkutei Amarim (16). The HM pass left him out |

**Playback today:** 432 of his 6,820 canonical chasidut rows have `play` (R2 copy `ok`); the other 6,388 are `pending`. Until the copies are up the site lists them and links to video.chasidut.net.

**By chasidut.net category** (counted rows; "all" includes copies and stubs):

| Category | Counted | Hours | All rows | Subcategories | What it is |
|---|---:|---:|---:|---:|---|
| תניא - ספר של בינונים | 1,242 | 653.1 | 1,397 | 58 | Likkutei Amarim, by chapter |
| התוועדויות | 453 | 570.0 | 491 | 23 | farbrengens, by occasion |
| הלכה | 601 | 548.8 | 606 | 20 | halacha, by subject |
| מאמרי חסידות | 635 | 327.9 | 706 | 31 | Or HaTorah 190, Derech Chaim 179, hemshechim (Toras Shmuel, Tartzah, Vechacha, Ateres, RH 5703 …) |
| תניא - אגרת הקודש | 710 | 317.4 | 810 | 32 | by siman |
| תהילים עם רשי | 947 | 207.9 | 954 | 150 | by chapter |
| מאמרי הרבי | 287 | 144.8 | 384 | 49 | the Rebbe's maamarim, by maamar and year |
| תניא - שער היחוד והאמונה | 246 | 109.7 | 253 | 13 | |
| תניא - קונטרס אחרון | 169 | 99.6 | 192 | 9 | |
| תניא - אגרת התשובה | 219 | 99.2 | 245 | 12 | |
| תורה אור | 152 | 70.6 | 234 | 24 | by parsha and Chanukah/Purim |
| קונטרס העבודה | 94 | 51.8 | 152 | 7 | by chapter |
| סידור עם דאח | 89 | 48.2 | 193 | 10 | by shaar |
| ליקוטי תורה | 72 | 39.5 | 122 | 17 | |
| מיוחדים | 126 | 37.4 | 136 | 0 | specials, no subject (review `no_subject`) |
| ספר דרך מצוותיך | 70 | 27.8 | 81 | 5 | Shoresh Mitzvas HaTefila 45 |
| מועדי השנה | 24 | 26.5 | 27 | 9 | talks on the festivals |
| נר מצוה ותורה אור | 52 | 23.6 | 52 | 2 | the Mitteler Rebbe's Shaar HaYichud 36, Shaar HaEmuna 16 |
| תפילה, קונטרוס התפילה | 100 | 41.5 | 100 | 1 | Kuntres HaTefila (two categories) |
| נושאים שונים | 45 | 21.5 | 46 | 10 | |
| קונטרס ומעין | 37 | 14.7 | 37 | 0 | |
| היום יום | 153 | 11.1 | 377 | 15 | by month (224 stubs left out) |
| כתבי מהרל מפראג | 5 | 4.4 | 5 | 1 | Maharal, 5 classes |
| other (פרשת השבוע, שונות, נושאים בחסידות, none) | 6 | 3.7 | 7 | | |

Two corrections to the brief: **the hadranim on the Rambam (הדרנים על הרמבם) are not his.** He has 0 of that category's 19 items. His Rambam material is 6 Siyum HaRambam farbrengens (`topic:siyum_harambam`). Of the site's halacha (1,165 h), **549 h are his**; most of the rest is R' Sholom Ber Levin's. Of the site's farbrengens (1,814 h), **570 h are his**.

**By door** (a field rule, applied in this order: `work:tanya` → `topic:tehillim` → `topic:halacha` → `genre:farbrengen` → `work:hayom_yom` → any other `work` or `piece_sid` → the rest), counted rows:

| Door | Rows | Hours | Dated (`taught_year`) | Datable with the upload day as a ceiling |
|---|---:|---:|---:|---:|
| Tanya | 3,082 | 1,625.2 | 2,058 | 2,868 (93%, with otzer twins' dates carried) |
| Maamarim and sefarim | 2,230 | 1,187.4 | 1,123 | 1,665 |
| Farbrengens | 458 | 574.1 | 365 | 458 |
| Halacha | 601 | 548.8 | 416 | 601 |
| Tehillim | 946 | 207.6 | 911 | 946 |
| Hayom Yom | 155 | 11.5 | 111 | 155 |
| The rest | 617 | 313.3 | 417 | 601 |

"The rest" is mostly maamarim with no work sid: 216 in מאמרי חסידות (the hemshechim) and 182 in מאמרי הרבי. Upstream mapping (§7) moves them into Maamarim and sefarim and leaves about 220 rows: specials 124, festival talks 22, נושאים שונים 28, otzer/HM talks 21, Maharal 5, and a few more.

**By work** (counted; a row counts under each of its works): Tanya 3,082 (Likkutei Amarim 1,548 / 887 h, Igeres HaKodesh 805, Shaar HaYichud 295, Igeres HaTeshuva 246, Kuntres Acharon 187). Sefer HaMaamarim 356 (Melukat 130, mostly the same rows), Torah Or 276, Siddur 246, Or HaTorah 241, Derech Chaim 236, Kuntres HaAvoda 183, Hayom Yom 155, Likkutei Torah 147, Derech Mitzvosecha 137, Kuntres HaTefila 129, Kuntres UMaayan 83, Shaar HaYichud (Mitteler) 72, and under 15 each for Likkutei Sichos, Shaarei Ora, Toras Menachem, Pirkei Avos, Sefer HaSichos, Likkutei Levi Yitzchak, Maamarei Admur HaZaken, Toras Chaim and Imrei Bina. **Maamarim:** 135 distinct `piece_sid`, 1,006 rows (was 120 / 725). **Genre:** maamar 1,254, farbrengen 459 (575 h), daily 155, sicha 18; 6,184 with none. **Topics:** tehillim 947, halacha 601, tefila 282, shabbos 240. **Rebbe:** Alter Rebbe 3,752, Rashab 498, Tzemach Tzedek 378, Mitteler Rebbe 369, the Rebbe 651, Maharash 118, Rayatz 83, none 2,241.

**Language** (`l`): Hebrew 7,665, Yiddish 423 (391 h: HM 303, chasidut 113, otzer 7), English 1. Chasidut's language is `speaker_majority` on 6,420 rows. Yiddish is now 5% of the rows, down from 20%.

**Dates.** Chasidut rows carry `class_date.taught_year` on 5,285 of 6,534 (81%), with a real day on 4,513 (`desc_gregorian_weekday` 4,370, `desc_gregorian` 143). otzer rows carry none, HM 116. The upload day (`class_date.ceiling`) trails the class by a median of 3 days (90% within 18 days), so it is a good fallback for the year. Undated chasidut rows are mostly 2009–2011 uploads (897 of 1,249).

| Year (`taught_year`) | 5770 | 5771 | 5772 | 5773 | 5774 | 5775 | 5776 | 5777 | 5778 | 5779 | 5780 | 5781 | none |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| chasidut rows | 190 | 498 | 364 | 482 | 793 | 677 | 559 | 564 | 469 | 374 | 203 | 109 | 1,249 |
| hours | 117 | 256 | 242 | 252 | 331 | 308 | 300 | 309 | 243 | 222 | 123 | 52 | 744 |

Upload years: 2009 462, 2010 662, 2011 558, 2012 416, 2013 681, 2014 773, 2015 662, 2016 573, 2017 601, 2018 445, 2019 316, 2020 164, 2021 198, 2022 23.

**Length** (counted, all sources): under 2 min 23 rows; 2–10 min 944 (101 h); 10–20 min 1,667 (420 h); 20–30 min 1,646 (681 h); 30–40 min 1,269 (733 h); 40–60 min 1,639 (1,340 h); 60–90 min 729 (855 h); over 90 min 172 (338 h). Medians: farbrengen 69 min, halacha 54 min, Tehillim about 13 min, Hayom Yom under 2 min.

### 2. How he taught (what the data shows)

These are read from fields: `recorded_date` (weekday), section order in class-date order, and `taught_year`. They are for this plan and the about page. The site would not compute them.

- **Tanya: the whole sefer every year, Sunday to Friday.** In class-date order the sections restart once a year in a fixed sequence. Igeres HaKodesh runs about Av to Kislev, then Kuntres Acharon (Kislev), Likkutei Amarim (Teves to Iyar/Sivan), Shaar HaYichud (Sivan–Tammuz) and Igeres HaTeshuva (Tammuz–Av). Likkutei Amarim has 13 such passes from 5770 to 5782, with 45–185 classes each. The weekdays are even: Sun 153, Mon 140, Tue 133, Wed 141, Thu 141, Fri 155, Sat 1. Per cycle year (approximate: the year cut at 20 August, for this profile only): 5770 78, 5771 396, 5772 272, 5773 301, 5774 294, 5775 285, 5776 252, 5777 209, 5778 197, 5779 204, 5780 184, 5781 87, 5782 82, 5783 27; 214 with no date at all (otzer/HM rows with no twin).
- **A second daily shiur in maamarim, Sunday to Thursday, following the calendar.** Torah Or on Chanukah in Kislev, Purim maamarim and Megillas Esther in Adar, the Pesach maamarim (Likkutei Torah, 5655, 5678) in Nissan, and Derech Chaim every Elul (11 years). It also ran through whole sefarim: Derech Mitzvosecha's Shoresh Mitzvas HaTefila (5774), the Mitteler Rebbe's Shaar HaYichud (5774–5775), Or HaTorah (5776–5777), Kuntres HaTefila (5778) and Kuntres HaAvoda (5779), and Kuntres UMaayan (5779–5780).
- **Tehillim with Rashi, Sunday to Friday, 5773–5778** (947 classes, 208 h). It follows the monthly division of Tehillim, about 15–20 classes a month across the whole book, not book order. Chapter 119 has 62 classes.
- **Halacha, weekly.** Fridays (187 dated) and Tuesday/Thursday (65/105), 5770–5780. The Tuesday classes are numbered courses ("אמירה לנכרי – מחזור ה"). Subjects: Shabbos 240 (amira lenochri 64, muktzeh 52, bishul 24, other), brachos 89, Pesach 66, tefila 48, Rosh Hashana 43, Purim 29, Chanukah 23, Sukkos 17, and others.
- **Farbrengens at the dates of the year** (453 counted, 570 h, 5768–5782). Yud-Tes Kislev 56, Kislev 42, Yud-Beis Tammuz 41, Sukkos/Simchas Torah 36, Purim 36, Gimmel Tammuz 33, Yud Shvat 32, Chai Elul 29, Pesach 23, 24 Teves 16, Yud-Alef Nissan 13, other 50. An event is several parts: `part_no` is on 343 rows, and there are 136 occasion-year groups.
- **Hayom Yom, daily, 5770–5771** (377 readings of 1–5 minutes; 153 counted).

### 3. The current site against the new data

This is what happens if `select` gains `"extra_sources": ["chasidut"]` (or chasidut becomes a default source) and nothing else changes:

| Route | Today | With chasidut | Verdict |
|---|---|---|---|
| `/` | 5 doors, 3 "start here" courses | totals right; the doors miss 2,648 rows that have no work (Tehillim, halacha, farbrengens); "Tanya from the beginning" points at one otzer pass among 13 | **redo** |
| `/courses/` | 23 course cards | **349** series of 5+ rows, 325 of them chasidut subcategories (a chapter, a month, a Tehillim chapter, an occasion): a wall of cards, and none of the new ones is a course | **redo**: a course is a pass (work × year), §4 |
| `/courses/:course/` | 23 pages, largest 293 | 349 pages; largest 1004111 (293), Or HaTorah (190), Derech Chaim (179) | **keep** for the otzer/HM series that have no chasidut equivalent, linked from their sefer |
| `/lashon-hakodesh/`, `/yiddish/` | 16 / 7 courses | Hebrew is 95% of the rows; Yiddish 423 rows | **change**: drop the Hebrew page; keep a small Yiddish page (outline by door) |
| `/tefila/` | hand path of 6 otzer series | still works, but misses the chasidut Kuntres HaTefila (100), Kuntres HaAvoda (94) and Derech Mitzvosecha (70) | **change**: the path names works (`work:`), not otzer series |
| `/tefila/all/` | 193 | 282 (`topic:tefila`) | **keep** |
| `/sefarim/` | board of works | board of 5,441 rows with a work | **keep** (Tanya leaves it for its own door) |
| `/sefarim/:key/` | list in class order | Sefer HaMaamarim 349, Torah Or 276, Siddur 246, Or HaTorah 241, Derech Chaim 236: all fit 2 pages, but a 349-row list in class order mixes 10 years | **change**: by section, else by year |
| `/sefarim/tanya/<part>/` | TOC | 123 sections with counts | **keep** |
| `/sefarim/tanya/<part>/:n/` | rows grouped by series | up to 104 rows (Kuntres Acharon 4), 77 (Igeres HaKodesh 25), 70 (Likkutei Amarim 37). On chasidut the series *is* the chapter, so grouping by series gives one group | **change**: group by year |
| `/maamarim/`, `/maamarim/:piece/` | 120 maamarim, 725 rows | 135 maamarim, 1,006 rows (about 250 / 1,200 after §7 item 7) | **keep** |
| `/sichos/` | 27 rows without a work | **2,648** rows without a work: Tehillim, halacha, farbrengens, specials in one outline | **redo**: split into Tehillim, Halacha, Farbrengens and Talks |
| missing | | Tehillim 946, halacha 601, farbrengens 458, Hayom Yom 155–377, a year view | **new** |

### 4. The new site

**Axes.** (1) **His shiurim**: the programs in §2 are the home page's doors. (2) **Sefer → part → chapter**: Tanya, every sefer of the maamarim shiur, Tehillim → book → chapter. (3) **The year**: each Tanya cycle, each sefer's passes, farbrengens and halacha by year, and a page per year of everything he taught. (4) **Through the year**: farbrengens by occasion, and the seasonal maamarim and halachos by Hebrew month.

Every page stays within 2 pages of 200 rows and opens in about 3 screens (2,400 px, owner decision #16): rows sit in closed groups with an index where there are more than 8.

| Route | Module | What it shows | Rows (largest page) | Pages |
|---|---|---|---:|---:|
| `/` | `site:home` (redo) | hero (8,089 / 4,468 h); 6 program doors with years and counts: Tanya cycle, maamarim and sefarim, farbrengens, halacha, Tehillim, Hayom Yom; "start here" (this year's place in the Tanya cycle, Kuntres HaTefila, one maamar); a year strip 5770–5782 linking `/years/:y/`; a month strip linking `/luach/:m/` | 0 | 1 |
| `/tanya/` | new `site:cycle` | the cycle grid: years (rows) × the 5 parts in cycle order (columns), each cell a count linking to that group on the year page; links to each part's TOC | 0 | 1 |
| `/tanya/:year/` | `site:cycle` | one year's Tanya, parts in cycle order as closed groups, classes in order | 396 (5771; else ≤ 301) | ~14 |
| `/tanya/:part/` | `site:toc` (kept) | the part's chapters with counts | 0 | 5 |
| `/tanya/:part/:n/` | `site:section` (kept, `group: year`) | every class on one chapter, by year | 104 | ~123 |
| `/sefarim/` | `site:index` (kept) | the board by Rebbe → work, Tanya excluded | 0 | 1 |
| `/sefarim/:work/` | `site:index` (change) | the sefer: its sections with counts where it has them (Torah Or, Likkutei Torah, Siddur, Kuntres HaAvoda, Derech Mitzvosecha, Sefer HaMaamarim), else its passes by year (Derech Chaim, Or HaTorah until §7 item 9); the otzer/HM course pages linked as "older courses" | 349 (Sefer HaMaamarim, by section) | ~20 |
| `/sefarim/:work/:n/` | `site:section` | one section of a large sefer, by year | 89 (Shoresh Mitzvas HaTefila) | ~80 |
| `/courses/:course/` | `site:course` (kept) | the otzer/HM series with no chasidut equivalent (1004111 Sefer HaMaamarim, the HM Yiddish classes 30612 and 30613, …) | 293 | ~24 |
| `/maamarim/`, `/maamarim/:piece/` | kept | by the sefer they are printed in and by year | 96 (Kuntres Acharon's להבין מ"ש בפע"ח) | ~140 → ~250 |
| `/tefila/` | `site:courses` → path of works | the avoda path, by `work:` | 0 | 1 |
| `/tefila/all/` | kept | `topic:tefila` | 282 | 2 |
| `/tehillim/` | new (toc over `work:tehillim`) | the 5 books with chapter strips and counts | 0 | 1 |
| `/tehillim/:book/` | `site:section`-like | the book's chapters as closed groups (chapter strip on top) | 301 (Book V) | 5 |
| `/halacha/` | `site:index` by `area` | the areas (Shabbos 241, Moadim 195, Tefila/brachos/mitzvos 138, other 31) with their subjects and counts, plus a years strip | 0 | 1 |
| `/halacha/:area/` | `site:plus` → shelf | one area, subject (series) subheadings, by year inside | 241 | 4 |
| `/farbrengens/` | new | occasion × year grid (31 occasions in calendar order × 5768–5782) with counts | 0 | 1 |
| `/farbrengens/:occasion/` | shelf | one occasion, an event per year, parts in order | 60 (Yud-Tes Kislev) | ~15 |
| `/farbrengens/:year/` | shelf | one year's farbrengens, by date | 64 (5771) | ~15 |
| `/hayom-yom/` | shelf | by month, then day | 155 (377 with the stubs restored) | 1–2 |
| `/years/` | `site:timeline` | 5768–5783, per year the programs with counts | 0 | 1 |
| `/years/:year/` | outline by door, `href` to the program's own year page where one exists (`/tanya/:year/`, `/farbrengens/:year/`) | everything he taught that year | 755 (5774) as an outline; its narrower pages ≤ 238 | ~15 + ~40 |
| `/luach/:month/` | outline by door | the month's farbrengens, seasonal maamarim, festival halachos and talks (`cal` month) | 337 (Nissan) | 12 |
| `/talks/` | shelf | rows in no program: specials, festival talks, Maharal, other talks; by year | ~220 after §7 (617 before) | 1–2 |
| `/yiddish/` | outline by door | the Yiddish rows | 423 → outline | ~4 |
| `/about/` | prose | how he taught (§2), sources | | 1 |

About 550 pages in all, against the build's limit of 15,000 files. `find dist/mini/reb-chaim-shalom -type d -name page` should show only the pages marked 2 above.

**The home page's doors**, in this order: **Tanya, the yearly cycle** (3,082 / 1,625 h); **Maamarim and sefarim** (~2,650 / ~1,400 h after §7); **Farbrengens** (458 / 574 h); **Halacha** (601 / 549 h); **Tehillim with Rashi** (946 / 208 h); **Hayom Yom** (155, or 377 after §7 item 4). Under the doors: the year strip, the month strip, Avodas HaTefila, Talks, Yiddish.

### 5. Kept, changed, redone

- **Kept:** the theme (the seder limud card); `site:toc` and `site:section` for Tanya and the large sefarim; the sefarim board by Rebbe; `/maamarim/` and the piece pages; `/tefila/all/`; the otzer/HM course pages for series that exist only there (Sefer HaMaamarim 1004111, the HM Yiddish classes); the about page. These still fit: they read fields that the chasidut rows carry too (`work`, `section`, `piece_sid`, `rebbe`).
- **Changed:** chapter and sefer pages group by year instead of by series, because a chasidut series is the chapter itself. `/tefila/` names works instead of otzer series. `/lashon-hakodesh/` goes (95% of the rows). `/yiddish/` becomes an outline. The `/courses/` index stops being a door; a course is now a pass through a sefer in a year, reached from the sefer.
- **Redone:** the home page, and `/sichos/` (2,648 rows), which splits into new Tehillim, Halacha, Farbrengens, Hayom Yom and Talks sections. **New:** the Tanya cycle grid and year pages, `/years/`, `/luach/`. The reason: the new two-thirds of his material is organized by program, calendar and year, not by sefer, and the old site has no place for it.

### 6. Fields each page reads

| Page | Fields |
|---|---|
| home, `/years/` | `manifest`/speaker totals; per row `work`, `topics`, `genre`, `piece_sid` (door); `pass.year` (§7 item 1), else `class_date.taught_year`, else the year of `class_date.ceiling` |
| `/tanya/`, `/tanya/:year/` | `work` (the part), `section` + `Subject.ord`, `pass.year`, `pass.pos` (§7 item 1), `part_no` |
| `/tanya/:part/:n/`, `/sefarim/:work/:n/` | `section`, `Subject.ord`, `pass.year`, `part_no`, `series_pos` |
| `/sefarim/`, `/sefarim/:work/` | `work`, `rebbe`, `Subject.parent`, `Subject.also_in`, `section`, `pass.year`, `series_id` (otzer/HM courses) |
| `/maamarim/…` | `piece_sid`, `pieces.json`, `year`, `work`, `part_no` |
| `/tehillim/…` | `work:tehillim` and `section` `sec:tehillim:<n>` (§7 item 3), `Subject.parent` (the book), `class_date` |
| `/halacha/…` | `topics` `topic:halacha`, `chasidut.area` (working tree, being added), `series_id` + `Series.name` (the subject), `class_date.taught_year` |
| `/farbrengens/…` | `genre:farbrengen`, `cal` (occasion), `event` (§7 item 5), `class_date.taught_year`, `part_no` |
| `/hayom-yom/` | `work:hayom_yom`, `cal` `cal:MM-DD` (§7 item 4) |
| `/luach/:month/` | `cal` (`cal_role` occasion), door fields |
| `/talks/` | everything else; `class_date` |
| every list | `l`, `duration_s`, `play`/`link`, `canonical`, `flags` |

### 7. Upstream data work (chasidut pipeline: `archive_map.json`, `archive_rules.py`, `archive_ids.py`)

Each item records its method, has a test in `test_archive_ids.py`, and is documented in `archive-ingest.md`, per AGENTS.md "Data first". The coverage figures are counted rows of his unless stated otherwise.

| # | Field | What and how | Coverage | Needed for |
|---|---|---|---|---|
| 1 | **`pass`** {`key`, `year`, `pos`, `method`} | A pass through a work: in class-date order (`recorded_date`, else the upload day), a new pass starts when a speaker's section order in that work drops by more than 30% of the work's sections. `year` = the Hebrew year of the pass's median class. `pos` = place in the pass. Method `section_restart`. A rule in `archive_rules.py` (`passes()`), tests on the 13 Likkutei Amarim passes. The 2009 bulk uploads fragment under upload order; they need `recorded_date` or stay "pass unknown" | Tanya 2,868 / 3,082 (93%, with item 2); Derech Chaim, Torah Or, Siddur, Kuntres HaAvoda similarly; about 85% of the sefarim door | the Tanya cycle, the year grouping on every sefer and chapter page, "courses" |
| 2 | **Class date of the canonical twin** | When an otzer recording's tier-A twin is a chasidut item, carry the twin's `class_date` (and `pass`) onto the canonical row. Method `chasidut_twin`. This is a join in the data build (clusters), not a new derivation | 755 otzer rows (435 h) that now have no date | dates and passes on otzer rows |
| 3 | **Tehillim** `work:tehillim`, `sec:tehillim:1…150` under 5 book sections | Add the work and sections to unified's vocabulary (the `gaps` entry). Give the category `work: tehillim` in `archive_map.json`; the existing numbered-section rule then reads "פרק קיט)" | 946 / 947 (all but one row with no subcategory); 955 site-wide | `/tehillim/` |
| 4 | **Hayom Yom day** and the **stub rule** | `cal:MM-DD` from titles like "היום יום - ג אדר" (extend `hebrew_date` to a day + month with no year, in this category only). Exempt `work:hayom_yom` from `STUB_SECONDS` (a reading is 1–5 minutes) | about 370 / 377; restores 224 rows | `/hayom-yom/` |
| 5 | **Farbrengen `event`** | {`key`: occasion sid + taught_year (+ place where named), `method` `occasion_year`}: the parts of one farbrengen | ~365 / 458 (80%: the rows with a year); 426 have the occasion | `/farbrengens/` grids |
| 6 | **Halacha area** | `area` (in the working tree: shabbos 241, moadim 195, tefila_mitzvos 138, other 31). The subject below it is the series (subcategory). Optional: topics for brachos and for Shabbos sub-subjects | 605 / 605 | `/halacha/` |
| 7 | **The Rebbe's maamarim without a piece** | Hand-map the 49 מאמרי הרבי subcategories to `piece:rebbe:<year>:<name>` (adding pieces to unified's list where missing); a few are sichos (`genre:sicha`) | 189 rows; target about 160 | `/maamarim/` |
| 8 | **Hemshechim and maamarim by year without a work** | Hand-map the 31 מאמרי חסידות subcategories: Toras Shmuel (Vechacha, VeHechrim), Hemshech 5695, Ateres, Hemshech RH 5703, Sefer HaMaamarim 5701, the Pesach maamarim of 5655 and 5678, Biurei HaZohar, Shaarei Teshuva, Shaarei Ora. Use `work` + `year` + `rebbe`, or `piece`; vocabulary additions where a work is missing | 216 rows | `/sefarim/`, `/maamarim/` |
| 9 | **Or HaTorah sections** | Or HaTorah's volume and parsha (Bereishis…, Nach, Inyanim, Shir HaShirim, Megillas Esther) for the 190 rows of its single subcategory, by the title classifier restricted to that work (title-derived, so it is flagged and listed in review) | about 80% of 190 (51 already have a parsha) | `/sefarim/or-hatorah/` by section |
| 10 | **Shaar HaEmuna (Mitteler Rebbe)** | `work` for נר מצוה ותורה אור / שער האמונה (a vocabulary gap) | 16 rows | `/sefarim/` |
| 11 | **Specials** (מיוחדים) | Name a subject or genre per item where possible (review `no_subject`) | 124 rows, about 50% | `/talks/` |
| 12 | **Duplicates** | Run the HM audio pass on his 113 Yiddish items (est. 30–45 duplicates, about 35 h), and the audio check on his 122 tier-B rows (66 h, about half real). Review the 37 "נמחק" farbrengens (45.5 h) | about 80 h of his total is in question | the totals |
| 13 | **R2 copies** | Upload the pending audio (not a field; `audio_status`) | 6,388 rows unplayable today | playback |

Not needed: weekdays (the site shows no weekday; §2 is prose), program labels (the doors are field rules: `work`, `topics`, `genre`), and the language pages.

### 8. Order of work

1. Upstream items 1–4 and 6 (the cycle, twin dates, Tehillim, Hayom Yom, area), then 7–8. Rebuild `chasidut/data`, then `npm run build:data`.
2. Add `"extra_sources": ["chasidut"]` to `site.json` `select`, or wait for chasidut to become a default source (the framework change another agent is making), plus `{"not": {"has": ["flags", "chasidut_deleted"]}}` until item 12 is reviewed.
3. Build the new routes; keep the redirect stubs for the old `/sichos/`, `/lashon-hakodesh/` and `/courses/` (to `/talks/`, `/`, `/sefarim/`).
4. Checks: `npm run check:consumable` with no cell over the baseline; no list past 2 pages; every count links to exactly its rows; acceptance: home 8,089 / 4,468 h (or the corrected figure after item 12).

### Decisions for the owner

1. **Fresh look or extend?** Recommendation: **a fresh home page and top level** (programs, sefer, year), keeping the sefer, chapter and maamar pages. Extending the old course list would put 349 "courses" in front of a reader, most of them a single chapter.
2. **What a "course" is.** Recommendation: a **pass through a sefer in one year** (upstream item 1), shown as the year grouping inside each sefer and as the Tanya cycle grid. The `/courses/` index is retired as a door; the otzer/HM course pages stay. The alternative is to keep chasidut subcategories as courses, which fails for Tanya, Tehillim and farbrengens.
3. **Tehillim by book and chapter, or by day of the month?** He followed the monthly division. Recommendation: **book → chapter** (a stable address, 5 pages), with the day of the month as a later addition if the vocabulary gains the mapping.
4. **Build now or wait for the upstream fields?** Recommendation: **wait for items 1–4 and 6** (a few days of pipeline work). Without them the Tanya cycle, Tehillim and Hayom Yom pages cannot be built from fields, and the site would have to parse titles, which AGENTS.md forbids.
5. **The "start here" door.** Recommendation: "this year in his Tanya cycle" (the class nearest today's Hebrew date in his last full cycle, from `recorded_cal`), Kuntres HaTefila, and one maamar. The other option is to keep the current three.
6. **Yiddish.** Recommendation: keep `/yiddish/` as a small outline (423 rows) and drop `/lashon-hakodesh/`.

### Owner decisions on the replan (2026-12-18)

The owner accepted all six recommendations:
1. A fresh home and top level; the sefer, chapter and maamar pages are kept.
2. A "course" is one pass through a sefer in one year; the `/courses/` door is retired.
3. Tehillim is shown by book and chapter.
4. The build waits for the pipeline fields: pass, Tehillim, Hayom Yom days and the stub exemption, and the halacha area.
5. "Start here" is this year in his Tanya cycle, Kuntres HaTefila, and one maamar.
6. A small `/yiddish/` stays; `/lashon-hakodesh/` goes.

### Data readiness (2026-12-18)

The upstream fields of §7 that the build waits on (owner decision 4), in `chasidut/data/archive_ids/` and the sites' data build; rules, counts and wrong examples in [`chasidut/docs/archive-ingest.md`](../../../chasidut/docs/archive-ingest.md) "Passes, Tehillim, Hayom Yom days, events (2026-12-18)". Counts are his counted recordings in the data build unless stated.

| # | Field | Coverage | Method |
|---|---|---|---|
| 1 | `pass` {`key`, `year`, `pos`, `method`} (`RecordingDetail.pass`) | Tanya 2,691 of 3,085 (87%); of his chasidut Tanya rows 2,718 of 2,900 (94%). Likkutei Amarim has a pass every year 5770-5782; each part one a year 5771-5779. Kuntres HaAvoda 152 of 152. None for Tehillim, Torah Or, Likkutei Torah, Derech Chaim, Or HaTorah, Siddur (the rule does not hold, or the rows have no section) | `section_restart` (class day), `section_restart_upload` (upload day), `date_in_pass`, `from_chasidut_copy` (otzer/HM twin) |
| 2 | twin class date (`class_date.method` `from_chasidut_copy`) | 683 canonical recordings archive-wide (625 otzer, 58 HM) | a join in the data build |
| 3 | Tehillim: `work:tehillim`, `sec:tehillim:1`-`150`, books `sec:tehillim:sefer_1`-`5` (a chapter's `parent_sid` is its book, level `book`) | 947 of 947 | `subcategory_rule` (954 chasidut rows), `title_classifier` (1) |
| 4 | Hayom Yom day (`cal:MM-DD`, with its month) and the stub exemption | 372 of 379 have a day; all 379 counted (224 restored from `stub`) | `title_day` (category flag `title_day`); category flag `short_ok` |
| 5 | farbrengen `event` (`RecordingDetail.event`) | 345 of 491 farbrengen rows (chasidut), 122 events; none without a class year (132) | `occasion_year` |
| 6 | halacha `area` (R' Sholom Ber Levin's builder added it) | 605 of 606 `topic:halacha` rows; the gap is item 379 ("Chasidut 19Kislev…", a farbrengen the site filed under הלכה subcategory 560) | `subcategory_map` |

Still open from §7: Or HaTorah sections (item 9), a work for Shaar HaEmuna (10), subjects for the specials (11), pieces for the Rebbe's maamarim (7) and works for the hemshech rows (8) were not done; the HM audio check of his 113 Yiddish items (12) is not scheduled yet; the 37 "נמחק" farbrengens are still uncounted.

## Built 2026-12

The replan, built to the owner's six decisions. Data build of 2026-12-17 (`sites/dist/data/v1/`), chasidut a default source (`select.ts` `DEFAULT_SOURCES`), so `site.json` no longer pins `sources: ["hm","otzer"]` and needs no `extra_sources`.

**Selection**: `{"all": [{"speaker": 58}, {"not": {"any": [{"has": ["flags","chasidut_stub"]}, {"has": ["flags","chasidut_deleted"]}]}}]}` → **8,318 recordings / 4,475 h**, equal to `speakers.json` `total` for speaker 58 (chasidut 6,825, otzer 1,252, HM 303, before the 62 stub and deleted rows go). 777 `index.html` files (pages, toc pages and redirect stubs), CSS 20.8 KB gzip. Chasidut rows whose audio is not in R2 yet play as links to chasidut.net.

### Programs

Every row belongs to exactly one program, the first that matches, in `site.json` (home route `params.programs`). The home doors, `/years/` and `/luach/` count by program, so no row is counted twice.

| Program | Rule (fields) | Rows / h |
|---|---|---|
| Tanya | `has(work, work:tanya*)` | 3,085 / 1,627 |
| Tehillim | `work:tehillim` | 947 / 208 |
| Halacha | `topic:halacha` | 602 / 550 |
| Farbrengens | `genre:farbrengen` | 458 / 574 |
| Hayom Yom | `work:hayom_yom` | 379 / 16 |
| Sefarim and maamarim | any other `work`, or a `piece_sid`, or chasidut `category` מאמרי הרבי, מאמרי חסידות, נר מצוה ותורה אור, כתבי מהרל מפראג | 2,649 / 1,411 |
| Talks | the rest | 198 / about 90 |

### Routes

| Route | Module | Reads | Content |
|---|---|---|---|
| `/` | `site:home` | programs, `pass`, `class_date`, `cal` | hero; "Start here": the last full Tanya cycle (5779, 187 rows / 108 h; the part for this Hebrew month marked by `local_date`), Kuntres HaTefila (129), the maamar באתי לגני תשי"א (18); seven program doors; a years strip and a months strip; more links |
| `/tanya/` | `site:tanya` | `pass.year`, `work` (part) | the cycle grid: 14 years (5769–5782) × 5 parts in cycle order (Likkutei Amarim, Kuntres Acharon, Igeres HaKodesh, Shaar HaYichud, Igeres HaTeshuva); a cell counts that year's rows, shaded when they are a `pass`; then the chapter tables of contents |
| `/tanya/:year/`, `/tanya/no-year/` | `site:tanya` | `pass`, `recorded_cal` months | one card per part: count, the months it was taught, coverage ticks (`section` leaves). 14 years + 394 Tanya rows with no year |
| `/tanya/:year/:part/` | `site:tanya` | `section`, `Subject.parent` | that year's rows of one part, by chapter |
| `/sefarim/tanya/<part>/`, `…/:n/` | `site:toc`, `site:section` | `section`, `pass.year` / `taught_year` | Tanya chapters (5 parts), each chapter's rows grouped by year (trail: Tanya → part → chapter) |
| `/sefarim/`, `/sefarim/:key/`, `/sefarim/:key/:n/` | `site:sefarim` | `work`, `Subject.also_in`, `section`, `pass` | 21 sefarim by count (Melukat a sub-entry of Sefer HaMaamarim). A sefer page groups by year when half its rows have a `pass` (Kuntres HaAvoda), by section when it has 200 rows or fewer, and otherwise lists its sections as links plus its loose rows by year |
| `/courses/:course/` | `site:course` | `series_id`, `Series.r` | the 24 otzer/HM course pages, kept (linked from their sefer as "older courses") |
| `/maamarim/`, `/maamarim/:piece/` | `site:maamarim`, `site:piece` | `piece_sid` | 135 maamarim by sefer and year |
| `/maamarim/rebbe/`, `/maamarim/more/` | `site:rows` | chasidut `category`, no `work`, no `piece_sid` | the maamarim chasidut.net files with no work or piece: the Rebbe's (182) and the other Rebbeim's (237), by series and year |
| `/tefila/`, `/tefila/all/` | `site:sefarim` (path), `site:plus` | `work`, `topic:tefila` | the avoda path across 6 sefarim; all `topic:tefila` rows |
| `/tehillim/`, `/tehillim/sefer-1..5/`, `/tehillim/sefer-N/:n/` | `site:toc`, `site:section` | `sec:tehillim:*`, the book as `parent` | 5 book cards (236, 206, 128, 92, 285 rows; chapter range, chapters taught); each book's chapter table; 149 chapter pages by year |
| `/halacha/`, `/halacha/:area/` | `site:halacha` | `chasidut.area.key`, series `label_parts` | 4 areas: Shabbos 240, Yom Tov 194, tefila and mitzvos 138, other 31; each area by its series |
| `/farbrengens/` | `site:farbrengens` | `event.key` (cal sid, year), `cal`/`cal_role` | the occasion × year grid; 122 events |
| `/farbrengens/:occasion/`, `/farbrengens/:year/` | `site:farbrengens` | as above | 33 occasion pages (incl. `no-occasion`, 26 rows) by year; 15 year pages + `no-year` (93 rows) by occasion |
| `/hayom-yom/`, `/hayom-yom/:month/` | `site:hayomyom` | `cal:MM-DD` day | 13 month cards; each month a list by day, then year (372 of 379 have a day) |
| `/years/`, `/years/:year/`, `/years/:year/:door/` | `site:years` | `pass.year`, else `class_date.taught_year` | the program × year table (5768–5782); a year as program cards; one program in one year, grouped by sefer, area or month |
| `/luach/`, `/luach/:month/` | `site:luach` | `recorded_cal` month, `cal` occasions | the month × program table; one Hebrew month across the years: its farbrengens as occasion links, the other programs grouped by occasion |
| `/talks/` | `site:rows` | chasidut `category`, `series_id` | the 198 talks, by category and year |
| `/yiddish/`, `/yiddish/:program/` | `site:rows` | `l = yi` | the Yiddish courses, then each program with its count, a page a program with its series as groups (2026-12-25: 405 rows outside the courses, over two pages) |
| `/about/` | `prose` | | rewritten for the new site and sources. No biography (not in the data) |

Redirect stubs (`parents`): `/courses/` → `/sefarim/`, `/sichos/` → `/talks/`, `/lashon-hakodesh/` → `/`, `/sefarim/tanya/` → `/tanya/`.

**Paged lists** (each at most `page/2`, with `data-paged-why`; the groups are kept whole and split between pages by `chunkGroups`): `halacha/shabbos` (240), `maamarim/more` (237), `years/5772/sefarim`, `years/5777/sefarim`, `years/5774/tehillim`, `years/5775/tehillim`, `luach/07` (Tishrei), `courses/1004111` (293), `tanya/no-year/likkutei-amarim`. Each is grouped by series, sefer, chapter or occasion on the page. The finer level (a chapter or a series) is already a page of its own, so a further level would hold a handful of rows.

### Deviations from the plan (§4)

1. **Tanya chapters keep their old URLs** (`/sefarim/tanya/<part>/:n/`) so that existing links hold. `/tanya/` links to them, and their trail reads Tanya → part.
2. **`/tanya/:year/` is an outline** of five part cards. The rows are on `/tanya/:year/:part/`, because one year is 185–323 rows.
3. **Tehillim chapters are under their book** (`/tehillim/sefer-N/:n/`), and `/tehillim/` shows five book cards. The plan had a 150-cell table there, and it failed the consumable check.
4. **Farbrengen rows with no `event`** (146) are placed by `cal` occasion when they have one. The 26 rows with neither sit under "no occasion". The 93 rows with no year sit under "no year".
5. **Maamarim with no work or piece**, filed by chasidut.net as מאמרי הרבי / מאמרי חסידות, get `/maamarim/rebbe/` and `/maamarim/more/`. They were not folded into `/maamarim/`, which lists by `piece_sid`.
6. **A row's year** is `pass.year`, else `class_date.taught_year`. The `recorded` ceiling (an upload date) is never used. 2,000+ rows have neither, and they appear under "no year" in Tanya and farbrengens. They are left out of `/years/` (said on the page).
7. **Course pages are kept only for otzer/HM series.** Chasidut series are one subcategory each (`lib.allCourses` skips `src: "chasidut"`). Under decision 2 a course is a pass, shown as the year grouping.
8. **`/tefila/` is a path of six sefarim** (`params.path`), the same hand list as before.
9. **`/luach/` gained an index page** (the month × program table), so that `/luach/:month/` has a parent.
10. **Stub and deleted rows are left out** by the selection, matching `speakers.json` `total`.

### Open gaps (data)

- Or HaTorah has no sections (§7 item 9), so its page lists by year.
- Shaar HaEmuna has no work (item 10).
- The specials have no subjects (item 11).
- The Rebbe's maamarim have no `piece_sid` (item 7). That is why `/maamarim/rebbe/` lists by series.
- The hemshech rows have no work (item 8).
- The HM audio check of his 113 Yiddish items (item 12) has not been done. Some HM rows may duplicate chasidut rows.
- The 37 farbrengens titled נמחק are not counted.
- Chasidut audio is not in R2 yet, so those rows play on chasidut.net.
- There is no biography.
- 394 Tanya rows have no `pass` and no `taught_year` (HM 722, 716, 681; otzer 1005623 …). They sit under `/tanya/no-year/`.
- On a year's Tanya part card, the "months taught" span runs from the first to the last month with a row, so one stray recording widens it.

### Checks (2026-12-17)

| Check | Result |
|---|---|
| `build:mini --site reb-chaim-shalom` | ok |
| `check:consumable` | mini 9 failures (R1 6, R2 3), equal to the baseline; 0 in reb-chaim-shalom |
| `check:pages` | 0 lists over 2 pages |
| `check:links` | 0 broken |
| `check:mini` | file counts pass (collections 12,608 of 15,000); all `/today` failures come from the `wrangler dev` routes, which return 404 for every site in this environment. reb-chaim-shalom has no `/today` |
| `typecheck` | ok |
| `test` (minisites) | 14 files / 98 tests pass |
| `test:checks` | 22 pass |
| `outbound:mini` | 81 links, 8,318 rows (written) |

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 8,322 → 8,712 recordings, 4,484 → 4,849 h. The [V] counts above are from before. `/farbrengens/:year/` now lists a year whose farbrengens are mostly one recording each as one list, each row labelled with its occasion (5781, the channel's year). `/talks/` names the channel's group.

<a id="follow-along"></a>
## Follow along in Tehillim (2026-12-27)

The owner asked to follow the Tehillim classes in the text. `/tehillim/text/` has the chapters, by the five books, and `/tehillim/sefer-N/:n/text/` a chapter with its verses and Rashi, on which AI marks the place of the class that plays. How the classes were matched and how accurate it is: [../../../texts/docs/follow-tehillim.md](../../../texts/docs/follow-tehillim.md).

- **Every teacher's classes are there**, not only his: no other collection has these pages, and a player anywhere on the collections and on explore links to them. So far the only others are 12 English ones of Rabbi Paltiel's, on chapters 121 and 122.
- **The verse is the unit.** The numbers at the top and in the margin are verses; Rashi's comments are smaller, with his name by the first on a verse. All of it is from fields (`verses`, `verse`, `by`: [../data-layer.md](../data-layer.md#follow-along)).
- A chapter of the book pages (`/tehillim/sefer-N/:n/`) leads to its text, and so does each class. For the chapters of Tanya that he taught, the Tanya site has the text.
- Chapter 53 is grey: the one class filed under it reads chapter 43.
- 57 of his classes moved to the chapter that they read, and one to Igeres Hateshuva, so the counts by chapter above are a little out of date.
