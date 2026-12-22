# moadim — מועדים וימי דפגרא

Spec for the mini-site at `/moadim/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
Anyone preparing for a yom tov or a Chassidic date: what to learn for Yud-Tes Kislev, a maamar for Shavuos night, something for the Nine Days. Traffic peaks in the two weeks before each date.

## Purpose
Each occasion gets a page that gathers the maamarim, sichos, farbrengens and classes *about* it, and the site always opens on what is coming next.

## Data selection
Recordings with a calendar sid whose role is `occasion` or `both`. (`delivered` alone means only that it was said on that day; that axis is `kol-rabbeinu`'s.)

| Slice | Filter | Count |
|---|---|---|
| All | `len(occasion(cal)) > 0` | **[V]** 10,158 rec / 5,813 h; 181 speakers; without the Rebbe's own recordings 8,849 / 5,265 h |
| Occasion sids | distinct | **[V]** 414; 64 have 20 or more recordings, 48 have 40 or more |
| Largest | Yud-Tes Kislev 931 / 343 h; Pesach 742 / 512 h; Rosh Hashana 615 / 512 h; Shavuos 568 / 403 h; Yud Shevat 460 / 301 h; Purim 447 / 278 h; Sukkos 434 / 345 h; Chanuka 390 / 255 h | **[V]** |
| Chassidic dates | Yud-Beis Tammuz 321; Gimmel Tammuz 295; Yud-Alef Nissan 259; Lag BaOmer 163; Chof-Daled Teves 137; Chai Elul 114; Chof Av 102; Yud Kislev 92 | **[V]** |
| Periods | Elul 634; Bein HaMetzarim 166; Shabbos Shuva 122; Sefiras HaOmer 75 | **[V]** |
| Small | Yom Kippur 95; Shmini Atzeres 146; Simchas Torah 44; Tisha B'Av 29 | **[V]** kept as pages, merged into their season |
| Pirkei Avos | `has(work,"work:pirkei_avos")` | **[V]** 207 / 131 h, shown in the summer weeks |
| English | per occasion | **[V]** thin: 2 to 15 per date, except Elul (171) |

The daily-cycle rows (1,900 of the 10,158 carry `genre:daily` **[V]**) are excluded from occasion pages unless the date is the occasion itself; otherwise every day's Tanya would flood its month.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/moadim/` | `today` + `calendar` | the next three occasions with countdowns; the year wheel |
| `/moadim/today` | Worker redirect | to the nearest coming occasion |
| `/moadim/<occasion>/` | `section` | bands: the Rebbe's voice; maamarim by ד"ה; farbrengens of chassidim (link to `farbrengen`); classes and ideas; stories |
| `/moadim/<occasion>/<band>/` | `site:occasion` | an occasion over 400 recordings: one band (`rebbe`, `maamar`, `farbrengen`, `classes`, `story`); a band over 400 split again (below) |
| `/moadim/month/<MM>/` | `calendar` | a month with its dates and counts (13 pages) |
| `/moadim/pirkei-avos/` | `toc` | six chapters |
| `/moadim/about/` | `prose` | |

**Zichronos of the Rebbe** (2026-12-14): the selection adds `extra_sources: ["zichronos"]` and drops `flags: zichronos_copy`. Zichronos rows go to the story band (`src` = zichronos), and on occasion and month pages they sit under their own subheading "Zichronos of the Rebbe · Reb Michoel Seligson" after the archive's rows (`groups.ts` `sourceSplit`). A piece whose full recording is on the same list is left out (`occRows`). Recording links go to `/seligson/r/<id>/`.

About 80 static pages **[E]**: an occasion gets a page when it has 20 or more recordings (64), smaller ones appear on their month page.

