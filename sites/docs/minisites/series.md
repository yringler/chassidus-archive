# series — קורסים שלמים, מתחילה ועד סוף

Spec for the mini-site at `/series/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
Listeners who want to commit to one teacher and one sefer from the first class to the last: commuters, people returning to learning, anyone who asks "what should I listen to next?" and wants the answer to last a year.

## Purpose
A catalogue of the complete long courses in the archive, with honest sizes and a place-keeper.

## Data selection
Canonical recordings with a `series_id`, grouped by series; a series is listed when its canonical hours are 20 or more.

| Slice | Filter | Count |
|---|---|---|
| Series with canonical recordings | distinct `series_id` | **[V]** 527 (628 raw rows in `unified/data/series/`) |
| 20 h or more | sum of `duration_s` ≥ 72,000 | **[V]** 74 series; 6,916 rec / 4,864 h; 21 teachers |
| 10 h or more | | **[V]** 122 series (listed under "shorter courses") |
| By sefer (20 h+) | Likkutei Amarim 23; Sefer HaMaamarim 12; Shaar HaYichud 7; Igeres HaKodesh 5; Samach-Vav 5; Igeres HaTeshuva 3; Torah Or 3; Likkutei Torah 3; Derech Mitzvosecha 3; Kuntres HaAvoda 2; Siddur 1; Or HaTorah 1 | **[V]** |
| By label | לשון הקודש 4,208; yi 1,446; אידיש 837; English 425 | **[V]** rows in the 74 |
| Part numbers | `part_no` set | **[V]** 6,536 of the 6,916 rows |
| Largest (raw) | R' Yoel Kahn, Sefer HaMaamarim (Yiddish): 639 rec / 415 h; R' Zushe Alperovitz, Sefer HaMaamarim: 244 / 253 h; R' Y.Y. Jacobson, Likkutei Amarim (English): 300 / 226 h | **[V]** `unified/data/series/` |

**[V]** otzer series are groups by (speaker, work, language), so one "series" can hold several separate courses (R' Yoel Kahn's 154 Sefer HaMaamarim classes are many maamarim, not one course). **[E]** Such groups are shown as a *library* (sub-courses by class) rather than one progress bar; the rule is: more than 40 classes in an otzer group → library.

**[V]** 15 otzer series link to an HM series at tier A (`unified/data/series_links/`); after de-duplication they appear once.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/series/` | `home` | "continue" row; the catalogue with filters (sefer, teacher, language, length) |
| `/series/c/<ser_id>/` | `course` | the course: classes in order, hours, progress, next-up. 200 listed classes a page (gap and copy stations do not count), so every course is one or two pages. A course over 200 classes whose classes fall in runs of 10 or more per volume gets volume headings and a "Volumes" contents line (today only R' Yoel Kahn's Sefer HaMaamarim library, `/series/c/1001575/`, 314 classes in 7 runs) |
| `/series/sefer/<work>/` | `shelf` | the courses on one sefer compared: teacher, hours, classes, language |
| `/series/teacher/<speaker_id>/` | `shelf` | one teacher's courses |
| `/series/how/` | `prose` | how progress is kept (in this browser only) |

About 170 static pages **[E]**.

## Distinctive features
- **Compare before committing.** A sefer page is a table: Likkutei Amarim has 23 courses of 20 to 226 hours; the table shows hours, average class length, language, and whether the recording set has gaps in its part numbers.
- **Progress as the product.** Each course has a rail of stations (classes); heard ones fill in; "next up" is always one tap. Export/import of progress as a small JSON file, since there are no accounts.
- **Pace calculator.** "At 30 minutes a day you finish in 14 months."
- **Gap honesty.** Missing part numbers are shown as empty stations, not hidden.

## Visual theme: a course catalogue with transit rails
Clear, systematic, encouraging. Cool white ground, violet brand, each course a coloured line with stations like a metro map. Tabular numerals, plain sans type. The reason: the promise here is structure and completion; a rail with stations is the most direct picture of "where am I, how far to go".

