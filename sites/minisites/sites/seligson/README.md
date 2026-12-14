# seligson: Rabbi Michoel Seligson

His own site at `/seligson/` (spec: `sites/docs/minisites/seligson.md`). Built with
`npm run build:mini -- --site seligson` from `sites/`.

## Selection

`{"all":[{"any":[{"speaker":98},{"src":"zichronos"}]},{"not":{"has":["flags","zichronos_copy"]}}],"extra_sources":["zichronos"]}`:
1,314 recordings, 265 h. Two parts, kept apart on every page (`modules/lib.ts` `pool`):

- **Stories** (`src` = zichronos): 897 rows, of which 493 are counted recordings and 404 are pieces of one
  (`zichronos.piece_of`; never listed beside their full recording, `oneEach`).
- **His classes** (speaker 98 in hm and otzer): 417, grouped by `work`, else `genre` (`classGroups`).

## Routes

| Route | Module | |
|---|---|---|
| `/` | `site:home` | hero and credit, Today box, month tiles, his index's kinds, the shelves, his classes |
| `/year/`, `/year/:month/` | `site:year` | the year grid of story days; a month's stories (closed groups by day and season), then its classes |
| `/day/:cal/` | `site:day` | every luach day (target of `/seligson/today`) |
| `/index/`, `/index/:kind/`, `/index/:kind/:no/` | `site:index` | his index (`sources/zichronos-subjects.json`) |
| `/full/`, `/short/`, `/hebrew/` (+ `/a-z/`) | `site:shelf` | by length and language (`lang`, `zichronos.is_full`) |
| `/r/:id/` | `site:rec` | one story: parts with start times (`data-ms-seek`), description, where it is filed, links out |
| `/classes/` | `site:classes` | his classes by sefer; Hayom Yom as a month index |
| `/about/` | `prose` | draft, for owner review |

Other sites reuse `modules/lib.ts`: `sippurim` (`/sippurim/zichronos/`) and `_lib/stories.ts` (the
"Stories about this sefer" section on hemshechim, likkutei-torah, rambam and yomi).
