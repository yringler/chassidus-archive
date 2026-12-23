# farbrengen

Farbrengens of mashpi'im and elder chassidim, by date and by speaker (spec: `sites/docs/minisites/farbrengen.md`, package MS9; rebuilt to its "Replan 2026-12", then on 2026-12-22 to "Replan 2026-12-22": the @chassidus channel, and no page for a farbrengen of one recording).
Build: `npm run build:mini -- --site farbrengen` (from `sites/`).

| file | what |
|---|---|
| `site.json` | selection `genre:farbrengen` and not `speaker(87)` from the default sources (hm, otzer, chasidut, ytchassidus; yoelchazara is one too and has no farbrengen: a chazara is `genre:chazara`, owner decision 20), without `chasidut_stub` / `ytchassidus_stub` / `chasidut_deleted`, plus the three baras farbrengens recorded by his students (owner decision 3, `extra_sources: ["baras"]`); routes; `today` → `/day/:cal/` |
| `theme.css` | the spec's "table late at night" tokens (dark default), event rows, calendar, axis |
| `modules/_lib.ts` | site-local **events** (below), labels, the play-through block, the niggunim strip |
| `modules/home.ts` | `site:home`: the coming date (from `today.json`), "Sit down", the mashpi'im |
| `modules/day.ts` | `site:day`: `/day/<MM-DD>/` (years newest first; over 400 recordings, decade doors), `/day/<MM-DD>/<decade>/` and, for a decade over 400, `/day/<MM-DD>/<decade>/<year>/`, `/days/` (month grid), `/month/<MM>/`, `/days/other/` |
| `modules/who.ts` | `site:who`: `/who/<speaker id>/` by year (over 400 recordings, decade doors; a link to the speaker's own site), `/who/<speaker id>/<decade>/`, `/who/none/` ("Not in the speaker list": first the names the titles give, `chasidut.speaker_name` or `ytchassidus.speaker_name`, one block per name; then the farbrengens with no name, by year) and `/who/` |
| `modules/year.ts` | `site:year`: `/year/<yyyy>/` by month, `/year/none/`, and the `/years/` axis |
| `modules/event.ts` | `site:event`: `/e/<key>/`, one farbrengen of two recordings or more played through ("Part 4 of 15 · from 1:02:10"); writes `_/data/moved.json`, which the Worker reads to send the address of a page that is gone to the recording's row on its date's page |
| `modules/sit.ts` | `site:sit`: `/sit/` (the random button, the whole list by speaker, and eight length bands) and `/sit/<band>/` |

**Events** are the framework's `ctx.events()` (`build/derive.ts` `deriveEvents`): a row's `event.key` where the data gives one (every chasidut.net and channel farbrengen), else the HM rule: (speaker, or the set of HM leaf categories for a speaker-less row) × the row's whole `cal` set × year. 2,627 events over 4,484 rows (2026-12-22), 1,814 of one recording: those are rows that play in place (`eventList`), not pages. Keys and URLs (`/e/<year>-<date>-<speaker>/`) are the framework's.

**Dates.** The day is the occasion (`cal_role` "occasion" on all but 5 rows), shown as "For 19 Kislev"; the year is the one the source files the farbrengen under, labelled "(year as the source gives it)". Neither is called a recording date. Two baras files have no date or year (`/year/none/`).

**"Sit down"** picks in the browser (`data-ms-random`): one tap opens a random complete farbrengen of an hour or more that plays on the site (every part has `play`) and starts it: its page, or its row on its length page. The links are in `_/data/sit.json`; `/sit/` lists them under "Or choose one"; without script the button goes to `/sit/`. The band pages list every such evening, marking those that do not play here.

**Fonts.** Bitter for Latin headings, Miriam Libre for Hebrew, Alef for the body.

**Draft, for owner review:** `content/about.en.md`, `content/about.he.md`.

Acceptance notes: `test/acceptance.md`; outbound links: `test/outbound.json`.
