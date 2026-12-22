# reb-shlomo-kaplan

Reb Shlomo Kaplan's (speaker 59) mini-site: his courses as the unit, one page per text he taught.
Spec: [../../../docs/minisites/reb-shlomo-kaplan.md](../../../docs/minisites/reb-shlomo-kaplan.md).

| file | what |
|---|---|
| `site.json` | identity, theme, `select` (speaker 59, default sources, no stubs or deleted pages), routes; the start-here picks (home params) and the sefarim with their grouping (`/sefarim/` params) |
| `modules/lib.ts` | the courses (`courses.json` and `RecordingDetail.course`, a `pass` in its own order), its tracks and their labels, the sefer a course sits on, talks and a sefer's rows in no course, the farbrengens' occasion and year, rows with the session number in the margin |
| `modules/home.ts`, `lang.ts`, `sefarim.ts`, `course.ts`, `farbrengens.ts`, `parsha.ts`, `year.ts`, `taught.ts` | the pages |
| `theme.css` | the study-notebook look |
| `content/about.*.md` | about page (biography still to come from the owner) |
| `test/modules.test.ts` | tracks and their labels, a course's sefer, talks and loose rows, the farbrengen grid |
| `test/outbound.json` | links leaving the site (`npm run outbound:mini`) |

Build: `npm run build:mini -- --site reb-shlomo-kaplan` (in `sites/`, after `npm run build:data`).
