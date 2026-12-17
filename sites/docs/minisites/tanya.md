# tanya — תניא, פרק אחר פרק

Spec for the mini-site at `/tanya/`. Conventions (canonical recordings, filter notation, markers, theming rules): [../concept-minisites.md](../concept-minisites.md).

## Audience
People learning Tanya in order: a chavrusa that wants a shiur on the chapter it is up to, a yeshiva student comparing how different mashpi'im explain one chapter, an English speaker starting from chapter 1. The largest single audience in the archive **[E]**.

## Purpose
Open a chapter and see every class on it, grouped by teacher, in order. Pick one teacher and follow him through the whole sefer.

## Data selection
`has(work, "work:tanya") and not has(work, "work:tanya/daily")`, plus the Tanya rows of gurari and baras. The daily-portion recordings belong to `yomi`.

| Slice | Filter | Count |
|---|---|---|
| All Tanya (with daily) | `has(work,"work:tanya")` | **[V]** 5,242 rec / 3,102 h; 29 speakers; 119 series |
| This site (without daily) | above `and not has(work,"work:tanya/daily")` | **[V]** 3,755 rec / 2,705 h |
| Likkutei Amarim | `has(work,"work:tanya/likkutei_amarim")` | **[V]** 2,624 / 1,887 h; 25 speakers; all 53 chapters, between 2 and 119 recordings each, median 10 speakers per chapter; 30 rows carry no chapter |
| Shaar HaYichud VehaEmunah | `…/shaar_hayichud` | **[V]** 534 / 390 h |
| Igeres HaTeshuva | `…/igeres_hateshuva` | **[V]** 249 / 156 h |
| Igeres HaKodesh | `…/igeres_hakodesh` | **[V]** 297 / 245 h; 32 section sids |
| Kuntres Acharon | `…/kuntres_acharon` | **[V]** 34 / 21 h |
| English | `lang_en` in this site | **[V]** 411 / 287 h; every one of the 53 chapters has an English class |
| gurari | `u_work` contains `work:tanya` | **[V]** 278 files (203 Likkutei Amarim, 43 Shaar HaYichud, 28 Igeres HaTeshuva, 4 Igeres HaKodesh) |
| baras | same | **[V]** 139 files (134 Likkutei Amarim chapters 18–30, 5 Shaar HaYichud) |

