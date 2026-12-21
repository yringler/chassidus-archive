# reb-noson: Reb Noson Gurary

The mini-site at `/reb-noson/` (spec: [../../../docs/minisites/reb-noson.md](../../../docs/minisites/reb-noson.md)): unified speaker 47, Reb Noson Gurary, **not** Reb Moshe Eliyohu Gourarie (that is `gurari`). His farbrengens by occasion and year, his year by month and day, Tanya and Torah Or by chapter and parsha, his subjects (the Thirteen Principles, tefila), and his recordings by the year given. Look: the farbrengen table (slate header, copper rule, linen paper; Noto Serif Hebrew over IBM Plex Sans Hebrew).

Build: `npm run build:mini -- --site reb-noson` (in `sites/`). Shots: `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" SHOTS="home=/reb-noson/,year=/reb-noson/year/" node minisites/sites/reb-noson/test/shots.mjs` (light/dark × en/he into `test/shots/`, gitignored; `FULL=1` for full pages; in Git Bash set `MSYS_NO_PATHCONV=1 MSYS2_ENV_CONV_EXCL='*'`).

Selection `{"sources": ["hm", "otzer", "chasidut", "ytchassidus"], "speaker": 47}`: 281 recordings, 262.8 h, equal to `speakers.json` `total`. `ytchassidus` is named outright until it becomes a default mini-site source; then `sources` can go.

| file | what |
|---|---|
| `site.json` | identity (`name_from: "speaker"`), selection, routes; the home's "what" line, the start-here picks and the page intros are **drafts, for owner review** |
| `theme.css` | the look |
| `content/about.{en,he}.md` | **draft, for owner review**: no biography (the data has none); what the recordings are, and that he is not Reb Moshe Eliyohu Gourarie |
| `modules/` | site modules (below) |
| `test/outbound.json` | links leaving the site, from `npm run outbound:mini -- --site reb-noson` |
| `test/shots.mjs` | screenshots |

## Site modules

| module | does |
|---|---|
| `lib.ts` | a row's shelf (`genre:farbrengen`, else `work`, else `cal`, else subject), the year given (`class_date.taught_year`), a `cal` sid's month (`cal_kind`, `Subject.parent`) and calendar order, a row's heading on a month page, the farbrengens (occasion × year) |
| `site:home` | framework `home` hero and continue, the doors (each counts its page's rows), start here, the farbrengens' occasions with their years |
| `site:farbrengens` | one closed group per occasion, a heading per year |
| `site:year` | `/year/`: month tiles, the grid of days, the season-only rows; `/year/:month/`: rows by day, farbrengens first |
| `site:groups` | sefarim and subjects: labelled closed groups over one shelf, first match wins, a row in no group fails the build; `split` by section (Tanya) or by parsha, then maamar, then section (Torah Or, Likkutei Torah) |
| `site:years` | the year grid and one page per year given, by shelf |
| `site:list` | a short list with the year given (the English recordings) |

Nothing reads a title or a label's text.
