# Interactive site (`explore`)

The second way into the same 36,017 recordings: one page application that holds the whole catalog in memory, so every filter, chart and queue responds at once. It never becomes a second archive. Each recording, speaker and subject has exactly one canonical page, on the static site, and this site links there for anything that is reading rather than exploring.

Markers and path conventions as in [concept-static.md](concept-static.md).

## Principles

1. **Every interaction answers a question a learner has**: what should I learn today, who teaches this chapter, where was I, what comes next. A view that only looks good is cut.
2. **The whole catalog is one fetch.** `recordings/index.json` is **[V]** 3.3 MB, 471 KB gzip, for all rows with title, speaker, duration, language, facets, series, part and cluster. After it loads, nothing waits on the network except audio.
3. **State lives in the URL.** Every view, filter and selection is a shareable link. Listening state (queue, positions) lives in `localStorage`.
4. **Detail lives on the archive.** Source paths, duplicate lists, credits, PDFs and flags are shown only on `archive…/r/<id>`. Here a recording is a row or a card with Play, Queue and "Open page".

## What the data cannot do

The brief suggested "the shape of a speaker's output over time". **[V]** The data has no recording dates: `year` is the year of the text being taught, otzer's `date` is an upload date, and HM's `Last-Modified` is a migration date (`../unified/docs/findings.md`). The speaker view below is built on what a speaker teaches instead, and the timeline is of the texts.

## Where you are, and how long a view is

Every view (except the Today wheel and the queue) tells the shell where it is through a small store (`src/lib/place.svelte.ts`: trail, current level, previous and next sibling). The shell draws it as one line above the view: a breadcrumb (`nav[aria-label=Breadcrumb]`, last item `aria-current=page`) and written previous/next links (`rel=prev`/`rel=next`). A view with more than 8 sections can also pass them for a section index (`nav[data-sec-index]`, counts in `.n`, one "Expand all" button); groups are closed `<details data-sec id>` elements, so the page stays short without JS. Each view aims at under two screens (1,600 px at 1280×800); `apps/explore/test/e2e/heights.pw.ts` measures eleven of the heaviest URLs in English and Hebrew.

## Experiences

### 1. Today (`/`): the calendar wheel

