# paltiel — ר' יוסף יצחק פלטיאל

Spec for the mini-site at `/paltiel/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site folder: [../../minisites/sites/paltiel/](../../minisites/sites/paltiel/README.md). Considered under the AGENTS.md rule "Speaker mini-sites" (636.8 counted hours); the owner approved a site of his own on 2026-12-21 ("Paltiel, Klyne, Noson Gurary: get own").

## Audience
English-speaking learners who follow the Chabad calendar: before Yud Shvat, Yud-Beis Tammuz or Chai Elul they want what happened on the day, a farbrengen for it and the maamar the Rebbe said on it. Second, the weekly listener of his Parsha Insights; third, those who want the lives of the Rebbeim told as a course (the Baal Shem Tov, the Mitteler Rebbe, the Rebbe Rashab).

## Purpose
Until the @chassidus channel was ingested (source `ytchassidus`, 2026-12-21: [../../../ytchassidus/docs/archive-ingest.md](../../../ytchassidus/docs/archive-ingest.md)) the archive had 22 hours of him; now it has 743 recordings, almost all from 73 YouTube playlists. The archive's speaker page shows them by facet. It cannot show that he teaches the year: most of his playlists are a day of the Chabad calendar (28 "occasion" playlists, a 141-class "Special days in the Chabad calendar"), a farbrengen for that day, or a maamar said on it (Basi Legani of almost every year from 5711). This site is a wall luach: the year month by month, each day with its farbrengens and classes; the parsha by chumash; the maamarim by the year they were said; and every playlist as a course with progress.

**Owner decision (2026-12-21): link his own site prominently.** "For Paltiel, prominently link on his minisite to his own website, https://www.insidechassidus.org/". The home page's hero carries it ("His own site: Inside Chassidus · insidechassidus.org ↗") right under his name and totals, and the about page opens with it. Every page's footer carries it too, above the credits ("Inside Chassidus — Rabbi Paltiel's website · insidechassidus.org ↗"), from site.json `footer_links`, the framework key added for this request (`minisites/REQUESTS.md`); the hero reads its address from there.

## Data selection
`{"speaker": 42}`, canonical rows, `select.sources` = `["hm", "otzer", "chasidut", "ytchassidus"]`: every default source plus the channel, named outright until ytchassidus becomes a default source (another package; then the list can go). Measured on the data build of 2026-12-21 (`sites/dist/data/v1/`, pipeline d1-16) **[V]**.

| Slice | Rule (fields) | Count |
|---|---|---|
| All | `speaker(42)` | **[V]** 743 rec / 636.8 h (753 raw; 10 channel videos are copies of archive or chasidut.net items); ytchassidus 726, chasidut 8, hm 6, otzer 3 |
| Language | `l` | **[V]** en 617, yi 20, none 106 |
| The Chabad year | a `cal` sid with role occasion (a month dropped when one of its days is there) | **[V]** 235 rows on 28 days and months (Sukkos 29, 10 Shvat 23, 3 / 12 / 13 Tammuz 18 each, 19 Kislev 17, 5 Teves 15, 11 Nissan 14, Lag BaOmer 13 …) |
| Parsha | `has parsha` ∪ playlist `y-1gihyd6w` (Parsha Insights, 106) | **[V]** 148; 103 with a parsha, 45 Parsha Insights rows with none |
| Farbrengens | `genre:farbrengen` | **[V]** 194 / 185 h; 170 in 62 farbrengens (`event.key`), 176 with a day |
| Maamarim | `genre:maamar` ∪ `work:torah_or` ∪ playlists `y-16xq59fq`, `y-7aiguhup`, `y-88iegaca` | **[V]** 171 / 187 h: Torah Or 39, then 20 maamar years (`year` sid: 5666 8, 5711 15, 5724 9, 5733 20, 5735 18, 5736 14 …), year not given 2 |
| History and the Rebbeim | `has persons` ∪ five history playlists ∪ (playlist `y-dhqal5yo` and no occasion) | **[V]** 129 / 83 h |
| More classes | rows on none of the pages above | **[V]** 83 / 58 h: Tehillim kapitel 19, glossary 10, 41 in no playlist |
| Playlists | `series_id`, 73 playlists, 62 with two rows or more | **[V]** 668 / 571 h |

The rooms overlap (a Yud Shvat farbrengen is on the year page and on Farbrengens); each home door counts exactly the rows of the page it opens, computed by the same function. The build fails if a row is on no page.

## Pages and navigation
| Route | Module | Content | Fields |
|---|---|---|---|
| `/` | `site:home` | hero with **Inside Chassidus**; continue listening; 7 doors with counts; the twelve months strip (rows per month, this month in gold); newest 6 on the channel | `cal`, `class_date.ceiling` |
| `/year/` | `site:year` | 11 month cards from Tishrei (Cheshvan has none) and a "Seasons" card for Bein HaMetzarim, each day with its count and how many are farbrengen talks; the visitor's month marked (`local_date`); a box naming the playlists whose other classes carry no day (89 of Special days, 3 of Chamisha Asar BiShvat), linking their pages | `cal`, `cal_role`, Subject `parent`/`ord` |
| `/year/:cal/` | `site:year` | 28 pages: Farbrengens (each `event` a subheading with its year and parts), then Classes by playlist; "Other days of <month>" | `event.key`, `class_date.taught_year`, `series_id` |
| `/parsha/` | `site:room` | 5 chumashim + "Parsha not given in the data" (45), a subheading per parsha in Torah order | `parsha`, Subject `parent` |
| `/farbrengens/` | `site:room` | 16 days in calendar order + "Day not given" (18); farbrengens by year, single talks after | `genre`, `event`, `cal` |
| `/maamarim/` | `site:room` | Torah Or by parsha; 20 year groups with playlist subheadings | `work`, `year`, `parsha`, `series_id` |
| `/history/` | `site:room` | by playlist | `persons`, `series_id` |
| `/more/` | `site:room` | the rest, by playlist | `series_id` |
| `/series/` | `site:series` | 73 playlists grouped by `Series.shape` (weekly and yearly, for a day, courses on a maamar, topics, chapters of Tehillim, collections, other sources); one-class playlists listed inline | `shape` |
| `/series/:key/` | `site:series` | 62 pages in playlist order, hours progress, mark heard, Play all; over 24 rows grouped by chumash, month or class year (whichever covers a third of the rows), else runs of 20 | `series_pos`, `parsha`, `cal`, `taught_year` |
| `/about/` | `prose` | short bio, his site, sources (**draft, for owner review**) |

**[V]** 99 pages, 3.7 MB; largest page `/farbrengens/` 368 KB. No `page/` directory: the longest list is Special days (141 rows, one page in month groups). `check:consumable` passes with no failure on this site.

## Visual theme: a wall luach
English-first (`dir_default: "ltr"`, 83% of hours English); Hebrew chrome via the toggle. Deep indigo ink on calendar paper, one gold accent for this month, the playing row and progress.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-indigo wa-light`; `brand_key` `#34407a`, accent `#b8860b`.
- **Fonts:** `dm-serif-display` (English headings), `suez-one` (Hebrew headings), `source-sans-3` and `assistant` (body).
- Signature: the month strip on the home page and the month cards of `/year/`, the current month tabbed in gold.

