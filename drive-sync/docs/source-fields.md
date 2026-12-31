# The archive's fields for a copied Drive

`scripts/source_fields.py` (tests: `tests/test_source_fields.py`) writes, for the sources copied as they are (six Drives, and the channels of heichalmonsey, mayonei and dalfin), the fields the sites read: `<project>/data/archive_ids/` (one row per file and video in R2), `series/`, `pieces/` (maamarim the archive had no piece for), `hemshech_maamarim/`, `r2/` (where each one's audio is now: `key`, `kind` drive|youtube, `id`, `r2_key`, `public_url`, `bytes`, `mime`) and `archive_ids.json` (counts). `archive_ids/` holds no address, so a move in R2 ([r2-layout.md](r2-layout.md)) changes only `r2/`.

    python3 -I drive-sync/scripts/source_fields.py [project ...]
    python3 -I drive-sync/tests/test_source_fields.py

Run it after a resync has copied new files, and after `unified/` is rebuilt. A folder nobody has read yet gives rows with a teacher and a date where the names say them, and no subject: add its rule to `fields_map.json`.

## Videos (2026-12-26)

A channel's videos in R2 (`<project>/data/youtube/audio_pass/`, state `uploaded`) are rows like the Drive's files: the video's title is its file name and its **smallest playlist** its folder (the most particular one: 'Hechaltzu', not 'Maamarim'), with the video's place in that playlist as the series order. The same rules then apply, and the methods say so: `title_method` `video_title` / `playlist_and_title` / `series_and_title`, `speaker_method` `video_title` / `playlist_name`, `date_method` `video_title` / `playlist_name`, `date_ceiling_method` `youtube_upload_date` (the exact upload day the audio pass read), series `series_method` `playlist_speaker` and `name_method` `playlist`. The row has `video_id` (and `drive_id` ''); a Drive file has `video_id` ''. The match the audio pass found (`match`) gives `same_as` as for a Drive file.

- **heichalmonsey:** the titles name the teacher ("- הרב נפתלי גרינפעלד"). `data/teachers.json` has the channel's names in their Yiddish spellings, each matched to an archive speaker where first name and surname agree. Since 2026-12-27 the teachers the archive did not have are speakers of their own (`data/new_speakers.json` 15–31), which gave 61 more recordings their teacher. A name can be held to some projects (`"projects"`): R' Gedaliah Oberlander is a teacher here, but in Klyne's files he is the host. `(לפני נאום הרב X)`, what came before another man's speech, names no teacher. 47 still have none: 35 events with no teacher in the title (Melave Malka niggunim, a choir, a chanukas habayis), and names left open on purpose: R' Ephraim Piekarski (the archive has two, which only the Drive's folders tell apart), two names in English (Mendel Gurary, Yankel Goldberg) that no title ties to one man, and two held for the owner (below).
- **dalfin:** no Drive; every video is his (`fields_map.json` `speaker_fixed`: his titles name the people he speaks about, not who speaks). Next section. The spoken language comes from the audio, and for what the audio left open from `transcripts/scripts/settle_open.py`.

### Rabbi Dalfin's channel (2026-12-27)

His playlists give only part of what the titles say, so `dalfin/data/fields_map.json` has rules on the titles too:

- **A daily class is a run on one maamar**, and its title states the place in it ("Maamar Zochor 1934 #5 …"). A rule's `course` names the run and makes it one series whatever playlist each video is in: 34 runs, 327 classes (`series_method` `title_course`, series `name_method` `title_map`; order: upload day, then the number). A maamar he taught in two years is two series (Matza Zu 2020 and 2021, Choviv 2020 and 2022), told apart by the upload date (`uploaded`).
- **Whose maamar, and its year.** The maamarim he dates 1924 to 1949 are the Rebbe Rayatz's (`rebbe:rayatz`). A secular year is two Hebrew years, so the Hebrew year is given only where the maamar's occasion settles it: Purim, Zachor, Pesach, Shavuos, Rosh Hashana in Brownsville (5690), the wedding maamar of 14 Kislev 5689, and a maamar the archive already has of that year (Ohr L'Arbaah Asar 5700). Those have a maamar (`piece`); the others have the Rebbe and the series, whose name gives the secular year as he does. "Korov" states neither year nor Rebbe and has neither. Nasa Na keeps his spelling, since the opening words are not certain.
- **Tanya:** "Igeres HaKodesh 26c", "Kuntres Acharon 3b", "Igeres haTeshuva 2b", "Shaar HaYichud chptr 12" give the part and the siman or chapter (153 classes, `title_chapter`; the letter is his own part of it). His Likkutei Amarim titles state no chapter; next point.
- **Tanya chapters from the transcripts (2026-12-31).** 182 classes of the "Tanya" playlist had only `work:tanya`. He opens nearly every class by naming the chapter, the page or the topic heading, so the transcripts in R2 were read (by Claude, the opening of each, more where that did not settle it) and the section written by video id in `dalfin/data/by_hand.json` `sections`, method `transcript_read`, with the part of Tanya it is in. 161 are Likkutei Amarim (the approbations, the Compiler's Introduction, chapters 1-31, 33 and 40-53), 20 Shaar HaYichud (its introduction, chapters 1-5 and 11), one Igeres HaKodesh 1. "Tanya #32 Replugging and Extracting good from bad" is chapter 7. A class has one chapter, the one most of it learns: one that ends a chapter and begins the next is under one of them. The titles and the machine transcripts are English with misheard Hebrew, so a class at the edge of a chapter can be one off; the order of the classes, which goes through the book, was the check. The series keeps the order of the days he gave them. No class on chapters 32 and 34-39 is in this playlist.
- **Talks in no series, grouped by hand (2026-12-31).** 367 history talks, tributes and interviews had `topic:chassidim` and no series: his playlists for them (History, Tributes, Interviews, Maamarim …) are miscellanies, so the archive showed one list of hundreds. `by_hand.json` `groups` puts each, by its title, in one of 13 series (`series_method` `hand_group`, series `name_method` `hand`, order: upload day): Tributes in three (shluchim 27; rabbis, mashpiim and teachers 31; others 42), Reb Yoel Kahan 30, the Rashag 5, the Rebbe 46, the earlier Rebbeim 21, days of the Chabad year 19, other Chassidim and communities 29, the Litvish world 43, people, places and yeshivos in Chabad history 25, Zalman Schachter 10, and other interviews 39. A talk that fits two is in the narrower: an interview about Reb Yoel is under Reb Yoel, one about the Rebbe under the Rebbe. Only titles were read, so a title that does not say whom it is about can be in the wrong tribute group. A new video is in no group until it is added by hand.
- **Series names (his assistant's request, 2026-12-27).** `series_names` gives a playlist's series another name (`folder_map`): "Derech Mitzvasecha …" is spelled "Derech Mitzvosecha - …", and "Sand mm" is "Reb Menachem Mendel Sand". His two Igeres HaKodesh playlists ("Tanya: …", 61 classes; "Tanya- …", 17) are one series, with 3 classes (simanim 6, 29c, 30) that lay in the Tanya and Kuntres Acharon playlists: a rule's `folder` says whose series a video belongs to. The joined one keeps the id of the 61; the other's is in `series_retired.json`, so its page redirects.
- **Order inside a chapter:** by the letter in the title (9a, 9b …), which his playlists mostly run backwards, then the upload day where a series joins playlists. "What Really Happens Rosh HaShana" names no siman and stands last.
- **A playlist in the wrong order (2026-12-31).** YouTube keeps many playlists newest first, or in no order. Where the numbers in the titles fall less often in another order, the series takes that one (`told_order`): by the number where nine in ten have one of their own, else by upload day, then number. It changes six of his series and one of three parts in Heichal Menachem Monsey. Four ran backwards ("Aron Dalfin" 65, ואתה תצוה תשמ"א 18, ביום עשתי עשר יום 11, באתי לגני תשי"א 7) and "Tanya" (188) had its classes #1-#39 mixed; now it runs from January 2023 on. "Rebbe & Family" (13) changes too. Not mended: "Tanya #3 7" is class 37, read as 3, and stands in 37's place by its day. Series that go by chapter keep that order.
- **Nigunim** (owner, 2026-12-27): his Nigunim playlist and the videos titled "Nigun …" outside it are one series with `genre:niggun`, never maamarim or farbrengens; `short_ok`, since many are under two minutes.
- **History talks, tributes and interviews** have the archive's topic `topic:chassidim`; "Rebbe & Family" has `topic:rebbe`.
- **Occasions:** an English title's day ("Yud Tes Kislev Farbrengen", "24 Teves", "Lag Bomer") gives `cal` (`title_english_day`, `scripts/english_days.py`). When a farbrengen names one day and the video went up within 14 days after it, that gives the class day and year (`date_method` `title_day_and_upload`, 71 videos). A later upload gives no year.
- **`playlists`**: every playlist of the video, as the playlist's number (`pn` in `data/youtube/playlists/`, which has its title), a source fact. "Farbrengens" in a history title ("What's a Farbrengen?") does not make it one.

## Why from text

A Drive gives a file name, the folders above it, a size and a stored date. Nothing else says who teaches, what or when, so every field below is derived from those names. Two tools do it, and each value says which one:

- **By hand** (`folder_map`): `<project>/data/fields_map.json`, rules written after reading every folder ("this folder is the maamar גדול יהי' כבוד of 5722, taught in 770"). `data/teachers.json` lists how the teachers' names are written, `data/new_speakers.json` the teachers the archive did not have, `data/hemshech_names.json` the English spellings of the openings of the maamarim of Hemshech Ayin-Beis. `top_folder` (kaplan) names a Drive folder whose files are read as if their paths began inside it: Kaplan's Drive was one folder before a second was added, and the rules and series ids come from those shorter paths.
- **By rule**: the parsers every other source goes through (`unified/scripts` by way of `chasidut/scripts/archive_rules.py` and `archive_place.py`): title subjects, chapters, dates, the maamar's place in the archive.

## Coverage (rows, hours in brackets; 2026-12-27; heichalmonsey, mayonei and dalfin with their videos)

| | mayonei | heichalmonsey | alperowitz | klyne | greenwald | kaplan | dalfin |
|---|---|---|---|---|---|---|---|
| Recordings (hours) | 1,657 (1,887) | 802 (866) | 751 (811) | 206 (188) | 232 (267) | 205 (205) | 1,478 (672) |
| Teacher | 1,621 (1,836) | 755 (830) | 751 (811) | 206 (188) | 232 (267) | 205 (205) | 1,478 (672) |
| Sefer | 1,262 (1,106) | 472 (421) | 732 (758) | 70 (64) | 134 (146) | 192 (193) | 628 (335) |
| Section or chapter | 1,121 (1,005) | 135 (115) | 650 (671) | 60 (54) | 72 (82) | 175 (176) | 313 (167) |
| Maamar | 482 (437) | 270 (243) | 524 (543) | 22 (21) | 0 (0) | 203 (202) | 203 (114) |
| Any subject | 1,637 (1,872) | 765 (839) | 750 (810) | 126 (140) | 229 (263) | 205 (205) | 1,475 (672) |
| Series | 1,442 (1,254) | 555 (531) | 737 (778) | 194 (176) | 232 (267) | 200 (201) | 948 (492) |
| Part number | 1,244 (1,086) | 600 (566) | 716 (745) | 154 (106) | 194 (228) | 205 (205) | 738 (368) |
| Year taught | 500 (822) | 554 (649) | 540 (593) | 59 (91) | 2 (3) | 17 (19) | 81 (49) |
| Day taught | 184 (386) | 462 (547) | 47 (77) | 22 (42) | 0 (0) | 0 (0) | 69 (44) |
| Language | 1,494 (1,669) | 458 (428) | 738 (790) | 195 (177) | 230 (265) | 203 (203) | 0 (0) |
| Place | 984 (1,082) | 0 (0) | 0 (0) | 195 (181) | 0 (0) | 205 (205) | 0 (0) |
| Audio in R2 | 1,657 (1,887) | 802 (866) | 751 (811) | 206 (188) | 232 (267) | 205 (205) | 1,478 (672) |

By teacher: `coverage_by_speaker` in each `archive_ids.json`.

## The columns

Key: `key`, the file's key in `audio/files/`. Subjects, series and course columns mean what they mean in `ytchassidus/data/README.md`; so do its `same_as_*`, `pass_*` and `event_*`, which are one object each here (`same_as`, `pass`, `event`; null where there is nothing). The rest:

| Column | Methods | Rule |
|---|---|---|
| `unified_speaker_id`, `speaker_name` | `file_name`, `folder_name`, `folder_map` | The teacher the file name gives, else the nearest folder that names one, else the map. Two teachers in one name: no id, both in `speaker_name`. A name the archive cannot place for certain is a `speaker_name` too. |
| `title` | `file_name`, `folder_and_file`, `series_and_file` | The file name. A name that says nothing alone ("05", "Shiur 3 (160-1)") gets its folder's name in front, or the maamar's where the folder is one maamar. |
| `subject_sids` (Derech Mitzvosecha) | `title_mitzva` | The mitzvah named in the file name, else in the folder, by `mitzva_of_title` (`../../chasidut/scripts/archive_rules.py`) and the names in unified's `works.json` `title_sections`. A name with two mitzvos gives none. |
| `work`, `section` | `transcript_read` | Read by hand from the class's transcript, where the title does not say it (dalfin's Tanya; `data/by_hand.json`). |
| `part_no` | `title_chelek`, `title_part_word`, `title_number` | חלק ד', then שיעור 5 / Part 2 / 3of7, then a number at the end or start. A chapter or a page number is not a part. |
| `taught_year`, `recorded_date`, `recorded_cal` | `drive_file_name`, `drive_folder_name` | Only a year after 5752 is a class year. On a class about a text, only a full date or a full year counts, since ס"ו there is the maamar's year. A day with no full date beside it is taken only for a farbrengen, never from a festival's name or from a preparation (הכנה ל...), and never when the file was stored earlier. |
| `date_ceiling` | `source_file_date` | The day Drive says the file was last changed: the class was not later. It is often the day of an upload years after. |
| `spoken_lang` | `folder_name`, `text_language_word`, `audio_*` | Only where a folder or a name says it (אידיש, לה"ק, English). Not guessed from the teacher here: most of them teach in two languages. (Rows the audio and the transcripts leave open get a marked estimate, `../../transcripts/docs/language.md#settled`.) The audio pass of `transcripts/` (source code `dr`) wins over it where it has read the file; the folder's word stays in `spoken_lang_catalog`. `from_contained_copy`: a longer version has the language of the archive's recording it holds. |
| `place`, `place_he` | `folder_map` | The city or yeshiva, where the folders are by place. |
| `playlists` | | A video's playlists, as `pn` of `data/youtube/playlists/`; empty for a Drive file. |
| `year` of a farbrengen | `farbrengen_class_year` | A farbrengen is its own text, so its year is the year it was held (`taught_year`), as in every other source. |
| `series_key`, `series_pos` | `folder_speaker`, `playlist_speaker`, `title_course`, `hand_group` | One folder's files by one teacher, two or more. Order: chapter, part, day, file name; a playlist whose numbers say it is out of order, by `told_order`. A folder that is only a teacher's name is a miscellany, not a series. |
| `section`, `work` of a maamar | `piece_section`, `work_parent` | A class on a maamar the archive files in a volume or year is filed there too, unless it is under another sefer (448 classes when the rule was added). |
| `same_as` | `audio_longer`, `audio_partial`, `audio_unclear`, `transcript_longer` | Flags the transcripts settled follow [settled-pairs.md](settled-pairs.md): a copy has no row, a different class no `same_as`.  What the check by sound found (`audio/files.match_verdict`). `longer`: all of the archive's recording is in this one, with more; tier A, and from a minute more of sound this one becomes the main copy (`main_method`; with less, the archive's copy stays the main one); what it does not say itself (teacher, subjects, date, language) comes from the recording inside it (`from_contained_copy`). If the two name different teachers (`audio_longer_other_teacher`), tier B. The other two are tier B: to look at, never joined. When the check found a file or video that a copied source holds and did not upload (no row of its own), `same_as` names what that one is a copy of instead, following up to three such steps across every copied source (`source_fields.all_held`), so `same_as` always names a row that exists. |
| `quality` | | `stub`: under two minutes, unless the map's rule says `short_ok`. |

## What it gets right and wrong

- "Tanya - Igeres HaKodesh 03 [Siman 4 - Part 1] (4 Shevat 5784)": part 3, 14 January 2024. The day in brackets is the class's, not a subject.
- "V'Eileh Toldos 5673": the maamar ואלה תולדות יצחק of Hemshech Ayin-Beis. "Zos Chukas 5674" is held to 5674, because the same opening returns in 5672 and 5673. The Hebrew of the 36 openings is by hand, and a maamar new to the archive carries only its opening words.
- "המשך החודש ס"ו": 5666 is the maamar's year, so the class has no year.
- A class with a part on each of two maamarim goes under the first one named.
- "Venocho (2)", "Ranat 5" and other mixed folders have the sefer but no maamar when no name gives the maamar's opening.
- Three names are held for the owner in `unified/data/source_speakers_held.json`, each perhaps a teacher the archive has under a close name: משה ארונשטיין, יוסף צבי סגל and שלום בער מאצקין. מאיר שלמה קפלן is R' Shlomo Kaplan (59; Yehuda, 2026-12-30).