**[V]** 263 gurari files are the same recordings as HM items (`gurari/data/crosswalk/hm/`). Where a gurari file has a tier-A crosswalk rid, show one row and play the R2 copy (normalized, on our host).

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/tanya/` | `home` | the five parts as doors; "continue from chapter N"; teachers strip |
| `/tanya/likkutei-amarim/` | `toc` | 53 chapters as a grid with recordings and speaker counts; front matter (דף השער, הקדמת המלקט) as a row above |
| `/tanya/likkutei-amarim/<n>/` | `site:section` | one chapter: teachers as collapsible groups, each with its parts in order; language chips; prev/next chapter; then the daily Tanya portions inside the chapter (below) |
| `/tanya/shaar-hayichud/`, `/igeres-hateshuva/`, `/igeres-hakodesh/`, `/kuntres-acharon/` and `/<n>/` under each | `site:toc`, `site:section` | same pattern per part |
| `/tanya/teachers/` | `people` | every teacher with hours and which parts he covers |
| `/tanya/teachers/<speaker_id>/` | `course` | his series as courses, with a chapter coverage bar (which of the 53 he taught). Over 400 classes (R' Yoel Kahn 1,165, R' Gurary 494): the framework outline, part of the sefer first (`/tanya/teachers/8/likkutei-amarim/`), then, for a part still over 400 (R' Kahn's Likkutei Amarim, 717), his series (`…/likkutei-amarim/s717/`), small series inline with series subheadings. Series (outline entries, subheadings and course groups) are in the order of their numbers (Series # 1, 2, 3 … 16), not by size |
| `/tanya/english/` | `shelf` | the English classes (524): outline by part of the sefer, Likkutei Amarim (461) then by teacher |
| `/tanya/about/` | `prose` | sources and credits |

About 230 static pages **[E]**.

## Distinctive features
- **Chapter coverage bars.** On a teacher's page, 53 ticks show which chapters he covers, so a learner can see who goes all the way through. R' Yoel Kahn's phone classes (HM series 717, 690, 664, 651) are flagged as complete cycles **[V]** (`unified/docs/findings.md`).
- **"My teacher" mode.** Choose a teacher once; every chapter page then opens on his classes and "next" follows his series.
- **Progress in the sefer.** A thin 53-step progress line in the header, filled from the local "heard" set.
- **Link to today's portion** in `yomi`.
- **Daily portions on a chapter page.** `site:section` (`sites/tanya/modules/section.ts`, the framework `section` plus one block) lists, under the chapter's classes, "Daily Tanya portions in this chapter": the Tanya Yomi portions that fall in it (`calendar/tanya-yomi.json` `by_sid`), as two closed groups, Regular year then Leap year, each with its count of classes; one entry per portion (`id="ty-<tyid>"`, the anchor the archive and home link to) in cycle order, headed by its day(s) linked to `/yomi/d/<MM-DD>/`, the part of this chapter it is (start / middle / end / whole) and the other chapter it spans, then its classes (`portion.r`). A note says they are parts of the chapter, filed under the daily learning and not counted in the chapter's classes; the hero and the chapter counts are unchanged (the daily rows stay out of the selection). A line under the page head links to the block. A build without `tanya-yomi.json` shows no block.

## Visual theme: a sefer on the shtender
Calm, bookish, serious. Parchment page, ink-blue type, a single gilt accent used only for the current chapter and the play button. Generous margins and a centred column like a printed page; chapter numbers in large Hebrew letters (א, ב … נג). The reason: this audience sits down to learn, often for an hour; the site should feel like opening the sefer, not like a media app.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-blue wa-light`. Pro alternative: Premium.
- **Fonts:** Hebrew headings and long text Frank Ruhl Libre (500, 700); UI and body Heebo (400, 500); Latin Literata for headings, Heebo's Latin for body.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Frank Ruhl Libre", "Literata", serif;
  --wa-font-family-longform: "Frank Ruhl Libre", "Literata", serif;
  --wa-font-family-body: "Heebo", system-ui, sans-serif;
  --wa-font-size-scale: 1.0625;
  --wa-font-weight-heading: 700;
  --wa-line-height-normal: 1.7;
  --wa-border-radius-scale: 0.5;
  --wa-space-scale: 1.1;
  /* brand key #1f3a5f, expanded to --wa-color-brand-95…05 by build/brand-scale.mjs */
  --ms-brand-key: #1f3a5f;
  --ms-accent: #b08d2f;            /* gilt: current chapter, play button */
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f7f2e7;   /* parchment */
  --wa-color-surface-raised: #fffdf7;
  --wa-color-surface-lowered: #efe7d6;
  --wa-color-surface-border: #d9cdb4;
  --wa-color-text-normal: #1d2433;
  --wa-color-text-quiet: #5d6475;
  --wa-color-text-link: #1f3a5f;
  --wa-shadow-s: 0 1px 0 #d9cdb4;
  --wa-shadow-m: 0 2px 10px rgb(60 45 20 / 0.10);
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #14181f;
  --wa-color-surface-raised: #1c222c;
  --wa-color-surface-lowered: #0f1217;
  --wa-color-surface-border: #2c3542;
  --wa-color-text-normal: #ece6d8;
  --wa-color-text-quiet: #a59f90;
  --wa-color-text-link: #9db8e0;
}
wa-card::part(base) { border-inline-start: 3px solid var(--ms-accent); }
ms-player::part(play) { background: var(--ms-accent); color: #1d2433; }
```

Layout personality: one centred column (max 44rem) on chapter pages; the chapter grid is 6 across on desktop, 3 on a phone; no hero image, a large chapter letter instead.

## Data needs
Items 1–4, 6 and 7 of the list in the concept doc. Specific: Likkutei Amarim section sids in numeric order with labels; the front-matter sids (`דף_השער`, `הקדמת_המלקט`, `בלאט_הקדמה`, `הקדמה_פרק`, `v1`) mapped to one "front matter" row **[G: `v1` needs a look]**; gurari/baras `perek` ranges expanded to chapters.

## Acceptance
- `/tanya/likkutei-amarim/` shows 53 chapters, none with zero recordings; the totals match the table above within the build's printed counts.
- Chapter 1 lists at least 10 teachers; an English chip narrows every chapter to at least one class.
- A gurari row with a tier-A HM crosswalk appears once and plays from `chassidus.torahlearningtools.com/gurari/`.
- Audio keeps playing while moving from chapter 3 to chapter 4.

## Replan 2026-12 (pending owner review)

**Status: a plan, pending owner review. No site code has changed.** chasidut.net became a default mini-site source on 2026-12-18 ([chasidut-default.md](chasidut-default.md)). With it this site grows from 4,108 rows / 2,926 h to **7,094 / 4,463 h** (+73% / +53%). It is pinned to `"sources": ["hm", "otzer"]` until this plan is built. The owner's direction (INGESTING.md §6): with large growth, replan; keep what works, add what is new, or take a fresh look where the new data calls for it.

**Recommendation: extend.** The new rows are the same kind of material the site was built for: classes on one chapter of one part of Tanya. 2,939 of the 2,986 new rows carry a chapter `section`. The parts → chapters → teachers structure still holds. What breaks is one teacher's weight. R' Chaim Shalom Deitsch brings 2,599 of the new rows (1,282 h). He taught the whole sefer once a year from 5770 to 5782 ([reb-chaim-shalom.md](reb-chaim-shalom.md) "How he taught"), so a chapter page would hold up to 13 of his yearly passes in one run, and he becomes the largest teacher on 116 of the 129 chapter pages. The fix is to group his rows by pass (the `pass` field is already in the data) on chapter pages and on his teacher page, and to add two small pages for rows that no page reaches today. A fresh look is not needed: the new rows add no axis the site lacks (no new works, genres, or need for a year view; see §1).

Profile source: the build's own `select` (`minisites/build/select.ts`) over `sites/dist/data/v1` build `3de3fc887b7f9f47`. The figures match those for build `43180c9fd2f002a9` in chasidut-default.md. "Before" is the pinned selection; "after" is the same `select` without `sources`, so the default `hm`, `otzer`, `chasidut` plus the `extra_sources` baras, gurari, mgourarie. Rows are canonical, the select's own rule. Scratch script, not committed.

### 1. Profile

**By source:**

| Source | Rows | Hours |
|---|---:|---:|
| HM | 2,514 | 1,836 |
| otzer | 1,310 | 920 |
| gurari | 144 | 85 |
| baras | 139 | 83 |
| mgourarie | 1 | 1 |
| **chasidut (new)** | **2,986** | **1,537** |
| all | 7,094 | 4,463 |

**By part of the sefer** (`work`), before → after:

| Part | Rows | Hours | Chapter sections | Largest chapter page, rows (before) | Median rows per chapter (before) |
|---|---|---|---:|---|---:|
| Likkutei Amarim | 2,870 → 4,334 | 2,032 → 2,826 | 59 (53 + front matter) | 149, ch. 37 (87); ch. 1 143 (119) | 78 |
| Igeres HaKodesh | 317 → 1,077 | 259 → 603 | 32 | 101, siman 25 (26) | 24.5 |
| Shaar HaYichud | 548 → 896 | 401 → 586 | 17 | **205**, ch. 7 (126) | 44 |
| Igeres HaTeshuva | 268 → 506 | 169 → 281 | 12 | 78, ch. 4 (41) | 32.5 |
| Kuntres Acharon | 34 → 207 | 21 → 122 | 9 | 110, ch. 4 (13; 105 of the 110 are his) | 10 |
| no part (`work:tanya` only) | 71 → 74 | 43 → 45 | | | |

Across all 129 chapter pages the median goes from 29 rows to 54. Pages over 100 rows go from 2 to 14. One page, Shaar HaYichud ch. 7 (205), goes past 200 rows and so onto 2 pages, which is allowed.

**By teacher** (36 named, was 33; new to the site: R' Shlomo Kaplan 7, R' Sholom Ber Levin 3, R' Nachman Yosef Twersky 1). New rows by teacher: R' Chaim Shalom 2,599 (1,282 h), **no speaker 186 (97 h)**, R' Yoel Kahn 80, R' Zalman Gopin 53, R' Mendel Wechter 20, R' Yosef Yitzchok Ofen 15, R' Noson Gurary 13, R' Leibel Altein 9, R' Shlomo Kaplan 7, others 4. After the change the largest teachers are R' Chaim Shalom 3,093 rows / 1,627 h (chasidut 2,599, otzer 313, HM 181) and R' Yoel Kahn 1,245 / 908 h. R' Gopin is next with 341 / 307 h.

**R' Chaim Shalom's passes** (`RecordingDetail.pass`: `key`, `year`, `pos`, `method`):

| Part | His rows | Passes | Years | Largest pass | Rows with no pass |
|---|---:|---:|---|---:|---:|
| Likkutei Amarim | 1,555 | 14 | 5769–5782 | 168 (5770) | 204 |
| Igeres HaKodesh | 806 | 12 | 5770–5781 | 100 | 64 |
| Shaar HaYichud | 297 | 12 | 5769–5781 | 27 | 71 |
| Igeres HaTeshuva | 246 | 11 | 5769–5779 | 24 | 32 |
| Kuntres Acharon | 188 | 10 | 5770–5779 | 20 | 24 |

2,697 of his 3,093 rows (87%) carry a pass. By method: `section_restart` 1,810, `section_restart_upload` 584, `from_chasidut_copy` 276 (otzer and HM twins), `date_in_pass` 27. The 396 rows without one are HM 181 (his Yiddish courses 716 and 722; no class date), chasidut 178 (mostly 2009 uploads; 37 have a `taught_year`) and otzer 37. On one chapter one pass holds 1–10 rows, with a median of 2. The most is 10, on Likkutei Amarim 37 in 5772 and Kuntres Acharon 4 in 5770, 5775 and 5778. Only R' Yoel Kahn's 26 rows have a pass besides his.

**By series:** 143 → 434. A chasidut.net "series" is one subcategory per teacher, which is usually one chapter, so a series holds one teacher's classes on one chapter across all the years. He has 135 series: 61 in Likkutei Amarim and 34 in Igeres HaKodesh.

**By genre:** none on 7,075 rows. There are 15 sichos, 12 rebbe_voice rows, 2 stories, 1 ideas row and 1 farbrengen. Genre gives no axis here.

**By year:** `class_date.taught_year` is on 2,634 of 7,094 rows. 2,290 of those are new rows. New rows by year: 5770 57, 5771 227, 5772 151, 5773 160, 5774 348, 5775 250, 5776 223, 5777 202, 5778 226, 5779 219, 5780 138, 5781 89, none 696. `year` (the text's year) is on 34 rows. Readers come to Tanya by chapter, not by year, so a year axis is not proposed. Year matters only inside his group, through `pass.year`.

**By language (`l`):** after the change, Hebrew 3,785, Yiddish 2,333, English 730, none 246. New rows: Hebrew 2,566, Yiddish 173, English 1, none **246** (148 h; every one has `spoken_lang` null). `/english/` gains one row.

**Playback:** 274 of the 2,986 new rows have `play`. The rest are waiting for their R2 copy, so they show a link to video.chasidut.net.

**Stubs:** 8 new rows are flagged `chasidut_stub` (under 2 minutes, 0 h).

### 2. The current site against the new data

| Route | With chasidut, as built | Verdict |
|---|---|---|
| `/` | The doors' counts update. In the teachers strip he comes first. There is no door to his yearly cycle, which is the most complete way to learn the whole sefer in order that the site will hold | **extend**: one door (§3) |
| `/<part>/` (`site:toc`) | Fits: 129 cells. But 180 rows carry a part and no chapter (Likkutei Amarim 111, Shaar HaYichud 35, Igeres HaTeshuva 17, Igeres HaKodesh 11, Kuntres Acharon 6). They reach a page only through their teacher's page | **extend**: a "not on one chapter" page per part |
| `/<part>/<n>/` (`site:section`) | Every page stays within 2 pages. His rows form one teacher group with up to 3 series subgroups: the chasidut subcategory (the chapter itself, all years in one run of up to 60 rows in class order), the otzer copy, and HM. Nothing shows which year a class belongs to. He is the largest group on 116 of 129 chapters, and with "my teacher", "next" follows a series that ends at the chapter | **change**: his group is subdivided by pass (§3) |
| `/teachers/` | 36 teachers | **keep** |
| `/teachers/58/` (`course`, by speaker) | 3,093 rows. Over 400, so the framework outline goes part → series. Likkutei Amarim (1,555) becomes 61 "courses" that are really chapters, and Igeres HaKodesh (806) becomes 34. That repeats the table of contents and hides the passes | **change**: outline part → pass |
| `/teachers/8/` | 1,245 (+80). The existing outline still fits: Likkutei Amarim 764 → his series | **keep** |
| `/english/` | 730 (+1) | **keep** |
| `/about/` | | **extend**: credit chasidut.net, describe the passes |
| missing | 31 rows reach no page: no chapter, no teacher and not English. 28 of them are new. 27 are chasidut Shaar HaYichud rows of about 12 minutes titled only "שער היחוד והאמונה". The other 74 rows with no part reach a page only through their teacher | **new**: `/general/` and the per-part pages above |

### 3. The site, extended

The axes stay the same: **part → chapter → teacher**, and **teacher → part → course**. One field is added inside a teacher: **pass** (a whole yearly run through a part). Every page stays within 2 pages of 200 rows and about 3 screens (2,400 px). On a chapter page the teacher groups stay closed, with the teacher table on top.

| Route | Module | What it shows | Rows (largest page) | Pages |
|---|---|---|---:|---:|
| `/` | `site:home` (extend) | the five part doors with counts (Likkutei Amarim 4,334; Igeres HaKodesh 1,077; Shaar HaYichud 896; Igeres HaTeshuva 506; Kuntres Acharon 207); "continue from chapter N"; **new door "The whole Tanya every year"**: R' Chaim Shalom's cycle, 5769–5782, 3,093 classes, linking `/teachers/58/`; today's portion (yomi); the English shelf; the teachers strip (10); a small link "On the Tanya as a whole" to `/general/` | 0 (shelf 6) | 1 |
| `/<part>/` | `site:toc` (extend) | the chapter grid as now, plus one cell "Not on one chapter (N)" when the part has such rows | 0 | 5 |
| `/<part>/other/` | `shelf` with teacher groups (new route) | the part's rows with no chapter `section`, grouped by teacher | 111 (Likkutei Amarim) | 5 |
| `/<part>/<n>/` | `site:section` (change) | as now, teachers as closed groups. **A teacher whose rows carry `pass` gets one group subdivided by pass year** in place of series subgroups, with the subheading "5772 (pass of …)". Inside a pass, rows go in `pass.pos` order. Rows with no pass come last, under their `taught_year` if they have one, else "year not known", keeping series subheadings for the HM and otzer courses. The group's summary reads "N classes, K yearly passes, 5770–5782". A line links his own site's page for the chapter (`/reb-chaim-shalom/sefarim/tanya/<part>/<n>/`, which also groups by year). The daily portions block is unchanged. | 205 (Shaar HaYichud 7, 2 pages); otherwise ≤ 149. His group ≤ 105 (Kuntres Acharon 4), and a pass subgroup ≤ 10 | 129 (+1 page 2) |
| `/teachers/` | `people` (keep) | 36 teachers, hours, parts | 0 | 1 |
| `/teachers/<id>/` | `course` (change for passes) | as now for every teacher. For a teacher whose rows mostly carry `pass` (only R' Chaim Shalom), the outline levels are **part → pass** (a new outline level `pass`, keyed by `pass.year`), not part → series. The top page is a grid of the 5 parts × years, each cell a count that links its pass page. The coverage bar stays, and each pass marks "whole part" when it covers every section of the part (a count of distinct `section` per `pass.key`). Rows with no pass go on a "no pass" page per part, with series subheadings | his top page 0; a part over 400 rows becomes an outline (Likkutei Amarim 1,555 → 14 passes ≤ 168 plus "no pass" 204; Igeres HaKodesh 806 → 12 ≤ 100 plus 64); a part under 400 is a leaf with pass subheadings (Shaar HaYichud 297, Igeres HaTeshuva 246, Kuntres Acharon 188: 2 pages at most) | about 40 for him; R' Kahn unchanged |
| `/english/` | `shelf` (keep) | outline by part, then teacher | 730 → outline; Likkutei Amarim ≤ 400 | as now |
| `/general/` | `shelf` with teacher groups (new) | rows with `work:tanya` and no part: HM talks on the Tanya as a whole (R' Gourarie 52, the Rebbe 10, R' Korf 4, …) | 74 | 1 |
| `/about/` | prose (extend) | sources including chasidut.net; what a pass is | | 1 |

That is about 280 pages, up from about 240. `find dist/mini/tanya -type d -name page` should show only Shaar HaYichud 7 and the outline leaves that are already paged.

"My teacher" mode: when the chosen teacher's rows carry `pass`, a chapter page opens on his latest complete pass that covers the chapter, and "next" follows `pass.key` in `pass.pos` order into the next chapter. For the others it keeps following `series_id`.

**Selection:** add `{"not": {"any": [{"has": ["flags", "chasidut_stub"]}, {"has": ["flags", "chasidut_deleted"]}]}}`. That is 8 rows, and it matches his own site and the counted totals. Then drop `sources` and `sources_note` from `site.json`.

### 4. Fields each page reads

| Page | Fields |
|---|---|
| home | `work` (door counts), `speakers.json` totals, `speaker_id`, `l` (English shelf), `calendar/tanya-yomi.json` |
| `/<part>/` | `work`, `section`, `Subject.ord` / `parent`, `speaker_id` (cell counts) |
| `/<part>/other/` | `work`, `section` absent under the part, `speaker_id`, `series_id`, `series_pos` / `part_no` |
| `/<part>/<n>/` | `section`, `speaker_id`, `series_id`, `series_pos`, `part_no`, **`pass.key` / `pass.year` / `pass.pos`**, `class_date.taught_year` (fallback year for rows with no pass), `l` (chips), `play` / `link`, `tanya_portion` and `tanya-yomi.json` (portions block) |
| `/teachers/`, `/teachers/<id>/` | `speaker_id`, `work`, `section` (coverage bar, whole-part marks), `series_id`, `series_pos`, **`pass.*`**, `class_date.taught_year` |
| `/english/` | `l`, `work`, `speaker_id` |
| `/general/` | `work` (only `work:tanya`), `speaker_id` |
| every list | `duration_s`, `play` / `link`, `canonical`, `flags` |

No page reads a title.

**Upstream data**, with coverage in this selection:

| # | Field | State | Coverage | Needed for |
|---|---|---|---|---|
| 1 | `pass` {`key`, `year`, `pos`, `method`} | **in the data** (chasidut archive_ids `pass_*`, carried to otzer/HM twins) | 2,723 rows; his 2,697 of 3,093 (87%). Missing on his HM Yiddish courses 716 and 722 (181 rows, no class date) and on 178 chasidut rows | chapter grouping, his teacher page, "my teacher" next |
| 2 | pass anomalies | for the pipeline | 2 rows whose pass key names another part (an Igeres HaKodesh row in `shaar_hayichud:58:5772`, a Shaar HaYichud row in `kuntres_acharon:58:5770`); 34 rows in split keys (`…:5770.2`) | correct pass groups |
| 3 | `class_date.taught_year` | **being carried into the rows now** by another agent; this plan assumes it | 2,634 of 7,094 today (new rows 2,290 of 2,986) | the year label for rows with no pass (40 of his rows would get one) |
| 4 | `spoken_lang` → `l` | **being carried now**; assumed | 246 new rows (148 h) have no `l` | language chips |
| 5 | farbrengen `event_key` | being carried now; **not used by this site** (1 farbrengen row) | | |
| 6 | speaker for 186 chasidut rows (97 h) | **missing**: 147 uploaded by the site's general account in the Tanya categories with no teacher list, 9 "רבנים שונים", 30 with no category | 0 | the "teacher not named" group shrinks; an attribution check (audio or the speaker judges) may put many of them with known teachers. Do not assume they are R' Chaim Shalom's: the same account uploads for at least 8 teachers |
| 7 | `section` for 180 rows with a part and no chapter | **missing**: gurari perek ranges (97, the existing gap in "Data needs"), chasidut 44 (27 of them short Shaar HaYichud rows with a bare title: check whether they are stubs or intros), HM 29, otzer 5, baras 5 | 0 | fewer rows on `/<part>/other/` |
| 8 | R2 copies of chasidut audio | pending (`audio_status`) | 274 of 2,986 new rows playable | the acceptance "audio keeps playing from chapter 3 to 4" holds only for playable rows |

A pass's "whole part" mark is a count of fields (distinct sections per `pass.key` against the part's sections). It needs no new field. If other sites want it, it could move upstream later as `pass_sections`.

### 5. Order of work

1. Build data with items 3 and 4 when they land. Item 1 is already in. Items 2, 6 and 7 go to the pipeline queue; they are not blocking.
2. Framework: a `pass` outline level (`outline.ts`). `section` groups a teacher's rows by pass when they carry one. `course` "my teacher" next follows `pass`.
3. Site: the home door, the `/<part>/other/` and `/general/` routes, the toc cell, the selection change, removal of the pin; then `about`.
4. Checks: build:mini; check:consumable with no cell over the baseline; `find dist/mini/tanya -type d -name page` shows no list past page 2; every new row's `data-id` appears in the built HTML (no unreached rows); `npm run outbound:mini`. Then update this doc's "Data selection" and "Pages" tables to the new counts.

### Decisions for the owner

1. **Extend, keep or fresh?** Recommendation: **extend**. The new rows are chapter classes like the old ones. Only one teacher's weight needs new structure (passes), plus two small pages for rows that no page reaches.
2. **His passes on a chapter page: list them all, grouped by pass year, or show one pass and link his site for the rest?** Recommendation: **list all, grouped by pass year, in a closed group, with a link to his site's chapter page**. The site's promise is every class on every chapter. A closed group costs one line, and the toc counts stay exact.
3. **Order of teachers on a chapter page.** He is the largest group on 116 of 129 chapters, so ordering by count puts him first almost everywhere. Recommendation: **keep the order by count** (from the data, consistent across chapters). His group stays closed, and "my teacher" lets a reader put any teacher first. The alternative is a fixed order across the site, for example by each teacher's total hours.
4. **His teacher page: build part → pass here, or hand off to his own site's Tanya cycle?** Recommendation: **build it here** (about 40 pages, counts that link to exactly their rows inside this site) and link his site's `/tanya/` cycle from the top.
5. **Rows with no audio yet** (2,712 new rows until the R2 copy): Recommendation: **show them with the source link**, as reb-chaim-shalom does, rather than wait for the copies.
6. **The 186 rows with no teacher**: Recommendation: **show them under "teacher not named"** and queue an attribution check. Do not guess.
7. **New `/general/` and per-part "not on one chapter" pages**: Recommendation: **yes**. They are the only way the 31 unreached rows, and the 254 rows with no chapter, get a place outside a teacher's page.

**Owner decision 2026-12-17:** all recommendations in "Replan 2026-12" above accepted as written.
