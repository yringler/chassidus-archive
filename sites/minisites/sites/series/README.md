# series: whole courses, first class to last

Mini-site at `/series/` (spec: [docs/minisites/series.md](../../../docs/minisites/series.md), package MS11). A catalogue of the long courses in the archive with honest sizes and a place-keeper.

Build: `npm run build:mini -- --site series` (from `sites/`). Checks: `node minisites/sites/series/test/check.mjs [--shots] [--progress]`; results in [test/acceptance.md](test/acceptance.md).

## What a course is

Since 2026-12-18 ([series.md "Built 2026-12"](../../../docs/minisites/series.md#built-2026-12)): canonical rows of hm, otzer and chasidut (no chasidut stubs or deleted pages). Since 2026-12-21 the site names these sources in `select.sources` (pinned without the @chassidus channel, a default source: `sources_note`), and `modules/lib.ts` reads them from there. A row with a `pass` belongs to its pass (one teacher's run through a work in one year, `RecordingDetail.course` of method `pass`); any other row to its series when that is a course (hm/otzer `kind` `series`; chasidut only `Series.shape` `course`). Two or more passes sharing `pass.cycle` are a **cycle**: one catalogue entry with its own page `/cycle/:cycle/`. All of it is computed at build time in `modules/lib.ts`:

- **Catalogue:** entries of 20 h or more (100: 96 series, 3 cycles, 1 pass). **Shorter courses:** 10 to 20 h (84), by sefer. Every series course of 10 h and every pass has a course page (243).
- **Order:** HM/otzer as before: the source's series order (`series.r`) regrouped by class (otzer `otzer_shiur_id`, HM first unit), parts by part number. chasidut series: in series order, a class per run of consecutive rows with one `RecordingDetail.course` (else one section of level `maamar`; else "No maamar or section in the data"), so a maamar taught again later is a class each time. A pass: `pass.pos`, under chapter headings (`section`).
- **Gaps:** within a class whose rows all carry a part number, a missing number is an empty dashed station; copies filed under another course are hollow stations linking to it. Not counted for chasidut series (part numbers restart per maamar) or passes.
- **Library:** an otzer group with more than 40 classes (`units`) is shown as a library (16).
- **Line colour:** FNV-1a of the series id (a pass: its cycle), mod 6.
- `site.json` `select` names the 20 h series ids and pass keys (`{"pass": [...]}`) so the registry counts them (9,716 recordings). The pages apply the rule themselves; the build warns when the list drifts.

## Progress

Course pages hold 200 listed classes each (gap and copy stations do not count), so every course is one or two pages (AGENTS.md "Pagination and counts"). A course over 200 classes whose classes fall in runs of 10 or more per volume (the row's deepest section, else its deepest work, as the archive's long series) gets a heading per run and a "Volumes" line on page 1 (`lib.ts` `courseVolumes`; today only `/series/c/1001575/`).

Progress is the framework's own heard set (`localStorage` `tlt:ms:series:done:<id>`, set by the player when a class plays to its end). The course counter is the framework's `[data-ms-course]` block over an id shard, so it counts every page.

Progress uses the framework's client hooks: next-up across pages with hours left (`data-ms-next`), "mark heard" toggles on the rail (`data-ms-marks`), sortable course tables (`table[data-ms-table]`) and the progress file on `/how/` (`prose` with `progress_file: true`; the file format is the one this site exported before, so old files import). What stays site-specific is in `client/series.js`, a small same-origin script that `modules/lib.ts` copies to `/series/_/series.<hash>.js`: the pace presets recomputed from what is left, and the home's "continue" row with the tables' "You" column. It only reads the framework store's keys. The catalogue's "no course matches both filters" note is CSS (`data-e` lists the empty pairs).

## Files

| file | what |
|---|---|
| `site.json` | identity, Shoelace theme, violet key `#5b3fd1`, select, routes |
| `theme.css` | spec tokens, the rails, the table/cards, no-script filters and pace presets |
| `modules/lib.ts` | courses, classes, gaps, labels, paging, shards, the client script copy |
| `modules/home.ts` | `/`: continue row, catalogue with filters, yearly cycles, teachers, shorter courses by sefer, what counts |
| `modules/course.ts` | `/c/:series/`: the rail, next-up, pace, gap legend, library; a pass's links to its cycle and his own site |
| `modules/cycle.ts` | `/cycle/:cycle/`: a teacher's yearly passes through one work |
| `modules/how.ts` | `/how/`: the prose page plus "What counts as a course" with counts by `Series.shape` |
| `modules/shelf.ts` | `/sefer/`, `/sefer/:work/`, `/teacher/`, `/teacher/:speaker/`: comparison tables |
| `modules/table.ts` | the shared course table |
| `client/series.js` | the browser script (above) |
| `content/how.{en,he}.md` | how progress is kept. **Draft, for owner review.** |
| `test/check.mjs`, `test/outbound.json`, `test/acceptance.md` | checks and their results |

## Owner review

- `content/how.en.md` and `content/how.he.md`: hand-written, draft.
- Chrome strings in the modules (labels such as "Next up", "Library", the pace sentence) in Hebrew: draft.
