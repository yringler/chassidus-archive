# farbrengen — התוועדויות חסידים

Spec for the mini-site at `/farbrengen/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
Chassidim who want to hear a farbrengen: before a Chassidic date, on a long drive, or because they miss a particular mashpia. Mostly Yiddish and Hebrew listeners.

## Purpose
The farbrengens of mashpi'im and elder chassidim, by occasion and by who is speaking, long-form and unhurried.

## Data selection
`has(genre, "genre:farbrengen") and not speaker(87)`. (The Rebbe's farbrengens are `kol-rabbeinu`.)

| Slice | Filter | Count |
|---|---|---|
| All | as above | **[V]** 1,923 rec / 1,235 h; 148 speakers; all Yiddish-library; every row has a date and a year; median 39 minutes; 352 rows have no `speaker_id` |
| Events | distinct (speaker, date, year) | **[V]** 731 |
| Years | | **[V]** 44 distinct, 5736–5787 |
| By occasion | Yud-Tes Kislev 671; Sukkos 182; Gimmel Tammuz 150; Yud Shevat 95; Chof-Daled Teves 87; Yud-Alef Nissan 65; Chai Elul 62; Yud-Beis Tammuz 53; Yud-Gimmel Tammuz 49; Lag BaOmer 44 | **[V]** |
| By speaker | R' Yoel Kahn 546; R' Y.Y. Ofen 85; R' Zev Katz 74; R' Leibel Altein 67; R' Noson Gurary 43; R' Fishel Oster 40; R' Yisroel Friedman 38; R' Yosef Wineberg 38; R' Leima Wilhelm 26 | **[V]** |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/farbrengen/` | `home` | the coming date's farbrengens; "sit down" (one long farbrengen, random); the mashpi'im |
| `/farbrengen/today` | Worker redirect | to the nearest occasion with farbrengens |
| `/farbrengen/day/<MM-DD>/` | `shelf` | one date across years and speakers (**[V]** 23 dates have 5 or more) |
| `/farbrengen/who/<speaker_id>/` | `timeline` | one mashpia's farbrengens by year (**[V]** 52 speakers have 5 or more) |
| `/farbrengen/e/<event>/` | `course` | one farbrengen in its parts (`#1 … #15`), play-through (731 pages) |
| `/farbrengen/year/<yyyy>/` | `timeline` | a year's farbrengens |

About 870 static pages **[E]**.

## Page layout (owner's rule, 2026-12-10)
A day page (`/day/<MM-DD>/`) shows the latest farbrengen and the newest year open. The other years follow as a year grid (C5) and closed decade groups (`y-5770s`), each year a block `#y<year>` (`decades()` in `modules/_lib.ts`). A mashpia's page (`/who/<id>/`) uses the same layout once it has more than 12 farbrengens. `/who/` lists the speakers with 20 or more recordings and puts the rest in two closed groups. A year page (`/year/<yyyy>/`) with more than 20 farbrengens puts each month in a closed group `m-MM`. `/sit/` is one page with three closed length bands. Event rows are compact.

## Distinctive features
- **Play the whole evening.** An event's parts queue in order; the player shows "חלק 4 מתוך 15".
- **The Yud-Tes Kislev page** is the site's flagship: 671 recordings, shown by year with the speakers of each year, linked from `moadim`.
- **"Sit down"**: one tap starts a complete farbrengen of an hour or more. `/farbrengen/sit/` lists every such evening (~390) by length, newest first, 200 a page (two pages); past 400 the length bands would need pages of their own (the build warns).
- **Niggunim strip** linking to the התוועדות niggunim in `niggunim`.

## Visual theme: a table late at night
Warm and low-lit. Dark walnut ground, copper accent, cream text; wide rows like places at a long table; no bright whites anywhere. The reason: a farbrengen is long, informal and held at night; the site should feel like pulling up a chair, and be easy on the eyes for two hours.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-orange wa-dark`. Pro alternative: Mellow.
- **Fonts:** Hebrew headings Miriam Libre (700); body Alef (400, 700); Latin Bitter / Alef.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Miriam Libre", "Bitter", serif;
  --wa-font-family-body: "Alef", system-ui, sans-serif;
  --wa-font-size-scale: 1.06;
  --wa-font-weight-heading: 700;
  --wa-line-height-normal: 1.65;
  --wa-border-radius-scale: 0.8;
  --wa-space-scale: 1.15;
  --ms-brand-key: #a8472a;
}
.wa-dark, :where(:root) {
  --wa-color-surface-default: #1d1512; --wa-color-surface-raised: #2a1f1a;
  --wa-color-surface-lowered: #140e0c; --wa-color-surface-border: #46342b;
  --wa-color-text-normal: #f2e6d5; --wa-color-text-quiet: #b59f8b; --wa-color-text-link: #e08a5f;
  --wa-shadow-m: 0 6px 24px rgb(0 0 0 / 0.45);
}
.wa-light {
  --wa-color-surface-default: #f6ede0; --wa-color-surface-raised: #fffaf2;
  --wa-color-surface-lowered: #eadcc8; --wa-color-surface-border: #d4bfa3;
  --wa-color-text-normal: #2a1f1a; --wa-color-text-quiet: #725f50; --wa-color-text-link: #8a3a22;
}
.event-row { padding-block: var(--wa-space-l); border-block-end: 1px solid var(--wa-color-surface-border); }
```

Layout personality: full-width rows, large line height, year numbers as quiet side labels; the home page is three things and no more.

## Data needs
Concept items 1 (with `order`, `hm_path`), 2, 8. Specific: an **event** table as in `kol-rabbeinu`: (speaker or HM category, date, year) → ordered rids, with the HM category title as the event name. The 352 speaker-less rows group by HM category.

## Acceptance
- 731 events (give or take grouping of speaker-less rows, reported by the build).
- The Yud-Tes Kislev page lists farbrengens from 35 different years **[V]**.
- An event with 15 parts plays through in order.
- Default scheme is dark.