- **Web Awesome:** `wa-theme-shoelace wa-palette-shoelace wa-brand-purple wa-light`. Pro alternative: Tailspin.
- **Fonts:** IBM Plex Sans Hebrew for headings and body (400, 500, 700); numerals IBM Plex Mono.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "IBM Plex Sans Hebrew", "IBM Plex Sans", system-ui, sans-serif;
  --wa-font-family-body: "IBM Plex Sans Hebrew", "IBM Plex Sans", system-ui, sans-serif;
  --wa-font-family-code: "IBM Plex Mono", ui-monospace, monospace;
  --wa-font-size-scale: 1;
  --wa-font-weight-heading: 700;
  --wa-border-radius-scale: 0.6;
  --wa-space-scale: 1;
  --ms-brand-key: #5b3fd1;
  --ms-line-1: #5b3fd1; --ms-line-2: #0d9488; --ms-line-3: #d9480f; --ms-line-4: #2563eb;
  --ms-line-5: #be185d; --ms-line-6: #4d7c0f;      /* a course's line colour = hash(ser_id) mod 6 */
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f8f8fc; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #eeeef6; --wa-color-surface-border: #dcdcec;
  --wa-color-text-normal: #1a1a2b; --wa-color-text-quiet: #5f5f78; --wa-color-text-link: #4c33b8;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #111120; --wa-color-surface-raised: #1a1a2e;
  --wa-color-surface-lowered: #0b0b16; --wa-color-surface-border: #2d2d48;
  --wa-color-text-normal: #ededfa; --wa-color-text-quiet: #a1a1bd; --wa-color-text-link: #b3a4f5;
}
.rail { border-inline-start: 4px solid var(--line); }
.station { inline-size: 0.9rem; block-size: 0.9rem; border-radius: 50%; border: 3px solid var(--line); background: var(--wa-color-surface-raised); }
.station.heard { background: var(--line); }
.num { font-family: var(--wa-font-family-code); font-variant-numeric: tabular-nums; }
```

Layout personality: the catalogue is a sortable table on desktop and stacked cards on a phone; course pages are one rail down the start edge.

## Data needs
Concept items 1 (with `order`), 2, 4. Specific: per series the canonical member rids in order, gaps in `part_no`, a cleaned display label (HM labels are category paths; otzer labels are `work | lang | N classes`), and for otzer groups the class boundaries (`otzer_shiur_id`).

## Acceptance
- 74 courses of 20 h or more are listed; the Likkutei Amarim sefer page compares 23.
- A course's hours equal the sum of its listed classes.
- Progress survives a reload and can be exported and re-imported.
- An otzer group of more than 40 classes renders as a library of sub-courses.

## Layout (2026-12-10)
- A course with volumes has an overview page (volume index) and one page per volume (`v<k>/`, `v<k>/page/2/`), with a parts strip and prev/next between volumes. Classes are closed groups; over 8 classes they come in buckets ("Classes a–b"). The next-up link uses the page URLs in the course shard (`u`).
- Home: the catalogue grouped by sefer, each group closed, with an index.

## Replan 2026-12 (pending owner review)

**Status: accepted 2026-12-17 and built 2026-12-18 (see "Built 2026-12" below).** Written while the site was pinned to hm + otzer. chasidut.net became a default mini-site source on 2026-12-18 ([chasidut-default.md](chasidut-default.md)); this section replans the site for it. The owner's direction (INGESTING.md §6): with growth this large, replan: keep what works, add what's new, or take a fresh look where the new data calls for it.

**Recommendation: extend, and fix what a course is in the data.** The site's model still holds: a course is one teacher's ordered run through a text, shown as a rail with a place-keeper. The 96 hm/otzer courses fit it, and so do some of the new ones. What breaks is the assumption that every series is a course. A chasidut.net "series" is a site category or subcategory: one Tanya chapter across ten years, a halacha subject, a farbrengen occasion, a box of specials. Only 4 of the 54 new 20 h "courses" are runs through a text. The real courses chasidut.net adds are **passes** (`pass`: one pass through a work in one year), and 64 of the 67 passes are R' Chaim Shalom Deitch's yearly Tanya cycle. So: keep the site and its pages, take passes and course-shaped series as courses, show a teacher's yearly passes on one work as a **cycle**, and leave out the rest. A field, set upstream, decides which series counts as a course; the site does not judge from names.

Profile source: `sites/dist/data/v1/` build `3de3fc887b7f9f47` (the same counts on `43180c9fd2f002a9`), all `recordings/detail` rows, `series.json` and `courses.json`, grouped the way `modules/lib.ts` `allCourses` groups them: canonical rows of the sources, by `series_id`, series of `kind` `series`, totals from `duration_s`. Scratch script, not committed.

### 1. Profile

**The baseline has moved.** This doc's "74 courses of 20 h" was measured before the HM class series (`series_method` `hm_class`, d1-12). The built site (`dist/mini/series/index.html`) now lists **96 courses of 20 h or more (7,686 classes, 5,629 h, 23 teachers)** and 73 of 10–20 h (1,498 rows); 169 course pages. chasidut-default.md's "74 → 128" is the same growth measured on the old base.

**The current code with chasidut added** (`allCourses` over hm + otzer + chasidut, nothing else changed):

| | 20 h or more | | | 10–20 h | | |
|---|---:|---:|---:|---:|---:|---:|
| | courses | rows | hours | courses | rows | hours |
| hm + otzer (today) | 96 | 7,686 | 5,629 | 73 | 1,498 | |
| with chasidut | **150** | 10,571 | 7,918 | **174** | 3,752 | |
| of which chasidut series | 54 | 2,885 | 2,289 | 101 | 2,254 | 1,350 |

**What the 155 new chasidut series are** (by the chasidut.net category in `Series.name`, read here for the profile only):

| Kind | 20 h+ | rows | h | 10–20 h | rows | Speakers | Course? |
|---|---:|---:|---:|---:|---:|---|---|
| Farbrengen occasion (התוועדויות / יט כסלו …) | 20 | 589 | 852 | 20 | 152 | R' Deitch 13; 8 with `speaker_id` null (multi-speaker); R' Yoel Kahn, Ofen, Gopin, Friedman, Zarchi | no: events of many years, no order |
| Halacha subject (הלכה / הלכות פסח …) | 17 | 966 | 745 | 15 | 329 | R' Deitch 13, R' Sholom Ber Levin 14, Farkash, Segal | no: separate 1–3-part classes across up to 10 years; `part_no` repeats (e.g. ברכות הנהנין: 18 numbered rows, 15 repeated numbers, max part 3) |
| Tanya chapter (תניא - … / פרק לז) | 10 | 572 | 285 | 40 | 1,022 | R' Deitch 48, Gopin 2 | no: one chapter in 8–11 different passes (פרק לז: 60 rows, 11 passes) |
| Specials, misc (מיוחדים, נושאים שונים) | 3 | 263 | 115 | 3 | 145 | | no |
| Sefer / hemshech run | 4 | 495 | 293 | 20 | 470 | | mostly yes (below) |
| Tehillim chapter, Rebbe's maamar by year, festival talks | – | | | 9 | 228 | | no |

The four 20 h sefer runs: Or HaTorah (R' Deitch, 190 rows / 97 h, years 5773–5779, `part_no` on 184), Derech Chaim (R' Deitch, 179 / 91 h: **taught again every Elul**, 11 years, not one run), Hemshech Samach-Vav (R' Zalman Gopin, 85 / 82 h, 5773–5780, `part_no` 78), Kuntres HaTefila (R' Deitch, 41 / 23 h). Of the 10–20 h sefer runs, 9 are runs (Shoresh Mitzvas HaTefila 45, the Mitteler Rebbe's Shaar HaYichud 36, Kuntres UMaayan 37, Kuntres HaTefila 42, Toras Shmuel VeHechrim 23, Toras Shmuel 23, Sefer HaMaamarim 5665 11, Torah Or Bereishis and Likkutei Torah Re'eh of R' Mendel Wechter); the rest are one maamar of the Rebbe across years, or a festival.

**By source, with chasidut (naive 20 h set):** otzer 4,948 rows / 3,396 h, chasidut 2,885 / 2,289, hm 2,738 / 2,233. **By work** (first `work`): Tanya parts 3,428, none 2,033 (halacha, farbrengens, specials), Sefer HaMaamarim 1,979, Samach-Vav 614, Torah Or 481, Ayin-Beis 308, Likkutei Torah 283, Or HaTorah 239, Derech Chaim 236, Derech Mitzvosecha 196. The chasidut Tanya chapter series carry `Series.work` `work:tanya` (the sefer, not the part), so they would open a new "Tanya" group beside the five parts. **By genre:** none 5,384, maamar 4,254, farbrengen 588 (851 h), sicha 172, ideas 171. **Halacha** (`topic:halacha`): 967 rows. **By section:** 7,902 of 10,571 rows have a `section`; of the chasidut rows only 583 of 2,885. **By speaker:** R' Deitch 3,426 rows / 2,401 h, R' Yoel Kahn 1,638, Gopin 701, Wilhelm 666, Ofen 504; 190 rows / 291 h in 7 series with no `speaker_id`. **By language** (`l`): he 6,332, yi 3,266, en 448, **none 525** (chasidut rows with no `spoken_lang`). **By year** (`class_date.taught_year`): 3,478 of 10,571 (33%): before 5760 1, 5760s 198, 5770s 2,450, 5780+ 829. By source: chasidut 1,832 of 2,885, otzer 1,043 of 4,948, hm 603 of 2,738. **Pass** (`pass`): 518 chasidut and 289 otzer rows of the set. **Event** (`event`): 417 chasidut rows.

**Passes across the archive** (all canonical rows of hm, otzer, chasidut): **67 passes, 2,913 rows** (chasidut 2,549, otzer 337 and hm 27 by `from_chasidut_copy`); 23 of 20 h or more (2,019 rows, 1,078 h), 44 of 10 h or more (2,549 rows), 60 of 5 h or more. 64 are R' Deitch's: Likkutei Amarim 14, Igeres HaKodesh 13, Shaar HaYichud 12, Igeres HaTeshuva 11, Kuntres Acharon 10, Kuntres HaAvoda 4. The rest: R' Yoel Kahn Shaar HaYichud 2, R' Shlomo Kaplan Torah Or 1. The largest: Likkutei Amarim 5772 (158 classes, 96 h), 5770 (169, 80 h), 5773 (128, 74 h). One pass spans 34–53 chasidut chapter series. Passes are R' Deitch's yearly cycle, not a general model of a course, but for his Tanya they are exactly the course a reader would follow.

**Overlap with today's courses.** The otzer rows that carry a pass sit in five of R' Deitch's otzer series: Likkutei Amarim 1003566 (139 of 145 rows are in passes 5772 and 5773), Igeres HaKodesh 1003752 (90 of 92), Kuntres HaAvoda 1003876 (56 of 59), Igeres HaTeshuva 1003728 (24 of 24), Kuntres Acharon 1003848 (18 of 18). A row can be in one course only (the course rail and the progress count assume it).

**Unified `courses.json`** (3,972 courses: piece 1,943, unit 1,464, stem 324, work_year 158, section 58, class 17, series 8) covers hm and otzer rows only (`RecordingDetail.course` is null on every chasidut row). Of 10 h or more: piece 87, unit 49, work_year 61. They are finer than the site's courses (a maamar, a class) and are not a replacement for them.

**The current routes with chasidut added:**

| Route | Today | With chasidut | Problem |
|---|---|---|---|
| `/` | 96 courses in 20 sefer groups (closed, with an index); 73 shorter courses in one closed table | 150 in 21 groups; the "other" group (no `work`) grows from 5 to **45** (halacha subjects, farbrengen occasions, specials), a new "Tanya" group of 10 chapters; **174** shorter courses in one table (about 5,900 px open) | the catalogue fills with things that are not courses |
| `/c/:series/` | 169 pages, largest 300 classes (HM 55898), 2 pages | 324 pages, none over 2 pages | 155 new pages: chapter "courses" mix 8–11 passes in upload order; halacha and farbrengen "rails" show meaningless gaps (`part_no` restarts in every class) |
| `/sefer/:work/` | Likkutei Amarim 34 courses | same 34, plus a `work:tanya` page of 50 chapters | 98 courses with no work reach no sefer page |
| `/teacher/:speaker/` | R' Yoel Kahn 39, R' Deitch 20 | **R' Deitch 114** (one table, over R1's 2,400 px) | over 3 screens |
| `/teacher/` | 23 teachers | 7 series with `speaker_id` null (280 rows) reach no teacher page | |

No route would pass 2 pages: the problem is what is counted as a course, then the R' Deitch teacher page.

### 2. Recommendation: extend

Keep the theme, the rail, progress, pace, the otzer library rule, the volume pages, the sefer and teacher shelves and `/how/`. They read fields the new courses also have (`part_no`, `units`, `work`, `speaker_id`, `l`, `duration_s`). Change one thing at the root: **what a course is**, as a field:

1. **A pass is a course** (`pass`, upstream §4 item 2). A row with a pass belongs to its pass, not to its series. This absorbs the five otzer series above into the passes they are copies of.
2. **A series is a course when the data says so**: hm and otzer series as today, a chasidut series only when its new `Series.shape` is `course` (upstream item 1). Expected: 13 series (3 of 20 h+, 10 of 10–20 h).
3. **A teacher's passes through one work form a cycle**, one catalogue entry with its own page. R' Deitch's 14 Likkutei Amarim passes would otherwise be 12 near-identical rows in the Likkutei Amarim table.
4. **Everything else stays out**: halacha subjects, farbrengen occasions, chapters, specials, Tehillim. They have homes elsewhere (reb-chaim-shalom `/halacha/`, `/farbrengens/`, `/tanya/:part/:n/`; reb-sholom-ber; farbrengen; tanya). `/how/` says what counts as a course and links them.

Why not a fresh look: the reader this site serves ("what do I listen to for the next year?") and the pages that answer it are unchanged. The fresh look reb-chaim-shalom needed came from new kinds of material (Tehillim, halacha, farbrengens) with no place on its old site. Here that material is not courses and does not belong on this site. Why not take chasidut as is: 155 of the new pages would not be courses.

**Measured with the proposed rule** (passes; hm/otzer series; the 13 course-shaped chasidut series picked by hand here as a stand-in for `Series.shape`; Derech Chaim left out pending decision 3):

| | 20 h or more | rows | hours | 10–20 h | rows | hours |
|---|---:|---:|---:|---:|---:|---:|
| hm series | 47 | 2,738 | | 49 | 916 | |
| otzer series | 46 (was 49) | 4,648 | | 22 | 535 | |
| passes | 23 | 2,019 | 1,078 | 21 | 530 | |
| chasidut series | 3 | 316 | | 10 | 296 | |
| **all** | **119** | **9,721** | **6,732** | **102** | **2,277** | **1,407** |

As catalogue entries (passes folded into cycles): **100** of 20 h or more (96 series, 3 cycles, 1 single pass) and **88** of 10–20 h. 23 teachers. Language: he 6,136, yi 3,158, en 425, none 2. chasidut rows in courses: 2,805 of its 10,944 canonical rows (1,461 h); the 3,166 rows of the naive set that drop out are halacha 1,295, farbrengens 741, specials 381, maamarim by year with no run 301, Tanya chapter rows outside a pass 242, Tehillim 98.

### 3. Routes

Every page within 2 pages of 200 rows and about 3 screens (R1, 2,400 px); tables over about 25 entries go into closed groups with an index (the framework's `sections`).

| Route | Module | What it shows | Entries / rows (largest) | Pages |
|---|---|---|---:|---:|
| `/` | `site:home` (extend) | hero (119 courses, 9,721 classes, 6,732 h, 23 teachers); "continue"; filters (language, length); the catalogue of 20 h+ by sefer, closed groups with an index; **a "Yearly cycles" strip** (the cycles, each with its years and hours); teacher chips; **shorter courses by sefer** in closed groups (was one table) | 100 entries in 20 groups (largest Likkutei Amarim 23); shorter 88 in 23 groups (largest 12) | 1 |
| `/c/:course/` | `site:course` (extend) | one course: classes in order, rail, progress, next-up. **A pass**: classes in `pass.pos` order, chapter headings from `section` + `Subject.ord`, the year in the head, a link up to its cycle and across to the teacher's own site (reb-chaim-shalom `/tanya/:year/`) | 300 classes (HM 55898; 2 pages); passes ≤ 169 | 221 courses of 10 h+, plus the 23 passes under 10 h that a cycle links: ~244 |
| `/cycle/:cycle/` | new `site:cycle` | a teacher's yearly passes through one work: one rail, a station per year (year, classes, hours, chapters covered, heard), each linking to the pass; the other cycles of the same teacher beside it | 14 rows (Likkutei Amarim) | 7 (R' Deitch 6, R' Yoel Kahn Shaar HaYichud 1; R' Kaplan's single Torah Or pass is a plain course) |
| `/sefer/` | `site:shelf` | seferim with counts | 25 | 1 |
| `/sefer/:work/` | `site:shelf` (extend) | the comparison table; a cycle is one row ("yearly cycle, 14 passes, 5770–5783") | Likkutei Amarim 34 entries (45 courses) | 25 |
| `/teacher/` | `site:shelf` | teachers with counts | 33 | 1 |
| `/teacher/:speaker/` | `site:shelf` (extend) | one teacher's courses; **over 20 entries, by sefer in closed groups** | R' Yoel Kahn 40, R' Deitch 30 (66 courses: 44 passes as 6 cycles) | 33 |
| `/how/` | `prose` (extend) | how progress is kept, plus **"What counts as a course"**: the rule, counts per `Series.shape`, and links to the sites that show the rest | | 1 |

About 340 pages. `find dist/mini/series -type d -name page` should show only course pages over 200 classes (today's 4 or so).

**The home page's doors**, in order: Continue your courses; the catalogue by sefer (with the length and language filters); Yearly cycles; Teachers; Shorter courses by sefer; What counts as a course.

### 4. Fields each page reads

| Page | Fields |
|---|---|
| every course | the row's course: `pass.key` when set, else `series_id`; `canonical`; `duration_s`; `l` (`spoken_lang` where set); `speaker_id`; `play` / `link` |
| `/c/:course/` (series) | as today: `Series.r` / `series_pos`, `part_no`, `units` (class groups), `ids.otzer_shiur_id`, `Series.segments` / `name` (label), `Series.units` (library rule) |
| `/c/:course/` (pass) | `pass.pos` (order), `pass.year`, `pass.work` (new), `section` + `Subject.ord` (chapter headings), `part_no`; the label is the course object's `name` / `name_en` (new) |
| `/cycle/:cycle/` | `pass.cycle` (new: the speaker × work the passes share), `pass.year`, `pass.work`, `section` (chapters covered) |
| home, shelves | the course's work (`Series.work`, or `pass.work`), speaker, `Series.shape` (new) to admit a chasidut series |
| course tables (years column) | `class_date.taught_year`: a course's first and last year where known |
| `/how/` | counts of chasidut series by `Series.shape` |

**Missing upstream** (chasidut pipeline: `archive_map.json`, `archive_rules.py`, the data build). Each records its method and gets a test, per AGENTS.md "Data first":

| # | Field | What and how | Coverage | Needed for |
|---|---|---|---|---|
| 1 | **`Series.shape`** + `shape_method` | What a chasidut series is: `course` (one run through a text), `section` (one chapter or siman across passes), `topic` (halacha subject), `occasion` (farbrengen occasion), `recurring` (the same text taught again each year: Derech Chaim in Elul, one maamar of the Rebbe across years), `collection` (specials, misc). Method `category_map`: a value per category in `archive_map.json` (29 categories), with per-subcategory overrides for the sefer categories (מאמרי חסידות, מאמרי הרבי, תורה אור …). Null on hm/otzer, where every `kind` `series` counts as a course as today | 1,715 chasidut series (the 155 of 10 h+ are the ones that matter) | admitting a chasidut series |
| 2 | **Passes as course objects** | Each pass in `courses.json` (`method` `pass`: `id`, `key`, `speaker_id`, `work`, `year`, `name`, `name_en`, `r` in `pass.pos` order), and `RecordingDetail.course` `{id, method: "pass"}` on its rows, so a row with a pass has one course. Also `pass.work` (the work's sid) and `pass.cycle` (a key for the speaker × work), because the site may not split `pass.key` | 67 passes, 2,913 rows | `/c/` for passes, `/cycle/` |
| 3 | **`taught_year`** on hm/otzer rows | **Being carried into the rows now by another agent; assumed.** Today 33% of the naive set and 35% of the proposed set (3,367 of 9,721) | | the years column |
| 4 | **`spoken_lang`** on chasidut rows | **Being carried now; assumed.** Today `l` is null on 525 chasidut rows of the naive set, 2 of the proposed set | | the language filter |
| 5 | **Farbrengen `event` key** | **Being carried now; assumed.** This site does not read it: occasions are `shape` `occasion` and stay out. The farbrengen site and reb-chaim-shalom use it | 417 rows of the naive set | (none here) |
| 6 | Passes for `recurring` series | Only if decision 3 says yes: one pass per Hebrew year (method `series_year`) for Derech Chaim, so it becomes a cycle of 11 short passes | 179 rows | Derech Chaim |
| 7 | `Series.work` on chasidut Tanya chapter series | `work:tanya` today, not the part. Not needed if they stay out (shape `section`), but wrong for other sites | 50 series of 10 h+ | other sites |

The site keeps the 10 h and 20 h thresholds and the `select` list of course ids for the registry count. The `select` DSL needs a way to name a pass's rows (`in: ["course", …]` once item 2 gives rows a course id), or the registry counts only the series.

### 5. Order of work

1. Upstream items 1 and 2 (shape; passes as courses with `work`, `cycle`, names), then rebuild `chasidut/data`, `unified` courses and `npm run build:data`. Items 3–5 land with the other agent's work.
2. `site.json`: drop the `sources` pin and the `sources_note`; regenerate the `select` list.
3. Build: `lib.ts` `allCourses` groups by the row's course (pass first), admits a chasidut series by `shape`; the cycle module; grouped shorter courses and teacher pages; the `/how/` section.
4. Checks: `check:consumable` with no cell over the baseline; no list past 2 pages; every count links to exactly its rows (a cycle's "14 passes" opens the cycle page); every course row reaches a page (its `data-id` in the HTML); acceptance updated to the new counts (119 / 102, or as the data gives after item 1).

### Decisions for the owner

1. **Extend, or a fresh look?** Recommendation: **extend.** The site's model (a course is an ordered run with a place-keeper) fits the new real courses. What chasidut.net adds that is not a course (halacha, farbrengens, chapters) belongs on other sites, which already show it or are being replanned for it.
2. **What a course is across sources.** Recommendation: **an hm/otzer series as today; a chasidut pass; a chasidut series only when `Series.shape` says `course`.** A row with a pass belongs to its pass, which absorbs five of R' Deitch's otzer series. The alternative, any series of 20 h, puts 155 non-courses in the catalogue.
3. **Derech Chaim and other texts taught again each year** (`recurring`). Recommendation: **leave them out for now**, and add passes by year (upstream item 6) only if you want them as cycles. As one 91 h "course" it mixes 11 Elul runs.
4. **Cycles.** Recommendation: **show a teacher's passes through one work as one cycle entry with its own page** (7 pages), and give every pass in a cycle a course page, including the 23 under 10 h, so the cycle's years all link somewhere.
5. **Halacha subjects as courses?** Recommendation: **no.** On the data they are shelves of separate short classes across up to 10 years (`part_no` restarts in each class). If some are numbered courses (the "מחזור" classes), upstream can mark that subcategory `course`.
6. **Build now or wait?** Recommendation: **wait for upstream items 1 and 2.** Without them the site would have to decide from category names what a course is, which AGENTS.md forbids, or take passes apart by their key.

**Owner decision 2026-12-17:** all recommendations in "Replan 2026-12" above accepted as written.

## Built 2026-12

Built 2026-12-18 to the accepted replan above, on data build `50fba61154c0e76f` (commit 7b3f57b's data). The `sources` pin and `sources_note` are gone: the site reads hm, otzer and chasidut (the default), canonical rows only, without `chasidut_stub` and `chasidut_deleted` rows.

**What a course is** (`modules/lib.ts` `courseKeyOf`, `allCourses`): a row with a `pass` belongs to its pass (`RecordingDetail.course`, `method` `pass`; the `courses.json` object of that id); any other row to its series when the series is a course (`seriesIsCourse`: hm/otzer `kind` `series`; chasidut only `Series.shape` `course`). Passes sharing `pass.cycle` (two or more) are a cycle. `pass.key` is compared whole, never split; the cycle URL is `pass.cycle` slugged (`cycleSlug`).

**Counts** (as the plan measured them, with `Series.shape` in place of the hand-picked stand-in):

| | 20 h or more | 10–20 h |
|---|---:|---:|
| hm series | 47 | 49 |
| otzer series | 46 | 22 |
| chasidut series (`shape` `course`) | 3 | 9 |
| passes (each on its own) | 23 | 21 (+23 under 10 h, pages only) |
| **catalogue entries** | **100** (96 series, 3 cycles, 1 single pass) | **84** (80 series, 4 cycles) |

Hero: 119 courses, 9,716 classes, 6,732 h, 23 teachers (each pass counted). 7 cycles (R' Deitch 6, R' Yoel Kahn Shaar HaYichud 1; R' Kaplan's Torah Or 5776 is a single pass). 243 course pages (176 series, 67 passes); 332 HTML files. `select` names the 96 series and 23 pass keys of 20 h or more (9,716 rows).

**Routes**: `/` (hero; continue; catalogue by sefer in closed groups with the language/length filters; Yearly cycles; Teachers; Shorter courses by sefer, 23 closed groups; What counts as a course); `/c/:series/` (series as before; a pass: classes in `pass.pos` order under chapter headings from `section`, the year, links to the cycle, the years before and after, and for R' Deitch's Tanya parts `/reb-chaim-shalom/tanya/<year>/`); `/cycle/:cycle/` (new `site:cycle`: a station per year with classes, hours, chapters reached of the work's child sections, a heard bar; his other cycles); `/sefer/`, `/sefer/:work/` (a cycle is one row); `/teacher/`, `/teacher/:speaker/` (over 20 entries: by sefer in closed groups; R' Deitch 29 entries, R' Yoel Kahn 40); `/how/` (new `site:how`: the prose page plus `#course`, the rule, counts by `Series.shape` and links to reb-chaim-shalom halacha/farbrengens/tanya, tanya, farbrengen, reb-sholom-ber). Course tables gain a Years column (`pass.year`, a cycle's span, else `class_date.taught_year`). `select` gains `{"pass": key | [keys] | "*" | null}` (`build/select.ts`, tested).

