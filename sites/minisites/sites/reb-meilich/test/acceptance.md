# reb-meilich: acceptance (2026-12-14, real data in dist/data/v1, build 6643e28c6a227950)

Build: `npm run build:mini -- --site reb-meilich` → selection **572** recordings, 319 h; 47 pages; CSS 23.4 KB gzip; 1.4 MB.

## Against the spec
- Home: archive total 572 / 319 h (`Speaker.total`); doors 219 + 73 + 204 + 55, "more" 21; sum 572.
- `/samach-vav/`: 10 maamarim at nos. 1, 7, 8, 11, 12, 13, 14, 19, 26, 33 of 42; gaps stated; links to `/hemshechim/samach-vav/` and each maamar's hemshechim page.
- `/rebbe/`: 19 maamarim by decade, Melukat volume tags; 5 rows with no piece under their own heading.
- 35 maamar pages; runs per page from `units[]`; no recording id twice on any page (script over all 47 pages).
- Not met until gap 1 is fixed: the same shiur can appear once as HM and once as otzer, under separate labelled runs, with a note on every such page.

## Checks (in `sites/`)
typecheck, `npm test` (278), `npm run build`, `outbound:mini` (36 links), `check:pages` (0 over 2 pages), `check:links` (0 broken), `check:consumable` (0 cells above baseline), `check:mini -- --no-shots` (MF3 pass); `find dist/mini/reb-meilich -type d -name page` empty.

## Shots
`test/shots/` (gitignored): home, samach-vav, a maamar (Kimei Tzeis'cha), tanya, rebbe, more, course 686; en light and he dark, 1280 wide, deviceScaleFactor 1.
