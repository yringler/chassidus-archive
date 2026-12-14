# reb-leibel — ר' ליבל אלטיין

Spec for the mini-site at `/reb-leibel/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours): 825 canonical recordings, 596 h.

## Audience
Yiddish-speaking chassidim and bochurim who learn Chassidus "with Reb Leibel": a maamar or a kuntres of the Rebbe Rashab taken through from start to finish, and Tanya chapter by chapter. A smaller English audience for his Kuntres UMaayan course in English.

## Purpose
One teacher's curriculum shown as a curriculum. The archive's speaker page is a flat list of 825 rows, and the topic sites show a slice of him among other teachers. This site shows his courses in a learning order, how long each is, how far the listener has come, and what comes next, with the Rashab's works at the centre (330 rows / 266 h tagged `rebbe:rashab`). No other page presents his three kuntresim (UMaayan, HaAvoda, Etz HaChaim) and Samach-Vav as a set.

## Data selection
`speaker(9)`. Counts from `dist/data/v1` (build 6643e28c6a227950), canonical rows.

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
His HM classes are HM leaf categories, exposed as classes (`RecordingDetail.units[].uid` / `ord`, `units.json`); 546 of his 825 rows have no `series_id`, and his otzer "series" are work × language groupings, not courses. So the courses are a hand-ordered list in the `/courses/` route (`params.curriculum`, **draft, for owner review**), each a class uid or a series id, named by its work's subject label and the class's own `Unit.title`:

| # | Course | Field | Rows / h |
|---|---|---|---|
| 1 | Tanya, Likkutei Amarim | series 736 (`order: section`), coverage bar on `work:tanya/likkutei_amarim` | 80 / 73.5; chapters 1–49 of 53 |
| 2–3 | Kuntres UMaayan, Yiddish and English | units 30673, 600 | 22 / 21.4, 21 / 19.5 |
| 4 | Kuntres HaAvoda | unit 30667 | 28 / 25.9 |
| 5 | Kuntres Etz HaChaim | unit 30666 | 17 / 14.8 |
| 6–9 | Hemshech Samach-Vav, in hemshech order | units 30672 (maamarim 1–7), 30671 (22–25), 30669 (26–32, 41), 30668 (33–38) | 102 / 91.6 |
| 10–12 | Sefer HaMaamarim 5643 נר חנוכה, 5643 ר' ברכיה פתח – האומנם ישב, 5662 והר סיני – וירד ה' | units 30676, 30674, 30670 | 9 / 8.8, 9 / 9.2, 17 / 15.2 |

The planner's draft called Tanya series 736 a complete cycle; Likkutei Amarim has 53 chapters and the series ends at 49 (`Series.end_section`), so it carries no "complete" badge.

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
| `/sefarim/kuntres-umaayan/`, `/kuntres-haavoda/`, `/kuntres-etz-hachaim/` | `site:grouped` by `unit` | a group per class, parts in class order, linking the class's course page. A row in several classes (the English UMaayan rows sit in unit 600 and in a per-maamar unit) goes under the class that is a curriculum course |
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
To be fixed upstream (`unified/`), never in the site; the site designs around each today.

1. **Otzer half-part cuts are not clustered with their HM classes.** Sefer HaMaamarim has 88 otzer rows (45.8 h) beside 57 HM rows; for maamarim on both sources the hours are near equal (נר חנוכה: HM unit 30676, 9 parts / 8.8 h; otzer unit 1001727, 17 parts / 8.7 h), and Etz HaChaim otzer unit 1001944 (29 rows / 15.6 h) sits beside HM unit 30666 (17 / 14.8 h). Until they are clustered both are listed, with a note on those two pages, and his total (596 h) is high by an estimated 50 h. Courses use HM classes only, so no course lists a class twice.
2. **One maamar under two `piece_sid`s:** 5662 `piece:rashab:5662:וירד_ה` (HM, 8 rows) and `piece:rashab:5662:וירד_השם_על` (otzer, 15).
3. **Kuntres HaAvoda:** all 28 HM rows carry all 7 `sec:kuntres_haavoda:N`; each row needs its own chapter.
4. **Kuntres UMaayan:** `sec:kuntres_umaayan:N` means the maamar on the Yiddish rows and the perek on the English rows (43 rows); it needs separate maamar and perek levels.
5. **`piece_sid` is null** on all Etz HaChaim (46) and HaAvoda (32) rows; the 29 otzer Etz HaChaim rows have no `section`.
6. **The weekly shiur (HM class 29149, his 25 rows) has no `work`;** 14 carry Igeres HaTeshuva (9) or HaKodesh (5) sections, 11 nothing. They need `work:tanya/igeres_hateshuva` / `igeres_hakodesh`.
7. **The otzer parsha thoughts have no `genre`:** 37 parsha rows and 7 dated rows need `genre:ideas`, as their HM counterparts have.
8. **No field marks a course or the order of courses.** His HM classes with no `series_id` should become series (`name`, `start_section`, `series_ord`), so `/courses/` is not a hand list of uids.
9. **Recording dates exist only for farbrengens** (67 rows with `year`); the shiurim cannot be shown by year.
10. **Wrong part order in otzer unit 1001944** (Kuntres Etz HaChaim, 29 rows): `units[].ord` and `part_no` follow the title's string order, not the part number: חלק ט"ו and ט"ז get ord 10 and 11, חלק י' gets 12, so the class plays 1–9, 15, 16, 10, 11 … Needed: ord from the Hebrew part number in the otzer title (the otzer build), or from the otzer item order.
11. **A title with bidi control characters:** row 26703 (HM, class 29149) has the title `U+202E שיעור שבועי - תניא U+2069`; the control characters should be stripped in the build.

## Acceptance
- The selection is 825 canonical rows / 596 h, matching `speakers.json` `canonical` for speaker 9.
- Every course plays in class order (`units[].ord`; series 736 in section order, chapters 1–49).
- The Samach-Vav strip lights 22 of 42 maamarim; every maamar link lands on a page of the Hemshechim or Maamarim collection (`npm run check:links`: 0 broken).
- No list is paged; `check:pages`, `check:consumable` (no cell above the baseline) and `check:mini` pass.
