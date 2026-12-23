# Transcript features: which site shows what

What the sites do with what is made from the transcripts ([../../annotations/](../../annotations/README.md)). Decided 2026-12-23: UX agents looked at the archive, explore and the mini-sites one by one, and the built pages were reviewed again after.

**Hebrew and English classes are on, with a notice; Yiddish is off** (owner, 2026-12-23). Nobody has listened to check them, so every place that shows these texts says first that AI wrote them, that mistakes are to be expected, and that the spoken shiur is the authority ([The notice](#the-notice)). The switch is `../../annotations/config/release.json`: for each spoken language, the written languages that are published. What is private, disputed, or names a person who is not on the approved list is held whatever the switch says.

## How it gets to a page

1. `annotations/scripts/public.py` copies an allowed list of fields out of the private results into `annotations/data/public/` ([../../annotations/data/README.md](../../annotations/data/README.md)). The sites' workflow does it for each build, with a key to the private repository; the folder is not in git ([../../annotations/docs/runbook.md](../../annotations/docs/runbook.md#publish)).
2. `npm run build:data` reads that folder, or builds without notes when there is none, and writes `dist/notes/v1/<id>.json`, one file a recording (`RecordingNotes` in `packages/data/src/types.ts`), and `index.json` with the number of parts in each. They are kept out of `dist/data/v1/`, which the archive and explore copy whole.
3. The archive prints them into its recording pages. Explore's Worker serves them at `/notes/v1/`, to itself and, with `Access-Control-Allow-Origin: *`, to the mini-sites. So the files are published once, and the archive, already near its file limit, gets none.

To look at every language, approved or not: `python3 annotations/scripts/public.py --repo <private> --preview /tmp/preview`, then `npm run build:data -- --annotations /tmp/preview`. Such a build is never deployed or committed. `--annotations none` builds without notes.

## The notice

The words are in `notice()` in `packages/ui/src/notes.ts`, English and Hebrew. Nobody writes their own.

- **`lead` (bold) and `full`**: a page or panel of notes, before the first text AI wrote. A quiet box, never folded, with no close button: a shared link lands there, and a remembered click would hide it from the next person.
- **`short`**, with a link to the archive's `/about#ai-notes`: tight places. Explore's outline has it above the list. A list of results or stories has it once, over the first one.
- **`rough`** recordings, whose transcript is poor, get a stronger sentence in both.
- A line of these texts that stands away from the notice carries the label **AI** (`NOTES_WORDS.ai` read aloud): the part being heard, a result, the row link "What's inside (AI)".
- Page titles, descriptions for search engines and `AudioObject` data hold none of these texts.

## Who shows what

| Feature | Archive | Explore | Mini-sites |
|---|---|---|---|
| Card (title, summary, questions) | **built**: recording page, under the player | link to the archive | **built**: in the "What's inside" panel |
| Outline with its moments | **built**: one list; over 20 parts it is grouped by class or by hour | **built**: in the player | **built**: the panel, opened from a row |
| The part being heard | **built**: marked, and named under the player | **built**: the player's second line, with "Next part" | **built**: marked in the panel |
| Search at the right second | **built**: 3 best moments on `/search`, then a link to all of them | **built, its home**: `/search?q=` ([below](#search)) | no |
| Stories | on the recording page only | **built**: `/stories/told`, one story at a time ([below](#stories)) | later: sippurim |
| Teachers side by side on one passage | no | no | **built**: maamarim, `/m/<key>/passages/` ([below](#passage-by-passage)); later a chapter of Tanya |
| Today's Tanya in three lines | no | later: Today | later: yomi |
| English notes on Yiddish classes | link under the card | link from the player | home: `/reb-yoel/notes/` |
| Follow along with the text | link | link from the player | home: `/tanya/<part>/<chapter>/text/?class=<id>` |
| Study guides | **built**: link under the player | link, not built | **built**, home: the teacher's own site, `/<site>/guides/<series>/`; else the series' site |

Rules behind the table:

- The archive describes a recording. It gets no page a moment, no list of people, and no new page types.
- A recording of the Rebbe's own voice, and a table that was not public, get a map only: times and kinds, with no words of ours.
- A teacher's site never shows another teacher's explanation. Teachers side by side are in alphabetical order, with no ranking.
- `depth` in the results is how hard a section is, not a level of the outline: never indent by it.
- A place a teacher names (`place_heard`, instructions 1.1) is missing from older results: treat it as sometimes absent.
- The page never scrolls by itself while a class plays.

## Search

`/search` in explore finds the questions, the outline's parts and the moments that stand alone, and plays each from its second. The archive's search page shows the three best, with a link to the rest, counted the same way.

- **The index** is made by the data build from the published notes only, so nothing that is held can be found: `packages/data/src/notes-search.ts`, files in `dist/notes/v1/search/`. The words are in alphabetical shards of about 200 KB (70 KB sent), so a search loads one or two for each word. Explore hosts it for both sites.
- **What matches:** every word of the search, in one entry, in either language, whole or as the start of a longer word (from four letters). A Hebrew word is also found with one or two letters joined in front. A word in over a quarter of the entries is passed over, and the page says so.
- **What is an entry:** a moment that makes no sense outside its class lends its words to the part around it. A recording that is a copy of another, or a piece of it, is found under the other.
- **Order:** found by title, then by the texts under it, then by how many. Never by teacher.
- **Long lists:** the best 100 classes, then all of them by teacher, then by series.

## Shared parts, for whoever builds the next one

- **Words and arrangement**: `@tlt/ui/notes` (`packages/ui/src/notes.ts`): names of moment kinds, the notice, grouping, `sectionAt`. No markup.
- **Play from a second** (mini-sites): any element with `data-ms-seek="<seconds>" data-ms-for="<recording id>"` plays the row `#r<id>` of the page from there, or seeks when it is already playing. Give it an `href` to the archive's `/r/<id>?t=<seconds>` for a page without that row.
- **Mark what is heard** (mini-sites): `data-ms-live="<recording id>"` on a box and `data-s="<second>"` on each part or paragraph in it; the one playing gets `aria-current` (`framework/client/live.ts`).
- **Play a clip** (mini-sites): add `data-ms-end="<second>"` to a `data-ms-seek` link. It stops there, plays only that row, and has `aria-current` while it is on and `data-playing` while it is not paused.
- **Print a page whole** (mini-sites): closed sections inside `data-ms-print` open for the printer; a `data-ms-print-go` button prints.
- **"What's inside · N parts"**: a row whose recording has notes carries `data-n`; the browser adds the link and `framework/client/inside.ts` draws the panel. `?class=<id>` in the address is the open panel.
- **"Something wrong?"**: `report_url` in `config/site.json` (`{id}` is replaced by the recording). It is null until the owner picks an address, and then the link appears at the end of every notice.

## Stories

Explore's `/stories/told` lists the tellers, and `/stories/told/<speaker id>` the stories of one, each playing from where it starts, with the lines and the lesson folded. Only stories told whole that make sense without their class are listed (`alone`, and `extent` full); the others stay on their recording's page. A teller with over 40 is divided by series. The data build writes them to `dist/notes/v1/stories/`, a file a teller. Not by person or by day yet: the notes have names and days as free text, not matched ids.

## Study guides

What a guide is and how one is made: [../../annotations/docs/guides.md](../../annotations/docs/guides.md). The published files (`annotations/data/public/guides/`, made for each build with the class notes) become `guides.json` in the data build (`Guide` in `packages/data/src/types.ts`), and the framework module `guide` (`minisites/framework/modules/guide/`) prints them: the list, a guide's front page, a page a chapter, and the whole guide for print. A site gets the guides that name it in `site`; its `site.json` needs the four routes at the top of the module.

- The first: `/reb-chaim-shalom/guides/basi-legani-5711/`. Ways in: his home (a section of its own after "Start here", `guideShelf`), his menu, his Maamarim list, the maamar's page on his site and on maamarim, "Begin here" on `/maamarim/basi-legani/`, and the archive page of each of the nine recordings.
- Every page has the notice before the text. Where the transcript lost the words, the page says "The transcript wasn’t clear enough here." and offers the clip.
- Sections start closed: their titles and summaries are the chapter's index, and no page passes 3 screens (UX review, 2026-12-23).

## Passage by passage

`/maamarim/m/<key>/passages/` lists the passages of a maamar in its order, and `…/passages/<id>/` puts what every teacher says on one of them side by side: titles, a few lines, and the second it starts at. Teachers are in alphabetical order (the English names, in both languages). The maamar's page links to it. The first is Basi LeGani 5724, 19 passages from 33 classes of 6 teachers.

The list of passages, and from which second a class is on which, was made by AI from the outlines, and is a file in the private repository, `config/passages/<key>.json` (`places`: the class is on that passage from that second until the next one listed). The public build gives the parts whose text it publishes (`passages` in [../../annotations/data/README.md](../../annotations/data/README.md)), so a part that is held is on no passage. The headings are neutral: none is a teacher's own words. To add a maamar, add a file; the pages follow. A class read after the file was written has to be added to it.

## Basi LeGani

`/maamarim/basi-legani/` works without any transcript: this year's chapter, where to begin, and every chapter by year. The chapter of each maamar is data, `../../unified/data/vocab/basi_legani.json` (`basi-legani.json` in the build); a year's chapter is ((year - 5711) mod 20) + 1. 10 Shevat 5787 is January 18, 2027, chapter 17. The owner has not confirmed the count yet. Ways in: the site's menu and home, each Basi LeGani maamar, and moadim's 10 Shevat.
