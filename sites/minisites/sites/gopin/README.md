# gopin: Reb Zalman Gopin

The mini-site at `/gopin/` (spec: [../../../docs/minisites/gopin.md](../../../docs/minisites/gopin.md)): his classes as a course catalogue in two tracks, Yiddish and Hebrew, with the Tanya coverage grid, the Samach-Vav gauge and Sefer HaMaamarim by year. Look: two columns of one page (David Libre over Heebo, a violet brand, ochre for Yiddish and violet for Hebrew everywhere).

Build: `npm run build:mini -- --site gopin` (in `sites/`). Shots: `SHOTS="home=/gopin/,tanya=/gopin/tanya/" node minisites/sites/gopin/test/shots.mjs` (light/dark × en/he into `test/shots/`, gitignored; `FULL=1` for full pages).

Selection `{"speaker": 40}`: 927 recordings, 732 h (spec [V] 927 / 731.6 h).

## Modules

All are site-local and read fields only; the joins they make are listed in `modules/lib.ts`.

| module | routes | does |
|---|---|---|
| `site:home` | `/` | framework `home` (hero, continue, doors) plus the two track doors, start here (`params.start`) and this season (one card per month, `hidden`; `theme.css` shows the visitor's month from `html[data-month]`) |
| `site:courses` | `/yi/`, `/he/`, `/courses/` | courses of one track (`params.lang`) or both, in `series_ord` order, with span, classes, parts, hours and progress; a track page also lists its rows in no course, by sefer, year and topic |
| `site:course` | `/courses/:series/` | one course's classes in order, each a closed group of its parts |
| `site:tanya` | `/tanya/`, `/tanya/:book/:n/` | the coverage grid; a chapter in two columns |
| `site:samachvav` | `/samach-vav/`, `/samach-vav/:maamar/` | the gauge over `hemshechim.json`; a maamar in two columns |
| `site:rashab` | `/rashab/`, `/rashab/:year/` | Sefer HaMaamarim by year section, maamarim by `piece_sid` |
| `site:work` | `/kuntres-haavoda/`, `/torah-or/` | works by section, classes in closed groups |
| `site:moadim` | `/moadim/`, `/moadim/:cal/` | days by month; a day in two columns |
| `site:inyanim` | `/inyanim/`, `/inyanim/:topic/` | rows with no work and no day, by topic |

Courses: a series' `r` resolved to canonical rows (the row, or a copy's `cluster.canonical`), series folded when their rows are the same or `links` says tier A; the first in `series_ord` names the course and gives its rows. Classes: the row's unit holding most of his rows.

## Draft, for owner review

- `content/about.{en,he}.md`: written from the catalog only (no biography); the owner supplies or approves a fuller text.
- The start-here list in `site.json` (Tanya ch. 1 in Hebrew, Tanya ch. 18 in Yiddish, Samach-Vav from its first maamar, Kuntres HaAvoda) and the door subtitles, intros and tagline.

## Not done

- No "latest" feed or order by date: the data has no recording dates for him.
- Data gaps (course membership of canonical rows, an unclustered copy in Tanya ch. 23, class language/work, classes titled with his name, Torah Or section nesting): spec, "Data gaps".
