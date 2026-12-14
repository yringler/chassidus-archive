# reb-meilich: acceptance (2026-12-14, real data in dist/data/v1, build 6643e28c6a227950)

Build: `npm run build:mini -- --site reb-meilich` → selection **503** recordings, 282 h (pipeline d1-13: 69 otzer copies paired at tier A drop out; 572 / 319 h before); 46 pages; 1.4 MB.

## Against the spec
- Home: archive total 503 / 282 h (`Speaker.total`); doors 176 + 73 + 178 + 55, "more" 21; sum 503.
- `/samach-vav/`: 10 maamarim at nos. 1, 7, 8, 11, 12, 13, 14, 19, 26, 33 of 42; gaps stated; links to `/hemshechim/samach-vav/` and each maamar's hemshechim page.
- `/rebbe/`: 18 maamarim by decade, Melukat volume tags (`Subject.short`); every row on a piece.
- 34 maamar pages; runs per page from `units[]`, named and ordered by `Unit.run` ("Run 1 of 2"); no recording id twice on any page.
- Still not fully met (gap 1): copies paired at tier A are listed once; the tier B pairs that wait for a listen can still appear once as HM and once as otzer, under separate labelled runs, with a note on every such page.

## Checks (in `sites/`)
typecheck, `npm test` (278), `npm run build`, `outbound:mini` (36 links), `check:pages` (0 over 2 pages), `check:links` (0 broken), `check:consumable` (0 cells above baseline), `check:mini -- --no-shots` (MF3 pass); `find dist/mini/reb-meilich -type d -name page` empty.

## Shots
`test/shots/` (gitignored): home, samach-vav, a maamar (Kimei Tzeis'cha), tanya, rebbe, more, course 686; en light and he dark, 1280 wide, deviceScaleFactor 1.
