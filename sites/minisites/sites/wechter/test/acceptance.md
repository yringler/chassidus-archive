# wechter: acceptance (2026-12-14, real data in dist/data/v1, build d1-11)

Build: `npm run build:mini -- --site wechter` → selection **820** recordings, 444 h; 247 pages (+ redirect stubs, 251 `index.html`); CSS 24.1 KB gzip; 5.8 MB.

## Selection against the spec

| Slice | Spec [V] | Build |
|---|---|---|
| All, `speaker(82)` canonical | 820 / 444.2 h | 820 / 444 h (`speakers.json` canonical 820) |
| Tanya / Maamarim door / Likkutei Sichos / Derech Mitzvosecha | 94 / 294 / 173 / 39 | same (the Likkutei Sichos toc header says 176: recording 1045681 counts under 17 volumes, data gap 3) |
| Yiddish talks / through the year / more | 142 / 364 / 99 | same; 82 day pages |

## Spec acceptance

- Home hero: 820 recordings, 444 hours.
- `/tanya/likkutei-amarim/1/`: 6 rows, the summary of chapters 1–5 first, then parts א–ה in order.
- `/likkutei-sichos/`: 31 volume cells; `/likkutei-sichos/v16/` has 20 rows.
- `find dist/mini/wechter -type d -name page`: none (no list is paged).

## Common checks

`npm run typecheck`, `npm test` (278 passed), `npm run build`, `outbound:mini`, `check:pages` (0 lists over 2 pages), `check:links` (0 broken), `check:consumable` (0 cells above the baseline; no failures in `mini/wechter`), `check:mini -- --no-shots` (all pass). Shots (home en light, home he dark, Tanya chapter 1, Likkutei Sichos v16) in `test/shots/`.

## Not done

- No parsha view: 122 rows carry `parsha`, but no framework shelf groups by parsha; the Yiddish page groups by genre.
- No "latest" page: no teaching date in the data (spec, data gap 4).
- About page biography: for the owner.
