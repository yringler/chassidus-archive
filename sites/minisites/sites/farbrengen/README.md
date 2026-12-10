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
| `modules/sit.ts` | `site:sit`: `/sit/`, every complete farbrengen of an hour or more, paged |

**Events.** The framework's `ctx.events()` keys on the delivered day and the first HM path's leaf; here it would drop the 321 rows dated by month only and split speaker-less evenings filed under two HM trees. The site groups by (speaker, or the set of HM leaf categories for a speaker-less row) × the row's whole `cal` set × year: 731 events over the 1,923 HM rows, as the spec counts, plus 2 from the baras files (733).

**Dates.** The day is the occasion (`cal_role` "occasion" on all but 5 rows), shown as "For 19 Kislev"; the year is the one the source files the farbrengen under, labelled "(year as the source gives it)". Neither is called a recording date. Two baras files have no date or year (`/year/none/`).

**"Sit down"** is picked at build time (seeded by the data build id): the framework has no client-side random pick (requested in `minisites/REQUESTS.md`).

**Draft, for owner review:** `content/about.en.md`, `content/about.he.md`.

Acceptance notes: `test/acceptance.md`; outbound links: `test/outbound.json`.