**Deviations from the plan.**
- Shorter entries are 84, not 88 (the plan's rough count). A cycle is a 20 h entry when one of its passes is 20 h or more.
- Pass labels read `pass.work` and `pass.year`, not the course object's `name` / `name_en` (data gap 1 below).
- chasidut series courses have no units: their classes are their `RecordingDetail.course` (a maamar or section course), else one run in series order; no gaps are counted, since chasidut `part_no` restarts in each maamar. Before this, each row was its own class and `check:consumable` R5 failed on 8 pages.
- The 804 chasidut rows joined to HM/otzer courses (`RecordingDetail.course`) do not change the site: its courses are series and passes, and those rows' series are chasidut series of other shapes.

**Data gaps found.**
1. `courses.json` pass objects: `name` / `name_en` name the year before `year` / `pass.year` on 64 of 67 passes (e.g. `pass:tanya/likkutei_amarim:58:5772` is named "Likkutei Amarim 5771", 5769 "5782"). Fix in the chasidut pass-course names.
2. ~~chasidut series rows carry no `units` (class groups); the Or HaTorah run (`c-aeesv992`, 190 rows) also has no `course`, so its maamarim are not told apart and it shows as one run.~~ **Fixed 2026-12-18** for the Or HaTorah run (data commit 16110a6: `piece_sid` 146 of 190, `course` 149); see "Follow-up 2026-12-18". 41 of its rows still have no maamar or section.
3. Of the otzer series absorbed by passes, the rows left outside any pass (e.g. 6 of 1003566's 145) are under 10 h and reach no course page.

**Checks** (2026-12-18): `build:mini` all sites; minisites vitest 115/115; `test:checks` 22/22; `check:consumable` 0 cells above baseline; `check:pages` 0 lists over 2 pages; `check:links` 0 broken; `check:mini` pass; `outbound:mini` written. `series/test/check.mjs`: 333 pages, 4,217 internal hrefs, 0 broken; 100 catalogue entries, 23 on Likkutei Amarim; 177 courses and 7 cycles whose classes and hours match their pages. `find dist/mini/series -type d -name page`: 9 course pages, none past page 2.

### Follow-up 2026-12-18 (data commit 16110a6)

Built on `dist/data/v1` build `bfe5e39d7cbe5352`: 119 courses, 9,716 classes, 6,732 h, unchanged.

**The Or HaTorah run `c-aeesv992`** (190 rows; `course` on 149: 146 by `piece`, 3 by `section`). The site already took a chasidut class from `RecordingDetail.course`, but it gathered every row of one course into one class wherever it sat in the series, and every row with none into one untitled class: 19 classes, among them בשעה שהקדימו with 28 parts from three runs and one untitled class of 41 rows from nine subjects. Now (`modules/lib.ts` `buildCourse`, `classKey`):
- **A chasidut class is a run** of consecutive rows in series order with one course (key `<classKey>@<n>`). A maamar taught again later in the series is a class each time: בשעה שהקדימו 14, 2, 7 and 5 parts; הגידה לי 13, 8 and 16.
- **A row with no course falls back to its section of level `maamar`** (`Subject.level`), headed by that subject's label; a chapter-level section alone does not make a class (Kuntres HaTefillah `c-1ayivr86` stays one run).
- **A class on neither** is labelled "No maamar or section in the data" (`ללא מאמר או ענין בנתונים`) instead of a bare number.

The page now has **32 classes**: 23 on a maamar or section (ענינים, פסח and 21 maamar runs) and 9 runs on neither (3, 1, 6, 2, 10, 5, 2, 4 and 8 rows: the 41 rows the data leaves without a maamar or section: Or HaTorah's 'דרושים לראש השנה', 'דרושים לשבועות', 'פרשת לך לך', 'בהעלותך', 'ספירת העומר', 'תהילים על לג בעומר', 'בענין נחמו', 'ליום כיפור'). Two of those subjects that follow each other in the series (Rosh Hashana 8, Yom Kippur 2) are one run, since no field separates them.

**Also changed: R' Zalman Gopin's Samach-Vav `c-bygsd895`.** Its 19 rows with no course were one untitled class; they are now ויצא יעקב (3), וישלח יעקב (3), וידבר… קדושים תהיו (6), וספרתם לכם (2) from their maamar sections, and his 5 topic classes (no maamar or section). 15 classes. No other page of the site changes.

Data gap left: the 41 Or HaTorah rows need Or HaTorah parsha and holiday sections in unified (`../../../chasidut/docs/archive-ingest.md`, "Or HaTorah").


## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site is **pinned** to hm, otzer and chasidut (`sources_note`), so the [V] counts above stand. Its `select` adds no row. But its course model (`modules/lib.ts` `siteRows`) now reads `select.sources`, and the channel's 1,869 playlists are not all courses. Decide what a course is on the channel first.
