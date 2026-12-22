# yomi: acceptance (MF1, 2026-12-10, real data in dist/data/v1)

Build: `npm run build:mini -- --site yomi` → selection **5,268** recordings, 1,485 h; 477 pages; CSS 21.6 KB gzip; 22.4 MB.

## Selection against the spec

| Cycle | Spec [V] | Build |
|---|---|---|
| All daily genre | 2,898 / 595 h | 2,898 / 595 h |
| Daily Tanya yi / en | 744 / 743 | 744 / 743 (773 leap, 714 regular) |
| Hayom Yom | 413 | 413 |
| Sicha Yomi (speaker 215) | 990 | 990 |
| Rambam, R' Schwartzberg + R' Rubin | 1,000 + 1,005 sids | 1,017 + 1,018 rows (2,035) |
| Sefer HaMitzvos | 339 | 339 |

The site total is 2,898 + 2,035 + 339 = 5,268: the Rambam and Sefer HaMitzvos rows must be in the selection for the today cards and shelves to reach them, so the registry card shows 5,268, not 2,898.

## Spec acceptance

- `/yomi/today` (Worker, `localParts` + `effectiveDate` + today.json): New York 23:00 on 10 Dec 2026 → 11 Dec → `/yomi/d/04-01/` (1 Teves 5787); Jerusalem 07:00 on 11 Dec → `/yomi/d/04-01/`. Adar I 5787 → `/yomi/d/13-03/`, Adar II → `/yomi/d/06-05/`.
- Leap/regular: on all 385 day pages the first Yiddish and first English Tanya row belongs to the cycle of that day's next occurrence (e.g. `/d/03-30/` 30 Kislev 5787, leap; `/d/01-10/` 10 Tishrei 5788, regular). The other cycle's rows follow, labelled. *Superseded by "Tanya Yomi portions" below: 10 Tishrei 5788 is in the leap cycle begun 19 Kislev 5787.*
- Every `/yomi/d/<MM-DD>/` page (385, including Adar I) has a Tanya card with both a Yiddish and an English run.
- "Play all" on `/yomi/d/03-30/` plays the 7 Tanya rows and moves on to Hayom Yom with no tap.

## Common checks

