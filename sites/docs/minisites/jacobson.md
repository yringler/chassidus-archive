# jacobson — ר' יוסף יצחק יעקבסאהן

Spec for the mini-site at `/jacobson/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours).

## Audience
English-speaking learners who want to go through Tanya with one teacher, class by class, from the introduction to chapter 53: a finished course of 150 classes. Second, Yiddish listeners who want his sichos and shiurim, which no other site gathers.

## Purpose
The archive's speaker page is one outline of 437 rows, and `/tanya/teachers/23/` shows his Tanya as one teacher among many. Neither treats the English Likkutei Amarim as what it is: a course with a beginning, an order and an end. This site is a course reader (where am I, what is next), an honest second course (Igeres HaTeshuva, unfinished), and a Yiddish door.

## Data selection
`{"speaker": 23}`, canonical rows only. Name from `speakers.json` as is.

| Slice | Filter | Count |
|---|---|---|
| All | `speaker(23)` | **[V]** 437 rec / 345.2 h (462 raw; the 25 copies are otzer Yiddish copies of HM items) |
| English | `l` = en | **[V]** 337 / 258 h |
| Tanya course | `series_id` 55898 | **[V]** 300 / 226 h: Overview unit 10 (intro 6, summations 4), chapters 1–53 with 2–10 rows each |
| Igeres HaTeshuva | `series_id` 56022 | **[V]** 30 / 22 h, chapters 1–6; 9 rows `dead` with `play: null` (ch. 4: 4, ch. 5: 2, ch. 6: 3) |
| More in English | en, not 55898/56022 | **[V]** 7 (Torah Or 2, Emunah 2, through the year 3) |
| Yiddish | `l` = yi | **[V]** 100 / 87 h |
| Likkutei Sichos | yi and `work:likkutei_sichos` | **[V]** 39 / 38 h, 12 volumes |
| Farbrengen 5772 | yi, `genre:farbrengen`, `year:5772` | **[V]** 10 / 7.9 h |
| Shiurim | yi, no `work`, not farbrengen | **[V]** 37 / 24 h; every row has a `cal` or a `topics` tag |
| Sefarim | yi, a `work` other than Likkutei Sichos | **[V]** 14 / 17 h (Tanya 8, Derech Mitzvosecha 2, Reshimos 2, Sefer HaSichos 2) |

## Pages and navigation
| Route | Module | Content | Fields |
|---|---|---|---|
| `/jacobson/` | `site:home` | hero; "Start Tanya from the beginning" (Historical Overview → General Overview → Author's Forward → Chapter 1), course progress and next-up; a Yiddish entry "אידיש: שיחות און שיעורים"; continue listening; the English courses (3 doors, each counting its own page; no English total, since no page holds all 337) and the Yiddish room (4 doors; its total links to `/yiddish/`) | `l`, `series_id`, `duration_s` |
| `/tanya/` | `site:course` grid | intro card, 53-cell chapter grid (count and hours per cell, a bar that fills as the visitor listens), summations card; hours progress; next-up across the whole course | `series_id`, `section` → Subject `n`, `units[].ord` |
| `/tanya/intro/`, `/tanya/summations/` | `site:course` | the course's rows with no chapter: the summaries after, the rest before (gap 1) | `section`, `class_kind`, `lesson` |
| `/tanya/<n>/` | `site:course` | the chapter's recordings in lesson order, each labelled with its lesson and side, mark heard, chapter progress; "Next: Chapter n+1" after the last; chapter strip and prev/next; other teachers on the `tanya` site (labeled with the course and chapter); his Yiddish class where one has the chapter's `section` (ch. 1–2) | `lesson`, `section` |
| `/igeres-hateshuva/`, `/<n>/` | `site:course` | as above; cells 7–12 "not recorded"; dead rows are source links | `dead`, `play`, `link` |
| `/more/`, `/more/maamarim/`, `/farbrengens/`, `/sichos/`, `/classes/` | `site:room`, `site:shelf` | English outside the two courses: 61, 15, 14 and 34 | `genre`, `work`, `year`, `cal`, `parsha`, `topics` |
| `/hebrew/`, `/hebrew/parsha/`, `/year/`, `/more/` | `site:room`, `site:shelf` | 85 on the parsha by chumash, 45 through the year, 17 other | `l`, `parsha`, `cal`, `series_id` |
| `/yiddish/` | `site:room` | four doors, each count the rows of its page; the build fails when a row is on two pages or none | the pages' `where` |
| `/yiddish/likkutei-sichos/` | `site:shelf` | 12 volume groups from the data (`level`, `short`, `ord`); a heading per sicha (`ls_sicha`), its HM and otzer recordings under it, each recording's parts together; link to `/parsha/<key>/` | `section`, `piece_sid`, `title_part`, otzer `units`, `parsha` |
| `/yiddish/farbrengens/` | `site:shelf` | by day: 12 Tammuz 5772 (10 parts), 19 Kislev (2) | `cal`, `title_part.n` |
| `/yiddish/shiurim/` | `site:shelf` | Pesach, Bein HaMetzarim, 15 Av, Tishrei (by `cal`); Geula and Moshiach, Techiyas HaMeisim, Nisyonos (by `topics`) | `cal`, `topics` |
| `/yiddish/sefarim/` | `site:shelf` | by sefer | `work` |
| `/about/` | `prose` | short bio, **draft for owner review** (owner decision 2); sources |

71 static pages **[V]**, 1.6 MB. No list over 60 rows, nothing paged. Breadcrumbs on every page (Reb Yossi Jacobson → Tanya: Likkutei Amarim → Chapter 12).

## Distinctive features
- **The chapter grid**: 53 numbered squares that fill (`--p`, client hook `data-ms-ids-groups`) as classes are heard.
- **Next class across chapters**: the course's next-up shard carries each stop's URL (`u`, an additive option of the shared `data-ms-next` hook), so "Next up" from the last class of chapter N opens chapter N+1.
- **Honest gaps**: Igeres HaTeshuva says it stops at chapter 6, shows 7–12 as unrecorded and the 9 dead files as source links.

## Visual theme: the lecture hall
English-first, `dir_default: "ltr"` (75% of the hours are English); Hebrew chrome via the toggle (owner decision 9), which also turns the Yiddish rooms RTL.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-cyan wa-light`.
- **Fonts:** Source Serif 4 (headings, class titles), Source Sans 3 (body), Frank Ruhl Libre (Hebrew and Yiddish headings and Yiddish row titles), Assistant (Hebrew body).

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Source Serif 4", "Frank Ruhl Libre", Georgia, serif;
  --wa-font-family-body: "Source Sans 3", "Assistant", system-ui, sans-serif;
  --wa-border-radius-scale: 0.8;
  --jc-ink: #12504a;    /* brand key */
  --jc-amber: #c98a1b;  /* playing row, progress, cell bars */
  --jc-paper: #faf6ee;
}
```

Layout: an ink header with an amber rule; the start-here block as an ink panel with numbered amber steps; doors with an ink top edge; the chapter grid in 11 columns on desktop.

## Data needs
Switched to the data (pipeline d1-13, 2026-12-14; rows of `sites/docs/integration-todo.md` "Data gaps from the speaker mini-sites"):
1. **Intro and summations** (row 13; hakdama: integration row 24, Done). The two Author's Forward rows of unit 56006 (11289, 11290) now carry `sec:tanya/likkutei_amarim:הקדמת_המלקט` (`section_method` `title`); the historical and general overviews (4) have no section, correctly: they are not part of the sefer. The 4 summations are `class_kind` `summary`. The course is built from fields: a row's chapter is its numbered section under the work; rows of the front matter (`Subject.level` `front_matter`) and rows with no section open the course ("Introduction"), summaries close it, each in lesson order. The introduction page's "His Yiddish class on this chapter" now lists his Yiddish hakdama (series 627) from that section. The home page's start steps come from the introduction's lessons (`{"stop": "intro"}`).
2. **Two sides of one class** (row 16, Done). Every row of 55898 and 56022 carries `lesson {key, no, side}` (330 rows, 165 lessons). Rows are in lesson order, side a before b, and each is labelled "Lesson 12 · side a"; the course page says "150 taped lessons" from the data.
3. **`part_no` on the 4 summation rows** (row 3, Done): null now. The site never read it.
4. **Likkutei Sichos** (rows 7, 8, 9, Done). All 39 rows carry a sicha (`piece_method` `ls_sicha`), the otzer Va'era copy (1006807–09) has the same piece as the HM one and a `parsha`, and the volumes have `n`, `ord` and `short`. `/yiddish/likkutei-sichos/` builds its 12 volume groups from the data (the 12 hand-written groups in `site.json` are gone) and lists each sicha under its own heading with every recording of it, sichos in `Piece.ord` order (carried since 2026-12-14: integration-todo row 22).
5. **Yiddish Tanya hakdama** (2 rows, series 627; integration row 24, Done): HM's category `הקדמה` under Likkutei Amarim now maps to `sec:tanya/likkutei_amarim:הקדמת_המלקט` (works.json `section_aliases`; 16 rows of 8 speakers), so 1713 and 1714 carry it.
6. **Igeres HaTeshuva dead audio** (row 17, Done). The 9 rows are `audio_status` `dead` (method `hm_media_head`: HM answers 404 and no copy plays); they stay as source links. No other host has them.
7. **Series names** (integration row 24, Done): 55898 is `Tanya - Likutei Amarim` and 56022 `Tanya - Igeres HaTeshuva` (`name_method` `hm_path_less_speaker`: the teacher is `speaker_id`). The site's route titles in `site.json` ("Tanya: Likkutei Amarim") are its own curated headings, not a workaround, and stay.
8. **Parts of a Yiddish shiur** (integration row 24, Done): the 11 rows of the 4 shiurim (`ביאור ענין "מיכלא דמהימנותא"`, `מהותה של גלות`, `מט"ו באב סגולת לימוד התורה בלילה`, `קרבן פסח ברוחניות`) carry `title_part` from their file names (`…_part_2`, method `hm_file_part`), so `/yiddish/shiurim/` joins each into one class with its parts in order; 33 of the 37 shiurim rows now have one.

