# reb-chaim-shalom: acceptance (2026-12-14, real data in dist/data/v1, build 6643e28c6a227950)

Build: `npm run build:mini -- --site reb-chaim-shalom` → selection **1,555** recordings, 967 h; 304 pages (+ 404); CSS 24.5 KB gzip.

- Home total 1,555 / 967 h, equal to `speakers.json`'s canonical count for speaker 58.
- 23 courses (21 series of 5+ rows, classes 30612 Kuntres UMaayan and 30613 Yiddish Kuntres HaAvoda): 1,489 rows.
- Likkutei Amarim 1003566: 55 / 58 sections, chapters ascending in the built page.
- Every course page checked from the built HTML: each class's parts contiguous and ascending (23 of 23).
- Only `courses/1004111/page/2/` is paged (293 rows), with `data-paged-why`.
- `npm run typecheck`, `npm test`, `npm run build`, `outbound:mini`, `check:pages` (0 over 2 pages), `check:links` (0 broken), `check:consumable` (0 cells above baseline), `check:mini -- --no-shots` (all pass).
- Shots (gitignored `shots/`): home, courses, course 1003566, 1004111 (en dark), maamarim, sefarim, 722.

## Not done
- No biography (not in the data); the "Start here" doors and the tefila order are editorial drafts for the owner.
- The index card for "Voices" still says "three teachers" (left for the integrator: other speaker sites are being added in parallel).
