# derech-chaim: דרך חיים

Spec for the mini-site at `/derech-chaim/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site folder: [../../minisites/sites/derech-chaim/](../../minisites/sites/derech-chaim/).

## Why a site of its own
The owner asked for it on 2026-12-27, when the npm package with the texts got the chapters of Derech Chaim that Reb Chaim Shalom Deitch taught: follow along in the text, in a mini-site like those of the other sefarim.

## Data selection
`has(work, "work:derech_chaim")`, canonical rows, without a teacher's own duplicates and stubs. Build of 2026-12-27: 259 recordings, 129 hours. 238 are on the introduction or on one of chapters 1 to 16; 21 are on none.

## Pages
| Route | Module | Content |
|---|---|---|
| `/` | `home` | three doors: the chapters, by year, the other classes |
| `/chapters/` | `site:toc` | the introduction and the 16 chapters, each with its classes and a link to its text. Also the list of the texts (`BOOKS.derech_chaim`): there are seventeen of both, so one page is enough |
| `/chapters/:n/` | `site:section` | one chapter: its classes by year, a link to its text, previous and next |
| `/chapters/:n/text/` | `site:text` | the printed text, with the place marked while a class plays |
| `/years/`, `/years/:year/` | `site:years`, `site:year` | the years it was taught in; each as a course, chapter by chapter as that year reached them |
| `/more/` | `site:more` | the classes on no chapter that is here |
| `/about/` | `prose` | |

- **By year, not by teacher.** Nearly all the classes are one teacher's, so the framework's `section` and `people`, which split by teacher, would show one group.
- **A class's year** is its round (`round`, the words of its name with the series' number: "Series 5 · 5773–5774"), so a series over two years is one course. The addresses by one year that this replaced lead to it (`parents` in site.json). The 57 recordings of Otzer HaChassidus state none and stand together as one set (`otzer-hachassidus`).
- **The introduction's address** is `hakdamah`, as in the texts, and not its slug (`modules/lib.ts` `keyOf`).
- The page of the sefer on `/reb-chaim-shalom/` links here (`own` on its `/sefarim/:key/` route).
- **The printed sefer.** Every page's footer and the about page link to it in Kehot's store (`footer_links`; the owner, 2026-12-27).

## Follow along
How the text and the places are made, and how accurate they are: [../../../texts/docs/follow-derech-chaim.md](../../../texts/docs/follow-derech-chaim.md). The text was read from a scan, so the credit under it says that some words may be wrong (`FollowChapter.scan`). It ends at chapter 16; when a later version of the package has more, `section_count` in `unified/data/vocab/works.json` and the refiling of the 21 classes come first, and the chapters then appear by themselves.
