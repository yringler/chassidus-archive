# reb-shlomo-kaplan: ר' שלמה קפלן

Spec for the mini-site at `/reb-shlomo-kaplan/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site package: `minisites/sites/reb-shlomo-kaplan/`.

## Audience
Listeners who study one text slowly with him: a maamar of the Rebbe, a mitzva of Derech Mitzvosecha, a kuntres, a sicha, session after session. Two separate audiences by language: English listeners (Sefer HaMaamarim Melukat, Samach-Vav, Kuntres Inyana, Toras Menachem) and Yiddish listeners (Derech Mitzvosecha, Torah Or, Likkutei Torah, Likkutei Sichos, farbrengens). Almost nobody listens across both.

## Purpose
The archive speaker page gives speaker×work slices; the topic mini-sites mix him with other teachers. This site is the only place where **his courses are the unit**: one page per text he taught, the sessions in order, with the hours. Around that it offers two reading orders the archive lacks: by parsha, and through the year.

## Data selection
`{"speaker": 59}` (canonical rows, sources hm and otzer; all 420 are HM). 51 more rows are non-canonical copies and are left out.

| Slice | Field | Count |
|---|---|---|
| All | `speaker(59)` | **[V]** 420 rec / 418 h |
| Yiddish / English | `l` | **[V]** 271 / 149 |
| Sefer HaMaamarim Melukat | `work` | **[V]** 90 (11 courses, by volume) |
| Derech Mitzvosecha | `work` | **[V]** 64 (9 mitzvos, 9 series) |
| Likkutei Sichos | `work` | **[V]** 42 (19 courses; 41 rows carry their sicha as `piece_sid`, `piece_method` `ls_sicha`) |
| Torah Or / Likkutei Torah | `work` | **[V]** 41 / 38 (31 / 25 courses, by `parsha`) |
| Samach-Vav | `work`, `hemshech.maamar` | **[V]** 41 (8 maamarim, in hemshechim.json order) |
| Hadranim, Toras Menachem, Kuntres Inyana, Siddur | `work` | **[V]** 26, 24, 23, 2 |
| Farbrengens | `genre:farbrengen` | **[V]** 20 rows, 9 farbrengens (5775–5782; `class_date.taught_year`, method `hm_filename_farbrengen`) |
| Festival talks | `genre:ideas` | **[V]** 11, Yiddish, `cal` set, no course; all 11 dated 5776–5781 (`class_date`) |
| Dated | `class_date.taught_year` | **[V]** 250 of 420 (`hm_filename_year` 227, `hm_filename_farbrengen` 20, `cluster` 3), 5774–5785; 12 to the day |
| On a parsha / on a day | `parsha` / `cal` | **[V]** 117 / 116 |
| Flagged | `flags` | **[V]** 5 `same_bytes_different_author` (Lehavin Inyan Neiros 5726, English), 2 `possible_mislabel`: kept, with a note on the course page |

## Courses
A course is a row of the data's `courses.json` (unified `courses/`, `unified/scripts/courses.py`, doc `unified/docs/classes-courses.md`); every recording names its course in `RecordingDetail.course`. The rule is the join this site made itself until 2026-12-14 (`piece_sid`, then a series scoped to one section, then work and year, series, his largest class, `title_stem`); the site now reads the result (`modules/lib.ts` `courses()`), and the build fails if the rows in courses differ from the rows that name a course. `courses.json` `r` holds the non-canonical copies too; the site keeps the selection's rows.

Result **[V]**: 120 courses (111 plus 9 farbrengens): `piece` 96 (the Likkutei Sichos sichos are pieces now, data gap 8), `section` 9 (the Derech Mitzvosecha mitzvos), `unit` 8 (farbrengens), `stem` 4, `work_year` 3 (Kuntres Inyana yi+en, Hadranim 5735 and 5749). Order: the sefarim in the `/sefarim/` route's order (curated), the volume or parsha heading, then `courses.json` `ord` (unified `course_ord`: book order, section, hemshech maamar, year). Inside a course the tracks are its series (`series_id`), else its languages (`l`); three texts have both languages (Kuntres Inyana, Zos Chukas 5729, Hadran on the Rambam 5735), Podo BeSholom 5726 has two English runs. Sessions are ordered by `part_no` as given, then catalog order; the numbers no recording carries are `missing_parts` (Samach-Vav HaChodesh: 4 and 5).

URL keys: a maamar course is `m-<piece subject slug>` as before; every other course is `c-<courses.json id>` (the id is a hash of speaker and course key, stable across builds). The `start` picks in `site.json` name `c-61585029243` (Kuntres Inyana) and `c-933685736464` (Derech Mitzvosecha, the mitzva of believing in G-dliness).

Labels: `courses.json` `name`, with `name_en` where the data has one (unified `courses.py` `course_names`, `name_en_method`): a piece course's English is the piece's `label_en` (`subject_label`: `Vol. 25 - Noach - Sicha 2` for a sicha), a `work_year` course's the work's and the year's (`work_year_label`: `Hadranim 5735`); its Hebrew is the work (`courses.json` `subject`) and the year (`year`) in Hebrew numerals. A maamar course's URL key is the slug of its `subject`.

**Kuntres Inyana, se'if by se'if.** Each of its 23 sessions now carries the se'ifim it covers (`section`, method `title`, level `seif`; data gap 6). The course page opens with a table (closed by default): each se'if in book order (`Subject.ord`) with the session numbers of the Yiddish and the English track on it, each linking its session. Any course in two or more tracks whose sessions all carry a section of level se'if, chapter, os or siman gets it; today only Kuntres Inyana does.

**Dates.** A course line and a course page say "Taught 5776" or "Taught 5775–5779" from its sessions' `class_date.taught_year` (a year a source states, the HM file name; never the upload ceiling). 250 of 420 sessions are dated, so a course with none dated says nothing.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/` | `site:home` | totals; English and Yiddish doors (each names that language's four largest sefarim by sessions, and farbrengens if it has any, counted from `l` and `work`); start here (editorial picks in `site.json`, per language); the long courses (10+ sessions); sefer doors; this week's parsha (today box); parsha and year doors |
| `/english/`, `/yiddish/` | `site:lang` | that language's courses by sefer, collapsible, then farbrengens and festival talks; each count is that language's sessions and links to its track |
| `/sefarim/`, `/sefarim/<work>/` | `site:sefarim` | 10 sefarim; each sefer's courses in its order, under volume or parsha headings where `group` asks |
| `/courses/<key>/` | `site:course` | sessions with the number in the margin, hours, years taught, tracks, missing numbers (`missing_parts`), the se'if table (Kuntres Inyana), flag notes, previous/next in the sefer, link to `/maamarim/m/<hash>/` when other teachers taught the maamar or the Rebbe's own recording is there (other teachers counted from `Piece.speakers` without him and without the Rebbe, speaker 87, as that page counts them) |
| `/parsha/` | `site:parsha` | the parshiyos by chumash, his session count on each, empty ones greyed |
| `/parsha/<parsha>/` | `today` (by parsha) | Torah Or / Likkutei Torah, Likkutei Sichos, more; the Worker's `/today` lands here |
| `/year/`, `/year/<mm>/` | `site:year` | month tiles; farbrengens by the year held (`class_date`); festival talks under their day (`cal:MM-DD`), each day linking to it on its month page, with the years they were given; a link to `/taught/`; a month's classes by day |
| `/taught/` | `site:taught` | his courses by the year he taught them (`class_date.taught_year`), latest first, one closed section per year (5774–5785), each course with that year's sessions; says that 250 of 420 sessions are dated and the rest are left out |
| `/about/` | `prose` | who he is (placeholder until the owner supplies a biography); sources |

191 pages **[V]**. No list comes near 400 rows (the largest sefer, 90 rows, is 11 courses). The `year` facet (the year of the text) is not used for when he taught; that is `class_date`.

## Visual theme: a study notebook
Ruled off-white paper, slate ink, session numbers in a red margin column, a colored rule per language track (Yiddish brown, English blue), one highlighter yellow for the playing session.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-indigo wa-light`; `brand_key` `#3d405b` (not used by another site).
- **Fonts:** headings David Libre; body Assistant.

```css
--wa-font-family-heading: "David Libre", "Frank Ruhl Libre", Georgia, serif;
--wa-font-family-body: "Assistant", system-ui, sans-serif;
--wa-color-surface-default: #fbf9f3; --wa-color-surface-raised: #fffdf8;
--wa-color-text-normal: #24263a; --kp-ink: #3d405b; --kp-line: #e4e9f2;
--kp-margin: #d98b8b; --kp-mark: #fff27a; --kp-yi: #8a5a2b; --kp-en: #2f6f8f;
```

## Data gaps
Switched to the data's fields on 2026-12-14 (`../integration-todo.md`, "Data gaps from the speaker mini-sites"):
1. **Year taught** (row 1, Done): `class_date.taught_year`, 250 of 420 rows. Used for "Taught …" on course lines and pages, the farbrengens by year (was the text's `year`), the years of the festival talks (was "not in the data yet") and the new `/taught/` page.
2. **Se'if** for Kuntres Inyana (row 6, Done): the se'if table on its course page. **Open: the Hadran (26 rows) has no se'if in any title**, so its tracks cannot be aligned.
3. **Likkutei Sichos sicha identity** (row 8, Done): 41 of 42 rows carry the sicha; the site's own label (parsha or day · volume, for a course keyed on an HM class) is gone. One row has no sicha and stays a `stem` course (`י' כסלו`).
4. **A course record** (row 5, Done): `courses.json` and `RecordingDetail.course` replace the site's 6-rule join; its `missing_parts` replaces the site's own count of holes.
5. **What a course is keyed on, and its English name** (integration-todo row 21, Done 2026-12-14): `courses.json` carries `key` (unified `course_key`), `subject`, `year`, `name_en`, `name_en_method`. The site's lookups of the first row's piece subject and of its "deepest work" (`deepestWork`) are gone; the pages are byte-identical to before. His 120 courses: `name_en` on 26 pieces and 3 `work_year`; the 70 other pieces, 9 mitzvos (`section`), 8 farbrengens (`unit`) and 4 `stem` courses have none (no English label in the data) and show `name` in both languages.

Still open:
- **Page reference** (`page_ref`): about 319 file names carry `page_<n>`; Torah Or / Likkutei Torah titles carry the daf. Not asked of the data teams yet.
- **Biography** for /about/: in no source (row 14).
- **English names** for the 9 Derech Mitzvosecha mitzvos and 70 maamarim: their subjects have no `label_en` (no English source), so `name_en` is null.
- Kuntres Inyana se'if ranges: **done upstream** (integration row 24, `section_method` `file_range`). Where the file name gives a range (`seif_1-3`) that holds the title's se'if, the session carries the whole range: 4063 is se'ifim 1–3, 4064 3–4, 4065 5–7, so the se'if table lists them on every se'if they cover. Left: 4071's title says se'if 15 and its file 16 (it keeps 15). No site change: the table already reads `section`.

## Acceptance
- Home total is 420 recordings, 418 h.
- Podo BeSholom 5726 shows two English tracks (7 and 8 sessions); Kuntres Inyana shows Yiddish 12 and English 11.
- Samach-Vav HaChodesh says sessions 4 and 5 are missing.
- No class appears in two courses; every non-`ideas` row is in exactly one course (the build checks it against `RecordingDetail.course`).

## Review (2026-12-14)
Checked against the plan, the data and the AGENTS.md rules. Counts re-counted from `sites/dist/data/v1/` (420 rows: yi 271, en 149; sefer totals 90+64+41+41+36+42+23+26+24+2 = 389, plus 20 farbrengen and 11 festival-talk rows = 420). Likkutei Torah is 38 rows by `work` but 36 on its page: two rows of Zachor (`piece:torah_or:…`, works Torah Or and Likkutei Torah) sit in their piece's owner, Torah Or. Fixed:
- The "this maamar with N other teachers" link counted the Rebbe (speaker 87) as a teacher; it now counts as the `maamarim` piece page does and names the Rebbe's recording apart.
- The festival talks on `/year/` were one flat list with no festival named; they are now under their day.
- The home language doors named their sefarim in fixed text; they are now counted from the data.
- Phone: the long-courses list overflowed the screen (three track tags on one line); the sefer doors were one card per row (ten cards). Both fixed in `theme.css`.
- "1 hours" in course stats reads "1 hour".

## Replan 2026-12 (pending owner review)

**Status: accepted by the owner 2026-12-17 and built 2026-12-18 (see "Built 2026-12" below; the pin is gone).** As written, the site was pinned to `"sources": ["hm", "otzer"]` (`site.json` `sources_note`) until this plan was decided. chasidut.net became a default source on 2026-12-18 ([chasidut-default.md](chasidut-default.md): +27% rows, +29% hours, lean **extend**). The owner's direction for a site that grows a lot (INGESTING.md §6): replan it; keep what works, add what is new, or take a fresh look where the new data calls for it.

**Recommendation: extend.** Keep the site's model (his courses are the unit, in two language tracks, by sefer, parsha and year) and fold the new rows into it. The new data does not call for a fresh look:
- The growth is smaller than +27%. **62 of the 114 new rows (58.5 h) are probably the same classes as HM rows already on the site**: the same text, the same session number, the same year, and a length within 5% (52 rows) or 5–25% (10). Three farbrengens are one long chasidut.net file where HM has the same farbrengen in parts. After a duplicate check (Upstream item 2), about **45–55 rows (55–65 h) are new**, +11–13%.
- What is new is either more sessions of texts he already has a course on (Derech Mitzvosecha, Torah Or, Likkutei Torah, Likkutei Sichos, the Rebbe's maamarim, Kuntres Inyana, the Hadran), or small groups the existing routes already have places for (farbrengens, festival talks). One sefer is new: Likkutei Amarim, 7 classes.
- The one real change is farbrengens. They go from 21.5 h to 62.7 h, 11% of his hours, with occasions repeating over years (Sukkos six years, Yud-Beis Tammuz four). They get a page of their own.

Profile source: `sites/dist/data/v1/` build `43180c9fd2f002a9`, `slices/speaker/59.json` (740 rows, one part). **Counted** means `canonical` and not flagged `chasidut_stub` / `chasidut_deleted` (none of his rows has either flag), the rule of `speakers.json` `total`: 544 rows, 548.7 h.

### 1. Profile

**By source.**

| | Rows | Counted | Counted hours | Notes |
|---|---:|---:|---:|---|
| HM | 486 | 430 | 424.0 | 420 at the 2026-12-14 review, plus 10 of HM זאת חוקת תשכ"ט (48310–48319, 5784, attribution fix 2026-12-17). 140 HM rows have a tier-A chasidut copy in their cluster |
| chasidut | 254 | 114 | 124.7 | 140 are tier-A copies of HM rows (non-canonical); 2 of the 114 carry a tier-B `same_as` |
| otzer | 0 | 0 | | |
| **all** | 740 | **544** | **548.7** | = `speakers.json` `total` |

Under review elsewhere: HM 48443–48449 (Podo BeSholom 5726, English, 7 rows, mr504). The attribution agent is checking them now. If they leave, Podo BeSholom drops to one English track and the totals fall by 7.

**The 114 chasidut rows against his HM rows.** Compared on fields: the same `piece_sid`, `section` or `parsha` and `work` (Kuntres Inyana: the work), the same `l`, the same `part_no`, and then `duration_s`. This was a profiling check, not a rule; Upstream item 2 is the rule.

| Group | Rows | Hours | What |
|---|---:|---:|---|
| Same text, session and year; length within 5% | 52 | 48.9 | e.g. c-8qt / HM 3866, Derech Mitzvosecha האמנת אלקות #1, 5778, 3,565 s / 3,558 s; c-b8v / HM 4070, Kuntres Inyana #8, 5781; all nine Derech Mitzvosecha mitzvos, Bayom Ashtei Asar #2 and #8, Zos Chukas #8 and #9, 13 Torah Or maamarim |
| Same text and session; length 5–25% off | 10 | 9.6 | e.g. c-8rn / HM 3878 (3,370 s / 4,057 s), c-b6p / 4067 |
| Same text, another session or length | 5 | 4.4 | Likkutei Torah Tzav-Pesach ששת ימים (3 parts, no year), c-b2q / HM 3466 (36 / 49 min) |
| Farbrengens | 18 | 41.3 | 3 are probably whole-file copies of HM farbrengens in parts: Chanukah 5779 (132 min / HM 53+80), Chof Av 5775 (118 / 68+50), Tes-Yud Kislev 5781 (153 / 73+59+25). 3 more overlap uncertainly: Yud-Beis Tammuz 5779 (93+120 / 96+45+44), Sukkos 5781 part 1 (96 / 72+71+48), Tes Kislev 5780 (78 / 93) |
| No HM row on the same text | 29 | 20.6 | Likkutei Amarim ch. 12–16 (7), festival and other talks (9), Hadran on the Rambam 5735 in 5779–5780 (5), Likkutei Sichos Tazria vol. 12 sicha 2 (5) and Shavuos vol. 8 (2), and one more |

The near-length matches are not chance. Over all 114 rows, an HM row of *any* text 2–5 s longer occurs about as often as in the control windows (58 against 58–68), so length alone means nothing. Within the same text and session number, 52 of 67 fall within 5%.

**By work** (counted; a row counts under its first listed work in the order below; Toras Menachem's 5 rows that are also Melukat sit under Melukat):

| Work / group | HM rows | HM h | chasidut rows | chasidut h | Total rows | Total h |
|---|---:|---:|---:|---:|---:|---:|
| Sefer HaMaamarim Melukat | 105 | 104.8 | 5 | 4.6 | 110 | 109.4 |
| Derech Mitzvosecha | 64 | 60.8 | 21 | 19.4 | 85 | 80.2 |
| Farbrengens (`genre:farbrengen`) | 20 | 21.5 | 18 | 41.3 | 38 | 62.7 |
| Likkutei Sichos | 42 | 40.6 | 20 | 18.1 | 62 | 58.7 |
| Torah Or | 41 | 39.5 | 14 | 13.3 | 55 | 52.8 |
| Likkutei Torah | 36 | 33.1 | 11 | 10.3 | 47 | 43.5 |
| Samach-Vav | 41 | 41.7 | 0 | | 41 | 41.7 |
| Hadranim | 26 | 25.8 | 5 | 3.7 | 31 | 29.4 |
| Kuntres Inyana | 23 | 23.5 | 4 | 3.7 | 27 | 27.2 |
| Toras Menachem (not also Melukat) | 19 | 21.8 | 0 | | 19 | 21.8 |
| Talks: HM `genre:ideas` / chasidut with no work | 11 | 9.1 | 9 | 4.5 | 20 | 13.6 |
| Likkutei Amarim (new sefer) | 0 | | 7 | 5.7 | 7 | 5.7 |
| Siddur | 2 | 2.0 | 0 | | 2 | 2.0 |

**By chasidut.net category** (the 114): Derech Mitzvosecha 21, farbrengens 18, פרשת השבוע 15 (all Likkutei Sichos), Torah Or 14, Likkutei Torah 11, מועדי השנה 9, מאמרי הרבי 9 (Melukat 5, Kuntres Inyana 4), Tanya 7, Hadranim 5, other 5. **Series:** 60 chasidut series (subcategories), 1 to 7 rows each; a subcategory is one mitzva, maamar or occasion. Like HM's series, it is a track, not a course.

**Genre** (counted): maamar 301, sicha 62, farbrengen 38, ideas 11; none 132 (Derech Mitzvosecha, Hadranim, Tanya and the chasidut talks).

**Language** (`l`): Yiddish 391 (380.8 h; HM 281, chasidut 110), English 153 (167.9 h; HM 149, chasidut 4). All 114 chasidut rows carry `spoken_lang`: 110 `text_language_word`, 4 `speaker_majority`. Those 4 are all `en`, and at least one is wrong (Upstream item 7).

**Year taught** (`class_date.taught_year`): 383 of 544 dated (70%; was 250 of 420). chasidut rows: 111 of 114 (`title_hebrew_year` 89, `desc_hebrew_year` 20, `title_hebrew_date` 2). HM gained 12 dates `from_chasidut_copy` and 10 `filename_year`.

| Year | 5774 | 5775 | 5776 | 5777 | 5778 | 5779 | 5780 | 5781 | 5782 | 5784 | 5785 | none |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rows | 1 | 43 | 56 | 52 | 40 | 65 | 55 | 33 | 18 | 13 | 7 | 161 |
| of them chasidut | | 8 | 16 | 21 | 11 | 22 | 26 | 7 | | | | 3 |

**Parsha and day.** 42 parshiyos carry a row (the largest is Chukas, 32). `cal` months: Tishrei 28 rows, Kislev 21, Shavuos (Sivan) 19, Tammuz 17, Adar 15, others under 8.

### 2. The current site against the new data

If `select` loses its `sources` pin and nothing else changes:

| Route | With chasidut | Verdict |
|---|---|---|
| `/` | totals right (544 / 549 h); the course count, long courses and language doors read `courses()`, which holds no chasidut row | **extend**: farbrengen door; doors counted from courses that include chasidut rows |
| every course page, `/sefarim/…`, `/english/`, `/yiddish/`, `/taught/` | **all 114 chasidut rows are unreached.** They have no `RecordingDetail.course` because unified `courses.py` runs before chasidut enters the data build, so `courses.json` holds no chasidut row for any speaker. The site's check (`rows in courses == rows that name a course`) still passes, so the build would not catch it | **extend** once rows carry `course` (Upstream item 1) |
| `/parsha/`, `/parsha/:parsha/` | 37 chasidut rows reach a parsha page (`today` module reads rows); largest page Chukas 32 | keep |
| `/year/`, `/year/:mm/` | 34 rows with a `cal` month reach a month page; farbrengens by year read courses, so the 18 new ones are missing; the festival talks read `genre:ideas`, so the 9 chasidut talks are missing | **extend** |
| unreached anywhere | 49 rows, 44.1 h: no course, no parsha, no month | must be 0 |

No route overflows: the largest list is a course of 27 sessions (Kuntres Inyana, if the 4 chasidut rows join it), and the largest sefer page lists 14 courses.

### 3. Routes

Unchanged routes keep their module. Row counts are after the duplicate check would remove the 52 probable copies. In brackets: before the check, if every row stayed. Every page is far under one page of 200 rows; the only pages that could exceed 3 screens (2,400 px) are `/yiddish/` and `/taught/`, which already use closed sections.

| Route | Module | Change | Rows on the page (largest) |
|---|---|---|---:|
| `/` | `site:home` | add a **Farbrengens** door (count of events, years); Likkutei Amarim joins the sefer doors; the "Through the year" door counts the talks as rows in no course | 0 (doors) |
| `/english/`, `/yiddish/` | `site:lang` | no change; counts include chasidut rows through their courses | courses, not rows: Yiddish ≈ 95 courses in 11 closed sefer sections |
| `/sefarim/` | `site:sefarim` | add `{"work": "work:tanya/likkutei_amarim", "key": "likkutei-amarim"}` last in `works` | 11 sefarim |
| `/sefarim/:work/` | `site:sefarim` | none | Melukat 110 rows as 12 courses; Torah Or 55 [55] as 31; Derech Mitzvosecha 85 → about 66 as 9 |
| `/courses/:course/` | `site:course` | chasidut rows join their course; a second run of a text is a track. **Track label from `class_date.taught_year`** when two tracks of one language differ in year ("Yiddish, 5779"), else as now | 27 (Kuntres Inyana [27], Zos Chukas 22 [25], האמנת אלקות 19 [24]) |
| `/farbrengens/` | new `site:farbrengens` | occasion × year grid: the occasions (`event.key`'s occasion, a `cal` sid, in calendar order) by the years 5775–5782, each cell a farbrengen (its parts, hours) linking its course page | 38 [38] rows as about 22 farbrengens |
| `/parsha/`, `/parsha/:parsha/` | unchanged | none | 32 (Chukas) |
| `/year/` | `site:year` | farbrengens by year link to `/farbrengens/`; **talks** become the rows in no course (not `genre:ideas`), under their day; the 3 talks with no day (or 2 after Upstream item 5) go in an "Other talks" section | 20 talks |
| `/year/:mm/` | `site:year` | none | 28 (Tishrei) |
| `/taught/` | `site:taught` | none; covers 383 of 544 (was 250 of 420) | ≈ 65 rows in 5779, as courses, one closed section per year |
| `/about/` | `prose` | sources line names chasidut.net | |

About 200 pages (191 today, plus the Likkutei Amarim sefer and course, `/farbrengens/`, about 10 new farbrengen courses and a few new courses: Likkutei Sichos Tazria vol. 12, Shavuos vol. 8). `find dist/mini/reb-shlomo-kaplan -type d -name page` must stay empty.

**Home doors, in order:** English and Yiddish (as now); start here (as now); the long courses (10+ sessions); the 11 sefer doors; this week's parsha; **Farbrengens** (new: about 22 farbrengens, 5775–5782, ~56 h after the check); By parsha; Through the year; By the year taught.

**Acceptance (after the upstream work):** home total = counted rows of `speakers.json` after the duplicate check; every row is in exactly one course or is a talk (`course` null); no row is unreached (0, from 49); Kuntres Inyana's Yiddish track still shows its se'if table; the farbrengen grid has no cell with two events.

### 4. Fields each page reads

| Page | Fields |
|---|---|
| home | speaker totals; `l`, `work`; `courses.json` and `RecordingDetail.course`; `event` (count of farbrengens) |
| `/english/`, `/yiddish/`, `/sefarim/…` | `RecordingDetail.course`, `courses.json` (`work`, `ord`, `name`, `name_en`, `subject`), `section`, `parsha`, `l` |
| `/courses/:course/` | `course`, `series_id`, `l`, `part_no`, `missing_parts`, `class_date.taught_year`, `section` (se'if table), `flags`, `pieces.json` |
| `/farbrengens/` | `genre:farbrengen`, `event` {`key`, `method`} (occasion and year), `cal` (the occasion's label and order), `class_date.taught_year`, `part_no`, `course` |
| `/parsha/…` | `parsha`, `work` |
| `/year/…` | `cal`, `cal_role`, `course` (null = a talk), `event`, `class_date.taught_year` |
| `/taught/` | `class_date.taught_year`, `course` |
| every list | `l`, `duration_s`, `play`/`link`, `canonical`, `flags` |

**Assumed present** (another agent is carrying them into the rows now): `class_date.taught_year` on chasidut rows (111 of 114 here already), `spoken_lang` (114 of 114) and the farbrengen `event` key (`event_key`; 17 of 18 chasidut farbrengens here, 3 of 20 HM farbrengens through `from_chasidut_copy`).

### 5. Upstream data needed

Each item records its method and goes in the pipeline that owns the field, with a test and a doc (AGENTS.md "Data first"). Coverage is his counted rows.

| # | Field | What and how | Coverage now → target | Needed for |
|---|---|---|---:|---|
| 1 | **`RecordingDetail.course` on chasidut rows** | Courses are built in unified (`courses.py`), before chasidut enters the data build, so no chasidut row of any speaker is in a course (R' Chaim Shalom's 144 courses are otzer and HM only). Either run the course rule over chasidut rows in the data build, joining an existing course where the key matches (`piece`, the Derech Mitzvosecha `section`, `work_year`, the farbrengen `event`) and making a new course otherwise, or move chasidut's rows into unified's course input. The rule stays as it is. | 0 / 114 → 114 (minus duplicates) | every course page, `/sefarim/`, language pages, `/taught/` |
| 2 | **Duplicate rule for re-edited copies** | Tier B (`same_as.tier` B, method e.g. `same_course_part_year`) when two rows of one speaker share a course key, `part_no` and `taught_year` and their lengths are within 5%; then the audio check confirms tier A. Farbrengens: same `event` key and summed length within 3% (`event_sum`) | 52 rows (48.9 h) + 10 (9.6 h) + 3 farbrengens (6.7 h), + 3 uncertain (6.5 h) | the totals; one session per number on a course page |
| 3 | **`piece_sid` for chasidut Torah Or / Likkutei Torah and Likkutei Sichos rows** | Torah Or / Likkutei Torah: the dibur hamaschil after "ד"ה" in the title, matched to a piece of `pieces.json` in the row's work and `section` (the parsha), title-derived, method e.g. `title_dh_in_section`. Likkutei Sichos: extend the `ls_sicha` rule (volume, parsha, sicha number) to chasidut titles ("פרשת שמות חלק ו שיחה ב"); with no sicha number, the only sicha of that parsha in that volume, else none | 5 / 45 → about 40 / 45 | joining their HM courses (else each is a one-row course) |
| 4 | **Hadran year** | `year:5735` (the year of the hadran, "תשלה" in the title) on the 5 chasidut hadran rows, so they join the `work_year` course Hadranim 5735 | 0 / 5 → 5 | the Hadran course |
| 5 | **Three talks with no place** | c-8j8 (category נושאים בחסידות) is a class on Tanya ch. 48: `work`, `section`. c-aa4 (a farbrengen, "יב תשרי" in its description): `cal:01-12` and so an `event`. c-b0s and c-b3j stay talks with no day | 0 / 3 | `/year/` "Other talks" shrinks to 2 |
| 6 | **A wrong `cal` from a mixed subcategory** | Subcategory 1000075 (מועדי השנה) holds a Rosh Hashana letter, a Pesach talk and a Rosh Hashana talk; the subcategory rule gives all three `cal:01-01`, so the Pesach talk (c-ani) sits on Rosh Hashana. A subcategory that mixes festivals must give no day, or the day from the title | 1 row wrong | `/year/` |
| 7 | **`spoken_lang` from `speaker_majority`** | 4 rows got `en` (8.8 h). c-9hx's description says "לשון הקודש", so the language-word rule misses that phrase. The other 3 (farbrengens c-a76, c-af2, c-aa4) state no language; his chasidut rows are otherwise all Yiddish and two-thirds of his HM rows are Yiddish, so `en` looks wrong. Check the rule | 4 rows | `/english/`, `/yiddish/` |
| 8 | **Twin dates carried** (done) | 12 HM rows have `class_date.method` `from_chasidut_copy` | 12 | `/taught/` |

Not needed: a "course" of chasidut series (a subcategory is one text; it becomes a track), weekdays, and a new language page.

### 6. Order of work

1. Upstream items 1–4 (course on chasidut rows, the duplicate rule and audio check, pieces, hadran year), then 5–7. Rebuild, then `npm run build:data`.
2. Remove `"sources"` and `sources_note` from `select` (take the defaults).
3. Site: the Likkutei Amarim sefer entry, track labels by year, talks as "no course", the `/farbrengens/` page and its home door.
4. Checks: no row unreached (a build check: every selected row is in a course or is a talk); `npm run check:consumable` within the baseline; no `page` directories; the acceptance in §3.

### Decisions for the owner

1. **Keep, extend or fresh?** Recommendation: **extend.** The course model holds: most new rows are more sessions of texts he already has courses on, and half of them look like copies.
2. **Wait for the duplicate check before unpinning?** Recommendation: **yes.** Unpinning now would add about 50 sessions that repeat HM sessions with a different file, and leave 49 rows unreachable, because chasidut rows carry no course yet.
3. **Where a chasidut row and an HM row are the same class, which stays canonical?** Recommendation: **HM**, as for the tier-A copies today: its audio plays now, and chasidut's audio is pending for these rows.
4. **A farbrengens page of its own** (`/farbrengens/`, occasion × year grid, plus a home door)? Recommendation: **yes**. Farbrengens triple to about 60 h and repeat by occasion across years; the `/year/` list by year cannot show that.
5. **Talks with no day of the year** (2–3 rows): Recommendation: an **"Other talks" section on `/year/`**, with all talks defined as rows in no course, rather than a new route.
6. **Likkutei Amarim as an 11th sefer** (7 classes, ch. 12–16, 5777)? Recommendation: **yes**, last in the sefarim order, one course.
7. **Second runs of one text:** label the track by the year taught ("Yiddish, 5779") instead of "another run". Recommendation: **yes**: it reads a field the rows have, and the reader can tell the runs apart.

**Owner decision 2026-12-17:** all recommendations in "Replan 2026-12" above accepted as written.

## Built 2026-12

Built 2026-12-18 on data build `e4dc99608d5bf9ba` (`sites/dist/data/v1`), after the audio checks (`../../../chasidut/docs/archive-ingest.md` "Audio checks", `chasidut/data/overrides/duplicates.json`, applied in `chasidut/data/archive_ids`). Site files: `sites/minisites/sites/reb-shlomo-kaplan/`.

**Selection.** `site.json` drops the `sources` pin and its `sources_note`: `{"all": [{"speaker": 59}, {"not": {"any": [chasidut_stub, chasidut_deleted]}}]}` over the default sources (none of his rows has either flag). **467 rows / 472.9 h**, equal to `speakers.json` `total` (467 / 472.9 h): HM 420 / 417.6 h, chasidut.net 47 / 55.3 h. Yiddish 315, English 152. Dated (`class_date.taught_year`) 318 of 467. **182 pages** (191 before): 109 course pages (91 courses and 18 farbrengens), 11 sefer pages, `/farbrengens/`, 42 parsha pages, 12 year pages and the rest.

**Duplicates: the data as it now is.** The replan counted 114 chasidut.net rows and expected about 52 to be copies of HM rows (decision 2: wait for the check). The audio check confirmed **68** of his chasidut.net items as the HM recording (tier A: they join the HM row's cluster and are non-canonical, so the site lists the HM row once, decision 3); **24** were checked and are different recordings (both kept, as separate sessions or tracks); **2** were unclear (c-9hn, 18 Elul 5777, and c-9is, Sukkos 5779: both farbrengens, left as their own rows, each its own cell on `/farbrengens/`). The site hides and flags nothing for duplicates: it shows the canonical rows, and the 47 chasidut.net rows left are all new sessions. The two Likkutei Torah classes on `כי_ביום_הזה` (c-8814, c-9577; the audio check found c-9577 = HM 3382) stay where the data puts them (chasidut TODO item 1, parked by the owner). Podo BeSholom 5726 (mr504) stays his (owner) and keeps its two English tracks.

**Every row is on a page of its own taxonomy** (checked on the built HTML, a `data-id` per row): 448 on a course page or a sefer page, the other 19 (his talks) on `/year/` under their day or "Other talks", and on their month page.

### Routes as built

| Route | Module | What changed | Largest |
|---|---|---|---:|
| `/` | `site:home` | a **Farbrengens** door (18 farbrengens, 5775–5782, 31 rows / 49.5 h) and a **By the year taught** door (318 of 467); the Through-the-year door counts his 19 talks; Likkutei Amarim is the 11th sefer door ("classes not yet in a course"); language doors and sefer doors count a sefer's rows in no course too | |
| `/english/`, `/yiddish/` | `site:lang` | a sefer's rows in no course listed under its courses; farbrengens link `/farbrengens/`; talks are the rows in no course and on no sefer | Yiddish 33 rows on the page (the rest as courses) |
| `/sefarim/`, `/sefarim/:work/` | `site:sefarim` | `likkutei-amarim` last in `works` (`group: section`, by chapter); a `pass` course first under "Through the sefer in one year"; then a **Not in a course** section with the sefer's rows the data has put in no course, by chapter where they carry one | Torah Or 43 rows: the 5776 pass (36) and 7 one-session courses by parsha |
| `/courses/:course/` | `site:course` | chasidut.net rows in their course; a second run of a text in one language is labeled by the years taught ("Yiddish, 5780"); a `pass` course in the data's order (`pass.pos`) under the parsha of each run of sessions; a farbrengen's crumbs and previous/next go through `/farbrengens/` | Torah Or 5776, 36 sessions |
| `/farbrengens/` | new `site:farbrengens` | occasion × year grid: 9 occasions in calendar order (12 Tishrei, Sukkos, 20 Cheshvan, 9 Kislev, 19 Kislev, Chanukah, 12 Tammuz, 20 Av, 18 Elul) by 5775–5782; each cell links the farbrengen (hours, parts). No cell holds two farbrengens | 18 farbrengens |
| `/parsha/`, `/parsha/:parsha/` | unchanged | | Chukas 22 |
| `/year/`, `/year/:month/` | `site:year` | farbrengens by year link `/farbrengens/`; talks are the rows in no course and on no sefer (was `genre:ideas`), under their day; the 2 with no day (c-b0s, c-b3j) in "Other talks" | `/year/` 19 rows |
| `/taught/` | `site:taught` | none in code; covers 318 of 467 (was 250 of 420); the intro names the source of the year (file name, title or description) | 31 rows on the page |
| `/about/` | `prose` | names chasidut.net as a source; links `/farbrengens/` and `/taught/` | |

No list has a second page (`find dist/mini/reb-shlomo-kaplan -type d -name page` is empty).

### Deviations from the plan, and why

1. **Duplicates** (above): the plan's tier-B rule and the "about 45–55 new rows" are replaced by the audio check's verdicts; nothing on the site depends on the unchecked state.
2. **A pass course** the plan did not know: the data (series replan item 2) makes his Torah Or 5776 run one course, `courses.json` `method` `pass` (36 rows: HM 34 with the pass `from_chasidut_copy`, chasidut 2). Its rows leave their maamar courses, so Torah Or is 8 courses on its page, not 31: the pass under its own heading first, then 7 maamarim outside the pass by parsha. Its page lists the sessions in pass order with a heading for each parsha run (`parsha`, else the work's `section`), one track (a pass's tracks are by language only, not by HM series).
3. **Rows in no course with a sefer** (upstream item 1 is not complete for them): 15 rows. Kuntres Inyana 4 (chasidut.net parts 5, 8, 9, 10, 5781: no course key, so they are not in the Kuntres Inyana course), Likkutei Torah Tzav-Pesach ששת ימים 3 (no `piece_sid`), Likkutei Amarim 8 (ch. 12, 13, 15, 16 and c-8j8 on ch. 48; no course). They sit on their sefer's page and language page under "Not in a course", saying the data has not joined them to one. So Likkutei Amarim is a sefer of 8 loose rows by chapter, not "one course" (decision 6). The build fails on a row in no course whose works no sefer page lists, and on a course on no sefer page.
4. **Talks** are rows in no course *and* no `work` (decision 5 said "rows in no course"); with point 3, "no course" alone would have filed 15 sefer classes as talks. 19 talks: HM `genre:ideas` 11, chasidut.net 8.
5. **Track labels by year** (decision 7): a track is labeled by its years when no other track of its language has the same span; otherwise the series number or "another run" as before (Hadranim 5735: "Yiddish, 5780" beside the undated HM "series 1", "series 2", "another run").
6. **A farbrengen's occasion** is the first `cal:MM-DD` its sessions carry, not `event.key`: only chasidut.net farbrengens carry `event`; HM ones carry `occasion` (`cal` or an HM label for two-day occasions). On all 18 the first day sid is the event key's day or `occasion.cal`. Its year is `class_date.taught_year`.
7. **Home:** a "By the year taught" door was added (the plan's door order names it); the `/year/` farbrengens list by year is kept, with a link to the grid.

### Data gaps (missing fields, recorded, not worked around)

| Field | Rows | Effect here |
|---|---:|---|
| `course` on chasidut.net Kuntres Inyana parts (5781) | 4 | listed under "Not in a course" on Kuntreisim, not in the Kuntres Inyana Yiddish track or its se'if table (no `section` either) |
| `piece_sid` on Likkutei Torah Tzav-Pesach ששת ימים | 3 | "Not in a course" on Likkutei Torah |
| a course for the Likkutei Amarim classes | 8 | the sefer page lists them by chapter |
| c-a2v: title "פרק יב חלק ב", `section` chapter 13 | 1 | listed under chapter 13 |
| `spoken_lang` `speaker_majority` = `en` (Upstream item 7): c-9hx (its description says לשון הקודש), farbrengens c-a76 (20 Av 5779), c-aa4 (12 Tishrei 5780) | 3 | on `/english/`, probably wrongly |
| `class_date.taught_year` | 149 undated | not on `/taught/` |
| Hadran se'ifim, page references, a biography, English names of the 9 mitzvos and the maamarim | | as before |

### Checks (2026-12-18)

`npm run build:mini -- --site reb-shlomo-kaplan` (467 rows, 473 h, 182 pages, CSS 19.8 KB gzip); `npx tsc -p minisites --noEmit` (clean); `npx vitest run minisites` (17 files, 123 tests, all pass; new `sites/reb-shlomo-kaplan/test/modules.test.ts`, 8 tests: track labels, talks and loose rows, the build failure on an unlisted work, the farbrengen grid); `check:pages` (0 lists over 2 pages); `check:consumable` (no failure in `mini/reb-shlomo-kaplan`; the 2 cells above baseline are `mini/gopin`, built in parallel by another agent); `check:links` (0 broken); `check:mini -- --no-shots` (all pass); `outbound:mini --site reb-shlomo-kaplan` (`test/outbound.json` rewritten: 53 links, 467 archive rows).


## The @chassidus channel (2026-12-21)

The site was pinned to its earlier sources from 2026-12-21 until the replan below was built on 2026-12-22 ("Built 2026-12-22", at the end). The [V] counts above this line are from before the channel.

## Replan 2026-12-22: the @chassidus channel (built, see the next section)

Measured on data build `02237714c0e4239a` (commit 1322aa0b) by removing the pin in a scratch copy and building the site. Canonical rows only, so hours are without copies. The file budget, the build order, the owner questions Q1–Q6 and the data gaps G1–G8 are in [ytchassidus-default.md](ytchassidus-default.md#replan-of-the-pinned-sites-2026-12-22).

**Size: small in the site, but one data step first (G1, G2).** **No owner question.**

| | Before | After | New |
|---|---:|---:|---:|
| Recordings / hours | 472 / 480 | 609 / 642 | 137 / 162 |
| Language | yi 315, en 155, he 2 | yi 353, en 213, he 43 | en 58, he 41, yi 38 |
| Pages / files | 184 / 189 | unpinned with two sefarim added 190 / 195, planned about 215 / 220 | |

New rows by genre: maamar 80 (81 h), no genre 30, farbrengen 15 (40 h), sicha 12, story 1 (a row can have two). Class years mostly 5780–5787, the most in 5782 (42) and 5784 (28).

**What happens if it is only unpinned.** The build stops on 16 rows on no listed sefer (Sefer HaMaamarim 12, Rambam 4). With those two sefarim added in scratch it builds and no check fails, but it is no longer his site. Its unit is the **course**, and no channel row has a `course`. So all 137 new sessions are loose: 78 under "Not in a course" on the sefer pages, and 59 (85 h) among the talks, including his 15 farbrengens (missing from the farbrengen grid), a whole maamar in 7 parts (גדול יהיה כבוד הבית 5722) and the Hadranim. 29 of the new sessions are on a maamar he already has a course on.

**What changes.**
1. **Data first (G1):** a `course` on channel rows, by the rule chasidut.net's rows already use.
2. **Data (G2):** nine English sessions of 5666 (החודש הזה לכם, ויולך) are tagged Sefer HaMaamarim. Both maamarim are in the archive's own list of Hemshech Samach-Vav, which the site already has as a sefer. The nine Hadran rows get `work:hadranim`, also on the site already; then no Rambam entry is needed.
3. Unpin; add Sefer HaMaamarim to `works` for what is left (Hemshech Tishrei 5725, 3 sessions).
4. **A third language.** He now has 43 Hebrew recordings (2 before): `/hebrew/` beside `/english/` and `/yiddish/`, with the same module.
5. `/farbrengens/` runs on to 5787 and takes the channel's farbrengens by `event.key`.

**Fields:** `course`, `work`, `piece_sid`, `l`, `event.key`, `class_date.taught_year`. **Data gaps:** G1 and G2 (blocking), G5.

**Acceptance:** 609 rows / 642 h; no sefer class listed as a talk; fewer than 25 rows "Not in a course"; every farbrengen on the grid; the 29 sessions joined to their existing courses.

**Effort:** the site is small, about 20 minutes of agent time after the data step.

## Built 2026-12-22

Data build `e4fa01167fe5ab9f` (commit fc71af7a), after the data step: channel rows have a `course` (128 of his 153), and his nine classes of 5666 are on Hemshech Samach-Vav.

| | Before | After |
|---|---:|---:|
| Recordings / hours | 472 / 480 | 625 / 657 |
| Language | yi 315, en 155, he 2 | yi 369, en 213, he 43 |
| Pages / files | 184 / 189 | 230 / 235 |
| Courses / farbrengens | 91 / 18 at the 2026-12-18 build | 116 / 33 |

It is 16 recordings more than the plan measured, because the channel's rows grew from 137 to 153 in between.

**What changed**

- The pin and its `sources_note` are gone.
- **`/hebrew/`**: the same module as `/english/` and `/yiddish/`. The home page has three language doors side by side, with two Hebrew courses under "Start here" (both picks are editorial, in `site.json`: גדול יהיה כבוד הבית 5722 and בחודש השלישי 5729). Each language page links the other two.
- **Which sefer a course sits on** (`lib.ts` `workOfRows`): `courses.json` `work`; where that is null, the listed sefer all the course's rows name (`RecordingDetail.work`: four courses, 6 rows).
- **More maamarim** (`/sefarim/more-maamarim/`, not in the plan): four courses and two single classes, 19 recordings, that are maamarim (`genre`) with no `work` at all: באתי לגני 5721 and 5723, גדול יהיה כבוד הבית 5722, פדה בשלום 5726 in English. The plan would have left them among the talks. It is an entry of `works` with a `genre` and a `title` in place of a work.
- **Sefer HaMaamarim** is a sefer (the hemshech of Tishrei 5725, 3 sessions). A course of a sefer and a year that is all one course playlist takes the playlist's name (המשך תשרי תשכ"ה, המשך החודש תרס"ו).
- **Two courses of talks** (on Rosh Hashana, 5749, and Likkutei Sichos vol. 13, Korach) have no sefer. They are lines on `/year/` and on their language page, each with its course page.
- **Tracks.** Two runs in one language and one year are told apart by the source ("Yiddish, 5782, YouTube"). A language with four recordings or fewer in a course is one track. A playlist in two languages is a track in each. When a playlist's session numbers repeat, the playlist's order is kept (his English course on two maamarim of 5666 numbers each from 1). The longest track starts open.
- **`/farbrengens/`** runs from 5775 to 5787 and holds all 33. One has no day in the data: it has a "No day given" row and the name "Farbrengen, 5783", since the data's name for it is only the year. On a phone the years scroll under the occasion.
- The long courses on the home page show their languages only.

**Acceptance (measured on the built HTML, a `data-id` per row)**

- 625 recordings / 657 h, every one on a page: 562 on a course page, 32 on a sefer's page, 31 on `/year/`.
- 53 channel sessions are in 15 courses the site already had. The plan said 29, before the data step.
- 32 rows are "Not in a course". The plan hoped for under 25. 19 of them are chasidut.net's (gap below), 13 the channel's: single classes on a parsha in Torah Or and Likkutei Torah, two sichos and two maamarim.
- No class on a sefer or a maamar the data names is listed as a talk.
- No list has a second page; 0 failures in `mini/reb-shlomo-kaplan`.

**Data gaps** (numbers as in [ytchassidus-default.md](ytchassidus-default.md#data-gaps-for-the-pipeline-never-a-site))

- **G17: 18 sessions (18.3 h) may be listed twice.** Each is in one course with a Heichal Menachem recording of the same session number (or none stated), language and year, within 2% of its length: the hadran of 5749 (3 of its 5 sessions), Kuntres Inyana, Basi Legani 5722 and others; y-836 and HM 48881 are the same length to the second. The audio pass compared none of these pairs: it chose its candidates before the rows had a course. Until that is checked, the site shows both, as two tracks. y-gw and y-oq (ויקהל משה, 5775, 8 seconds apart) are a pair inside the channel.
- **G18**: six Likkutei Sichos sessions have the volume as their session number (y-343 "session 10").
- **G20**: the nine classes of 5666 name neither of the two maamarim, so they are one course after the eight the site has.
- **G21**: פדה בשלום 5726 in English (y-7qu, y-7ro, y-7rz, y-7sn) has no `piece_sid`, so it is a course of its own under More maamarim, apart from his other two English runs of it under Melukat.
- **G22**: 19 chasidut.net rows have no course: Kuntres Inyana parts 5, 8, 9 and 10 (the channel has 4, 11 and 12 of the same run), Likkutei Torah Tzav 3, Tanya 8, Likkutei Sichos 4.
- y-1rr and y-1s6 (Likkutei Sichos vol. 13) have no `work`; y-8a6 is filed under volume 5 where the title gives volume 19, part 5; y-37t states 5772 and is probably 5782; y-5sf has no day.
