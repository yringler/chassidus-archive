# chasidut.net as a default mini-site source (2026-12-18)

Owner decision (2026-12-18): `chasidut` (video.chasidut.net, a general multi-teacher source like Heichal Menachem and Otzer HaChassidus) is one of the mini-sites' **default** sources. `select.ts` `DEFAULT_SOURCES` is now `["hm", "otzer", "chasidut"]` (it was `["hm", "otzer"]`; chasidut was an opt-in `extra_sources` value that only `reb-sholom-ber` used, and that opt-in is gone). A second decision applies with it: a site that grows a lot is **replanned** (keep, extend or take a fresh look), not left to bloat (INGESTING.md section 6).

So the flip did not bloat or break any site, every site was measured first. Then each one either took chasidut.net's rows, after a check that every new row reaches a page, or was **pinned** to `"sources": ["hm", "otzer"]` with a `sources_note` in its `site.json` saying why. `config.ts` requires that note whenever `select.sources` leaves out a default source.

## Growth, measured before the flip

The build's own `select` (`build/select.ts`) over data build `6b175f29607a27f9`: canonical rows and hours each site selects with its `select` as it was (before), and with chasidut added to the default (after). Sites that name their own `sources` (baras, gurari) cannot change. "Routes" is the route families whose own `where` (or `work`) takes the most of the new rows. That count is an upper bound: it is the rows the route's filter matches, and does not check whether the module places them.

| site | rows before → after | rows | hours before → after | hours | routes that grow most |
|---|---|---|---|---|---|
| reb-chaim-shalom | 1,555 → 8,380 | +439% | 967 → 4,521 | +368% | /sefarim/ +5,100, /sichos/ +1,725, /tefila/ +90 |
| wechter | 820 → 1,624 | +98% | 444 → 825 | +86% | /sefarim/ +546, /year/ +169, /likkutei-sichos/ +78 |
| tanya | 4,108 → 7,094 | +73% | 2,926 → 4,463 | +53% | /likkutei-amarim/ +1,464, /igeres-hakodesh/ +760, /shaar-hayichud/ +348 |
| farbrengen | 1,926 → 3,053 | +59% | 1,235 → 3,039 | +146% | every page (1,127 farbrengens) |
| likkutei-torah | 1,731 → 2,463 | +42% | 1,165 → 1,553 | +33% | Torah Or +406, Likkutei Torah +326 |
| gopin | 924 → 1,188 | +29% | 728 → 1,020 | +40% | Hemshech Samach-Vav +85, Shaar HaYichud +44, farbrengens +46 |
| moadim | 10,491 → 13,331 | +27% | 5,903 → 8,579 | +45% | farbrengens +1,059, Hayom Yom +379, maamarim +195 |
| reb-shlomo-kaplan | 430 → 544 | +27% | 424 → 549 | +29% | maamarim +34, Derech Mitzvosecha +21, sichos +20, farbrengens +18 |
| parsha | 4,755 → 5,694 | +20% | 3,168 → 3,736 | +18% | Torah Or +232, Likkutei Torah +213, Likkutei Sichos +194 |
| reb-zushe | 275 → 308 | +12% | 285 → 354 | +24% | /more/ +33 |
| reb-yoel | 4,562 → 5,055 | +11% | 3,346 → 3,743 | +12% | /maamarim/ +395, /more/ +204, /sefarim/ +188 |
| yomi | 5,268 → 5,651 | +7% | 1,485 → 1,503 | +1% | /hayom-yom/ +383 |
| hemshechim | 1,296 → 1,388 | +7% | 1,116 → 1,203 | +8% | Samach-Vav +92 |
| ofen | 709 → 757 | +7% | 679 → 733 | +8% | /yiddish/ +26, /farbrengens/ +18, /sefarim/ +15 |
| maamarim | 7,889 → 8,304 | +5% | 5,791 → 6,055 | +5% | Kuntres Acharon +172, Melukat +126 |
| farkash | 531 → 553 | +4% | 309 → 337 | +9% | /farbrengens/ +8, /maamarim/ +5 |
| baruch-wilhelm | 716 → 735 | +3% | 344 → 353 | +3% | (none: his talks) |
| reb-leibel | 723 → 741 | +2% | 545 → 562 | +3% | /sefarim/ +16 |
| english | 5,652 → 5,769 | +2% | 2,522 → 2,629 | +4% | /short/ +116, /sefarim/ +25, /topics/ +16 |
| reb-meilich | 503 → 512 | +2% | 282 → 297 | +5% | /more/ +9 |
| jacobson | 437 → 439 | +0.5% | 345 → 347 | +1% | /yiddish/ +1 |
| reb-fishel | 541 → 543 | +0.4% | 365 → 369 | +1% | /farbrengens/ +2 |
| rambam | 3,513 → 3,523 | +0.3% | 1,450 → 1,458 | +1% | /hadranim/ +9 |
| seligson | 1,314 → 1,315 | +0.1% | 265 → 265 | 0% | |
| baras, geula, gurari, kol-rabbeinu, niggunim, sippurim | unchanged | 0 | unchanged | 0 | |
| reb-sholom-ber | 833 → 833 | 0 | 454 → 454 | 0 | (already opted in) |
| series | 7,706 → 7,706 by its `select` | 0 | | | but its pages apply the 20 h rule over the default sources: 74 → 128 catalogue courses (+2,885 rows, +2,289 h), and 101 more courses of 10–20 h |

