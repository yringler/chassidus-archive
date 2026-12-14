# wechter: Reb Mendel Wechter

The mini-site at `/wechter/` (spec: [../../../docs/minisites/wechter.md](../../../docs/minisites/wechter.md)): his classes as courses on a text, by sefer, then volume, maamar or chapter, then the parts in order; his Yiddish talks and his classes through the year beside them. Look: an open sefer on the shtender (paper ground, David Libre headings, double rules, one teal ink `#1d4e5f`).

Build: `npm run build:mini -- --site wechter` (in `sites/`). Acceptance notes: [test/acceptance.md](test/acceptance.md).

| file | what |
|---|---|
| `site.json` | identity, `select: {"speaker": 82}`, routes; every teacher-specific value is here |
| `theme.css` | the study-page look |
| `content/about.{en,he}.md` | the about page. **Draft, for owner review**: it holds no biography yet (a placeholder line asks for one) |
| `modules/` | site modules, copied from `reb-yoel/modules` and extended (below) |
| `test/` | `acceptance.md`, `outbound.json`; `shots/` is gitignored |

## Pages

| route | module | what |
|---|---|---|
| `/` | `site:home` | hero, six doors, "start here", the long courses |
| `/tanya/`, `/tanya/<book>/:n/`, `/tanya/more/` | `site:toc`, `site:section`, `site:plus` | Tanya by chapter; Kuntres Acharon and the class with no chapter on `/tanya/more/` |
| `/likkutei-sichos/`, `/:n/` | `site:toc`, `site:section` | by volume (`Subject.short` labels); a volume page by sicha (`piece_sid`, `piece_method` `ls_sicha`, in `Subject.ord` order) |
| `/derech-mitzvosecha/`, `/:n/` | `site:toc`, `site:section` | by mitzvah |
| `/sefarim/`, `/sefarim/:key/`, Sefer HaMaamarim and Melukat toc routes | `site:index`, `site:toc`, `site:section` | all his sefarim |
| `/maamarim/`, `/maamarim/:piece/` | `site:maamarim`, `site:piece` | his 52 maamarim by Rebbe and year |
| `/courses/`, `/courses/:series/` | `site:courses`, `site:course` | the 10 series of 5 h or more |
| `/yiddish/`, `/more/` | `site:plus` over `shelf` | hm talks with no series; otzer classes with no sefer |
| `/year/`, `/year/:month/`, `/day/:cal/` | `site:year`, `site:days` | calendar; one page per day that holds his classes |
| `/about/` | `prose` | |

## Site modules: what changed from reb-yoel

| module | change |
|---|---|
| `site:home` | `start: {title, note, items: [{href, label, sub}]}`: a hand-made numbered list after the doors |
| `site:toc` | `links` (a line of links under the heading); cells show `Subject.short` where the data gives one, in `Subject.ord` order; with `drop`, the grid is built after the drop, so a volume or year whose children are all maamarim is a cell, not an empty unlinked heading, and a group heading links to its own section page |
| `site:section` | rows in series order (`series_pos`: section, class, part); with `group: "piece"` the pieces in `Subject.ord` order; dropped children are taken out of the sibling list, so prev / next and "All N" never link a dropped page (reb-yoel still links them on Sefer HaMaamarim Melukat); rows are compact (`ms-list-c`) |
| `site:maamarim` | owners are closed groups with an index (framework `sections()`), not one long open board |
| `site:days` (new) | framework `today` by day, keeping only days with his classes |
| `site:year` (new) | framework `calendar`, linking its days to `site:days` |
| `lib.ts` `courseBoard` | no second language tag on Otzer series, whose label already names the language; "Taught 5784–5785" from `class_date.taught_year` when at least half the rows are dated, on `/courses/` and each course page (`taught: false` on the home board, which would pass 1,600 px) |

## Content for owner review (draft)

- `content/about.{en,he}.md`: no biography; one placeholder sentence. The owner supplies or approves it.
- The "start here" list in `site.json` (Tanya from the title page; Kuntres 12–13 Tammuz 5690; Likkutei Sichos v16; Achdus Hashem in Yiddish), door subtitles, page intros, the tagline.

## Theme notes

- Rows hide the speaker name (`.ms-row-sp`): every row on this site is his.
- On a phone, named toc cells (Likkutei Sichos volumes, Melukat volumes) go two a row.
