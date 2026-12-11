# Our sites against the two source sites

A side-by-side look, on 2026-12-11, at how Otzer HaChassidus (otzerhachassidus.com, "otzer") and Heichal Menachem (chassidus-content.com, "HM") present their shiurim, against our static archive, our explore app and (where relevant) the mini-sites. The same content was followed on all three. Screenshots are named in the tables; they are in the session scratchpad (`/tmp/claude-0/s/576019524293/scratchpad/compare/`) and are not committed.

Markers as elsewhere: **[V]** seen on the page or measured on the data, **[E]** estimate or judgement.

## Verdict

On structure we are ahead of both sources almost everywhere. Neither source has a page for a maamar across speakers, and only otzer has a page for a chapter across speakers (8 classes, no counts, reached through a four-level accordion). Neither gives a speaker's catalog an outline with honest counts. Neither has a day page that combines sources. Otzer has no URL for a class at all, and HM's counts on folder pages count sub-folders, not recordings. The ways we fall short are in the data and in finish, not in the shape of the site. (1) Our maamar ("piece") layer is coarser and more broken than the pages built on it suggest: HM folder labels become piece tags for every item in the folder, so Reb Yoel Kahn's 29-part folder spanning five maamarim of Hemshech Samach Vov is filed under one of them, and otzer's and HM's copies of the same maamar land on two different piece pages. (2) A few site bugs leak internals: speaker ids ("#8 (14)") in the filter menus, raw sids, synthetic otzer series labels, and float durations in search. (3) The archive's series page cuts an otzer series into runs of 25 parts instead of folding parts into classes, which the local explore build already does (the deployed explore does not yet). What the sources have and we lack is small: HM's "daily studies" and "this week" shortcuts on the home page, a "new uploads" shelf, speaker photos, and accounts (saved, history, listen later).

## 1. A multi-part class: otzer 6067 "המשך תרס"ו ד"ה החודש" (Reb Yoel Kahn, 5 parts) and the Hemshech Samach Vov series