1. Counts above. 2. 32,505 internal hrefs; one broken (`/yomi/d/06-30/`, framework, REQUESTS #3); outbound in `outbound.json`. 3. `wa-theme-awesome wa-palette-bright wa-brand-green`, key #0e9f6e, Rubik, cycle colours on the cards; shots in `shots/` (today and 30 Kislev, en/he × light/dark). 4. Every row has a Source link; today, day, Tanya, Rambam and Sefer HaMitzvos pages: first row plays, seeks, resumes. 5. Tab reaches the play-all button, chips, rows and the player; AA passes. 6. 477 pages against ~400 [E]; 22.4 MB. 7. Only `sites/yomi/`, `sites/tanya/` and REQUESTS.md lines.

## Not done

Streak row, remembered language choice, cycle-only cards, calendar dots and the desktop calendar-beside-the-column layout (filed or left; see `../../tanya/test/acceptance.md` for the request list). Sefer HaMitzvos stays a shelf: the luach's `learning` has no Sefer HaMitzvos schedule.

**Data d1-3.** The day routes are `site:day` (`../_lib/day.ts`: the framework `today` plus the day's named days from the luach's `events`, and the Rambam cards' portion by Hebrew halachos names, `halachos[].label_he`, in both interface languages); the calendar is `site:calendar` (the framework `calendar`, shown `site:day` as `today` so its date links stay). See REQUESTS.md.

## Pagination (2026-12-10, owner's rule: 200 a page, no list past 2 pages)

`/tanya/` (1,487), `/sicha/` (990) and `/rambam/` (2,035) are `site:daily` (`modules/daily.ts`). Tanya and Sicha: an outline of the 13 months (Tanya 60–176, Sicha 26–103), each month page with a heading per day (count of the rows under it, and a separate "The whole day" link to `/d/<MM-DD>/`, which holds every cycle of the day and so is never a count's link). Rambam: the 14 books (86–288), each with halachos headings in the Rambam's order (rambam's `lib.ts`); 12 rows on no book stay inline. `/hayom-yom/` (403): `site:daily` with `outline: ["month"]` (29–88; corrected 2026-12-11: it is `site:daily`, not `shelf`). Before: Tanya by teacher, Sicha by year (framework defaults). 448 pages; every outline count equals its page; largest page `/rambam/zemanim/` 303 KB.

## Tanya Yomi portions (data d1-10, 2026-12-11)

The Daily Tanya card is `match: "learning:tanya-portion"` with `cycle: "match"` and `chapters.href` for the five Tanya works (site.json). Build: `npm run build:mini -- --site yomi,tanya` on real data → yomi 450 pages, 22.1 MB.

- Cycle from the luach portion (`DayCopy.tanya_cycle`), never the date's own year: `/d/03-30/` (30 Kislev 5787) leap, `/d/01-10/` (10 Tishrei 5788) leap (cycle begun 19 Kislev 5787), `/d/03-19/` (19 Kislev 5788) regular. Unit test: `build/test/tanya-yomi.test.ts` (30 Kislev 5787 → leap, 1 Tishrei 5788 → leap, synthetic luach days).
- All 385 `/d/<MM-DD>/` pages carry the portion block: "The day's portion: Middle of Likkutei Amarim, Chapter 4 · Leap year" (part from `portion.chapters[].part`, chapter names from the chapter and work subjects), and "The whole chapter: <chapter on /tanya/> · N recordings in the archive" (N = `Subject.total.recordings`, linking the archive chapter page, which shows that number). The card's rows are exactly `portion.r` (one Yiddish, one English). `/d/02-10/` spans two chapters (End of Igeres HaKodesh 26 · Start of 27) and lists both under "The whole chapters".
- `/tanya/<MM>/` rows carry the part of the chapter(s) their portion is (`tanya_portion.chapters`).
- Consumable: `site:day` R1 failures 91 (baseline 93); no list past 2 pages; `outbound.json` regenerated (links to `/tanya/<work>/<n>/` and archive chapter pages); `check:links` 0 broken.

## Today on each cycle page (2026-12-11)

Build `npm run build:mini -- --site yomi`: 450 pages. Checks (`npm test` runs `build/test/today-hero.test.ts`; `npm run check:yomi-today` runs the browser checks, clock 11 Dec 2026 noon America/New_York):

- `/tanya/`, `/hayom-yom/`, `/sicha/`, `/rambam/` open with `section.ms-today-hero` after the page's h1 and before the outline, `data-ms-today-card` = `tanya`, `hayomyom`, `sicha`, `rambam3 rambam1`; without script a link to `/yomi/today#card-<first key>`.
- In the browser on 1 Teves 5787: `<html data-cal="04-01" data-month="04">`; each hero holds its cards (Rambam two), each in its own `data-ms-queue` with one Play all that plays that card; the date line (1 Teves, Rosh Chodesh, Chanukah day 7); Yesterday `/yomi/d/03-30/#card-<key>`, The whole day `/yomi/d/04-01/#card-<key>`, Tomorrow `/yomi/d/04-02/#card-<key>`; the outline marks Teves (`/tanya/04/`, `/hayom-yom/04/`, `/sicha/04/`) and for Rambam Sefer Kedushah and Sefer Mishpatim, each `aria-current` with a "Today" badge; `/tanya/04/` marks the 1 Teves grid cell; `/yomi/` still imports the whole day (its h1 turned into a paragraph: one h1 a page).
- No duplicate id on a cycle page after the hero fills (the 12 Rambam rows in no book are also in the three-chapter card on 13 and 16 Kislev, 29 Teves and 3 Shevat); each card shows a language group open; the hero's labels switch with the language toggle and back; on 30 Shevat 5788 (27 Feb 2028, a regular year) Tomorrow is `/yomi/d/06-01/`, not `/yomi/d/13-01/`.
- Heights with the hero filled, 1280×800: `/tanya/` 1,390, `/hayom-yom/` 1,329, `/sicha/` 1,451, `/rambam/` 3,089 (2,028 before the hero). `npm run check:heights -- --only mini` samples by static weight and did not pick these four; its yomi results are unchanged pages (day pages and long month lists). `check:links` needs the full build (dist/home) and was not run.
- All 385 day pages have `#card-tanya`. "In the list" links: Tanya 385/385, Hayom Yom 384/384, Sicha 368/368, Rambam one chapter 385/385, three chapters 377/385 (the 8 days of the Rambam's introduction, which the book list holds under "Other"); 1,899 links, every one landing on an existing anchor.
- `/sefer-hamitzvos/`: no hero; a note under the title ("Today's portion isn't in this site's calendar yet: browse by mitzvah") linking to `/yomi/`.
- The rambam site (same `_lib/day.ts`) builds byte-identical apart from the shared CSS and bundle hashes.

## The @chassidus channel (2026-12-22, data build `ecb833bca9a7d81a`)

- Selection 7,554 recordings, 1,721 h: 7,572 less 18 channel stubs. Hayom Yom 2,698 (was 796), by seven teachers with ten recordings or more and a few strays.
- On each of the 385 day pages the Hayom Yom card has one class in front, R' Seligson's on 384; 30 Cheshvan falls to R' Katzman (`build/test/today-hero.test.ts`). `check:yomi-today` presses Play all and reads the player's queue: one Hayom Yom, before and after choosing R' Altein; the choice survives a reload; a day the chosen teacher lacks says so and plays the next.
- `/hayom-yom/teachers/`: each count opens exactly those recordings, here or on the teacher's own site (`build/test/hayom-yom.test.ts`).