Dates: only 37 of his 437 rows carry a `taught_year` (36 Yiddish, among them the farbrengen, `recorded_date` 2012-07-03), so the site makes no by-year claim. The farbrengen's `occasion` ("י״ב-י״ג תמוז", `hm_event_label`) matches the page's own title.

## Acceptance
- Home total 437 / 345 h. **[V]**
- `/tanya/` shows 53 chapters, none empty, counts summing to 300 with intro and summations. **[V]**
- Next-up after the last class of chapter 12 links `/jacobson/tanya/13/#r11362` (checked in a browser with chapters up to 12 marked heard). **[V]**
- Igeres HaTeshuva: 6 chapters, the "not finished" note, no player on the 9 dead rows. **[V]**
- No recording on two Yiddish pages (the build checks it). **[V]**
- `find dist/mini/jacobson -type d -name page` empty; `check:consumable`, `check:pages`, `check:links`, `check:mini` pass. **[V]**

## The @chassidus channel (2026-12-21)

The site was pinned to its earlier sources from 2026-12-21 until the replan below was built on 2026-12-22. The [V] counts above this line are from before the channel.

## Replan 2026-12-22: the @chassidus channel (built 2026-12-22)

**Built**, on data build `ecb833bca9a7d81a`. Owner's answer to Q6 (2026-12-22): the site grows to include the channel's maamarim, farbrengens and Hebrew parsha talks, with the English Tanya course still first.

