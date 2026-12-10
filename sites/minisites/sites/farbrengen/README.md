# farbrengen

Farbrengens of mashpi'im and elder chassidim, by date and by speaker (spec: `sites/docs/minisites/farbrengen.md`, package MS9).
Build: `npm run build:mini -- --site farbrengen` (from `sites/`).

| file | what |
|---|---|
| `site.json` | selection `genre:farbrengen` and not `speaker(87)`, plus the three baras "secretly recorded" files (owner decision 3, `extra_sources: ["baras"]`); routes; `today` → `/day/:cal/` |
| `theme.css` | the spec's "table late at night" tokens (dark default), event rows, calendar, axis |
| `modules/_lib.ts` | site-local **events** (below), labels, the play-through block, the niggunim strip |
| `modules/home.ts` | `site:home`: the coming date (from `today.json`), "Sit down", the mashpi'im |
| `modules/day.ts` | `site:day`: `/day/<MM-DD>/` (years newest first) and `/days/` (dates by month, month-only farbrengens) |
| `modules/who.ts` | `site:who`: `/who/<speaker id>/` by year, `/who/none/` (no speaker named) and `/who/` |
| `modules/year.ts` | `site:year`: `/year/<yyyy>/` by month, `/year/none/`, and the `/years/` axis |
| `modules/event.ts` | `site:event`: `/e/<key>/`, one farbrengen played through ("Part 4 of 15 · from 1:02:10") |
| `modules/sit.ts` | `site:sit`: `/sit/`, every complete farbrengen of an hour or more, 200 a page (two pages) |

**Events** are the framework's `ctx.events()`, which now follows this site's rule: (speaker, or the set of HM leaf categories for a speaker-less row) × the row's whole `cal` set × year, every row in an event: 731 events over the 1,923 HM rows, as the spec counts, plus 2 from the baras files (733). Keys and URLs (`/e/<year>-<date>-<speaker>/`) are the framework's.

**Dates.** The day is the occasion (`cal_role` "occasion" on all but 5 rows), shown as "For 19 Kislev"; the year is the one the source files the farbrengen under, labelled "(year as the source gives it)". Neither is called a recording date. Two baras files have no date or year (`/year/none/`).

**"Sit down"** picks in the browser (`data-ms-random`): one tap opens a random complete farbrengen of an hour or more, whose page plays the whole evening. The pool is listed under "Or choose one"; without script the button goes to `/sit/`.

**Fonts.** Bitter for Latin headings, Miriam Libre for Hebrew, Alef for the body.

**Draft, for owner review:** `content/about.en.md`, `content/about.he.md`.

Acceptance notes: `test/acceptance.md`; outbound links: `test/outbound.json`.