## Sites that took chasidut.net

Every new row was checked to reach a page of its site: its `data-id` appears in the built HTML (scratch script, not committed). Where it did not, the site was fixed through its existing structure or pinned (next section).

| site | new rows | what changed |
|---|---|---|
| parsha | +939 | nothing: Torah Or, Likkutei Torah and Likkutei Sichos on the parsha go to their parsha's page like the rest. Same kind of material, under the +25% line. |
| yomi | +383 | nothing: R' Chaim Shalom's daily Hayom Yom joins `/hayom-yom/`. |
| maamarim | +415 | `/most-taught/` (`modules/most.ts`): 205 maamarim now have three or more voices, which split a tier across two pages of 200. The list is one page while it fits two (400), since it is already split into closed groups by number of voices with an index. |
| english | +117 | nothing (mostly `/short/`). 23 of the new rows are on no page, as are 3,116 HM and otzer rows: english shows a chosen part of its selection by design. |
| ofen | +48 | `/inyanim/` (and its home door) was otzer rows with no work. It now also takes chasidut rows with no work that are not farbrengens (3 talks: Selichos, the Seder with the Rebbe, a mashpia's story); the farbrengens go to `/farbrengens/`. `/yiddish/` is by `l`, not `src`, and takes chasidut's Yiddish rows. |
| reb-zushe | +33 | `/more/` must place every row in exactly one group, and the build failed on c-68p (the error "reb-zushe /more/: row c-68p falls in 0 groups" was caused by this flip). New groups: Likkutei Sichos (3), Farbrengens (now 24, was "a farbrengen"), and Other classes for the 6 the data gives no work or genre. Fixed through the site's structure; not pinned. Its occasion pages linked every occasion to moadim; chasidut's 15 Elul farbrengens made a link to a moadim page that does not exist, so `lib.ts` `moadimHref` now checks moadim's own selection, as reb-sholom-ber does. |
| baruch-wilhelm | +19 | His talks were rows with `series_id` null. chasidut.net files each of his short talks as its own one-row category, so they have a series id and fell through. `lib.ts` `talkRows` now also takes his chasidut rows, and `/talks/` puts the ones with no topic or occasion under "Short talks on chasidut.net, mostly in Yiddish" (17 of 19 are `l` = yi). |
| reb-meilich | +9 | All in `/more/`. `lib.ts` `srcName` names chasidut.net (it printed the raw `chasidut`). |
| rambam | +10 | nothing (hadranim and one Rambam class). |
| seligson | +1 | nothing. |
| reb-sholom-ber | 0 | `"extra_sources": ["chasidut"]` removed. Its selection is the same. |

Routes that filter by `src` in these sites, and what was decided: ofen `/inyanim/` takes chasidut (above). reb-zushe's summaries group "In Yiddish, from Heichal Menachem" stays `src` hm: it describes one HM recording. In the pinned sites, wechter `/more/` (otzer only) and `/yiddish/` (hm only), and farkash `/parsha/` (otzer only), are part of the replan or the data gap below.

The footer credits come from the rows each site shows (`generate.ts`), so chasidut.net is credited on every site that took its rows. The index's source list reads `manifest.json` `counts.by_src`, which already had chasidut. `concept-minisites.md` "Footer" now lists it too.

## Rebuilding with chasidut (replan accepted)

- **reb-chaim-shalom** (1,555 → 8,380 rows, +439%). Its "Replan 2026-12" ([reb-chaim-shalom.md](reb-chaim-shalom.md)) was accepted, and a builder is rebuilding the site on it. Its `site.json` carries a temporary `"sources": ["hm", "otzer"]` pin from this change, so the old site does not bloat in the meantime. The builder owns that file and drops the pin.

## Pinned: need a replan

Each of these has `"sources": ["hm", "otzer"]` and a `sources_note`. Lean: **keep** (the site stands as it is), **extend** (add routes or groups for the new material), **fresh** (rethink the site around the new data).

- **wechter** (+98% rows, 820 → 1,624). 192 Likkutei Torah and 172 Torah Or maamarim (the site has no Torah Or or Likkutei Torah route; `/sefarim/` would list them flat), 78 Likkutei Sichos, 20 farbrengens, and 258 rows with no work. `/yiddish/` is hm only and `/more/` otzer only, so those no-work rows would land nowhere. Lean **extend**: a "parsha" door (Torah Or and Likkutei Torah by parsha), farbrengens on `/year/`, and a decision on the no-work rows.
- **tanya** (+73%). 2,986 rows, 2,599 of them R' Chaim Shalom's daily Tanya passes. Chapter pages would hold his several passes next to every other teacher. Lean **extend**: group a chapter's rows by pass (chasidut's `pass_key` once it is in the data) or link his passes to his own site, so a chapter page stays readable.
- **farbrengen** (+59% rows, +146% hours). 1,127 farbrengens, 1,124 with no work (R' Chaim Shalom 491, no speaker 159, R' Yoel Kahn 98). The site's events come from `hm_paths`, which chasidut rows lack. Lean **extend**: events from chasidut's `event_key` (already in `chasidut/data`) once unified carries it; then the day and year pages take them.
- **likkutei-torah** (+42%). 406 Torah Or and 326 Likkutei Torah maamarim (Wechter 364, R' Chaim Shalom 227). The site orders maamarim by `data/order.json` and pieces. Lean **extend**, after checking that chasidut rows carry `piece_sid` for the maamar. Unplaced rows would be the same problem as hemshechim. **Unpinned 2026-12-18**: rebuilt to the accepted replan once chasidut rows carried `piece_sid` ([likkutei-torah.md](likkutei-torah.md) "Built 2026-12"; 2,464 rows, every one on a page of its sefer); wechter's Torah Or and Likkutei Torah pages now hand off to it.
- **gopin** (+29% rows, +40% hours). 85 Hemshech Samach-Vav classes (one course, `c-bygsd895`), 44 Shaar HaYichud, 46 farbrengens. Lean **extend**, once the Samach-Vav classes carry their maamar (below). **Unpinned 2026-12-18**: rebuilt to the accepted replan once the Samach-Vav classes carried their maamar and the audio check gave most rows a language ([gopin.md](gopin.md) "Built 2026-12"; 1,186 rows, every one on a page).
- **moadim** (+27% rows, +45% hours). 1,059 farbrengens and 379 days of Hayom Yom (a new kind here: daily study placed on every day of the year), 195 maamarim; R' Chaim Shalom 1,469. `/moadim/` and `/moadim/months/` are already over the R1 limit. Lean **fresh look** at the day and month pages: decide whether daily Hayom Yom belongs in a moadim site at all, and how a day's page holds about 30% more. **Unpinned 2026-12-17**: rebuilt to the accepted replan ([moadim.md](moadim.md) "Built 2026-12"); daily rows left out, each day links to `yomi`.
- **reb-shlomo-kaplan** (+27%). 114 rows: maamarim 34, Derech Mitzvosecha 21, Likkutei Sichos 20, farbrengens 18. Lean **extend**: they fit his existing parsha and sefarim structure, and need a route check only (just over the line). **Built 2026-12-18** (owner accepted the replan): 68 of the 114 were confirmed by audio as his HM recordings; the site takes 467 rows / 472.9 h ([reb-shlomo-kaplan.md](reb-shlomo-kaplan.md) "Built 2026-12").
- **series** (catalogue 74 → 128 courses). `modules/lib.ts` `allCourses` now reads the site's own `select.sources`, not the default. chasidut.net's "series" are its categories (for example "התוועדויות / לג בעומר", or a one-row category per talk), not always courses. Lean **fresh look** at what a course is on chasidut.net (a category, or a pass `pass_key`) before any join the catalogue.
- **hemshechim** (+7%, but a check failed). 92 Samach-Vav rows (85 of them R' Gopin's `c-bygsd895`), none with the `hemshech` placement field, so all would sit under "Other classes", and that course page broke R2 (weight 3,268). Lean **keep, then extend** once the pipeline places chasidut rows in the hemshech (`hemshech.maamar`).

## Pinned for a data gap, then taken (2026-12-18)

Five sites grew little but were pinned because some new rows would reach no page for want of a field. Traced from `chasidut/data` through the sites' data build ([../data-layer.md](../data-layer.md#chasidut) "What the sites read, traced"): the class date (`class_date`), language (`l`) and event (`event`) already reached the rows. The `year` facet is the text's year, and a farbrengen's text year is when it was held; chasidut farbrengens had none, so the farbrengens timelines dropped them. The pipeline now gives a dated farbrengen `year:<taught_year>` (`chasidut.subject_methods` `farbrengen_class_year`, 902 rows; canonical chasidut rows with a `year` 547 → 1,439). Four sites took chasidut; jacobson stays pinned. Every new row was checked to reach a page (its `data-id` in the built HTML).

| site | new rows | were on no page | now |
|---|---|---|---|
| reb-yoel | 493 | 44 → 20 after the data fix: 14 farbrengens with no class year, 6 Igeres HaTeshuva classes with no chapter | **taken**. The framework `timeline` gained an `undated` page (`/farbrengens/undated/`, by month of the occasion), which the axis's "No year: N" now links to (it was an unlinked count); 30 farbrengens there. `/sefarim/tanya/` (`site:toc` `whole: true`) lists below the grid the rows filed under a part of Tanya with no chapter: Igeres HaTeshuva, 10 (6 chasidut and 4 HM "כמה פרקים" classes that were on no page before either). |
| farkash | 22 | 9: maamarim with no `work` or `genre` (Zachor 5680 ×4, Basi LeGani 5721 ×3, Hayoshev BaGanim 5711), and a Lag BaOmer farbrengen the site filed under Torah Or / Yisro | **taken**. New `/more/` (`modules/more.ts`, a home door "More classes"): the rows no other door takes, by series. Data gaps, not site routing: unified has no piece for Zachor 5680 or Hayoshev BaGanim 5711, Basi LeGani 5721's piece has no work, and chasidut.net files these three under "באתי לגני- תשי", so they carry `year:5710`; the category מאמרי הרבי gives no `genre:maamar`. |
| reb-leibel | 18 | 1 farbrengen (c-4up) | **taken** (it now has its year). |
| reb-fishel | 2 | 2 farbrengens | **taken** (both have their year). |
| jacobson | 2 | 1 (c-ax3, a story, 5780) | **still pinned**, note updated: c-ax3 has no language in the data (chasidut.net states none, and his recordings are both Yiddish and English, so the speaker rule gives none), and the site is built by language. Take chasidut when it has one. |

## Checks

2026-12-18, after the four sites above took chasidut (data build `8b7bb42deb3f4fa6`): `npm run verify` passes; check:consumable 9 failures, no cell above the baseline; check:pages 0 lists over 2 pages; check:links 0 broken; check:mini passes; minisites tests (98) and test:checks (22) pass; `outbound.json` rewritten.

Before, on data build `43180c9fd2f002a9` (the growth table above was measured on `6b175f29607a27f9`; the chasidut counts are the same in both): build:mini passes; check:consumable 9 failures, no cell above the baseline (the two this change first raised, `maamarim /most-taught/` R10 and the `hemshechim` course R2, were fixed and pinned); check:pages 0 lists over 2 pages; `find dist/mini -type d -name page` shows no list past page 2; check:links 0 broken (after a rebuild of the archive, whose speaker pages had linked chasidut courses of hemshechim); check:mini passes; the minisites tests (98) and test:checks (22) pass. The `outbound.json` files were rewritten with `npm run outbound:mini`.
