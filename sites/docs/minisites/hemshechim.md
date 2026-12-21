# hemshechim — המשך תרס"ו והמשך תער"ב

Spec for the mini-site at `/hemshechim/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
Advanced learners working through the Rebbe Rashab's two great hemshechim, usually over years, usually with one teacher. A small audience, but each person listens for hundreds of hours.

## Purpose
A map of each hemshech, maamar by maamar, and a way to follow one teacher's course through it without losing the place.

## Data selection
`has(work,"work:hemshech_samach_vav") or has(work,"work:hemshech_ayin_beis")`, plus gurari's Samach-Vav.

| Slice | Filter | Count |
|---|---|---|
| Both | as above | **[V]** 1,269 rec / 1,079 h |
| Samach-Vav | `has(work,"work:hemshech_samach_vav")` | **[V]** 876 / 725 h; R' Yoel Kahn 243, R' Meilich Zwiebel 219, R' Zalman Gopin 178, R' Leibel Altein 119, R' Y.Y. Ofen 60, R' Shlomo Kaplan 41 (English); 9 series; 62 pieces; 199 rows carry a parsha |
| Ayin-Beis | `has(work,"work:hemshech_ayin_beis")` | **[V]** 393 / 354 h; R' Leima Wilhelm 231, R' Yoel Kahn 77, R' Y.Y. Ofen 77; 2 series; 26 pieces |
| gurari Samach-Vav | `u_work` contains `work:hemshech_samach_vav` | **[V]** 84 files: 66 English עיון classes, 9 Nyack Yiddish, and 9 yeshiva-Yiddish MP3 copies that `gurari/data/overrides.json` excludes (75 playable) |
| Sections | `section` | **[V]** none: the hemshechim have no section sids. Order comes from series order and from pieces |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/hemshechim/` | `home` | two doors; "continue"; the teachers |
| `/hemshechim/samach-vav/`, `/ayin-beis/` | `toc` | the hemshech as an ordered list of maamarim (pieces) with the teachers who reach each |
| `/hemshechim/<h>/m/<piece>/` | `piece` | one maamar of the hemshech across teachers |
| `/hemshechim/<h>/course/<ser_id>/` | `course` | one teacher's course, in order, with hours done and hours left |
| `/hemshechim/about/` | `prose` | what a hemshech is, for the curious |

About 110 static pages **[E]**.

## Distinctive features
- **The depth gauge.** Each course shows total hours (R' Gopin's Samach-Vav is 117 h in one series **[V]**) and a progress bar in hours, not items: honest about the commitment.
- **Where teachers are.** The maamar list marks how far each teacher's recordings reach, so a learner can choose one who finishes.
- **Resume is the home page.** A returning listener sees one large "continue: שיעור 47, 38:12" button before anything else.
- **[G]** The order of maamarim inside each hemshech is not in the data as sections; it must come from the piece years/parshiyos and series order, checked against the printed table of contents by the builder or the owner.

## Visual theme: a long expedition
Deep and steady. A dark teal hero like deep water, then a calm light page; a vertical route line runs down the maamar list with a marker at the learner's position. The reason: this is a multi-year course; the design's one job is to show how far you have come and to make returning feel like picking up a trail.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-cyan wa-light`, with `wa-dark` on the hero block. Pro alternative: Matter.
- **Fonts:** Hebrew headings Noto Serif Hebrew (600); body Alef (400, 700); Latin Source Serif 4 / Source Sans 3.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Noto Serif Hebrew", "Source Serif 4", serif;
  --wa-font-family-body: "Alef", "Source Sans 3", system-ui, sans-serif;
  --wa-font-size-scale: 1.03;
  --wa-border-radius-scale: 0.75;
  --wa-space-scale: 1.1;
  --ms-brand-key: #0f5c6e;
  --ms-route: #0f5c6e; --ms-route-done: #e3a53a;
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f3f7f8; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #e4edef; --wa-color-surface-border: #cbdade;
  --wa-color-text-normal: #10262c; --wa-color-text-quiet: #55707a; --wa-color-text-link: #0f5c6e;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #06222a; --wa-color-surface-raised: #0b3039;
  --wa-color-surface-lowered: #041920; --wa-color-surface-border: #174652;
  --wa-color-text-normal: #e4f1f4; --wa-color-text-quiet: #8fb0b9; --wa-color-text-link: #7fd0e0;
}
.route { border-inline-start: 3px solid var(--ms-route); }
.route .done { border-color: var(--ms-route-done); }
wa-progress-bar { --indicator-color: var(--ms-route-done); }
```