- **Purpose.** Answer "what should I learn today?" in one screen.
- **What it shows.** A ring of the Hebrew year: 12 or 13 month arcs, one tick per day, tick length = recordings for that day. Today is at the top. The centre shows the Hebrew date, this week's parsha and three stacks: *for today* (recordings tagged with today's date), *for this Shabbos* (the parsha), *coming up* (the next named day or date with at least 20 recordings).
- **Data.** `cal` and `cal_role` on recordings: **[V]** 16,538 recordings carry a calendar tag over 386 days and 15 named days; a day has a median of 13 recordings and at least 3; 19,189 tags are `occasion` and 9,691 `delivered`. `parsha`: **[V]** all 54 have recordings, median 77. Month totals range from 229 (Adar I) to 4,225 (Kislev) **[V]**, so tick length uses a square-root scale.
- **How it is computed.** The build writes `calendar/luach.json`: for each civil date from the build date to three years on, the Hebrew month and day as a `cal:` sid, the parsha sid for the diaspora and for Israel, and named days ([data-layer.md](data-layer.md#calendar)). The client looks up today's civil date; nothing calendrical is computed in the browser. A "after nightfall" switch moves to the next Hebrew date, since the day starts at sunset and the site does not know the user's location.
- **Interaction.** Drag or arrow keys turn the wheel; a day opens its stack; inside a stack, the rows split into "about this day" and "said on this day", with a speaker and language filter that remembers the user's choice. Play starts the first row; "Queue all" adds the stack. A stack of up to 400 rows lists all of them in a scrolling box (no "Show more"); a longer one is an outline by speaker (by language when a speaker is already chosen), each entry with its count, linking to exactly those rows: the day stack narrows itself (its own speaker or language filter, keeping the about/said split), the other stacks open the same filter in Browse plus the speaker. Rows with no speaker are listed under the outline. (Owner decision #13.)
- **Months.** `/day/03` is a grid of the month's 30 days (`data-grid=month`), each cell with its recording count and shaded by it, named days listed under it, previous and next months linked; a day's breadcrumb is Today › month › day. On a day, "This week" and "Daily learning" are closed sections.
- **Deep links.** `/today`, `/day/09-19`, `/day/09`. Each stack header links to the archive's `/calendar/…` or `/parsha/…` page.
- **Tanya Yomi (pipeline d1-10).** In "Daily learning", when the luach day has `learning.tanya.portion` the Tanya column is two stacks. *Today's portion* lists the day's daily-Tanya classes (`portion.r`), under the portion's `brief` label, with its cycle chip ("Regular year" / "Leap year", from `portion.cycle`, never the date's own year) and, for each chapter, its `part` ("Middle of Igeres HaKodesh 26"). *The whole chapter* (plural when the portion spans two) lists every class on each `portion.chapters[].sid`, the section facet, so the daily rows, which carry no `section`, drop out by themselves. It is labelled as the superset of today's portion; its count is exactly what "All N in Browse" opens (the same filter), and each chapter links to its archive page and its Voices panel. Without `portion` (older builds, the fixture) the single stack over `learning.tanya.sids` stays. Helpers and wording: `src/lib/tanya.ts`. Daily Rambam is unchanged (its sections are the classes).

### 2. Browse (`/browse`): faceted exploration

- **Purpose.** The workhorse, and the view that exposes all the data: narrow 36,017 recordings by any combination of facets and see what is left.
- **Facets.** Speaker (209), rebbe (7), work (57, as a tree), section (shown once a work is chosen), genre (10), parsha, calendar month, year of the text (a range slider over 5547–5787 with a histogram), topic and tag (searchable list, 670), person (76), language as listed (3), duration (six buckets), source (HM, otzer, gurari, baras), and "has a copy on the other site".
- **How it is computed.** One bitset per facet value over the row ordinals, built once in a Web Worker when the index arrives (**[V]** 4.6 facet values per row on average, so about 170,000 set bits). A filter is an AND of ORs over bitsets; counts for every other facet value are recomputed on each change. With 36,000 rows this stays under a frame **[E]**.
- **Interaction.** Facet rail on the side (a drawer on a phone), live counts beside every value, values that would give zero greyed out. A text box filters titles with the same normalizer as search. The result list is virtualized, sortable by title, duration and part order, and can be grouped by speaker, work or series. Duplicates are collapsed to the canonical recording by default (**[V]** 3,297 rows fold away); a switch shows them.
- **Long results.** An ungrouped result over 400 rows offers one-click grouping by speaker, work or series. Grouped, the list becomes an outline of the groups (owner decisions #10–13, the same rule as the archive's outlines): one entry per group with its count, largest first, in a grid (series sit under collapsible speaker sections, since series labels repeat across speakers); each entry is a link (it can open in a new tab), and choosing one filters to that group alone (its chip appears; removing it returns to the outline), so the count is exactly what the entry opens. Works group one level at a time: the top-level works, then the parts of the chosen work (a part replaces its parent in the filter). A "Group" menu in the bar ("All groups" plus every group with its count) does the same from the keyboard. Groups under 10 rows and the rows no filter can select ("No speaker", "No series", "No work", "No narrower work") are listed under the outline under "Not in the groups above"; when those come to more than 400 rows, the small groups become a second, collapsible outline (series under their speaker) and the unselectable rows are paged 200 a page, with a line saying why and a pager above and below the list. When the result holds a single group, its rows are listed as before.
- **Controls from anywhere in the list.** The search box, the active-filter chips, the count and a Back-to-top button form a dock. Where there is room (wider than 52rem and at least 40rem tall) the dock pins under the header once its place scrolls away, beside the sticky rail; on every other screen, short landscape ones included, the rail is a drawer. Elsewhere it comes back on a scroll up (48px) and leaves on a scroll down (32px), never while it holds focus or the pointer, while the filter drawer is open or while typing with an IME; scrolls the page makes itself (Back to top, a filter change that resizes the page, a group pick) do not move it. A floating button above the player bar (with the active-filter count) opens Filters, Search or Back to top. The dock keeps its place in the page, so pinning it never moves the list.
- **Deep links.** The filter is the query string: `/browse?work=tanya/likkutei_amarim&sec=27&lang=yi`. When a filter is exactly one entity, a banner offers "This is the page for <entity>" linking to the archive.

### 3. Seforim (`/seforim`): the map of rebbe → work → section → piece

- **Purpose.** Show what exists for the text you are learning, and how well each part is covered, before you pick a class.
- **What it shows.** A zoomable icicle: rebbes as the first column, their works, the parts of a work, then sections, then pieces. Width = hours of recordings; shade = number of distinct speakers. For numbered works (Tanya's 53 chapters, Rambam's chapters) the last level is a strip of numbered cells, so gaps are visible.
- **Data.** `subjects.json` gives the tree through `parent_sid`: **[V]** 57 works with recordings, 1,470 sections, 2,349 pieces. Coverage comes from the index: 20,606 recordings carry a work, 14,088 a section, 10,598 a piece **[V]**. The five largest works hold over 2,000 recordings each and the median work 186 **[V]**, so the default zoom is one rebbe, not everything.
- **Interaction.** Click to zoom, breadcrumb to zoom out, hover or focus for hours / recordings / speakers. Selecting a section or piece opens the **Voices** panel (below). Keyboard: arrows move between siblings, Enter zooms.
- **Deep links.** `/seforim/tanya/likkutei_amarim` mirrors the archive's `/seforim/w/…`; the panel's title links there.

### 4. Voices (panel and `/voices/<slug>`): one text, several teachers

- **Purpose.** Choose a teacher for a chapter or maamar by comparing what is on offer.
- **What it shows.** For one section or piece: one row per speaker with the number of parts, total length, language and source, a bar for length, and Play on the first part. **[V]** 385 pieces are taught by two or more speakers; Tanya chapters by many more.
- **How it is computed.** Group the rows that share the `section` or `piece_sid` by `speaker_id`, then by class or series; order parts by `part_no`.
- **Long sets.** Over 400 parts or more than 12 sets, the page becomes an outline of the next level down (`/voices/<child>?sp=` with counts), and sets are grouped by year in closed sections. `?sp=<id>` shows that teacher alone, with the others under "Other teachers".
- **Interaction.** Play a speaker's first part; "Queue this speaker's set"; switch speaker while keeping the chapter. Cross-site copies are folded and marked "also on otzer".
- **Deep links.** The archive's piece and section pages are the canonical versions of this panel; "Open page" goes there.
- **Daily Tanya portions.** On a Tanya chapter (a section in `calendar/tanya-yomi.json` `by_sid`, loaded on demand), the panel ends with "Daily Tanya portions in this chapter": closed sections per cycle (Regular year, then Leap year) with their portion and recording counts, each portion (`id="ty-<tyid>"`, in `ord` order) with its day(s) from `cal` linked to `/day/<slug>`, its `part` of this chapter, the other chapter it spans, its recordings `r` and Play all. They are labelled as parts of the chapter and are not in the counts above. A `#ty-<tyid>` link opens that portion's cycle.

### 5. Speaker (`/speakers`, `/speakers/<id>`): what a teacher teaches

- **Purpose.** Meet a teacher through the shape of his teaching, then start somewhere sensible.
- **What it shows.** The index is a field of circles sized by hours and grouped by main language, with a name filter. **[V]** 107 of the 208 speakers have five or fewer recordings, so the index has a "five or more" default with the rest one click away. A speaker's view has three linked charts: hours by rebbe (a bar), hours by work (a treemap), and the years of the texts he teaches (a histogram over 5547–5787; **[V]** 160 speakers have recordings with a year). Below them: his series with progress rings (if the user has listened), and "start here", the first part of his largest series.
- **How it is computed.** Aggregations over the speaker's rows in the index; nothing precomputed.
- **Interaction.** Clicking a bar, tile or year range filters the other two charts and the list beneath (crossfilter). "Open in Browse" carries the selection over.
- **The list beneath** (owner decisions #10–13, AGENTS.md "Pagination and counts"). Up to 400 recordings are listed in full, with series subheadings when they come from two or more series. Above 400 the list becomes outlines, chosen from the data: the levels (top-level work, series, genre, date, parsha, year of the text, topic, person; a level whose rows all share one value splits at the next depth, e.g. a speaker who teaches only Rambam is split by its books) are added, the one holding most of the still-unlisted rows first, until at most 400 rows are left; those are listed under "Not in these groups". Each entry opens Browse with the speaker, the current selection and that value, and its count is the count Browse shows (a row counts only if Browse's filter returns it: Browse matches a rebbe only by the subject on the row, so the few rows whose rebbe is derived through the tree stay on the page). A selection Browse cannot express ("No work tagged", "No rebbe tagged") is split instead by year of the text on the page itself (`from`/`to`). **[V]** With today's data 22 speakers have more than 400 recordings; across them and their common selections every entry's count equals Browse's (477 entries checked). Two selection states are left with more than 400 rows that nothing can split (recordings tagged with no work, year or rebbe): speaker 8 with "No work tagged" (722 rows) and speaker 50 with "No work tagged" (405). By the owner's exception (AGENTS.md) such a remainder is paged, 200 a page, with a line saying why.
- **Series.** Every series with recordings is shown (no "Show all" button); more than 8 are grouped by sefer (the series' top-level work) in a grid of closed sections, largest first, "Other" last, each summary saying how many series and recordings it holds. The outline levels and the remainder are closed sections too; the remainder groups itself by series (or by 25) when it has more than 15 rows. A level counts as an outline only when no one value holds 95% of the rows.
- **Deep links.** The speaker's name links to the archive's speaker page.

### 6. Timeline (`/timeline`): the texts by year

- **Purpose.** Find maamarim and sichos by when they were said, the way the seforim are organized.
- **What it shows.** A horizontal axis of years 5547–5787 coloured by rebbe, bar height = recordings teaching a text of that year. **[V]** 14,838 recordings carry a year across 141 years; the 5720s–5740s hold 8,041 of them and 5666 alone has 457. Selecting a year lists that year's pieces (`piece:<owner>:<year>:…`) in calendar order where the piece's recordings carry a date.
- **Interaction.** Brush a range, pick a year, open a piece into Voices. A rebbe legend toggles rebbes.
- **A year's pieces** are grouped by month (dated pieces), by chumash (parsha pieces) and "Other", closed when a group has more than 15; the breadcrumb is Timeline › decade › year, with the previous and next years that have pieces.
- **Deep links.** `/timeline/5729`; the year heading links to the archive's `/years/5729`.

### 7. Queue and Continue (`/queue`, and a bar on every view)

- **Purpose.** Listen across views without losing your place, and pick up a series where you stopped.
- **What it does.** A persistent player bar (`<tlt-player>`, shared with the archive) with a queue drawer. Positions are saved per recording; a recording counts as finished at 95%. The Today view shows a **Continue** shelf: each series or class the user has started, with a progress ring and the next unfinished part.
- **Data.** `series_id` and `part_no` on recordings (**[V]** 11,522 recordings are in a series and 11,039 of those have a part number; 296 series have at least 5 recordings), class membership from `recordings/detail/`, and the linked series on the other site (`series_links.json`) so progress carries over when the same series exists twice.
- **How "next" is computed.** In order: the next part of the same class; the next recording of the series by `part_no` then id; the next section of the same work by the same speaker; otherwise nothing, and the bar says the series is complete.
- **Storage.** `localStorage` only, keys `tlt:queue`, `tlt:pos:<id>`, `tlt:done:<id>`. No account and no server. Export and import of this state as a file is provided; sync across devices would need a Worker and storage and is not in this design.
- **Handover.** "Open page" on any row goes to `archive…/r/<id>?t=<seconds>`, and the archive's "Explore this" links come back with the matching filter. The two sites are different origins, so they do not share `localStorage`; the `t` parameter is the only state passed.

## What is not built

- No waveform or audio analysis (the hosts send no CORS headers).
- No recommendations by similarity. There is no content to compare until transcripts exist.
- No accounts, comments or ratings.

## Technology

- **Svelte 5 with Vite, TypeScript strict, as a client-rendered single-page app.** Reasons: the views are stateful charts over one in-memory dataset, which is what a compiled reactive framework is for; Svelte sets properties and listens to events on custom elements directly, so Web Awesome components need no wrappers; and its runtime is small. No SvelteKit and no server rendering: the static site is the server-rendered version of this content.
- **Charts** are hand-written SVG (Canvas for the wheel's ticks) with `d3-scale`, `d3-shape` and `d3-hierarchy` only. No chart library.
- **Components**: Web Awesome, imported one by one (drawer, dialog, select, slider, tab group, tooltip, tag, switch, progress ring, input, button, icon). **[V]** A bundle of 20 such components is 387 KB, 91 KB gzip; the first component alone costs 41 KB because it brings the shared base.
- **Workers.** Heavy work (bitsets, search) runs in a Web Worker so the main thread only draws.

| Budget (compressed) | Limit |
|---|---|
| JavaScript for the first view (framework, shell, Today, player) | 90 KB |
| Web Awesome components, loaded when first needed | 95 KB |
| Each further view | 30 KB (Speaker 32 KB: its list carries the pagination rule's outline and the paged remainder, owner decision 13) |
| CSS | 20 KB |
| `recordings/index.json` | **[V]** 471 KB gzip today; alarm at 700 KB |
| Time to a usable Today view on a mid-range phone on 4G | 2.5 s **[E]** |

- **Loading order.** The shell and `calendar/luach.json` plus `calendar/counts.json` (a few KB) draw the wheel at once; the index streams in behind it and fills the stacks. A service worker caches the shell and the data files by their hashed names, so a second visit starts from cache.
- **Routing.** History API paths. The Worker's assets are configured with `not_found_handling: "single-page-application"`, so any path returns the shell ([stack.md](stack.md#wrangler)).
- **Search engines.** Every view sets `<link rel="canonical">` to the matching archive page where one exists, and the site's `robots.txt` allows only `/`. The archive is the indexed copy.
- **Accessibility.** Every chart has a table equivalent behind a "Show as table" switch and is fully keyboard-operable; motion respects `prefers-reduced-motion`; the Hebrew interface mirrors the layout (the wheel still turns in calendar order).

## Room for transcripts

When `transcripts/` exists: Voices can show where each teacher starts the text, the player gains "jump to this line", and Browse gains a full-text box backed by the chunked index. None of this changes the views above.