| | Before | After |
|---|---:|---:|
| Recordings / hours | 437 / 345 | 712 / 686 |
| Pages / files | 71 / 139 | 79 / 148 |

- **The Tanya course and Igeres HaTeshuva are unchanged** (300 and 30 recordings, the same rows in the same order), and still open the home page.
- **More in English** (124, 234 h) is a room of four pages: maamarim 61 (93 h; Basi Legani 5721–5725 as whole courses, with the maamar's name beside the year), farbrengens 15 (73 h), sichos 14 (21 h), other classes 34 (48 h).
- **Hebrew** (147, 100 h): the parsha by chumash 85, through the year 45 with its farbrengens, other 17.
- **Yiddish** (111): `/yiddish/farbrengens/` by day; the old address `/yiddish/farbrengen-5772/` redirects to it.
- The three rooms share one module (`site:room`, before `site:yiddish`), whose build check now covers all of them: every row of a room is on exactly one of its pages.
- **Data gaps found.** Two farbrengens have no language (c-awl, 3 Tammuz 5780, and y-4ny, 19 Kislev 5783); they are listed with the Hebrew. 21 of the 85 parsha talks have no `parsha` (G3). One class of Basi Legani 5725 (y-80v) is in the playlist of 5745, so its `year` is 5745. Two maamarim have no year.

**The plan as written**, measured before the build:

Measured on data build `02237714c0e4239a` (commit 1322aa0b) by removing the pin in a scratch copy and building the site. Canonical rows only, so hours are without copies. The file budget, the build order, the owner questions Q1–Q6 and the data gaps G1–G8 are in [ytchassidus-default.md](ytchassidus-default.md#replan-of-the-pinned-sites-2026-12-22).

**Not simply: it needs a medium extend. Needs Q6.** The languages are there now (one row of 267 has none), but they show how different the channel's classes are from the course this site presents.

| | Before | After (with chasidut.net too) | New from the channel |
|---|---:|---:|---:|
| Recordings / hours | 437 / 345 | 712 / 686 | 267 / 331 |
| Language | en 337, yi 100 | en 454, he 145, yi 111, none 2 | he 141 (95 h), en 115 (220 h), yi 10, none 1 |
| Files | 139 | planned about 165 | |

**What happens if it is only unpinned.** The build stops: two Yiddish farbrengens (y-36k, y-3a5) are on no page, since the farbrengen page is for 5772 only. With that check off, the Hebrew rows have no page at all, and `/more/` holds 124 English classes (234 h, more than the Tanya course), 79 of them under "Other".

**What changes.** The Tanya course stays first and unchanged (300 rows, 226 h; Igeres HaTeshuva 30).
1. **English**: `/more/` gets four groups: maamarim by the year said 61 (93 h, among them Basi Legani 5721–5725 as whole courses), farbrengens 15 (73 h), sichos 14 (21 h), other classes 34 (48 h).
2. **Hebrew**, new `/hebrew/`: the weekly parsha talks by chumash 87 (61 h, playlist נקודה לפרשה), through the year 41 (31 h), other 17.
3. **Yiddish**: `/yiddish/farbrengen-5772/` becomes `/yiddish/farbrengens/`, a group per farbrengen.
4. `sources` becomes the defaults (chasidut.net adds 8 rows).

**Data gaps:** G1, G3; two rows with no language. **Acceptance:** 712 rows / 686 h; every row on one page; `/tanya/` unchanged; no "Other" group over 40 rows. **Effort:** medium, about 35 minutes of agent time.
