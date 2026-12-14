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

**Zichronos of the Rebbe** (2026-12-14): the selection adds `extra_sources: ["zichronos"]` and drops `flags: zichronos_copy`. Zichronos rows go to the story band (`src` = zichronos), and on occasion and month pages they sit under their own subheading "Zichronos of the Rebbe · Rabbi Michoel Seligson" after the archive's rows (`groups.ts` `sourceSplit`). A piece whose full recording is on the same list is left out (`occRows`). Recording links go to `/seligson/r/<id>/`.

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