| What | Otzer | HM | Ours |
|---|---|---|---|
| Page for the class | **None**: no per-class URL [V]. The class is one row in the `/play/` result table for the book filter "המשך תרס"ו" (83 rows, 20 per load, "תוצאות נוספות" for more). `otzer-litwork-hemshech5666.png` | The class is a category: `/yi/category/30629` "החודש הזה - אדם כי יקריב", 25 items a page, Prev/Next pager (29 items, 2 pages). `hm-class-30629-yoel-kahn.png` | `/c/1006067`: title, speaker, "5 parts · 5:38:02", source, Play all, ordered parts with durations, PDF, facet chips. `ours-class-6067.png`. HM classes too: `/c/30629`, parts in runs of 25. `ours-class-hm-30629.png` |
| Parts | Click the title: the row expands in place into 5 rows "- חלק א'" … "- חלק ה'" with durations, each with play, add-to-playlist and download icons, total 5:37:58. `otzer-class-6067-expanded.png` | Items titled "החודש הזה - 1" … in folder order (`category_positions`); the folder holds five maamarim one after another (החודש הזה, ויולך, זאת חוקת, כי עמך, אדם כי יקריב) | Parts in class order with full titles ("… – חלק א'"); recording page `/r/1006067` shows "part 1 of 5", the other parts, previous/next in the series. `ours-recording-1006067.png` |
| Play in order | Add each part to the playlist by hand; the playlist is a side panel | Player `/yi/player/2555?categoryId=30629` with "Upcoming tracks" (the rest of the folder), auto-continue, ±10 s, speed, repeat, Copy link, Download, Listen Later (account). `hm-player-2555.png` | "Play all" on `/c/`; "Play from the start" on a series; Queue all in explore |
| PDF / credit | Data has `attachment` (PDF) and `courtesy`; the PDF was not visible in the result table [V] | "View Sefer" button on items with `hasBookVersion`; clicking it says "The feature is not yet available" [V]. `hm-view-sefer.png` | "The class's PDF" on class and recording pages; courtesy line when set |
| Series (the whole set by one speaker) | No series entity; filtering book + speaker gives the list | One folder per maamar per speaker, some subtitled "Series #n"; the sefer folder lists 48 of them, each with speaker and item count. `hm-category-hemshech5666.png` | `/series/1006046` (otzer, synthetic: all of R. Yoel Kahn's Yiddish Hemshech classes, 85 recordings) in runs of 25 parts, cutting across classes; raw sid `work:hemshech_samach_vav` printed under the title. `ours-series-1006046.png`. Explore (local build) folds the 73 canonical recordings into 17 classes, "5 parts · 5 h 38 min" each. `explore-local-series-1006046.png`. Deployed explore still lists parts flat. `explore-series-1006046.png` |

## 2. A sefer down to a chapter: Tanya → Likkutei Amarim → chapter 27

| What | Otzer | HM | Ours |
|---|---|---|---|
| Levels | Book filter tree: ספרי אדמו"ר הזקן › תניא › לקוטי אמרים › פרק כז (term `פרק-כז-לקוטי-אמרים`); no counts in the tree. `otzer-books-accordion.png` | ספרים › אדמו"ר הזקן › תניא › תניא - לקוטי אמרים › **speaker** › (Series #n) › פרק כז. `hm-tanya-likkutei-amarim.png`, `hm-tanya-la-yoel-kahn.png`, `hm-tanya-la-yk-series1.png` | Seforim › Alter Rebbe › Tanya › Likkutei Amarim (chapter grid 1–53 with counts, intros, series, who-teaches table) › Chapter 27. `ours-tanya-likkutei-amarim.png` |
| Chapter across speakers | Yes: filter "פרק כז" gives 8 classes, 6 speakers plus one with none, one flat list. `otzer-litwork-tanya-perek27.png` | **No.** Chapter 27 is a separate folder under each speaker and series: 14 folders named "פרק כז" (and one "פרק כז-כח") [V]. `hm-tanya-perek27-yk.png` | `/seforim/s/tanya/likkutei_amarim/27`: 58 recordings, 11 speakers, both sources plus Rabbi Baras, grouped by speaker with series subheadings (R. Yoel Kahn's 14 under 9 series), copies marked "2 copies", prev/next chapter. `ours-tanya-la-27.png`, `ours-tanya-la-27-expanded.png` |
| Counts | Result count only (8) | "N Items" on a branch folder counts its **sub-folders** (R. Yoel Kahn "16 Items" = 16 series) [V] | Counts on every chapter cell and speaker row, each linking to exactly those rows |
| Tanya as a whole | "תניא" filter: 758 classes, alphabetical, starting with Igeres HaKodesh. `otzer-litwork-tanya.png` | Per-speaker folders | Outline: parts, chapters, speakers with slices; 14 "other recordings" listed |

## 3. A speaker: Reb Yoel Kahn

| What | Otzer | HM | Ours |
|---|---|---|---|
| Entry | Speaker filter: 665 classes, one flat alphabetical list, 20 a load. `otzer-presenter-yoel-kahn.png` | `/yi/authors/8`: "3431 Items", then six folders (ספרים 5, פרשיות 5, ענינא דיומא 12, נושאים 10, התוועדות חסידים 11, ניגונים 1), counts again of sub-folders. The player shows "3786 Items" for the same speaker (the author file is stale) [V]. `hm-author-8.png` | `/speakers/8-reb-yoel-kahn`: 4,787 recordings, 3,442.5 h, sources; outline by seforim (17, Tanya 1,165 → Likkutei Amarim 717 …), rebbes, genres, topics, parshiyos, days, years of the text, maamarim and sichos (67), languages; 344 series grouped by sefer; 10 "other recordings". `ours-speaker-yoel-kahn.png` |
| Narrowing | Combine with other filters (book + speaker: 209 Tanya classes) | Speaker-scoped copy of the tree (`8-97` …) | Each count opens his slice of that subject (and narrower scopes above 400) |
| Photo, bio | None | Photo on player and author cards | None |

## 4. A maamar taught by several speakers: Hemshech Samach Vov "החודש הזה"

| What | Otzer | HM | Ours |
|---|---|---|---|
| Page for the maamar | None. Sorting by title puts the same maamar's classes next to each other ("ד"ה החודש" by R. Zwiebel, then R. Yoel Kahn) | None. Inside the sefer folder, four folders titled "החודש הזה…" by three speakers sit next to each other | Two pages, which is the problem: `/seforim/p/k9uk84xxr` "החודש הזה" (HM: 69 recordings, Yoel Kahn 49, Gopin 14, Zwiebel 6) and `/seforim/p/k98zggzlx` "החודש" under the Rebbe Rashab, "text of 5666" (otzer: Zwiebel 5, Yoel Kahn 5). `ours-piece-hemshech-hachodesh.png`, `ours-piece-rashab5666-hachodesh.png` |
| Accuracy | n/a | n/a | The HM page's 49 for R. Yoel Kahn includes folder 30629's parts on ויולך, זאת חוקת, כי עמך and אדם כי יקריב: every item takes the folder's label as its piece (`piece_method` `hm_label`) [V]. The pages for ויולך (18) and זאת חוקת (23) miss them |

## 5. A date and a parsha: 19 Kislev, Vayeishev

| What | Otzer | HM | Ours |
|---|---|---|---|
| 19 Kislev | Topic "יט כסלו": 45 classes, flat; parts of unlinked uploads show as separate rows (Likkutei Sichos 20 by R. Wechter, 7 rows). `otzer-topic-yud-tes-kislev.png` | ענינא דיומא › כסלו with tabs רעיונות / ספרים / קול רבינו / התוועדויות, then יט כסלו › book › maamar › Series #n; separately קול רבינו › התוועדות רבינו › by month › יט-כסלו › one folder per year (יט כסלו תשי"ב 8 items). Home page shows the current "ענינא דיומא" shelf. `hm-kislev.png`, `hm-kislev-seforim.png`, `hm-yud-tes-kislev-seforim.png` | `/calendar/kislev/19`: 1,305 recordings, 80 speakers, "931 about this day / 374 said on it", prev/next day, "79 of 386", named day Chag HaGeula, speaker table, 108 other recordings in groups. `ours-calendar-19-kislev.png` |
| Vayeishev | Topic "וישב": 14 classes. `otzer-topic-vayeishev.png` | פרשיות › ספר בראשית › וישב with tabs רעיונות / ספרים / קול רבינו; the home page's "פרשת השבוע" shelf. `hm-parsha-vayeishev.png`, `hm-home-yi.png` | `/parsha/bereishis/vayeshev`: 61 recordings, 16 speakers, grouped by work (Torah Or, Likkutei Sichos, Sefer HaMaamarim Melukat) then speaker, prev/next parsha, link to Torah Or › וישב. `ours-parsha-vayeshev.png` |
| "Today" / "this week" | None | Home: daily studies (תניא יומי, שיחה יומי, היום יום, גאולה ומשיח, רמב"ם יומי), this week's parsha, current holiday, new special shiurim | Explore Today wheel and luach (daily Tanya and Rambam cycles); archive home "This week / Today" block |

## 6. Search: "החודש הזה"

| What | Otzer | HM | Ours |
|---|---|---|---|
| Search | Title substring: 3 classes, all R. Yoel Kahn's Sefer HaMaamarim Melukat. The search keeps the previous filters, so a search after filtering can return 0 [V]. `otzer-search-hachodesh.png` | None (only a filter on the speaker list) | Archive `/search`: 99 recordings plus "speakers, seforim and subjects" hits (the piece "החודש הזה" 69, Series …), with speaker/language/length filters. Explore: 61 recordings folded into classes ("5 parts · …"). `ours-search-hachodesh.png`, `explore-local-search-hachodesh.png` |
| Defects | n/a | n/a | Archive search: results ordered by part number, so a class's parts are scattered (all part 1s, then part 2s); durations like "1:19:47.97999999999956"; a piece "החודש הזה · 0"; two identical series hits. Explore: an HM class titled just "Series #1", and a class fold shows only the matching parts ("5 parts" of 19) without saying so |

## Where we're behind

In order of what a reader would hit first.

1. **Piece (maamar) tags inherit the HM folder label (data).** 5,689 recordings carry `piece_method` `hm_label`. Where an HM folder holds several maamarim (folder 30629: five maamarim in 29 items), every item gets the first one's piece, so piece pages overcount one maamar and miss the others. Niggun albums and folders like "ענינא דיומא" also become pieces (`piece:none:0:ניחח_1`). Suggestion: in `unified/`, tag pieces per item from the item's own title prefix where it differs from the folder label (with its own `piece_method`, per AGENTS.md "Data first"), and don't make pieces from folders whose genre is niggun or whose label is a section name. A rough count finds about 90 folders whose items' titles start with more than one prefix [E].
2. **One maamar, two piece ids (data).** HM gives `piece:hemshech_samach_vav:0:החודש_הזה` (under the work); otzer gives `piece:rashab:5666:החודש` (under the rebbe, year from the title). The same maamar by the same two speakers (R. Zwiebel, R. Yoel Kahn) is split across two pages, and the otzer one is not under Hemshech Samach Vov. Suggestion: when a recording has a work, key its piece by the work, and map otzer's Hemshech titles onto the HM piece list (aliases already exist on subjects). 1,032 of 2,361 pieces have no rebbe or work (`piece:none:…`), and 128 have no recordings but still show in search [V].
3. **The archive series page cuts classes (UI).** `/series/1006046` shows 85 parts in runs of 25, and run 51–75 starts at part 4 of a class. The data has the classes (`units.json`). Suggestion: list a series as its classes (title, parts, duration, Play) the way local explore does, and keep runs of 25 only for series without units. Also explain the 85 (archive, copies kept) vs 73 (explore, copies folded) for the same series.
4. **Internals on the page (UI).** Speaker filter menus on subject pages read "#8 (14)", "#9001 (9)" instead of names (`ours-tanya-la-27.png`; seen on every piece, section, day and parsha page checked); the series page prints `work:hemshech_samach_vav`; explore's chip and "This is the page for" show the synthetic otzer series label "אידיש / 17 classes" (the archive already builds "<work> — <speaker> (<lang>)" from columns; the label belongs in `unified/data/series` so both read it); explore titles an HM class "Series #1"; Likkutei Amarim lists a section labelled "v1".
5. **Search results (UI).** Group a class's parts under the class (the units are in the data), format durations as whole seconds, drop subjects with 0 recordings, merge duplicate series hits.
6. **Deployed explore is behind the local build (deploy).** The deployed `/browse?se=1006046&group=work` lists parts flat; the local build folds them.
7. **"Today" on the archive home and a "new" shelf (UI, partly data).** HM's home is a set of shortcuts: the daily studies, this week's parsha, the current holiday, and new special shiurim. We have the luach; the archive home could show today's Tanya/Rambam/Hayom Yom and the parsha as shelves, like explore's Today. A "recently added" shelf needs an upload date: otzer has one (`date`), HM's `Last-Modified` is a migration date, so it is a data gap for HM.
8. **Teacher-archive rows in date order (UI).** Rabbi Baras's 9 recordings on chapter 27 are listed out of order (05-12, 05-07, 05-06 …) although the teacher data carries `recorded_date`; sort by it.
9. **Speaker photos and short bios (data).** HM shows a photo for each speaker. We have none; rights would need asking.
10. **Saved / history / listen later (UI).** HM has accounts for these. Explore keeps a queue and "continue" in `localStorage`, which covers most of it without accounts; nothing to do unless the owner wants accounts.
11. **HM `has_book_version` and `is_allow_download` (data).** Both are in `chassidus/data` but not carried into `unified/`. "View Sefer" is not live on HM, so this is low priority; the download flag matters only if the audio policy ever offers downloads of HM audio.

## Where we're ahead

- **A page per class**, with a stable URL, ordered parts, total duration, Play all, PDF and credit. Otzer has no class URL at all; HM's class is a folder whose title is often just "Series #n".
- **A chapter across all speakers and sources** (`/seforim/s/tanya/likkutei_amarim/27`: 11 speakers, HM + otzer + Rabbi Baras, series subheadings, copies marked, prev/next chapter) and a sefer page with a numbered chapter grid with counts. HM scatters chapter 27 over 14 per-speaker folders; otzer has the cross-speaker list but no counts, no grid and no prev/next.
- **A page per maamar across speakers.** Neither source has one. Once the piece data is fixed (gaps 1–2), this is the clearest thing we add.
- **Speaker pages that outline**: hundreds of recordings become sefer › part with counts that open exactly that slice. Otzer gives 665 rows alphabetically; HM gives six folders whose counts are sub-folder counts and whose total is stale.
- **Honest counts everywhere.** HM's "N Items" on a branch folder counts sub-folders; our counts are recordings and link to what they count.
- **Days of the year that combine sources**, split into "about this day" and "said on it", with prev/next day and named days. HM has a deep, tabbed tree; otzer a flat topic list.
- **Cross-site duplicates** are detected and marked ("2 copies"), and HM's series structure (Series #1 … #16) survives as subheadings inside our pages rather than being the only way in.
- **Search** across titles and subjects with filters; HM has none, otzer's matches title substrings and silently keeps earlier filters.

## Method

2026-12-11, Playwright with headless Chromium at 1280×900, deviceScaleFactor 1.

- **Otzer**: about 11 page loads over 20 minutes, at least 2 s apart: `/play/`, the book filters המשך תרס"ו, תניא, פרק כז, the speaker filter Reb Yoel Kahn, book + speaker combined, the topics יט כסלו and וישב, and one free-text search; class 6067 expanded in place. No crawling and no AJAX calls outside the page's own.
- **HM**: www.heichalmenachem.com is a London shul's Weebly site, not the catalog (`hm-home.png`); the catalog is chassidus-content.com, which was used throughout. About 16 page loads: home (yi), category 28148 (Sefer HaMaamarim 5666), 30629, player 2555, Tanya 540 → 623 → 717 → 25880, player 9488 (and "View Sefer"), author 8, the authors index, Kislev 47689 → 47735 → 54191, parsha 131. Category ids were looked up in `chassidus/data/catalog/categories/`.
- **Ours**: the static archive from `sites/dist/archive` (build f7518cfdf1de9df9) served locally: `/c/1006067`, `/c/30629`, `/r/1006067`, `/series/1006046`, the two piece pages, `/seforim/w/tanya/likkutei_amarim`, `/seforim/s/tanya/likkutei_amarim/27`, `/speakers/8-reb-yoel-kahn`, `/calendar/kislev/19`, `/parsha/bereishis/vayeshev`, `/search?q=החודש הזה`. Explore both deployed (explore.shiurim.torahlearningtools.com) and from the local `sites/dist/explore` build: `/browse?se=1006046&group=work`, `/browse?q=החודש הזה`.
- Data checks on the committed data: `unified/data/recordings/` (piece tags and methods of the otzer 6067 parts and the HM 30629 items), `sites/dist/data/v1/units.json` and `subjects.json` (piece counts).
