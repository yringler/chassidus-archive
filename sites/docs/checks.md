# Integration checks (I1, MF3)

The results of the final cross-site checks of [build-plan.md](build-plan.md) (I1) and [minisites/build-plan.md](minisites/build-plan.md) (MF3), run on 2026-12-10 on the real data (build `4cc1d2b29f92023a`, pipeline d1-4, audio policy `play` everywhere), on a 4-core container. Nothing was deployed: every Worker ran through `wrangler dev` (local) or `wrangler deploy --dry-run`. How to rerun each check is in the last column of each table; their output files are gitignored.

## Build times

`npm run build` from an empty `dist/` (data, verify, mini-sites, archive, explore, home; the mini-sites before the archive since 2026-12-14, because the archive's speaker pages link to the collection pages in its registry), `npm ci` already done:

| Step | Time | Output |
|---|---|---|
| `build:data` | 3.6 s | 194 files, 125 MiB, `dist/data/v1/` |
| `verify` | 3.2 s | passes |
| `build:archive` | 11.5 s | 53,376 pages (speaker, subject and series lists now outlined: no list past 2 pages), 573 MB of HTML |
| `build:explore` | 2.3 s | first view 52.5 KB gzip of a 90 KB budget, shell CSS 18.0 of 20 KB |
| `build:mini` | 15.1 s | 18 sites, 9,046 files (2026-12-14: 31 sites, 10,688 HTML pages, 11,760 files; the shared bundle 118.0 of 120 KB gzip) |
| `build:home` | 0.7 s | 57 files, `index.html` 25.4 KB gzip |
| **total** | **35 s** | the acceptance asks for under 10 minutes (I1) and the collection under 5 (MF3) |

`npm test` (Vitest, 28 files, 170 tests) takes another 26 s; the three checks below about 3 minutes with the screenshots. A rebuild after the d1-4 data changes took the same time.

## Cross-site links: 0 broken

`npm run check:links` ([../test/cross-site.ts](../test/cross-site.ts)) reads every `href`/`src` of every built HTML page and every `minisites/sites/*/test/outbound.json`, keeps the links that go to another of the four hosts of `config/site.json` (or, in the collection, to another mini-site), and resolves each against that site's `dist/` with its Worker's rules: the archive and home `drop-trailing-slash` (`/r/5411` is `r/5411.html`), the collection `force-trailing-slash` plus its script's `/today` redirects, explore's router table (`apps/explore/src/routes.ts`) with the entity checked (a `/voices/<slug>` subject, a `/speakers/<id>` speaker, a `/day/<MM-DD>` day). For `/browse?…` every query key must be one explore reads and every value must resolve through `readBrowse`, so an archive "Explore this" link opens the matching filter. Explore builds its archive links at run time (`archiveUrl` over `Subject.path`, `Speaker.path`, `Series.path`, `/r/<id>`), so the check resolves every such path in the data instead. A self-test makes sure the resolvers reject made-up paths.

| From → to | Links | Distinct targets |
|---|---|---|
| archive → explore (`/browse?…` "Explore this", speakers) | 51,715 | 6,088 |
| archive → home | 53,376 | 1 |
| explore (data: every subject, speaker, series and recording with recordings) → archive | 42,103 | 10,201 |
| explore header → archive, home, collections | 3 | 3 |
| home → archive / explore / collections | 24 / 12 / 12 | 13 / 5 / 7 |
| collections → archive (`/r/<id>` Details links and others) | 107,580 | 31,898 |
| mini-site → another mini-site | 2,592 | 966 |
| collections → home, explore | 2, 2 | 2 |
| `outbound.json` (18 files, rewritten from the build by `npm run outbound:mini`; 2026-12-10 follow-up: 1,131) | 619 | |

**Broken: 0.** Pages scanned: archive 53,376, collections 8,457, home 3, explore 1 (the shell). The first run flagged 136 explore→archive paths; all were subjects (128 pieces, 3 rebbes, 2 persons, a work, a named day) and one speaker with no recordings, which have no archive page and which explore never shows, so the data rule now skips subjects and speakers with no recordings.

## Lists: none past 2 pages

`npm run check:pages` ([../test/pagination.ts](../test/pagination.ts)) walks every built HTML page of the archive and the collection, fails on any `/page/N/` folder past 2 for one list, and on any "and N more", "the N largest of" or "the N with the most" that is not a link. The wording of the AI notes (`data-ai-text`) is left out: a class may well say "and 12 more". Last run: 61,177 pages, 0 lists over 2 pages, 0 unlinked. The rule and its one exception (rows no tag can split may be paged, with a note saying why) are in [../../AGENTS.md](../../AGENTS.md) and owner decisions 10–12. Explore builds its lists at run time, so its speaker view is covered by a unit test (`apps/explore/test/unit/speaker-outline.test.ts`) instead; its only paged lists are the "No work tagged" remainders (speaker 8: 722 rows, speaker 50: 405).

## Sources: every page names what it shows

`npm run check:sources` ([../test/sources.ts](../test/sources.ts), about 2 s) fails when a page that lists the sources leaves out a public one: the landing page, the archive's home, about, data, credits pages and the collection index against the build's `counts.by_src`. Since 2026-12-26 (owner: "All sources should be on sources also for mini sites") the archive's `/sources` and each mini-site's `about.en.md` and `about.he.md` must name every source, of any kind (the teachers' Drives and the students' archives too), the about pages against the recordings on the site's built pages (5 or more of a source). First run (2026-12-22), after the @chassidus channel had been added by hand: 3 more sites left out Zichronos or chasidut.net; fixed. What to update when a source is added: [INGESTING.md](../../INGESTING.md) "Every place that names the sources".

## Consumable and navigable: `check:consumable`, `check:heights`

`npm run check:consumable` ([../test/consumable.ts](../test/consumable.ts), about 40 s) reads every built page of `dist/archive` and `dist/mini` (`--archive <dir>`, `--mini <dir>`, `--only archive|mini` to point elsewhere) and applies rules R1–R10 from the header of that file: a page heavier than about three screens (2,400; two screens, 1,600, until 2026-12-18) with no way in (R1), long flat lists (R2), section indexes whose entries or counts do not match their groups (R4), missing breadcrumbs, current level or ancestor folders (R7, R8) and so on. Height is a static model of the page at 1280×800 (rows, headings, closed sections, inline chip lists counted as lines), calibrated against rendered heights. Failures per rule, site and page family may only fall: `test/consumable.baseline.json` holds the allowed numbers, the check exits 1 when a cell rises, and `--update` lowers cells (never raises them). Details go to `test-results/consumable.report.json`; `--list R1,R7` prints the pages. First baseline: 13,811 allowed failures. A `[data-grid]` index counts one line per row (a month of day cells, a month row of a year grid), closed groups laid two to a row in `.ms-secs-grid` count half, and an index entry to an id inside a group (a grid's day) counts as that group's entry; after the 2026-12-10 cleanup the model reads 0.86 (collections) and 1.06 (archive) of the rendered height at the median on a sample of heavy and random pages. Baseline after that cleanup: 215 allowed failures. On 2026-12-11 a group summary's heading on archive pages was recalibrated from 40 to 30 px (`WEIGHTS.archive.closedHeading`): rendered at 1280×800, a closed group measured 30 px on all 10 pages sampled, and pages the model put over 1,600 rendered at 1,368–1,597 px. Baseline after that: 157. On 2026-12-14 the collections weights were refit on the 458 pages `check:heights` rendered (the model then read 1.12 of the rendered height at the median, after the framework's compact rows grew shorter): `WEIGHTS.mini` is base 650, row 65, compact row 30 (was 700 / 75 / 44); a theme's own `*-chips` list (`fb-chips`, `sr-chips`, `ng-chips`) counts as an inline list; and inline lists count 6 chips a line, not 5 (measured 4 to 9 a line on four pages). Baseline after that and the heights work below: 31 (archive 9, collections 22). Row 26 (2026-12-14): on a paged archive list the index entry of a group on the other page has no sub-entries, and an index over 40 lines (was 60) lists its top level only; baseline 23 (archive 4, collections 19). Unit tests: `npm run test:checks`.

`npm run check:heights` ([../test/heights.pw.ts](../test/heights.pw.ts)) renders a sample per family (the 3 heaviest by the model and 3 seeded random pages, English and Hebrew) in Chromium and fails pages over 2,400 px (1,600 until 2026-12-18; 4,000 when the page is `data-long="ordered"`; no limit when it is `data-long="text"`, one continuous text, owner decision #22); results go to `test-results/heights.json` (`--urls /a/,/b/` renders just those pages). A page may have a documented exception in [`../test/heights.exceptions.json`](../test/heights.exceptions.json): its own limit, at most 2,500 px (1,700 until 2026-12-18), and the reason; the check prints it as `excepted` and fails it only above that limit. Every exception is listed here.

**2026-12-14 run.** Baseline e71fc33: 556 pages rendered, 204 over. dd45dbb: 600 rendered, 208 over (archive 31, collections 177). Regressions between the two: the new `seligson` site (9 pages), the archive's `/r/z-join-maamorim-of-the-rebbe` (33 parts open), one more archive speaker page, and taller pages on the sippurim, rambam, hemshechim and likkutei-torah homes, the landing page and the archive's `/speakers`; the rest were older. Now: **600 rendered, 0 over, 11 within an exception** (collections 462 rendered, 8 excepted; archive 138 rendered, 3 excepted).

General changes, which every site gets:
- Collections build: CSS comments are stripped (a quarter of the gzip bytes), so the CSS budget is 22 KB, not 26.5; lists of more than 8 rows (was 12) get compact rows; ordered lists of more than 24 rows (`RUN_AT`) are shown as even runs of closed groups (`runSections`, with `at` and `openFirst`), with an index only past 3 runs; groups also close when their weight with chrome passes `TRIGGER_WEIGHT`; 3 or more closed groups sit in a grid (`.ms-secs-grid`), including groups a module closed itself, and a missing-groups index is put before a grid, never inside one; `compactLists` handles `<ol>` too.
- Collections CSS (`framework.css`, at 64rem and up): compact rows at line-height 1.35 with 2 px padding and a 1.75rem play button; numbered toc cells in two rows (number and count, then the label); a grid's closed summaries in a smaller count font; main padding m / xl (was l / 2xl).
- Archive: 3 or more consecutive closed groups or folds sit in a grid (56rem and up); recording rows and table rows tighter; long `ul` lists in columns; a subject page and a speaker page's "Other recordings" close their groups when an outline is shown above them; an open group's one link (speaker page, day) sits on its summary line; year grids a little lower on a desktop; a zichronos recording of more than 12 parts lists them in a closed fold.
- Theme layouts per site (desktop only): home pages laid out in columns (gurari, geula, moadim, seligson, kol-rabbeinu, rambam, maamarim), compact doors, chips and today boxes; list pages in two columns where the rows are short (geula maamarim, likkutei-torah section tocs, baras cards).

**2026-12-14, after the merge of the 12 speaker sites and the landing redesign.** The heights fix above never saw the new sites or the closed-group landing. Rerun with them in the sample (the walker samples the root `index.html` as its own family): 17 pages over, among them the landing (3,438 px), `baruch-wilhelm`'s Likkutei Amarim (2,607) and Igeres HaKodesh, the `reb-shlomo-kaplan` home (2,504), `reb-chaim-shalom` `/courses/` (2,464) and `/lashon-hakodesh/`, `reb-meilich` `/rebbe/` (2,415), the `reb-zushe` home, `/courses/` and a course page, `wechter`'s day pages (2,030), `reb-fishel` `/weekly/` and `/maamarim/`, `gopin` `/courses/` and `/tanya/`, `reb-leibel` `/courses/`. Fixed with the same means, no new exception: the landing's groups are closed `<details>` three to a row (1,540 px EN, 1,507 HE); `partStrip` evens its ranges (21 parts are 11 + 10, not 20 + 1); `baruch-wilhelm` runs of 5 chapters with a chapter-number index; `reb-chaim-shalom`'s Rebbe groups and `reb-meilich`'s maamar groups (past 12) are framework `sections()`, closed; `wechter`'s day page closes its language groups (`group: "l"`); `reb-zushe`'s occasion groups close; desktop grids in the themes of `reb-shlomo-kaplan`, `reb-zushe`, `reb-fishel`, `gopin`, `reb-leibel`. Now **`--only mini`: 797 rendered, 0 over, 8 within an exception** (the same 8); the archive was unchanged (138 rendered, 0 over, 3 excepted). `check:consumable`: 30 allowed failures (was 31; lowered with `--update`).

**2026-12-14, after the d1-13 merge of the six data teams.** Their data put 14 pages over (rendered 935, all families): new `hm_class` series and courses (team 4), hemshech maamar sections and Likkutei Sichos sicha pieces (team 5). Fixed by general means: a piece folder (`/seforim/p/likkutei_sichos/0`, 218 chips, 3,455 px) redirects to its work page like a section folder (`folders.ts` `pieceOwner`); gopin's course board folds 3 or more consecutive courses on one sefer into a closed group (2,923 → under 1,600); reb-yoel's `/courses/` puts the courses after the complete cycles in a closed group per sefer (2,137); the framework section's `group: "piece"` gathers maamarim with one recording into one last group (Melukat vol. 3 page 2: 1,799); an archive group's closed sub-groups sit in a `div.sec-kids`, so three or more lie side by side as top-level ones do (Gourarie maamarim page 2: 1,872 → 1,652); a speaker page's leftovers under the outline close past 8 rows in any number of groups (Reb Leibel Altein); an outlined subject's "Stories about this" is one closed fold (Torah Or 1,724 → 1,601, Hemshech Ayin Beis 1,670 → under). Seven pages 8–92 px over got the exceptions in the table below (Reb Mendel Fogel's came into the sample once heavier speaker pages fell). Now: 935 rendered, 0 over, 17 within an exception.

**Retired on 2026-12-18** (owner decision #16, below): every page in this table is under the new 2,400 px limit, so `test/heights.exceptions.json` is empty. Kept as the record of the 1,600 px era.

| Exception | Limit | Rendered (en) | Why |
|---|---|---|---|
| mini `/tanya/likkutei-amarim/1/` | 1,700 | 1,655 | 22 teachers: the teacher index and the grid of closed teacher groups both stay |
| mini `/tanya/likkutei-amarim/4/`, `/18/` | 1,660 | 1,603 | as chapter 1 |
| mini `/seligson/r/en-126537843/` | 1,700 | 1,668 | one diary recording with 11 described parts, its description and index entries |
| mini `/maamarim/week/chukas/` | 1,680 | 1,636 | the week's maamarim for the parsha and the coming occasion |
| mini `/moadim/` | 1,650 | 1,616 | the wheel of the year, the next date, 13 months and every occasion by month |
| mini `/reb-yoel/sefarim/sefer-hamaamarim-melukat/v3/page/2/` | 1,660 | 1,624 | page 2 of a volume, its maamarim as closed groups under their index |
| mini `/parsha/yom-tov/` | 1,630 | 1,601 | the yom tov readings' masthead and bands |
| archive `/seforim/w/torah_or` | 1,700 | 1,601 | 31 parts, 6 main speakers and 63 other recordings in closed speaker groups under a filter bar |
| mini `/english/teachers/60/` | 1,700 | 1,692 | Reb Fishel Oster's 30 series as closed groups named by their HM path (`hm_path_work`, d1-12), two or three lines each |
| archive `/speakers/73-reb-moshe-eliyohu-gourarie/genres/maamar/page/2` | 1,680 | 1,652 | one group of 127 recordings opening onto 35 closed `hm_class` series, side by side |
| archive `/speakers/61-reb-shmuel-shor` | 1,650 | 1,626 | 107 recordings, under the outline limit: seforim tree, series tree, seven closed groups |
| archive `/parsha/bereishis/noach` | 1,650 | 1,624 | 8 groups by sefer, each with its speakers in the index |
| mini `/baruch-wilhelm/tanya/likkutei-amarim/` | 1,650 | 1,620 | the course opens the next class's group (introduction to chapter 3) among 11 closed runs |
| mini `/parsha/chukas/` | 1,650 | 1,619 | page 1 of a reading paged for 204 recordings: masthead, date box, tools, closed bands |
| archive `/speakers/116-reb-mendel-fogel` | 1,630 | 1,608 | 16 recordings listed whole under six subject folds and his mini-site links |
| archive `/sources/hm/3674`, `/sources/hm/49274` | 1,650 | 1,621 | the largest Heichal Menachem node: 84 child categories of one recording each; the source's tree has no level between | Explore builds its pages at run time, so it has its own e2e test with eleven of its heaviest URLs (`apps/explore/test/e2e/heights.pw.ts`).

**2026-12-18, R1 raised to about 3 screens (owner decision #16, [owner-decisions.md](owner-decisions.md)).** The owner raised the consumable limit from 1,600 to 2,400: with the data organized into groups and indexes, a page a bit longer than 2 screens is no disaster. Changed: `LIMIT` in `test/consumable.ts` (R1) and in `test/heights.pw.ts` and `apps/explore/test/e2e/heights.pw.ts` (rendered), the heights exceptions' cap 1,700 → 2,500 (the exceptions themselves retired, above). Unchanged: R2 at 3,200 / 4,000, and an archive recording page's R2 ceiling, now its own constant `RECORDING_CEILING` = 1,600 (it reused `LIMIT`; no doc said it should follow R1, and a recording page is one recording). Not retuned: the sites' grouping triggers (archive `TRIGGER` 36 rows in `apps/archive/src/pages/a2/secs.ts`, collections `TRIGGER_WEIGHT` 900 in `minisites/framework/modules/util.ts`), so the sites still close groups near the old height. `check:consumable -- --update`: 26 → **9** allowed failures; R1 archive 7 → 0, collections 16 → 6; R2 unchanged at 3 (all collections). Still over R1: `/reb-yoel/sefarim/tanya/` 3,654, `/moadim/` 3,500, `/farbrengen/days/` 2,870, `/moadim/months/` 2,830, `/kol-rabbeinu/` 2,706, `/gurari/tanya/` 2,694; R2: `/reb-yoel/sefarim/tanya/`, `/moadim/`, `/gurari/maamarim/` 3,542.

## File counts per Worker

`npm run check:mini` ([../minisites/test/collection.ts](../minisites/test/collection.ts)) and `npm run check:deploy` ([../test/deploy-config.ts](../test/deploy-config.ts)). Workers Paid allows 100,000 files per Worker version and 25 MiB per file ([stack.md](stack.md)).

| Worker | Files | Of 100,000 | Size | Largest file |
|---|---|---|---|---|
| `shiurim-archive` | 90,370 (2026-12-24, with the language scopes; 86,448 without them, 54,474 on 2026-12-14) | 90% | 1,027 MB of HTML | `data/v1/recordings/index.json`, 4.1 MiB |
| `shiurim-explore` | 160 | 0.2% | 60 MB | the same, 4.1 MiB |
| `shiurim-home` | 57 | 0.1% | 1.2 MB | `index.html`, 0.15 MiB |
| `shiurim-collections` | 11,759 (cap 15,000 then, 20,000 since 2026-12-23; 2026-12-14, 31 sites) | 12% (59% of Free's 20,000) | 377 MB | `gurari/feed.xml`, 0.55 MiB |

**2026-12-24, the archive is near the limit.** Another source the size of the last two (12,000–12,800 recordings, a page each) would pass 100,000 files, with or without the language scopes (about 3,900 of them). `check:deploy` warns over 95,000. The ways out, not yet chosen: a second Worker, or rendering `/c/` pages on request ([concept-static.md](concept-static.md#language-scopes)).

`npm run check --workspace @tlt/archive` also checks the language scopes: internal links resolve, a count equals the count of the page it opens (the language links of speaker and subject pages too), every row is in the language, and nothing in a page's body leaves it.

`_headers` is one of the files and is not uploaded as an asset. `wrangler deploy --dry-run` prints "Read 52,325 files" for the archive and 17,646 for the collection: Wrangler 4.173 counts folders in that message (`readdir` with `recursive`), but leaves them out of the asset manifest it uploads and checks (read in `node_modules/wrangler/wrangler-dist/cli.js`, `buildAssetManifest`). The dry runs pass for all four.

## `/today` redirects

Through `wrangler dev` (local) with `?date=` (and `?hour=`, `?il=`), for every site with a `today.json` (farbrengen, geula, kol-rabbeinu, likkutei-torah, maamarim, moadim, parsha, rambam, yomi) and the root `/today` (yomi). Dates were chosen with `@hebcal/core`. Every answer was a 302 to a page that answers 200; past the luach every site falls back to its home page; Israel and the diaspora get different weeks on parsha, maamarim and likkutei-torah; 14 Nisan at 19:00 equals 15 Nisan.

| Case | Date | Hebrew date, events | Parsha | `/today` · parsha · moadim · kol-rabbeinu |
|---|---|---|---|---|
| inside Chanukah, 6th day and Rosh Chodesh | 2026-12-10 | 30 Kislev 5787 | Miketz | `/yomi/d/03-30/` · `/parsha/miketz/` · `/moadim/03-25/` (Chanukah) · `/kol-rabbeinu/day/03-30/` |
| inside Chanukah, 2nd day | 2026-12-06 | 26 Kislev | Miketz | `/yomi/d/03-26/` · `/parsha/miketz/` · `/moadim/03-25/` · `/kol-rabbeinu/day/03-26/` |
| **Adar I** (Purim Katan) | 2027-02-22 | 15 Adar I | Ki Sisa | `/yomi/d/13-15/` · `/parsha/ki-sisa/` · `/moadim/parshas-shekalim/` · `/kol-rabbeinu/day/13-15/` |
| Purim | 2027-03-23 | 14 Adar II | Tzav | `/yomi/d/06-14/` · `/parsha/tzav/` · `/moadim/06-14/` · `/kol-rabbeinu/day/06-14/` |
| **double parsha** week | 2027-07-14 | 9 Tammuz | Chukas-Balak | `/yomi/d/10-09/` · `/parsha/chukas-balak/` · `/moadim/10-12/` · `/kol-rabbeinu/day/10-09/` |
| **Israel and the diaspora differ**, diaspora | 2027-06-16 | 11 Sivan | Naso | `/parsha/naso/`, maamarim and likkutei-torah `week/naso/` |
| the same, Israel (`?il=1`) | 2027-06-16 | 11 Sivan | Behaaloscha | `/parsha/behaaloscha/`, maamarim and likkutei-torah `week/behaaloscha/` |
| **day after a yom tov** (Acharon shel Pesach) | 2027-04-30 | 23 Nisan | Acharei | `/yomi/d/07-23/` · `/parsha/acharei/` · `/moadim/sefiras-haomer/` · `/kol-rabbeinu/day/07-24/` |
| day after Shavuos | 2027-06-13 | 8 Sivan | Naso | `/yomi/d/09-08/` · `/parsha/naso/` · `/moadim/09-12/` · `/kol-rabbeinu/day/09-09/` |
| Erev Pesach at 19:00 | 2027-04-21 | 14 Nisan → 15 Nisan | (Shabbos Chol HaMoed) | `/yomi/d/07-15/` · `/parsha/yom-tov/` · `/moadim/07-15/` · `/kol-rabbeinu/day/07-15/` |
| Yud Shvat | 2027-01-18 | 10 Shvat | Beshalach | `/yomi/d/05-10/` · `/parsha/beshalach/` · `/moadim/05-10/` · `/kol-rabbeinu/day/05-10/` |
| Rosh Hashana | 2027-10-02 | 1 Tishrei 5788 | | `/yomi/d/01-01/` · `/parsha/yom-tov/` · `/moadim/01-01/` · `/kol-rabbeinu/day/01-01/` |
| last day of the luach | 2029-11-30 | 23 Kislev 5790 | Vayeshev | `/yomi/d/03-23/` · `/parsha/vayeshev/` · `/moadim/` · `/kol-rabbeinu/day/03-23/` |
| past the luach | 2029-12-05 | | | every site's home page |

Notes. kol-rabbeinu goes to the next day that has a farbrengen recording (24 Nisan, 9 Sivan), and moadim to the coming occasion (Shekalim, Sefiras HaOmer), by their specs. On the luach's last day moadim and farbrengen already fall back to their home pages, because their "coming" look-ahead runs past the luach; the luach starts each build at the first of the current month and runs three years, so this only matters for a build left undeployed for three years. The full table with every site is in `minisites/test/report.json` after a run. While running, `wrangler dev` reported two invalid rules in the collection's `_headers` (`/*/_/theme.*`, `/*/_/data/*`: only one `*` per rule); the build now writes `/:site/_/theme.*` and `/:site/_/data/*` (`minisites/build/cli.ts`) and the check fails if Wrangler reports an invalid rule again.

## Contact sheet

`minisites/test/contact-light.png`, `contact-dark.png` and `contact-both.png` (gitignored; regenerated by `npm run check:mini`; CI keeps them as the `contact-sheets` artifact): the home pages (eighteen when first reviewed, 31 since 2026-12-14) at 1280 × 860 in each scheme (`?scheme=`). They read as different places: each has its own surface colour, brand colour and heading face, and the layouts differ (baras' orange band, the hemshechim's green panel, niggunim's record sleeve, sippurim's fire, the moadim wheel, the series metro lines, reb-yoel's black-on-white notice board). In dark mode every site switches; reb-yoel keeps a light header bar over a black page, by its notice-board theme. The check also fails if a page does not take the `?scheme=` it is given.

## Audio-policy modes

`npm run check:audio` ([../test/audio-modes.ts](../test/audio-modes.ts)): a full build (data, verify, the four sites, the link check) with `hm` and `otzer` in `link`, then `hide`, then back to `play` (through `build:data -- --audio`; `config/audio-policy.json` is never edited), each followed by a scan of every HTML, JS, JSON and XML file in the four `dist/` folders.

| Mode (hm, otzer) | Playable rows | Files with an HM/otzer audio URL (archive, explore, collections, home) | Files with an HM/otzer source link | Links | Time |
|---|---|---|---|---|---|
| `link` | 1,168 | 0, 0, 0, 0 | 35,393, 72, 7,259, 0 | 0 broken | 59 s |
| `hide` | 1,168 | 0, 0, 0, 0 | 0, 0, 0, 0 | 0 broken | 57 s |
| `play` (committed) | 35,916 | 41,388, 73, 7,481, 0 | 41,248, 72, 7,454, 0 | 0 broken | 61 s |

In `link` and `hide` mode the 1,168 playable rows all play from R2 (`chassidus.torahlearningtools.com`): the 868 teacher files and 300 HM rows of a tier-A cluster that borrow a teacher file's R2 copy (the `gurari_crosswalk` rule of data-layer.md). otzer's `wp-content` PDFs (the source texts on class pages) stay in every mode; they are not audio.

<a id="guesses"></a>
## Every [G] in the mini-site specs, and what the builders found

| Spec | The guess | What the builders found |
|---|---|---|
| [baras.md](minisites/baras.md) | The about page's text and full name come from the owner | Written from what the catalog shows (no first name or biography is in the data); **draft, for owner review** ([owner-review.md](owner-review.md)). |
| [baras.md](minisites/baras.md), [gurari.md](minisites/gurari.md) (and concept-minisites.md "Data needs") | Where the teacher-catalog columns (`collection`, `track`, `part_ref`, `recorded_date`, sync `warnings`) come from | Settled in phase 0: detail rows carry a `teacher` object, so the mini-site build reads `dist/data/v1/` only (README "Contract decisions"). Upload dates came later (`drive_modified_at`, pipeline d1-3); catalog flags other than audio warnings are not in the contract. |
| [gurari.md](minisites/gurari.md) | About text and full name from the owner | Short bio from the catalog; draft for owner review. |
| [reb-yoel.md](minisites/reb-yoel.md) | The biography is not in the data | Written from public information (1930–2021, chief chozer, mashpia at Tomchei Temimim 770, editor of Sefer HaErchim Chabad); draft for owner review. |
| [english.md](minisites/english.md) | A subject with no `label_en` shows its Hebrew with a transliteration from a small hand list | No transliteration list was made: the framework shows `label_en` where the data has one and otherwise the Hebrew label in its own bidi isolate; the site's glossary (53 terms, `glossary.json`, draft for owner review) explains the words a newcomer meets. Still open if the owner wants transliterations. |
| [hemshechim.md](minisites/hemshechim.md) | The maamar order inside each hemshech is not in the data | Confirmed: no section sids and no printed order. `hemshechim/data/order.json` was made by hand from piece years, occasions and series order and checked against gurari's "על הסדר" folder and two HM courses (Samach-Vav 42 maamarim, Ayin-Beis 43); uncertain entries carry a "to check" flag. Draft for owner review. |
| [likkutei-torah.md](minisites/likkutei-torah.md) | The section order must be supplied as a list | Confirmed: `likkutei-torah/data/order.json`, generated once and edited by hand, in Chumash order; open points (the Pekudei additions, Parshas Zachor, Shoftim with no sid, Vezos HaBerachah, the folded Megillah and Shir HaShirim sids) are listed in its README. Draft for owner review. |
| [maamarim.md](minisites/maamarim.md) | A readable Hebrew slug vs a hash | The framework chose the 10-hex hash of `piece_sid` (`/maamarim/m/<key>/`), with the ד"ה in the title. |
| [niggunim.md](minisites/niggunim.md) | The Yiddish- and English-library Heichal Negina trees may be the same recordings twice | Confirmed: two editions of one collection (no shared audio URL, lengths a few seconds apart). The build pairs 18 sub-collections and 230 tracks; mixes and kinds show each pair once, album pages keep both editions and link each other (`niggunim/test/acceptance.md`). |
| [concept-minisites.md](concept-minisites.md) theming | `::part()` names in the specs are illustrative | Builders used the real names from Web Awesome's `custom-elements.json` and put card rules on the host or `body`; the per-site AA check passes in both schemes. |

## yomi's Today hero: `check:yomi-today`

`npm run check:yomi-today` ([../minisites/test/yomi-today.pw.ts](../minisites/test/yomi-today.pw.ts)), after `npm run build:mini -- --site yomi`, opens the four cycle pages in Chromium with the clock fixed at 11 Dec 2026 noon New York (1 Teves 5787) and checks the Today hero: the cycle's cards in their own Play-all queues, the date line, Yesterday · The whole day · Tomorrow, the outline entry marked as today, the month grid's today cell, the whole-day import on `/yomi/` and the no-script link. Chromium: `TLT_CHROMIUM`, else Playwright's own, else the newest `chromium-*` under `PLAYWRIGHT_BROWSERS_PATH` (as `check:mini`), so it runs where only an older Chromium is preinstalled. See [minisites/yomi.md](minisites/yomi.md) "Today on each cycle page".

**2026-12-18, chasidut.net ingest: baseline raised by hand (owner decision, deferred).** Adding chasidut.net's ~10,600 recordings made four archive pages taller than R1 allows, with no data error: `/calendar/kislev/19` (`page-subject page-calendar`, 0 → 1), `/series` (`page-series-index`, 0 → 1), and page 2 of two speaker slices, Gourarie maamarim and Wechter Likkutei Sichos (`page-slice`, 1 → 2). The owner looked at rendered screenshots (19 Kislev about 2.1 screens at 1280×900, `/series` 1.4 with its groups closed). Both are grouped, with a speaker table, closed speaker groups and a sefer index, not long flat lists, so the fix is deferred and the three cells were raised in `test/consumable.baseline.json`. `--update` never raises a cell, so this was a hand edit. Lower them again when these pages get a layout pass. **Superseded on 2026-12-18**: with R1 at 2,400 (owner decision #16) all four pages pass, and `--update` lowered the three cells to 0.
