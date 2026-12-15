# reb-shlomo-kaplan

Reb Shlomo Kaplan's (speaker 59) mini-site: his courses as the unit, one page per text he taught.
Spec: [../../../docs/minisites/reb-shlomo-kaplan.md](../../../docs/minisites/reb-shlomo-kaplan.md).

| file | what |
|---|---|
| `site.json` | identity, theme, `select: {speaker: 59}`, routes; the start-here picks (home params) and the sefarim with their grouping (`/sefarim/` params) |
| `modules/lib.ts` | the courses (`courses.json` and `RecordingDetail.course`), labels, years taught, rows with the session number in the margin |
| `modules/home.ts`, `lang.ts`, `sefarim.ts`, `course.ts`, `parsha.ts`, `year.ts`, `taught.ts` | the pages |
| `theme.css` | the study-notebook look |
| `content/about.*.md` | about page (biography still to come from the owner) |
| `test/outbound.json` | links leaving the site (`npm run outbound:mini`) |

Build: `npm run build:mini -- --site reb-shlomo-kaplan` (in `sites/`, after `npm run build:data`).
