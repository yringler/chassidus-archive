# reb-meilich: Reb Meilich Zwiebel

The mini-site at `/reb-meilich/` (spec: [../../../docs/minisites/reb-meilich.md](../../../docs/minisites/reb-meilich.md)): his maamar courses, each as a whole course in order, by sefer. Look: a sefer open on a shtender (parchment, dark olive, David Libre and Heebo, shiurim as a margin gloss).

Build: `npm run build:mini -- --site reb-meilich` (in `sites/`). Acceptance notes: [test/acceptance.md](test/acceptance.md).

| file | what |
|---|---|
| `site.json` | identity, `select: {"speaker": 77}`, the doors' `where` expressions, "start here" picks |
| `theme.css` | the look |
| `content/about.{en,he}.md` | about page; the biography is left for the owner |
| `modules/lib.ts` | runs of a maamar (`runs`, `runName`), maamar titles, the two-copies note |
| `modules/home.ts` | title page, start here, doors, go deep |
| `modules/hemshech.ts` | `/samach-vav/`: his maamarim in the hemshech's order with their numbers |
| `modules/maamarim.ts` | `/rashab-5665/`, `/rebbe/`: a door's maamarim, grouped by decade or section, with tags |
| `modules/piece.ts` | `/m/:piece/`: a maamar's runs, each with an hours bar |
| `modules/tanya.ts` | `/tanya/` (chapters × courses) and `/tanya/:series/` |
| `modules/more.ts` | `/more/`: farbrengens by event, then the rest |

Everything reads fields (`piece_sid`, `units[]`, `Unit.run`, `Unit.title`, `series_id`, `Series.series_no`, `section`, `hemshech`, `hm_event`, `class_date`, `Piece.year`, `Piece.label_year`); nothing splits a title. Data gaps are listed in the spec.

## Content for owner review
- The "start here" picks and their reasons (`site.json`), door subtitles, intros and the tagline: drafts.
- The about page has no biography: the owner supplies it.
