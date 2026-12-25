# gopin: Reb Zalman Gopin

The mini-site at `/gopin/` (spec: [../../../docs/minisites/gopin.md](../../../docs/minisites/gopin.md)): his classes as a course catalogue in two tracks, Yiddish and Hebrew, with the Tanya coverage grid, the Samach-Vav gauge and Sefer HaMaamarim by year. Look: two columns of one page (David Libre over Heebo, a violet brand, ochre for Yiddish and violet for Hebrew everywhere).

Build: `npm run build:mini -- --site gopin` (in `sites/`). Shots: `SHOTS="home=/gopin/,tanya=/gopin/tanya/" node minisites/sites/gopin/test/shots.mjs` (light/dark × en/he into `test/shots/`, gitignored; `FULL=1` for full pages).

Selection `{"speaker": 40}` over the default sources (since 2026-12-22 with the @chassidus channel, since 2026-12-25 with the copied Drives, of which Mayonei Yisroel is most of his): 2,324 recordings, 2,396 h.

## Modules

All are site-local and read fields only; the joins they make are listed in `modules/lib.ts`.

| module | routes | does |
|---|---|---|
| `site:home` | `/` | framework `home` (hero, continue, doors) plus the two track doors, start here (`params.start`) and this season (one card per month, `hidden`; `theme.css` shows the visitor's month from `html[data-month]`) |
| `site:courses` | `/yi/`, `/he/`, `/yi/:area/`, `/he/:area/`, `/courses/` | courses of one track (`params.lang`) or both, in `series_ord` order, with span, classes, parts, hours and progress; a track page also links to its rows in no course, an area a page (`:area`: a sefer, farbrengens as a line each linking to `/farbrengens/`, the year, topics), with a group per series or channel playlist; the Samach-Vav rows there as an outline by maamar (`params.outline`) |
| `site:course` | `/courses/:series/` | one course's classes in order, each a closed group of its parts |
| `site:tanya` | `/tanya/`, `/tanya/:book/:n/` | the coverage grid; a chapter in two columns |
| `site:samachvav` | `/samach-vav/`, `/samach-vav/:maamar/` | the gauge over `hemshechim.json`, a row per course (and per chasidut.net series); a maamar in two columns, a subheading per course |
| `site:rashab` | `/rashab/`, `/rashab/:year/` | Sefer HaMaamarim by year section, maamarim by `piece_sid` |
| `site:work` | `/kuntres-haavoda/`, `/torah-or/` | works by section, classes in closed groups |
| `site:farbrengens` | `/farbrengens/`, `/farbrengens/:year/` | `genre:farbrengen` by year (`class_date.taught_year`), a page per year; in it a farbrengen (`event.key`) of parts under its heading, one of a single recording as its row, rows with no event as "Other farbrengens" of their year |
| `site:moadim` | `/moadim/`, `/moadim/:cal/` | days by month; a day in two columns, its farbrengens last in each, linked to `/farbrengens/` |
| `site:inyanim` | `/inyanim/`, `/inyanim/:topic/` | rows with no work, no day and not farbrengens, by topic |

Every two-column view (`lib.ts` `columnsHtml`) lists the rows with no language (`l` null: rows the audio check left for review) below the columns, rather than guessing a track.

Courses: the sources' own series (`series_method` `hm_series_label`, `hm_speaker_work`, `otzer_group`), each with the rows that list it in `series_ids` (a mirrored course's canonical rows by method `cluster`), series with the same rows folded; the first in `series_ord` names the course and gives its order. A chasidut.net pass (`pass.key`) is a course too, but none of his rows has one yet (chasidut/TODO.md item 2). A run (`lib.ts` `runs`): a row's course, else its chasidut.net series (a series with a `shape`), else none. Classes: the row's primary class (`UnitRef.primary`), titled by `Unit.title`.

## Draft, for owner review

- `content/about.{en,he}.md`: written from the catalog only (no biography); the owner supplies or approves a fuller text.
- The start-here list in `site.json` (Tanya ch. 1 in Hebrew, Tanya ch. 18 in Yiddish, Samach-Vav from its first maamar, Kuntres HaAvoda) and the door subtitles, intros and tagline.

## Not done

- No "latest" feed or order by date: about a fifth of his rows carry a stated year (`class_date`), nearly all chasidut.net (replan decision 7).
- His chasidut.net Samach-Vav and Shaar HaYichud classes are not courses: the data has no pass for them (chasidut/TODO.md item 2). They are one gauge row and series subheadings until it does.
- Data gaps still open (possible duplicates in Torah Or / Likkutei Torah, Torah Or parshiyos not nested under their sefer): spec, "Data gaps".
