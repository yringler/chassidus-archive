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
| Courses | series with 5+ rows (21) + classes `30612`, `30613` | **[V]** 23 courses, 1,489 rows / 920 h |
| Courses in לשון הקודש / אידיש | `Series.lang`, or the class rows' `l` | **[V]** 16 / 7 courses |
| Tanya | `has(work,"work:tanya")` | **[V]** 494 (Likkutei Amarim 306, Igeres HaKodesh 92, Shaar HaYichud 49, Igeres HaTeshuva 26, Kuntres Acharon 18) |
| Sefer HaMaamarim / Melukat | `work:sefer_hamaamarim`, `…_melukat` | **[V]** 301 / 88; series 1004111 (293) holds both |
| Kuntres HaAvoda / HaTefila / UMaayan | `work:kuntres_*` | **[V]** 89 (he 59 in series 1003876, yi 30 in class 30613) / 29 / 46 (class 30612) |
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
Chapters: a row's sections of the course's work (`section`), in the order the course's rows first reach them (`Series.r`, which is in book order). A row on two or three sections sits under a heading naming them; a row on more is a range. Rows with no section sit under their maamar (`piece_sid`). Classes: `units[0].uid` (for a class course, that class), in first-reached order; parts by `units[].ord`. This keeps every class's parts together, where `Series.r` interleaves them (data gap 1). A page with more than 8 chapters groups them in runs ("פרק א – פרק ו"); a page with more than 12 rows opens with its groups closed.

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
1. **Class order within a series.** `Series.r` (`order: section`) sorts by section, then `part_no`, so two classes on one section interleave (1004111: 118 unit breaks; Torah Or 1002211: 76; Siddur 1003969: 45; Likkutei Torah 1003497: 33; Or HaTorah 1005044: 33; Kuntres Acharon 1003848: 4). Wanted: section → class (unit) → part. The order of classes within one section (maamarim within a parsha) has no field at all; a position field would fix it.
2. **Kuntres UMaayan has no series.** 46 rows / 42.5 h, HM Yiddish, class 30612, `series_id` null. The site lists the class as a course (`units` in `site.json`); a series row would give it a proper name and `sections_covered`.
3. **Yiddish Kuntres HaAvoda: no series, no per-row sections.** 30 rows / 26.9 h, HM, class 30613: every row carries all seven `sec:kuntres_haavoda:1..7` (the category's range). The course page is one undivided list of the class's 30 parts, with no chapter outline and no coverage bar. Wanted: per-row `section` (from the HM item titles' chapter, a pipeline step with a `*_method`) and a series.
4. **Two works have no sections:** Or HaTorah (49 rows, 3 classes) and Kuntres Acharon (18, pieces only): outlined by maamar (`piece_sid`), no coverage bar.
5. **Language pairing.** No field links "the same sefer in the other language"; the site pairs courses by `Series.work` (a field). Not blocking.
6. **Rows outside any class:** 121 rows have no unit (37 in HM 722); each is shown as a class of one. 5 rows have no `part_no`.
7. **HM series names.** HM 716 and 722 are `Series.name` "ר' חיים שלום דייטש / Series #1" / "#2"; the site composes "תניא - לקוטי אמרים · סדרה 1" from `Series.segments` and `series_no`. A display name with the work in `Series.name` would serve every site.
8. **Front matter order in coverage bars.** `Subject.ord` of Likkutei Amarim's named sections (דף השער, הקדמת המלקט) sorts them after the numbered chapters, (and a `v1` section) so the bar's front-matter ticks sit at its end; ords 54–58. Book order for front matter (as `start_section` already uses) on `Subject.ord` would fix it.
9. **Biography** is not in the data.
10. **Igeres HaKodesh rows without their part.** 3 otzer rows of series 1003777 (ids 1003777, 1003845, 1003846) carry `work: ["work:tanya"]` and sections `sec:tanya/igeres_hakodesh:10/31/32`, but not `work:tanya/igeres_hakodesh`. The sefarim board leaves `work:tanya` off (its parts are listed), so these 3 are on no sefer entry. The part work should follow from the row's section (`Subject.parent` of the section).
11. **Sefer HaMaamarim and Melukat overlap.** 85 rows carry both `work:sefer_hamaamarim` and `work:sefer_hamaamarim_melukat` (series 1004111's work plus the row's own), and 7 carry `work:sefer_hamaamarim` with `work:pirkei_avos`. The board shows Melukat as a sub-entry of Sefer HaMaamarim (`nest` in site.json) so it does not read as a separate 88; a `Subject.parent` from Melukat to Sefer HaMaamarim (or one work per row) would make that a field.

## Acceptance
- Home total reads 1,555 / 967 h. **Pass.**
- Likkutei Amarim (1003566) shows 55 of 58 sections and plays in chapter order. **Pass** (no section descends in the built page).
- No class's parts interleave with another's on any course page. **Pass** (all 23 courses checked over the built HTML: every class contiguous, parts ascending).
- Kuntres UMaayan has a course page: `/courses/u30612/`. **Pass.**
- `find dist/mini/reb-chaim-shalom -type d -name page`: only `courses/1004111/page` (2 pages). **Pass.**
- `npm run check:consumable`: no cell above the baseline; the site adds no failures. **Pass.**

## Review (2026-12-14)

Checked against `sites/dist/data/v1/` (`slices/speaker/58.json`): 1,555 canonical rows / 966.9 h on the home page; 23 courses (21 series of 5+ rows plus classes 30612, 30613) hold 1,489 rows; `/sefarim/` 1,528 rows with a work; `/sichos/` 27 without; `/tefila/all/` 193 (`topic:tefila`); `/maamarim/` 120 maamarim, 725 rows. No in-site link is broken (all 307 pages crawled, anchors included); only `courses/1004111` is paged (2 pages, with its note). Fixed in review:

- "1 classes" / "1 courses" now read "1 class" / "1 course" (שיעור אחד / קורס אחד).
- The course page's pair link read "Also inYiddish"; it has its space.
- The two class courses (Kuntres UMaayan, Kuntres HaAvoda in Yiddish) showed the language twice (title and chip); the chip alone carries it now. The `<title>` keeps it, to tell the two Kuntres HaAvoda courses apart.
- The sefarim board listed Sefer HaMaamarim Melukat as its own top entry beside Sefer HaMaamarim, though 85 of its 88 rows are also in Sefer HaMaamarim's 301; it is a sub-entry now (data gap 11).
- Phone: the home page's Rebbe shelves and language pills broke "125 שעות" across lines; the stats now sit under the name, and the doors are two to a row.