## Replan 2026-12 (accepted 2026-12-17, built 2026-12-18)

**Status: accepted and built; see "Built 2026-12" at the end.** Everything above describes the site as built on the HM rows. chasidut.net became a default mini-site source on 2026-12-18 ([chasidut-default.md](chasidut-default.md)). With it this site grows from 1,926 rows / 1,235 h to **3,053 rows / 3,039 h** (+59% rows, +146% hours), so `site.json` is pinned to `"sources": ["hm", "otzer"]` (plus `extra_sources: ["baras"]`) until this replan is built. The owner's direction (INGESTING.md section 6): with growth this large, replan. Keep what works, add what is new, or take a fresh look where the new data calls for it.

**Recommendation: extend.** The new material is organized on the same axes the site already uses. chasidut.net files its farbrengens under one category, התוועדויות, with the **occasion** as the subcategory, and every row has a speaker (or none), an occasion and usually a year. Those are the site's day, mashpia and year pages. What breaks is size: four pages pass 400 rows, "Sit down" more than doubles, and `/days/`, already over R1, gets taller. Speaker-less chasidut rows also fall into one false event under today's event rule. The fixes are splits along levels the data already has (decade, month, length band) and reading `event.key` from the data instead of building events in the site. A fresh look is not needed: no new kind of material arrives (genre is `farbrengen` on every row, 3 rows have a work, none a section), and the occasion → year → speaker taxonomy fits chasidut.net's own.

Profile source: `sites/dist/data/v1/` build `3de3fc887b7f9f47` (2026-12-17), every detail row through the site's `select` (`genre:farbrengen`, not speaker 87, not `teacher_duplicate`, canonical) with `chasidut` added to the sources, the same rule as the growth table in [chasidut-default.md](chasidut-default.md). Hours are `duration_s`. Scratch scripts, not committed.

### 1. Profile

**By source:**

| | Rows | Hours | Median length | Speakers | Year (`year` facet) | Language (`l`) |
|---|---:|---:|---:|---:|---|---|
| HM | 1,923 | 1,235 | 39 min | 148 named + 352 rows with none | all | all `yi` |
| chasidut | 1,127 | 1,803 | 79 min | 54 named + 159 rows (305 h) with none | 892 (79%); 235 rows / 322 h have none | `he` 485, `yi` 400, `en` 18, null 224 (396 h) |
| baras | 3 | 1 | | | none | null |
| **all** | **3,053** | **3,039** | | **155 named** | 2,815 | `yi` 2,323 (1,975 h), `he` 485 (626 h), `en` 18, null 227 |

Of the chasidut rows: 37 are flagged `chasidut_deleted` (46 h of audio behind a "נמחק" title) and 1 `chasidut_stub`; 5 are tier-B probable duplicates (`chasidut.same_as.tier` B); 51 play from R2 (`audio_status` `ok`), the other 1,076 are `pending` and link to video.chasidut.net.

**Work, section, genre, series.** Genre is `genre:farbrengen` on all 3,053 (that is the selection). `work`: 3 rows (Tanya, Derech Mitzvosecha, Hayom Yom); `section`: none. `series_id` on chasidut rows is speaker × occasion subcategory (231 series in 29 subcategories), not a course: the site keeps ignoring series.

**By speaker** (rows, hours; chasidut's share in brackets): R' Yoel Kahn 644 / 623 h (+98), **R' Chaim Shalom Deitch 497 / 620 h (+491; was 6)**, no speaker 511 / 340 h (+159), R' Y.Y. Ofen 103 (+18), R' Zev Katz 74, R' Leibel Altein 68, R' Noson Gurary 63 (+20), R' Yisroel Friedman 61 (+23), R' Zalman Gopin 50 (+46), R' Shlomo Zarchi 43 (+32), R' Fishel Oster 42, R' Leima Wilhelm 39 (+13), R' Shlomo Kaplan 38 (+18), R' Pinye Korf 31 (+13), R' Zushe Alperovitz 25 (+23), R' Shabtai Slavaticki 24 (+19), R' Mendel Wechter 20 (+20). Speakers with 20 or more recordings: 13 → 23. 6 speakers are new to the site.

**By occasion** (chasidut rows, `cal` with `cal_role` occasion; a row with two occasions counts under each): Yud-Tes Kislev 150 / 255 h, Sukkos and Simchas Torah 105 / 191 h (every one of the 105 carries both), Gimmel Tammuz 104 / 186 h, 24 Teves 98, Yud Shvat 74, Yud-Beis and Yud-Gimmel Tammuz 72 (both on every row), Kislev (month only) 61, Chai Elul 60, Yud-Alef Nissan 44, Purim 41, Pesach 29, Shabbos Mevarchim 21, Lag BaOmer 16, and 36 smaller ones; 68 rows (106 h) have no occasion. Sources of the occasion: `subcategory_map` 726, `subcategory_rule` 417, `title_classifier` 94.

**By year** (decade of `year`; rows / hours):

| | 5730s | 5740s | 5750s | 5760s | 5770s | 5780s | none |
|---|---:|---:|---:|---:|---:|---:|---:|
| HM (+baras) | 6 / 6 | 293 / 276 | 299 / 199 | 289 / 117 | 739 / 451 | 297 / 185 | 3 / 1 |
| chasidut | | | | 1 / 2 | 718 / 1,103 | 173 / 376 | 235 / 322 |

chasidut's years are its class years (`class_date.taught_year`, carried to the `year` facet with method `farbrengen_class_year`): 5770–5781, most in 5773–5780 (5780 alone 142 rows / 307 h). The largest year page becomes 5780 (201 rows); `/year/none/` grows from 3 to 238. Of the 235 yearless chasidut rows, 134 have a bare two-letter year in the title or description ("ג תמוז סט", "שע"); their upload days (`class_date.ceiling`) run 2009–2022.

**Events.** chasidut rows carry `event.key` (`<speaker>:<occasion cal sid>:<taught_year>`, method `occasion_year`) on 842 rows, and 10 HM rows carry it from their chasidut copy (`from_chasidut_copy`): **852 rows in 440 events** (237 of one row, 103 of two, 50 of three, the largest 12). The 285 chasidut rows without one: 217 have an occasion but no year, 50 a year but no occasion, 18 neither. Two problems in the key as built:
- **Speaker-less events merge different speakers.** The 122 speaker-less rows with a key fall into 55 events keyed `0:<occasion>:<year>`; `0:cal:04-24:5773` holds R' Twersky's three parts, R' Gurevitch's two and one more. 24 of the 55 span more than one upload day.
- **Two farbrengens of one speaker on one occasion in one year share a key.** 17 events repeat a part number (R' Chaim Shalom's Purim 5771, 12 rows; Kislev 5771, 12; Kislev 5770, 9), so they are two or more evenings.

The site's own rule today (`derive.ts` `deriveEvents`: speaker, or the HM leaf categories for a speaker-less row, × `cal` set × year) puts all 159 speaker-less chasidut rows, which have no `hm_paths`, under the key `c` and merges them by date and year into 70 "events", and puts all of one speaker's yearless rows on one date into one event (R' Chaim Shalom's yearless 24 Teves: 42 rows).

### 2. The current site against the new data

| Route | Today (HM) | With chasidut | Verdict |
|---|---|---|---|
| `/` | coming date, "Sit down", 12 mashpi'im | totals right; the 12 change (R' Chaim Shalom second) | **keep** |
| `/days/` | 45 dates; month-only farbrengens in closed groups per month; **2,870 px, over R1** | 59 dates; 221 events with no day (474 rows): month-only 162, no `cal` 46, named day only 13 (Shabbos Mevarchim 15 rows) | **change**: a month grid; the month-only and other lists move to month pages |
| `/day/:cal/` | largest 19 Kislev, 671 rows | 19 Kislev **821 rows / 285 events / 36 years / 82 speakers**; Sukkos 287, Gimmel Tammuz 254, 24 Teves 185, Yud Shvat 169 | **change**: a day over 400 rows gets decade pages |
| `/who/` | 150 speakers in 3 bands | 156 | **keep** |
| `/who/:speaker/` | R' Yoel Kahn 546 (already over 400) | R' Yoel Kahn **644**, no speaker **511**, R' Chaim Shalom **497** | **change**: decade pages over 400 rows |
| `/years/`, `/year/:year/` | largest 107 | largest 201 (5780); `/year/none/` 238 | **keep** |
| `/e/:event/` | 733 | about 1,330 (§4) | **change**: events from `event.key` |
| `/sit/` | 392 evenings, one page | **904** evenings of an hour or more with a named speaker (3+ h 324, 2–3 h 282, 1–2 h 298); only 408 play whole on the site | **change**: a page per length band |
| `/about/` | | | **update** the counts and sources |

