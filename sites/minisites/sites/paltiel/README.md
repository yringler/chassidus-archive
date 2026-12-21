# paltiel: Reb Yossi Paltiel

The mini-site at `/paltiel/` (spec: [../../../docs/minisites/paltiel.md](../../../docs/minisites/paltiel.md)): the Chabad year month by month, each day with its farbrengens and classes; the parsha by chumash; farbrengens; maamarim by the year they were said; history and the Rebbeim; and every playlist of the @chassidus channel as a course. Look: a wall luach (indigo ink, calendar paper, gold for this month; DM Serif Display / Suez One, Source Sans 3 / Assistant). His own site, [Inside Chassidus](https://www.insidechassidus.org/), is in the footer of every page (site.json `footer_links`), and on the home hero (which reads the same address) and the about page (owner decision 2026-12-21).

Build: `npm run build:mini -- --site paltiel` (in `sites/`). Screenshots: `node minisites/sites/paltiel/test/shots.mjs` (home and `/year/`, light/dark × en/he, into `test/shots/`, gitignored; `SHOTS="name=/paltiel/path/,…"`, `FULL=1`; uses the installed Chrome, or `CHROME=<path>`; from Git Bash set `MSYS_NO_PATHCONV=1` when passing `SHOTS`).

| file | what |
|---|---|
| `site.json` | identity; `select: {"sources": ["hm","otzer","chasidut","ytchassidus"], "speaker": 42}` (ytchassidus named outright until it is a default source); routes; the door texts, room intros, and the playlist ids a room adds by hand |
| `theme.css` | the look |
| `content/about.{en,he}.md` | **draft, for owner review** |
| `modules/` | site modules (below) |
| `test/shots.mjs`, `test/outbound.json` | screenshots; links leaving the site (`npm run outbound:mini -- --site paltiel`) |

## Site modules

| module | does |
|---|---|
| `lib.ts` | playlists (`series_id`, `series_pos`), days of the year (`cal` with role occasion, calendar order from Subject `parent`/`ord`), farbrengens (`event.key`), rooms (a room's `where` plus its named playlists; `rest: true` = rows on no other room or the year page), door counts, the check that every row is on some page, the Inside Chassidus link |
| `site:home` | hero with his site, doors (each counts its page), the twelve-month strip, newest on the channel |
| `site:year` | `/year/` month cards, `/year/:cal/` one day: farbrengens by event, classes by playlist |
| `site:room` | one page of rows in closed groups `by` parsha (chumash → parsha), maamar (Torah Or, then the maamar's `year`), farbrengen (day → event) or playlist; the build fails if the groups do not add up |
| `site:series` | `/series/` playlists by `Series.shape`; `/series/:key/` one playlist with hours progress and mark-heard, grouped by chumash, month or class year when over 24 rows |

Nothing reads a title or a label's text. A row's year label is `class_date.taught_year` only (never the upload day).

## Hand-made content (draft, for owner review)

- `content/about.{en,he}.md`: the short bio and what is here.
- `site.json`: the door texts and room intros; the playlists the maamarim and history rooms add by id (data gap 5 in the spec).
