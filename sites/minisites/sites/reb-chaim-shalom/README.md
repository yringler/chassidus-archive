# reb-chaim-shalom: Reb Chaim Shalom Deitch

The mini-site at `/reb-chaim-shalom/` (spec: [../../../docs/minisites/reb-chaim-shalom.md](../../../docs/minisites/reb-chaim-shalom.md), "Built 2026-12"): 8,318 recordings / 4,475 h, mostly from his own site chasidut.net. It is organized by how he taught: the yearly Tanya cycle (year × part grid, chapters), the sefarim and maamarim of his second shiur, Tehillim by book and chapter, halacha by area, farbrengens by occasion and year, Hayom Yom by day, and every program by year and Hebrew month. Look: a seder limud card (ink-blue cover band, cream ruled cards, ochre accents).

Build: `npm run build:mini -- --site reb-chaim-shalom` (in `sites/`). Acceptance notes: [test/acceptance.md](test/acceptance.md).

| file | what |
|---|---|
| `site.json` | identity, `select` (speaker 58, stub and deleted chasidut rows out), routes; the editorial lists (programs, start doors, the tefila path, halacha areas, Tanya part order) are route params here |
| `theme.css` | the look |
| `content/about.{en,he}.md` | the about page. **Draft, for owner review**; no biography (not in the data) |
| `modules/` | site modules (below) |
| `test/` | `acceptance.md`, `outbound.json`; `shots/` is gitignored |

## Site modules

Kept from the first build (reb-yoel's single-teacher modules): `course`, `maamarims`, `piece`, `plus`; `toc` and `section` take a trail (`params.up`), `toc` shows child books as cards (`shallow`), and `section` groups a chapter's rows by year. `courses` and `index` are retired (the `/courses/` door and the old sefarim board).

| module | does |
|---|---|
| `rcs.ts` | shared: the programs (first match wins), a row's year (`pass.year`, else `class_date.taught_year`), months (`recorded_cal`), occasions (`cal`), grouped paging that keeps groups whole |
| `lib.ts` | course helpers from the first build; `allCourses` skips chasidut series (one subcategory each, not a course) |
| `site:home` | hero, Start here, program doors, years and months strips |
| `site:tanya` | the cycle grid, a year's part cards, a part in one year by chapter |
| `site:sefarim` | the sefarim board, a sefer page (by pass year, by section, or section links), split sections, the `/tefila/` path |
| `site:rows` | a filtered list grouped by category, series or program (`/maamarim/rebbe/`, `/maamarim/more/`, `/talks/`, `/yiddish/`) |
| `site:halacha` | areas (`chasidut.area`) and their series |
| `site:farbrengens` | occasion × year grid; occasion and year pages (`event.key`, `cal`) |
| `site:hayomyom` | month cards and days (`cal:MM-DD`) |
| `site:texts`, `site:text` | Tehillim with Rashi to follow along in: its chapters, and one chapter with its classes |
| `site:years` | program × year table, a year, a program in a year |
| `site:luach` | month × program table, a Hebrew month across the years |

Everything is read from fields; no title or label is parsed.
