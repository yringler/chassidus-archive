# moadim: acceptance (MS4, 2026-12-10, real data in dist/data/v1)

Build: `npm run build:mini -- --site moadim` → selection **10,212** recordings, 5,846 h; 194 pages; CSS 24.0 KB gzip; 23.5 MB. Checks: `node minisites/sites/moadim/test/acceptance.mjs` and `node minisites/sites/moadim/test/check.mjs --shots` (from `sites/`).

## Selection against the spec

| Slice | Spec [V] | Build |
|---|---|---|
| `occasion(cal)` | 10,158 | 10,158 |
| + Pirkei Avos rows with no occasion | (207 in all) | + 54 |
| Site total | | 10,212 (+0.5%) |
| Occasions with ≥ 20 recordings, not whole months | 64 incl. the 12 months | 52 pages |
| Yud-Tes Kislev | 931 | 931 (5 of them the day's own daily Tanya / Hayom Yom) |

## Spec acceptance

- `/moadim/today` (Worker, `today.json`): 11 Kislev 5788 → `/moadim/03-19/`; the day after Chanuka 5788 → `/moadim/04-10/` (Asara BeTeves). The home box's own map (`next.json`) gives the same, and also Chanuka on its third day and Pesach on Chol HaMoed (the Worker's map does not; REQUESTS.md).
- Yud-Tes Kislev: 931 recordings in five bands over 14 pages; no daily row of another Kislev day. (Dec 2026: over 400, so the page is an outline by band; its 671 farbrengens split by decade, `/03-19/farbrengen/5770s/` on two pages.)
- Accent: the header rule is rgb(196, 127, 23) on the Kislev page and rgb(47, 143, 208) on the Nissan page.
- All 52 occasions with 20 or more recordings have a page. Of the 349 smaller ones, 142 are listed on their month page (the grid links to them); 207 have only daily-cycle rows, which the spec keeps off the months, so their day shows in the grid with no count.

## Common checks

1. Counts above. 2. 6,777 internal hrefs, none broken (anchors checked); outbound links in `outbound.json` (`/farbrengen/`, `/yomi/`, `/kol-rabbeinu/`, `/`, the archive). 3. `wa-theme-default wa-palette-default wa-brand-purple`, Bellefair + Heebo, the spec's tokens, thirteen month scales; shots in `shots/` (home and 19 Kislev, en/he × light/dark, plus phone width). 4. Policy is `play` everywhere: the first row of home, an occasion page (page 1, and page 2 of `/03-19/farbrengen/5770s/`), a month page and Pirkei Avos has a Source link and plays (audio answered locally). 5. Tab reaches the wheel's months and dots, the rows, chips, pager and player; the build's AA checks pass and every month key passes brand-scale. 6. 194 pages against ~80 [E]: the spec counted one page per occasion; at the framework's 150 KB cap a page holds about 70 rows, so the 8,058 occasion rows take 136 pages and the month pages 41. 23.5 MB. 7. Only `sites/moadim/` and two appended lines in `REQUESTS.md`.

## Not done

Countdowns and the visitor's month colour now use the framework's hooks (`data-ms-countdown`, `local_date`); the home box's countdowns stay empty after the today shell swaps it in (REQUESTS.md). The Worker's `/moadim/today` inside a multi-day yom tov or a running season follows the framework's rule (REQUESTS.md).

**Data d1-3.** The selection now takes gurari and baras files too (duplicates left out): **10,229** recordings, 5,859 h; the hero labels it "In this collection". Named days on a date come from the luach's `events` (`../_lib/events.ts`): 30 Kislev 5787 = Chag HaBanos, Rosh Chodesh Teves, Chanukah: day 6. The home's countdowns now run inside the today shell (framework `initToday`).

## Replan 2026-12, built (2026-12-17)

Build: `npm run build:mini -- --site moadim` → selection **11,009** recordings, 8,102 h (default sources hm, otzer, chasidut plus baras, gurari, mgourarie, zichronos; no `genre:daily`, no chasidut stubs or deleted items); 372 pages; CSS 22.0 KB gzip; 25.6 MB. `node minisites/sites/moadim/test/acceptance.mjs`: all pass. `/moadim/today` the day after Chanuka now goes to 5 Teves (`/moadim/04-05/`), which has a page since chasidut.net (35 recordings), not to Asara BeTeves. 19 Kislev: 1,109 recordings over 40 pages, no daily rows, a link to `/yomi/d/03-19/`. 54 occasions with ≥ 20 recordings, all with a page; 164 smaller ones on their month page (or `/months/`). Every selected row is on a page except 119 zichronos pieces whose full recording is listed. `check.mjs`: 5,666 internal hrefs, none broken.

## Replan 2026-12-22: the @chassidus channel

Data build `ecb833bca9a7d81a` → selection **13,857** recordings, 12,099 h (the channel 2,878 / 4,069 h); 485 pages, 491 files; CSS 22.0 KB gzip. Every selected row is on a page except the 119 zichronos pieces. Nine farbrengen year pages are one list by speaker (Sukkos 5784, 5785; 19 Kislev 5781, 5786, 5787; Yud Shvat 5783; Gimmel Tammuz 5781, 5783, 5785). `check:consumable` 0 failures. `acceptance.mjs` takes `CHROME=<path>` for a browser elsewhere than `/usr/bin/google-chrome`.