## Data gaps (open)
Fields the pages need and the data lacks; the site shows what is there and says so, and never reads a title.
1. **Parsha on 45 Parsha Insights videos** (the playlist is mapped as recurring, and the title classifier missed these): they sit under "Parsha not given in the data".
2. **Day on 89 Special-days videos** and on the Chamisha Asar BiShvat playlist (3): not on the year's pages; the history room and the playlist pages hold the first, "More classes" the second.
3. **No class year on 249 channel rows** (`class_date.taught_year` null), among them titles that state one (the 10 Shvat 5783 farbrengen in five parts); so 24 farbrengen rows have no `event` and are listed as single talks.
4. **One event per day and year**: `event.key` is speaker × occasion × class year, so two farbrengens of one day in one year are one (10 Shvat 5785: 12 parts, two evenings). `part_no` is set on 14 rows only; parts play in playlist order.
5. **Genre on 362 rows is empty**; maamar playlists without `genre:maamar` (Ki Tisa 5711, Basi Legani 5721, Samach Vov) are named by id in `site.json`. Single maamar classes outside a playlist with no genre (Zos Chukas HaTorah 5736, Zachor 5736) land in "More classes".
6. **Piece of the maamar** on 11 of 159 maamar rows only (Basi Legani 5724), so maamarim group by year, not by maamar; the `year` sid of a maamar row is the maamar's year, while on a farbrengen it is the class year (`farbrengen_class_year`), which a reader of the field cannot tell apart without the method.
7. **Language** null on 106 rows.
8. **No speaker bio or website field.** His own site is in the site's config (site.json `footer_links`); a `speakers.json` `website` would let the archive's speaker page link it too.

## Acceptance
- Selection 743 / 637 h (build prints 743 recordings, 637 h) = the [V] number. **[V]**
- Every row on at least one page (the build checks); room groups add up to the room's count (the build checks). **[V]**
- `find dist/mini/paltiel -type d -name page` empty; `check:consumable --only mini` 0 failures. **[V]**
- Inside Chassidus on the home hero and the about page. **[V]**
- Inside Chassidus in the footer of every page (`footer_links`), light and dark, English and Hebrew. **[V]**
- Screenshots of home and `/year/`, light/dark × en/he, in `minisites/sites/paltiel/test/shots/`. **[V]**
