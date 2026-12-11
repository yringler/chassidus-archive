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

## Fixed (pipeline d1-6)

Each parse below became a column of committed data with its method, built and tested in one pipeline script ([data-layer.md](data-layer.md), the d1-6 sections; `../../unified/data/README.md`; `../../gurari/data/README.md`).

| Was | Now reads | Rule lives in |
|---|---|---|
| archive `ctx.ts` `seriesTitle`, framework `util.ts`, archive `series.ts`, explore Rail / Voices / browse chip / continue / SpeakerPage: `label_parts[1]` as the language, path cut where a part contains the work's name, speaker's name dropped, "the last two parts" as a name | `Series.name`, `name_method` (`hm_path`, `otzer_work_lang`, `teacher_folder`), `Series.lang`, typed `segments` | `unified/scripts/series.py` (teacher folders: `packages/data` `teacherFolderName`, a join of the folder path) |
| maamarim `lib.ts` `courseLike`, `yearMark` / `showsYear` (does a label already spell its year) | `Piece.kind`, `Piece.label_year` | `unified/scripts/subjects.py` `label_year` |
| `minisites/build/select.ts` `lang === 'אנגלית'` | the row's `l` code | (field existed) |
| hemshechim `order.ts` `hmLeaves`, `titleNum`, `openingOf`, `gurariGroupOf`, `courseLabel`; its own `data/order.json` | `RecordingDetail.hemshech` (`method`: `opening`, `opening_other_year`, `piece`, `hm_category`, `title`, `none`), `hemshechim.json`, `TeacherFolder.course`, `Series.lang` | `unified/scripts/hemshech.py`, `unified/data/vocab/hemshechim.json`, `gurari/scripts/hemshech_maamarim.py` |
| likkutei-torah `sefer.ts` `titleNum` | nothing: it decided no order (checked) | — |
| reb-yoel `toc.ts` HTML split; rambam `bookColumn` | `Subject.short` (`vocab`, `work_prefix`) | `unified/scripts/text_fields.py`, `vocab/works.json` |
| home `model.ts` `תניא:` strip | `DailyReading.brief` (hebcal `renderBrief`) | `packages/data/src/luach.ts` |
| moadim `month.ts`, explore `View.svelte` / `MonthGrid.svelte`: `/^\d/` on `label_en` | `Subject.cal_kind` (`month`, `date`, `named_date`, `named`, from `vocab/calendar.json`) | `unified/scripts/subjects.py` `cal_kind` |
| `derive.ts` `deriveCycle`, `catLabel`; farbrengen `labelRest` | `RecordingDetail.tanya_cycle`, `hm_event` (`label_method`: `leaf`, `month_parent`, `parent_tail`; `name`) | `unified/scripts/hm_category_facts.py` |
| sippurim `byLeaf` (`N -` shelf order), `seriesPart`, `/part\s*[2-9]/` | `HmCategory.no`, `RecordingDetail.title_part` (`hash`, `part_word`) | `unified/scripts/text_fields.py` |
| niggunim `leadNum`, home talk filter, Hebrew-letters album name | `UnitRef.pos` (HM `category_positions`, a source fact), `RecordingDetail.audio_kind`, `HmCategory.script` | `unified/scripts/text_fields.py` |
| rambam `parseMitzvos`, `CHAP_RE`, `HAL_RE`, sid-tail chapter numbers | `RecordingDetail.mitzvos`; `Subject.n` and the parent | `unified/scripts/text_fields.py`, `subjects.py` |
| gurari `hebrewToIso`, hh:mm from names, `N.` folder numbers, `splitYear`, `includes` book checks; gurari `tanya.ts` sid tail; baras `perekOf`, `book === 'לקוטי אמרים'` | `teacher.class_date`, `class_time`, `class_date_method`; `Series.teacher.series_name`, `series_no`, `book_dibur`, `book_year`, `book_year_he`, `series_has_book`, `series_is_book` (with methods); `Subject.n`; the row's `work` sid | `drive-sync/scripts/derived_fields.py` (tests in `drive-sync/tests/test_derived_fields.py`) |
| moadim `wheel.ts` last word of `renderGematriya()` | `gematriya()` of the HDate parts (no string split) | — |
| `_lib/events.ts`, archive `client/today.ts`, home `holidays.ts`, `_index/build.ts`: `desc` tested for Chanukah, Yom Kippur Katan, BeHaB, modern, `1 Candle`; trailing years stripped | `LuachEvent.kinds` (hebcal flags), `day` (`chanukahDay`), `name` (year-free), `base` | `packages/data/src/luach.ts` (the luach is computed at build time from `@hebcal/core`) |

## Still to move into the data

| Where | Parses | Field that would replace it |
|---|---|---|
| `packages/data/src/build.ts` `pieceKind` | a regex over piece labels (`Series #N`, speaker names) to tell a maamar from a series-like label | a `kind` column on unified `subjects` pieces (being reworked with the maamar data, `../../unified/docs/maamarim.md`) |
| gurari `series.ts` / `collections.ts` `normName` | normalizes folder names to match keys | a folder key in the catalog |
| gurari `lib.ts` `addedDate` | compares an ISO date with the 2026-03-09/10 re-upload sweep | a catalog `added_method` (sweep or real upload) |
| gurari `lib.ts` `warningNotes` | regexes the audio sync's warning strings | warning codes in the catalog |
| baras `log.ts` `x()` | `collection !== 'Tanya'` (a raw value) | the row's `work` sid |
| `niggunim/lib.ts` ~94 | the last two category titles as a lone track's name (1 row) | `Series.name` or a unit for that row |

## Allowed, with the reason

Decided 2026-12-11. These read text or ids but derive no structure the data lacks:

- **Text direction from Hebrew letters** (`dir` on a title): a display property of the string itself, not a fact about the recording; the row's `l` is its language, which can differ from a title's script.
- **First-letter (alef-beis) buckets**: an index of a label as written, the same as sorting it.
- **Sids read for their grammar** (`year:NNNN`, `cal:MM-DD`): sids are ids whose grammar the pipeline defines (`../../unified/data/README.md`), not text. Prefer a field (`Subject.n`, the year subject, the luach's `cal`) where one exists.
- **Whole hebcal ids** (`desc === 'Chag HaBanot'`, the yom-tov name set in home `holidays.ts`): compared as ids, not parsed.
- **Display spelling** (`_lib/events.ts` Ashkenazi respelling table; archive `today.ts` shows hebcal's `desc` / `he`).
