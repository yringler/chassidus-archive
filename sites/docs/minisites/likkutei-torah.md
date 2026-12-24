# likkutei-torah — תורה אור ולקוטי תורה

Spec for the mini-site at `/likkutei-torah/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
People who learn "the Chassidishe parsha": a maamar of Torah Or or Likkutei Torah each week. It overlaps `parsha`, but this audience follows the *sefer* (its own order, its own maamarim, its own favourite teachers) and wants every maamar of it, including Shir HaShirim, Megillas Esther and the yom tov sections.

## Purpose
The two sefarim as one table of contents, maamar by maamar, with every class on each.

## Data selection
`has(work,"work:torah_or") or has(work,"work:likkutei_torah")`, plus gurari's rows for the two works.

| Slice | Filter | Count |
|---|---|---|
| Both | as above | **[V]** 1,674 rec / 1,109 h; 42 speakers; 304 maamarim (pieces); 1,665 rows carry a piece; 52 parshiyos; 683 rows carry a calendar sid |
| Torah Or | `has(work,"work:torah_or")` | **[V]** 877 / 537 h; 146 pieces; R' Boruch Wilhelm 292, R' Ch. Sh. Deutsch 122, R' Yoel Kahn 77, R' Fishel Oster 74, R' Zalman Gopin 69 |
| Likkutei Torah | `has(work,"work:likkutei_torah")` | **[V]** 802 / 576 h; 160 pieces; R' Boruch Wilhelm 125, R' Fishel Oster 79, R' Y.Y. Ofen 76, R' Yoel Kahn 75, R' Ch. Sh. Deutsch 74 |
| Sections | `sec:torah_or:*`, `sec:likkutei_torah:*` | **[V]** 32 and 47 sids (chumash level and parsha level; `megillas_esther` 123 rows) |
| gurari | `u_work` | **[V]** 14 Torah Or, 9 Likkutei Torah |
| English | | **[V]** almost none (2 rows): the site is Hebrew/Yiddish |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/likkutei-torah/` | `home` | the two sefarim side by side as two "title pages"; each part's count opens that part in the sefer's table of contents (`/likkutei-torah/<sefer>/#part-<n>`, the block whose heading carries the same count); this week's maamarim |
| `/likkutei-torah/torah-or/`, `/likkutei-torah/lt/` | `toc` | sections in the sefer's order, each with its maamarim |
| `/likkutei-torah/<sefer>/<section>/` | `toc` | the maamarim of one parsha or section; under each, its teachers with their counts, each opening that teacher's group on the maamar page (`#t<id>`), not his whole run |
| `/likkutei-torah/<sefer>/<section>/<piece>/` | `piece` | one maamar: teachers and their parts |
| `/likkutei-torah/teachers/<speaker_id>/` | `site:teacher` | one teacher's run through the sefer in printed order, a heading per section (series subheadings when a section mixes his series). Over 400 classes (R' Wilhelm, 417): an outline by sefer, each count opening `/likkutei-torah/teachers/<id>/torah-or/` or `/lt/` (292 and 125) |

About 400 static pages **[E]**.

## Distinctive features
- **The sefer's order**, not the calendar's: Torah Or runs Bereishis–Shemos with Chanuka, Purim and Megillas Esther; Likkutei Torah runs Vayikra–Devarim with Shir HaShirim and the yamim tovim. **[G]** The section order must be supplied as a list; the sids do not encode it.
- **Coverage map.** The table of contents marks which maamarim have no class yet (the gaps are information for teachers and for the owner).
- **"This week in the sefer"** links from `parsha` and back.

## Visual theme: an old printed page
Sepia and letterpress. Cream paper, brown-black ink, the table of contents set in two justified columns like the printed sefer, with dotted leaders to the counts. Ornament is limited to one printer's rule. The reason: this audience knows the physical sefer intimately; echoing its page makes the site familiar and sets it apart from `parsha`'s magazine.

