# wechter: acceptance

## 2026-12-22: the @chassidus channel (data build `ecb833bca9a7d81a`)

- Selection 2,150 recordings / 1,090 h (HM 163, otzer 657, chasidut 802, the channel 528), every one on a page; 395 pages, 433 files.
- 19 courses, 4 of them channel playlists (`Series.shape` `course`).
- `/talks/short/`: 262 clips, two pages, by playlist then year.
- `check:consumable` 0 failures; no duplicate ids; 0 broken links or anchors; every page is linked (the 13 month pages of `/year/` were not before).

## 2026-12-17: the replan built (hm + otzer + chasidut, data build of 2026-12-17 23:07)

Build: `npm run build:mini -- --site wechter` → selection **1,609** recordings, 825 h (`speakers.json` `total` 1,609 / 825.1 h); 406 pages; CSS 19.5 KB gzip; 12.2 MB.

| Check | Result |
|---|---|
| Every selected row on some page (a `data-id` per row in the built HTML) | 1,609 of 1,609; none reached only through `/years/`, `/yiddish/`, `/year/` or `/day/` |
| Door counts equal the header of the page each opens | Tanya 114, Maamarim 336, Likkutei Sichos 258, On the parsha 596, Derech Mitzvosecha 58, Talks 418, Through the year 531 |
| `/talks/` parts | farbrengens 20, occasions 164, short 99, other 135 (= 418) |
| `/torah-or/megillas-esther/` | 36 rows (gone 2026-12-18: `/torah-or/` hands off to `/likkutei-torah/torah-or/megillas-esther/`, "his 36") |
| `/likkutei-sichos/` | 25 volumes; `/likkutei-sichos/more/` 80 rows |
| `find dist/mini/wechter -type d -name page` | `/yiddish/` (214), `/years/5777/` (274), `/years/5785/` (309), `/years/undated/` (223): two pages each |
| `npx vitest run minisites` | 16 files, 113 tests pass (with `test/modules.test.ts` and the select DSL's `lt` / `taught_year`) |
| `test:checks`, `check:pages`, `check:links`, `check:mini -- --no-shots`, `outbound:mini` | pass (0 lists over 2 pages, 0 broken links) |
| `check:consumable` | 0 cells above the baseline; no failure in `mini/wechter` |

Shots (1280 × 900, 2×): home, `/parsha/`, `/years/`.

## 2026-12-14 (real data in dist/data/v1, build d1-11; hm + otzer only)

Build: `npm run build:mini -- --site wechter` → selection **820** recordings, 444 h; 257 pages after review (+ redirect stubs); CSS 24.1 KB gzip; 5.8 MB.

## Selection against the spec

| Slice | Spec [V] | Build |
|---|---|---|
| All, `speaker(82)` canonical | 820 / 444.2 h | 820 / 444 h (`speakers.json` canonical 820) |
| Tanya / Maamarim door / Likkutei Sichos / Derech Mitzvosecha | 94 / 294 / 176 / 39 | same; each door's count equals the header of the page it opens (review, 2026-12-14: the Maamarim door now selects by `piece_sid`, as `/maamarim/` does; the Likkutei Sichos door also takes the 3 rows that carry only a volume `section`) |
| Yiddish talks / through the year / more | 142 / 364 / 99 | same; 82 day pages |

## Spec acceptance

- Home hero: 820 recordings, 444 hours.
- `/tanya/likkutei-amarim/1/`: 6 rows, the summary of chapters 1–5 first, then parts א–ה in order.
- `/likkutei-sichos/`: 25 volume cells; `/likkutei-sichos/v16/` has 19 rows in 4 sichos (24 Teves, Bo, Mishpatim, Purim), each in part order.
- `find dist/mini/wechter -type d -name page`: none (no list is paged).

## Common checks

`npm run typecheck`, `npm test` (278 passed), `npm run build`, `outbound:mini`, `check:pages` (0 lists over 2 pages), `check:links` (0 broken), `check:consumable` (0 cells above the baseline; no failures in `mini/wechter`), `check:mini -- --no-shots` (all pass). Shots (home en light, home he dark, Tanya chapter 1, Likkutei Sichos v16) in `test/shots/`.

## Not done

- No parsha view: 122 rows carry `parsha`, but no framework shelf groups by parsha; the Yiddish page groups by genre.
- No "latest" page: the courses board and course pages say the years taught (`class_date.taught_year`, 603 of 820 rows dated, all 5780–5785); a by-year page would hold two years.
- About page biography: for the owner.
