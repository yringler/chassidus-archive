# farbrengen: acceptance

## Replan 2026-12 (2026-12-18, data 7b3f57b)

- Selection 3,015 recordings / 2,993 h (HM 1,923, chasidut 1,089, baras 3): the replan's 3,016 less one `chasidut_stub`; the 37 `chasidut_deleted` are out.
- 1,375 events; no `/e/` page holds two speakers; no keyed event repeats a part number.
- 19 Kislev: 300 events, 821 recordings, 35 years; `/day/03-19/` links 7 decade pages that together list all 821.
- "Sit down": 872 evenings in three band pages; the random pool is the evenings whose every part has `play` (872 today).
- `/days/` 1,513 px rendered at 1280 (was 2,870, on the R1 list); `check:consumable` no farbrengen failures.
- 1,683 pages; no `page/` folders; every internal link and anchor resolves.

## MS9 (2026-12-10, real data)

- Selection 1,926 recordings / 1,235 h: the spec's 1,923 HM rows plus the three baras "Farbrengens secretly recorded by bochurim" files (owner decision 3). 148 named HM speakers plus Rabbi Baras.
- Events 733: 731 (spec [V]) + 2 baras. Every row is in an event (321 month-only rows included).
- `/day/03-19/`: 220 farbrengens, 671 recordings, 35 years (spec [V] 35). 45 day pages; 22 dates have 5+ recordings (spec says 23).
- `/e/5772-05-10-85/` (R' Asher Farkash, 10 Shvat 5772): 15 parts; keyboard focus on "Play the whole evening" + Enter queues all 15 in page order, player meta "1 / 15" (Playwright, local static server). Every row shows a Source link.
- 982 pages (spec ~870 [E]), 13.0 MB; largest page `/day/03-19/` 134 KB. 0 broken internal links. Default scheme dark.
- Not checked: actual audio output and seek/resume against the HM host from this sandbox.
