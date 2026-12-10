# Integration to-do (for I1 and the final polish pass)

Collected by the lead from the package reports and screenshots. Each item names where it was seen.

## Correctness
- **Bidi isolation everywhere.** Hebrew data strings inside English chrome must be in `dir="auto"` / `<bdi>`, with truncation in CSS only. Seen scrambled in the yomi mini-site; sent to MF0 for the framework. Check the archive (A1/A2 `recordingRow`, chips) and explore (`RecordingRow`) too.
- **One definition of "Tanya".** The explore Seforim map says 5,543 recordings / 3,282 h; the tanya mini-site says 4,041; `subjects.json` gives 3,272 h; the docs' reference count is 5,242. Recordings carry a chapter tag without the work tag, and the teacher-archive copies are counted differently. Pick one rule (in the data pipeline), and have every site show the same headline numbers.
- **Today strip and yom tov.** The landing page's "before a yom tov" list is hand-made. Use `@hebcal/core` holidays (Chanukah was missing on 30 Kislev). Same for any `today` module.
- **Rambam labels.** Show the Hebrew halachos name (הלכות שחיטה), not Hebcal's English ("Ritual Slaughter"), in both interface languages.
- **Units** 5,949 vs 5,976 expected: find the 27 and confirm that the difference is a data rule, not a bug.

## Polish
- Archive: label the odd chips at the end of the chapter grid ("v1", "הקדמה"); give the header search box a placeholder; drop the work/speaker name from series titles on pages that are already about that work or speaker; remove the stray "·" in `.lede` (A1 `page.css`; also on home); move A2's inline group/grid CSS into `page.css`.
- Player bar on phones takes three rows, in both the archive and explore. Make it one compact row with an expander.
- Explore: highlight "Seforim" in the nav on `/voices`; a stray dot near the header on every page; the Seforim map uses only about 70% of the width, and the leaf column is unreadable strips. Show labels on hover/focus and widen the map.
- yomi: the Tanya card shows the other year-cycle's rows too; restrict it to today's cycle.
- Landing: load the fonts that mini-site cards name, or fall back cleanly.

## Build and deploy
- `apps/explore` and `apps/home` generate `wrangler.json(c)` at build time (gitignored). CI must build before deploying. Add the deploy steps to `.github/workflows/sites.yml` (still commented out) with every host as a Custom Domain.
- `apps/explore/package.json` and `apps/home/package.json` don't declare the workspace packages and tools they import.
- The data-client search benchmark is flaky under load (38 ms vs 30 ms with eight agents running). Give it headroom or mark it as a perf check outside CI.
- Explore: `build.ts` counts view CSS toward the shell's 20 KB budget (should be per-chunk); `/favicon.ico` 404s; `RecordingRow` truncates Hebrew titles at the start (same bidi issue as above). The Today view's role split downloads about 400 KB of detail chunks per day: add a `role` column to the day's counts or a per-day slice.
- Explore Today: on 30 Kislev the centre shows "Rosh Chodesh" but not Chanukah (Zos Chanuka appears under Coming up, so the data knows it). Show every named day that applies, from `@hebcal/core`.
- Explore store (X3): add `copy`, `years=A-B` and `group` to `browse.ts` known keys (Browse has local copies); send worker rows as a transferable typed array; cache `Intl.NumberFormat` in `formatCount` (about 4 ms per filter change). Browse: tabbing only reaches drawn rows.
- Run every explore view's "Open page" link check against a real `dist/archive/` build (X2, X3 and X4 checked only against the URL rule).
- Explore (X5): `build.ts` should count lazy sub-chunks per view (it reports 0.9 KB for speaker); ship speaker slices to explore or keep aggregating from the index (decide); the rebbe hue order in stack.md fails colour-blind checks: pick a CVD-safe categorical order (see the dataviz palette guidance) and apply it everywhere rebbes are coloured.
- Mini-sites: maamarim → kol-rabbeinu links go to day/year pages. kol-rabbeinu's farbrengen URL is now settled (`/kol-rabbeinu/f/<yyyy>-<MM-DD>/`), so link to the farbrengen itself (list in `maamarim/test/outbound.json`). The select DSL needs a `piece_sid` prefix/`not owner none` test so maamarim's build count (now 9,363) matches its pages (7,727).
- Mini-site framework: the collapsible list summary ("What is in the hat · 40", "The mix · 36") centres the count in the middle of the bar; put it next to the label. "Tell me a story" should queue the rest of a story's series (MS8 request).
- Data pipeline: some series rows are ordered by upload, not by part (Reb Yoel's phone-class Tanya cycles put chapter 10 before 6). Sort series members by chapter/part where the section tells us. reb-yoel re-sorts locally; every other site (archive series pages, explore "next") has the bug. Also ~38 "pieces" per big speaker are HM category names (niggun albums, farbrengen dates, two mis-parsed labels): mark them in the data so no site shows them as maamarim.
- Mini-site framework: the shared farbrengen `events` table drops the 321 month-only rows and splits some speaker-less evenings (farbrengen grouped its own). Fix it in the framework, or adopt farbrengen's grouping, so kol-rabbeinu and farbrengen agree on what an event is. Fonts requested by several sites and not self-hosted yet: IBM Plex Mono, Source Serif 4, DM Serif Display, Bebas Neue, Bitter.
- Data: the series section-order fix covers HM series only. The otzer series 1004847 and 1006718 still play chapters out of order (reb-yoel keeps `order: "section"` for them). Extend `Series.order` to otzer series whose members carry chapter sections.
- kol-rabbeinu: 1,006 farbrengens against the spec's 1,008, because 2 recordings have no delivered day. Accepted.
