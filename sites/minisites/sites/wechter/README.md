# wechter: Reb Mendel Wechter

The mini-site at `/wechter/` (spec: [../../../docs/minisites/wechter.md](../../../docs/minisites/wechter.md)): his classes as courses on a text, by sefer, then volume, maamar or chapter, then the parts in order; his Yiddish talks and his classes through the year beside them. Look: an open sefer on the shtender (paper ground, David Libre headings, double rules, one teal ink `#1d4e5f`).

Build: `npm run build:mini -- --site wechter` (in `sites/`). Acceptance notes: [test/acceptance.md](test/acceptance.md).

| file | what |
|---|---|
| `site.json` | identity, `select` (speaker 82, default sources hm + otzer + chasidut + ytchassidus, no stubs or `chasidut_deleted` rows), routes; every teacher-specific value is here |
| `theme.css` | the study-page look |
| `content/about.{en,he}.md` | the about page. **Draft, for owner review**: it holds no biography yet (a placeholder line asks for one) |
| `modules/` | site modules, copied from `reb-yoel/modules` and extended (below) |
| `test/` | `acceptance.md`, `outbound.json`, `modules.test.ts` (the facet mode of `site:toc` / `site:section`, `site:groups`); `shots/` is gitignored |

## Pages

Built 2026-12-17 to the accepted "Replan 2026-12" (spec, "Built 2026-12").

| route | module | what |
|---|---|---|
| `/` | `site:home` | hero, seven doors, the year strip, "start here", the long courses |
| `/tanya/`, `/tanya/<book>/:n/`, `/tanya/more/` | `site:toc`, `site:section`, `site:plus` | Tanya by chapter (with Igeres HaTeshuva); Kuntres Acharon and the class with no chapter on `/tanya/more/` |
| `/torah-or/` | `site:handoff` | hands off to the likkutei-torah site (2026-12-18): his count per section, each linking that section there; his run there; `/parsha/` |
| `/likkutei-torah/` | `site:handoff` | the same for Likkutei Torah |
| `/parsha/`, `/parsha/:n/` | `site:toc`, `site:section` with `facet: "parsha"` | the parshiyos under their Chumash; one parsha's classes by sefer |
| `/likkutei-sichos/`, `/:n/`, `/likkutei-sichos/more/` | `site:toc`, `site:section`, `site:groups` | by volume (`Subject.short` labels), a volume by sicha; the rows with no volume by parsha |
| `/derech-mitzvosecha/`, `/:n/` | `site:toc`, `site:section` | by mitzvah |
| `/sefarim/`, `/sefarim/:key/`, Sefer HaMaamarim and Melukat routes (with `more/`) | `site:index`, `site:toc`, `site:section`, `site:groups` | all his sefarim |
| `/maamarim/`, `/maamarim/:piece/` | `site:maamarim`, `site:piece` | his maamarim by Rebbe and year (Likkutei Sichos sichos left to their volumes; Torah Or and Likkutei Torah maamarim to the likkutei-torah site) |
| `/courses/`, `/courses/:series/` | `site:courses`, `site:course` | the otzer / HM series of 5 h or more, and the channel playlists of 5 h or more that the data calls a course (`Series.shape`); not chasidut.net subcategories |
| `/talks/`, `/talks/{farbrengens,occasions,short,other}/` | `site:index`, `site:groups` | rows with no sefer and no maamar, every source; the short talks by channel playlist, then year |
| `/yiddish/` | `site:groups` | rows with `l` = yi, by door |
| `/years/`, `/years/:year/` | `site:years`, `site:groups` | by `class_date.taught_year`, and `undated` |
| `/year/`, `/year/:month/`, `/day/:cal/` | `site:year`, `site:days` | calendar; one page per day that holds his classes |
| `/about/` | `prose` | |

`/more/` is gone: a redirect stub sends it to `/talks/` (`parents`).

## Site modules: what changed from reb-yoel

| module | change |
|---|---|
| `site:home` | `start: {title, note, items: [{href, label, sub}]}`: a hand-made numbered list after the doors |
| `site:toc` | `facet: "parsha"` in place of `work` (subjects of a facet under their parents, both by `Subject.ord`); `links` (a line of links under the heading, `collection: true` for another mini-site); cells show `Subject.short` where the data gives one, in `Subject.ord` order; with `drop`, the grid is built after the drop, so a volume or year whose children are all maamarim is a cell, not an empty unlinked heading, and a group heading links to its own section page |
| `site:section` | `facet` mode with `group: "work"` (one page per parsha, groups by sefer linking the sefer's section pages, or with `handoff` the likkutei-torah site's); `elsewhere` (the same section on another mini-site, only where it has the page); rows in series order (`series_pos`: section, class, part); with `group: "piece"` the pieces in `Subject.ord` order; dropped children are taken out of the sibling list, so prev / next and "All N" never link a dropped page (reb-yoel still links them on Sefer HaMaamarim Melukat); rows are compact (`ms-list-c`) |
| `site:handoff` (new, 2026-12-18) | `/torah-or/`, `/likkutei-torah/`: the sefer's sections he taught, in the likkutei-torah site's order, his count and a link to that section there; counts from that site's own placement (`likkutei-torah/modules/sefer.ts` over its `select`) |
| `site:maamarim` | owners are closed groups with an index (framework `sections()`), not one long open board |
| `site:groups` (new) | rows in closed groups by levels read from fields (`door`, `parsha`, `taught`, `topic`, `work`, `playlist`, `month`), series subheadings (closed series groups past 24 rows, each with its own anchor inside its group), `split: "taught"` for the year pages |
| `site:years` (new) | the years axis, each door's count linking its group on the year page |
| `site:days` (new) | framework `today` by day, keeping only days with his classes |
| `site:year` (new) | framework `calendar`, linking its days to `site:days` and its month names to `/year/:month/` |
| `lib.ts` `courseBoard` | no second language tag on Otzer series, whose label already names the language; "Taught 5784–5785" from `class_date.taught_year` when at least half the rows are dated, on `/courses/` and each course page (`taught: false` on the home board, which would pass 1,600 px) |

## Content for owner review (draft)

- `content/about.{en,he}.md`: no biography; one placeholder sentence. The owner supplies or approves it.
- The "start here" list in `site.json` (Tanya from the title page; Kuntres 12–13 Tammuz 5690; Likkutei Sichos v16; Achdus Hashem in Yiddish), door subtitles, page intros, the tagline.

## Theme notes

- Rows hide the speaker name (`.ms-row-sp`): every row on this site is his.
- On a phone, named toc cells (Likkutei Sichos volumes, Melukat volumes) go two a row.
