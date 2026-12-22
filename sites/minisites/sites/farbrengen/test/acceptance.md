# farbrengen: acceptance

## Replan 2026-12-22 (data build `ecb833bca9a7d81a`)

- Selection 4,484 recordings / 6,161 h (HM 1,923, chasidut 1,039, the channel 1,519, baras 3), every one on a page.
- 2,627 farbrengens: 813 `/e/` pages, none with one recording; the 1,814 others are rows that play on their date, speaker, year and length pages.
- 19 Kislev: 481 farbrengens, 1,060 recordings, 41 years; its 5770s (412) are ten year pages. Sukkos (403) has decade pages.
- "Sit down": 1,632 evenings in eight length pages (largest 260 evenings, 392 KB); one tap opens and starts one (Chrome, six tries: the row or the evening plays).
- Of the 662 old addresses that are gone, all 662 are in `moved.json` and land on their recording's row; every target exists.
- 1,254 files (was 1,669); no page over 450 KB; `check:consumable` 0 failures; no duplicate ids; 0 broken internal links or anchors.

## Replan 2026-12 (2026-12-18, data 7b3f57b)

- Selection 3,015 recordings / 2,993 h (HM 1,923, chasidut 1,089, baras 3): the replan's 3,016 less one `chasidut_stub`; the 37 `chasidut_deleted` are out.
- 1,375 events; no `/e/` page holds two speakers; no keyed event repeats a part number.
- 19 Kislev: 300 events, 821 recordings, 35 years; `/day/03-19/` links 7 decade pages that together list all 821.
- "Sit down": 872 evenings in three band pages; the random pool is the evenings whose every part has `play` (872 today).
- `/days/` 1,513 px rendered at 1280 (was 2,870, on the R1 list); `check:consumable` no farbrengen failures.
- 1,683 pages; no `page/` folders; every internal link and anchor resolves.

## MS9 (2026-12-10, real data)

- Selection 1,926 recordings / 1,235 h: the spec's 1,923 HM rows plus the three baras "Farbrengens recorded by his students" files (owner decision 3). 148 named HM speakers plus Rabbi Baras.
- Events 733: 731 (spec [V]) + 2 baras. Every row is in an event (321 month-only rows included).
- `/day/03-19/`: 220 farbrengens, 671 recordings, 35 years (spec [V] 35). 45 day pages; 22 dates have 5+ recordings (spec says 23).
- `/e/5772-05-10-85/` (R' Asher Farkash, 10 Shvat 5772): 15 parts; keyboard focus on "Play the whole evening" + Enter queues all 15 in page order, player meta "1 / 15" (Playwright, local static server). Every row shows a Source link.
- 982 pages (spec ~870 [E]), 13.0 MB; largest page `/day/03-19/` 134 KB. 0 broken internal links. Default scheme dark.
- Not checked: actual audio output and seek/resume against the HM host from this sandbox.
