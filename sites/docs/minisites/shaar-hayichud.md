# shaar-hayichud: שער היחוד

Spec for the mini-site at `/shaar-hayichud/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site folder: [../../minisites/sites/shaar-hayichud/](../../minisites/sites/shaar-hayichud/).

## Why a site of its own
The owner asked for it on 2026-12-28, when the classes and study guides of his site shaarhayichudresources.com came into the archive ([../../../shaarhayichud/README.md](../../../shaarhayichud/README.md)): in the archive's own style, without everything that site does.

## Data selection
`has(work, "work:shaar_hayichud_mitteler")`, canonical rows, without a teacher's own duplicates and stubs. Build of 2026-12-30: 459 recordings, 164 hours: Rabbi Benyamin Walters (280), Rabbi Yossi Markel (107), Reb Chaim Shalom Deitch in Hebrew (72).

Not to be confused with the second part of Tanya, `work:tanya/shaar_hayichud`: 12 classes on that, titled "שער היחוד ואמונה", were filed here until that spelling was added to its `aliases` in `unified/data/vocab/works.json` (2026-12-30).

## Pages
| Route | Module | Content |
|---|---|---|
| `/` | `home` | four doors: the chapters, the study guides, by teacher, more |
| `/chapters/` | `site:toc` | the 54 chapters, each with links to its text and its study guides. Also the list of the texts (`BOOKS.shaar_hayichud_mitteler`) |
| `/chapters/:n/` | `site:section` | one chapter: its classes by teacher, then by round (`RecordingDetail.round`) where he has more than one; text and guides above |
| `/chapters/:n/text/` | `site:text` | the printed text, with the place marked while a class plays |
| `/guides/`, `/guides/:guide/`, `/guides/:guide/:chapter/` | `guide` | the study guides: `walters` and `markel` |
| `/teachers/`, `/teachers/:speaker/` | `site:teachers`, `site:teacher` | the teachers; one teacher's classes as a course, chapter by chapter |
| `/more/` | `site:more` | the classes on no one chapter, by teacher, and "Original Series" |
| `/about/` | `prose` | |

- **Original Series** (owner, 2026-12-30): Rabbi Walters's first recordings of chapters 1, 2 and 10, which he taught again later. They stand only under More; the pages of those chapters have a line that leads there, and no other page counts them. The field is `round.key` = `original`.
- **The study guides** are the source's own (`Guide.piece_sid` is the work), one of each teacher: English only, and the first with the sefer's words phrase by phrase (blocks of kind `text`). Each has 54 chapters, so it has no page that prints it whole, and its front leaves out the list of its hundreds of meshalim and of the classes; the teacher's page has those. A section of a chapter that was never recorded says so in its title or summary and has nothing to play.
- Rabbi Markel's guide came later the same day: the source used to keep it unlisted, and the owner decided to treat it as a regular one (2026-12-30). A new guide in the source stops the build until it has a name and an address (`GUIDES` in `packages/data/src/linked.ts`).
- The page of the sefer on `/reb-chaim-shalom/` links here (`own` on its `/sefarim/:key/` route).

## Follow along
282 classes, timed by the source to whole lines of the text ([../../../shaarhayichud/data/README.md](../../../shaarhayichud/data/README.md)). The text is the source's, by its permanent line ids. Reb Chaim Shalom's classes aren't matched with it yet.
