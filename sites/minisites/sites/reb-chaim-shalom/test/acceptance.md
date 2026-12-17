# reb-chaim-shalom: acceptance (2026-12-17, rebuilt; data build in dist/data/v1)

Build: `npm run build:mini -- --site reb-chaim-shalom` → selection **8,318** recordings, 4,475 h (equal to `speakers.json` `total` for speaker 58); 777 index files incl. redirect stubs; CSS 20.8 KB gzip.

- Programs: Tanya 3,085, sefarim and maamarim 2,649, Tehillim 947, halacha 602, farbrengens 458, Hayom Yom 379, talks 198 (sum 8,318).
- Tanya grid 5769–5782; last full cycle 5779 (187 rows / 108 h) is the first Start-here door.
- Tehillim books 236 / 206 / 128 / 92 / 285; 149 chapter pages.
- Nine lists reach `page/2` (none past it), each with `data-paged-why`; listed in the spec.
- `typecheck`, minisites `test` (98), `test:checks` (22), `outbound:mini` (written), `check:pages` (0 over 2 pages), `check:links` (0 broken), `check:consumable` (0 cells in this site; mini at the baseline). `check:mini`: file counts pass; the `/today` redirects fail for every site under `wrangler dev` in this environment (this site has no `/today`).
- Shots (1280×900 @2x): home, `/tanya/`, `/tanya/5774/`, `/tehillim/`.

## Not done
- No biography (not in the data); the Start-here doors and the tefila order are editorial.
- Data gaps: see the spec, "Built 2026-12", "Open gaps".

## First build (2026-12-14, 1,555 rows)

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
