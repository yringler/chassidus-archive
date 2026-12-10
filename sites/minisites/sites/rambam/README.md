# rambam

The Mishneh Torah chapter by chapter (spec: `sites/docs/minisites/rambam.md`). Build: `npm run build:mini -- --site rambam` from `sites/`.

| Route | Module | What |
|---|---|---|
| `/` | `site:home` | language choice (the framework's language chip, remembered), today's chapters (today shell over `/day/:cal/`), continue, 14 book tiles with a ring of chapters heard, teachers, shelves |
| `/day/:cal/` | `today` | today's `rambam3` and `rambam1` chapters from the luach's `learning` field (R' Schwartzberg and R' Rubin); `/rambam/today` redirects here |
| `/:book/` | `site:book` | the halachos as a table with chapter strips |
| `/:book/:hal/` | `site:halachos` | chapter strip; chapters × teachers table; classes on the whole halachos |
| `/:book/:hal/:n/` | `site:chapter` | one chapter; prev/next walk the whole work, across halachos and books |
| `/sefer-hamitzvos/` | `site:mitzvos` | R' Bell's classes with the mitzvah parser (`P159, N323`), a 248 + 365 index, a filter over all pages |
| `/teachers/`, `/teachers/:speaker/` | `site:teachers`, `site:teacher` | coverage per teacher; one teacher's cycle in the Rambam's order |
| `/hadranim/`, `/more/` | `shelf` | hadranim; Rambam rows on no chapter (sichos, introductions) |
| `/about/` | `prose` | |

`modules/lib.ts` holds the structure: books from `subjects.json`, halachos in the Rambam's order with URL slugs and English names (`HAL`, `HAL_EN`; subjects.json orders them alphabetically). The order was checked against the luach's `rambam3` cycle: identical. The halachos' English translations (`Ritual Slaughter`) come from the luach's hebcal labels.

**Draft, for owner review:** the transliterated halachos names and slugs in `modules/lib.ts` (`HAL`, `HAL_EN`), the tagline, and `content/about.{en,he}.md`.

Progress: each book tile has a ring of *chapters heard* (the framework's `data-ms-ids-groups`: a chapter counts once any class on it is heard), and the hero a ring over all chapters. Fonts: Source Serif 4 for Latin headings, David Libre for Hebrew, Assistant for the body.
