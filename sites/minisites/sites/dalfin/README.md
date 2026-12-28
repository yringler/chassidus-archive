# dalfin: Rabbi Chaim Dalfin

The mini-site at `/dalfin/` (spec: [../../../docs/minisites/dalfin.md](../../../docs/minisites/dalfin.md)): his daily class as one path of courses, Tanya by part and chapter, farbrengens by the day of the year, and talks on Chabad history and people in the rooms his playlists make. Look: a desk diary (cream paper, aubergine-grey cloth, a saffron ribbon for where the class is now; Fraunces, IBM Plex Sans Hebrew). His YouTube channel is in the hero, the footer and the about page.

Build: `npm run build:mini -- --site dalfin` (in `sites/`). Screenshots: `CHROME=<path> SHOTS="name=/dalfin/path/,…" node minisites/sites/dalfin/test/shots.mjs` (into `test/shots/`, gitignored).

| module | does |
|---|---|
| `lib.ts` | which rows are the daily class, a farbrengen or a talk; courses and their order; the rooms; the check that every row is on a page |
| `site:home` | newest class, doors, the shelf (a bar a year, a block a course) |
| `site:class` | `/class/` by year, `/class/by-author/` by whose text it is |
| `site:course` | one course: play all, progress, mark heard, the courses before and after |
| `site:tanya` | `/tanya/` with a cell per chapter, and a page per part |
| `site:farbrengens` | by month and day; an evening in several videos is one entry |
| `site:nigunim` | the nigunim he sings and explains, by the year posted |
| `site:history` | the rooms, and a page per room by the year posted |

Nothing reads a title. Dates are the day a video was posted (`class_date.ceiling`) and are never called the class's date; only a farbrengen shows a year held (`taught_year`).

## Hand-made content (draft, for owner review)

- `content/about.{en,he}.md`
- `site.json`: the door texts, the intros, and which playlists make each history room (`pn` numbers of `dalfin/data/youtube/playlists`)
