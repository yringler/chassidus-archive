# Transcript features: which site shows what

What the sites do with what is made from the transcripts ([../../annotations/](../../annotations/README.md)). Decided 2026-12-23: UX agents looked at the archive, explore and the mini-sites one by one, and the built pages were reviewed again after.

**Nothing in a language is shown until a person has listened.** The switch is `../../annotations/config/release.json`: for each spoken language, the written languages that are approved. It approves none, so `annotations/data/public/` is empty, and every page is as it was before.

## How it gets to a page

1. `annotations/scripts/public.py` copies an allowed list of fields out of the private results into `annotations/data/public/` ([../../annotations/data/README.md](../../annotations/data/README.md)).
2. `npm run build:data` writes `dist/notes/v1/<id>.json`, one file a recording (`RecordingNotes` in `packages/data/src/types.ts`), and `index.json` with the number of parts in each. They are kept out of `dist/data/v1/`, which the archive and explore copy whole.
3. The archive prints them into its recording pages. Explore's Worker serves them at `/notes/v1/`, to itself and, with `Access-Control-Allow-Origin: *`, to the mini-sites. So the files are published once, and the archive, already near its file limit, gets none.

To look at pages before anyone has listened: `python3 annotations/scripts/public.py --repo <private> --preview /tmp/preview`, then `npm run build:data -- --annotations /tmp/preview`. Such a build is never deployed or committed.

## Who shows what

| Feature | Archive | Explore | Mini-sites |
|---|---|---|---|
| Card (title, summary, questions) | **built**: recording page, under the player | link to the archive | **built**: in the "What's inside" panel |
| Outline with its moments | **built**: one list; over 20 parts it is grouped by class or by hour | **built**: in the player | **built**: the panel, opened from a row |
| The part being heard | **built**: marked, and named under the player | **built**: the player's second line, with "Next part" | **built**: marked in the panel |
| Search at the right second | later: 3 best moments, then a link to explore | **its home**, not built | no |
| Stories | on the recording page only | later: the Stories view, one story at a time | sippurim is their home, not built |
| Teachers side by side on one passage | link | no | later: maamarim (a maamar), tanya (a chapter) |
| Today's Tanya in three lines | no | later: Today | later: yomi |
| English notes on Yiddish classes | link under the card | link from the player | home: `/reb-yoel/notes/` |
| Follow along with the text | link | link from the player | home: `/tanya/<part>/<chapter>/text/?class=<id>` |
| Study guides | link under the card | link | home: the teacher's own site, `/<site>/guides/<series>/`; else the series' site |

Rules behind the table:

- The archive describes a recording. It gets no page a moment, no list of people, and no new page types.
- A recording of the Rebbe's own voice, and a table that was not public, get a map only: times and kinds, with no words of ours.
- A teacher's site never shows another teacher's explanation. Teachers side by side are in alphabetical order, with no ranking.
- `depth` in the results is how hard a section is, not a level of the outline: never indent by it.
- A place a teacher names (`place_heard`, instructions 1.1) is missing from older results: treat it as sometimes absent.
- The page never scrolls by itself while a class plays.

## Shared parts, for whoever builds the next one

- **Words and arrangement**: `@tlt/ui/notes` (`packages/ui/src/notes.ts`): names of moment kinds, the "Written by computer" line, grouping, `sectionAt`. No markup.
- **Play from a second** (mini-sites): any element with `data-ms-seek="<seconds>" data-ms-for="<recording id>"` plays the row `#r<id>` of the page from there, or seeks when it is already playing. Give it an `href` to the archive's `/r/<id>?t=<seconds>` for a page without that row.
- **Mark what is heard** (mini-sites): `data-ms-live="<recording id>"` on a box and `data-s="<second>"` on each part or paragraph in it; the one playing gets `aria-current` (`framework/client/live.ts`).
- **"What's inside · N parts"**: a row whose recording has notes carries `data-n`; the browser adds the link and `framework/client/inside.ts` draws the panel. `?class=<id>` in the address is the open panel.
- **"Something wrong?"**: `report_url` in `config/site.json` (`{id}` is replaced by the recording). It is null until the owner picks an address, and then the link appears beside every "Written by computer" line.

## Basi LeGani

`/maamarim/basi-legani/` works without any transcript: this year's chapter, where to begin, and every chapter by year. The chapter of each maamar is data, `../../unified/data/vocab/basi_legani.json` (`basi-legani.json` in the build); a year's chapter is ((year - 5711) mod 20) + 1. 10 Shevat 5787 is January 18, 2027, chapter 17. The owner has not confirmed the count yet. Ways in: the site's menu and home, each Basi LeGani maamar, and moadim's 10 Shevat.
