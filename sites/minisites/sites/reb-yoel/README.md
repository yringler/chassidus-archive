# reb-yoel: Reb Yoel Kahn

The mini-site at `/reb-yoel/` (spec: [../../../docs/minisites/reb-yoel.md](../../../docs/minisites/reb-yoel.md)): everything he taught, by sefer and maamar, by sugya, his chazaras and farbrengens, with his long series as courses. Look: a yeshiva notice board (black on white, Secular One headlines, hard rules and offset shadows, one red for the playing item).

Build: `npm run build:mini -- --site reb-yoel` (in `sites/`). Acceptance notes: [test/acceptance.md](test/acceptance.md).

| file | what |
|---|---|
| `site.json` | identity, `select: {"speaker": 8}`, routes; every teacher-specific value is here |
| `theme.css` | the notice-board look; nothing in it names the teacher |
| `content/about.{en,he}.md` | the about page. **Draft, for owner review**: the biography paragraph (dates, roles) is written from public information and must be checked by the owner (spec [G]) |
| `modules/` | site modules, written for any single-teacher site (below) |
| `test/` | `acceptance.md`, `outbound.json`; `shots/` is gitignored |

## Pages

| route | module | what |
|---|---|---|
| `/` | `site:home` | hero, continue listening, six doors, the long courses (complete cycles first) |
| `/sefarim/`, `/sefarim/:key/` | `site:index` (by work) | numbered board of his sefarim; a sefer with a `toc` route links there, the rest to a shelf |
| `/sefarim/tanya/` … `/:n/` | `site:toc`, `site:section` | Tanya by chapter; likewise Sefer HaMaamarim Melukat by part and Derech Mitzvosecha by mitzvah |
| `/courses/`, `/courses/:series/` | `site:courses`, `site:course` | the 30 series of 10 h or more, ordered, with hours, progress and the "Complete cycle" badge |
| `/maamarim/`, `/maamarim/:piece/` | `site:maamarim`, `site:piece` | his maamarim by Rebbe (or sefer) and year; "+N" links to the same maamar in `/maamarim/` |
| `/sugyos/`, `/sugyos/:key/`, `/sugyos/all/` | `site:index` (by topic), `site:plus` | the sugya index; `/concepts/` (HM נושאים) and `/more/` (filed nowhere else) hang off it |
| `/farbrengens/`, `/:year/` | `timeline` | the farbrengens he held, by year, then month |
| `/chazara/`, `/:year/`, `/undated/` | `site:chazara` | his reviews of the Rebbe's farbrengens (`genre:chazara`, owner decision 20): by the year of the farbrengen, then the farbrengens in calendar order under their months; the ones with no day, year or name under headings that say so |
| `/niggunim/`, `/niggunim/albums/…` | `site:plus` over `queue` | shuffle, or by album |
| `/about/` | `prose` | |

## Site modules

All read their behaviour from route params; none names Reb Yoel.

| module | does |
|---|---|
| `site:home` | framework `home` + `courses: {title, min_hours, complete, limit, href}` after the doors; drops "· 1 teachers" |
| `site:courses` | the courses board: series with `min_hours` or more, `complete` ones first, big hours figure, language, local progress (the framework's `[data-ms-course]` counter over an id shard per course) |
| `site:course` | framework `course` (`by: "series"`) limited to the same long series, with cleaned titles, the complete badge in the header; `order: "section"` is the framework's (below) |
| `site:index` | a numbered board of one facet (`by: "work" \| "topic"`, `where`, `min`, `skip`, `first`, `extra`) and, on a `:key` route, the framework `shelf` for each value it links to. With `maamar: "/maamarim/:piece/"`, a value over 400 classes (Sefer HaMaamarim, 748) becomes an outline by decade, each decade page listing its maamarim (linking the maamar's page where it holds exactly the classes counted) |
| `site:chazara` | the chazaras (`where`) by the farbrengen each reviews (`RecordingDetail.farbrengen`: `key`, `days`, `label`, `label_he`); `intro` and `links` under the index's heading |
| `site:toc`, `site:section` | framework `toc` / `section` with `drop` (leave out `piece:*` children), named cells in natural order, work-name prefixes stripped from cell labels, cleaned series headings, and a class's parts kept together |
| `site:maamarim`, `site:piece` | the maamarim board by owner (`owners` order) and year, `drop`, `where`; `others` + `others_key` build the link to the sister site |
| `site:plus` | any framework module (`inner`) with a line of `links` under its heading |
| `lib.ts` | shared helpers: `seriesLabel` (HM category paths and otzer labels cleaned for display), `longCourses`, `courseBoard`, `oneTeacher` |

Two data quirks the modules handle, both worth fixing in the data layer some day: series were ordered by `part_no`, which is the part *within a chapter*, so the Tanya phone classes would play chapter 10 before chapter 6 (fixed in the data: since pipeline d1-4 both HM and otzer series on sections are in section order (`Series.order`), including Reb Yoel's otzer Tanya series 1004847 and 1006718, so `/courses/:series/` no longer passes the framework course's `order: "section"`; the build with and without it was byte-identical); and many HM category names were parsed as maamarim (`piece:none:*`, niggun albums, farbrengen dates), which `drop` and `where` keep off the maamarim board.

## How to make a site for another teacher

1. Find his speaker id and his footprint: `speakers.json` in `dist/data/v1/` has `id`, `name_he`, `name_en`, counts. Look at his rows' `work`, `genre`, `topics` and `series_id` to see which doors make sense (a teacher with no farbrengens or niggunim drops those routes).
2. Copy this folder to `minisites/sites/<slug>/` (all of it: the modules are generic) and delete `test/`.
3. In `site.json` change:
   - `slug`, `name`, `tagline` (at most 90 characters), `group` (`voices`);
   - `select` to `{"speaker": <id>}`;
   - the theme: `wa`, `brand_key` (try it with `node build/brand-scale.mjs '#hex'`), `fonts`; and rewrite `theme.css` for his own look (keep the `ry-*` rules, which style the site modules, or rename them consistently);
   - the home `doors` (their `sub` lines name his sefarim) and `courses.complete` (his complete cycles, if any; otherwise `[]`);
   - the `toc` / `section` routes under `/sefarim/`: one `site:toc` route per sefer he taught chapter by chapter, and a `site:section` route per part (a sefer with sub-parts, like Tanya, needs one section route per part). Sefarim without a toc route fall back to the `/sefarim/:key/` shelf automatically;
   - `/maamarim/` `owners` (group order) and `drop` (mis-parsed pieces: build once and read the board);
   - `/sugyos/` `where` / `first` to his topic tags, or drop the route and its door if he has none;
   - `/farbrengens/`, `/niggunim/`: keep or drop;
   - `/courses/` `min_hours` (10 suits a large teacher; 5 for a smaller one) and `order`.
4. Write `content/about.{en,he}.md`: a short factual bio from public sources, marked in the README as a draft for owner review.
5. Build, then compare the printed selection count with `speakers.json`'s `canonical` for him, run a link check, and take the shots (home and one inner page, en/he × light/dark).

Nothing outside the site folder changes. If a second teacher site copies these modules, that is the moment to propose promoting them (`site:index`, `site:courses`, the series-label cleaner) to the framework through `minisites/REQUESTS.md`.

## Content for owner review

- `content/about.en.md`, `content/about.he.md`: the biography paragraph (years 1930–2021 / תר"ץ–תשפ"א, chief chozer, mashpia at Tomchei Temimim 770, editor of Sefer HaErchim Chabad) is a **draft, for owner review**.
- Short hand-written lines in `site.json` (door subtitles, page intros, the tagline): drafts.
