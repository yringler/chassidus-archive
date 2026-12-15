# wechter: acceptance (2026-12-14, real data in dist/data/v1, build d1-11)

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
