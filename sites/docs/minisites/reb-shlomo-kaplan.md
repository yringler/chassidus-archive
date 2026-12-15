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
