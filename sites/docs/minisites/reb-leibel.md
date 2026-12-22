# reb-leibel — ר' ליבל אלטיין

Spec for the mini-site at `/reb-leibel/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours): 825 canonical recordings, 596 h when the site was built; 764 / 563 h since the otzer half-part cuts were paired with their HM classes (data gap 10, d1-13).

## Audience
Yiddish-speaking chassidim and bochurim who learn Chassidus "with Reb Leibel": a maamar or a kuntres of the Rebbe Rashab taken through from start to finish, and Tanya chapter by chapter. A smaller English audience for his Kuntres UMaayan course in English.

## Purpose
One teacher's curriculum shown as a curriculum. The archive's speaker page is a flat list of 825 rows, and the topic sites show a slice of him among other teachers. This site shows his courses in a learning order, how long each is, how far the listener has come, and what comes next, with the Rashab's works at the centre (330 rows / 266 h tagged `rebbe:rashab`). No other page presents his three kuntresim (UMaayan, HaAvoda, Etz HaChaim) and Samach-Vav as a set.

## Data selection
`speaker(9)`. Counts from `dist/data/v1` (build 6643e28c6a227950), canonical rows. Since the d1-13 data build the selection is **[V]** 764 rec / 563 h (otzer cuts paired with their HM classes, `unified/docs/pairing.md`); the rows below other than All and Courses are the earlier counts.

| Slice | Filter / field | Count |
|---|---|---|
| All | `speaker(9)` | **[V]** 825 rec / 596 h (HM 629, otzer 196); `l` yi 803, en 22 |
| Sefarim | `has(work,"work:*")` | **[V]** 624 / 506 h, 16 works after `work:kuntresim` (33 otzer rows, all also on Etz HaChaim or HaAvoda) is skipped |
| Sefer HaMaamarim | `work:sefer_hamaamarim` | **[V]** 145 (HM 57, otzer 88), 14 `piece_sid`, years 5627–5710 |
| Hemshech Samach-Vav | `work:hemshech_samach_vav`, `hemshech.maamar` | **[V]** 119 (HM 102, otzer 17); 22 of the 42 maamarim of `hemshechim.json` (nos. 1–7, 22–28, 30–33, 36–38, 41) |
| Tanya | `work:tanya` | **[V]** 93 tagged; the toc counts 107, since 14 rows of the weekly shiur (unit 29149) carry Igeres HaTeshuva / HaKodesh `section`s but no `work` |
| Torah Or / Likkutei Torah | by `piece_sid` | **[V]** 55 (23 maamarim) / 46 (27) |
| Kuntres Etz HaChaim / UMaayan / HaAvoda | by class (the curriculum class, else `units[0]`) | **[V]** 46 / 43 / 32 |
| On the parsha | no work, not a farbrengen, `has(parsha,…)` | **[V]** 80 rows, 33 parshiyos (HM `genre:ideas` 42, otzer with no genre 37, HM 1) |
| Through the year | no work, not a farbrengen, no parsha, `has(cal,…)` | **[V]** 29 rows, 19 dates |
| More | none of the above | **[V]** 25 (24 of HM class 29149 "שיעורים מיוחדים", 1 other) |
| Farbrengens | `genre:farbrengen` | **[V]** 67 / 24 h, `year` 5755–5787 (27 years) |
| Courses | the curriculum (below) | **[V]** 12 courses, 305 rec / 280 h |

### The curriculum
A course is a course of the data (`courses.json`, unified `courses.py`; `RecordingDetail.course`). The `/courses/` route lists which of his courses make the curriculum and in what order (`params.curriculum`: `{course, l?, src?, series?, key, note?, name?, coverage?, complete?}`, **the order and notes are a draft, for owner review**). The data's course joins every language and source of one text (unified/docs/classes-courses.md), so three items narrow it by a field: Kuntres UMaayan by `l` (Yiddish, English), Etz HaChaim and נר חנוכה by `src` `hm` (their otzer rows are other cuts of the same classes, 19 and 10 rows that pairing did not join), and Tanya by `series` 736 (the course also holds 2 rows of series 718 and 1 otzer row). Each item's rows must be exactly one series' rows in the selection; the build fails otherwise. The course page plays the framework `course` over that series (`Series.r`, ordered by `series_pos`). Names: the data's work, and the series' own class segment (`Series.segments`, the last one when it is a title, section or piece: the HM class's name).

| # | Course | `courses.json` id (method), narrowing → series | Rows / h |
|---|---|---|---|
| 1 | Tanya, Likkutei Amarim | 444856782157 (`work_year`), series 736 → 736; coverage bar on `work:tanya/likkutei_amarim` | 80 / 73.5; chapters 1–49 of 53 |
| 2–3 | Kuntres UMaayan, Yiddish and English | 788564440227 (`work_year`), `l` yi → 30673, `l` en → 56059 | 22 / 21.4, 21 / 19.5 (taught 5763) |
| 4 | Kuntres HaAvoda | 549706912090 (`series`) → 30667; coverage bar on `work:kuntres_haavoda`, 7 of 7 (one chapter per row since data gap 6) | 28 / 25.9 |
| 5 | Kuntres Etz HaChaim | 751756905746 (`work_year`), `src` hm → 30666 | 17 / 14.8 |
| 6–9 | Hemshech Samach-Vav, in hemshech order | 48681319769, 288651496467, 512823353423, 1036739989133 (`class`) → 30672, 30671, 30669, 30668 | 102 / 91.6 (taught 5767–5768) |
| 10–12 | Sefer HaMaamarim 5643 נר חנוכה, 5643 ר' ברכיה פתח – האומנם ישב, 5662 והר סיני – וירד ה' | 1047622254289 (`piece`, `src` hm), 459575440012, 317624952520 (`class`) → 30676, 30674, 30670 | 9 / 8.8, 9 / 9.2, 17 / 15.2 |

The URL keys stay as they were (`tanya`, then the HM class id). The planner's draft called Tanya series 736 a complete cycle; Likkutei Amarim has 53 chapters and the series ends at 49 (`Series.end_section`), so it carries no "complete" badge. A course line and page say "Taught 5767" where its classes are dated (`class_date.taught_year`): the four Samach-Vav courses and the English UMaayan; 291 of his 764 rows are dated, none of the Tanya or kuntres courses but the English one.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/reb-leibel/` | `site:home` | hero, "Start here" (four entry points, draft), continue listening, six doors (Courses, Sefarim, On the parsha, Through the year, Farbrengens, More classes), each counted from its `where` except Courses; the five counted doors add up to all 825 rows |
| `/courses/` | `site:courses` | the curriculum in runs of one work, each course a numbered line: its place, hours as the large figure, class name, language, local progress; each work heading links its sefer page |
| `/courses/:course/` | `site:course` | the framework `course` for a class (`by: unit`) or the series; "Course n of 12", next-up link, and at the end the course before and the next in the curriculum |
| `/sefarim/`, `/sefarim/:key/` | `site:index` (by work) | board of his sefarim; a sefer with its own page links there, the small ones (1–19 rows) to a shelf. A sefer whose page is a toc (Tanya) is counted as the toc counts, rows tagged with the work or one of its sections (framework `rowsUnder`), so "Tanya 107" opens a page of 107; the parsha, year and "more" pages hang off the board |
| `/sefarim/tanya/` + `/<part>/:n/` | `site:toc` (`grid`), `site:section` | Likkutei Amarim, Shaar HaYichud, Igeres HaTeshuva, Igeres HaKodesh by chapter |
| `/sefarim/samach-vav/` | `site:grouped` by `hemshech` | the 42-maamar strip with his 22 lit, then a group per maamar in order; each links to the maamar with every teacher in `/hemshechim/samach-vav/m/<key>/` |
| `/sefarim/sefer-hamaamarim/`, `/torah-or/`, `/likkutei-torah/` | `site:grouped` by `piece` | a group per maamar (by `Piece.year`, then parsha order); a maamar other teachers taught links to `/maamarim/m/<sha256-10>/` |
| `/sefarim/kuntres-umaayan/`, `/kuntres-haavoda/`, `/kuntres-etz-hachaim/` | `site:grouped` by `unit` | a group per class, parts in class order, linking the class's course page. A row of a curriculum course goes under that course (the English UMaayan rows, whose primary class is a per-maamar unit, stay one group); any other under its primary class (`UnitRef.primary`) |
| `/hayom-yom/`, `/:month/` | `site:hayomyom` (`_lib/daily.ts`) | his daily Hayom Yom classes: 13 months (28–89), each a grid of days, a heading per day, the newest class year first; a day links to every teacher's on yomi |
| `/parsha/` | `site:grouped` by `parsha`, `nest: chumash` | five chumashim, the parshiyos under each |
| `/year/` | `site:grouped` by `cal` | dates in the year's order, Tishrei to Elul |
| `/more/` | `site:grouped` by `unit` | rows no other page holds |
| `/farbrengens/`, `/:year/` | `timeline` | by year, then month |
| `/about/` | `prose` | **[G]** the biography is a draft for the owner |

