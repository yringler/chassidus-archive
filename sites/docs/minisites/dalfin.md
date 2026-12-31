# dalfin — הרב חיים דלפין

Mini-site at `/dalfin/` ([../../minisites/sites/dalfin/README.md](../../minisites/sites/dalfin/README.md)). **Built and approved for publishing by the owner on 2026-12-27.** Conventions: [../concept-minisites.md](../concept-minisites.md). Considered under the AGENTS.md rule "Speaker mini-sites" (678.6 counted hours); the owner asked for a plan on 2026-12-27.

Measured on 2026-12-27 on data build `f0d77e65cc6c71a6` (main at a6955ed2). **[V]** is counted from fields. **[T]** is counted for this plan by reading titles and playlists, because no field says it yet: those counts will move a little when the fields exist, and no site code may repeat that reading.

The sections below are the plan as measured before the data work; what was built, and where it differs, is here.

## As built

Data build `9ebef6413256ee21` (pipeline d1-21, with the course, chapter, occasion and playlist fields). 1,503 recordings, 678.6 h, 74 pages **[V]**:

| Page | Holds [V] |
|---|---|
| `/class/`, `/class/by-author/` | 851 recordings, 473 h: 55 courses, and 5 classes the data puts in no course |
| `/tanya/` and its parts | 339 of those, all but 3 by part since 2026-12-31 (Likkutei Amarim 161, Shaar HaYichud 28, Igeres HaTeshuvah 31, Igeres HaKodesh 82, Kuntres Acharon 36; two classes are on two parts) |
| `/farbrengens/` | 146 recordings, 82 h; 97 under a day of the year, 49 with no day in the data |
| `/history/` | 509 recordings, 124 h, in seven rooms; three are also farbrengens |
| `/nigunim/` | 70 recordings, 7.3 h, by the year posted (2026-12-28). First a room of `/history/`, where the owner could not find it, so it has its own menu item and door |

Different from the plan:

- **A course runs by the day posted, not by `series_pos`.** Up to 2023 the two agree; from 2024 many of his playlists run newest first, or mixed (*Hechaltzu* starts with its last class). A series numbered nearly throughout (`part_no`) runs by its own numbers.
- **`/history/` holds the interviews,** as rooms made from the channel's playlists (`drive.playlists`, carried since d1-21). There is no `/interviews/` by guest: no field names the guest.
- **No class number in front of a title.** Most titles already have it, and `series_pos` is the playlist's number, not the class's.
- **No `/hebrew/` yet** (item 6 below), and nothing to change on the `english` site until the language is there.

Since 2026-12-31 the data has the chapter of the Tanya classes that had none (item 2), read from their transcripts, and his history talks that were in no series are in 13 named ones, by hand (part of item 4; the rooms of `/history/` still come from his playlists): [source-fields.md](../../../drive-sync/docs/source-fields.md).

Still missing in the data: the first class on Mitzvas Tzitzis, which is not in his playlist and so in no course, with four other single classes; the people in the history talks (item 4); the day of 49 farbrengens; the language (item 6); the eight talks counted twice (item 7).

## What the measuring showed

His channel is mostly **one class**. 841 of its 1,478 recordings (468 of 672 hours) are the same sitting: about 33 minutes, Monday to Thursday, on 809 different days since November 2019 **[T]**. In seven years it went through some 30 maamarim and kuntresim, all five parts of Tanya, the Rebbe Rashab's *Hechaltzu* (5659) and seven mitzvos of Derech Mitzvosecha, where it is now.

No page shows that. The archive's speaker page lists his classes by subject. The `tanya` site shows his Tanya among the other teachers, and only 104 of his 389 maamar recordings are on the `maamarim` site, because the rest have no maamar in the data. **769 of his 1,503 recordings are on no mini-site at all [V].**

## Audience

1. An English speaker who wants a daily class to join and keep up with, or a whole text to go through in half-hour steps.
2. Someone interested in the history of Chabad and its people: talks for a yahrtzeit, interviews, and memories.
3. Someone looking for a farbrengen for a day of the Chassidic year.