- **Web Awesome:** `wa-theme-shoelace wa-palette-shoelace wa-brand-yellow wa-light`. Pro alternative: Premium.
- **Fonts:** Hebrew and Latin headings and contents Tinos (400, 700); UI Heebo (400, 500).

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Tinos", serif;
  --wa-font-family-longform: "Tinos", serif;
  --wa-font-family-body: "Heebo", system-ui, sans-serif;
  --wa-font-size-scale: 1.04;
  --wa-border-radius-scale: 0.15;
  --wa-space-scale: 1;
  --ms-brand-key: #5a3a1e;
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f4ecd9; --wa-color-surface-raised: #faf4e6;
  --wa-color-surface-lowered: #eadfc6; --wa-color-surface-border: #cdbb96;
  --wa-color-text-normal: #2a1d10; --wa-color-text-quiet: #6f5d45; --wa-color-text-link: #5a3a1e;
  --wa-shadow-s: none; --wa-shadow-m: none;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #1b1611; --wa-color-surface-raised: #241d16;
  --wa-color-surface-lowered: #120f0b; --wa-color-surface-border: #3d3226;
  --wa-color-text-normal: #eee2c9; --wa-color-text-quiet: #a8997c; --wa-color-text-link: #d9b47a;
}
.toc { columns: 2; column-rule: 1px solid var(--wa-color-surface-border); font-family: var(--wa-font-family-longform); }
.toc li { display: flex; } .toc li::after { content: ""; flex: 1; border-block-end: 1px dotted currentColor; order: 1; }
```

Layout personality: two "pages" side by side on desktop like an open book; one column on a phone; counts at the line ends.

## Data needs
Concept items 1–3, 5, 7. Specific: an ordered section list per sefer (the [G] above) and each piece's section.

## Acceptance
- The two tables of contents follow the printed order.
- 304 maamar pages; a maamar with several teachers shows them grouped.
- A maamar with no recordings is not listed as a link (or is listed greyed, if the section list includes it).

## Layout (2026-12-10)
- Teacher pages: one closed group per section (over 12 sections: runs of about 8, the sections nested), with a link to every teacher on that section; a run of mostly one-class sections stays one plain list.
- Sefer tables of contents: one closed group per chumash.

## Replan 2026-12 (accepted 2026-12-17; built, see "Built 2026-12")

**Status: accepted by the owner on 2026-12-17 and built on 2026-12-18 ("Built 2026-12" below); the plan is kept as written.** chasidut.net became a default mini-site source on 2026-12-18 ([chasidut-default.md](chasidut-default.md)). With it this site grows from **1,731 rows / 1,165 h to 2,463 / 1,553 h** (+42% rows, +33% hours), so `site.json` is pinned to `"sources": ["hm", "otzer"]` until this replan is accepted and built. The owner's direction (INGESTING.md §6): with large growth, replan; keep what works, add what is new, or take a fresh look if the new data calls for it.

**Recommendation: extend.** The new rows are the same kind of material the site was built for: every one is `genre:maamar` on `work:torah_or` or `work:likkutei_torah`, and 705 of 732 already carry a parsha-level `section`. The sefer → part → section → maamar structure is right for them; a fresh look is not called for. But the site cannot simply take them: **none of the 732 rows carries a `piece_sid`**, so none would reach a maamar page (the site's core), and they would pile up as flat "Other classes on the parsha" lists that break R1. So: one upstream field (the maamar), small changes to three modules, then drop the pin.

Profile source: `sites/dist/data/v1/` build `43180c9fd2f002a9`, the site's own `select` run through `minisites/build/select.ts` with `sources` removed (the default `hm`, `otzer`, `chasidut`, plus `extra_sources` gurari and mgourarie), and the placement logic of `modules/sefer.ts` re-run in a scratch script (not committed). Rows are canonical, `teacher_duplicate` excluded, as the site selects them.

### 1. Profile

**By source**

| | Rows | Hours | Notes |
|---|---:|---:|---|
| HM | 882 | 696.5 | |
| otzer | 849 | 468.0 | |
| chasidut | 732 | 388.5 | 947 chasidut rows are on the two works; 215 are tier-A copies of HM or otzer rows and stay out (non-canonical). 23 of the 732 are tier-B probable duplicates, still counted |
| gurari, mgourarie | 0 | | gurari's 23 rows on the two works are all tier-A copies of HM rows (unchanged) |
| **all** | **2,463** | **1,553.0** | before: 1,731 / 1,164.5 |

**By work** (6 rows are on both): Torah Or 1,296 / 762.0 h (otzer 521, chasidut 406, HM 369); Likkutei Torah 1,173 / 796.9 h (HM 519, otzer 328, chasidut 326). No other work on any row.

**By genre:** `genre:maamar` 2,462, `genre:niggun` 1. No farbrengens, so chasidut's `event_key` does not touch this site.

**By teacher** (all rows; chasidut's share in brackets): R' Chaim Shalom Deitsch 423 / 235 h (227), R' Boruch Wilhelm 418 / 114 h (0), R' Mendel Wechter 386 / 158 h (364), R' Fishel Oster 181, R' Yoel Kahn 169 (18), R' Y. Y. Ofen 129, R' Leibel Altein 103 (2), R' Shlomo Kaplan 102 (25), R' Zalman Gopin 97 (11), R' Shloime Majesky 45, R' Lima Wilhelm 45 (29), then 34 more; no speaker 31 (all chasidut). Teachers: 42 → 44. Two teachers carry the growth: Wechter (22 → 386) and Deitsch (196 → 423).

**By section** (rows placed by the current code after the flip; "loose" = in the section but on no maamar):

| Section | Rows | Of them chasidut | Loose | Maamarim |
|---|---:|---:|---:|---:|
| TO Megillas Esther | 221 | 97 | 97 | 14 |
| TO Miketz (Chanuka) | 162 | 32 | 32 | 17 |
| LT Tzav (Pesach) | 162 | 31 | 31 | 15 |
| LT Re'eh (Elul) | 93 | 53 | 53 | 11 |
| TO Va'era | 81 | 18 | 18 | 6 |
| TO Yisro | 80 | 34 | 34 | 7 |
| TO Vayera | 75 | 26 | 26 | 3 |
| LT Emor | 68 | 10 | 10 | 6 |
| LT Bamidbar (Shavuos) | 65 | 20 | 20 | 11 |
| TO Bereishis | 47 | 31 | 31 | 5 |

Every section that had rows still has them; 61 of 62 sections have rows (Shoftim still none).

**Placement by the current code:** Torah Or: on a listed maamar 874, on a maamar the order file does not list 4, loose 392 (chasidut 384), no section 26 (chasidut 22). Likkutei Torah: listed 815, unlisted 9, loose 332 (chasidut 321), no section 17 (chasidut 5). **Every chasidut row is loose or sectionless.** 39 rows reach no page at all (chasidut 27, HM 12): the table of contents only counts a sefer's sectionless rows, and the teacher pages only take placed rows.

**By maamar:** 284 distinct `piece_sid` before and after; chasidut adds none. Largest today: TO ת"ר מצות נר חנוכה 65 rows (9 teachers), פתח אליהו 47; LT והניף ידו, ששת ימים (א) 37 each.

**Language** (`l`): Yiddish 1,068 / 838 h, Hebrew 962 / 501 h, **none 404 / 178 h (all chasidut)**, English 29. chasidut: none 404, Hebrew 225, Yiddish 103. The 404 are R' Wechter 364, no speaker 25, and 15 others; `chasidut/data/archive_ids` has `spoken_lang` null for them too (its `speaker_majority` rule did not cover Wechter), so carrying the column into the rows will not fill them.

**Year** (`class_date.taught_year`): 1,220 of 2,463 rows (50%). chasidut 625 of 732 (85%: 5777 223, 5778 147, 5776 77, 5780 52, 5775 33, 5774 29, 5779 24, then 5770–5781 under 16 each; none 107). HM 517 of 882, otzer 78 of 849. All sources: 5777 235, 5778 150, 5776 120, 5772 81, 5775 73, 5780 62, 5771 52, 5784 50 (others under 50 each; 33 distinct years, 5755–5787). A day (`recorded_date`) on 470.

**Series and courses:** chasidut's 732 rows sit in 173 series (one per teacher per chasidut subcategory, "תורה אור / בראשית"; median 2 rows, 19 with 11 or more). `pass` is set on 13 (R' Kaplan, `torah_or:59:5776`). No chasidut row is in a `units` class or a `course`; 610 carry `part_no` (`title_chelek`). HM and otzer: 1,730 rows in 679 courses.

**Playback:** 7 of the 732 have `play` (R2 copy up); all 732 have `link` (video.chasidut.net).

**How the two new teachers taught** (from `recorded_date` order, for this plan only): R' Wechter gave the Chassidishe parsha **weekly, following the calendar**, from Korach 5776 (June 2016) to Mishpatim 5778 (February 2018): Likkutei Torah in the Vayikra–Devarim weeks, Torah Or in the Bereishis–Shemos weeks, Megillas Esther in Adar, Shir HaShirim before Pesach. A two-year cycle through both sefarim, several parts per maamar. R' Deitsch's are **seasonal**: Torah Or on Chanuka (Miketz) and Purim (Megillas Esther) almost every year 5771–5780, Re'eh / Ani LeDodi in Elul, a few parsha runs (Teves–Shevat 5776, 5777).

### 2. Which routes overflow, and which rows go unreached

- **Section pages, "Other classes on the parsha".** With no maamar, the new rows are listed flat under the maamarim. Megillas Esther's list would be 97 rows (by the collections model: base 650 + 30 a compact row is about 3,600 before the maamarim, over R1 2,400 and R2 3,200); Re'eh 53 (about 2,600), Yisro 34, Miketz 32, Bereishis 31, Tzav 31 are at or near R1. The list has no subheadings, though it mixes several teachers' series.
- **Maamar pages** get nothing, so a maamar such as פתח אליהו would show 47 classes and leave out R' Wechter's 19 on it. The site's promise ("every class on each maamar") breaks.
- **Tables of contents:** the sections' "other classes" counts grow (Megillas Esther 97); the coverage map would still show maamarim as having no class that chasidut has classes on (for example TO Va'era לכן אמור לבני ישראל, 4 parts by one teacher).
- **Unreached:** 27 chasidut rows with no `section` (Chanuka maamarim מי כה אלקינו, רני ושמחי, כי אתה נרי, נר חנוכה 5780; LT אדם כי יקריב; a Shavuos special), plus the 12 HM rows that are already unreached.
- **Teacher pages:** R' Deitsch passes 400 (409 placed) and gets the existing sefer outline (Torah Or 263 on 2 pages, LT 146). R' Wechter (380 placed) stays one run over 2 pages. Both fit the rules as they are.
- **Week pages:** each grows with its section (largest: Purim week, Megillas Esther); fine once the section page is.

### 3. Plan: extend

**Upstream first** (the gate for dropping the pin): give chasidut's Torah Or and Likkutei Torah rows their maamar (`piece_sid`, item 1 in §4). A scratch match (not committed, for sizing only) of each title's ד"ה against the maamarim HM and otzer rows already use, in the same section: 647 of 732 titles name a ד"ה; 330 match one maamar, 72 several, 245 none (many of them maamarim no HM or otzer class has yet, which would be new pieces). 85 name no maamar ("תורה אור ויצא חלק א") and stay section rows. With a real join, loose lists should fall to about 30 rows in the largest section.

**Kept as they are:** the theme, the two title pages, the two tables of contents and their order file, section → maamar navigation, the teacher index, the teacher outline by sefer (over 400), week pages and the `today` link, the about page.

**Changed (site code, after the data):**

1. **Section page, loose classes:** over 24 rows, closed groups by teacher (with series subheadings inside a group when a teacher has two or more series there), with an index; under 24, the plain list. Reads `speaker_id`, `series_id`.
2. **Maamar page:** inside a teacher's group, a subheading per class when he gave the maamar more than once (series × `class_date.taught_year`: R' Deitsch's חייב איניש in 5773, 5774 and 5780); the year shown on the subheading. Reads `series_id`, `class_date.taught_year`, `part_no`.
3. **New maamarim:** pieces minted upstream for maamarim only chasidut has are added to `data/order.json` in their section (the build already places unlisted ones at the end of their section and warns).
4. **Teacher page:** a link to the teacher's own mini-site where the collection has one (R' Deitsch → `/reb-chaim-shalom/`, R' Wechter → `/wechter/` once it has its parsha door), from the registry's `speaker_pages`, not from names.
5. **Rows:** a language chip from `l` (`spoken_lang`) and the year from `class_date.taught_year` on every row list (framework `ctx.list` already shows them where set).
6. `site.json`: drop `sources` and `sources_note` (default sources), keep `extra_sources`.

**Proposed routes and their sizes** (after the upstream maamar join; "est." = from the scratch match):

| Route | Module | What | Rows / entries on the page |
|---|---|---|---|
| `/` | `site:home` | doors (below) | 2 title pages, 12 teachers, this week |
| `/torah-or/` | `site:toc` | 24 sections in their parts, a closed group per chumash | about 160 maamar entries, 1,296 rows counted |
| `/lt/` | `site:toc` | 38 sections in parts | about 175 maamar entries, 1,173 rows counted |
| `/<sefer>/<section>/` | `site:section` | 61 pages: maamarim, then loose classes grouped by teacher | largest Megillas Esther 221 rows behind about 16 maamar entries; loose est. 30 or fewer after the join (97 before it) |
| `/<sefer>/<section>/<maamar>/` | `site:maamar` | about 300 pages, grouped by teacher, class subheadings | largest est. 65 (נר חנוכה, פתח אליהו), one page each |
| `/teachers/` | `site:teacher` | 44 teachers with Torah Or / LT counts | 44 entries |
| `/teachers/<id>/` | `site:teacher` | one teacher's run in printed order, a closed group per section | Wilhelm 418 → outline (TO 293, 2 pages; LT 125); Deitsch 409 → outline (TO 263, 2 pages; LT 146); Wechter 380 (2 pages); Oster 177, Kahn 169, Ofen 128 (1 page) |
| `/teachers/<id>/torah-or/`, `/lt/` | `site:teacher` | as now, for teachers over 400 | at most 293 |
| `/week/<parsha>/` | `site:week` | this week's section in each sefer | at most one section's maamarim |
| `/about/` | `prose` | gains a line on chasidut.net and the weekly and seasonal courses | |

No list passes 2 pages; with the loose groups closed, the heaviest section page (Megillas Esther) should be under 3 screens. Check with `check:consumable` and `find dist/mini/likkutei-torah -type d -name page` after the build.

**Home doors (unchanged in kind):** the two title pages (Torah Or 1,296, Likkutei Torah 1,173, each part's count opening its block in the table of contents); "This week's maamarim"; continue listening; the 12 teachers with the most classes (now Deitsch, Wilhelm, Wechter, Oster, Kahn, Ofen, Altein, Kaplan, Gopin, …), "all" → `/teachers/`.

**Not added:** a year route. Half the rows have no year (otzer 9%), and a year here is a teacher's course, which the teacher pages already show. Nor a "courses" door: chasidut's series are one per teacher per parsha, not courses, and R' Wechter's two-year cycle is not a `pass` in the data (decision 3).

### 4. Fields each page reads, and what is missing upstream

| Page | Fields |
|---|---|
| tables of contents | `data/order.json` (site data, hand-made: section order, maamar per section; **[G]** the printed order of maamarim inside a section is still missing), `work`, `section`, `piece_sid`, `pieces.json` `label_he`, `duration_s` |
| section | the above, plus `speaker_id`, `series_id` (loose groups), the order file's `parsha` (link to `parsha`) |
| maamar | `piece_sid`, `speaker_id`, `series_id`, `units[].ord`, `part_no`, `class_date.taught_year`, `o` |
| teacher | `speaker_id`, the row's place from `sefer.ts`, `series_id`, the registry's `speaker_pages` |
| week | the order file's `parsha`, `calendar/luach.json` |
| rows (all pages) | `title`, `speaker_id`, `duration_s`, `l`, `class_date.taught_year`, `play`, `link`, `alts` |

**Missing or incomplete upstream** (fix in the pipeline, `chasidut/scripts/archive_rules.py` and `archive_map.json`, or unified `pieces.py`; none in the site):

| # | Field | Coverage now (chasidut rows of this site) | What would fill it |
|---|---|---|---|
| 1 | `piece_sid` (the maamar) | **0 of 732** (HM/otzer: 1,712 of 1,731) | the subcategory name where it names a maamar ("מגילת אסתר דה חייב אינש", "ענין חנוכה", "אני לדודי"), else the title's ד"ה, joined to the existing maamarim by `pieces.py`'s joins, minting a piece where none exists; a new `piece_method` (e.g. `chasidut_subcategory`, `chasidut_title`) and a doc with counts. Estimate above. **The gate.** |
| 2 | `section` | 705 of 732; 27 with none (Chanuka maamarim, LT אדם כי יקריב, a Shavuos special) | `archive_map.json` for the subcategories (Chanuka → the section the order file uses for Chanuka), `item_map` for the rest |
| 3 | `section` misfiled | 5 Ki Teitzei classes of R' Wechter's are in subcategory "ליקוטי תורה / ראה" (`c-21onyeo1`) and tagged Re'eh | `item_map` |
| 4 | `spoken_lang` / `l` | 328 of 732 (404 none: Wechter 364) | **another agent is carrying `spoken_lang` into the rows now; assumed to exist.** But `chasidut/data` itself is null for these 404, so a rule is also needed (Wechter's language from his other rows, or a hand decision) |
| 5 | `class_date.taught_year` | already in this build on 625 of 732 (85%); site-wide 1,220 of 2,463 | **another agent is carrying `taught_year` into the rows now; assumed to exist.** Enough for the maamar page's class subheadings |
| 6 | `units` (parts of one class) | 0 of 732; 610 have `part_no` | a unit per teacher × series × maamar, so a teacher's 10 parts on חייב איניש count as one class; without it the maamar page orders by series and `part_no`, which works |
| 7 | `pass` | 13 of 732 | optional: a "weekly parsha" pass across both works for R' Wechter 5776–5778 (decision 3) |
| 8 | `event_key` | not applicable (no farbrengens on this site) | **another agent is carrying it**; nothing here reads it |
| 9 | printed order of maamarim in a section | `order.json` is alphabetical | the owner, or a source for the printed order (unchanged from the spec) |

Playback is a separate gap: 725 of the 732 have no R2 copy yet and link to video.chasidut.net until they do.

### 5. Decisions for the owner

1. **Extend, not fresh.** Keep the sefer structure; take chasidut's rows once they carry their maamar. *Recommended.*
2. **Gate the flip on the maamar join** (item 1): keep the `hm`/`otzer` pin until chasidut rows have `piece_sid`, rather than taking them now as loose section rows. *Recommended: wait for the join; it is one pipeline step and fixes the maamar pages for every site (parsha, wechter, maamarim) too.*
3. **R' Wechter's two-year weekly cycle:** record it upstream as a `pass` (and show his run "in the order taught") or leave his run in printed order. *Recommended: printed order now; the pass is a later data improvement.*
4. **No year route.** *Recommended:* years shown on rows and maamar subheadings only, while half the rows are undated.
5. **Link teachers to their own sites** (Deitsch, Wechter) from the teacher pages. *Recommended,* and in return the wechter replan links its parsha door here rather than duplicating Torah Or and Likkutei Torah.
6. **Language for R' Wechter's 364 rows** (none today): a hand decision or a rule from his other rows. *Recommended: decide by listening to a sample, then `override`.*

**Owner decision 2026-12-17:** all recommendations in "Replan 2026-12" above accepted as written.

**Owner, 2026-12-17:** R' Wechter's 364 chasidut.net Torah Or / Likkutei Torah classes belong on this site. Build order: once the pipeline gives chasidut rows `piece_sid`, unpin and build this site, then switch wechter's Torah Or / Likkutei Torah pages to hand off here (likkutei-torah decision 5).

## Built 2026-12

Built 2026-12-18 against the data build current that day (`sites/dist/data/v1` build `50fba61154c0e76f`, after commit 7b3f57b: `piece_sid` on chasidut.net Torah Or and Likkutei Torah rows, the new pieces, the Ki Teitzei section fixes, series language). Site files: `sites/minisites/sites/likkutei-torah/`.

**Selection.** `site.json` drops the `hm`/`otzer` pin and its `sources_note` (decision 2: `piece_sid` now exists), keeps `extra_sources` gurari and mgourarie and the `teacher_duplicate` rule, and leaves out `chasidut_stub` and `chasidut_deleted` rows. **2,464 rows / 1,553 h** (HM 882, otzer 849, chasidut 733; gurari and mgourarie add none, all tier-A copies). Torah Or 1,296 / 762 h, Likkutei Torah 1,174 / 797 h. 45 teachers; R' Deitsch 423, R' Boruch Wilhelm 418, R' Wechter 387 (365 from chasidut.net: the 364 the owner placed here, and one more). **481 pages** (61 section pages, 309 maamar pages, 44 teacher pages and their sefer pages, 53 week pages, 2 `more/` pages).

**Every row reaches a page of the sefer** (checked on the built HTML, a `data-id` per row): 2,464 of 2,464 are on a maamar page, a section page or a sefer's `more/` page; none is reached only through a teacher or week page. Placement: Torah Or 1,239 on a maamar, 47 loose on a section, 10 on `/torah-or/more/`; Likkutei Torah 1,105, 56, 13 on `/lt/more/` (6 rows carry both works and are counted in each).

### Routes as built

| Route | Module | What | Largest |
|---|---|---|---|
| `/` | `site:home` | unchanged: two title pages (Torah Or 1,296, Likkutei Torah 1,174), this week, continue, the 12 teachers with most classes | |
| `/torah-or/`, `/lt/` | `site:toc` | unchanged; the line "N recordings … not tied to a parsha or maamar" now links the sefer's `more/` page | 138 and 171 maamarim with classes |
| `/torah-or/more/`, `/lt/more/` | `site:section` with `more: true` (new) | the sefer's rows with no section and no placed maamar, saying why they are there | 10 and 13 |
| `/<sefer>/<section>/` | `site:section` | maamarim with their teachers; then loose classes: a plain list up to 24 rows, over 24 a closed group per teacher with series subheadings (decision; none passes 24 today: Tzav 20 is the most) | Megillas Esther 217 rows in 17 maamarim + 5 loose; Tzav 162 (20 loose) |
| `/<sefer>/<section>/<maamar>/` | `site:maamar` | grouped by teacher; inside a group, a subheading per class (`series_id` × `class_date.taught_year`, the year on it) when he gave it more than once | ת"ר מצות נר חנוכה 66, פתח אליהו 65, חייב אינש לבסומי 47 (Deitsch: 5772, 5773, 5774, 5776, 5778, 5780 and undated) |
| `/teachers/`, `/teachers/<id>/` | `site:teacher` | printed order (R' Wechter's weekly cycle too: decision 3); over 400: outline by sefer (Deitsch, Wilhelm); a link to the teacher's own site | Wechter 387 on 2 pages; Deitsch Torah Or 263 on 2 pages |
| `/week/<parsha>/`, `/about/` | | unchanged; the about page names chasidut.net, R' Wechter's weekly course and R' Deitsch's seasonal classes | |

No year route (decision 4). `find dist/mini/likkutei-torah -type d -name page`: `teachers/82`, `teachers/58/torah-or`, `teachers/1587/torah-or` (two pages each, each with its `[data-paged-why]` note).

**Sizes** (`check:consumable` weight; R1 2,400): Megillas Esther 1,799, Re'eh 1,560, Tzav 2,178 (the heaviest page of the site), Miketz 1,774; all one page. Megillas Esther is about 1,750 px tall at 1280×900 (two screens).

### Deviations from the plan

1. **Teachers' own sites from site.json, not the registry.** The registry's `speaker_pages` is written after every site is built, so a site cannot read it while it builds. `ownSite` in `modules/sefer.ts` reads the other sites' `site.json` instead: a `voices` site whose `select` names one speaker (`{"speaker": id}`, at the top or in `all`). That gives R' Deitsch → `/reb-chaim-shalom/` and R' Wechter → `/wechter/` as decided, and also the ten other teachers who have a site (Wilhelm, Jacobson, Ofen, Gopin, Kaplan, Oster, Zwiebel, Kahn, Farkash, Altein).
2. **48 maamarim added to `data/order.json`** (plan item 3): 32 minted upstream for chasidut.net rows (`piece_method` `dibur_title_new`) and 16 HM / otzer pieces the draft did not list, each in the section its recordings carry, at its alphabetical place. Its `how` notes say so.
3. **Two-pass placement** in `sefer.ts`: a row with a maamar but no section now finds its maamar when another row placed it, whatever their order. What is left (no section, and a maamar no sectioned row carries, or none) goes to the new `/<sefer>/more/` pages instead of a count with no link (19 rows: HM 12, chasidut 7; plan §2 counted 39 unreached before the join).
4. **A teacher's section with three or more series and over 24 rows** shows the series as closed groups, not open subheadings (R' Deitsch's Megillas Esther, one chasidut.net series a year: page 2 of `/teachers/58/torah-or/` was 3,222 by `check:consumable` with them open).
5. The per-maamar teacher list on a section page (`ul.lt-sp`, a wrapping flex row) also carries `lt-chips`, so the consumable check counts it as the inline row it is (Megillas Esther 2,435 → 1,799).
6. The year on rows: loose lists show `class_date.taught_year` as the row label; on maamar pages it is on the class subheadings. The language chip comes from the framework row (`l`) as before.

### Data gaps (missing fields, recorded, not worked around)

| Field | Coverage here | Effect |
|---|---|---|
| `l` / `spoken_lang` | 405 rows none (R' Wechter's chasidut.net rows and others), decision 6 still open | no language chip on them |
| `section` | 19 rows with no section and no placed maamar (HM 12: generic "שיעור שבועי" titles, some with a maamar that has no section, e.g. `לבאר_ענין_יוהכ`, `ציון_בשפט_תפדה`; chasidut 7: the Chanukah 5780 parts, a Shavuos special, a Kedushas Levi class) | on `/torah-or/more/`, `/lt/more/` |
| ~~one maamar, two sids~~ | **Fixed 2026-12-18** (data commits 16110a6, 41e869b): the duplicates are merged into the unified pieces and gone from `order.json` ("Follow-up 2026-12-18"); `שוש_אשיש_2` (Tazria) stays a piece of its own upstream | |
| `Piece.section`, `Piece.ord` | set on HM / otzer pieces, not on the 32 new ones | the order file places them by their rows |
| printed order inside a section | unchanged | alphabetical draft |
| `class_date.taught_year` | 1,221 of 2,464 | "year not given" subheadings on maamar pages |
| `units` on chasidut rows | none | a class is series × year, not a unit |

### Wechter hand-off

R' Wechter's site now hands off its Torah Or and Likkutei Torah pages to this one (wechter.md, "Hand-off to likkutei-torah"). Of his 387 rows here, 327 are still on a page of his own site's taxonomy (`/parsha/:n/` 320, `/courses/` 7); the other 60 (Megillas Esther, Rosh Hashanah, Shir HaShirim and other rows with no `parsha`) are there only on its year, language and calendar pages, and reach a page of their sefer here through an explicit link: his `/torah-or/` or `/likkutei-torah/` → this site's section page → the maamar page (his group, `#t82`).

