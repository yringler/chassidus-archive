# reb-zushe: Reb Zushe Alperovitz

The mini-site at `/reb-zushe/` (spec: [../../../docs/minisites/reb-zushe.md](../../../docs/minisites/reb-zushe.md)): his line-by-line maamar courses (58: `units.json` units with their PDFs, and series of his Google Drives), each played in order, grouped by sefer and by occasion; his summaries (`class_kind`); the rest. Look: a page of a sefer under a lamp (cream, plum, David Libre).

Build: `npm run build:mini -- --site reb-zushe` (in `sites/`).

| file | what |
|---|---|
| `site.json` | identity, `select: {"speaker": 27}`, routes; the "start here" picks and the page intros are drafts for owner review |
| `theme.css` | the look |
| `content/about.{en,he}.md` | **draft, for owner review**: no biography (the data has none), only what the recordings are |
| `modules/` | site modules (below) |
| `test/outbound.json` | links leaving the site, from `npm run outbound:mini` |

## Site modules

| module | does |
|---|---|
| `lib.ts` | `courses` (units with `min` rows or more, `units[].ord` order), `occasionsOf` (`cal` with role occasion, a month dropped when one of its days is there), the course card, hemshech places, sister-site hrefs |
| `site:home` | framework `home` hero and continue, plus the what-a-course-is line, doors (counts from `where` (the summaries: the select operator `{"class_kind": "summary"}`) + `courses: only/none` + `occasion`), start-here (a step's `then` links the next courses), the courses by occasion as closed groups |
| `site:courses` | the courses by Rebbe and sefer (`rebbe`, piece `owner`), then year |
| `site:course` | framework `course` `by: "unit"`, titled with the maamar, chips for PDF, text online, occasion, sefer, and the maamarim and moadim sites |
| `site:occasions` | index and per-occasion pages (`:cal` = `ctx.sectionKey`, as on moadim): courses, then single classes |
| `site:groups` | a page of labelled closed groups over a scope (`where`, with the framework's `class_kind` operator for the summaries; `courses`); every row of the scope must fall in exactly one group (the build fails otherwise); `split` by hemshech maamar, piece or section |

Nothing reads a title or a label's text.