## Purpose

Turn a channel into a course of study that can be followed, with the history and the farbrengens as two clearly separate rooms. The distinctive part is **the daily class as one path**: every text in the order he taught it, each a course with progress, and "today" at the end of the path.

## Data selection

`{"speaker": 10052}` over the default sources: 1,503 recordings, 678.6 h **[V]** (`dalfin` 1,478 / 672.4 h, `ytchassidus` 25 / 6.2 h).

Which videos of the channel are in the archive at all is settled already ([../../../dalfin/docs/decisions.md](../../../dalfin/docs/decisions.md)). The site shows all of them and does not choose again.

| Slice (channel rows, each in one) | Count [T] | Fields it rests on today |
|---|---|---|
| **The daily class** | 841 / 468.3 h | |
| — Tanya, 2023 to 2025 | 336 / 175.8 h | `work` says Tanya on all; which of the five parts on 148 |
| — maamarim and kuntresim | 381 / 224.0 h | `piece_sid` on 104 |
| — Derech Mitzvosecha, since June 2026 | 74 / 40.0 h | `work` on all; the mitzva only as a playlist |
| — other texts of the class (the Rebbe's Hagada, maamarim whose title lacks the word) | 50 / 28.5 h | six in a series |
| **Farbrengens** | 158 / 87.4 h | `genre:farbrengen` |
| **History and people** | 455 / 105.9 h | none |
| Single talks on Tanya and maamarim | 24 / 10.9 h | `work` or `genre` |

## Pages and navigation

| Route | Content | Fields |
|---|---|---|
| `/` | "Continue where you stopped"; **the newest daily class**, with its course and number; the path as a strip of years, each course a segment; three doors: the daily class, farbrengens, history and people | `course`, `class_date.ceiling` |
| `/class/` | The daily class, 2019 to today: about 45 courses, one line each (name, classes, hours, months, your progress), under a heading per year. A switch orders the same lines by sefer instead: Tanya, the Alter Rebbe, the Tzemach Tzedek, the Rebbe Rashab, the Frierdiker Rebbe, the Rebbe | `course`, `rebbe`, `class_date.ceiling` |
| `/class/:course/` | One text from its first class to its last: play all, progress, mark heard, previous and next text on the path, link to the same maamar with other teachers | `course`, `part_no`, `piece_sid` |
| `/tanya/` | The five parts; each chapter or siman a cell with its classes. Likkutei Amarim (161 classes) is grouped by chapter. Links to each chapter on the `tanya` site | `work`, `section` |
| `/farbrengens/` | By the day of the year from Tishrei, then by year; an evening in several videos is one entry | `cal`, `event`, `taught_year` |
| `/history/` | Four rooms, the Rebbe first and apart (AGENTS.md "The Rebbe is not one of the speakers"): the Rebbe and his family; the Rebbeim; people (tributes, by name, with the yahrtzeit); Chabad and other communities | `persons`, `topics`, `cal` |
| `/interviews/` | Interviews by guest, each guest's parts in order; Reb Aron Dalfin's memories (64 parts, 12.8 h) as a series of its own | `series_id` |
| `/hebrew/` | His talks in Hebrew and Yiddish: about 50 | `spoken_lang` |
| `/about/` | Short text, draft for owner review; names both sources | |

About 65 pages **[E]**. The longest list is Likkutei Amarim with 161 rows, so nothing needs `page/`. English first (`dir_default: "ltr"`) with the Hebrew toggle.

Titles are shown as he wrote them. The course and the class number stand in front, because most titles name a point from the class and not the text being learned.

## What the data needs first

The sites read fields and never titles (AGENTS.md "Data first"), so the plan depends on these. All belong in `dalfin/data/fields_map.json` and `drive-sync/scripts/source_fields.py`, each with its method, except where noted.

| # | Field | Now | What to do | Blocks |
|---|---|---|---|---|
| 1 | **The course of each maamar class** | About 315 recordings (194 h) of the daily class are in no course **[T]** | By hand, about 30 rules: maamar, whose it is, year, and one series per run. The titles are regular ("Maamar Zochor 1934 #5"). A text he taught twice (Matza Zu in 2020 and 2021, Choviv in 2020 and 2022) is two courses | The daily class, so the site |
| 2 | **Part of Tanya, chapter and siman** | `section` is empty on every Tanya class. 21 classes from after the siyum of Likkutei Amarim (March 2024) and 6 of Igeres HaTeshuva are only "Tanya" | Four parts have the number in the title (153 classes: "Igeres HaKodesh 26c", "Kuntres Acharon 3b"): teach the title rule the English spellings. Likkutei Amarim has none: place its 161 classes with transcripts and the follow-along matching ([../../../texts/docs/follow-english.md](../../../texts/docs/follow-english.md)); until then they stand in order of date, numbered 1–39 at the start | `/tanya/` by chapter only |
| 3 | **The channel's own playlists** | Dropped where a playlist gathers many subjects ("History", "Tributes", "Interviews"), so 455 talks carry nothing | Carry the playlist names through as a field. This is a source fact, no reading of titles | `/history/`, `/interviews/` |
| 4 | People and communities in the history talks | `persons` and `topics` empty | By hand from the titles, starting with the 108 tributes | Finer groups inside `/history/`; it can open with the playlists alone |
| 5 | Occasion of the farbrengens | `cal` on 1 of 158; 111 titles name a day **[T]** | In progress with the ingest work | `/farbrengens/` by day |
| 6 | Language | Null on all 1,478 | In progress (heard from the audio) | `/hebrew/`; also what the `english` site takes in |
| 7 | Eight talks counted twice | Eight Hebrew talks are canonical both here and on @chassidus: same title, length within 2 seconds (about 2.9 h). The audio check called them new | Look at why, then pair them | Only the totals |

Item 1 also puts about 280 more of his recordings on the `maamarim` site, and item 2 puts him on the right chapter in `tanya`. Both are worth doing whether or not this site is built.

## Order of work

1. **Data:** items 1 and 3, with 5 and 6 landing from the ingest work, then a rebuild of `unified/` and the sites' data.
2. **Site:** `/`, `/class/`, `/tanya/`, `/farbrengens/`, `/history/`, `/interviews/`, `/about/`. The framework's `course` module covers a course page; the path with its two orders is new and stays local to the site.
3. **After:** Likkutei Amarim by chapter once it is transcribed, `/hebrew/`, people by name.

The class meets about four days a week, and a new video waits for a decision before it comes in, so "newest class" is only as fresh as the last resync ([../../../dalfin/docs/resync.md](../../../dalfin/docs/resync.md)).

## Choices made in this plan (the owner can change any)

- **History is in,** as a room of its own and never mixed into the class path. It is 31% of the recordings but 16% of the hours.
- **The `english` site** links here and shows his subjects, instead of listing all his classes again: the same answer the owner gave for Rabbi Paltiel ([../owner-decisions.md](../owner-decisions.md) #18, item 4).
- **His website and his YouTube channel are linked** in the hero and the footer, from the speaker data (`speakers.json` `sites`, 2026-12-28).

## Visual theme: a desk diary

A diary with a page for each class: cream paper, aubergine-grey cloth, and a saffron ribbon that marks the current day, the playing row and progress. Web Awesome `default / default / purple / light`, `brand_key` `#5f4b66` (white on it 7.8:1), Fraunces and IBM Plex Sans Hebrew.

## Acceptance

- The build's total equals `speakers.json` for 10052, and every recording is on at least one page (the build fails otherwise).
- Each door counts exactly the rows of the page it opens.
- A recording of the daily class without a course is listed as such on `/class/` (5).
- No `page/` directory; `check:consumable`, `check:pages`, `check:heights` and `check:sources` pass.
