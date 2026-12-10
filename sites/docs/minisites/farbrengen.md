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