132 pages **[V]**. The largest list is Samach-Vav, 119 rows on one page in 22 groups; no list is paged.

## Distinctive features
- **A seder limud.** The courses in one order, numbered, with the hours as the figure a learner plans by, progress kept on the device, and "next in the curriculum" at the end of each course.
- **Start here.** Four entry points on the home page: Tanya from chapter 1, Kuntres UMaayan (the first Rashab text), Samach-Vav from its first maamar, and the English UMaayan.
- **The hemshech strip.** Samach-Vav shown against all 42 maamarim of the hemshech, so a learner sees what he covered and what he did not.
- **Links out by maamar.** Every maamar group links the same maamar across teachers in the Maamarim or Hemshechim collection.

## Visual theme: a seder limud pinned up in a zal
Warm paper ground, one deep ink-blue, serif headings, thin rules and soft corners, no shadows: calmer and more bookish than reb-yoel's notice board. The course line is the signature: an ink-blue numbered dot (gold for a complete cycle), the hours in large serif figures, a quiet progress bar at the end.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-blue wa-light`.
- **Fonts:** headings Frank Ruhl Libre (Hebrew and Latin); body Assistant.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Frank Ruhl Libre", "Assistant", serif;
  --wa-font-family-body: "Assistant", system-ui, sans-serif;
  --wa-font-weight-heading: 700;
  --wa-border-radius-scale: 0.5;
  --ms-brand-key: #1f3a6b;              /* ink blue; passes brand-scale (fill-loud 11.2:1) */
}
:where(:root), .wa-light {
  --wa-color-surface-default: #f7f2e7; --wa-color-surface-raised: #fbf8f1;
  --wa-color-surface-lowered: #efe8d8; --wa-color-surface-border: #d6cbb3;
  --wa-color-text-normal: #22201b; --wa-color-text-quiet: #5e574a; --wa-color-text-link: #1f3a6b;
  --rl-ink: #1f3a6b; --rl-gold: #8a6a2c;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #17191f; --wa-color-surface-raised: #1e2129;
  --wa-color-text-normal: #ece6d8; --wa-color-text-link: #a9c1ea;
  --rl-ink: #a9c1ea; --rl-gold: #d8b56e; --rl-band: #1b2b4a;
}
```

## Data needs
Switched to the data's fields on 2026-12-14 (`../integration-todo.md`, "Data gaps from the speaker mini-sites"):
- **A course record and series for his classes** (rows 4, 5; was need 8): the curriculum names `courses.json` courses, not HM class uids; the course pages play the classes' new `hm_class` series (30673, 30667, 30666, 30672, 30671, 30669, 30668, 30676, 30674, 30670) in `Series.r` order instead of `units[].ord`.
- **Primary class** (row 12): `/more/` and the kuntres pages file a row in several classes under `UnitRef.primary`, not "the curriculum class, else the first".
- **Kuntres HaAvoda** one chapter per row (row 6; was need 3): its course page now has a coverage bar, 7 of 7.
- **Dates** (row 1; was need 9): "Taught …" on the board and the course pages where classes are dated.
- **Kuntres UMaayan levels** (need 4; resolved upstream 2026-12-18): `sec:kuntres_umaayan:N` is maamar N on every row. The English rows had the perek (the generic `Perek N` title rule ran before the `section_words` rule), so `/courses/600/` played Perek 1 of every maamar first; it now plays Mamar 1 Perek 1 … Mamar 8 Perek 1 in HM's order, and HM's `Mamar N` folders give the section (`unified/docs/sections.md` "Kuntres uMaayan: the maamar before the perek"). No site change.
- Done upstream and seen in the build without a site change: otzer half-part cuts paired with HM (row 10; need 1: the selection fell from 825 to 764 rows, the 596 h to 563 h), וירד under one `piece_sid` (row 11; need 2), the weekly shiur's work and the otzer parsha rows' genre (row 9; needs 6, 7), Etz HaChaim otzer part order (row 3; need 10), the bidi characters in 26703's title (row 17; need 11).

Still open:
- **`piece_sid` on Etz HaChaim and HaAvoda** (need 5, row 11 open part) and a section on the otzer Etz HaChaim rows that pairing left canonical.
- **The otzer copies the data's course holds** (Etz HaChaim 19 rows, נר חנוכה 10): if they are the same classes, a pairing rule would make them non-canonical and the `src` narrowing could go.
- 150 `title_part_edit` pairs at tier B wait for a listen (row 10 Open; few of them his).
- **Biography** (row 14): in no source.

## Acceptance
- The selection is the canonical rows of speaker 9 (764 / 563 h since d1-13), matching `speakers.json` `canonical`.
- Every course plays in its series' order (`Series.r`; series 736 in section order, chapters 1–49).
- The Samach-Vav strip lights 22 of 42 maamarim; every maamar link lands on a page of the Hemshechim or Maamarim collection (`npm run check:links`: 0 broken).
- No list is paged; `check:pages`, `check:consumable` (no cell above the baseline) and `check:mini` pass.

## The @chassidus channel (2026-12-21)

The site was pinned to its earlier sources from 2026-12-21 until the replan below was built on 2026-12-22. The [V] counts above this line are from before the channel.

## Replan 2026-12-22: the @chassidus channel (built 2026-12-22)

**Built**, on data build `ecb833bca9a7d81a`. Owner's answer to Q1 (2026-12-22): his daily Hayom Yom classes are listed by date on his own site, behind their own door.

| | Before | After |
|---|---:|---:|
| Recordings / hours | 741 / 562 | 1,618 / 670 (less 17 stubs) |
| Pages / files | 134 / 165 | 151 / 182 |

- **Hayom Yom**: 781 recordings, 55 h, 13 month pages. Six have no day in the data and stay on the root page. yomi's page of the teachers sends his count here.
- **Sefarim** leaves Hayom Yom out (639) and links to it. The home doors add up to the total: 639, 781, 44, 30, 76 and 48.
- **More**: "Rambam: Hilchos Beis HaBechira" (37, the channel's playlists 216 and 9 as one course), then any playlist of two rows or more by its name. One more class of that playlist is tagged with the Rambam and is under Sefarim.
- The 30 channel Tanya classes are in their chapters. The curriculum's Tanya course names HM series 736, so a `course` value on the channel rows (G1) will not change it by itself; if the channel's classes continue it past chapter 49, add their series to the item.
- Eleven older classes of his weekly shiur on Igeres HaKodesh, whose letter the data does not give, were counted under Tanya but listed on no page; `/sefarim/tanya/` now lists them under its grid.
- **Data gaps found.** The Hilchos Beis HaBechira playlists have no `work` or `section` on 37 of 38 rows; one of his Hayom Yom classes is in R' Farkash's playlist, correctly under his name.

**The plan as written**, measured before the build:

Measured on data build `02237714c0e4239a` (commit 1322aa0b) by removing the pin in a scratch copy and building the site. Canonical rows only, so hours are without copies. The file budget, the build order, the owner questions Q1–Q6 and the data gaps G1–G8 are in [ytchassidus-default.md](ytchassidus-default.md#replan-of-the-pinned-sites-2026-12-22).

**Size: small extend.** Unpin, one new door (Hayom Yom), one new group. **Needs Q1.**

| | Before | After | New |
|---|---:|---:|---:|
| Recordings / hours | 741 / 562 | 1,635 / 670 | 894 / 108 |
| Language | yi 719, en 22 | yi 1,612, en 23 | yi 893, en 1 |
| Pages / files | 134 / 165 | unpinned 154 / 185, planned about 161 / 192 | |

New rows: 798 daily Hayom Yom classes (56 h, most under 5 minutes, class years 5782–5787), Tanya 31 (31 h), Rambam Hilchos Beis HaBechira 37 (3 h), farbrengens 8, Torah Or and Likkutei Torah 6, the rest 14.

**What happens if it is only unpinned.** It builds, no check fails and every new row is on a page, but three things are wrong:
- `/sefarim/hayom-yom/` is outlined by YouTube playlist, one per year, with 110 rows under "Not in any of these". Nobody looks for a Hayom Yom that way.
- `/more/` holds 48 rows in one group, 37 of them one course (Hilchos Beis HaBechira).
- 17 rows are stubs, which this site's `select` does not leave out.

**What changes.**
1. Drop the pin. Add the stub filter the other sites use (`chasidut_stub`, `ytchassidus_stub`, `chasidut_deleted`).
2. New door `/hayom-yom/` and `/hayom-yom/:month/` (13 months, 28 to 94 rows each): the month grid, then a heading per day with the class years under it. It is yomi's `site:daily` with `outline: ["month"]`, moved to `sites/_lib` so both sites use one module. Each month links the same month on `/yomi/hayom-yom/`. `/sefarim/` links here in place of the playlist outline. If Q1 is answered "link only", the door is one line that opens yomi.
3. `/more/`: a "Rambam: Hilchos Beis HaBechira" group from playlists `y-1k02l3hc` and `y-2otcmg4y`, named by id in `site.json`.
4. The 31 Tanya classes go to their chapters with no change. They are not in the curriculum's Tanya course, because no channel row has a `course` (G1); a rebuild adds them once the data has one.

**Fields:** `work`, `cal`, `class_date.taught_year`, `section`, `series_id`, `genre`, `flags`. **Data gaps:** G1 (39 of his rows).

**Acceptance:** 1,635 rows less the stubs; `/hayom-yom/` counts his Hayom Yom rows (798 less stubs) and its months cover every row with a day; `/more/` has a Beis HaBechira group; no `page/` folder; the home doors still add up to the total.

**Effort:** small, about 20 minutes of agent time.

## The channel's courses (2026-12-22): checked, no change

Data build `e4fa01167fe5ab9f`: 44 of his 877 channel rows now have a `course` (most of the others are daily Hayom Yom classes, which are no course).

- **Tanya, 30 rows** (5781–5783, playlist `y-3m3qwlgq`) are in the data's course with the Heichal Menachem ones, but not in the curriculum, which names series 736. They stop at chapter 37, so they do not continue it past chapter 49. As a course of their own they would have holes (no chapters 1, 3, 4, 7–10, 15–17 or 28–31), because the matching classes of that run are counted as the Heichal Menachem recordings. They stay in their chapters. If the owner wants the run shown, it is one more item in `params.curriculum`.
- The others are farbrengens (6), single maamarim that already sit in their maamar's group (6), and two classes on Hilchos Beis HaBechira, already in their group.
