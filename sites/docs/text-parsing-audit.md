# Site code that reads meaning out of text

The rule (`../../AGENTS.md`, "Data first: sites never parse text"): no site code, in the browser or in a page build, derives structure from a title, a label, a category name or a date string. A site reads fields. When the only source of a fact is text, the parse is a step of the data pipeline that writes a field, records its method, and is documented.

This is the list of places that still break the rule, from a search of `apps/*/src`, `minisites/` and `packages/{ui,data-client}` on 2026-12-11 (the data pipeline, `packages/data/src` and `../unified`, is where text may be parsed, so it was not searched). Line numbers are as of that day. `packages/ui` and `packages/data-client` had none.

## Fixed (pipeline d1-5)

These read fields now ([data-layer.md, "Sites read fields"](data-layer.md#sites-read-fields)):

| Was | Now reads |
|---|---|
| series mini-site `courseLabel`: `Series #N`, language words and the speaker's name found in `label_parts` | `Series.segments`, `series_no`, `series_note` |
| reb-yoel `seriesLabel`: the same, plus "does a kept part contain the work's name" | `Series.segments` (`seg === 'work'`), `lang`, `series_no`, `series_note` |
| series mini-site `classTitle`: `- חלק א'` stripped from class titles | `Unit.title` from `unified/data/classes` (`title_method`; rule in `unified/scripts/class_titles.py`, [class titles](data-layer.md#class-titles)) |
| archive `cellLabel`, `isNumbered`: `chapter N` matched on `label_en`, `פרק` / `סימן` stripped from `label_he` | `Subject.n` |
| today module page titles, `_index` Today strip, explore Today (`ring.ts` `monthName`, `View.svelte`): the Hebrew date string split to drop the year or keep the month | `LuachDay.dm`, `month` |

## Still to move into the data

Each row names the field that would replace the parse. Grouped by what is being parsed.

### Series and course labels

| Where | Parses | Field that would replace it |
|---|---|---|
| `minisites/sites/hemshechim/modules/order.ts` 106, 200–209 (`gurariGroupOf`, `courseLabel`) | `label_parts[1]` as the otzer language; the first three teacher-folder path parts as a group | `Series.lang`; a teacher-folder `group` |
| `apps/archive/src/build/ctx.ts` 111–140 (`seriesTitle`) | `label_parts[1]` as the language; cuts the path where a part contains the work's name; drops a part equal to the speaker's name | `Series.lang`, `Series.segments` |
| `minisites/framework/modules/util.ts` 70 | `label_parts[1]` as the otzer language | `Series.lang` |
| `minisites/sites/maamarim/modules/lib.ts` 210 (`courseLike`) | `/Series\s*#\s*\d/` on a piece label; the label contains the speaker's name | a piece `kind` (the label is a series name, not a maamar) |

### Subject labels

| Where | Parses | Field |
|---|---|---|
| `minisites/sites/reb-yoel/modules/toc.ts` 40 | splits rendered HTML on `{label_he} - ` to drop the work's name | a short label on the subject |
| `minisites/sites/rambam/modules/lib.ts` 267 (`bookColumn`) | strips `ספר ` / `Sefer ` / `Ha` | a short label |
| `apps/home/src/model.ts` 294, 297 | strips `תניא:` / `Tanya:` | a short label |
| `minisites/sites/moadim/modules/month.ts` 46; `apps/explore` `View.svelte` 161, `MonthGrid.svelte` 34 | `/^\d/` on `label_en` to tell a dated day from a named one | a subject flag (named day or date) |

### HM category titles

| Where | Parses | Field |
|---|---|---|
| `minisites/build/derive.ts` 14–25 (`deriveCycle`) | `מעוברת` / `leap`, `פשוטה` / `regular` in the category path: which daily-Tanya cycle | a `cycle` field on the row |
| `minisites/build/derive.ts` 100–110 (`catLabel`) | the `התוועדות חסידים` path, month names, the parent title split on ` - ` | an event label / occasion field |
| `minisites/sites/hemshechim/modules/order.ts` 76–77, 115–140 | category leaf titles and recording titles against configured regexes | `piece_sid` (the HM-to-maamar mapping) |
| `minisites/sites/sippurim/modules/lib.ts` 214–221 | a leading `N -` in the category title, for order | the category's order |

### Recording, unit and book titles

| Where | Parses | Field |
|---|---|---|
| `minisites/sites/hemshechim/modules/order.ts` 82 (`titleNum`), 99–103 (`openingOf`) | the class number from the title; the opening words after `המשך תרס"ו` / `ד"ה` | `part_no` / unit `ord`; `piece_sid` |
| `minisites/sites/likkutei-torah/modules/sefer.ts` 45 (`titleNum`) | the same number | `part_no` / unit `ord` |
| `minisites/sites/sippurim/modules/lib.ts` 62 (`seriesPart`); `home.ts` 64 | `… #N` as stem and number; `/part\s*[2-9]/` | the unit and `part_no` |
| `minisites/sites/niggunim/modules/lib.ts` 43 (`leadNum`) | the track number from the title | an album track number |
| `minisites/sites/niggunim/modules/home.ts` 40 | drops titles matching `מקורות` / `speech` | a genre or kind |
| `minisites/sites/niggunim/modules/lib.ts` 83, 142 | Hebrew letters in an album title choose its Hebrew or English name | the album's language |
| `minisites/sites/rambam/modules/lib.ts` 321 (`parseMitzvos`) | positive / negative mitzvah numbers from the title | mitzvah sids or numbers |
| `minisites/sites/gurari/modules/maamarim.ts` 17–20 (`splitYear`); `collection.ts` 34 | the dibur and the year out of `teacher.book` | the piece's dibur and year |
| `minisites/sites/gurari/modules/lib.ts` 76, 96, 221, 227 | `teacher.hebrew_date` as a date; hh:mm from the title or file name; the `N.` number of `teacher.series` | ISO date and time fields; a folder number |

### Date and calendar strings

| Where | Parses | Field |
|---|---|---|
| `minisites/sites/moadim/modules/wheel.ts` 163, 166 | drops the last word of `renderGematriya()`; takes the last word as the year | `LuachDay.dm`, `month`, `hy` (or the HDate parts) |
| `minisites/sites/_lib/events.ts` 33, 38, 41 (`eventLabel`) | strips a trailing year from an event's Hebrew name; tests `desc` for Chanukah, Yom Kippur Katan, BeHaB | hebcal's flags and day number, stored on `LuachEvent` |
| `minisites/sites/farbrengen/modules/_lib.ts` 233–244 (`labelRest`) | strips the year and each date label out of an event label to find its name | an event `name` |
| `apps/archive/src/client/today.ts` 56; `apps/home/src/holidays.ts` 30, 49, 51; `minisites/sites/_index/build.ts` 142 | hebcal event text (`modern`, `Banot`, `Chanukah: N Candles`, `1 Candle`) | hebcal's flags and `chanukahDay`, stored on `LuachEvent` |

## Borderline (decide, then move or allow)

- **Text direction from Hebrew letters** (`apps/archive` `recording.ts` 344, `unit.ts` 132, `ctx.ts` 72, `html.ts` 30, `a2/list.ts` 548; `minisites/framework/client/page.ts` 45): sets `dir` / `lang` on a title. The row's `l` exists; a title's script is not always its language.
- **First-letter buckets** (`apps/archive` `topics.ts` 59–60, `a2/list.ts` 543; `minisites/framework/modules/outline.ts` 128; `maamarim` `alefbeis.ts` 17, 25, `lib.ts` 135, 141): an alef-beis index from a label, and whether a label already spells its year.
- **Positional `label_parts` for display** (`framework/util.ts` 73, 92; archive `series.ts` 134, 160; explore `Voices.svelte` 86, `Rail.svelte` 120, `browse/View.svelte` 187, `lib/continue.ts` 59; `niggunim/lib.ts` 94): "the last two parts" as a short name. No parse, but the meaning of a position is assumed; `segments` gives it.
- **Raw source values** (`minisites/build/select.ts` 188 `lang === 'אנגלית'`; `baras/modules/log.ts` 36, 43, 95): the data should hand over a code.
- **Sids read for more than their prefix**: the year of `year:NNNN`, the month and day of `cal:MM-DD`, a chapter number from a sid tail (`framework/util.ts` 190, 207–238, 247; `moadim` `lib.ts` 164–201, `wheel.ts` 117; `farbrengen` `_lib.ts` 32, 84–110; `kol-rabbeinu` `_lib.ts` 54; `rambam` `lib.ts` 104–105, 177; `gurari` `tanya.ts` 26; archive `a2/list.ts` 484–495; explore `ring.ts` 42–48, `seforim/tree.ts` 143). Sids are ids whose grammar the pipeline defines (`../../unified/data/README.md`), so this is not text, but each has a field it could read instead (`Subject.n`, the year subject, the luach's `cal`).
