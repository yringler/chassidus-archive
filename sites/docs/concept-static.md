# Static archive site (`archive`)

The conservative site: prerendered HTML for every recording and every entity, readable and navigable with JavaScript off. JavaScript is added only for the audio player, search, list filters and keeping audio alive across page changes.

Markers: **[V]** measured on the committed data (2026-12-10; the commands are in [data-layer.md](data-layer.md#measurements)), **[E]** estimate or judgement, **[G]** guess to check. Paths are relative to `sites/` unless they start with `../`. "HM" is chassidus.com (Heichal Menachem), "otzer" is otzerhachassidus.com.

## What the data allows

- **[V]** 35,149 unified recordings (`../unified/data/recordings/`), plus 669 gurari and 199 baras files that are in R2 (`../gurari/data/audio/files/`, `../baras/data/audio/files/`, `status` = `uploaded`): **36,017 recordings** on the site.
- **[V]** Titles are Hebrew-script for 28,551 unified recordings (81.2%), Latin for 6,575 (18.7%), mixed for 8, and 15 have no letters. One title is empty. The median title is 23 characters, the longest 118. So a title fits on one line on a desktop and wraps at most twice on a phone.
- **[V]** Durations: median 28.6 min; 5% are under 3.6 min, 5% over 68 min; the longest is 4.2 h; 2 have none. Buckets: under 5 min 2,646, 5–15 min 5,792, 15–30 min 10,816, 30–60 min 12,206, 60–90 min 3,353, over 90 min 334.
- **[V]** Facet coverage of the 35,149: genre 23,461, work 20,606, rebbe 17,277, calendar 16,538, year 14,838, section 14,088, a piece (named maamar or sicha) 10,598, parsha 4,450, topics 3,629, persons 975. 608 recordings have no facet at all, and 2,446 have no speaker. Pages must look right with any of these missing.
- **[V]** `year` is the year of the text being taught (5547–5787), not the year the class was given. No recording date exists for either site: otzer's `date` is the upload date and HM's `Last-Modified` is a migration date (`../unified/docs/findings.md`). Nothing on the site may present `year` as "recorded in".
- **[V]** Speakers are very uneven: 208, of which 8 have at least 1,000 recordings, 39 at least 100, and 107 five or fewer. The Rebbe (5,958) and Reb Yoel Kahn (5,887) are a third of the archive.
- **[V]** 3,297 recordings are non-canonical members of a duplicate cluster (`../unified/data/clusters/`), so the archive holds 31,852 distinct unified recordings.

## Audio: what can be played

| Source | Recordings | Where the audio is | Playable in a browser `<audio>` |
|---|---|---|---|
| HM | 26,178 | `https://media.heichalapp.com/{file_path}{file_name}.mp3`, public R2, Range supported, 64 kbps mono (`../chassidus/docs/media/audio.md`) | **[V]** 26,077 answer 200, 101 answer 404 (`../chassidus/data/hosting/media_head/`) |
| otzer | 8,971 | Linode Object Storage, `url` in `../otzer/data/catalog/media/` (8,970; 1 on the web server) | **[V]** public, Range supported (`../otzer/docs/hosting.md`). 8,905 `audio/mpeg`, 66 WAV. 2,674 are 32 kbps |
| gurari | 669 | `public_url` on `chassidus.torahlearningtools.com` (the owner's R2), 96 kbps mono, −18 LUFS | **[V]** all uploaded, 487.1 h |
| baras | 199 | same | **[V]** all uploaded, 103.2 h |

- **[V]** Only the 868 teacher-archive files are on storage the owner controls. For the other 35,149 the site can only **hotlink** the original hosts.
- **[V]** HM's download agreement says private use only and no republishing, and 6,748 HM items are marked `is_allow_download: false`. otzer shows no licence, and 1,375 of its classes credit a third party (`../otzer/docs/migration-notes.md`). **Whether the site may play this audio at all is the owner's decision** (see [stack.md](stack.md#owner-decisions)). otzer pays for Linode egress, so hotlinking costs them money **[E]**.
- The design therefore puts playback behind one switch per source, `config/audio-policy.json` ([data-layer.md](data-layer.md#audio-policy)): `play` (embed the player), `link` (no player; a button to the source site) or `hide`. The pages below describe `play`. With `link`, the player block becomes "Listen on chassidus-content.com" (`https://chassidus-content.com/{lang}/player/{hm_item_id}`, `../chassidus/docs/api/web-routes.md`). otzer has no per-class URL **[V]** (`../otzer/docs/site-structure.md`), so `link` for otzer can only point to its `/play/` page filtered by speaker.
- A recording's **play source** is chosen at build time, in this order: an R2 copy (240 HM items are the same recording as a gurari file at tier A, `../gurari/data/crosswalk/hm/`), then HM, then otzer. Within a tier-A cluster, a member whose own file is a 404 borrows a sibling's URL. No download button is shown for hotlinked audio; R2 audio gets one.
- `<audio>` plays cross-origin files without CORS. Anything that reads samples (waveforms, Web Audio) would need CORS headers the hosts do not send, so the design has none.

## Information architecture

Six ways in, all visible in the global navigation, plus search:

```
Home
├── Speakers            208 + Rabbi Baras
├── Seforim             rebbe → work → part → section → piece (maamar / sicha)
├── Calendar            parsha (54) · month → day (386 days) · named days (15)
├── Topics              topics (155) · tags (515) · people (76) · genres (10) · years (141)
├── Series              628 series · 111 teacher-archive folders
├── Sources             the two original trees, as their sites arrange them · zichronos.app's own arrangement
└── Search
```

Every recording page links up to each of these, and every list links down to recordings, so any recording is at most three clicks from the home page.

## URL scheme

URLs are ASCII, lower case, with no trailing slash and no query strings for content. Every id is one the data already defines (`../unified/data/README.md#ids`), so URLs survive a rebuild.

| Page type | URL | Count |
|---|---|---|
| Home | `/` | 1 |
| Recording | `/r/<id>` | **[V]** 36,017. `<id>` is the unified `rid` (`/r/5411`, `/r/1004280`); a teacher-archive file is `g-<k>` or `b-<k>`, `k` = its shard `key` in base 36 |
| Class (a multi-part unit) | `/c/<uid>` | **[V]** 5,976: 1,372 otzer classes with more than one part and 4,604 HM leaf categories with at least 2 items |
| Speaker index, speaker, speaker × subject | `/speakers`, `/speakers/<speaker_id>-<slug>`, `/speakers/<speaker_id>-<slug><subject path>` | **[V]** 1 + 208 speakers; 2,029 slices, 13 "Speaker not listed" slices (`/speakers/unlisted<subject path>`) and `/speakers/unlisted`; 208 narrower scopes (`/speakers/87-the-rebbe/genres/farbrengen/years/5739`); 80 second pages |
| Seforim index | `/seforim` | 1 |
| Rebbe | `/seforim/<rebbe>` (`/seforim/rashab`) | **[V]** 7 with recordings |
| A rebbe's recordings on no sefer of his | `/seforim/<rebbe>/no-sefer`, by year of the text; over 400, `/seforim/<rebbe>/no-sefer/<year>` | 6 rebbes |
| Work, part of a work | `/seforim/w/<work path>` (`/seforim/w/tanya/likkutei_amarim`) | **[V]** 57 |
| Section | `/seforim/s/<slug>` | **[V]** 1,470 |
| Piece | `/seforim/p/<slug>` | **[V]** 2,349 |
| Parsha index, chumash, parsha | `/parsha`, `/parsha/<chumash>`, `/parsha/<chumash>/<parsha>` | **[V]** 1 + 5 + 54 |
| Calendar index, month, day, named day | `/calendar`, `/calendar/<month>`, `/calendar/<month>/<day>`, `/calendar/<name>` | **[V]** 1 + 13 + 386 + 15 |
| Year index, year | `/years`, `/years/<year>` | **[V]** 1 + 141 |
| Topic index, topic, tag | `/topics`, `/topics/<slug>`, `/topics/t/<slug>` | **[V]** 1 + 155 + 515 |
| People index, person | `/people`, `/people/<slug>` | **[V]** 1 + 76 |
| Genre | `/genres/<slug>` | **[V]** 10 |
| Language, and its scopes | `/languages/<yi\|he\|en>` and `/languages/<code><path>` ([language scopes](#language-scopes)) | **[V]** 3 + 3,219 scopes + 179 second pages (2026-12-24) |
| Series index, series | `/series`, `/series/<ser_id>` | **[V]** 628 + 7 second pages (series of 201–400 recordings) |
| Teacher archive, folder | `/teachers/<gurari\|baras>`, `/teachers/<name>/<k>` | **[V]** 2 + 111 (93 + 18) |
| Source trees | `/sources/hm/<category_id>`, `/sources/otzer/<term_id>` | **[V]** 2,450 HM categories that have children; the otzer work and topic terms (`../otzer/data/taxonomy/terms.json`; speaker and language terms get no page) |
| zichronos.app hub | `/sources/zichronos`, `/sources/zichronos/year`, `/sources/zichronos/year/<month key>`, `/sources/zichronos/{full,short,hebrew}`, `/sources/zichronos/subjects`, `/sources/zichronos/subjects/<key>` | **[V]** 255: 1 + 1 + 12 + 3 + 1 + 237 ([zichronos](#zichronos)) |
| Search | `/search` | 1 |
| About, data, credits, privacy, 404 | `/about`, `/about/data`, `/about/credits`, `/about/privacy`, `/404` | 5 |
| Further pages of lists | `…/page/2` | **[V]** 96 at 200 rows a page (80 speaker slices and scopes, 7 series, 9 otzer terms); no list has a third page ([pagination](#pagination-and-outlines)) |

**Slug rule.** A subject's slug is the part of its `sid` after the facet prefix when that is ASCII (`work:tanya/likkutei_amarim`, `cal:09-19`, `topic:teshuva`), with `:` turned into `/`. **[V]** 4,016 sids contain Hebrew (2,350 pieces, 1,148 sections, 515 tags, 3 works); their slug is `k` + the subject's integer `key` in base 36 (8 characters). The Hebrew label is on the page and in the `<title>`, so nothing is lost but the pretty URL. Speaker slugs come from `name_en`; the 16 speakers with no `name_en` **[V]** get the id alone. The slug after the id is decoration: the build emits only the canonical form.

**Page budget.** **[V]** 90,370 files (`check:deploy`, 2026-12-24), of which the language scopes and their 524 folder redirects are about 3,900. That is over the Workers Free limit of 20,000 files per Worker version and inside the Workers Paid limit of 100,000; see [stack.md](stack.md#file-count) for the choice.

## Page types

Field names are those of `dist/data/v1` ([data-layer.md](data-layer.md)); the source file is given where it is not `../unified/data/recordings/`.

### Every page

- `<html lang="en" dir="ltr">` by default, switchable (see [Hebrew and RTL](#hebrew-and-rtl)).
- Header: site name, the six sections, a search box (a plain `<form action="/search">`), the language switch.
- Breadcrumbs under the header, as `<nav aria-label="Breadcrumb">` plus `BreadcrumbList` JSON-LD.
- Footer: about, data, credits, privacy, a link to the interactive site's matching view, and the build's data date.
- One stylesheet, inlined critical part under 6 KB. No web font blocks rendering.

### Home `/`

- The six entry points as plain link lists with counts (speakers 209, works 57, and so on, from `manifest.json` `counts`).
- "This week" and "Today": the current parsha and Hebrew date link to `/parsha/…` and `/calendar/…`. Without JavaScript the block shows the two index links; a 1.2 KB script reads `calendar/luach.json` and fills in today's. Tanya Yomi, when the luach has `learning.tanya.portion` (pipeline d1-10): first today's portion (`brief`), linked to its entry on its chapter page (`#ty-<tyid>`) with the number of its own classes (`portion.r`); then one line per chapter it is part of (`portion.chapters` with a sid; two when it spans a boundary), "Middle of Likkutei Amarim · Chapter 4", linked to the chapter page with that page's count (`tot`): the whole chapter, a superset of today's portion. The page embeds each sid's `[path, he, en, count]` (`#today-sids`) and the Tanya words (`#today-l`).
- Largest speakers (top 12 by recordings) and largest works (top 12), from `speakers.json` and `subjects.json`.

### Recording `/r/<id>`

The page for one audio file. It is the canonical URL every other site links to.

| Block | Fields |
|---|---|
| Title | `title` in its own script and direction; `part_no` as "Part 9" when set (19,074 have one **[V]**) |
| Speaker | `speaker_id` → name (he and en), link to the speaker. "Speaker not listed" for the 2,446 with none **[V]** |
| Player | the play source chosen above; `duration_s`; the source label (HM, otzer, R2) |
| Facts | language (`lang`, labelled "listed as" because it is the site's label, not the spoken language; `spoken_lang` replaces it when set), duration, source site with a link out (HM: the player deep link) |
| What it teaches | chips linking to each `rebbe`, `work`, `section`, `piece_sid`, `parsha`, `cal` (with `cal_role`: "for 19 Kislev" when `occasion`, "said on 19 Kislev" when `delivered`), `year` ("text of 5729"), `genre`, `topics`, `persons` |
| Class | when the recording is one part of a class: the other parts in order, the current one marked, previous and next links. otzer: `otzer_shiur_id` → `part_ids` (`../otzer/data/catalog/shiurim/`); HM: the item's categories and `category_positions` (`../chassidus/data/catalog/items/`). The class's PDF when otzer has one (2,262 classes **[V]**), and its `courtesy` credit |
| Series | `series_id` → series label, position, previous and next, link to the series (11,522 recordings **[V]**) |
| Same recording | other members of `cluster_id`, by kind: "also on otzer", "listed twice on HM". Tier A only. A non-canonical member carries `<link rel="canonical">` to `canonical_rid`'s page |
| More on this piece | up to 10 other recordings of the same `piece_sid` by other speakers, then a link to the piece page (385 pieces have two or more speakers **[V]**) |
| Where it sits on the source | the HM category path(s) (`hm_category_ids` → `sources/hm-categories.json`) or the otzer terms, each linking into `/sources/…` |
| Tanya Yomi portion | daily-Tanya rows only (`tanya_portion`, pipeline d1-10): "Part of: End of Likkutei Amarim · Chapter 37 (Regular year)", each chapter linked, and "The other classes on this day's portion" to `#ty-<tyid>` on the chapter page. The cycle is the portion's, never a date's |
| zichronos.app | zichronos rows only (`RecordingDetail.zichronos`, pipeline d1-11, `a2/zichronos.ts` `recordingBlock`): "The Rebbe's own voice" (`rebbe_voice`); a piece's "Also inside a full recording: <full> from 5:00 (part 2 of 17)" (`piece_of`); a copy's "the same recording" (`same_as`); the description (`desc`, newlines kept by CSS, never split); facts: Rabbi Seligson's number (`n`), the listing, Through the year (`year_place` → its hub day), years named in the title (`title_heb_years` → year pages), Spotify (`spotify_url`); "In Rabbi Seligson's index" (`subjects` → hub subject pages); **Parts** (`installments`): each start time is `/r/<id>?t=<s>` with `data-seek`, so `seek.js` plays the page's player from there (the player reads `?t=` without it), the title, and "also posted on its own" for each piece (`installments[].pieces`); a piece shows its full recording's parts in a closed fold, its own marked. Breadcrumbs: Sources › Zichronos of the Rebbe › the month or listing page (a piece: through its full recording) |
| Notes | a plain sentence per public flag: `otzer_no_speaker`, `lang_conflict`, speaker conflicts (104 flags **[V]**). `from_title:*` is not shown |
| Transcript | an empty `<section id="transcript">` that is not rendered until `transcripts/` has a row for the id (see [Room for transcripts](#room-for-transcripts)) |

JSON-LD: `AudioObject` with `name`, `duration`, `inLanguage`, `creator`, and `contentUrl` only for R2 audio.

### Class `/c/<uid>`

A multi-part class as one playlist (over 400 parts, the one class of that size, Sicha Yomi `/c/56082` with 990, keeps class order on one page with each run of one year and month under its own heading and a contents line): the title (otzer `display_title`, or the HM category title), speaker, total duration, the parts as an ordered list (each a link to its `/r/<id>` with duration and a play button), "Play all" (queues the parts), the PDF and courtesy line for otzer, the shared facets, and the class it matches on the other site when `../unified/data/class_matches/` has a tier-A row (356 **[V]**). One-part classes have no class page; their recording page is the class.

### Speaker `/speakers/<id>-<slug>`

- Name in both languages, counts (recordings, hours, distinct after duplicates), which sources (`otzer_classes`, `hm_items` from `../unified/data/speakers/`).
- "What he teaches": an outline of the speaker's recordings by seforim (each work with its parts one level down), rebbes, genres, topics, people, parshiyos (chumash → parsha), days of the year (month → day), years of the text, maamarim and sichos, and languages (a count opens their recordings in that language; a speaker in one language only is told so, under the lede too). A count includes everything under the subject (Tanya counts its chapters). **Every count opens that speaker's slice of the subject** (below), never the subject's page for all speakers: the count promises "his recordings on this", so the link must deliver that (owner, 2026-12-10).
- Series by this speaker (`series.json` where `speaker_id` matches): all of them, grouped by the top-level work they are on. A sefer page lists every series on the work or its parts, grouped by speaker (no "and N more").
- Up to 200 recordings (`OUTLINE_OVER`): every recording on the page, grouped by work then section, in part order. Outline entries with fewer than 10 recordings link to their group in this list.
- Over 200 (29 speakers **[V]**): no flat list and no pager. The outline is the way in, showing only subjects with a slice. The recordings no slice holds are listed under "Other recordings", each group under its own subject with a contents line (at most about 190 for any speaker, 10 for Reb Yoel Kahn, none for The Rebbe **[V]**). So every recording is reachable from the speaker page in at most two clicks, three when the slice is itself an outline of narrower scopes.
- Canonical recordings only; a row whose recording has copies shows "2 copies".
- For the two collections (`role` `collection`: Maros Kodesh, Various) the page says the entry is not one person. The Rebbe is not in the speakers list: he and, under him, Sicha Yomi stand in a block above it ([owner decision 23](owner-decisions.md)).

### Speaker × subject (slice) `/speakers/<id>-<slug><subject path>`

One speaker on one subject: `/speakers/58-reb-chaim-shalom-deitch/seforim/w/tanya`. A pair gets a page when the speaker has at least **10** recordings on the subject (`SLICE_MIN`; owner, 2026-12-10) and they are not his whole catalog (that is the speaker page). Facets: every one but `tag`. **[V]** 2,029 slices, built in `pages/speakers.ts` with `catalog()` / `isSlice()` in `pages/a2/list.ts` and the scope plan in `pages/a2/scope.ts`.

**Scopes: slices over 400.** A slice is the simplest *scope*: a speaker (or "Speaker not listed", below) and a chain of subjects, at the speaker's path followed by each subject's path. Up to 400 rows (`LIST_MAX`, two pages of 200) a scope is a list, as below. Above 400 it is an **outline** (`scopePlan`): levels are tried in order (the last subject's own parts, then work, parsha, year, calendar month, topic, person, genre, rebbe, Heichal Menachem folder), and a level is kept when it takes rows off the page, until what no linked page holds is at most 200, one page (at most 400 before 2026-12-11: a work level that took 12 rows off the Rebbe's 406 recordings of 10 Shvat left 394 listed inline). Each group of 10 or more opens the page that holds **exactly** its rows: an existing slice or scope with the same rows (a part of the subject is the speaker's slice of that part; a group equal to the speaker's whole slice of its subject is that slice; an HM folder whose every item is in the group is `/sources/hm/<id>`), else a new, narrower scope whose URL appends the group's path (`/speakers/87-the-rebbe/genres/farbrengen/years/5739`, 269 recordings, not his whole 5739 slice of 424). A narrower scope over 400 is outlined the same way. Smaller groups and untagged rows are listed on the page under "Other recordings", each under its own labeled heading with series subheadings, and since 2026-12-11 those headings sit under the level that names them (Parts, Parshiyos, Years of the text …), as in the outline above. **[V]** (Counts before 2026-12-11.) 42 scopes are outlines (41 slices and the unlisted Niggun), using at most 3 levels; they add 208 narrower scopes; the largest inline remainder is 339 (Reb Berel Bell on Rambam), then 334 (Reb Yoel Kahn on the Rebbe's seforim). The Rebbe's farbrengens (4,017) become 41 years and 3 other recordings; Reb Yoel Kahn's maamarim (1,950) 8 seforim and 2 others.

**Speaker not listed.** The 1,957 canonical recordings with no speaker are a pseudo-speaker at `/speakers/unlisted`: a subject whose page is an outline (over 200) and that has at least 10 of them gets a slice `/speakers/unlisted<subject path>`. **[V]** 13 subjects (Niggun 1,230, Farbrengen 352, Kislev, 19 Kislev 306, Rebbe's voice 213 …). On the subject page they leave "Other recordings", and the "Speaker not listed" entry of the Speakers list links to the slice with its count. The unlisted Niggun slice (1,230) is outlined by rebbe and by Heichal Menachem folder (four folders open `/sources/hm/<id>`, the others are narrower scopes such as `/speakers/unlisted/genres/niggun/sources/hm/1`, listed by album with each album's class linked).

- Heading: the subject, then the speaker. Breadcrumbs: Speakers › speaker › the subject's ancestors this speaker has slices of › subject.
- Lede: facet, count, and "<subject> by all speakers" linking to the subject's own page.
- Rows are grouped by the subject's parts when the parts hold at least half of them (Tanya → Likkutei Amarim, Igeres HaKodesh …; Likkutei Amarim → chapter 1–53), else by the first of work, parsha, year, day, topic, person, genre, rebbe that splits them. Years, days and parshiyos read in calendar order; the rest largest first.
- A contents line above the list: a group that a narrower page holds exactly (its count equals that page's rows) opens it; other groups jump to where they start (`page/N#g-<subject>`), so a paged slice still has named places instead of page numbers.
- The reverse direction: on a subject page, each speaker group heading carries "all N on this →" and the "Speakers" list links to the same slice when it exists.
- Inside a speaker's group (subject pages, slices, short speaker pages), when his rows on it come from two or more series, each series gets an indented subheading, largest series first, "Not in a series" last (`bySeries` in `pages/a2/list.ts`). Reb Yoel Kahn's 28 recordings on Tanya chapter 42 fall under 8 series.
- A teacher who taught the chapter or maamar in two or more rounds (`round`), with more than 10 classes on it or a series that mixes rounds, gets a subheading per round in place of his series (`byRound`), and his own slice of it is grouped the same way.

### Subject pages over 200 recordings

Every subject page (sefer, rebbe, section, maamar, topic, person, genre, parsha, day, year; `renderSubject`) lists its speakers, largest first, after its own top sections (parts, chapter grid …), and "Speaker not listed" last. A speaker with a slice of the subject links to the slice with the slice's count; the others link to their group in the list below, or, where the list is not grouped by speaker, are plain text (a count never opens a speaker's whole catalog). Up to 200 recordings the page lists them all, as before. **Above 200 there is no flat list** (owner, 2026-12-10): the parts and the speakers are the way in, and the page lists only the recordings no slice holds (speakers with fewer than 10 on the subject, and "Speaker not listed" when it has no slice of its own), grouped by speaker under "Other recordings". **[V]** Tanya goes from 28 pages to 1 (57 other recordings); no subject page has a second page any more: the largest "Other recordings" are Farbrengen 111 and 19 Kislev 108, and Niggun drops from 7 pages to 6 recordings now that its 1,230 with no speaker have their slice.

### Pagination and outlines

The owner's rule (AGENTS.md "Pagination and counts"): no list runs past two pages of 200 (`LIST_MAX` = 400 in `pages/a2/list.ts`), and every count links to a page holding exactly what it counts. In the archive: subject pages outline above 200 ([above](#subject-pages-over-200-recordings)); slices and scopes above 400 ([scopes](#speaker--subject-slice-speakersid-slugsubject-path)); a series or a class above 400 keeps its own order on one page with headings and a contents line; otzer terms above 400 become class outlines; no list is cut short ("the 60 with the most", "and N more" are gone: a rebbe's maamarim and sichos over 60 are grouped by year of the text, **[V]** the Rebbe 481 and the Rashab 204; a language page lists every speaker, the Rebbe apart and, past 40 teachers, under count bands of 100 or more, 10–99 and fewer than 10, and every rebbe, work, genre, parsha, month and named day, topic, person and year). **[V]** The build's check (`find <out> -type d -name page`, more than one file) prints nothing; the longest lists left on one page are the class Sicha Yomi (990, under year and month headings), `/series/1001575` (639, under volume headings) and the 339 "Other recordings" of Reb Berel Bell on Rambam.

### Pages a reader can take in (sections, grids, folds)

Owner decisions #9–13 and the markup contract in `sites/test/consumable.ts` (`npm run check:consumable`). Shared pieces live in `pages/a2/secs.ts`; lists use them through `groupedBlock` in `pages/a2/list.ts`.

- **Groups (C2)** are `<details data-sec id>` with the heading and "N recordings · H h" in the summary, closed when the rows and headings would pass about two screens (else open), with "Expand all" above. Ids: `t-<speaker>`, `y-<year>`, `d-<MM>-<DD>`, `g-…`; a long group opens onto its series or runs of 25 (`-s<series>`, `-p<from>`). Many ordered groups get one outer level: decades (`g-y5740`), months (`g-m03`), first letters for a maamarim list (`g-l<code>`), runs of ten chapters (`g-r<k>`); otzer terms with more than 12 classes group them by speaker. Ordered one-row groups stay in place, led by their label; unordered ones join a trailing "One recording each" group.
- **Indexes**: a section index (C1, `nav[data-sec-index]`) over 8 groups, top level only past 60 lines; a year-of-days calendar (C4) when the groups are days, a decade × year grid (C5) for 12+ years, a part strip (C6) over a class or series in runs of 25. Groups a grid has no cell for get a short "Also" index under it. On subject pages grouped by speaker the who-teaches table (C3) is the index: 12 rows, the rest in a closed block.
- **Folds**: outline levels, chip lists and the parts of a recording page are `<details class="fold">`; all open when they hold 15 items or fewer together, else only the first when it is short. A speaker's series under more than six seforim are one closed line naming them.
- **Breadcrumbs** always reach past "Home › title" (a recording falls back to its subject, speaker, genre, series or folder); siblings (C8) carry `rel=prev/next` and "N of M".

**[V]** 2026-12-10 build: `check:consumable` on the archive: R1 191 (from 2,059), R2 16 (from 904; all of them year-of-days grids that the check weighs at five cells a line, one line each when rendered), R3–R7 and R10 0 but R4 3 (otzer pages whose class rows count their recordings, not their lines). Rendered at 1280×800, 45 of those 191 pages are over 1,600 px (the tallest `/series/1001575`, 2,877); no recording page is.

### Seforim

- `/seforim`: the seven rebbes with recordings in order, each with its works (from `../unified/data/vocab/works.json` `rebbe` and `parent`), then works with no rebbe (Rambam and others). Counts beside each. A rebbe's last line is "Not tied to a sefer", so what his count holds can all be reached from here; a class on a text printed in two sefarim is counted in both.
- Rebbe page: works, speakers, every maamar and sicha as a grid (by year of the text, with a contents line, over 60), then the recordings by work.
- Work page: its parts (Tanya has four and a daily cycle), its sections as a numbered grid for numbered works (Tanya chapter 1–53 as a table of links with recording counts) or a list for named sections, its pieces, the speakers who teach it (by count), its series, then the recordings (see [subject pages over 200 recordings](#subject-pages-over-200-recordings)). **[V]** 11 works have more than 500 recordings and 5 more than 2,000.
- Section page: the section's recordings grouped by speaker, and previous / next section (chapter 26 ← 27 → 28). A Tanya chapter also lists its daily Tanya Yomi portions ("Daily Tanya portions in this chapter", `calendar/tanya-yomi.json` `by_sid`, `pages/a2/tanya.ts`): one C2 group per cycle (regular year, then leap year; closed over 36 rows), each portion in cycle order (`ord`) with `id="ty-<tyid>"`, its day(s) (`cal`, linked), how much of this chapter it is (`part`: start, middle, end, whole), the other chapter it runs into, and its classes (`r`). A note says each is a part of the chapter, filed under Today's Learning and not counted in the chapter's total.
- Piece page: label (`label_he`), its rebbe and year, and every recording of it grouped by speaker. This is the page that shows "this maamar, taught by five people".

### Calendar and parsha

- `/calendar`: thirteen months as a grid of days; a day with recordings is a link with its count (**[V]** 386 days, median 13 recordings, minimum 3). Named days (Shabbos Shuva and the like, 15) below.
- Day page: recordings split by `cal_role` into "About this day" (`occasion`, 19,189 tags **[V]**) and "Said on this day" (`delivered`, 9,691 **[V]**), each grouped by year where a year is known.
- `/parsha`: five columns, one per chumash; a parsha page groups by work (Torah Or / Likkutei Torah first), then speaker. **[V]** every one of the 54 parshiyos has recordings; the largest is Tzav with 193.

### Topics, people, genres, years, languages

One list template: label in both languages, aliases (`subjects.json` `aliases`), parent and children, recordings grouped by speaker, 200 a page (outlined over 200, as above). A year page shows every maamar and sicha of that year (**[V]** at most 60). A subject page says how its recordings divide by language ("By language: Yiddish 3,297 · Hebrew 4,143 · English 1,476"), each opening that language's scope of it. A language page is a summary that leads into [language scopes](#language-scopes). The year index is a strip by decade (**[V]** from 1 recording in the 5540s to 3,064 in the 5740s) coloured by rebbe.

### Language scopes

A reader who enters a language (`/languages/en`) stays in it while drilling down (owner, 2026-12-24; [owner-decisions.md](owner-decisions.md) #24). The language is the outermost step of the path: `/languages/en/speakers/64-reb-manis-friedman`, `/languages/en/seforim/w/tanya`, `/languages/en/speakers/…/seforim/w/…`. No JavaScript, Worker or new data field: the language is the index column `l` (the spoken language, else the source's label; niggunim and unknowns have none and are under no language). `?lang=` stays the interface language. Code: `pages/a2/langs.ts` (the plan), `pages/languages.ts` (the pages), `pages/a2/scope-view.ts` (rendering shared with speaker scopes).

- **Rows** are `listOnce` of the language's rows under the chain, so totals are the interactive site's (**[V]** Yiddish 26,267, Hebrew 16,143, English 8,282).
- **Entry scopes** (one recording or more), linked from `/languages/<code>`: every speaker and "Speaker not listed", every rebbe, work, genre, chumash, parsha, year, topic, person, calendar month and named day. Not single days, sections, pieces or tags.
- **Over 400 rows** a scope is an outline, as a speaker's scope is, with a level by speaker when it has none; a group of 10 or more links on, the rest is listed (by speaker when the scope is not one speaker's).
- **The scope line** under the count: the language, all languages, the other languages, the same filter in the interactive site. Breadcrumbs stay in the language.
- **No page twice.** A scope holding just what a page in all languages holds links that page (**[V]** 157 of 292 speakers are in one language only). Such a speaker's page or slice says "All in English" with a way back into the language; so does a subject page. Its breadcrumbs are that page's own, which lead to the pages in all languages.
- **The edge** is a recording, class or series page: one shared page. The browser's Back returns to the scope.
- A scope under 10 recordings is `noindex` and out of the sitemap. A folder under `/languages/` redirects to the page above it.
- **File budget.** **[V]** about 3,900 files (3,219 scopes, 179 second pages, 524 redirects), taking the archive to 90,370 of 100,000. If the limit bites: a second Worker, or rendering on request.

### Series

- `/series`: one page (owner, 2026-12-10): a contents line of seforim, then a section per top-level work, largest first, with its series grouped by speaker (a line per speaker, his series under it, series of one part together). No paging. **[V]** 628 series, 296 with at least 5 recordings, median 4.
- Series page: the recordings in order (`part_no`, then id; `seriesRows`: a copy whose canonical recording is in the same series is left out, a copy whose canonical is elsewhere stays, and every count of a series is this length, **[V]** 4 series lose 7 rows), "Play from the start", the linked series on the other site (`../unified/data/series_links/`, tier A shown as "the same series", tier B as "may be the same"). Up to 400 recordings, 200 a page; over 400 (**[V]** one: Reb Yoel Kahn on Sefer HaMaamarim, `/series/1001575`, 639) one page in series order, each run of one volume (the deepest section, else work) under its own heading, with a contents line of the runs instead of page numbers.
- Series page, row 26: an HM copy of a course that no recording has as its series (`Series.mirror_of`; HM files many maamarim by volume and by parsha) says so and links to the series that lists its recordings, instead of showing an empty list alone (**[V]** 84 copies, e.g. `/series/35234` → `/series/32259`). A series id a rule change retired (`series-retired.json`) is a redirect stub to the series its recordings are in now (**[V]** 10, e.g. `/series/51178` → `/series/51185`).
- HM series labels are category paths (`אידיש / ספרים / … / Series #1`); the page shows the last two segments as the title and the rest as breadcrumbs. otzer series labels are synthetic (`work:torah_or | אידיש | 22 classes`) **[V]** and are replaced by "<work> — <speaker> (<language>)" built from the row's columns.

### Teacher archives

`/teachers/gurari` and `/teachers/baras`: the collections and folders as the teachers arranged them (`../gurari/data/catalog/series/`, `../baras/data/catalog/series/`), with part ranges and gaps (`missing_parts`). Their files are ordinary recording pages and also appear under the unified subjects through their `u_*` columns (**[V]** gurari: 658 of 679 files carry a rebbe, 444 a work; baras: 139 of 199 carry both).

### Sources

The HM category tree and the otzer term tree, for people who know the original sites. A node page lists its children; a leaf with items links to its `/c/<uid>` or `/r/<id>`. **[V]** No HM node has more than 84 children, so no node needs paging. An HM node lists every item filed directly in it (no silent cut at 200; **[V]** no node with children has more than 200 such items: the six large categories, up to 990, are leaves and so class pages). An otzer term lists its recordings by class, 200 a page; over 400 (**[V]** 3 terms: Rosh Hashanah 473, Hemshech 5666 562, Geulah and Moshiach 402) one page as an outline of classes (`classOutline`): grouped by speaker with series subheadings, each class one line linking to `/c/<uid>` with its parts (the count of that page), single recordings listed as rows.

<a id="zichronos"></a>
### zichronos.app hub `/sources/zichronos`

zichronos.app (*Zichronos of the Rebbe*, Reb Michoel Seligson, pipeline d1-11/12) in its own arrangement; `pages/zichronos.ts`, rules in `pages/a2/zichronos.ts`. Every page reads fields only (`RecordingDetail.zichronos`, `sources/zichronos-subjects.json`, index `src` / `dup` / `pc`).

- **Counting.** The hub counts the rows of the headline totals: no copy (`dup`), no piece (`pc`). **[V]** 493. Each sits in exactly one place: **Through the year** (233: listed `full`/`short`/`hebrew` with a `year_place`), else its **listing page** (full 132, short 115, Hebrew 12: no `year_place`), else "Not listed on zichronos.app on its own" on the hub (1). So no page lists what a narrower page holds, and every count on the hub opens a page with exactly that many rows.
- **Hub.** Lede, a short intro, the ways in with counts, the months as chips, the Rebbe's own voice (6 counted clips, `rebbe_voice`), the unlisted row.
- **Through the year** `/sources/zichronos/year`: the site's twelve months (`month_order`) as a year grid (C4) of days with counts, each day opening its group on the month page. **Month** `/sources/zichronos/year/<month_key>`: previous/next month, a month grid and "The month as a whole" (`day_order` 0, also Zos Chanuka, 32) as the index, a group per day (label: the archive's calendar subject of `year_place.cal`), closed over two screens but days of one or two rows open. Rows: full first, then the site's order (`feed_order`), led by "No. N". A recording in parts carries a closed fold "7 parts · 8 also posted on their own" with the parts list. A piece filed on a day where its full recording is not (**[V]** 59) is listed under "Also inside a longer recording" on its day, as a plain item (not a counted row), with its full recording and start time. The month line links the archive's calendar month (`cal` parent of the days, by majority).
- **Listing pages** `/sources/zichronos/{full,short,hebrew}`: the listing's rows with no place in the year, in the site's order, in closed runs of 25 with a part strip (nothing in the data splits them: 123 of the 132 full ones have no title year), and the count of the listing's rows in Through the year with a link (no count link).
- **Index** `/sources/zichronos/subjects`: the 237 subjects in five closed groups by `kind` (dates 26, occasions 21, months 8, years 17, topics 165), each a chip with its distinct recordings; days and months in the site's month order, years by year, topics in index order. **Subject** `/sources/zichronos/subjects/<key>`: previous/next in its kind, the archive subjects it maps to (`cal`, `year`, `topics` → every speaker's page on it), and its references in index order, each led by "No. N" and the index's label (`refs[].label`).
- **Elsewhere.** `/sources` links the hub. A calendar day page whose sid is a hub day (`year_place.cal`) has the line "Zichronos of the Rebbe: the 7 recordings zichronos.app files under this day", linking that group (its count); a calendar month page links the hub month. In any speaker group (day pages, slices, the source outline) zichronos rows have their own subheading "Zichronos of the Rebbe · zichronos.app" (`bySeries`, they have no series). On **work, section, piece, chumash, parsha, topic, tag and person** pages (`STORY_FACETS`, owner decision with pipeline d1-12) zichronos rows are not in the class list or the Speakers table: they are listed after it under "Stories about this · Zichronos of the Rebbe" (selected by index `src`, never by title). Days, years and genres keep them in their lists. A subject's headline count still includes them (`Subject.total`).
- **Speaker page.** A speaker with zichronos rows (Rabbi Seligson 98, the Rebbe 87 for the voice clips) gets a "Zichronos of the Rebbe" section before "What he teaches": how many of his counted recordings are from zichronos.app (plain text) and the hub's ways in (98) or the voice clips' link (87). On a long page these rows leave "Other recordings": the hub holds them. **[V]** Rabbi Seligson's page had 249 "Other recordings", 248 of them zichronos rows with no facet; now none.

### About

`/about/data` states the counts, what "the same recording" means, that `year` is the year of the text, and what is unknown; `/about/credits` names both source sites and the teachers. The review queue, overrides and transcript priority are maintainers' data and get no pages (owner decision, [stack.md](stack.md#owner-decisions)). `/about/privacy` is the privacy policy of this site and of the phone app, whose Google Play listing links to it: keep the address.

## Navigation and cross-links

- **Global nav**: Speakers, Seforim, Calendar, Topics, Series, Sources, Search. On a phone it is a `<details>` menu, so it works without JavaScript.
- **Breadcrumbs** follow the subject tree, not the URL: `Seforim › The Alter Rebbe › Tanya › Likkutei Amarim › Chapter 27` (`parent_sid` chain in `subjects.json`).
- **Cross-links** by entity:

| From | To |
|---|---|
| Recording | speaker, every facet, class, series, cluster siblings, same piece by others, source path |
| Speaker | his works, series, genres |
| Work / section / piece | rebbe, parent, children, speakers, series |
| Parsha | chumash, neighbours, the Torah Or / Likkutei Torah sections for it |
| Day | month, the days before and after that have recordings, named days on that date |
| Series | speaker, work, the matched series on the other site |
| Every list page | "Explore this in the interactive site" (the same filter there) |

## Search

- The header box is a form that goes to `/search?q=…`. The search page needs JavaScript; without it the page shows the six browse entry points.
- The page loads two files once and keeps them in the HTTP cache: `search/entities.json` (speakers, subjects, series; about 130 KB compressed **[E]**) and `recordings/index.json` (every recording's title, speaker, duration, language and facets; **[V]** 3.3 MB, 471 KB gzip in a prototype). Entities load first and answer immediately; recordings follow.
- Matching is a linear scan over normalized titles in a Web Worker. **[V]** A substring scan of all 35,149 titles takes 2 ms in CPython, so no inverted index is needed for metadata.
- Normalization (one function, shared by the index builder and the query box, [data-layer.md](data-layer.md#search)): strip nikud and cantillation, drop geresh and gershayim in all their forms, fold final letters, lower-case Latin, hyphen and maqaf to space. Query words are ANDed; a word matches at a word start before it matches inside a word.
- Results: entities first (a speaker or sefer is usually what was meant), then recordings, with the same facet filters as list pages. An English query finds Hebrew-titled recordings through the entity it names ("Tanya 27" → the section → its recordings), because subjects carry English labels (**[V]** all works but 3, all parshiyos, calendar days, topics but 5 and people; pieces and tags are Hebrew only).

## Audio player

One custom element, `<tlt-player>`, from `packages/ui` (plain DOM, no framework, 4.25 KB compressed budget), shared with the other sites. Inside the Torah Learning Tools family app it loads one more chunk (`player-app-<hash>.js`: native playback and downloads, `packages/ui/README.md`); nobody else downloads it.

- Without JavaScript a recording page shows `<audio controls preload="none">` with the play source.
- With it: play/pause, back 15 s, forward 30 s, speed 0.75–2×, a seek bar, elapsed and total time, previous and next part. Media Session metadata so lock-screen controls work.
- Position is saved per recording in `localStorage` every 5 s and restored; `/r/<id>?t=754` starts at that second (this is how the interactive site hands over).
- At the end of a part it advances to the next part of the class, then the next recording of the series, and says so before it does.
- **Audio survives navigation.** While something is playing, a 3 KB script intercepts same-site link clicks, fetches the page and swaps `<main>`, the breadcrumbs and the `<title>` (History API), leaving the player bar at the bottom. When nothing is playing, links are ordinary page loads.
- Errors: a 404 or a stalled load shows "This file is not available from <source>" and offers the other copy when the cluster has one.

## Hebrew and RTL

- Every Hebrew or Yiddish string is wrapped with `lang` (`he` or `yi`) and `dir="rtl"`; mixed lists use `dir="auto"` per row and `<bdi>` for inline names, so a Hebrew title beside an English speaker name never reorders its punctuation.
- Layout uses CSS logical properties only (`margin-inline-start`, `text-align: start`), so the whole page mirrors when `dir` flips.
- **Interface language.** Each page carries its chrome strings (about 40) in English and Hebrew; `html[data-ui="he"]` shows the Hebrew set and sets `dir="rtl"`. A 300-byte inline script in `<head>` applies the stored choice before first paint. One page set serves both, so the file count does not double. The default for a first visit is English chrome with Hebrew labels beside the English ones; whether Hebrew should be the default is an owner decision.
- Entity names show both languages where both exist (`ר' יואל כהן · Reb Yoel Kahn`). Sorting: Hebrew labels by Hebrew alphabet order after normalization, English by `name_en`; indexes offer both orders as two pre-rendered lists on the same page.
- Hebrew numerals for chapters and years come from the data's labels (`label_he`), not from a converter in the page.
- Fonts: the system stack first (`"Segoe UI"`, `"Arial Hebrew"`, `"Noto Sans Hebrew"`), and one self-hosted Hebrew serif for headings, `font-display: swap` ([stack.md](stack.md#identities)).

## JavaScript on the page

| Script | When it loads | Budget (compressed) | Why |
|---|---|---|---|
| Language switch | inline, every page | 0.3 KB | no flash of the wrong direction |
| `player.js` (`<tlt-player>`) | recording, class and series pages | 4.25 KB | the player |
| `nav.js` | after the first play | 3 KB | audio across pages |
| `filter.js` | list pages over 50 rows | 3 KB | filter the rendered rows by speaker, language, duration; text filter (opens the groups that hold matches) |
| `sections.js` | pages with `details[data-sec]` groups | 0.6 KB | opens the groups around a `#target`; "Expand all / Collapse all" (hidden without script) |
| `seek.js` | recording pages with parts (`a[data-seek]`, zichronos installments) | 0.3 KB | a part's time plays the page's player from there when it holds that recording; otherwise the link's `?t=` opens it there |
| `search.js` + worker | `/search`, or first focus of the header box | 6 KB + the index | search |
| `today.js` | home | 1.2 KB | today's date, parsha, Tanya portion with its chapters, Rambam |
| Web Awesome components | only inside the search page and the mobile filter drawer, loaded on demand | **[V]** about 41 KB for the first component, see [stack.md](stack.md#web-awesome) | dialog, drawer, select |

A page with no interaction runs 0.3 KB of script.

## Build size

- **[E]** Recording pages about 6 KB of HTML each (216 MB), list pages about 250 bytes a row with each recording appearing in about 8 lists (72 MB): roughly **300 MB of HTML in 52,000 files**, well inside the limits (25 MiB a file, 100,000 files).
- The first deploy uploads everything; later deploys upload only files whose content changed. A change to the shared header changes every file, so the chrome carries no build stamp or date.
- `sitemap.xml` is an index of two sitemap files (the 50,000-URL limit per file).

## Room for transcripts

**Built 2026-12-23, off until a language is approved: [transcript-features.md](transcript-features.md).** What follows was the plan before it.

- `recordings/index.json` has a `tr` column (0 today). `transcripts/<chunk>.json` is reserved in the data layer.
- The recording template has the transcript section and a "jump to this point" hook in the player (`seek(seconds)`).
- Metadata search stays as it is. Full-text search over transcripts is a second, chunked index loaded on demand, because 18,875 hours of text cannot be one file; its design waits for the first transcripts.
- `../unified/docs/transcript-priority.md` ranks 9,806 recordings of which 9,296 need only the first two minutes **[V]**: the first transcripts will be short openings used to fix metadata, so the first visible effect on the site is better facets, not transcript text.
