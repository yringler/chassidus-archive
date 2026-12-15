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
