# series: whole courses, first class to last

Mini-site at `/series/` (spec: [docs/minisites/series.md](../../../docs/minisites/series.md), package MS11). A catalogue of the long courses in the archive with honest sizes and a place-keeper.

Build: `npm run build:mini -- --site series` (from `sites/`). Checks: `node minisites/sites/series/test/check.mjs [--shots] [--progress]`; results in [test/acceptance.md](test/acceptance.md).

## What a course is

A course is one unified series (`series.json`, kind `series`, HM or otzer) with its canonical rows. All of it is computed at build time in `modules/lib.ts`:

- **Catalogue:** courses whose canonical rows sum to 20 h or more (74 on the 2026-12-10 data). **Shorter courses:** 10 to 20 h (48). Both get a course page.
- **Order:** the source's series order (`series.r`) is "part number, then id", which interleaves classes (every part 1, then every part 2). The site regroups it: otzer rows by class (`otzer_shiur_id`), HM rows by their chapter category (first unit); classes in order of first appearance, parts by part number.
- **Gaps:** within a class whose rows all carry a part number, a missing number is an empty dashed station. A part whose recording is a tier-A copy of a row filed under another course is a hollow dotted station linking to it, so it is neither counted twice nor called missing. Classes the source does not number show "–". On the current data no class has a true gap.
- **Library:** an otzer group with more than 40 classes (`units`) is shown as a library: each class is its own short course with its own counter (16 of the 122).
- **Line colour:** FNV-1a of the series id, mod 6, picks one of `--ms-line-1…6`.
- `site.json` `select` lists the 74 series ids so the registry card counts the catalogue (6,916 recordings). The pages do not use that list: they apply the 20 h rule themselves, and the build warns if the list and the rule disagree.

## Progress

Progress is the framework's own heard set (`localStorage` `tlt:ms:series:done:<id>`, set by the player when a class plays to its end). The course counter is the framework's `[data-ms-course]` block over an id shard, so it counts every page.

What the framework could not do from a site module (export/import, next-up across pages, pace from what is left, "mark heard", the continue row, table sorting) is in `client/series.js`, a small same-origin script that `modules/lib.ts` copies to `/series/_/series.<hash>.js` and every page loads from `<main>`. It reads and writes only the framework store's keys. It is a workaround, filed in `minisites/REQUESTS.md` (MS11) to become a shared feature.

## Files

| file | what |
|---|---|
| `site.json` | identity, Shoelace theme, violet key `#5b3fd1`, select, routes |
| `theme.css` | spec tokens, the rails, the table/cards, no-script filters and pace presets |
| `modules/lib.ts` | courses, classes, gaps, labels, paging, shards, the client script copy |
| `modules/home.ts` | `/`: continue row, catalogue with filters, shorter courses |
| `modules/course.ts` | `/c/:series/`: the rail, next-up, pace, gap legend, library |
| `modules/shelf.ts` | `/sefer/`, `/sefer/:work/`, `/teacher/`, `/teacher/:speaker/`: comparison tables |
| `modules/table.ts` | the shared course table |
| `modules/how.ts` | `/how/`: prose plus the export/import box |
| `client/series.js` | the browser script (above) |
| `content/how.{en,he}.md` | how progress is kept. **Draft, for owner review.** |
| `test/check.mjs`, `test/outbound.json`, `test/acceptance.md` | checks and their results |

## Owner review

- `content/how.en.md` and `content/how.he.md`: hand-written, draft.
- Chrome strings in the modules (labels such as "Next up", "Library", the pace sentence) in Hebrew: draft.
