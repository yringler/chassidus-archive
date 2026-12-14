# reb-chaim-shalom — ר' חיים שלום דייטש

Spec for the mini-site at `/reb-chaim-shalom/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours: he has 967).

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
