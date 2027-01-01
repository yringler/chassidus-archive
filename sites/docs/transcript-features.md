# Transcript features: which site shows what

How readers find these features, open and close them, and turn them off: [ai-notes-ux.md](ai-notes-ux.md). Where the two differ on names or placement, that page is the newer one.

What the sites do with what is made from the transcripts ([../../annotations/](../../annotations/README.md)). Decided 2026-12-23: UX agents looked at the archive, explore and the mini-sites one by one, and the built pages were reviewed again after. How the features are found and put away (the player's line, the panel, the setting, the links on a subject's page): [ai-notes-ux.md](ai-notes-ux.md).

**Hebrew and English classes are on, with a notice; Yiddish is off** (owner, 2026-12-23). Nobody has listened to check them, so every place that shows these texts says first that AI wrote them, that mistakes are to be expected, and that the spoken shiur is the authority ([The notice](#the-notice)). The switch is `../../annotations/config/release.json`: for each spoken language, the written languages that are published. What is private, disputed, or names a person who is not on the approved list is held whatever the switch says.

## How it gets to a page

1. `annotations/scripts/public.py` copies an allowed list of fields out of the private results into `annotations/data/public/` ([../../annotations/data/README.md](../../annotations/data/README.md)). The sites' workflow does it for each build, with a key to the private repository; the folder is not in git ([../../annotations/docs/runbook.md](../../annotations/docs/runbook.md#publish)).
2. `npm run build:data` reads that folder, or builds without notes when there is none, and writes `dist/notes/v1/<id>.json`, one file a recording (`RecordingNotes` in `packages/data/src/types.ts`), and `index.json` with the number of parts in each. How hard each class is to follow (four ratings, 1 to 3; [what they mean](../../annotations/docs/format.md#2b-ratings-how-hard-a-class-is-to-follow)) is in its own file, and for all of them together in `ratings.json` (`NotesRatings`), so a playlist or a recommendation can choose among many with one request. No page shows them yet. They are kept out of `dist/data/v1/`, which the archive and explore copy whole.
3. The archive prints them into its recording pages. Explore's Worker serves them at `/notes/v1/`, to itself and, with `Access-Control-Allow-Origin: *`, to the mini-sites. So the files are published once, and the archive, already near its file limit, gets none.

To look at every language, approved or not: `python3 annotations/scripts/public.py --repo <private> --preview /tmp/preview`, then `npm run build:data -- --annotations /tmp/preview`. Such a build is never deployed or committed. `--annotations none` builds without notes.

## The notice

The words are in `notice()` in `packages/ui/src/notes.ts`, English and Hebrew. Nobody writes their own.

- **`lead` (bold) and `full`**: a page or panel of notes, before the first text AI wrote. A quiet box, never folded, with no close button: a shared link lands there, and a remembered click would hide it from the next person.
- **`short`**, with a link to the archive's `/about#ai-notes`: tight places. Explore's outline has it above the list. A list of results or stories has it once, over the first one. The archive's search page, with three titles and nothing more, has a lighter line of its own ([below](#search)).
- **`rough`** recordings, whose transcript is poor, get a stronger sentence in both.
- A line of these texts that stands away from the notice carries the label **AI** (`NOTES_WORDS.ai` read aloud): the part being heard, a result, the "AI notes" button of a row.
- Page titles, descriptions for search engines and `AudioObject` data hold none of these texts.

## Who shows what

| Feature | Archive | Explore | Mini-sites |
|---|---|---|---|
| Card (title, summary, questions) | **built**: recording page, under the player | **built**: in the player's panel | **built**: in the player's panel |
| Outline with its moments | **built**: one list; over 20 parts it is grouped by class or by hour | **built**: in the player | **built**: the panel, opened from the player's line or a row |
| The part being heard | **built**: marked, and named under the player | **built**: the player's second line, with "Next part" | **built**: marked in the panel |
| Search at the right second | **built**: 3 best moments on `/search`, then a link to all of them | **built, its home**: `/search?q=` ([below](#search)) | no |
| Stories | on the recording page only | **built**: `/stories/told`, one story at a time ([below](#stories)) | link on sippurim's home and on `/study-aids/` |
| Teachers side by side on one passage | link on the maamar's page | link from the player | **built**: maamarim, `/m/<key>/passages/` ([below](#teachers-side-by-side)); later a chapter of Tanya |
| Today's Tanya in three lines. In English, the day's English class; in Hebrew, a Hebrew class on the same portion ([portion.he](data-layer.md#tanya-yomi)) | no | Today, on the day's portion (`views/today/Brief.svelte`) | yomi, on the Tanya card of each day (`today` module, `brief`) |
| The day's Tanya with another teacher: each class on the portion, by teacher and language, from where the portion begins in it to where it ends ([portion.classes](data-layer.md#tanya-yomi)) | no | Today, under the day's portion (`views/today/Others.svelte`) | yomi, on the Tanya card of each day (`today` module, `othersHtml`); a row that plays a part only is `RowData.z` |
| English notes on Yiddish classes | link under the card | link from the player | home: `/reb-yoel/notes/` |
| Follow along with the text | link on the chapter's page and on the recording's | link from the player | **built**, home: `/tanya/<part>/<chapter>/text/`, `?with=<id>` for one class |
| Study guides | **built**: link on the maamar's page and on the recording's | link from the player | **built**, home: the teacher's own site, `/<site>/guides/<series>/`; else the series' site |

The links in the table come from `aids.json` ([below](#study-aids)), and everything is gathered on `/study-aids/` of the collections.

Rules behind the table:

- The archive describes a recording. It gets no page a moment, no list of people, and no new page types.
- A recording of the Rebbe's own voice, and a table that was not public, get a map only: times and kinds, with no words of ours.
- A teacher's site never shows another teacher's explanation. Teachers side by side are in alphabetical order, with no ranking.
- `depth` in the results is how hard a section is, not a level of the outline: never indent by it.
- A place a teacher names (`place_heard`, instructions 1.1) is missing from older results: treat it as sometimes absent.
- The page never scrolls by itself while a class plays.

## Search

`/search` in explore finds the questions, the outline's parts and the moments that stand alone, and plays each from its second. The archive's search page shows the three best, with a link to the rest, counted the same way.

On the archive's page (the owner, 2026-12-31; two UX agents on the words and the places):

- **One status line for both searches**, names and titles, and inside classes. "Nothing found" is said only when both have finished with nothing. With finds only inside classes: "No class titles or names match. These moments inside classes may help."
- **A light notice** over the three, which are only a time and a title each: `NOTES_WORDS.titles`, not `notice()`. AI did write the titles, so it still says so.
- **The way to an answer**, under them: "Want a written answer? … Ask for an answer with AI", to explore's `/ask?q=` with the question filled in, where the visitor presses the button. It is there only when explore will have an answer to give: the search went by meaning, and `GET /v1/answers` says one can be written now (not switched off, nor used up). "You'll need to sign in" is for whoever isn't.

- **The index** is made by the data build from the published notes only, so nothing that is held can be found: `packages/data/src/notes-search.ts`, files in `dist/notes/v1/search/`. The words are in alphabetical shards of about 200 KB (70 KB sent), so a search loads one or two for each word. Explore hosts it for both sites.
- **How much of the archive it covers** is said on the page, as a share and a bar: the recordings in the index of all the archive counts (`of` in `search/index.json`, written by the data build), so it grows with the notes. With it, how long it will take and how to help pay for it (the owner, 2026-12-30); the family app leaves the asking out.
- **What matches:** every word of the search, in one entry, in either language, whole or as the start of a longer word (from four letters). A Hebrew word is also found with one or two letters joined in front. A word in over a quarter of the entries is passed over, and the page says so. The little words a question is asked with ("how", "what", "איך", "וואס") are passed over silently when there are other words.
- **When no entry has every word** (2026-12-30): the entries that have the most of the search, a rare word counting for more than a frequent one and a title for more than a text, and the page says that none has all the words. Before that, 30 of 48 natural questions found nothing.
<a id="meaning"></a>
- **By meaning** (2026-12-30): the Worker `shiurim-search` ([../apps/search/README.md](../apps/search/README.md)) gives the 50 parts of classes nearest to the search in meaning, across English, Hebrew, Yiddish and transliteration. `blend` puts them and the words' finds in one list: a place in a list is worth 1 / (60 + place), and meaning counts three times. Tried on 48 questions such as visitors ask: by words alone 37 of them had no good find in the first five, by meaning 3. Words at equal weight made it worse, so they count for a third.
- **"This week's parsha"** and other words that depend on the day (the owner, 2026-12-31) are looked for by the name of the parsha, the Yom Tov or the date ([how](../apps/search/README.md#when)). The page says what was searched for, with a link to all recordings on it; an answer is saved, listed and shared under that name.
<a id="answers"></a>
- **Answers** (explore only): "Answer with AI" above the results asks the same Worker for a short answer from the 12 nearest parts, each claim with a number that plays the class from there. Only for someone signed in, only when pressed, with a few a day each and $100 a month for everybody (the owner, 2026-12-28 and 2027-01-01; [../apps/search/README.md](../apps/search/README.md#answers)). When they are used up the page says when they are back, and the search goes on as always. What a visitor asked in the last 30 days is listed under the empty box, the same in the app ([saved](../apps/search/README.md#saved)); a question among them shows its answer at once, however it got into the box.
<a id="ask"></a>
- **"Ask the classes", `/ask`** (the owner, 2026-12-31, on the advice of two UX agents: the answers were hidden behind a search in explore). The same answers, on a page of their own: a box, three questions to start with, an example of an answer, and what the visitor asked before. `?q=` fills in the box and sends nothing, so a link, or the way back from signing in, costs nothing. Ways in: explore's menu, and one band under the search box of the home page. It is not called "Ask AI", which makes the AI the authority; "written by AI" is always said beside the name.
  - **The example** (`apps/explore/src/views/ask/sample.ts`) shows what an answer is worth before anybody signs in. It is fixed text, in English and Hebrew. When one of its classes is no longer in the data, it is not shown.
  - **The box stays over an answer**, with "Ask another question" right under it (the owner, 2026-12-31: it was at the bottom). Once the question is changed the answer goes, as in the app; it is still among the recent questions.
  - **With an AI answer or without** (the owner, 2026-12-31: as in the app, where the classes come by themselves and an answer only on a tap). "Search without AI answer" stands beside "Get an answer", also for whoever isn't signed in, and opens `/search?q=`.
  - **When the answers are used up** that is said before anybody types or signs in. An answer that was written already costs nothing, so whoever is signed in can still see if there is one.
<a id="shared"></a>
- **Sharing an answer, `/a/<slug>`** (the owner, 2026-12-31; two UX agents were asked, one for whoever shares and one for whoever opens the link). "Share this answer" stands near the top of the visitor's own answer, over its words, and a share button beside each recent question, also one from before there was sharing. The lead of `/ask` says that answers can be shared (the owner, the same day: at the end of the answer nobody would see it). The first time it asks "Make this answer public?", with the question in full, since "Share" sounds like telling one person and a question can say something private. Then there is a link, to copy or to pass on. The answer is marked as public from then on, with "Take down" beside it ([what is kept](../apps/search/README.md#shared)).
  - **The page** is for somebody who was sent the link and doesn't know the site: the question, "Ask your own question" and "Browse the classes" (the owner, 2027-01-01: at the top, not only after the classes), that AI wrote the answer, the answer, then each class with its teacher, its language and a button that plays it from the second. Then the same two links again. It doesn't ask anyone to sign in.
  - **The preview** in WhatsApp and the like has the question as its title, and says that AI wrote the answer before it says anything of it.
<a id="playlists"></a>
- **A shared playlist, `/p/<slug>`** (the owner, 2026-12-31). A playlist is parts of classes on a topic, heard one after another; it is made in the app ([how](../apps/search/README.md#playlists)) and its link opens here, for somebody who may never have been on the site. One button plays it all, with nobody signing in; the topic, that AI chose the parts and wrote their titles, and each part with its teacher, language, length and whole class. The bar's slider covers the part that is on, and hearing a part saves no place in the class.
  - **"Save and get more"** is the one thing that asks to sign in. It saves the playlist as the visitor's own, with its topic, so that "Another playlist" in the app goes on from there; after the sign-in it goes on by itself, only when the button was pressed in that tab.
  - Playlists can't be made on the site yet.
- **Words only** when the search is in quotation marks, when the Worker does not answer within 2.5 seconds, and for a search that is near to nothing here. The visitor sees no error.
- **What is an entry:** a moment that makes no sense outside its class lends its words to the part around it. A recording that is a copy of another, or a piece of it, is found under the other.
- **Order:** found by title, then by the texts under it, then by how many. Never by teacher.
- **Long lists:** the best 100 classes, then all of them by teacher, then by series.

## Shared parts, for whoever builds the next one

- **Words and arrangement**: `@tlt/ui/notes` (`packages/ui/src/notes.ts`): names of moment kinds, the notice, grouping, `sectionAt`. No markup.
- **Play from a second** (mini-sites): any element with `data-ms-seek="<seconds>" data-ms-for="<recording id>"` plays the row `#r<id>` of the page from there, or seeks when it is already playing. Give it an `href` to the archive's `/r/<id>?t=<seconds>` for a page without that row.
- **Play a clip** (mini-sites): add `data-ms-end="<second>"` to a `data-ms-seek` link. It stops there, plays only that row, and has `aria-current` while it is on and `data-playing` while it is not paused.
- **Print a page whole** (mini-sites): closed sections inside `data-ms-print` open for the printer; a `data-ms-print-go` button prints.
- **The panel of a class's notes**, its button on a row and the setting that turns them off: [ai-notes-ux.md](ai-notes-ux.md), `@tlt/ui/notes-element` and `@tlt/ui/notes-setting`.
- **"Something wrong?"**: `report_url` in `config/site.json` (`{id}` is replaced by the recording). It is null until the owner picks an address, and then the link appears at the end of every notice.

## Study aids

What there is to help with a chapter or a maamar is written once, by the data build, in `aids.json` (`packages/data/src/aids.ts`; fields in [data-layer.md](data-layer.md#aids)): the text to follow in, the study guide, the teachers side by side, each with its address, name and one line. The archive and the collections print the links of a subject under its title (`minisites/framework/modules/aids.ts`: `withAids`), so a new guide or text shows everywhere with the next build. `npm run check:links` fails when an address has no page, or when a text's line gives another number of classes than its page has.

`/study-aids/` on the collections' host (`minisites/sites/_index/study-aids.ts`) gathers all of them with the search, the stories and an example of the notes. A part with nothing in it is left out, with the links to it. Ways in: a card on the list of collections and on the landing page, and the footers.

## Stories

Explore's `/stories/told` lists the tellers, and `/stories/told/<speaker id>` the stories of one, each playing from where it starts, with the lines and the lesson folded. Only stories told whole that make sense without their class are listed (`alone`, and `extent` full); the others stay on their recording's page. A teller with over 40 is divided by series. The data build writes them to `dist/notes/v1/stories/`, a file a teller. Not by person or by day yet: the notes have names and days as free text, not matched ids.

## Study guides

What a guide is and how one is made: [../../annotations/docs/guides.md](../../annotations/docs/guides.md). The published files (`annotations/data/public/guides/`, made for each build with the class notes) become `guides.json` in the data build (`Guide` in `packages/data/src/types.ts`), and the framework module `guide` (`minisites/framework/modules/guide/`) prints them: the list, a guide's front page, a page a chapter, and the whole guide for print. A site gets the guides that name it in `site`; its `site.json` needs the four routes at the top of the module.

- The first: `/reb-chaim-shalom/guides/basi-legani-5711/`. Ways in: his home (a section of its own after "Start here", `guideShelf`), his menu, his Maamarim list, the maamar's page on every teacher's site that has one, on maamarim and in the archive, `/maamarim/basi-legani/`, `/study-aids/`, and the archive page of each of the nine recordings.
- Every page has the notice before the text. Where the transcript lost the words, the page says "The transcript wasn’t clear enough here." and offers the clip.
- Sections start closed: their titles and summaries are the chapter's index, and no page passes 3 screens (UX review, 2026-12-23).

## Teachers side by side

`/maamarim/m/<key>/passages/` lists the passages of a maamar in its order, and `…/passages/<id>/` puts what every teacher says on one of them side by side: titles, a few lines, and the second it starts at. Teachers are in alphabetical order (the English names, in both languages). The maamar's page links to it, on maamarim, in the archive and on the teachers' sites. The first is Basi LeGani 5724, 19 passages from 33 classes of 6 teachers.

The list of passages, and from which second a class is on which, was made by AI from the outlines, and is a file in the private repository, `config/passages/<key>.json` (`places`: the class is on that passage from that second until the next one listed). The public build gives the parts whose text it publishes (`passages` in [../../annotations/data/README.md](../../annotations/data/README.md)), so a part that is held is on no passage. The headings are neutral: none is a teacher's own words. To add a maamar, add a file; the pages follow. A class read after the file was written has to be added to it.

## Basi LeGani

`/maamarim/basi-legani/` works without any transcript: this year's chapter, where to begin, and every chapter by year. The chapter of each maamar is data, `../../unified/data/vocab/basi_legani.json` (`basi-legani.json` in the build); a year's chapter is ((year - 5711) mod 20) + 1. 10 Shevat 5787 is January 18, 2027, chapter 17. The owner has not confirmed the count yet. Ways in: the site's menu and home, each Basi LeGani maamar, and moadim's 10 Shevat.