### Checks (2026-12-18)

`npm run build:mini -- --site likkutei-torah,wechter`; `npm run typecheck`; `npx vitest run minisites` (115 tests; 1 fails in `build/test/select.test.ts`, the `pass` operator another builder is adding, not these sites); `test:checks` (22 pass); `check:consumable` (no failure in `mini/likkutei-torah` or `mini/wechter`; the one cell above baseline is `mini/series`, another builder's); `check:pages` (0 lists over 2 pages); `check:links` (0 broken); `check:mini -- --no-shots` (all pass); `outbound:mini --site likkutei-torah` and `--site wechter` (`test/outbound.json` rewritten). Screenshots (1280×900 at 2×, not committed): the Megillas Esther section, the חייב אינש לבסומי maamar with R' Deitsch's classes by year, wechter's `/torah-or/` hand-off.

### Follow-up 2026-12-18 (data commits 16110a6 and 41e869b)

Built on `dist/data/v1` build `bfe5e39d7cbe5352`: **2,447 rows / 1,537 h, 467 pages** (the data now has 17 fewer canonical rows on the two works than on 7b3f57b: copies, stubs and deleted pages it marks since).

**`data/order.json`.** Every sid it lists is now a piece in `pieces.json`; 52 that are not were removed (its last `how` note lists them):
- 11 minted duplicates the chasidut pipeline merged into unified pieces: `ציון_במשפט_תפד`, `ציון_במשפט_תפדה_2` (→ `ציון_במשפט_תפדה`, Devarim), `ויעש_משה_נחש_2` (→ `ויעש_משה_נחש`), `למען_תהי_תורת`, `למען_תהי_תורה` (→ Torah Or `למען_תהיה_תורת`), `אתם_נצבים_היום` (→ `אתם_נצבים`), `כי_ביום_הזה_2` (→ `כי_ביום_הזה`, Acharei), `ונקדשתי_בתוך_בני_2` (→ Emor's `ונקדשתי_בתוך_בני`), `קול_דודי_2` (→ Shir HaShirim's `קול_דודי`), `שוש_אשיש_3` (→ Nitzavim's `שוש_אשיש`), and `כי_תצא_מלחמה`, a typo for `כי_תצא_למלחמה` (owner; 41e869b). The 12th removed upstream, `כי_המצווה_הזאת`, was never listed.
- 41 that came into the draft from older data: 39 are `alias_sids` of a unified piece the file already lists (`מי_כה_אלקינו` of `מי_כה`, `ונקדשתי` of `ונקדשתי_בתוך_בני`, `תר_מצוות_נר` of `תר_מצות_נר` …), and two (LT `להבין_הטעם`, `שיר_השירים`) are in no data. They had no rows, so they were never shown.

**The merged rows are on the unified maamar's page** (checked on the built HTML by `data-id`): 39 rows, each on exactly one maamar page: `/lt/emor/` ונקדשתי בתוך בני (13), `/lt/shir-hashirim/` קול דודי (9), `/lt/devarim/` ציון במשפט תפדה (5), `/lt/nitzavim/` שוש אשיש (3) and אתם נצבים (2), `/torah-or/bo/` למען תהיה תורת (2), `/lt/ki-seitzei/` כי תצא למלחמה (3, now 6 recordings), `/lt/acharei/` כי ביום הזה (1), `/lt/chukas/` ויעש משה נחש (1). The other 6 rows of the merged pieces are tier-A copies of HM or otzer rows and stay out, as every copy does. The build logs no "maamarim not in data/order.json". No code changed for this.

Data gap left: Likkutei Torah `שוש_אשיש_2` (Tazria) and unified's misspelt `ציון_בשפט_תפדה` (1 HM row, on `/lt/more/`), as `../../../chasidut/docs/archive-ingest.md` lists them.

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 2,447 → 2,708 recordings, 1,537 → 1,791 h. The [V] counts above are from before. The new rows are 157 Torah Or and 104 Likkutei Torah maamarim, each on a page of its sefer.

<a id="follow-along"></a>
## Follow along with the text of Torah Or (2026-12-24)

The owner asked for it on 2026-12-24. `/torah-or/text/<parsha>/<n>/` (`site:text`, `modules/text.ts`) shows one maamar or biur, and marks the place while a class that reads from it plays. It is the page of the Tanya site ([tanya.md](tanya.md#follow-along)) with this site's look; the text and the places come from the texts' Worker, because the text may not be in this repository.

- **132 of the 153 maamarim and biurim have a page:** those that a class with a sure place reads from and whose playing file is the one that was timed. `/torah-or/text/` (`site:texts`) lists all 153 by parsha in the printed order, the other 21 in grey.
- **One page for each entry of the printed sefer**, not for each maamar page of this site: the biurim and most supplements have no piece in the archive, and some maamarim have two. A text page links to its maamar's page when there is one; a maamar's page links back through `aids.json`.
- **Ways in:** the menu, the page of the sefer and of each parsha, a maamar's page, "Follow in the text" on every row that has it, the player on every collection and in explore, the archive's pages of the maamar and of the class, and `/study-aids/`.
- The text has no vowel points, so the page has no button for them.

**Likkutei Torah** has the same pages since the same day, at `/lt/text/`: 184 of its 278 sections have a class ([texts/docs/follow-likkutei-torah.md](../../../texts/docs/follow-likkutei-torah.md)). The menu's link goes to Torah Or's list, and each list links to the other.

**To add another sefer:** its line in `BOOKS` (`packages/data/src/follow.ts`) and in `served` (`config/follow.json`), its work in `WITH_TEXT` (`apps/explore/src/lib/class-aids.ts`), and two routes with its `book`.
