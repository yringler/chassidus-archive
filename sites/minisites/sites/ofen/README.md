# ofen: Reb Yosef Yitzchok Ofen

His own site at `/ofen/` (spec: [../../../docs/minisites/ofen.md](../../../docs/minisites/ofen.md)): maamarim of
Chassidus in depth, each maamar a short course of several parts, by sefer, maamar and part. Look: the open sefer
(warm paper, ink-blue type, one ochre accent, David Libre headings, a title-page double rule).

Build: `npm run build:mini -- --site ofen` (in `sites/`). Selection `{"speaker": 36}`: 711 recordings, 681 h, 150 pages.

| file | what |
|---|---|
| `site.json` | identity, selection, routes, home doors and the Start-here list |
| `theme.css` | the look |
| `content/about.{en,he}.md` | the about page |
| `modules/` | site modules (below) |
| `test/outbound.json` | links leaving the site (`npm run outbound:mini`); `shots/` is gitignored |

## Modules

Every grouping reads fields only: a class is `units.json` (`RecordingDetail.units`, parts in `ord` order), a maamar
is `piece_sid`, a sefer `work`, a chapter / parsha / volume `section`, an occasion `cal` or `topics`, a hemshech
maamar `hemshech.maamar`. Nothing reads a title or a label for structure.

| module | routes | does |
|---|---|---|
| `lib.ts` | – | the site's classes (a row in two units goes to the one the data makes primary for more parts, `Unit.primary_parts` from `UnitRef.primary`, then the smaller uid), the most specific subject (`Subject.parent`, `Subject.level`), a farbrengen's `occasion` and year (`class_date.taught_year`), maamar groups (class, else maamar, else the row), the course block, PDF and "other teachers" links |
| `site:home` | `/` | framework `home` + "Start here" (`start.items`: `unit` ids, or `latest`: the class of the newest row matching an expression) |
| `site:shelf` | `/sefarim/` | numbered spines: courses, recordings, hours, languages; warns at build when a row with a `work` is on no entry |
| `site:sefer` | `/sefarim/<sefer>/`, `/farbrengens/`, `/inyanim/`, `/yiddish/` | rows as maamar-courses under `by` headings (`section`, `work`, `occasion`, `year`: the year taught, `class_date.taught_year`), `outer` adds the subject's parent level, `missing` lists a work's sections with no row |
| `site:hemshech` | `/hemshechim/`, `/hemshechim/:key/` | coverage strip and "N of M maamarim" against `hemshechim.json`, his classes, every maamar of the hemshech in order |
| `site:maamarim` | `/maamarim/`, `/maamarim/:rebbe/` | his maamarim by Rebbe (pieces.json `owner`'s parent chain), then sefer or year |
| `site:unit` | `/m/:unit/` | one course: parts, progress, the text (PDF) beside them, other teachers, prev / next in the sefer |

## Content for owner review

- **Draft, for owner review:** the Start-here list (`site.json` `start`), the door subtitles, page intros and tagline.
- **Draft, for owner review:** `content/about.{en,he}.md` describes the collection only; the biography is left for the owner to supply (spec [G]).
