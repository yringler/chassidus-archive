# The archive's fields for a copied Drive

`scripts/source_fields.py` (tests: `tests/test_source_fields.py`) writes, for the six Drives that are copied as they are, the fields the sites read: `<project>/data/archive_ids/` (one row per file in R2), `series/`, `pieces/` (maamarim the archive had no piece for), `hemshech_maamarim/` and `archive_ids.json` (counts).

    python3 -I drive-sync/scripts/source_fields.py [project ...]
    python3 -I drive-sync/tests/test_source_fields.py

Run it after a resync has copied new files, and after `unified/` is rebuilt. A folder nobody has read yet gives rows with a teacher and a date where the names say them, and no subject: add its rule to `fields_map.json`.

## Why from text

A Drive gives a file name, the folders above it, a size and a stored date. Nothing else says who teaches, what or when, so every field below is derived from those names. Two tools do it, and each value says which one:

- **By hand** (`folder_map`): `<project>/data/fields_map.json`, rules written after reading every folder ("this folder is the maamar גדול יהי' כבוד of 5722, taught in 770"). `data/teachers.json` lists how the teachers' names are written, `data/new_speakers.json` the teachers the archive did not have, `data/hemshech_names.json` the English spellings of the openings of the maamarim of Hemshech Ayin-Beis.
- **By rule**: the parsers every other source goes through (`unified/scripts` by way of `chasidut/scripts/archive_rules.py` and `archive_place.py`): title subjects, chapters, dates, the maamar's place in the archive.

## Coverage (rows, hours in brackets; 2026-12-25)

| | mayonei | heichalmonsey | alperowitz | klyne | greenwald | kaplan |
|---|---|---|---|---|---|---|
| Recordings (hours) | 1,639 (1,868) | 419 (357) | 751 (811) | 206 (188) | 232 (267) | 205 (205) |
| Teacher | 1,612 (1,821) | 416 (356) | 751 (811) | 206 (188) | 232 (267) | 205 (205) |
| Sefer | 1,255 (1,100) | 369 (325) | 732 (758) | 70 (64) | 134 (146) | 192 (193) |
| Section or chapter | 1,115 (1,000) | 82 (69) | 650 (671) | 60 (54) | 72 (82) | 175 (176) |
| Maamar | 481 (436) | 255 (228) | 524 (543) | 22 (21) | 0 (0) | 203 (202) |
| Any subject | 1,625 (1,854) | 403 (347) | 750 (810) | 126 (140) | 229 (263) | 205 (205) |
| Series | 1,438 (1,250) | 367 (311) | 737 (778) | 194 (176) | 232 (267) | 200 (201) |
| Part number | 1,238 (1,081) | 367 (306) | 716 (745) | 154 (106) | 194 (228) | 205 (205) |
| Year taught | 490 (806) | 171 (141) | 540 (593) | 59 (91) | 2 (3) | 17 (19) |
| Day taught | 181 (374) | 132 (114) | 47 (77) | 22 (42) | 0 (0) | 0 (0) |
| Language | 1,493 (1,664) | 395 (342) | 738 (790) | 195 (177) | 230 (265) | 203 (203) |
| Place | 984 (1,082) | 0 (0) | 0 (0) | 195 (181) | 0 (0) | 205 (205) |
| Audio in R2 | 1,639 (1,868) | 419 (357) | 751 (811) | 206 (188) | 232 (267) | 205 (205) |

By teacher: `coverage_by_speaker` in each `archive_ids.json`.

## The columns

Key: `key`, the file's key in `audio/files/`. Subjects, series and course columns mean what they mean in `ytchassidus/data/README.md`; so do its `same_as_*`, `pass_*` and `event_*`, which are one object each here (`same_as`, `pass`, `event`; null where there is nothing). The rest:

| Column | Methods | Rule |
|---|---|---|
| `unified_speaker_id`, `speaker_name` | `file_name`, `folder_name`, `folder_map` | The teacher the file name gives, else the nearest folder that names one, else the map. Two teachers in one name: no id, both in `speaker_name`. A name the archive cannot place for certain is a `speaker_name` too. |
| `title` | `file_name`, `folder_and_file`, `series_and_file` | The file name. A name that says nothing alone ("05", "Shiur 3 (160-1)") gets its folder's name in front, or the maamar's where the folder is one maamar. |
| `part_no` | `title_chelek`, `title_part_word`, `title_number` | חלק ד', then שיעור 5 / Part 2 / 3of7, then a number at the end or start. A chapter or a page number is not a part. |
| `taught_year`, `recorded_date`, `recorded_cal` | `drive_file_name`, `drive_folder_name` | Only a year after 5752 is a class year. On a class about a text, only a full date or a full year counts, since ס"ו there is the maamar's year. A day with no full date beside it is taken only for a farbrengen, never from a festival's name or from a preparation (הכנה ל...), and never when the file was stored earlier. |
| `date_ceiling` | `source_file_date` | The day Drive says the file was last changed: the class was not later. It is often the day of an upload years after. |
| `spoken_lang` | `folder_name`, `text_language_word`, `audio_*` | Only where a folder or a name says it (אידיש, לה"ק, English). It is not guessed from the teacher: most of them teach in two languages. The audio pass of `transcripts/` (source code `dr`) wins over it where it has read the file; the folder's word stays in `spoken_lang_catalog`. `from_contained_copy`: a longer version has the language of the archive's recording it holds. |
| `place`, `place_he` | `folder_map` | The city or yeshiva, where the folders are by place. |
| `series_key`, `series_pos` | `folder_speaker` | One folder's files by one teacher, two or more. Order: chapter, part, day, file name. A folder that is only a teacher's name is a miscellany, not a series. |
| `section`, `work` of a maamar | `piece_section`, `work_parent` | A class on a maamar the archive files in a volume or year is filed there too, unless it is under another sefer (448 classes when the rule was added). |
| `same_as` | `audio_longer`, `audio_partial`, `audio_unclear` | What the check by sound found (`audio/files.match_verdict`). `longer`: all of the archive's recording is in this one, with more; tier A, and from a minute more of sound this one becomes the main copy (`main_method`; with less, the archive's copy stays the main one); what it does not say itself (teacher, subjects, date, language) comes from the recording inside it (`from_contained_copy`). If the two name different teachers (`audio_longer_other_teacher`), tier B. The other two are tier B: to look at, never joined. |
| `quality` | | `stub`: under two minutes. |

## What it gets right and wrong

- "Tanya - Igeres HaKodesh 03 [Siman 4 - Part 1] (4 Shevat 5784)": part 3, 14 January 2024. The day in brackets is the class's, not a subject.
- "V'Eileh Toldos 5673": the maamar ואלה תולדות יצחק of Hemshech Ayin-Beis. "Zos Chukas 5674" is held to 5674, because the same opening returns in 5672 and 5673. The Hebrew of the 36 openings is by hand, and a maamar new to the archive carries only its opening words.
- "המשך החודש ס"ו": 5666 is the maamar's year, so the class has no year.
- A class with a part on each of two maamarim goes under the first one named.
- "Venocho (2)", "Ranat 5" and other mixed folders have the sefer but no maamar when no name gives the maamar's opening.
- Two names are held for the owner in `unified/data/source_speakers_held.json`: משה ארונשטיין and יוסף צבי סגל may be teachers the archive has under a close name.
