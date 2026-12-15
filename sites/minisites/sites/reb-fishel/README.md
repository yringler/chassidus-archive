# reb-fishel: Reb Fishel Oster

His own site at `/reb-fishel/` (spec: `sites/docs/minisites/reb-fishel.md`). Built with
`npm run build:mini -- --site reb-fishel` from `sites/`.

## Selection

`{"speaker": 60}`: 541 canonical recordings, 365 h (all HM; pipeline d1-13: 45 second uploads are
paired upstream, `hm_same_name`, and drop out). Every row is in exactly one course
(`modules/lib.ts` `courseOf`, fields only; the HM series and category ids are in `site.json`,
home route `params.courses`). The Yiddish column of the home page is 262 rows, the English one 279.

## Routes

| Route | Module | |
|---|---|---|
| `/` | `site:home` | hero; two facing columns (Yiddish rtl, English ltr) with each course's count; start here |
| `/weekly/` | `site:weekly` (`index`) | chumash → parsha outline (a `[data-grid]` index); links to yom tov and the second folder |
| `/weekly/:parsha/` | `site:weekly` (`parsha`) | the parsha's maamarim (`piece_sid`) as one course; the years taught (`class_date.taught_year`); the same maamarim in the second folder; prev/next. Target of `/reb-fishel/today` |
| `/weekly/yom-tov/` | `site:weekly` (`yomtov`) | weekly rows with no `parsha`, by `section` |
| `/weekly/folder/` | `site:weekly` (`folder`) | HM's "שיעורים מיוחדים": by sefer (`Piece.owner`), then maamar (`#m-…` anchors) |
| `/maamarim/`, `/maamarim/:unit/` | `site:maamarim` | English classes (`units`; a row in two classes goes to its primary one, `UnitRef.primary`; titles are `Unit.title`) by the maamar's year; one class as a course |
| `/likkutei-sichos/` | `site:sichos` | by volume (`Subject.level` `volume`, `Subject.short`), then by sicha (`piece_method` `ls_sicha`, `Subject.ord`) |
| `/farbrengens/`, `/:year/` | `timeline` | |
| `/sefarim/tanya/`, `/sefarim/derech-mitzvosecha/` | `course` | series 614 and 19341 |
| `/more/` | `site:more` | the rest, by genre |
| `/about/` | `prose` | **draft, for owner review** (no biography: the owner supplies one) |

`modules/maamarim.ts` reuses reb-yoel's `othersHref` for the link to the `maamarim` site.

## Hand-made content (draft, for owner review)

- `content/about.{en,he}.md`.
- The door labels and sub-lines and the "start here" picks in `site.json`.

## Not done (waits on data; see the spec's "Data gaps")

- `/weekly/years/<year>/`: 155 of 173 weekly rows now carry a `taught_year` (5782–5787), but no shiur number, so a year's page could not put its shiurim in order; the parsha pages say the years instead.
