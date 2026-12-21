# reb-sholom-ber — ר' שלום דוב בער לעווין

Spec for the mini-site at `/reb-sholom-ber/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site folder: [../../minisites/sites/reb-sholom-ber/](../../minisites/sites/reb-sholom-ber/README.md).

## Audience
Listeners who come to Rabbi Sholom Dovber Levin (unified speaker 74), librarian of the Agudas Chassidei Chabad library, for two things: his weekly halacha shiur (since 2011, on chasidut.net), studied area by area or before a Yom Tov; and his talks on the library, its manuscripts (Genazim) and the history of the Rebbeim. He is over the 250-hour line of the speaker mini-site rule (AGENTS.md).

## Purpose
The archive speaker page lists 833 rows by facet. It cannot show the shiur's shape: a halacha shiur in four areas (Shabbos, Yom Tov and the year, tefila and mitzvos, other), each a shelf of subjects filed the way chasidut.net files them (39 melachos over two cycles, hilchos Pesach, eruvin …), next to a smaller library and history shelf. This site does that, and puts the Yom Tov classes on the calendar.

## Data selection
`{"speaker": 74}`, canonical rows. This was the first mini-site on the `chasidut` source: it opted in with `"extra_sources": ["chasidut"]` on 2026-12-17, and since 2026-12-18 chasidut is one of every site's default sources ([chasidut-default.md](chasidut-default.md)), so the opt-in is gone. Counts measured on data build `6b175f29607a27f9` **[V]**.

| Slice | Rule (fields) | Count |
|---|---|---|
| All | `speaker(74)` | **[V]** 833 rec / 454 h; chasidut 828, HM 5 |
| Halacha | `chasidut.area` (chasidut `archive_ids.area`, method `subcategory_map` or `item_map`) | **[V]** 718: shabbos 231, moadim 203, tefila_mitzvos 164, other 120; in 27 series with pages (717) + 1 single class |
| Library and history | `not has topics topic:halacha` | **[V]** 115 (incl. the 5 HM rows) |
| Genazim in English | `series_id` `c-6eitl29t` (`series.json` `name_method` `title_numbered_run`, `order_method` `title_part`) | **[V]** 34, parts 1–34 in order |
| Hei Teves | `cal` has `cal:04-05` (8 rows hand-mapped in `archive_map.json` `items`) | **[V]** 7 (first match wins) |
| Rebbeim | `persons` has `person:*` (hand-mapped `items`) | **[V]** 28, split by person |
| Farbrengens | `genre:farbrengen` | **[V]** 8 |
| More talks | the rest | **[V]** 38, split by upload year |
| Occasions | `cal` with role occasion, a month dropped when one of its days is there | **[V]** 223 rows / 121 h on 23 occasions (Pesach 64, Yamim Tovim 31, Rosh Hashana 25, Sefira 22, Chanuka 17, Shmini Atzeres 15, Yom Kippur 11 …) |

Audio: no chasidut row has `audio_url` yet (upload pending); the framework renders a row with no `play` as a link to its chasidut.net page (`source_links`, 828 rows on video.chasidut.net). Rows become playable when the upload lands, with no site change.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/` | `site:home` | framework hero; three doors (Halacha 718, Before the Yom Tov 223, Library and history 115); the four areas with counts; newest 6 |
| `/halacha/` | `site:halacha` | the four areas, each its series (name, count, hours, upload years), plus a "Single classes" line when a row is in no paged series |
| `/halacha/:area/` | `site:halacha` | slugs `shabbos` 231, `yom-tov` 203, `tefila` 164, `other` 120: subjects (series), single classes (1, in yom-tov), newest 5, sibling-area chips |
| `/series/:key/` | `site:series` | 28 pages (27 halacha + Genazim), rows in part order where the series has parts, else upload order; over 24 rows grouped by period (39 melachos: hand-set cycles in `site.json` params) or year. Largest: 39 melachos 111, 99, 72, 58, 46; Genazim 34 |
| `/moadim/`, `/moadim/:cal/` | `site:moadim` | the 23 occasions in calendar order with a "this month" stamp (`local_date`); each page groups its rows by series; links to the moadim site where it has the same page |
| `/library/` | `site:library` | five labelled groups (first match wins), Genazim as a link to its series page |
| `/about/` | `prose` | **draft, for owner review** |

60 pages; `/series/` redirects to `/halacha/` (`parents`). No list over 111 rows; no `page/` directory.

## Visual theme: a library's card catalogue
Manila cards on oak, one rubber-stamp rust key; series lines look like catalogue cards (name, then a quiet count, hours and years).

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-orange wa-light`; `brand_key` `#8a3b12`.
- **Fonts:** `frank-ruhl-libre` (headings), `heebo` (body). Column 58 rem. See `theme.css`.

## Data fixes made for this site (chasidut pipeline, 2026-12-17)
Details, counts and misses: `chasidut/docs/archive-ingest.md` "Areas, numbered runs and dash parts".

1. **Halacha area** (`archive_ids.area`, `area_method`): hand-made in `archive_map.json` (category `areas`, each of 27 halacha subcategories given one); 718 of his rows.
2. **Hand item map** (`archive_map.json` `items`, method `item_map`): 24 library talks given `cal:04-05`, `cal:06-14` or a `person:*` sid.
3. **Numbered runs**: a category-level series whose titles share a stem and end "- n" (≥3 rows) becomes its own series (`name_method` `title_numbered_run`); Genazim in English is one (34, parts 1–34).
4. **Dash parts** (`part_no_method` `title_dash_run`, `archive_rules.dash_part`, tested): 280 parts archive-wide; 13 suffix titles missed (typos, singletons, ranges).
5. **Speaker guard on size matches**: 10 tier-A `same_as` matches across different speakers demoted to tier B (4 were his halacha classes clustered with another speaker's Tanya).
6. **`sub_label`** on series: the cleaned subcategory name, so labels carry no stray punctuation.

## Data gaps (open)
1. **No class date.** Only the upload year (`class_date.ceiling`, method `site_added`); the site says so on series and area pages.
2. **Spoken language** null on about 691 of his rows: no documented speaker-majority fallback applies (he has 5 unified rows with a language, under the 20 needed).
3. **No melacha sids** (no vocabulary for the 39 melachos); the melachos series is ordered by upload.
4. **No topic sids** for brachos, ribis, kashrus or the library talks (gaps listed in `archive_map.json`).
5. **Series names are Hebrew only** (no English labels in the source).
6. **The 5 HM rows** have no area or series: they sit in "More talks".
7. **Rebbetzin Chaya Mushka** has no person sid; her talk is in "More talks".
8. **A run's first unnumbered class** has no part number.
9. **No speaker bio field.** `/about/` is hand content, marked draft.

## Acceptance
- 833 rows, 454 h (build prints 833 / 454 h). **[V]**
- Area pages: 231 + 203 + 164 + 120 = 718, every one reachable from a series page or the area's "Single classes". **[V]**
- Genazim series page lists parts 1–34 in order. **[V]**
- No `page/` directory; `check:consumable` (no failure in this site), `check:pages`, `check:links` and `check:mini` pass. **[V]**

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 833 → 847 recordings, 454 → 460 h. The [V] counts above are from before.