Layout personality: a narrow list with the route line on the start side; large hour counts; very little else.

## Data needs
Concept items 1 (with `order`), 4, 5, 7. Specific: an ordered piece list per hemshech (see the [G] above).

## Data gaps (pipeline d1-12 and d1-13)
What the site now reads, and what is still open (`sites/docs/integration-todo.md` "Data gaps from the speaker mini-sites"):
1. **Hemshech maamarim as sections** (gap 6, team 5). **Done**: every hemshech recording carries its maamar's section (`sec:hemshech_samach_vav:<maamar>`, `Subject.level` `maamar`, `Subject.ord` the order of `hemshechim.json`, `ord_method` `vocab`), the same maamar as its `hemshech.maamar` on every row (0 differ). The site keeps reading `hemshech.maamar` and `hemshechim.json`, which carry each maamar's occasion, year and "to check" flag; the sections make the same order a field the archive shares.
2. **Leima Wilhelm's Ayin-Beis is a series** (gap 4, team 4): series 30677 (`series_method` `hm_class`), 231 rows. Team 4 also made each of the other teachers' HM hemshech classes a series of its own (`hm_class`: 39 more, one maamar or a few each: R' Yoel Kahn 16, R' Zalman Gopin 10, R' Meilich Zwiebel 8, R' Leibel Altein 4, R' Shlomo Zarchi 1), which split a teacher's run through the hemshech into one course per class (R' Gopin's 117 h became ten courses; the site went to 150 pages, 114 with this fix). The site's course is the teacher's run, so `order.ts` `courseId` treats an `hm_class` series like the classes with no series: one course per teacher and source (`hm-<speaker>`), labelled as the series when all its rows are one (R' Leima Wilhelm's `hm-13` is exactly series 30677, "Yiddish"). Course URLs are unchanged (`/ayin-beis/course/hm-13/`, `/samach-vav/course/hm-40/`).
3. **Order inside a course** (gap 2, row 20). **Done**: `series_pos` sorts sections by `Subject.ord` (30677 opens with בשעה שהקדימו, its `start_section` too; R' Yoel Kahn's Samach-Vav 1006046 runs in hemshech order, not by parsha), so two rows of one series follow `series_pos` across maamarim; `order.ts` `sortRows` falls back to the maamar's place in `hemshechim.json` only between rows of different series (an `hm-<speaker>` course of several classes). Parts of one class are no longer split by the per-item primary class (row 19): R' Yoel Kahn's כי עמך מקור חיים plays 1–7 in one run.
4. **When a course was taught** (gap 1): a course whose rows are 80% or more dated says so beside its hours ("Taught 5776–5782", `class_date.taught_year`, stated dates only): R' Leima Wilhelm (213 of 231 rows, HM file names), R' Leibel Altein's HM classes (102 of 102, 5767–5768), his otzer series 1004423 (87 of 104). Most courses have no stated date.
5. **The printed order** of each hemshech is still the hand-made `unified/data/vocab/hemshechim.json` (draft, for owner review), now also `Subject.ord` of the maamar sections.

## Acceptance
- Both hemshech pages list their maamarim in an order the owner accepts.
- A course page's hours equal the series' hours in the data layer.
- After listening to part of a class and reloading, the home page offers to resume at that position.

## Layout (2026-12-10)
- Course pages: one closed group per maamar (runs of about 8 when over 12), hours in each summary, a link to every teacher on the maamar. Teacher tags on the route are inline chips.

## Replan 2026-12 (accepted 2026-12-17; built, see "Built 2026-12")

**Status: accepted 2026-12-17 and built 2026-12-18 (below). The text is the plan as written.** chasidut.net became a default mini-site source on 2026-12-18 ([chasidut-default.md](chasidut-default.md)). This site grows little (+7% rows), but none of the new rows is placed on a maamar, so the site is pinned to `"sources": ["hm", "otzer"]` until this plan is carried out. The owner's direction for a site that grows: keep what works, add what is new, or take a fresh look if the new data calls for it.

**Recommendation: keep the site, then extend it.** First the pipeline places chasidut.net's rows on the hemshech's maamarim, the same `hemshech` field and maamar section that HM, otzer and gurari rows already carry. Then the pin comes off, and the site takes the rows through the routes it already has. A fresh look is not warranted. The new rows are two more teacher courses through Samach-Vav, which is exactly the shape the site was built for: hemshech, then maamar, then course. They also bring something the hand-made maamar list lacks: R' Zalman Gopin's chasidut.net course names, in its titles, each winter maamar of 5666 between Lech Lecha and Vayishlach, with the printed page (§4). The site needs none of that until the list is fixed upstream.

Profile source: `sites/dist/data/v1/` build `43180c9fd2f002a9`, rows of `slices/work/hemshech_samach_vav.json` and `hemshech_ayin_beis.json`, filtered as the site's `select` does with chasidut added to its sources: `src` in hm, otzer, chasidut, gurari, mgourarie; `canonical`; not `teacher_duplicate` (scratch script, not committed).

### 1. Profile

**By source and hemshech** (rows / hours):

| | Samach-Vav | Ayin-Beis | All |
|---|---:|---:|---:|
| HM | 515 / 460.8 | 294 / 284.5 | 809 / 745.3 |
| otzer | 317 / 240.1 | 95 / 65.1 | 412 / 305.3 |
| gurari (mgourarie 0) | 75 / 65.1 | 0 | 75 / 65.1 |
| **chasidut (new)** | **92 / 87.5** | **0** | **92 / 87.5** |
| **all** | 999 / 853.5 (was 907 / 766) | 389 / 349.6 | **1,388 / 1,203** (was 1,296 / 1,116) |

**The 92 chasidut rows** (95 in the work, 3 of them non-canonical copies of otzer rows: c-4dh, c-4gg, c-9bk; the review queue's `hemshech_unplaced` 95 is all of them):

| Field | Value |
|---|---|
| speaker, series | R' Zalman Gopin, series `c-bygsd895` (85 rows, 81.5 h); R' Yoel Kahn, `c-7m87zpr2` (7 rows, 6.0 h). Both series are the subcategory "מאמרי חסידות / המשך תרסו" (`name_method` `site_category_subcategory`), with `lang` null and `series_no` null |
| work, genre | `work:hemshech_samach_vav` and `genre:maamar` on all 92 |
| `hemshech`, `section`, `piece_sid`, `year`, `pass`, `event` | **null or empty on all 92** |
| `parsha` | 21 rows (Behar 9, Kedoshim 6, Vayera 3, Emor 2, Lech Lecha 1), from the title's "פרשת …" |
| `class_date.taught_year` | 77 of 92 (Gopin 76 of 85, 5773–5780; Kahn 1 of 7). Gopin by year: 5773 1, 5774 12, 5775 10, 5776 1, 5777 3, 5778 15, 5779 24, 5780 11. Kahn's 6 undated rows say "שנת תשעג" in the title |
| `l` / `spoken_lang` | `yi` 90; null 2 (c-4de, c-515, both Gopin's) |
| duplicates | none found. Gopin's chasidut rows are a different run from his HM course `hm-40`: they reach different maamarim (HM 1–7, 12, 13; chasidut 1–5, 8–10, 13, 14, 17–19), and the HM duration offset (+2–5 s) gives 31 of 85, no more than the control windows (26–32) |

**The whole selection after the change.** Genre: `genre:maamar` on all 1,388. Language (`l`): Yiddish 1,060 (931 h), Hebrew 219 (otzer), English 107 (HM 41, gurari 66), null 2. Series: 65, of which 2 are chasidut. Pieces: 85 distinct `piece_sid` (none on chasidut rows). `parsha`: 583 rows. `section` (the maamar section): 1,221 of 1,388. The ones without are the 92 chasidut rows and the 75 gurari rows; gurari rows carry `hemshech` without a section. Dated (`taught_year`): 482 of 1,388 (HM 394, chasidut 77, otzer 11, gurari 0), 5759–5782. The most dated years are 5778–5780 (64, 66, 49), most of them Gopin's chasidut rows and R' Leima Wilhelm's HM course.

**Teachers on Samach-Vav** (rows / hours): R' Zalman Gopin 262 / 261 (was 177 / 180, now the first), R' Yoel Kahn 250 / 232, R' Leibel Altein 119 / 104, R' Meilich Zwiebel 176 / 91, gurari's teacher 75 / 65, then four smaller.

### 2. The current site against the new data

What happens if the pin is dropped and nothing else changes (the check that failed on 2026-12-18):

| Route | Today | With chasidut, unplaced | With chasidut, placed (§5) |
|---|---|---|---|
| `/` | 2 doors; top 6 courses per hemshech | counts right; Gopin's chasidut course (81.5 h) enters the top 6 at #4, though the "to maamar N" line reads 0 | right |
| `/samach-vav/` | 42 stops; reach table 20 courses | 92 rows under "Other classes" (1 → 93); 2 more reach rows, both "0 of 42" | 43–45 stops (§4); "Other" 4; 22 courses |
| `/samach-vav/m/:piece/` | 42 + other; largest יו"ט של ר"ה 116 rows | the "other" page 93 rows, one flat list | largest יו"ט של ר"ה 132, כי תבאו – ושבתה 75, החודש 59; other 4 |
| `/samach-vav/course/:id/` | 20 courses | `c-bygsd895` is 85 rows in one "Other classes" group, a flat list that **breaks R2** (weight 3,268) | 85 rows in 14 maamar groups, bucketed (more than 12 groups), 1 page; `c-7m87zpr2` 7 rows on 1 maamar |
| `/ayin-beis/…` | | unchanged (no chasidut rows) | unchanged |
| `/about/` | | | one line on the sources |

No list comes near 2 pages: the largest is `/ayin-beis/course/hm-13/` (231, two pages, unchanged), and on Samach-Vav `hm-8` (164). Without placement, 92 rows reach only "Other" (they do reach a page, but not their maamar). With it, 89 reach their maamar, and 3 topic classes rightly stay under "Other" (§5).

### 3. Kept, changed, new

- **Kept:** everything: the home page with resume first, the two route (toc) pages, the maamar pages grouped by course, the course pages with the depth gauge and the progress in hours, the theme, the about page. They read `hemshech` (via `order.ts` `placed`), `series_id`, `series_pos`, `class_date.taught_year`, and nothing a chasidut row cannot carry.
- **Changed, small:**
  1. `site.json`: drop `"sources"` and `sources_note` once §5 items 1–3 are in the data.
  2. A chasidut course's label. `order.ts` `courseLabel` falls back to `Series.label`, which for these two is the site's category path "מאמרי חסידות / המשך תרסו": the source's filing, not a course name. With §5 item 5 (`Series.lang` on chasidut series) it reads "Yiddish", as R' Leima Wilhelm's HM course does. The course page's gauge then adds "Taught 5773–5780" (`taughtHtml`; 76 of 85 dated = 89%, over its 80% bar).
  3. The maamar list gains 1–3 entries (§4, owner decision), so `/samach-vav/` shows 43–45 stops and the site gets 1–3 more maamar pages. Nothing in the site changes for that: it reads `hemshechim.json`.
- **New routes: none.** Two ideas were weighed and left out. (a) A "taught order" view of a course: Gopin taught Lech Lecha → Behar (5773–5778) and then Rosh Hashanah → Shemini Atzeres (5779–5780), so in hemshech order his course page opens with 5779. The site's model is the hemshech's order, and resume and progress work in any order, so the "Taught" line is enough. (b) An "other hemshechim" door: chasidut.net has R' Chaim Shalom Yehuda's Toras Shmuel Vehechrim (23), Hemshech 5695 (20), Vechacha (19), Ateres (2), the Sukkos maamarim of 5633 (5). These are one teacher's rows, with no `work` sid, no maamar list in the data, and no second voice, and the reb-chaim-shalom replan (§7 item 8) maps them into that site and the maamarim site. See the decisions.

**Pages:** 134 → about 138–140 (2 course pages, 1–3 maamar pages). Every list stays within one page of 200 except `/ayin-beis/course/hm-13/` (2, as today).

### 4. Routes after the change

| Route | Module | Rows (largest page) | Pages |
|---|---|---:|---:|
| `/` | `site:home` | 0 (2 doors: Samach-Vav 999 / 854 h, 43–45 maamarim, 9 teachers; Ayin-Beis 389 / 350 h, 43 maamarim; top 6 courses each: Samach-Vav adds Gopin's chasidut course at 81.5 h) | 1 |
| `/samach-vav/` | `site:toc` | 0 (43–45 stops with counts, teacher chips, the reach table of 22 courses in a closed group) | 1 |
| `/ayin-beis/` | `site:toc` | 0 (43 stops, 5 courses) | 1 |
| `/samach-vav/m/:piece/` | `site:maamar` | 132 (יו"ט של ר"ה, about 11 course groups, closed) | 43–45 + other |
| `/ayin-beis/m/:piece/` | `site:maamar` | 19 | 43 |
| `/samach-vav/course/:id/` | `site:course` | 164 (`hm-8`); `c-bygsd895` 85 in 14 groups | 22 |
| `/ayin-beis/course/:id/` | `site:course` | 231 (`hm-13`, 2 pages, unchanged) | 5 + 1 |
| `/about/` | `prose` | | 1 |

**Home doors:** unchanged, the two hemshechim, in that order, then the longest courses of each. Gopin's two Samach-Vav courses (HM 117 h, chasidut 82 h) both show. The "continue" block stays first.

R1 (about 3 screens, 2,400) on the heaviest new page: יו"ט של ר"ה is 132 rows in closed course groups, the same layout as today's 116 rows, which passes. Gopin's course page is 14 maamar groups bucketed into 2 closed runs. Check with `npm run check:consumable` and `find dist/mini/hemshechim -type d -name page` after the build.

### 5. Upstream data work

chasidut rows do not pass through unified's `recordings` stage. The data build reads them from `chasidut/data` `archive_ids` (data-layer.md "chasidut"), and it skips them in its "in a hemshech's work but not in hemshech_maamarim" warning (`build.ts`, `!x.c`). So the placement belongs in the chasidut pipeline. It should import unified's rule, as gurari does (`gurari/scripts/hemshech_maamarim.py` imports `unified/scripts/hemshech.py` `Placer`), so that one rule places every source. Each item records its method, is tested (`unified/scripts/hemshech.py` self-tests, `chasidut/scripts/test_archive_ids.py`), and is documented in `chasidut/docs/archive-ingest.md` and `chasidut/data/README.md`, per AGENTS.md "Data first".

| # | Field | What and how | Coverage (of 92 canonical; 95 with copies) | Needed for |
|---|---|---|---|---|
| 1 | **`hemshech_key`, `hemshech_maamar`, `hemshech_method`, `hemshech_matched`** on chasidut `archive_ids` rows; the data build carries them as `RecordingDetail.hemshech` (as for gurari) | `Placer.place(h, title, years=[], piece_sid=None, hm_titles=[])` on every item whose work is a hemshech's. Two changes to the shared rule, both in `hemshech.py`. (a) **`opening_of` learns chasidut.net's title prefix**: `ספר המאמרים תרסו` or `המשך תרסו` (no gershayim), then an optional `פרשת <parsha>` (one or two words before `דה` or `מאמר`), `מאמר`, and `דה` for `ד"ה`. (b) **Gershayim-blind matching**: compare with `"` and `'` removed from both the opening and the pattern, and read `יוט` as `יום טוב`. Year facets must stay empty: "שנת תשעט" in these titles is the class year, not the maamar's, so it must not feed the `opening_other_year` test. **No HM, otzer or gurari placement may change** (rerun unified and gurari, 0 rows differ) | With (a) and (b) only: 72 of 92. With 3 new `starts` patterns in `vocab/hemshechim.json` (`^ושבתה` on כי תבאו – ושבתה, 7 Kahn rows; `^וידבר` on וידבר… קדושים, 6; `^ויאמר וגו` on ויאמר ה' 5666, 1, its row has `parsha:lech_lecha`): 86. With a new maamar וישלח יעקב (decision 2): **89 (97%)**. The 3 left, `method` `none`, are topic classes ("שיעור בנושא מלכות…", "…היחס בין נשמות לתורה" ×2) and belong under "Other" | every page |
| 2 | **`section` `sec:hemshech_samach_vav:<maamar>`** on the same rows | The maamar's section, as every HM and otzer hemshech row has (`Subject.level` `maamar`, `Subject.ord`). A join from item 1, no new derivation | 89 | the archive's section pages, and item 3. The site itself reads `hemshech` |
| 3 | **`series_pos` in hemshech order** for chasidut series on a hemshech | chasidut series are in upload order (`archive_ids.py`: "members in upload order … the part number breaks no tie"), and the site sorts rows of one series by `series_pos`. On Gopin's course that puts יו"ט של ר"ה's parts in the order 1–4, 6, 7, 9–14, 16, 5, 8, 15. Rule for a series whose rows carry a section with `Subject.ord`: `series_pos` by (`Subject.ord`, `part_no`, `recorded_date` or `ceiling`, key), `Series.order` `section`, with an `order_method` that says so. That is the same order unified gives HM series (gap 2, row 20). "חלק אחרון" (c-ajo, `part_no` null) sorts last in its maamar | 85 + 7 | course pages, resume order |
| 4 | **`class_date.taught_year` from "שנת <year>"** in a chasidut title | Kahn's "…חלק א שנת תשעג" ×6 have no `taught_year`, and his 5778 row has one. If `archive_ids` has no `desc_title_year` rule, add one, so the date is a field | +6 (Kahn 7 of 7; site's chasidut rows 83 of 92) | the "Taught" line |
| 5 | **`Series.lang`** on chasidut series | The series' language from its rows' `spoken_lang` (majority, method recorded), as unified does for HM series. Both series: Yiddish | 2 series | course label |
| 6 | **`spoken_lang`** on c-4de and c-515 | `speaker_majority`, the rule chasidut already uses (reb-chaim-shalom profile); here Gopin's course is Yiddish | 2 | `l` on two rows |

**Assumed from the agent now carrying chasidut fields into the rows:** `class_date.taught_year`, `spoken_lang` / `l` and the farbrengen `event_key`. In this build `taught_year` and `spoken_lang` are already on these rows (77 and 90 of 92). Items 4 and 6 are the gaps that work does not cover. `event` does not apply (no farbrengens here). `pass` should **not** be used for this site: the `section_restart` rule would cut Gopin's one run in two at 5779, where he wrapped round to Rosh Hashanah. A course here is the chasidut series.

**Optional, small:** R' Chaim Shalom Yehuda's c-6s337cl ("המשך תרעב דה ואלה שמות ביאור על ענין יש מאין", filed under נושאים שונים / בריאת העולם) is a talk on an Ayin-Beis maamar with no hemshech `work`. Tag it `work:hemshech_ayin_beis` by hand in `archive_map.json` (the placement would then put it on ואלה שמות), or leave it. One row.

The same items unblock **gopin**, which is pinned for the same 85 rows (chasidut-default.md).

### 6. What the new rows say about the maamar list (for `unified/data/vocab/hemshechim.json`)

The list is a draft. Its largest open question is "everything between Lech Lecha and Beshalach". Gopin's chasidut.net titles name the maamarim of that winter in order, each with its parsha or the page of the printed hemshech:

| Taught (5773–5774) | Title says | In the list today |
|---|---|---|
| Lech Lecha | ויאמר וגו, page 86 | `vayomer-lech-lecha` (8) |
| Vayera | כי ידעתיו, parts 1–3, "and the start of the maamar ואברהם זקן" | inside `veavraham-zaken` (9) via its `^כי ידעתיו` pattern |
| (Chayei Sarah) | ואברהם זקן, parts 2, 5, 6 | `veavraham-zaken` (9), "may be two maamarim" |
| (Toldos) | ויתן לך תולדות, parts 1–8, numbered on their own | `veavraham-zaken` (9) |
| (Vayeitzei) | ויצא יעקב, parts 1–3 | `vayeitzei` (10) |
| (Vayishlach) | וישלח יעקב, pages 136–137, 3 classes | **missing** |
| Kedoshim | וידבר וכו, parts 5–10 | `vaydaber-kedoshim` (17): confirms its Hebrew opening, which had been taken from an English title |
| Behar–Bechukosai | כי תבאו אל הארץ, parts 1–10 | `ki-savo-ushavsa` (19): confirms the parsha |

That is a source fact (titles), and the vocabulary is hand-made, so these changes are the owner's to accept. Each would get a `basis` saying "chasidut.net titles, R' Zalman Gopin's series c-bygsd895".

### Decisions for the owner

1. **Keep and extend, not fresh.** Keep every route, add chasidut.net's rows once the pipeline places them (§5 items 1–3), then drop the pin. *Recommend: yes.*
2. **Add וישלח יעקב (Vayishlach 5666) to the Samach-Vav list**, after ויצא. It places 3 of Gopin's classes that otherwise go to "Other". *Recommend: yes, marked `uncertain` until checked against the printed table of contents.*
3. **Split `veavraham-zaken` into ואברהם זקן (Chayei Sarah) and ויתן לך (Toldos)**, and possibly a third, כי ידעתיו (Vayera). chasidut.net numbers their parts separately. *Recommend: split ויתן לך now (chasidut.net numbers its 8 parts on their own, and the list's own note already doubts the merge); leave כי ידעתיו inside ואברהם זקן with a "to check" note until the printed list is checked.*
4. **Gershayim-blind matching and the chasidut prefix in the shared rule** (`hemshech.py`), on condition that no HM, otzer or gurari placement moves. *Recommend: yes. One rule for every source, instead of a chasidut copy of it.*
5. **Order of a chasidut course: hemshech order, not the order he taught.** *Recommend: hemshech order, with "Taught 5773–5780" on the gauge. No new route.*
6. **Other hemshechim (Toras Shmuel, 5695, Vechacha, Ateres) on this site.** *Recommend: not now.* They are one teacher's rows, with no maamar list in the data. They go to reb-chaim-shalom and maamarim through that replan's §7 item 8. Revisit if a second teacher's classes on them appear.
7. **The one Ayin-Beis talk with no work (c-6s337cl).** *Recommend: tag it by hand in `archive_map.json`. Low priority.*

**Owner decision 2026-12-17:** all recommendations in "Replan 2026-12" above accepted as written.

## Built 2026-12

Built 2026-12-18 to the accepted replan, on data build `50fba61154c0e76f` (commit 7b3f57b: chasidut rows placed on the hemshech's maamarim by the shared rule, `series_pos` in hemshech order, `Series.lang`, the class year from "שנת …", and the וישלח יעקב / ויתן לך entries in `unified/data/vocab/hemshechim.json`).

**Selection.** The hm+otzer pin and its `sources_note` are gone: default sources (hm, otzer, chasidut) plus gurari and mgourarie, `work:hemshech_samach_vav` or `work:hemshech_ayin_beis`, not `teacher_duplicate`, not `chasidut_stub` / `chasidut_deleted` (no hemshech row carries either today; the filter keeps it so). **1,388 recordings / 1,203 h**, as the plan counted:

| | Samach-Vav | Ayin-Beis |
|---|---:|---:|
| HM | 515 / 460.8 h | 294 / 284.5 h |
| otzer | 317 / 240.1 h | 95 / 65.1 h |
| gurari | 75 / 65.1 h | 0 |
| chasidut | 92 / 87.5 h | 0 |
| all | 999 / 853 h | 389 / 350 h |

Placed on a maamar (`hemshech.maamar`): 1,384. Under "Other classes": 4 (R' Zalman Gopin's three topic classes, `hemshech` method `none`, and gurari's summary class), as the plan expected.

**Routes and pages** (118 pages; `find dist/mini/hemshechim -type d -name page` shows only `/ayin-beis/course/hm-13/page`, 2 pages, as before):

| Route | Built |
|---|---|
| `/` | unchanged: continue first, the two doors, the longest courses; Gopin's chasidut course (82 h) is among Samach-Vav's |
| `/samach-vav/` | **44 maamarim** (was 42: וישלח יעקב, "to check", and ויתן לך split from ואברהם זקן), 999 recordings, 853 h, 9 teachers; reach table 20 courses |
| `/ayin-beis/` | 43 maamarim, unchanged |
| `/samach-vav/m/:piece/` | 44 + other. New: `vayishlach` (3, Gopin), `vayiten-lecha` (14). Largest יו"ט של ר"ה, 132 rows in closed course groups (245 KB); ושבתה 75 |
| `/ayin-beis/m/:piece/` | 43, unchanged |
| `/samach-vav/course/:id/` | 20 (was 18): new `c-bygsd895` (R' Zalman Gopin, "Yiddish", 85 classes, 82 h, "Taught 5773–5780", 14 maamar groups in 2 closed runs plus Other) and `c-7m87zpr2` (R' Yoel Kahn, "Yiddish", 7 classes on ושבתה, "Taught 5773–5778") |
| `/ayin-beis/course/:id/` | 5, `hm-13` on 2 pages, unchanged |
| `/about/` | unchanged |

The broken link from ofen, `/ofen/hemshechim/samach-vav/` → `/hemshechim/samach-vav/m/vayishlach/`, now resolves (check:links 0 broken).

**Fields read.** As before: `hemshech` (maamar), `series_id`, `series_pos`, `Series.lang` (the chasidut courses' label "Yiddish", in place of the category path), `Series.series_method`, `class_date.taught_year` (the "Taught" line, 80% bar), `duration_s`, `speaker_id`, `flags`. Nothing is read from a title.

**Deviations and fixes.**
- **Course order is maamar first, then `series_pos`.** `order.ts` `sortRows` let `series_pos` outrank the maamar for two rows of one series. In Gopin's series the 3 וישלח rows have `series_pos` 85–87 (after the topic classes: data gap 1), so the comparator was cyclic and the sort scrambled other courses (R' Yoel Kahn's ושבתה opened with 5778's part ב). The maamar now comes first and `series_pos` orders rows inside a maamar; where the two agree (every other series) nothing moves.
- **Hours in course groups** are rounded to a tenth (they showed "48.736 hours").
- Samach-Vav has 20 course pages, not the plan's 22: the plan counted 20 before the change, but the pinned site built on this data has 18 (courses of one row get no page), so the two chasidut courses make 20. Pages 115 → 118 (the pinned site on this data → this build): the two courses and `vayishlach`, which had no rows before.
- ofen's `outbound.json` is rewritten: it now lists the hemshechim's `vayishlach` and `vayiten-lecha` pages and two new maamarim links that come from the same data build.

**Data gaps** (open; the site reads whatever the data gives):

| # | Field | Today | Effect |
|---|---|---|---|
| 1 | ~~`section` `sec:hemshech_samach_vav:vayishlach` (and its `Subject` with `ord`)~~ **Fixed 2026-12-18** (data commit 16110a6; the 3 rows are now places 52–54) | none: the 3 Samach-Vav וישלח rows (c-54d, c-54k, c-54w) have `hemshech.maamar` `vayishlach` but no section; only Ayin-Beis has a וישלח section | their `series_pos` is 85–87, last in Gopin's series; the site places them by `hemshech` |
| 2 | ~~`series_pos` across two runs in one chasidut series~~ **Fixed 2026-12-18** (16110a6: run, then part; 5773 א–ו, then 5778) | R' Yoel Kahn's `c-7m87zpr2` holds a 5773 run (parts א–ו) and a 5778 run (א, ב; its א a non-canonical copy), ordered by part then date, so 5778's ב falls between 5773's א and ב | the course plays the two years interleaved; a `pass` or a split series would separate them |
| 3 | the printed table of contents | `hemshechim.json` is still a hand-made draft; וישלח יעקב and כי ידעתיו carry "to check" | the order is shown as a draft |

### Follow-up 2026-12-18 (data commit 16110a6)

Built on `dist/data/v1` build `bfe5e39d7cbe5352`: 1,388 recordings / 1,203 h, 118 pages, unchanged.

- **Gopin's course** (`/samach-vav/course/c-bygsd895/`, 85 classes) runs in `series_pos` order 1–87 without a break: ... ויתן לך (43–48), ויצא יעקב (49–51), **וישלח יעקב (52–54)**, החודש הזה (55–64) …, his three topic classes last under "Other" (83, 86, 87). The series site's page for the same series (`/series/c/c-bygsd895/`) has וישלח יעקב at the same place.
- **R' Yoel Kahn's ושבתה** (`/samach-vav/course/c-7m87zpr2/`): 5773 parts א–ו, then 5778 part ב (its א is a tier-A copy, not shown).
- **Special handling removed.** There was no sid- or row-specific code; the one workaround was the reason `order.ts` `sortRows` puts the maamar before `series_pos` (a וישלח row with no section sorted last in its series and made the comparator cyclic). With every hemshech maamar a section and the runs ordered in `series_pos`, the two orders agree: the site built with `series_pos` first is byte-identical to the one with the maamar first. The maamar stays first only so the comparator is total whatever a series' positions say; the comment now says that, not the וישלח case.


## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 1,388 → 1,436 recordings, 1,203 → 1,238 h. The [V] counts above are from before. The 48 new rows are Samach-Vav classes (R' M. E. Gourarie 20, R' Gopin 11, R' Klyne 9).
