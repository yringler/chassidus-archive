# reb-fishel: Reb Fishel Oster

His own site at `/reb-fishel/` (spec: `sites/docs/minisites/reb-fishel.md`). Built with
`npm run build:mini -- --site reb-fishel` from `sites/`.

## Selection

`{"speaker": 60}`: 587 recordings, 396 h (all HM). Every row is in exactly one course
(`modules/lib.ts` `courseOf`, fields only; the HM series and category ids are in `site.json`,
home route `params.courses`). The Yiddish column of the home page is exactly his yi rows (297),
the English one his en rows (290).

## Routes

| Route | Module | |
|---|---|---|
| `/` | `site:home` | hero; two facing columns (Yiddish rtl, English ltr) with each course's count; start here |
| `/weekly/` | `site:weekly` (`index`) | chumash → parsha outline (a `[data-grid]` index); links to yom tov and the second folder |
| `/weekly/:parsha/` | `site:weekly` (`parsha`) | the parsha's maamarim (`piece_sid`) as one course; the same maamarim in the second folder; prev/next. Target of `/reb-fishel/today` |
| `/weekly/yom-tov/` | `site:weekly` (`yomtov`) | weekly rows with no `parsha`, by `section` |
| `/weekly/folder/` | `site:weekly` (`folder`) | HM's "שיעורים מיוחדים": by sefer (`Piece.owner`), then maamar (`#m-…` anchors) |
| `/maamarim/`, `/maamarim/:unit/` | `site:maamarim` | English classes (`units`; a row in two classes goes to the one holding its maamar) by the maamar's year; one class as a course |
| `/likkutei-sichos/` | `site:sichos` | by volume section, then the unsorted rest in HM order |
| `/farbrengens/`, `/:year/` | `timeline` | |
| `/sefarim/tanya/`, `/sefarim/derech-mitzvosecha/` | `course` | series 614 and 19341 |
| `/more/` | `site:more` | the rest, by genre |
| `/about/` | `prose` | **draft, for owner review** (no biography: the owner supplies one) |

`modules/maamarim.ts` reuses reb-yoel's `othersHref` for the link to the `maamarim` site.

## Hand-made content (draft, for owner review)

- `content/about.{en,he}.md`.
- The door labels and sub-lines and the "start here" picks in `site.json`.

## Not done (waits on data; see the spec's "Data gaps")

- `/weekly/years/<year>/` (needs a `shiur` field with the year and number).
- Likkutei Sichos by volume and parsha for the 93 rows with no section.
- The second folder's second uploads are not marked, so the total counts them.
