# reb-chaim-shalom: Reb Chaim Shalom Deitch

The mini-site at `/reb-chaim-shalom/` (spec: [../../../docs/minisites/reb-chaim-shalom.md](../../../docs/minisites/reb-chaim-shalom.md)): his teaching as a curriculum of whole-sefer courses, played chapter → class → part, grouped by Rebbe, with a language switch, a hand-made avodas-hatefila path, his sefarim, maamarim and talks. Look: a seder limud card (ink-blue cover band, cream ruled cards, ochre for progress).

Build: `npm run build:mini -- --site reb-chaim-shalom` (in `sites/`). Acceptance notes: [test/acceptance.md](test/acceptance.md).

| file | what |
|---|---|
| `site.json` | identity, `select: {"speaker": 58}`, routes; the editorial lists (start doors, the tefila path) are here |
| `theme.css` | the look |
| `content/about.{en,he}.md` | the about page. **Draft, for owner review**; no biography (not in the data) |
| `modules/` | site modules (below) |
| `test/` | `acceptance.md`, `outbound.json`; `shots/` is gitignored |

## Site modules

`index`, `toc`, `section`, `maamarim`, `piece`, `plus` are reb-yoel's single-teacher modules, copied unchanged except: `index` and `toc` open a sefer page with its courses (`coursesOnHtml`), `index` shows a work that prints the same maamarim as another (`Subject.also_in`: Melukat beside Sefer HaMaamarim) as a sub-entry of it on the board, `maamarim` shows owners as closed groups with an index. New here:

| module | does |
|---|---|
| `lib.ts` | `allCourses` (series with `min_rows`+ rows; a class HM files with no series is one since d1-12, `series_method` `hm_class`), course title, coverage (leaf sections of the work, by `Subject.parent`/`facet`/`ord`/`level`), "taught" years (`class_date.taught_year`), course cards, grouping by Rebbe |
| `site:home` | framework `home` + `start` (courses or a maamar), `langs` (the language switch), `rebbeim` (courses by Rebbe, linking to the board's groups) |
| `site:courses` | the course board; `lang` filters by language, `path` lists given courses in a given order |
| `site:course` | one course: chapters (row `section`, finest `Subject.level`, in `Subject.ord`) → classes and parts in `Series.r` (`series_pos`: class, then part); see the spec "Course order" |

Everything is read from fields; no title or label is parsed.
