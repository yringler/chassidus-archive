# reb-leibel: Reb Leibel Altein

The mini-site at `/reb-leibel/` (spec: [../../../docs/minisites/reb-leibel.md](../../../docs/minisites/reb-leibel.md)): his classes as a course of study. Tanya, the Rebbe Rashab's kuntresim, Hemshech Samach-Vav and maamarim of Sefer HaMaamarim as twelve courses in a learning order, with progress and "next in the curriculum"; then his sefarim, parsha and yom-tov classes, and farbrengens. Look: a seder limud pinned up in a zal (paper ground, ink blue, Frank Ruhl Libre headings).

Build: `npm run build:mini -- --site reb-leibel` (in `sites/`).

| file | what |
|---|---|
| `site.json` | identity, `select: {"speaker": 9}`, routes; the curriculum is the `/courses/` route's `params.curriculum` (courses of `courses.json`, in learning order) |
| `theme.css` | the look; nothing in it names the teacher |
| `content/about.{en,he}.md` | the about page; the biography line is a **draft, for owner review** |
| `modules/` | site modules (below) |
| `test/outbound.json` | links leaving the site, written by `npm run outbound:mini` |

## Pages

| route | module | what |
|---|---|---|
| `/` | `site:home` | hero, Start here, continue listening, seven doors (the six counted ones add up to every row) |
| `/courses/`, `/courses/:course/` | `site:courses`, `site:course` | the curriculum; one course page per item (a `courses.json` course, narrowed by `l` / `src` / `series` where it holds more than one, played as its series) |
| `/sefarim/`, `/sefarim/:key/` | `site:index` (by work) | board of his sefarim; a sefer with a page of its own links there, the rest to a shelf |
| `/sefarim/tanya/` … `/:n/` | `site:toc`, `site:section` | Tanya by chapter (chapters as a compact grid) |
| `/sefarim/samach-vav/` | `site:grouped` (`hemshech`) | the 42-maamar strip, his classes by maamar in hemshech order |
| `/sefarim/sefer-hamaamarim-rashab/`, `/sefer-hamaamarim-rayatz/`, `/torah-or/`, `/likkutei-torah/` | `site:grouped` (`piece`) | by maamar |
| `/sefarim/kuntres-*/` | `site:grouped` (`unit`) | by class |
| `/hayom-yom/`, `/:month/` | `site:hayomyom` | his 781 daily Hayom Yom classes by month and day: `../_lib/daily.ts`, shared with yomi and farkash |
| `/parsha/`, `/year/`, `/more/` | `site:grouped` (`parsha`, `cal`, `unit`) | classes on no sefer |
| `/farbrengens/`, `/:year/` | `timeline` | by year |
| `/about/` | `prose` | |

## Site modules

Copied from reb-yoel where they fit (`site:index`, `site:toc`, `site:section`, `lib.ts` `seriesLabel` / `oneTeacher`); new here: the curriculum (`lib.ts` `curriculum`, `site:courses`, `site:course`, `site:home`'s Start here) and `site:grouped`. None names the teacher, and none reads a title or label for structure: courses come from `courses.json` / `RecordingDetail.course` and `series_id`, groups from `piece_sid`, `hemshech.maamar` (+ `hemshechim.json`), `units`, `parsha`, `cal`, `l`, and names from subject labels, `Unit.title` and `Piece.label_he`.

| module | does |
|---|---|
| `site:courses` | the curriculum board, in runs of one work under the work's name |
| `site:course` | the framework `course` over each curriculum item's series, "Course n of 12", the years taught (`class_date`), and the courses before and after |
| `site:home` | framework `home` + `start: {title, note, items: [{course \| href, label?, sub?}]}` before the doors |
| `site:grouped` | one page of rows grouped by `piece`, `hemshech`, `unit` (a curriculum course, else the primary class), `parsha` (optionally nested by chumash), `cal` or `l`, with an index (or the hemshech strip) and links out per maamar |
| `site:index`, `site:toc`, `site:section` | reb-yoel's, less the decade outline; `site:toc` `grid: true` draws numbered parts as a compact chapter grid |

## Content for owner review

- `content/about.{en,he}.md`: the biography line.
- `site.json`: the curriculum's order and its notes, the Start here items, door subtitles, page intros and the tagline: drafts.