**Rows reached.** Every row reaches `/who/:speaker/` (or `/who/none/`) and its event page, as today. A row with no day (474) reaches no day page; today those sit in `/days/` closed groups, in the plan on `/month/:mm/` or `/days/other/`. A row with no year (238) reaches `/year/none/`.

### 3. Routes

Every page stays within 2 pages of 200 rows and about 3 screens (2,400 px): years and decades as closed groups with a grid on top (the `decades()` layout the site already has), compact event rows.

| Route | Module | What it shows | Rows (largest page) | Pages |
|---|---|---|---:|---:|
| `/` | `site:home` (kept) | hero (3,053 / 3,039 h, 155 speakers); the coming date; "Sit down"; the 12 mashpi'im with the most recordings; doors to Dates, Mashpi'im, Years, Sit down | 0 | 1 |
| `/days/` | `site:day` (change) | a month grid (`data-grid`, one line per month): each month's dates as chips with farbrengens · recordings, the month name linking `/month/:mm/`; a line "Other occasions" linking `/days/other/` | 0 | 1 |
| `/month/:mm/` | `site:day` (new page family) | the month's dates (chips), then its farbrengens dated by month only, by year (decade groups) | Kislev: 6 dates + 82 month-only rows | 13 |
| `/days/other/` | `site:day` | named days that are not dates (Shabbos Mevarchim, Parshas HaChodesh, Shabbos Chazon …) as subheadings, then the rows with no occasion, by year | 93 | 1 |
| `/day/:cal/` | `site:day` (kept) | as today: the latest farbrengen open, year grid, decades closed | 287 (Sukkos) | 59 |
| `/day/:cal/` over 400 rows | `site:day` (change) | the top part as today; the decades become links to their own pages, with counts | 19 Kislev: 0 rows below the top | 1 |
| `/day/:cal/:decade/` | `site:day` (new) | one decade of one date, each year a closed group, speakers named | 385 (19 Kislev 5770s: 131 events); 5760s 164, 5780s 144, 5750s 93, no year 26, earlier ≤ 6 | 7 |
| `/who/` | `site:who` (kept) | 23 speakers with 20 or more open, 39 with 5–19 and 93 with fewer closed, "no speaker named" | 0 | 1 |
| `/who/:speaker/` | `site:who` (kept) | by year, decades closed; a link to the speaker's own mini-site where one exists (reb-yoel, reb-chaim-shalom, ofen, gopin, wechter, reb-zushe, reb-fishel, reb-leibel, farkash, reb-shlomo-kaplan, reb-meilich) | 103 (R' Y.Y. Ofen, the largest not split) | 156 |
| `/who/:speaker/` over 400 rows | `site:who` (change) | the decade grid with counts linking to decade pages | R' Yoel Kahn, no speaker, R' Chaim Shalom | 3 |
| `/who/:speaker/:decade/` | `site:who` (new) | one decade of one speaker, years closed | 343 (R' Chaim Shalom 5770s); R' Yoel Kahn 5740s 291; no speaker 5770s 255; R' Chaim Shalom no year 132 | about 15 |
| `/years/` | `site:year` (kept) | the year axis, 5736–5787 and "no year" | 0 | 1 |
| `/year/:year/` | `site:year` (kept) | a year by month, months closed past 20 farbrengens | 201 (5780); none 238 | 46 |
| `/e/:event/` | `site:event` (change: reads `event.key`) | one farbrengen, parts in order, played through | 20 | about 1,330 |
| `/sit/` | `site:sit` (change) | the "Sit down" button and three band doors with counts | 0 | 1 |
| `/sit/:band/` | `site:sit` (new) | one length band, newest first | 324 (3+ h); 2–3 h 282; 1–2 h 298 | 3 (each up to 2 pages) |
| `/about/` | prose | sources (HM, chasidut.net), what an event and a year mean on each | | 1 |

**About 1,650 pages** (1,330 events, 59 days, 7 decade pages, 13 months, 156 + 15 speaker pages, 47 years, 4 sit pages, the rest). `find dist/mini/farbrengen -type d -name page` should show only `/sit/:band/` and the largest decade pages.

**The 400-row trigger.** The split is a build rule (`LIST_MAX` in `framework/modules/util.ts`), not a list of pages: today it splits 19 Kislev and three speaker pages; when the data grows it splits whatever passes 400. The decade is the level the data splits by (`year`); a page holds the decade's years as closed groups.

**Home doors**, in this order: **the coming date** (from `today.json`, as today); **Sit down** (one tap, a random complete evening that plays on the site); **the mashpi'im** (12 by recordings, then "all 155"); a strip of the large dates (19 Kislev, Sukkos, Gimmel Tammuz, 24 Teves, Yud Shvat, Yud-Beis Tammuz, Chai Elul, Yud-Alef Nissan) linking their day pages, so the three-things home gains one line, not a section.

**Language.** HM rows are all Yiddish; chasidut brings 485 Hebrew rows (458 of them R' Chaim Shalom's, 565 h) and 18 English. A Hebrew page would be his page under another name, so the plan shows the language on each event row and on each speaker in `/who/` (from `l`), and adds no language page. If the owner wants one, `/lang/:l/` as an outline by speaker fits (Hebrew 485 rows → R' Chaim Shalom's link plus 27 rows).

### 4. Events

An event is read from the data: **`event.key` where a row has one, else the current rule** (HM rows: speaker or HM category × `cal` set × year, unchanged; 736 events). That change belongs in `build/derive.ts` `deriveEvents`, which every site shares (moadim and kol-rabbeinu agree on what an event is), and it reads a field: no site parsing. Until upstream item 2 (§6) is done, a chasidut row with no `event` is an event of its own rather than merged by date (285 rows, so about 1,465 events in all; about 1,330 with item 2's upload-day grouping, 170 groups). Parts order: `part_no` (on 526 of 852 keyed rows), then `series_pos` (all but 6 multi-row events), then ordinal. The event's name is its occasion (`cal` label), speaker and year; chasidut rows have no HM category title, and need none.

"Sit down" and the event page's play-through need every part on the site: an event whose rows have only `link` (chasidut audio `pending`) is listed with "on video.chasidut.net" and kept out of the random pick until its R2 copies are up (408 of 904 evenings play on the site today).

### 5. Fields each page reads

| Page | Fields |
|---|---|
| every list | `genre`, `speaker_id`, `l`, `duration_s`, `play` / `link`, `canonical`, `flags` (`chasidut_deleted`) |
| `/days/`, `/month/:mm/`, `/days/other/`, `/day/:cal/…` | `cal`, `cal_role` (occasion), `Subject.cal_kind` and labels, `year`, `event.key` |
| `/who/…` | `speaker_id`, `speakers.json` (names, `slug`), the sites' speaker map for the mini-site link, `year` |
| `/years/`, `/year/:year/` | `year`, `cal` (the month) |
| `/e/:event/` | `event.key` (else the HM rule's `hm_paths`, `hm_event.label` / `name`), `part_no`, `series_pos`, `units[].ord` (HM), `duration_s`, `play` |
| `/sit/…` | events, `duration_s`, `play` on every part |
| `/about/` | `manifest` `counts.by_src` |

**Being carried into the rows now by another agent** (assumed present when this is built): **`taught_year`** (`class_date.taught_year`, and the `year` facet on farbrengens), **`spoken_lang`** (→ `l`) and the farbrengen **`event_key`** (`RecordingDetail.event`). On this build they cover: year 892 of 1,127 chasidut rows (79%; 1,482 of 1,803 h), `l` 903 of 1,127 (80%), `event` 852 rows (440 events).

### 6. Upstream data work

Each item records its method and has a test, per AGENTS.md "Data first" (chasidut pipeline: `archive_rules.py`, `archive_ids.py`, documented in `chasidut/docs/archive-ingest.md`).

| # | Field | What and how | Coverage | Needed for |
|---|---|---|---|---|
| 1 | **`event.key` for speaker-less rows** | Key on the speaker once item 3 names one; else add the upload day (`chasidut.added`) to the key, so different unnamed speakers on one occasion and year do not merge. Method `occasion_year_upload` | 122 rows now in 55 merged events (24 of them span several upload days) | `/e/`, every list of events |
| 2 | **`event.key` for rows with no year or no occasion** | Group by speaker + occasion (or subcategory) + upload day. Method `occasion_upload_day` | 285 rows → about 170 events (120 of one row) | `/e/`, "Sit down" |
| 3 | **Split events whose part numbers repeat** | When `part_no` repeats inside a key, split by upload day (or by runs of `part_no` in `series_pos` order); suffix `.2` as `pass.key` does | 17 events (R' Chaim Shalom's Purim 5771, 12 rows; Kislev 5770 and 5771) | `/e/` |
| 4 | **Speaker from the title** | 133 of the 159 speaker-less chasidut rows (305 h) name a speaker in the title or description ("הרב טווערסקי", "הרב סופר", "ר מיכל וישצקי", "הרב אלטיין והרב גורביץ"). Title-derived, so method `title_speaker`, a review list, two-speaker rows kept speaker-less or given `persons` | 133 / 159 | `/who/`, item 1 |
| 5 | **`taught_year` from a short year** | The title or description's bare year ("סט" = 5769, "שע" = 5770), restricted to the farbrengen category, method `desc_short_year` | about 134 of 235 yearless rows (title-derived; check against the upload day, which must not be earlier) | `/year/`, decades, item 2 |
| 6 | **Review the "נמחק" farbrengens** | 37 rows, 46 h behind a "deleted" title. Until reviewed, the site's `select` leaves out `chasidut_deleted` (as reb-chaim-shalom's does) | 37 | totals |
| 7 | **R2 copies** | Upload the pending audio (not a field; `audio_status`) | 1,076 rows pending | "Sit down", play-through |
| 8 | **One event field for HM too** (optional, later) | unified `event` for HM farbrengens from the HM category and year (what `deriveEvents` does today in the site), method `hm_category_year`, so every farbrengen has one field | 1,923 HM rows | removes the site-side rule |

Not needed: `work`, `section`, series (none of these split farbrengens), and weekdays.

### 7. Order of work

1. Upstream items 1–5 in the chasidut pipeline; rebuild `chasidut/data`, unified, then `npm run build:data`. Items 6–7 are not blocking.
2. `deriveEvents` reads `event.key` first (framework change; rebuild moadim and kol-rabbeinu and compare their event counts).
3. `site.json`: drop `"sources"` and `sources_note` (default sources), keep `extra_sources: ["baras"]`, add `{"not": {"has": ["flags", "chasidut_deleted"]}}`.
4. The route changes of §3: the 400-row decade split on day and speaker pages, `/month/:mm/` and `/days/other/`, `/sit/:band/`, the language label, the mini-site link on `/who/:speaker/`.
5. Checks: `/farbrengen/days/` off the R1 list (lower its cell in `test/consumable.baseline.json` with `--update`); no list past 2 pages; every row's `data-id` in the built HTML; acceptance below.

**Acceptance (replan).** 3,053 rows / 3,039 h less the 37 deleted (3,016 / 2,993 h); the Yud-Tes Kislev date links pages that together list all 821 of its rows; no `/e/` page holds two speakers; "Sit down" picks only evenings that play on the site.

### Decisions for the owner

1. **Keep, extend or fresh?** Recommendation: **extend.** The new data is the same kind of material on the same axes (occasion, speaker, year); what fails is page size, which splits along levels the data has.
2. **How to split the pages over 400 rows (19 Kislev; R' Yoel Kahn, R' Chaim Shalom, no speaker).** Recommendation: **decade pages** (`/day/03-19/5770s/`, `/who/8/5740s/`), each year a closed group. The other option, a page per year, makes 36 pages for 19 Kislev, most of them small.
3. **R' Chaim Shalom's 497 farbrengens here and on his own site.** Recommendation: **both**, with `/who/58/` linking to his site's `/farbrengens/` (accepted replan). This site is by occasion across mashpi'im; his is his teaching. Leaving him out would drop a sixth of the hours from the Yud-Tes Kislev and Gimmel Tammuz pages.
4. **"Sit down" with audio not yet on R2.** Recommendation: list all 904 evenings in the band pages, with a "video.chasidut.net" mark on those that do not play here, and **let the random button pick only the 408 that play whole on the site** until the copies are uploaded.
5. **A language page.** Recommendation: **no page**; show the language on rows and speakers. Hebrew is 94% one speaker.
6. **Build now or wait for the upstream fields?** Recommendation: **wait for items 1–5** (speaker-less and repeated-part events, yearless events, title speakers, short years). Built today, 55 pages would show two speakers as one farbrengen and 17 would play two evenings as one; the site cannot fix that without parsing titles.
7. **The "נמחק" rows.** Recommendation: **leave the 37 out** until they are reviewed.

**Owner decision 2026-12-17:** all recommendations in "Replan 2026-12" above accepted as written.

## Built 2026-12

Built on 2026-12-18 to the accepted replan, on data commit 7b3f57b (`dist/data/v1` build `50fba61154c0e76f`). `site.json` takes the default sources (hm, otzer, chasidut) plus `extra_sources: ["baras"]`; the hm+otzer pin and its `sources_note` are gone; `chasidut_stub` and `chasidut_deleted` rows are left out (owner decision 7).

**Counts.** 3,015 recordings / 2,993 h (HM 1,923, chasidut 1,089, baras 3); the replan's acceptance said 3,016: one more row is a `chasidut_stub`. 155 named speakers; 44 years. **1,375 events** (`/e/`), 683 of one part, the largest 28 parts (an HM speaker-less evening). 642 events are read from `event.key`. No event holds two speakers; no keyed event repeats a `part_no`. 60 dates; 168 month-only events on the month pages; 66 events (91 rows) on `/days/other/`. Languages (`l`): Yiddish 2,350, Hebrew 454, English 18, none 193.

**Yud-Tes Kislev:** 300 events, 821 recordings, 35 years, 82 speakers. It is the one date over 400 recordings, so `/day/03-19/` keeps its top part (the latest long farbrengen, the newest year open) and links 7 decade pages: 5730s 3, 5740s 6, 5750s 93, 5760s 169, 5770s 395, 5780s 144, no year 11 recordings (together all 821). The next largest dates (Sukkos 287, Gimmel Tammuz 254, Yud Shvat 169, 24 Teves 148) stay one page each.

**Speakers over 400 recordings:** R' Yoel Kahn 644 (decades 5730s 6, 5740s 291, 5750s 97, 5760s 63, 5770s 152, 5780s 10, none 25), no speaker named 469 (largest 5770s 236), R' Chaim Shalom Deitch 467 (5760s 29, 5770s 369, 5780s 22, none 47). `/who/`: 24 speakers with 20 or more recordings open, 39 with 5–19 and 92 with fewer closed.

**"Sit down":** 872 evenings of an hour or more with a speaker named (3+ h 353, 2–3 h 298, 1–2 h 221), one page per band, each by decade and year. All 872 play on the site (all chasidut audio is on R2 since 7b3f57b), so the random pool and the list are the same today; an evening with a part lacking `play` would be listed with "on video.chasidut.net" and kept out of the pool (`sitPool` in `modules/_lib.ts`).

**Routes as built.**

| Route | Pages | Notes |
|---|---:|---|
| `/` | 1 | adds a strip of the 8 largest dates under the tagline; "Sit down" box; 12 mashpi'im |
| `/days/` | 1 | month grid (`data-grid="months"`): one line per month (13), date chips and a "month only" chip, then a line "Other occasions"; 1,513 px rendered at 1280 wide (was 2,870 on the R1 list) |
| `/month/:mm/` | 13 | the month's dates, then the month-only farbrengens by decade and year |
| `/days/other/` | 1 | named days with no date (headings), then no occasion at all, by year |
| `/day/:cal/` | 60 | as before; over 400 recordings the earlier years become decade doors |
| `/day/:cal/:decade/` | 7 | 19 Kislev only; each year a closed group under the decade's year grid |
| `/who/`, `/who/:speaker/` | 1 + 156 | language on each speaker; a button to the speaker's own mini-site (`params.own`: reb-yoel, reb-chaim-shalom, ofen, reb-fishel, reb-leibel, farkash and wechter at their farbrengens pages; gopin, reb-zushe, reb-shlomo-kaplan, reb-meilich, jacobson, seligson, reb-sholom-ber, baruch-wilhelm at their homes) |
| `/who/:speaker/:decade/` | 11 | speakers 8 (7) and 58 (4); "none" had 6 until 2026-12-18 (see "Follow-up 2026-12-18") |
| `/years/`, `/year/:year/` | 1 + 45 | unchanged; largest 5780 (201 rows); `/year/none/` 110 rows |
| `/e/:event/` | 1,375 | language and "on video.chasidut.net" on rows; parts in `part_no`, then `series_pos` order for keyed events |
| `/sit/`, `/sit/:band/` | 1 + 3 | the box and three band doors; band pages by decade and year |
| `/about/` | 1 | chasidut.net added; what an event and a year mean on each source |

1,683 pages (with stubs 1,687 `index.html`), 24.5 MB; no `page/` folder anywhere (no list needs one).

**Events (`build/derive.ts` `deriveEvents`, shared).** A row's `event.key` is read first; rows without one keep the HM rule. One deviation from the plan, since made unnecessary by the data ("Follow-up 2026-12-18"): a key with method **`from_chasidut_copy` was not read**. It sits on 10 HM rows, one part of an HM evening whose chasidut copy was keyed, not on its HM siblings, and its year can differ from the HM row's (HM 12267: year 5772, key `41:cal:11-01:5777`). Reading it split 5 HM evenings in two; ignored, the HM events are unchanged. Other sites: built before and after the change, moadim, kol-rabbeinu, reb-chaim-shalom, reb-yoel and ofen are byte-identical; over all HM farbrengens the event list is identical (1,741), and the Rebbe's (1,008) too. Test: `build/test/batch2.test.ts` "reads event.key first".

**Deviations from the plan.** Decade pages list events, not 200-row pages: the largest (19 Kislev 5770s, 395 recordings) is under 400, so nothing is paged and `find dist/mini/farbrengen -type d -name page` is empty. Band pages are grouped by decade and year rather than paged. The language is a quiet tag on each event row and speaker; no language page (owner decision 5).

**Data gaps found.**
1. ~~`from_chasidut_copy` (above): the key should reach every HM part of the evening, with the HM year, or not be copied.~~ **Fixed 2026-12-18** (data commit 16110a6): the data build no longer copies the event; `eventKey` reads `event.key` as is.
2. ~~48 events (69 rows) are keyed `t:<name>:…`: a speaker named in the title but not in the archive. The name exists only inside the key, so the site lists them under "No speaker named" (each evening apart). Wanted: a `speaker_name` field (or a `persons` entry) with method `speaker_title`.~~ **Fixed 2026-12-18**: `chasidut.speaker_name` (method `title_speaker`), shown by the site.
3. ~~Every chasidut farbrengen row has `speaker_method` `source`, including the title-derived speakers matched to archive ids (data commit 7b3f57b): the method should say `title` where the speaker came from the title.~~ **Fixed 2026-12-18**: the sites' data build gives chasidut rows a truthful `speaker_method` (`source`, `text_name`, `title_full_name`, `title_surname_unique`, `none`).
4. 110 rows have no year (R' Chaim Shalom 47); 193 rows have no `l`.
5. HM farbrengens still have no `event` (replan §6 item 8); the HM rule stays in `deriveEvents` until they do.
6. The 37 "נמחק" rows are left out pending review (§6 item 6).

**Checks (2026-12-18).** minisites tests: 114 of 115 pass; the failure is `select.test.ts` "pass:", in another builder's uncommitted `select.ts` change, not this site. `test:checks` 22/22. `check:consumable`: no farbrengen failures; `/farbrengen/days/` passes and its R1 cell was lowered with `--update`; the three cells above baseline are likkutei-torah and series (other builders' work in progress). `check:pages` 0 lists over 2 pages; `check:links` 0 broken; `check:mini` all pass; `outbound:mini` written; every internal link and anchor of the site resolves. moadim `acceptance.mjs`: all pass but two "player hidden" checks (`/moadim/month/03/`, `/moadim/pirkei-avos/`), whose output is byte-identical before and after this change.

### Follow-up 2026-12-18 (data commit 16110a6)

Built on `dist/data/v1` build `bfe5e39d7cbe5352` (after 16110a6 and 41e869b). 3,006 recordings / 2,978 h (the data now marks 9 more rows as copies, stubs or deleted pages than on 7b3f57b), 1,368 events, 1,674 pages.

**Speakers named only in the title.** 69 rows in 48 events carry `chasidut.speaker_name` (`{name, method: "title_speaker"}`): a speaker-less chasidut.net farbrengen whose title names a speaker the archive's list does not have. The site reads the field and nothing else (`modules/_lib.ts`: `Ev.speakerName` is the name most of an event's rows give; `evWhoHtml`, `namedEvents`, `whoEvents`):
- **Event rows and event pages** show the name (`.fb-tname`, as the data spells it) where they said "No speaker named"; the event page title is the name, and its heading links to the name's block on `/who/none/` (`#nm<i>`). "Also for this date" and prev / next on an event page go through the same name's events; on an anonymous event they skip the named ones.
- **`/who/none/` (decision: grouped by name, on the page).** The page is now "Not in the speaker list" (`מתוועדים שאינם ברשימה`): first a closed group "Named in the title" (69 recordings), one block per name with its events by year (32 names; the largest גורארי 7 recordings, גורביץ and יצחק גולדברג 6), then "No name given" (81 events, 400 recordings) by decade and year as before. The names do not get pages of their own and are not mashpi'im on `/who/`: a name is the title's text, not an archive speaker, and one person can appear under two spellings (יצחק גולדברג / יצחק גולדבערג / גולדברג; קנטור / יוסף חיים קנטור; גורביץ / יוסף יצחק גורביץ), which the site does not merge (that would be parsing text). The group says so. The 400-recording test (`overMax`) and the decade pages of `/who/none/` count only the unnamed events, so the unnamed remainder (400, exactly at the limit) is one page and the six `/who/none/<decade>/` pages are gone.
- Unchanged on purpose: "Sit down" and the home's mashpi'im still take archive speakers only (`speaker_id`); `/day/`, `/month/`, `/year/` list the same events, now with the name on the row.

**`from_chasidut_copy`.** The data build no longer emits it, so `build/derive.ts` `eventKey` reads `event.key` unconditionally (test `build/test/batch2.test.ts` "reads event.key first" updated: unkeyed HM parts keep the HM rule). Checked by building every mini-site before and after the code changes on the same data: the event list is identical (1,368 keys, the same rows in each), moadim, reb-chaim-shalom, ofen, kol-rabbeinu, reb-yoel and every other site except farbrengen and series are byte-identical. farbrengen's differences are the intended ones: 48 named event pages, 74 anonymous speaker-less event pages (their "Also for this date" and prev / next no longer pass through named events), the day, month and year pages that list named events, `/who/`, `/who/none/`, `/about/`.

**Data gaps left.**
- `speaker_name` spellings: 3 people under 2–3 spellings each; "גרונר ישיבת תומכי" is a name with words of the title in it; "זלמן פרקש" and "זליגסון" look like archive speakers (Farkash 85, Seligson 98) the matcher did not take. Fix upstream (`chasidut/scripts/archive_rules.py` `title_speaker`).
- Gaps 4–6 above stay open.


## The @chassidus channel (2026-12-21)

**Taken on 2026-12-22: see "Built 2026-12-22" at the end.** The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site was **pinned** to hm, otzer and chasidut (`sources_note`), so the [V] counts above stand. The channel would add 1,564 farbrengens (+52% rows, +113% hours), 888 with no language. Replan first (lean: events from `event.key`).

## Replan 2026-12-22: the @chassidus channel (built, see the next section)

Measured on data build `02237714c0e4239a` (commit 1322aa0b) by removing the pin in a scratch copy and building the site. Canonical rows only, so hours are without copies. The file budget, the build order, the owner questions Q1–Q6 and the data gaps G1–G8 are in [ytchassidus-default.md](ytchassidus-default.md#replan-of-the-pinned-sites-2026-12-22).

**Size: medium change, and it goes first.** Unpin, stop building a page for a one-recording farbrengen, split two page families. **No owner question.**

| | Before | After | New |
|---|---:|---:|---:|
| Recordings / hours | 2,975 / 2,918 | 4,505 / 6,198 | 1,530 / 3,280 |
| Language | yi 2,341, he 593, en 26, none 15 | yi 2,938, he 1,073, en 390, none 104 | yi 597, he 480, en 364, none 89 |
| Farbrengens (events) | 1,346 | 2,641 | 1,295 |
| of one recording | 662 | 1,821 | 1,159 |
| Files | 1,674 | unpinned 3,065, planned about 1,250 | |

Every new row is a farbrengen with an `event`; 883 of them run 90 minutes or longer. Class years: 5784 240, 5785 240, 5783 234, 5786 161, 5782 156. Speakers: 226 named, 53 of them new to the site; R' Yossi Paltiel has the most new rows (185). 293 new rows (597 h) have no speaker. The dates that grow most: 19 Kislev 819 to 1,060 recordings, Sukkos 283 to 402, Gimmel Tammuz 249 to 374, Yud Shvat 165 to 250.

**What happens if it is only unpinned.** Every row is on a page and `check:consumable` passes, because the channel's `event.key` already builds the farbrengens. But the collection goes over its file cap: 1,295 more `/e/` pages, 1,159 of which hold one recording and repeat the archive's page of it. `/sit/3h/` is 550 KB (limit 450, the build fails). The home page grows from 128 to 215 KB, because "Sit down" carries a closed list of every long farbrengen.

**What changes.**
1. **No page for a farbrengen of one recording.** On the day, speaker, year and "Sit down" pages it becomes a recording row that plays in place, with "Details" to the archive. `/e/:event/` stays for the 820 farbrengens of two or more recordings, where "play the whole evening" means something. This applies to the 662 old ones too. `eventHref` returns null for them, and "Sit down" opens the row's anchor (`#r<id>`) on its length page. Old addresses: the collection's Worker sends a miss under `/farbrengen/e/<year>-<MM-DD>-…` to `/farbrengen/day/<MM-DD>/`, so a shared link still lands on the date.
2. **"Sit down" gets six length pages instead of three:** 1–2 h 360, 2–2½ h 251, 2½–3 h 265, 3–4 h 386, 4–5 h 231, 5 h and up 153 farbrengens. None passes 400. The "Or choose one" list moves from the home page to `/sit/`.
3. **Decade pages.** Sukkos (402) gets them by the site's existing 400-row rule. 19 Kislev in the 5770s is now 412 recordings; its years become links to a page each.
4. `nameOf` also reads `ytchassidus.speaker_name` (today it reads only chasidut's).
5. About page: the counts, the channel, and what a one-recording farbrengen is.

**Fields:** `event.key`, `cal`, `year`, `speaker_id`, `ytchassidus.speaker_name`, `duration_s`, `play`, `l`.

**Data gaps:** G4 (293 farbrengens with no speaker, though many titles name one), G6 (53 cases where one speaker has a farbrengen for the same day and year from two sources: some are the same evening, listed twice until paired). HM farbrengens still have no `event`.

**Acceptance:** 4,505 rows / 6,198 h, all on a page; 820 `/e/` pages, none with one recording; the 1,821 others play from the day page; the 19 Kislev pages together list 1,060; no page over 450 KB; the site is under 1,300 files; `check:links` 0 broken; an old one-recording address redirects to its date.

**Effort:** medium, about 40 minutes of agent time.

## Built 2026-12-22

Data build `ecb833bca9a7d81a` (commit ca069ac6). The event pairs settled by audio since the plan was measured take 21 recordings off the count.

| | Before | After |
|---|---:|---:|
| Recordings / hours | 2,965 / 2,905 | 4,484 / 6,161 |
| Farbrengens | 1,341 (662 of one recording) | 2,627 (1,814 of one recording) |
| `/e/` pages | 1,341 | 813 |
| Files | 1,669 | 1,254 |

- **A farbrengen of one recording** is its recording's row in every list (`eventList`, `singleRow` in `modules/_lib.ts`): it plays in place and "Details" opens the archive. A farbrengen of several parts is a line marked "›" that opens its page. A list's rows are one queue. On a date page whose "latest" is a single recording, its year links up to that row, so no recording is on a page twice.
- **Old addresses.** The Worker supports it, generally: a site may write `_/data/moved.json` (`exact` addresses, then `patterns`; `src/worker.ts`), read only on a miss. An old one-recording address goes (302) to that recording's row on its date's page, which opens its group and loads the row in the player, paused. Any other old key goes to its date, its month, `/days/other/` or `/days/`. All 662 addresses that went away in this build are exact. The redirect is temporary (302) on purpose: when a second part turns up, the page comes back. Static hosting without the Worker would show the site's 404 page.
- **"Sit down"** opens a random farbrengen and starts it (`data-ms-random="<shard>"`, new in the shared client): the plan had only the list moving, but the home's one tap needs the links without carrying them. The list "Or choose one" is on `/sit/`.
- **Eight length pages, not six.** A playing row weighs about 1.4 KB, twice an event line, so 1–2 h (358) and 3–4 h (384) came out at 564 and 549 KB. They are split at the half hour: 1 h 169, 1½ h 189, 2 h 247, 2½ h 260, 3 h 227, 3½ h 157, 4 h 230, 5 h 153. `/sit/1h/`, `/2h/` and `/3h/` still exist, with narrower ranges.
- **Splits.** Sukkos (403) has decade pages. 19 Kislev's 5770s (412) link ten year pages; so does any decade over 400 (`/day/:cal/:decade/:year/`, `/who/:speaker/:decade/:year/`). `/who/none/` passes 400 again and has decade pages.
- `/who/` links three more teachers' own sites (paltiel, klyne, reb-noson).
- The site writes its own indexes for closed groups (`groupIndex`): the build's automatic index counts the rows drawn, and here a farbrengen of several recordings is one line.

**Acceptance (measured):** `test/acceptance.md`, all met: 4,484 rows / 6,161 h, all on a page; 813 `/e/` pages, none with one recording; 19 Kislev's pages list 1,060; largest page 392 KB; 1,254 files; every old address lands.

**Data gaps:** 295 channel farbrengens name no speaker (G4); only 2 channel rows carry a `speaker_name`; 104 rows have no language; 209 farbrengens have no date or month.

## Chazaras left the site (2026-12-23)

R' Yoel Kahn's reviews of the Rebbe's farbrengens are `genre:chazara` now ([owner decision 20](../owner-decisions.md)), so this site's selection no longer takes them: 4,530 recordings and 6,150 hours became 4,144 and 5,805. That includes Heichal Menachem's chazaras, which stood here under his name before the new source came. The about page points to the [Chazara section of reb-yoel](yoelchazara-default.md#the-chazara-section-of-reb-yoel).

## The copied channels (2026-12-26)

Rabbi Chaim Dalfin's YouTube channel became a default source, and the videos of the Heichal Menachem of Monsey and Mayonei Yisroel channels joined their Drives' rows: the site went to 4,754 recordings, among them 163 of Rabbi Dalfin's and 172 videos of the two channels. Three things changed with them:

- **Undated rows are no longer one evening.** The old rule (speaker × dates × year) made all 162 of Rabbi Dalfin's farbrengens with no date, occasion or year one event, and 34 of R' Gopin's on Mayonei Yisroel's Drive another. `deriveEvents` (`minisites/build/derive.ts`) now groups a row with no `event.key`, no `cal` and no year by its series too, and a row in no series is an evening of its own. The data has no event for these rows (`dalfin/data/archive_ids.json` `event_method` all `none`), and their titles often name the occasion ("Yud Kislev 2022", "Gimmel Tammuz Farbrengen") while `cal` is empty: a gap for the copied sources' pipeline (`drive-sync/scripts/source_fields.py`), not something the site can read.
- **`/year/none/` is split by month** past 200 recordings (`NONE_SPLIT`): an outline of the months, each `/year/none/<MM>/`, and `/year/none/other/` for those with no month either (a named day, then no occasion, by speaker). `/days/other/` links that last group instead of listing it. 429 of the copied farbrengens have a `taught_year` but no `year` sid; chasidut.net's pipeline fills `year:<taught_year>` for a farbrengen (`farbrengen_class_year`), the copied sources' does not yet, so they sit under "no year".
- **The 2h30 "Sit down" band is split at 2h45**, which took it past 450 KB.
