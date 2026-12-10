# kol-rabbeinu

The Rebbe's own recordings by date and year (spec: `sites/docs/minisites/kol-rabbeinu.md`, package MS2).
Build: `npm run build:mini -- --site kol-rabbeinu` (from `sites/`). Acceptance notes: `test/acceptance.md`.

| file | what |
|---|---|
| `site.json` | selection `speaker(87)` + the 161 speaker-less story clips (`rebbe_voice` + `story`), routes |
| `theme.css` | the spec's tape-archive tokens, the grid's heat scale, layout |
| `modules/_lib.ts` | shared helpers: farbrengen events (the framework's `ctx.events()`, one page per year + delivered day), the years × months grid, ribbon, month strip, the maamarim bridge |
| `modules/home.ts` | `site:home`: "On this day" (from `today.json`), ribbon, months, grid, shelves |
| `modules/day.ts` | `site:day`: `/day/<MM-DD>/` (every year, newest first) and `/calendar/` |
| `modules/year.ts` | `site:year`: `/year/<yyyy>/` (dates by month) and `/years/` |
| `modules/event.ts` | `site:event`: `/f/<yyyy>-<MM-DD>/`, one farbrengen played through |
| `modules/sichos.ts` | `site:sichos`: framework `shelf` with topic chips; topic pages for topics with ≥ 8 sichos |
| `modules/maamarim.ts` | `site:maamarim`: by year, with links to the classes in `maamarim` |

`year` in the data is the year of the text or event, not a recording date; every year page, the grid's caption and the about page say so.

**Draft, for owner review:** `content/about.en.md` and `content/about.he.md` (hand-written from the data's own facts).
