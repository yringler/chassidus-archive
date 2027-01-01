# AI features: found easily, put away easily

How the texts made from transcripts are met, opened, and put away, on the four sites. What they are and how they are made: [transcript-features.md](transcript-features.md). Designed 2026-12-23 after the owner's remarks ("not hide it, but also not overwhelm with data people can't get rid of"): three UX agents (finding, listening, calm) worked apart, the drafts were merged, and a fourth tried to break the result.

**Principle.** A person meets a feature where its subject is, in words that say what they get. While a class plays, one line on the player is all that is added. Everything AI wrote about a class can be switched off once, for all four sites.

## Words (nobody writes their own)

| Feature | English | Hebrew |
|---|---|---|
| The notes on a class (was "What's inside") | AI notes | סיכום AI |
| Stories (was "Told in classes") | Stories from classes | סיפורים מתוך שיעורים |
| Side by side (was "Passage by passage") | Teachers side by side | מגידי השיעור זה לצד זה |
| Pages of the printed text: Tanya, Torah Or, Likkutei Torah, Derech Mitzvosecha, the Rambam, Tehillim, Derech Chaim, Shaar HaYichud (was "Open the text") | Follow along in the text; on a row or the player "Follow in the text" | לעקוב בפנים |
| Guides | Study guide(s) | מדריך לימוד, מדריכי לימוד |
| Search | Search inside classes | חיפוש בתוך השיעורים |
| The page that gathers them | Study aids (AI) | עזרי לימוד (AI) |

## A. The player's line, B. the panel (collections and explore)

One custom element for both, `<tlt-notes>` in `packages/ui/src/notes-element.ts`; each site gives it an adapter (`NotesHost`). The archive prints the notes in its page and shares the words, the setting and the rules.

- The line is on the top edge of the docked player, at least 44 px high: `[AI] <the part being heard> · 11 parts`, and at its end `Follow in the text` when the class can be followed (on a phone `Text` when both are there). It comes with the player, its space known from the row, not from the notes file. Neither: no line.
- A tap opens the panel, a tap again (`Hide`), ✕, Escape or Back closes it. Audio goes on.
- The panel ends above the player and starts below the site's header on a desk; on a phone it is a sheet of at most 80% of what is above the player.
- It never scrolls by itself, not on opening either: under the notice it prints `Now: <part>` with its gist.
- Notice: short when opened from the player, full from a row or a link. It ends with `Turn off`.
- It goes on with the class: the next class's notes replace those of the one that ended; no notes, it closes. Opened by hand on another class, it stays, with `Play this class`.
- On a Tanya text page the line has no text link, and the page's own "Last read here · Paragraph 15" stands in the same strip, not in a second one.

## C. Rows

A bordered button `AI notes` (no count: thirty different counts are noise), 32 px high with a 44 px touch area, at the end of the length/language line on a phone and first among the links on a desk. In a list narrower than 38rem (a card in columns) the links stand under the title, by the list's own width (`framework.css`, `@container ms-list`), so that they never squeeze it. A row whose class can be followed also has a small `Follow in the text` link. Neither: nothing. A list where 10 or more, but not all, have notes gets a chip after the languages, `With AI notes 60`, showing exactly those.

## D. The setting

`AI notes`: On (default) · On, and open when I press play · Off. A cookie on the parent domain (`tlt_notes`, `packages/ui/src/notes-setting.ts`), put on `html[data-ai]` before the first paint by the language snippet. It is at the foot of the panel and of the archive's notes, in every footer, and on the archive's `/about#ai-notes`.

- "Open" acts only on the visitor's own press of play, never when the next class of a list begins; closing the panel holds for the visit.
- "Off" hides what is marked `data-ai-part`: row buttons, the line's notes part, the archive's notes block and its three search results, moments in explore's search. `data-ai-off` shows in their place (`AI notes are off · Turn on`). Links to guides, stories, side by side and the Tanya text stay: they show nothing until they are pressed. A notes address opened directly still shows them, with the full notice.

## E. Links where the subject is ("aids")

The data build writes them once, `dist/data/v1/aids.json` (`packages/data/src/aids.ts`); no site works them out itself. Under the title and counts of a maamar's or chapter's page, on the archive and on the collections: plain rows of at least 44 px with a divider, no boxes, no heading, in the order text, guide, side by side. None: nothing.

- `Follow along in the text`: "The printed chapter. AI marks the place as the teacher reads. 96 classes, Hebrew and Yiddish." On Torah Or, "The printed maamar". No AI tag: the text is the sefer's. The count and the languages come from the data.
- `Study guide` and `Teachers side by side` have the tag; their one-line descriptions are left out on a phone.
- A recording's page in the archive has them under its player.

## F. One gathering page

`collections…/study-aids/`: the full notice; search inside classes (a box that sends to explore); study guides; teachers side by side; the texts to follow, Tanya by part and the other sefarim by their lists; stories from classes; a sentence on AI notes with an example. Built from the data. Doors: a card on the landing page and on the list of collections, explore's menu and Stories page, and the footers of the archive and every collection.

## Not done, and why

- **Opening on play for everyone:** the panel covers most of a phone just when someone wants to pause, skip, or put it in a pocket. It is a choice.
- **A floating button:** it covers rows, competes with the player, and says nothing about what it holds. The line does its work.
- **Lit:** a dependency for one element.
- **Tours, "new" badges, pop-ups; a notice that can be dismissed; taking a closed panel to mean off.**
- **Later:** finding guides in the collections' find box, grouping guides past 12, a Next part button in the panel.