**Long occasions** (AGENTS.md "Pagination and counts"). An occasion page lists at most 200 recordings itself (see "Page layout" below). A larger one (1 Tishrei 623, 15 Tishrei 434, 19 Kislev 931, 10 Shvat 460, 14 Adar 448, 15 Nissan 745, 6 Sivan 568 **[V]**, Dec 2026) keeps its top block and lists its genres instead: the five bands, each with its count, linking to `/moadim/<occasion>/<band>/`, which holds exactly those recordings in the usual sub-groups (the Rebbe's band by year, maamarim by ד"ה, the rest by teacher). Bands under 10 recordings stay on the occasion page. A band still over 400 is split once more: maamarim by sefer (the top-level work: Sefer HaMaamarim, Likkutei Torah, Hemshech Samach Vov …; `/moadim/01-01/maamar/sefer-hamaamarim/`), farbrengens by decade (`/moadim/03-19/farbrengen/5770s/`), then year. The route's `outline` param changes the levels after the band.

## Page layout (owner's rule, 2026-12-10)
Every list is a closed group (C2) under an index, so a page opens at about two screens (1,600 px at 1280×800). An occasion page shows its top block, then its bands as closed groups. When an occasion holds more than 200 recordings, each band of 10 or more gets its own page at `/<occ>/<band>/`. The maamar band has sefer pages (`/01-01/maamar/sefer-hamaamarim/`), where the maamarim are a piece table (title, year, parts, hours, teachers). Each maamar with 10 or more recordings gets its own page, `/<occ>/maamar/<sefer>/<piece key>/`, which links to `/maamarim/m/<key>/`. The smaller maamarim stay in one closed group under the table. Other bands over 200 split by year, at `/<occ>/<band>/<year>/`. Teachers appear as a who-table plus one closed group with a subhead per teacher. Years are a year grid (C5) plus closed decade groups. Each node page carries an explicit trail and its prev and next siblings at the foot. A month page has a calendar grid (C4), and its dates sit in closed groups of ten days (1–10, 11–20, 21–30, seasons, the month itself). A month over 200 recordings runs to a second page, which says why. Pirkei Avos gives each chapter with 10 or more recordings its own page at `/pirkei-avos/<n>/`. Code: `modules/occasion.ts`, `month.ts`, `avos.ts`, `groups.ts`.

## Distinctive features
- **The year wheel.** A circular calendar, Tishrei at the top, each occasion a dot sized by its hours; the current date is a hand on the wheel. It is the home page's centre and the main navigation.
- **The site changes colour with the month** (below).
- **"Start with one."** Each occasion page opens with a single recommended recording per language: the one with the most classes on it or, failing that, the Rebbe's maamar for the day **[E: rule to be tuned by the builder]**.
- **Year filter** on the Rebbe's band: the same date across the years.

## Visual theme: the wheel of the year
Seasonal and warm. Neutral paper ground with one accent hue that turns through the year: twelve month colours, deep in Tishrei, light in Nissan, dark in Av. Round shapes echo the wheel. The reason: the content is the calendar; a visitor in Kislev and a visitor in Nissan should see two different sites and know at once where in the year they are.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-purple wa-light`. Pro alternative: Mellow.
- **Fonts:** Hebrew and Latin headings Bellefair (one elegant weight, set large); body Heebo (400, 500).

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Bellefair", serif;
  --wa-font-family-body: "Heebo", system-ui, sans-serif;
  --wa-font-size-scale: 1.05;
  --wa-font-weight-heading: 400;
  --wa-border-radius-scale: 1.25;
  --wa-space-scale: 1.1;
  /* month keys, Tishrei (01) … Elul (12), Adar I (13) */
  --ms-month-01: #7a1f3d; --ms-month-02: #4a5568; --ms-month-03: #c47f17; --ms-month-04: #33658a;
  --ms-month-05: #2e7d4f; --ms-month-06: #b0308a; --ms-month-07: #2f8fd0; --ms-month-08: #6aa84f;
  --ms-month-09: #c9a227; --ms-month-10: #a8472a; --ms-month-11: #3b3f5c; --ms-month-12: #6b4fa0;
  --ms-month-13: #b0308a;
  --ms-brand-key: var(--ms-month-current);
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #faf8f4; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #f0ece4; --wa-color-surface-border: #e0d9cc;
  --wa-color-text-normal: #22201c; --wa-color-text-quiet: #6c675e;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #151412; --wa-color-surface-raised: #1e1c19;
  --wa-color-surface-lowered: #0e0d0c; --wa-color-surface-border: #33302a;
  --wa-color-text-normal: #f1ede4; --wa-color-text-quiet: #a39d90;
}
h1, h2 { letter-spacing: 0.01em; }
wa-card::part(base) { border-radius: calc(var(--wa-border-radius-scale) * 1rem); }
```

The build emits thirteen brand scales; `<html data-month="03">` selects one. An occasion page uses its own month's colour, the home page the current month's (set by a 300-byte inline script from the date, with the build-time month as fallback).

Layout personality: the wheel is large and central on the home page; occasion pages are single-column with soft, round cards.

## Data needs
Concept items 1–3, 5, 8. Specific: the `cal` vocabulary with a parent relation (day → month; named periods such as `cal:bein_hametzarim` → a date range) and a display order; the "next occasion" function for the Hebrew year, leap years included.

## Acceptance
- `/moadim/today` resolves to the right occasion two weeks before Chanuka and on the day after it.
- The Yud-Tes Kislev page shows more than 900 recordings in bands, without the month's daily Tanya rows.
- The accent colour differs between the Kislev and Nissan pages.
- Every occasion with 20 or more recordings has a page; the rest are reachable from their month.

## Replan 2026-12 (pending owner review)

**Status: accepted 2026-12-17 and built; see "Built 2026-12" below.** (As first written: a plan, pending owner review.) The site is pinned to `"sources": ["hm", "otzer"]` (`site.json` `sources_note`) until this plan is accepted. With chasidut.net as a default source (2026-12-18, [chasidut-default.md](chasidut-default.md)) the selection grows from 10,491 rows / 5,903 h to **13,331 / 8,579 h** (+27% rows, +45% hours). The owner's direction (INGESTING.md §6): with growth this large, replan the site; keep what works, add what is new, or take a fresh look where the new data calls for it.

**Recommendation: extend.** Keep the occasion as the unit and the occasion page tree. Take a fresh look only at the home page, the year index (`/months/`) and the daily rows. The new material is mostly more of what the site already holds: farbrengens, maamarim and classes about a date, which fit the existing bands. One kind of new material, the festival halachos, needs a band of its own. Hayom Yom is not about an occasion and belongs to `yomi`, which already shows it by day. The two pages that are already too long are the home page and `/months/`. Both list every occasion page, and their fix does not depend on chasidut.net.

Profile source: `sites/dist/data/v1/` build `43180c9fd2f002a9`. The rows are the site's own `select` run through `build/select.ts`, with and without `sources`. Routes were measured by a scratch script (not committed) that reproduces `lib.ts` `occasions`/`occRows`, `occasion.ts` `tree`/`bandOf` and `month.ts` `monthOwn`/`smallOf`. Hours are `duration_s` summed over canonical rows.

### 1. Profile

**By source** (after the flip; chasidut.net is all of the growth):

| Source | Rows | Hours |
|---|---:|---:|
| hm | 7,519 | 3,927 |
| otzer | 2,555 | 1,848 |
| **chasidut (new)** | **2,840** | **2,676** |
| zichronos | 398 | 114 |
| gurari, mgourarie, baras | 19 | 14 |
| **all** | **13,331** | **8,579** |

**What is new, by chasidut.net category** (`chasidut.category`): התוועדויות 1,059 / 1,697 h; הלכה 474 / 368 h; היום יום 379 / 16 h; מועדי השנה 228 / 189 h; מאמרי חסידות 183 / 105 h; מאמרי הרבי 129 / 81 h; נושאים שונים 73; תורה אור 68; ליקוטי תורה 68; מיוחדים 64; פרשת השבוע 42; others 58.

**By genre** (all rows; new rows in brackets): maamar 4,139 / 3,021 h (+195); farbrengen 2,983 / 2,932 h (+1,059 rows, +1,697 h); daily 2,279 / 431 h (+379, the Hayom Yom readings, 16 h); sicha 1,365 (+77); rebbe_voice 1,356; ideas 557; story 468; niggun 15; drasha 11; **no genre 1,518 (+1,130)**. The new rows with no genre are halacha (474), festival talks (מועדי השנה, 226) and **254 maamar classes** from the מאמרי חסידות and מאמרי הרבי categories that have neither `genre:maamar` nor a `piece_sid`.

**By work** (top level; new rows in brackets): no work 6,338 / 4,693 h (+2,068); Sefer HaMaamarim 1,647 (+10); Melukat 1,589 (+31); Tanya 1,534 (+16; mostly HM's daily Tanya); Hayom Yom 795 (+380); Likkutei Torah 449 (+68); Torah Or 381 (+70); Samach-Vav 348 (+16); Likkutei Sichos 308 (+77); Pirkei Avos 202 (+2); Derech Mitzvosecha 71 (+29); Or HaTorah 50 (+25); Shaarei Ora 32 (+29).

**By section and series.** 4,289 rows carry a `section` (Melukat volumes, Likkutei Torah and Torah Or parshiyos), and no route splits by it. The selection has 895 distinct series. chasidut.net's 2,840 rows fall in 542 of them, and those series are its category/subcategory pairs ("התוועדויות / יט כסלו" 56, "הלכה / הלכות פסח" 67, "היום יום / כסלו" 73). They are not courses, so the site gains no series axis.

**By speaker** (new rows): R' Chaim Shalom Deitch +1,469 / 1,025 h (he becomes the site's largest teacher by rows, 2,050, beside R' Yoel Kahn's 2,036 / 1,703 h); no speaker +228; R' Sholom Ber Levin +218 (halacha); R' Yoel Kahn +211; R' Mendel Wechter +169; R' Zalman Gopin +85; R' Yekusiel Farkash 42; R' Noson Gurary 39; R' Shlomo Kaplan 34; R' Shlomo Zarchi 32.

**By language** (`l`): Yiddish 7,688 / 4,885 h (+634); Hebrew 3,518 / 2,519 h (+1,455); English 1,394 / 465 h (+23); **none 731 / 710 h (+728)**: halacha 242, farbrengens 211, festival talks 82. `spoken_lang` is null on the same rows.

**By year.** `class_date.taught_year` is on 6,429 rows: chasidut 2,006 of 2,840 (5770s 1,687, 5780s 318; the 834 without are 379 Hayom Yom readings and about 455 others), hm 3,935, otzer 488. With `year[0]` as the fallback, 8,971 of 13,331 have a year, and 8,728 of the 11,052 non-daily rows (79%). By band: farbrengens 2,765 of 2,983; halacha only 207 of 485.

**Farbrengen events.** 842 of chasidut's 1,059 farbrengens carry `event` (436 events, key `speaker:occasion:year`, method `occasion_year`). These are exactly the rows with a `taught_year`. HM's 1,913 farbrengens carry `hm_event` and only 10 carry `event`.

### 2. The current site against the new data

| Route | With chasidut, current code | Verdict |
|---|---|---|
| `/` | already 3,500 px (over R1 2,400 and the R2 ceiling 3,200), because its "Every occasion, by month" index lists every occasion page. It gains 3 pages: 5 Teves 42, Shabbos Mevarchim 40, Yomim Tovim 35. **Yomim Tovim** (`cal:yamim_tovim`, 31 of 35 R' Levin's hilchos Yom Tov) has no luach days, so no month and no occurrence. Its page would be on no index and no month | **redo** |
| `/months/` | already 2,830 px: 13 cards, each listing its occasion pages | **redo** |
| `/:occ/` | 55 → 58 pages. 14 occasions over 200 rows (was 11); 19 Kislev 935 → 1,115, Pesach 746 → 1,057, Rosh Hashana 630 → 796 | **keep**, with a new band |
| `/:occ/farbrengen/` and `/:occ/farbrengen/:year/` | year pages read `year[0]`, which 2,724 of chasidut's 2,840 rows lack, so the undated rows stay on the band page: 19 Kislev's band page keeps 200, **Sukkos 238** (over the 200 a page holds), 3 Tamuz 182. With `taught_year` they would keep 71, 105 and 103 | **change**: year = `taught_year` |
| `/:occ/classes/` | halacha lands here. **Pesach's band is 402 rows and keeps 373 on its band page**, Rosh Hashana 206, Purim 207: all over 200 | **change**: a `halacha` band |
| `/:occ/maamar/…` | +195 rows; the largest sefer is Rosh Hashana's Sefer HaMaamarim, 287 rows, with 47 left on the sefer page outside the maamar pages. The 254 maamar classes with no genre or piece fall into "Classes and ideas" | **keep**; data fix upstream |
| daily rows | shown only on a day that has its own page. 335 of the 379 Hayom Yom readings would reach no page. **This gap is older:** 1,680 of HM's 1,900 daily rows (daily Tanya 1,487, Hayom Yom 413) already reach no page. 4 pages exist only because of daily rows: 5 Sivan, 1 Elul, 1 Kislev and 17 Tamuz have 16–19 rows without them | **change**: daily rows leave the selection |
| `/month/:month/` | Kislev 58 → 127 rows; Elul 361 → 381 (2 pages). Within limits | **keep**; Elul's own rows move out (§3) |
| `/pirkei-avos/` | 202 → 204 | **keep** |

Rows that reach no page with the current code: 2,121 (2,015 daily rows plus 106 zichronos pieces whose full recording is listed, which are left out on purpose).

### 3. The plan

**Selection.** Drop the default-source pin and add `{"not": {"has": ["genre", "genre:daily"]}}`. That gives **11,052 rows / 8,148 h** (8,591 old rows and 2,461 new). A day page then links to that day on `yomi` (`/yomi/d/MM-DD/`, 386 day pages there, by `cal` sid) under "The day's Tanya and Hayom Yom". `yomi` already shows the Hayom Yom readings: `/hayom-yom/` took them, +383 rows. With the daily rows gone, 218 occasions have rows and 54 have a page. The 4 daily-only pages above fold into their month. `occasion_min` stays 20, counted without daily rows. Every row then reaches a page, except the zichronos pieces left out on purpose.

**Bands.** There are six bands. The new one is **Halachos of the day** (`halacha`), with the rows of the classes band that carry `topic:halacha`: 485 rows in 25 occasions (Pesach 152, Rosh Hashana 77, Purim 52, Chanuka 52, Yomim Tovim 35, Sefiras HaOmer 32, Bein HaMetzarim 23). Inside the band the rows go teacher first (who-table), with the series as subheadings (`Series.label_parts`, last part: "הלכות פסח"). The farbrengen band goes year (`taught_year`) → event (`event.key`), with the parts in `part_no` order, so a 4-part farbrengen is one entry. The other bands are unchanged.

**The month itself.** A month whose own rows (about `cal:MM` and no date in it) reach 100 gets its own page, built like an occasion: Elul 335, Sivan 181, Av 170. Elul (over 200) gets band pages: classes 197, maamar 107. The month pages then fall to Elul 65, Sivan 58, Av 72. The largest month pages left are Tamuz 224 and Nisan 211 (2 pages each, saying why); every other month fits on one.

| Route | Module | What it shows | Rows on the largest page | Pages |
|---|---|---|---:|---:|
| `/` | `site:home` (redo) | hero (11,052 / 8,148 h); the wheel with "Coming next" (kept); the 13 months as tiles with counts; doors: **All occasions** (`/months/`), **Halachos of the festivals** (`/halacha/`), **Pirkei Avos** (in summer before the months). The "Every occasion, by month" index goes: the wheel, the month tiles and `/months/` hold it | 0 | 1 |
| `/months/` | `site:month` (redo) | the year as one table: a line per month (13), with its occasion pages as chips with counts, its "month itself" page where there is one, and "N smaller dates" linking to the month; a last line, **Through the year**, for occasions with no single month (Shabbos Mevarchim, Rosh Chodesh, Yomim Tovim). Without the per-card date ranges | 0 | 1 |
| `/month/:month/` | `site:month` (kept) | calendar grid, smaller dates in ten-day runs, the month's own rows when under 100, else a door to `/month/:month/itself/` | 224 (Tamuz; 2 pages) | 15 |
| `/month/:month/itself/` | `site:occasion` over `cal:MM` own rows (new) | the month as an occasion, in bands | 335 → band pages ≤ 197 | 3 + ~4 |
| `/:occ/` | `site:occasion` (kept) | top block, 6 bands, the yomi link on day pages | 184 (Shmini Atzeres) | 54 |
| `/:occ/:band/` | kept, plus `halacha` | a band of an occasion over 200 rows | 185 (24 Teves farbrengens); Pesach halacha 152, Pesach classes 155 after year pages | ~60 |
| `/:occ/:band/:year/` | kept, year = `taught_year` | one year of a band over 200: farbrengens by event | 60 (19 Kislev 5770s year) | ~120 |
| `/:occ/maamar/:sefer/`, `…/:piece/` | kept | piece table and maamar pages | 287 in the table, 47 listed (Rosh Hashana, Sefer HaMaamarim) | ~100 |
| `/halacha/` | new, an index (`site:month`-like list, no rows) | the 25 occasions in calendar order with their halacha counts and subjects, each linking to exactly those rows (`/:occ/halacha/`, or the band's group `#b-halacha` on a page under 200) | 0 | 1 |
| `/pirkei-avos/`, `/pirkei-avos/:n/` | kept | | 204 | 7 |
| `/about/` | kept | text updated: sources, the yomi link | | 1 |

About 370 pages (305 today). No list runs past 2 pages and no page holds more than 200 rows. Every page has closed groups with an index where there are more than 8, so each should open within about 3 screens. Check with `check:consumable` (the `/` and `/months/` cells should go to 0) and `find dist/mini/moadim -type d -name page`.

**Home doors, in order:** the wheel and Coming next; the 13 months; All occasions; Halachos of the festivals; Pirkei Avos. There is no farbrengen door: each occasion's farbrengen band already links to the `farbrengen` site.

### 4. Fields each page reads

| Page | Fields |
|---|---|
| every list | `l` (language chips, "Start with one" per language), `duration_s`, `play`/`link`, `canonical`, `speaker_id` |
| selection | `cal`, `cal_role`, `genre` (`genre:daily` out), `work` (Pirkei Avos), `flags` |
| `/`, `/months/`, `/month/:month/` | `cal`, `cal_role`, `Subject.cal_kind`, the luach (`named`, events); counts from the rows |
| `/:occ/` and its bands | `speaker_id` (the Rebbe's band), `src` (zichronos), `genre` (story, farbrengen, maamar), `piece_sid`, `topics` (`topic:halacha`), `work[0]` (sefer) |
| band year pages | **`taught_year`** (row level), else `year[0]` |
| farbrengen band | `taught_year`, **`event.key`**, `part_no` |
| halacha band, `/halacha/` | `topics`, `series_id` → `Series.label_parts`, `speaker_id` |
| maamar pages | `piece_sid`, `pieces.json`, `work`, `year` |
| day pages' yomi link | the occasion's `cal` sid (`cal:MM-DD` → `/yomi/d/MM-DD/`) |

### 5. Upstream data

Another agent is carrying **`taught_year`**, **`spoken_lang`** and the **farbrengen `event` key** into the unified rows now. This plan assumes they will exist.

| # | Field | Need | Coverage today | Who |
|---|---|---|---|---|
| 1 | `taught_year` on the row (one field for every source: chasidut's `class_date.taught_year`, HM's and otzer's `year`) | year pages of every band | 6,429 of 13,331 with `class_date.taught_year`; 8,728 of the 11,052 kept rows with either; halacha 207 of 485 | in progress |
| 2 | `spoken_lang` → `l` | language chips, "Start with one" | 731 rows with no `l` (halacha 242, farbrengens 211, festival talks 82) | in progress |
| 3 | `event.key` on farbrengens of **both** HM and chasidut | the farbrengen band by event | chasidut 842 of 1,059 (none without a year); HM 10 of 1,913 (all have `hm_event`, whose category could give the key) | in progress (check HM is included) |
| 4 | `genre:maamar` on chasidut's מאמרי חסידות and מאמרי הרבי rows (method `subcategory_map`), and their `piece_sid` (reb-chaim-shalom.md §7 items 7–8) | the 254 maamar classes go to the maamar band, not "Classes and ideas" | 0 of 254 | open |
| 5 | A placement for calendar subjects with no single month: `Subject.cal_kind` `recurring` (Shabbos Mevarchim, Rosh Chodesh) or `general` (Yomim Tovim) | the "Through the year" line; today `cal:yamim_tovim` has no luach day and no month | 3 subjects, 94 rows | open, small |
| 6 | Genre for the festival talks (מועדי השנה, 226 rows, no genre) | they stay in "Classes and ideas", which is correct; a `genre:sicha` or `ideas` would only sharpen the band | 0 of 226 | optional |

Nothing here derives from titles in the site. The month-itself rule (own rows ≥ 100) and the six bands are rules over fields.

### 6. Order of work

1. Wait for items 1–3. Items 4 and 5 are small and can follow; the site builds without them (the 254 rows sit in classes; Yomim Tovim sits under "Through the year" only once item 5 lands, and until then it is linked from `/halacha/`).
2. `site.json`: drop the `sources` pin and its `sources_note`, add the `genre:daily` exclusion.
3. Code: `lib.ts` (`taught_year`), `occasion.ts` (the `halacha` band, farbrengens by event, the yomi link), `month.ts` (the month-itself page, the new `/months/`), `home.ts` (no index), a `/halacha/` index.
4. Checks: every selected row's `data-id` in the built HTML (except the zichronos pieces); `check:consumable` with `/` and `/months/` passing; no list past page 2; acceptance updated: 19 Kislev 1,109 rows in bands (1,115 less its 6 daily rows), and the Hayom Yom link on its page.

### Decisions for the owner

1. **Extend or fresh?** Recommendation: **extend** the occasion pages, with a fresh home page and `/months/`. The occasion still organizes the new data. What breaks is length, not the model.
2. **Daily Hayom Yom and Tanya in moadim?** Recommendation: **take them out** (2,279 rows) and link each day page to `yomi`'s day. They are study for the date, not about it; `yomi` shows all of them. Today 2,015 of them reach no page. Kept, they would need a page for every day of the year.
3. **A halacha band and a `/halacha/` door?** Recommendation: **yes**. The 485 festival halachos (mostly R' Levin and R' Deitch) are what a reader preparing for Pesach or Purim wants, and the classes band cannot hold them (Pesach 402).
4. **A page for "the month itself" (Elul, Sivan, Av)?** Recommendation: **yes, at 100 own rows**. Elul is a season in its own right, and its month page would otherwise run to exactly 400 rows.
5. **The home page's occasion index.** Recommendation: **remove it** and let the wheel, the month tiles and `/months/` carry the occasions. That is the fix for the 3,500 px home page.
6. **Build now or wait?** Recommendation: **wait for `taught_year`, `spoken_lang` and the `event` key** (in progress). Without them the farbrengen band pages overflow (Sukkos 238), and the site would have to group farbrengens without a field.

**Owner decision 2026-12-17:** all recommendations in "Replan 2026-12" above accepted as written.

## Built 2026-12

Built 2026-12-17 to the accepted replan, on data build `8b7bb42deb3f4fa6` (which carries `class_date.taught_year`, the farbrengen `year` from the class year, and `event`; commit 0b03a34). The `genre:maamar` fix for chasidut's maamar categories was still in progress: the site reads whatever the data says and will pick it up on the next build.

**Selection.** The hm+otzer pin and its `sources_note` are gone. `select`: `occasion(*)` or Pirkei Avos, not `genre:daily`, not `teacher_duplicate` / `zichronos_copy`, not `chasidut_stub` / `chasidut_deleted`; default sources plus baras, gurari, mgourarie, zichronos. **11,009 recordings / 8,102 h** (the plan's 11,052 / 8,148 less the stubs and deleted items): hm 5,619, otzer 2,555, chasidut 2,418, zichronos 398, gurari 16, mgourarie 2, baras 1. Every row is on a page (its `data-id` in the built HTML) except the 119 zichronos pieces whose full recording is listed, which are left out on purpose (`acceptance.mjs`).

**Routes and pages** (372 pages; no `page/` directory anywhere: `find dist/mini/moadim -type d -name page` is empty; the largest page lists 198 rows):

| Route | Built |
|---|---|
| `/` | hero, wheel and Coming next, the 13 month tiles, three doors in a row: All occasions (60 pages), Halachos of the festivals (473 / 368 h), Pirkei Avos (first in summer). The occasion index is gone: 1,284 px rendered at 1280×900 (was 3,500) |
| `/months/` | one table, a line per month: the month (link, count), its occasion pages as chips with counts, "The month itself" where there is one, "N smaller dates →" to the month page; a last line **Through the year** (Shabbos Mevarchim 40, Yomim Tovim 35); under it one closed group with the rows of the smaller occasions of no single month (Rosh Chodesh, 19 rows), which have no month page to sit on. 1,315 px |
| `/month/:month/` | 13, kept; a month with its own page shows a door to it in place of its own rows. All fit on one page now (the plan expected Tamuz and Nisan on two) |
| `/month/:month/itself/` | **6** (the plan expected 3: Elul, Sivan, Av): Nisan 170, Iyar 156, Sivan 178, Tamuz 177, Av 170, Elul 335. Built by the occasion module; Elul is over 200, so it has band pages (classes 197, maamar 107 with sefer pages, farbrengen, rebbe) |
| `/:occ/` | 54 occasion pages (40 days, 14 named), six bands; a day's page links to `/yomi/d/MM-DD/` ("The day's Tanya and Hayom Yom") |
| `/:occ/:band/` | 69 band pages, among them 5 halacha (Rosh Hashana 77, Chanuka 52, Purim 50, Pesach 151, Bein HaMetzarim 23) |
| `/:occ/farbrengen/:year/` | 45 year pages; a year page lists its farbrengens as closed groups (speaker, day, HM event label; parts in order), with an index |
| `/:occ/<band>/:year/` (other bands) | 4 |
| `/halacha/` | 20 lines (occasions and Through the year), calendar order: count, hours, teachers, series; each count links to exactly those rows (band page, `#band-halacha`, or the date's heading on its month page / `/months/`). 1,207 px |
| `/pirkei-avos/`, `/about/` | kept; About updated (sources, six bands, `/halacha/`, the yomi link) |

**Fields read.** Selection: `cal`, `cal_role`, `genre`, `work`, `flags`, `src`. Bands: `speaker_id`, `src`, `genre`, `piece_sid`, `topics` (`topic:halacha` → the halacha band, after the Rebbe, story, farbrengen and maamar tests). Years (every band): `class_date.taught_year`, else `year[0]` (`lib.rowYear`). Farbrengens: `event.key`, else the framework's farbrengen event (`ctx.events`: speaker × `cal` set × `year`, HM leaf category for no speaker), parts by `part_no`; heading from `speaker_id`, `class_date.recorded_date`, `hm_event.label`. Halachos: `speaker_id`, `series_id` → `Series.label_parts` (last part). Month itself: `cal`/`cal_role` (own rows ≥ 100). Through the year: the luach's `named` days (an occasion with no fixed date whose luach days start in 3+ months of one year, or that has no luach day). Nothing is read from a title.

**Deviations from the plan.**
- Six month-itself pages, not three: on this data Nisan, Iyar and Tamuz also pass 100 own rows. The rule is the plan's; the counts moved with the data.
- Farbrengens group by `event.key` only where it exists (chasidut 842 of 1,022 farbrengens; HM 10 of 1,923). HM farbrengens fall back to the framework's event rule, which splits one HM gathering into one entry per speaker (19 Kislev 5770: one מלוה מלכה is 8 entries, one per speaker). Data gap 3 below.
- "Through the year" is decided from the luach, not from `Subject.cal_kind` (data gap 5); Rosh Chodesh's small rows are listed on `/months/`, since they have no month.
- Series subheadings use `Series.label_parts`' last part, as the plan says (`הלכות פסח`), not `Series.name` (`הלכה / הלכות פסח`).
- The day after Chanuka, `/moadim/today` now goes to 5 Teves (a page since chasidut.net, 35 recordings), not Asara BeTeves; acceptance updated.
- Year inline groups on an occasion page carry the band in their id (`farbrengen-y-5770`, `rebbe-y-5735`): two bands' years on one page had the same ids, which broke the section index (R4).

**Data gaps** (fields the site would read; nothing derived in the site meanwhile):

| # | Field | Today | Effect |
|---|---|---|---|
| 1 | `class_date.taught_year` on halacha classes | 196 of 473 | 277 halacha rows have no year (the band is by teacher and series, so nothing breaks; a halacha year page would need it) |
| 2 | `spoken_lang` → `l` | 727 selected rows with no `l` (halacha 242) | they show under no language chip and never as "Start with one" |
| 3 | `event.key` on HM farbrengens | 10 of 1,923 | HM gatherings split by speaker (framework event rule); one key per gathering, from `hm_event` / the HM category, would make them one entry |
| 4 | `genre:maamar` / `piece_sid` on chasidut's מאמרי חסידות and מאמרי הרבי rows | 57 of 312 with `genre:maamar`, 21 with a piece | the rest sit in "Classes and ideas"; in progress (another agent) |
| 5 | `Subject.cal_kind` for calendar subjects of no single month (`recurring`, `general`) | none: `cal_kind` is month / date / named_date / named | `lib.throughYear` reads the luach instead |
| 6 | a genre for chasidut's מועדי השנה talks | 200 of 227 with no genre | they stay in "Classes and ideas", which is correct |
| 7 | a year on 181 farbrengens | `taught_year` and `year` both empty | they sit under "Year unknown" |

**Checks** (2026-12-17, in `sites/`): build:mini passes (CSS 22.0 KB gzip, at the budget); the minisites tests (113) and test:checks (22) pass; `acceptance.mjs` all pass; check:consumable 0 failures for moadim, so the `mini/moadim` cells (R1 home and month, R2 home) were removed from the baseline; check:pages 0 lists over 2 pages; check:links: none broken from or to moadim (26 broken links from tanya's outbound.json, another builder's); check:mini passes; outbound:mini rewrote moadim's `outbound.json` (and reb-sholom-ber's, which now links the new 5 Teves and Yomim Tovim pages).

## The @chassidus channel (2026-12-21)

**Taken on 2026-12-22: see "Built 2026-12-22" at the end.** The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site was **pinned** to hm, otzer and chasidut (`sources_note`), so the [V] counts above stand. The channel would add 2,672 rows (+24% rows, +49% hours): 1,391 farbrengens, 1,458 with no language. Replan first (lean: farbrengens as events).

## Replan 2026-12-22: the @chassidus channel (built, see the next section)

Measured on data build `02237714c0e4239a` (commit 1322aa0b) by removing the pin in a scratch copy and building the site. Canonical rows only, so hours are without copies. The file budget, the build order, the owner questions Q1–Q6 and the data gaps G1–G8 are in [ytchassidus-default.md](ytchassidus-default.md#replan-of-the-pinned-sites-2026-12-22).

**Size: small.** Unpin and one list rule. **No owner question.**

| | Before | After | New |
|---|---:|---:|---:|
| Recordings / hours | 10,989 / 8,042 | 13,878 / 12,135 | 2,889 / 4,093 |
| Language | yi 6,736, he 3,569, en 660, none 24 | yi 7,774, he 4,622, en 1,357, none 125 | he 1,053, yi 1,038, en 697, none 101 |
| Pages / files | 381 / 387 | unpinned and planned 485 / 491 | |

New rows by genre: farbrengen 1,394 (3,071 h), no genre 1,117 (704 h, 186 of them halacha), maamar 200, sicha 105, story 79. Class years: 5784 478, 5783 425, 5785 412, 5782 346, 5786 331. The dates that grow most: 19 Kislev 1,107 to 1,398, Pesach 1,059 to 1,290, Sukkos 555 to 723, Gimmel Tammuz 391 to 558, Purim 646 to 816, Yud Shvat 531 to 668.

**What happens if it is only unpinned.** The structure holds. Every new row is on a page (the 119 left out are the zichronos pieces, as before), no list has a second page, and each occasion's bands (the Rebbe, maamarim, farbrengens, halacha, classes, stories) split by the existing rules. Eight smaller dates get a page of their own, and four occasions pass 200 rows and get band pages (Yom Kippur, 24 Teves, 13 Tammuz, 18 Elul). One rule fails: **nine farbrengen year pages** (Sukkos 5784, 5785; 19 Kislev 5781, 5786, 5787; Yud Shvat 5783; Gimmel Tammuz 5781, 5783, 5785) are 12 to 25 groups, mostly of one recording each (R5).

**What changes.**
1. Drop the pin. Farbrengens already group by `event.key`.
2. A farbrengen year page where 80% of 12 or more farbrengens are one recording becomes one list by speaker. This is reb-chaim-shalom's `mostlySingle` rule: move it to `sites/_lib`, where farkash can use it too.
3. No new CSS: the site's stylesheet is at 22.0 of 22 KB.
4. About page: counts and the channel.

If the file budget is ever short here, the farbrengen year pages are the place to save.

**Fields:** `cal`, `cal_role`, `genre`, `topics`, `event.key`, `speaker_id`, `class_date.taught_year`. **Data gaps:** G4 (383 new rows with no speaker), G6 (the same evening from two sources).

**Acceptance:** 13,878 rows / 12,135 h, all on a page but the 119; no failure in `mini/moadim`; `acceptance.mjs` passes with new counts; CSS at most 22 KB; about 491 files.

**Effort:** small, about 20 minutes of agent time.

## Built 2026-12-22

Data build `ecb833bca9a7d81a` (commit ca069ac6).

| | Before | After |
|---|---:|---:|
| Recordings / hours | 10,979 / 8,030 | 13,857 / 12,099 |
| Pages / files | 372 / 378 | 485 / 491 |

- The pin and its `sources_note` are gone. 21 fewer new recordings than planned: event pairs settled by audio since.
- **Farbrengen years of mostly one-recording farbrengens** are one list by speaker (`eventFlat` in `modules/groups.ts`), the parts of a longer farbrengen kept together and numbered. The nine years of the plan are the nine that change. The rule (12 or more groups, 80% of one recording) moved from reb-chaim-shalom to `sites/_lib/single.ts`, whose output is unchanged.
- Eight more dates have a page of their own, among them 14 Kislev, so `/moadim/today` two weeks before Chanuka goes there and not yet to 19 Kislev. `acceptance.mjs` follows, and takes `CHROME=<path>`.
- CSS stays at 22.0 KB (no new CSS). About page: the channel is named.

**Acceptance (measured):** 13,857 rows / 12,099 h, all on a page but the 119 zichronos pieces; 0 failures in `mini/moadim`; `acceptance.mjs` all pass; 491 files; no list past two pages.

**Data gaps:** 385 new rows with no speaker (G4), 101 with no language, G6.
