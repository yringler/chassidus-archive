# Bringing the @chassidus channel into the archive

The channel's 12,792 videos (`data/items/`, 10,484 h) enter the archive's sites as recordings of source `ytchassidus`, ids `y-<n in base 36>`. This page covers where they enter, each archive field and how it is derived, the duplicates, the counts, a coverage table by speaker, and what is left for the owner. It follows the chasidut.net ingest ([../../chasidut/docs/archive-ingest.md](../../chasidut/docs/archive-ingest.md)) and reuses its rules.

- Scripts: `scripts/archive_ids.py` (the table), `scripts/ingest_rules.py` (the rules that are new here) and `scripts/test_archive_ids.py` (tests).
- Data: `data/archive_ids/`, `data/series/`, `data/archive_review/`, `data/archive_ids.json` (counts) and `data/archive_map.json` (the hand map of playlists).
- Columns: [../data/README.md](../data/README.md#archive_ids-key-n-scriptsarchive_idspy).

Rebuild with `python -I -X utf8 ytchassidus/scripts/archive_ids.py`, then run `npm run build:data` and `npm run verify` in `sites/`. Tests: `python -I -X utf8 ytchassidus/scripts/test_archive_ids.py`.

## Where it enters: the sites' data build

Like chasidut, gurari, baras and zichronos.app, the channel enters at `sites/packages/data` (pipeline `d1-16`), not at unified. Every fact the sites show about a video is computed here in `ytchassidus/data/`. The data build only carries it through: the `RecordingDetail.ytchassidus` fields, the series, the clusters and the flags.

The channel's own taxonomy is its **playlists**. They are read first, through a hand-editable table. The title classifier is only the fallback.

- **unified, read-only:** the vocabulary (every sid is checked against `unified/data/subjects`), the title classifier, the date tools and the speakers.
- **chasidut, read-only:** the rules (`chasidut/scripts/archive_rules.py`: subcategory and title subjects, Hebrew dates and years, שנת, a farbrengen's short year, חלק n, Hayom Yom days, the language word) and the pass and event logic (`chasidut/scripts/archive_ids.py` `passes_and_events`). They are loaded through importlib (`ingest_rules._load_chasidut`), so a fix there reaches both sources.

## Duplicates: what the audio pass decided

The audio pass (`data/audio_pass/`, [overlap.md](overlap.md)) compared every video with its archive candidates by audio.

| Video | Enters as | Rows | Hours |
|---|---|---:|---:|
| `skipped_copy` (an audio-confirmed chasidut.net copy; no mp3 was made) | a member of the chasidut item's cluster, by that item's key (`same_as_method` `audio_chasidut`, tier A); the chasidut row stays canonical and plays | 2,692 | 2,573.8 |
| verdict `same` against HM / otzer / gurari / zichronos | a member of that recording's cluster (`audio_hm` 404, `audio_otzer` 149, `audio_gurari` 22, `audio_zichronos` 3; tier A); the archive recording stays canonical | 578 | 389.0 |
| everything else with audio | **a new recording**, played from its R2 copy | 9,517 | 7,517.8 |
| held back (audio shorter than the listing) | a recording with no audio: flagged `ytchassidus_no_audio`, linked to YouTube, counted | 5 | 3.8 |

- **Unclear (tier B):** verdict `unclear` (score between 0.4 and 0.7) against hm 183, chasidut 149, otzer 99, baras 11 and gurari 5. These are recorded in `same_as_*` with tier B and stay new recordings, not clustered. Each one is in the review queue (`probable_same`).
- **No lost targets:** every `skipped_copy` target is a chasidut item that is in the build (`copy_target_lost` 0).
- **Copies never play:** a copy carries no `audio_url`, so the chasidut or archive recording plays.
- **One evening in parts and whole (2026-12-21):** a farbrengen whose videos and the counted rows of HM, otzer or chasidut.net of one speaker, day and class year add up to the same length within 5% is the same recording (owner, 2026-12-21; unified `pairing.event_pairs`, applied by `archive_ids.event_parts`; [../../unified/docs/pairing.md](../../unified/docs/pairing.md) "event_parts"). Each video becomes a tier-A copy of the part it overlaps most (`same_as_method` `event_parts`, every part in the new column `same_as_ids`): 33 videos, 29 evenings (HM 15, chasidut.net 14), 76.1 h, 13 of them one video against one part (owner: those count too). A pair the audio pass found different blocks its group; a video that fits evenings in two sources is left (`event_parts_ambiguous`). Groups 5–10% apart (11) and the owner-open events (y-3xb, Reb Yoel Kahn's Lag BaOmer 5773; y-433 + y-434, Reb Yosef Klyne's Yud-Beis Tammuz 5781; y-hw, Reb Noson's Lag BaOmer 5777) stay unpaired, listed in `archive_ids.json` `event_parts.to_settle` to settle later with transcripts. The counts in the table above are from before this rule. **Checked by audio (2026-12-22;** `../../chasidut/scripts/event_audio.py`, [../../unified/docs/pairing.md](../../unified/docs/pairing.md) "event_audio"**):** 44 videos, 38 evenings (HM 21, chasidut.net 17), 100.1 h are now `event_audio`: the 32 old pairs but y-47r confirmed, 12 newly paired (y-3xb, y-hw = HM's third part of Reb Noson's Lag BaOmer 5777, Klyne's y-433 + y-434, and 8 videos of 7 near groups); y-47r is not HM's audio and is counted again. **Every shared day checked, and the longer version (2026-12-22, later):** 68 videos `event_audio` (140.0 h) and 2 `event_audio_longer` (3.9 h, the video is the main row); see "Data gaps of the mini-site replan" 6.

## The fields

| Field | Source | Method values (counts of 12,792) |
|---|---|---|
| speaker | items `unified_speaker_id` (the title rule, else the playlist's teacher; [speakers.md](speakers.md)); for a video whose teacher is one of the channel's 78 new teachers, that teacher's unified speaker (since 2026-12-21, decision 1 below) | `speaker_method` (how the teacher was found): `title_rule` 11,351 (`text_name` in the sites), `playlist` 323 (`source`), none 1,118. `unified_speaker_method` (how the id was reached): `items` 9,540; `source_teacher` 2,060 (the new teacher's own unified row, ids 10001–10078); `source_teacher_merged` 74 (unified matched the teacher to an existing speaker); none 1,118, of which 5 name a teacher held for review and keep only the name (`speaker_name`, method `new_speaker_title_rule` / `new_speaker_playlist`) |
| subjects (rebbe, work, section, parsha, cal, year, genre, topics, persons, piece) | every playlist of the video: by `archive_map.json` (`playlist_map`), else by rule from the playlist title (`playlist_rule`); then Hayom Yom days from the title (`title_day`), the title classifier for facets still empty (`title_classifier`), a genre word (`title_genre_word`), parents (`subject_parent`, `work_parent`, `work_rebbe`, `work_genre`) and a farbrengen's year (`farbrengen_class_year`) | `subject_methods` per sid. Per video, `subject_method`: `playlist_rule` 7,495, `playlist_map` 1,480, `title_classifier` 2,160, `title_genre_word` 175, none 1,482. Playlists: 72 by the map, 384 by rule, 68 with none |
| series | the video's playlist (the teacher's own playlist, else the smallest) and its speaker, in playlist order; a series of more than 400 splits by upload year | `series_method` `playlist_title` / `playlist_title_upload_year`; 1,869 series, 11,153 rows in one, largest 366. `shape` from the map or `ingest_rules.shape_rule` |
| part order | `series_pos` = position in the playlist; `part_no` = the last "חלק n" of the title | `title_chelek` 2,966 |
| class date (kept apart from the upload date) | chasidut's rules: a Gregorian date in the description (only when the upload day is exact), a Hebrew date or a year after 5752 in the title or description, שנת, a farbrengen's short year, else the playlist's class year | `title_hebrew_year` 10,208, `title_shnas_year` 813, `desc_hebrew_year` 56, `title_hebrew_date` 43, `title_bare_year` 11, others 10, none 1,651. Every row has `date_ceiling` = the upload day (`youtube_upload_day` 10,370) or the first listing capture that showed it (`listing_capture_day` 2,422) |
| spoken language | a language word in the text; the playlist's language (map or word); YouTube's language label, in two narrow cases only; the archive or chasidut copy's language; the speaker's; the series' | `chasidut_match` 2,174, `youtube_de_nl` 1,785, `speaker_majority` 1,765, `series_majority` 1,325, `text_language_word` 737, `playlist_map` 620, `youtube_en_latin_title` 596, `archive_match` 168, none 3,622. Result: yi 5,519, en 1,949, he 1,702 |
| audio | `data/r2/` `public_url` (uploaded rows only) | `r2_upload`; `audio_status` ok 10,100, copy 2,692, none 0 |
| quality | duration and status | `stub` 78 (under 2 minutes, except in a `short_ok` playlist), `no_audio` 5, `removed` 0; stubs and removed videos are kept but not counted |
| pass | chasidut's pass rule over a speaker's rows of one work | 3 passes (56 rows) |
| event | chasidut's event rule: a farbrengen's speaker, occasion and class year | `occasion_year` 1,466, `occasion_year_upload_day` 291, `occasion_upload_day` 302, `occasion_year_part_split` 17; 1,650 events |

Notes on the YouTube language label (`items.language`):

- It is the uploader's setting and is wrong for most Hebrew-script titles.
- It is used in two cases only:
  - `de` or `nl` means Yiddish (217 of the 220 checked against a language word in the text);
  - `en` on a Latin-script title means English (44 of 45).
- The full comparison is in `archive_ids.json` `lang_check_text_vs_youtube`.

Descriptions are read for dates. Chapters (`data/chapters/`) are not used yet: they mark the topics inside a long video, which the archive cannot hold below a recording.

## Counts in the sites' data build

| | Before | After |
|---|---:|---:|
| recordings | 49,039 | 61,831 |
| canonical | 43,823 | 53,345 |
| headline (counted) | 43,315 / 24,200.8 h | 52,766 / 31,720.5 h |
| series | 2,632 | 4,501 |

- **Rows:** 12,792 `ytchassidus` rows; 9,522 canonical (7,519.7 h); 3,270 clustered with an archive or chasidut recording.
- **Biggest speaker gains:**

  | Speaker | Before | After |
  |---|---:|---:|
  | R' Yossi Paltiel | 22.4 h | 636.8 h |
  | R' Chaim Shalom Deitsch | 4,484 h | 4,849 h |
  | R' Yossi Jacobson | 352 h | 686 h |
  | R' Asher Farkash | 341 h | 669 h |
  | R' Yosef Klyne | 56 h | 356 h |

- **Newly over 250 hours:** Paltiel 636.8, Klyne 355.9, Charitonov 287.3, Noson Gurary 262.8, Slavaticki 255.9, Yechezkel Sofer 252.9. The mini-site question for them is for the owner ([../../sites/docs/minisites/speaker-review.md](../../sites/docs/minisites/speaker-review.md)).

## Coverage of the new recordings, by speaker

Each field column is the share of hours that has it, over the 9,517 rows that enter as new recordings (`archive_ids.json` `coverage_new_recordings`). The rows are speakers with more than 70 new hours.

| Speaker | Videos | Hours | speaker or name | lang | taught | subject | work | genre | cal | series | part | event |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Reb Yossi Paltiel | 726 | 614.5 | 100% | 83% | 66% | 82% | 11% | 59% | 32% | 90% | 1% | 25% |
| Reb Chaim Shalom Deitch | 390 | 364.6 | 100% | 100% | 97% | 98% | 35% | 60% | 52% | 88% | 37% | 44% |
| Reb Yossi Jacobson | 268 | 334.4 | 100% | 53% | 88% | 92% | 22% | 62% | 41% | 92% | 0% | 26% |
| Reb Asher Farkash | 628 | 327.9 | 100% | 34% | 93% | 95% | 21% | 66% | 31% | 93% | 47% | 9% |
| Reb Yosef Klyne | 158 | 296.4 | 100% | 32% | 97% | 95% | 19% | 82% | 66% | 94% | 22% | 65% |
| Reb Mendel Wechter | 569 | 260.1 | 100% | 12% | 97% | 91% | 35% | 71% | 49% | 88% | 60% | 24% |
| Reb Yoel Kahn | 197 | 251.1 | 100% | 18% | 74% | 97% | 22% | 88% | 80% | 95% | 20% | 62% |
| Reb Zalman Gopin | 102 | 213.2 | 100% | 26% | 98% | 100% | 10% | 88% | 85% | 93% | 9% | 81% |
| Reb Yakov Moshe Wallberg | 140 | 195.3 | 100% | 55% | 97% | 99% | 52% | 48% | 40% | 98% | 50% | 40% |
| Reb Shabtai Slavaticki | 261 | 184.0 | 100% | 71% | 98% | 93% | 4% | 19% | 40% | 97% | 0% | 18% |
| Reb Menachem Mendel Gluckowski | 79 | 167.5 | 100% | 4% | 100% | 98% | 0% | 90% | 90% | 94% | 5% | 89% |
| Reb Yechezkel Sofer | 219 | 166.9 | 100% | 79% | 99% | 84% | 0% | 7% | 26% | 98% | 2% | 6% |
| Reb Shlomo Kaplan | 138 | 164.8 | 100% | 100% | 100% | 97% | 43% | 81% | 32% | 89% | 41% | 26% |
| Reb Leima Wilhelm | 107 | 129.8 | 100% | 45% | 100% | 99% | 49% | 63% | 51% | 97% | 36% | 44% |
| Reb Nachman Schapiro | 107 | 121.2 | 100% | 100% | 100% | 99% | 44% | 87% | 57% | 92% | 51% | 35% |
| Reb Leibel Altein | 891 | 108.1 | 100% | 100% | 96% | 99% | 86% | 65% | 59% | 93% | 20% | 7% |
| Reb Shlomo Zarchi | 64 | 107.8 | 100% | 56% | 100% | 100% | 0% | 98% | 85% | 86% | 3% | 94% |
| Reb Shmuel Shor | 112 | 102.7 | 100% | 78% | 100% | 100% | 90% | 93% | 36% | 100% | 87% | 0% |
| Reb Leibel Schapiro | 302 | 96.6 | 100% | 100% | 62% | 95% | 20% | 80% | 26% | 98% | 1% | 23% |
| Reb Moshe Eliyohu Gourarie | 92 | 84.1 | 100% | 100% | 98% | 97% | 52% | 66% | 34% | 93% | 46% | 26% |
| Reb Yosef Segal | 88 | 78.5 | 100% | 1% | 99% | 100% | 0% | 25% | 56% | 100% | 3% | 22% |
| Reb Yosef Yitzchok Gurary | 23 | 71.8 | 100% | 16% | 100% | 100% | 0% | 97% | 100% | 100% | 7% | 97% |
| Reb Manis Friedman | 47 | 70.0 | 100% | 100% | 99% | 96% | 7% | 93% | 68% | 95% | 0% | 92% |
| Other archive speakers | 1,066 | 919.4 | 100% | 52% | 93% | 95% | 13% | 76% | 69% | 91% | 9% | 59% |
| New teachers (78, not in the archive) | 2,049 | 1,229.6 | 100% | 44% | 91% | 92% | 24% | 61% | 52% | 91% | 9% | 31% |
| Nobody named | 694 | 857.5 | 0% | 28% | 88% | 92% | 7% | 80% | 72% | 85% | 5% | 66% |
| **All new recordings** | 9,517 | 7,517.8 | 89% | 52% | 91% | 93% | 21% | 68% | 55% | 92% | 17% | 43% |

Since 2026-12-21 the new teachers are archive speakers (decision 1), so a speaker id, not only a name, covers 6,648 of the 7,518 new hours (88%; 5,431 h before). The table above is from before: its "New teachers" row is now 68 speakers of their own and 8 merged into the speakers above them. Three of them have more than 70 new hours: 10001 Rabbi Yaakov Winner (239 videos, 122.9 h), 10002 Rabbi Yosef Katzman (439, 98.0 h) and 10003 Rabbi Meir Ashkenazi (105, 75.8 h); `archive_ids.json` `coverage_new_recordings` has the rows.

The weakest field is language, at 52% of hours. Its main gaps are Wechter, Kahn, Gluckowski, Segal and Gurary, whose videos have no language word and no archive majority. The audio language check (chasidut's `audio_check` method) would close it.

`work` is low by nature: most of the channel is farbrengens, sichos and topical classes, not a sefer.

## Review queue (`data/archive_review/`)

| kind | rows | what to do |
|---|---:|---|
| `no_subject` | 1,066 | name a subject for the playlist in `archive_map.json`, or accept that the video has none |
| `probable_same` | 447 | a tier-B audio match: listen, then promote it to a copy or clear it |
| `speaker_several` | 107 | the title names more than one speaker |
| `quality_stub`, `quality_no_audio` | 78, 5 | kept but not counted; confirm them, or rerun the 5 in the audio pass |
| `title_work_differs` | 41 | the title names a different work than the playlist |

Gaps in the vocabulary (`archive_map.json` `gaps`):

- interviews and memories of a person (no genre for them);
- the 39 melachos and halacha subjects below `topic:halacha`;
- Maharal and Shaar HaEmunah;
- the 78 new teachers (since 2026-12-21 unified speakers, decision 1 below).

## Data gaps the mini-sites found (2026-12-21)

The paltiel, klyne, reb-noson and ytchassidus-default mini-site reviews (`../../sites/docs/minisites/`, "Data gaps") listed fields these rows lacked. Each fix is a rule in `scripts/ingest_rules.py` (chasidut's word rules in `../../chasidut/scripts/archive_rules.py`, which both sources load), applied in `scripts/archive_ids.py` `fill_gaps` after the playlists, the title classifier and the genre words, and only to a facet they left empty. Every value records its own method in `subject_methods`, `part_no_method`, `date_method` or `name_method`. Tests are in `scripts/test_archive_ids.py` `test_gap_rules`, with right and wrong examples. A rule never mints a subject: a value unified does not have stays empty.

### Counts, before → after

Rows of `data/archive_ids/` (12,792), and the rows that are not a tier-A copy, which are the ones the sites count. Speaker 42 is Paltiel, 66 Klyne, 47 Reb Noson Gurary.

| field | all rows | not a tier-A copy | 42 | 66 | 47 |
|---|---|---|---|---|---|
| `taught_year` | 11,662 → 11,906 | 8,768 → 8,938 | 536 → 627 | 183 → 183 | 124 → 125 |
| `part_no` | 2,966 → 3,807 | 1,544 → 2,331 | 6 → 431 | 81 → 91 | 31 → 41 |
| `parsha` | 1,978 → 2,065 | 1,330 → 1,405 | 102 → 147 | 7 → 7 | 19 → 19 |
| a day in `cal` | 5,659 → 5,973 | 4,464 → 4,746 | 214 → 319 | 69 → 73 | 46 → 51 |
| any `genre` | 6,813 → 6,883 | 5,335 → 5,396 | 377 → 396 | 113 → 120 | 56 → 59 |
| `genre:maamar` | 1,743 → 1,789 | 1,244 → 1,285 | 157 → 176 | 56 → 63 | 30 → 30 |
| maamar with `piece` | 292 → 1,034 | 225 → 704 | 9 → 67 | 24 → 33 | 0 → 20 |
| maamar with `rebbe` | 908 → 1,589 | 600 → 1,131 | 48 → 154 | 42 → 63 | 28 → 29 |
| Likkutei Sichos rows with a volume (of 647) | 0 → 503 | 0 → 270 | 0 → 1 | 0 → 1 | – |
| … and the sicha's piece | 0 → 146 | 0 → 66 | – | – | – |
| Torah Or / Likkutei Torah rows with a section (of 469) | 0 → 413 | 0 → 229 | 0 → 32 | 0 → 4 | 0 → 25 |
| Tanya rows with a part (of 701; 685 before) | 574 → 661 | 389 → 431 | – | – | 3 → 22 |
| Derech Mitzvosecha rows with a mitzva (of 187) | 73 → 176 | 9 → 78 | – | 0 → 28 | – |
| `genre:story` | 356 → 385 | 301 → 327 | 24 → 24 | 0 → 0 | 8 → 11 |
| series named less their teacher (of 1,891) | 0 → 340 | | | | |

Events: 1,751 → 1,748, with `occasion_year_part_split` 17 → 71 rows, because a farbrengen's parts now carry their numbers. `occasion_upload_day` fell 334 → 248, because those rows now have a day.

### The rules

1. **Class year** (`date_method` `title_year_reupload` 161 rows, `desc_year_reupload` 83; `reupload_year`). The existing year rules read a year only within 2 years of the upload. This rule reads a year the title, else the description, states outside that window: an older class uploaded later. It must be a year later than 5752, written in digits or in Hebrew letters with a quote mark (never a bare word: 'תשעה' is also "nine"). The text must give exactly one such year, the year must not start after the upload day, and a Gregorian year standing next to it must agree. Right: 'The Baal Shem Tov … Lecture 3, Rabbi Yossi Paltiel 5772/2011' → 5772; 'History, Stories, Of Rabbi Shimon Bar Yochaii, By Rabbi Yossi Paltiel, 5766' → 5766. Wrong or doubtful: a description that states only when the story told happened. Of the brief's example, 10 Shvat 5783 already had its year (`title_hebrew_year`). Paltiel rows with no year: 200 → 109.
2. **Part numbers and evenings** (`part_no_method` `title_part_word`, 841 rows; `part_word`). The title's 'Part 2', 'Part One', 'Class Three', 'Lecture 4', '#3' or '3#', or Hebrew 'שיעור ב' (a canonical numeral, and not a date: 'שיעור ל"ג בעומר' is Lag BaOmer). It applies where 'חלק n' gives nothing, and takes the first number in the title. The event rule already splits an occasion-and-year group where a part number repeats in upload order, so the numbers split evenings. Paltiel's 10 Shvat 5785 was one event of 12 videos; it is now three: Part 1, Part 2 and '10 - 11 Shevat' (Feb 10–12); part one … Six (Feb 17–23); #1, #3, #4 (Feb 26–Mar 5). Wrong, fixed by taking the first number: 'Farbrengen 10 Shvat #4 … part 2' is part 4 (the only title in the channel whose words give two numbers).
3. **Parsha.** `title_parsha_word` (51 rows): a parsha named after 'Parshas' / 'Parsha' anywhere. `title_parsha_bare` (36 rows): in a playlist the hand map marks `title_parsha` (Parsha Insights, pn 206), a parsha name at the start of the title or after 'Torah insights' / 'on'. Both match unified's English names and aliases, and else the consonant skeleton (`en_skel`), which takes in the channel's spellings: Nitzovim, Braishis, Chayey Sara, VAYEISHEV, Bichukosai, Biha'alosecha, Titzave, Ki Sava, Shmos, Teruma. Parsha Insights: 61 → 97 of 106 with a parsha.
4. **The day** (`title_day_window`, 324 sids; `title_day_windows`). Windows of 1–4 words of the title, in English or Hebrew, that unified's classifier reads as a date or a holiday ('Chof Av', '19 Kislev', 'Chamisha Asar BiShvat', 'Purim', 'Lag B'Omer'; 'צום גדליה' → 3 Tishrei). Only for rows with no day. Text after a ד"ה is cut off first ('ד"ה יו"ט של ר"ה' is a maamar, not Rosh Hashana), and a word after 'פרשת' or a parsha's own name is skipped ('פרשת שמיני' is no Shmini Atzeres). Paltiel's Special-days playlist: 51 → 90 of 141 rows with a day; Chamisha Asar BiShvat 0 → 3 of 3. Klyne: y-8e8 Pesach Sheini, y-4aw and y-5xl 3 Tishrei. Doubtful: 'L'choved 9-10 kislev' takes 10 Kislev, and 'Rosh Chodesh Kislev' gives `cal:rosh_chodesh` (no Kislev).
   A farbrengen playlist's day now wins over a theme playlist's: y-47r (in "שיעורים מיוחדים לראש השנה" and a Chai Elul farbrengen playlist) keeps 18 Elul and drops Rosh Hashana.
5. **Likkutei Sichos** (`ls_title`, `ls_volume_sicha`). The volume, and the sicha where the title gives its number and the row one parsha. In Hebrew this is chasidut's `ls_title`, kept only with a sicha number, a second חלק, or at most 3 words between the alias and the volume. In English: 'Chelek 14', 'Vol 10', 'Celek', the typo 'check 10'; 'Sicha 1'; or the parsha followed by a number ('Va'eira 2'). The piece `piece:likkutei_sichos:0:v<vol>_<parsha>_<n>` is set only when unified has it. That leaves 357 rows with a volume and no piece: unified has only 220 sicha pieces. Doubtful: 'ליקוטי שיחות לפורים חלק ג'' is read as volume 3, though it may be the class's part 3.
6. **Maamarim.**
   - The Placer of `../../chasidut/scripts/archive_place.py` places them, on a copy of the vocabulary; a piece it would mint (`dibur_title_new`) is dropped. It sets the hemshech maamar (`hemshech`, `hemshech_maamar`), else the ד"ה words within the Torah Or / Likkutei Torah section or the Rebbe's year (`dibur_title`, `_variant`, `_speaker`, `_other_section`).
   - English titles go through `EN_DIBUR`, the Hebrew openings of 13 maamarim the channel names in English: Basi LeGani, VeAta Tetzaveh, Ki Sisa, VeKibel HaYehudim, Ani LeDodi, Kumi Ori, Zeh HaYom, Tiku BaChodesh, Nasata LiYireicha, VaAvaditem, Reishis Goyim, VeAta Yigdal, Zachor (`dibur_title_en*`, 114).
   - A Torah Or / Likkutei Torah row with a parsha gets that parsha's section (`work_parsha_section`, 327).
   - A maamar with no work gets its Rebbe by its year, up to 5752 (unified's `rebbe_of_year`; `maamar_year_rebbe`, 972).
   - The maamar words now also catch 'במאמר', 'Mamorim' and 'Bosi Legani'. Klyne's y-3s7, y-610 and y-774 are `genre:maamar`, and all 63 of his maamarim have a Rebbe; y-37l is `piece:torah_or:0:ויאבק_איש_עמו`.
   - Wrong: 'מאמר לשבת זכור ד״ה זכור פר"ת' gets `rebbe:rayatz` by year, though the Rebbe Rashab said it in Adar 5680, before his passing in Nissan. 'מאמר לפסח ד"ה קחו מאתכם' is placed on Torah Or's piece; check it.
   - 581 canonical maamar rows still have no piece: Paltiel 109, 85: 95, 10007: 71, 82: 58.
7. **Tanya** (`title_work_alias`, `work_alias`). 'ספר של בינונים' (the Tanya's own name for Likkutei Amarim) and the spelling 'לקוטי אומרים' are Likkutei Amarim. The title is reread with the work's own name, which gives the chapter. This applies to a row with no work or with only Tanya. y-1ve → chapter 7, y-1x5 → chapter 15, and Reb Noson's 'ספר התניא' playlist all have chapters. 40 Tanya rows still have no part: 'פל"א' and talks about the Tanya.
8. **Genre** (`title_genre_word`). 'זכרונות' / 'memories' / 'reminiscences' are `genre:story` (`archive_rules.memory_words`; y-1ic, c-b6g), except Rosh Hashana's 'מלכיות זכרונות שופרות' (3 chasidut rows were wrong in a first run). Paltiel rows with no genre: 359 → 340 of 736. The rest name no genre a word can tell.
   A **chazara** (owner, 2026-12-23) is neither a farbrengen nor a sicha: 11 videos carry `genre:chazara`. Six are by audio (`yoelchazara_match`, from `../yoelchazara/data/other_matches.json`): 8164, 8173, 8407, 8766, 8798, 10923. Five are by title (`title_chazara`, `ingest_rules.chazara_title`): 7565, 8152, 8377, 10706 (R' Y. Y. Jacobson) and 11020 (R' Yakov Moshe Wallberg). Titles that only mention the word stay as they were: 5742 (a review of a Tanya chapter), 7432 and 10953 (interviews), 9969 (a long farbrengen that holds a stretch of one).
9. **chasidut** (in `../../chasidut/scripts/archive_ids.py`, documented in `../../chasidut/data/README.md`):
   - 61 speaker-less rows get the one speaker an English name in their title names (`speaker_method` `text_name_en`, the channel's name rule). Among them are Klyne's c-b7b, c-b8n, c-b8u, c-b8w and c-b9e ('Rabbi Yosef klyan'). A title that also has a Hebrew name, or two people, is left.
   - 'שיעור ב<topic>' gives the topic (`title_topic_class_on`, `archive_rules.class_on_topics`): c-9jt, c-9km, c-9p9 and c-9td are `topic:yud_gimmel_ikkarim` (27 rows over both sources would match: 11 yud_gimmel_ikkarim, 7 halacha, 6 geula_moshiach, 3 achdus_hashem).
10. **Series names** (`name_method` `playlist_title_less_speaker`, 340; `name_less_speaker`). The playlist title less a run of words that name the series' own teacher (the name rule finds only that teacher, plus titles and honorifics), or a title plus that teacher's surname ('הרב פרקש', 'Rabbi Jacobson'). The cut takes the separator before the name with it, and keeps a year. A title that would still name another teacher keeps its whole name ('היום יום - הרב לייבל אלטיין - הרב יעקב פרץ בלומינג'). `playlist_title` keeps the playlist's own title.
11. **Derech Mitzvosecha** (`title_mitzva`, `mitzva_of_title` in `../../chasidut/scripts/archive_rules.py`, the same for every source since 2026-12-30). The words after 'מצות' / 'מצוות', matched by unified's label skeleton to one mitzva section: 'מצות אחדות ה'' → `sec:derech_mitzvosecha:אחדות_השם`. Else a name from unified's `works.json` `title_sections`. 'שביעית - שמיטה' and 'הלל' read maamarim at the end of the sefer, which have sections since 2026-12-30 (`data/overrides/pieces.json`).
12. **unified.** `../../unified/scripts/sections.py` labelled the 7 Torah Or / Likkutei Torah sefer sections 'Sefer Sefer Vayikra'; they are now 'Sefer Vayikra'. `cal:sefiras_haomer` and `cal:bein_hametzarim` have no month on purpose: each spans months, and a subject has one parent (`../../unified/data/README.md`).

### Left for the owner

- **Days a rule cannot give.** 51 of Paltiel's 141 Special-days rows are about a person or a theme and state no day ('Stories Of The Holy Ruzhiner', 'Biography & history Of the Rebbe MaHaRaSh': y-4ev, y-4br, y-4d5, y-4gk, y-4xu, y-4yk, y-4yl, y-3g5 …). A hand map by video, or the yahrtzeit days in the calendar vocabulary, would place them.
- **Occasions the vocabulary lacks.** Klyne's y-1je (a farbrengen 'לאור המצב', 5780) has no occasion. y-2zr, c-ab1 and c-ab6 are 'ויעקב הלך לדרכו', the farbrengen after Tishrei, which has no calendar subject. c-ab1 and c-ab6 (parts א and ב, 5780) stay two events, split by upload day.
- **Is it one evening?** 10 Shvat 5785: Part 1–2 (3.8 h) and part one–Six (3.6 h) may be one evening uploaded twice. That is for the pairing rule.
- **Story or not.** c-ans, c-aqe and y-1n4 ('the answer I got from the Rebbe on Lag BaOmer') are personal accounts; no word says story.
- **Two speakers.** chasidut 14068 'Farbrengen 3 Tammuz with R Aron David Gancz Moshe Gourarie' is credited to Moshe Gourarie only (Gancz is no archive speaker).
- **Parsha Insights rows naming no parsha** (9): y-4ii (Yitzchok … in the field: Chayei Sarah), y-4rz (Levi: Vayetzei), y-4uw (Yisaschar), y-4xg, y-56a (Likkutei Sichos vol. 16, Para Aduma: Chukas), y-5b4 (Shmos 1:16–22), y-5il ('Bamibar', a spelling the skeleton misses), y-5qx (Shabbos Chazon: Devarim), y-6zd (the Mishkan's vessels).
- **Doubtful values to check:** volume 3 for 'ליקוטי שיחות לפורים חלק ג''; `rebbe:rayatz` for Zachor פר"ת; Torah Or for 'מאמר לפסח ד"ה קחו מאתכם'.
- **Mini-site follow-up (not data):** Klyne's home page now weighs 2,414 against the R1 line of 2,400 (`npm run check:consumable`). Its year calendar gained a 3 Tishrei row (the Tzom Gedalia farbrengens).

## Data gaps of the mini-site replan (2026-12-22)

The replan of the pinned sites ([../../sites/docs/minisites/ytchassidus-default.md](../../sites/docs/minisites/ytchassidus-default.md) "Replan of the pinned sites", G1–G8) listed what these rows still lacked. Rules: `scripts/ingest_rules.py`, applied in `scripts/archive_ids.py` (`fill_gaps`, `courses_of`, `event_parts`); tests: `test_replan_gaps`, `test_title_speakers`. Not done: G5 (maamar pieces) and G7 (persons in stories), where no clean rule was found.

### Counts, before → after

"Canonical" is a row the sites count as a recording: not a tier-A copy, or the longer version that is its cluster's main row. 9,478 → 9,454 rows (24 more videos turned out to be copies), 7,421.5 → 7,381.6 h.

| Gap | All rows (12,792) | Canonical rows |
|---|---|---|
| G1 rows with a `course` | 0 → 5,145 | 0 → 3,425 (4,487 h) |
| G2 Sefer HaMaamarim rows with no section | 52 of 132 → 3 of 111 | 35 of 89 → 2 of 80 |
| G2 Hemshech Samach-Vav or Ayin-Beis maamarim filed under Sefer HaMaamarim | 21 → 0 | 9 → 0 |
| G2 the Rebbe's Hadranim with no `work:hadranim` | 50 → 0 | 33 → 0 |
| G2 Igeres HaKodesh classes filed under Likkutei Amarim | 24 → 0 | 24 → 0 |
| G2 Likkutei Sichos rows with no volume | 144 → 134 | 74 → 64 |
| G3 rows of the 20 weekly-parsha playlists with no parsha | 605 of 1,619 → 456 | 500 of 1,251 → 365 |
| G3 … of the 13 playlists of one class a week (nearest to the replan's 328 of 1,065) | | 313 of 1,035 → 227 |
| G4 rows with no speaker | 1,086 (1,290 h) → 626 (839 h) | 686 (864 h) → 538 (711 h) |
| G8 Hayom Yom rows with an unclear (tier B) match | 279 → 0 | 279 → 0 |

### The rules

1. **Course** (`course`, `course_key`, `course_method`, `course_join`, `course_name`; `ingest_rules.course_key`). chasidut's own rule comes first, by the same function (`archive_ids.course_key_of`, over unified `courses.py`'s keys), so a row joins the speaker's HM, otzer or chasidut.net course of the same key: 1,026 rows join one unified already has.

   | `course_method` | Key | Rows | What it is |
   |---|---|---:|---|
   | `pass` | `pass:<pass_key>` | 203 | one pass through a sefer (chasidut's `pass_course`) |
   | `piece` | `p:` | 1,171 | a maamar or sicha |
   | `section` | `c:` | 171 | a mitzva of Derech Mitzvosecha |
   | `event` | `e:` | 1,874 | a farbrengen |
   | `work_year` | `w:<work>:<year>` | 131 | a sefer in one year (a kuntres, a hadran, a year of a hemshech) |
   | `series_section` | `c:` | 17 | the playlist is on one section ('Kapital 122'; `Series.shape` `section`) |
   | `series_work` | `w:<work>:` | 645 | the playlist is a course (`shape` `course`: a teacher on a sefer); unified's key for a speaker's undated classes of it |
   | `stem` | `t:<title before the part>` | 933 | two or more part numbers of one title ('Bitachon & Emunah - Part 19'); a part number that comes again more than 120 days later starts the next run (`\|2`) |

   The last three are the channel's: it has no HM classes, but it has playlists and part numbers. In a sefer of separate sichos or maamarim (Likkutei Sichos, Torah Or, Likkutei Torah …) the numbered run comes first, and a loose class is in a course only when the playlist is the teacher's own, because the channel's general 'לקוטי שיחות' playlist holds every teacher's. A daily Hayom Yom class is in no course. By speaker (canonical rows with a course): Kaplan 128 of 153, Farkash 244 of 650, Wechter 238 of 573, Altein 44 of 894 (850 of his are Hayom Yom and clips), Gopin 67 of 103. Right: y-5fl (הדרן תשל"ה) joins HM's course of R' Shlomo Kaplan's Hadranim; y-63k … y-6ia are his Samach-Vav of 5666. Doubtful: y-6ad 'Zichronos of Bosi Legani 5724' (memories) is in his course on the maamar. Left empty: 13 of Kaplan's classes on a sefer, each a single class on a parsha.
2. **The sefer.**
   - `title_work_over_playlist` (26): the title names another part of the same sefer than its playlist ('אגרת הקודש סימן י"ג' in the playlist 'לקוטי אמרים תניא': R' Deitsch, 24), or opens with ספר השיחות in a Likkutei Sichos playlist (2). The title wins. Any other pair keeps the playlist's and stays in review (`title_work_differs`).
   - `hemshech_work` (21): a Sefer HaMaamarim row whose ד"ה is a maamar of a hemshech in that year (unified's `hemshechim.json`) is the hemshech's. All 16 of R' Shlomo Kaplan's החודש, ויולך and זאת חוקת 5666 (9 of them canonical) are Hemshech Samach-Vav, and R' Zarchi's ובראשי חדשיכם 5672 is Ayin-Beis.
   - `title_sefer_year` (14) and `sefer_year_section` (28): the year right after 'ספר המאמרים' or 'המשך' (R' Farkash's 5659, R' Gopin's 5670), and the section of the sefer of that year. Left: two rows of 5696, a year unified has no section for.
   - `title_hadran` (50): 'הדרן על הרמב"ם' / 'על הש"ס' with the hadran's year, or 'Hadran by the … Rebbe'. It replaces `work:rambam`. Left: R' Jacobson's own hadranim on tractates (4 titles that do not say whose).
   - Likkutei Sichos: a 'חלק n' right before 'שיעור m' is the volume, a second 'חלק' is read where only the playlist names the sefer (`ls_title`), and the playlist's own volume (`ls_playlist`, 4). 8 of the 64 left name **volume 22**, which unified has no section for (it lacks 22, 35 and 38). Most of the rest name no volume.
3. **Parsha** (`title_parsha_word` 51 → 128, `title_parsha_bare` 36 → 144; `he_parsha`, `bare_parsha`). After 'פרשת' in any form ('לפרשת', 'ש"פ', 'שבת בראשית') anywhere in a title, which unified's classifier reads only in its own forms. In the 20 weekly-parsha playlists (`title_parsha` in `archive_map.json`; it was one) also a parsha's name standing alone, in English ('Thought for the Week Tzav') or Hebrew ('ד"ה ויהיו חיי שרה'), unless it is also a common word (צו, שלח, ראה, וילך …). y-3co is Va'era. **Tried and dropped:** the parsha of the week the video was uploaded. Against 1,014 rows whose title names the parsha it is right 95% of the time for R' Farkash and 63–89% for the other large playlists, because many are uploaded the week after. Of the 227 left, 122 name a day (Purim, 3 Tammuz), and the rest a theme with no parsha.
4. **Speaker** (`unified_speaker_method` `name_rule`, 460 rows, 451 h; canonical 143, 139 h; `TitleSpeakers`). For a video `rules.py` leaves with nobody: a known speaker's name in another spelling, in Hebrew by chasidut's matcher and in English by sound ('Nussen Gurary', 'Shmuel Shorr'), in the title or, when the title names nobody, the description (341 rows: R' Shlomo Kaplan's Torah Or of 5775–5777 names him only there). Every name counts, known or not, so an evening of two speakers has none. The one the title is about ('השלושים של הרב יואל כהן') is left out. A bare surname is matched only as the channel uses it (`title_surname_channel`, 21, 14 h): 'הרב פרקש' stands alone in 136 videos of R' Asher Farkash's own playlists and in nobody else's, although the archive has two more Farkashes. No speaker was created.
5. **Hayom Yom copies** (`hayom_yom_apart`; review kind `probable_cleared`, 279). Checked: none of the 279 unclear matches is to a Hayom Yom class of the same day (271 are to a class of something else, 8 to another day's Hayom Yom), so each is cleared. A same-day or undated Hayom Yom match would stay.
6. **Double listings.** Every speaker, day and class year two sources both have (`event_day` in `event_parts.to_settle`) was compared by audio, never decided from its date: [../../unified/docs/pairing.md](../../unified/docs/pairing.md) "event_day and the longer version". 68 videos (140.0 h) are now `event_audio`, 2 (3.9 h) `event_audio_longer`.

### Spot checks

| Rule | Checked | Wrong |
|---|---|---|
| course (not events) | 86 random canonical rows against their titles | 0 wrong, 1 doubtful (y-6ad) |
| sefer and section | all 139 changed rows | 0; y-4em is the end of siman 25 and the start of 26 and has only 25 |
| parsha | all 183 filled in the first run | 2 wrong (צו and וילך read as words), both fixed; the double parshiyos of 'Chukas Balak' get only the first |
| speaker, by title | all 104 canonical rows | 0 wrong; doubtful: y-4bi and y-5nv 'אברהם יצחק שמטוב' as Rabbi Avrohom Shemtov (the only Shemtov in the archive) |
| speaker, against the recording a video is an audio copy of | 305 rows where that recording has a speaker | 1 differs (y-e6: its description says R' Mendel Wechter, chasidut.net credits R' Deitsch; in review `same_speaker_differs`) |
| Hayom Yom copies | all 279 by rule, 40 by title | 0 |

### Names that are not archive speakers

Every name is a row of `data/archive_review/` (kind `speaker_name_unmatched`, 376 rows with the copies; `speaker_name_ambiguous`, 25). Canonical rows, largest first:

- **One name, two men:** אפרים פיקארסקי / Ephraim Piekarski, 25 videos, 46.4 h. **Answered (owner, 2026-12-22):** the younger, of Morristown (70). See "Second round" 1.
- **Several videos:** שלמה סגל 8 (6.3 h), מנחם ברוד 3 (4.6 h), ישראל אלפנביין 2 (4.6 h), מענדל שארף 2 (3.8 h), שלמה משה עמאר 3 (3.3 h), יוסף גערליצקי 2 (3.0 h) and perhaps יוסף (שמואל) גרליצקי 2 (4.3 h), Tuvia Kasimov 2 (2.3 h), נפתלי לוונטל 2 (2.3 h), ברוך בועז יורקוביץ 2 (2.2 h).
- **One video of 3 hours or more:** יהושע רבינוביץ 6.4 h, Mendy Shopiro 4.9 h, ישראל סגל 4.7 h, פנחס וישצקי 4.3 h (and 2.8 h as פינחס), שלום בער כהן 4.1 h, שלמה טייכטל 4.1 h (and ישכר שלמה טייכטל 3.0 h), מנחם מענדל זילברשטרום 4.0 h, יהונתן רייניץ 3.9 h, יוסף יצחק כץ 3.9 h, יצחק אקסלרוד 3.7 h, שמואל ליפשיץ 3.5 h, זושא גורליק 3.4 h, מרדכי קליין 3.4 h, יוסף יצחק בוקיעט 3.3 h, משה זלמן סלבטיצקי 3.3 h, שמחה יצחק זאיאנץ 3.3 h, מנחם מענדל איידלמאן 3.1 h, מנחם מענדל גורביץ 3.1 h, מרדכי שיין 3.0 h.
- **Still with nobody:** 538 rows (711 h): a name no speaker has 276, two or more speakers 126, no name at all 53, a panel 29, a name three speakers have 25, a surname alone 19, only the person the title is about 5, a teacher held for review 5.

### Left

- **Unified has no section for Likkutei Sichos volumes 22, 35 and 38** nor for Sefer HaMaamarim 5696; adding them there places 10 rows here with no other change.
- **G5 and G7** as before.

## Second round (2026-12-22)

The replanned sites were rebuilt on the fields above and listed what was still wrong ([../../sites/docs/minisites/ytchassidus-default.md](../../sites/docs/minisites/ytchassidus-default.md), G9–G24); the owner named the two Rabbis Ephraim Piekarski and one playlist's wrong teacher.

### Counts, before → after

Canonical rows: 9,454 → 9,315 (7,381.6 → 7,251.1 h); the archive's headline 31,459.4 → 31,303.5 h, with otzer's copies of R' Piekarski. 92 more videos turned out to be copies of another source and 47 second uploads of the channel's own classes.

| Gap | Before → after (rows, all 12,792) |
|---|---|
| G17 classes paired with a recording in their course (`class_audio`) | 0 → 88 (88.9 h): HM 79, chasidut.net 7, otzer 2 |
| G24 second uploads of one class (`reupload`) | 0 → 47 (29.6 h) |
| G18 Likkutei Sichos rows whose `part_no` is the volume | 166 → 2 (two that say the number twice) |
| G19 hemshech rows with a hemshech place (`hemshech_maamarim/`) | 0 → 77 of 77; 70 name the maamar, 7 say only "maamar 1" of 5666 |
| G20 R' Kaplan's 16 classes of 5666 | one course → three: החודש הזה לכם 6, ויולך 9, זאת חוקת 1 |
| G21 maamar rows with no `piece` | 752 → 641 of 1,789; rows in a `stem` course 933 → 896 |
| G10 Hayom Yom rows with no day | 13 → 5, whose titles name none (a preface, two misprints) |
| G12 Hilchos Beis HaBechira (playlists 216, 9) with a work and section | 0 → 40 |
| G13, and two playlists like it: maamarim of Adar 5680 | the Rebbe Rayatz → the Rebbe Rashab, with the work: 13, and 4 on chasidut.net |
| G14 class maamarim filed under the playlist's year, not their title's | 23 → 0 |
| G23 farbrengen courses named only by a year (with chasidut.net's) | 186 → 0 ('התוועדות תשסט') |
| rows with no speaker | 621 → 593 (canonical 538 → 514, 710.5 → 665.8 h); 19 more had a wrong one |

### The rules

1. **Speakers**: the owner's decisions, the playlist rule that lets silence count, the description before the playlist: [speakers.md](speakers.md) "Playlists" and rule 5–7. 25 videos to R' Ephraim Piekarski of Morristown, 13 out of Reb Yoel Kahn's list. The audio agrees: of those 13, 10 are now copies of recordings that HM or chasidut.net credits to the same teacher.
2. **Copies** (`class_pairs`, `event_parts`): only by audio; what is compared, the elastic reading for copies HM plays faster, and the verdicts: [../../unified/docs/pairing.md](../../unified/docs/pairing.md) "class_audio" and "The elastic reading".
3. **Hemshech** (`hemshech_place`): unified's own placing rule on the title, or on it from its ד"ה on. A table of its own, `data/hemshech_maamarim/`, as unified has one. Left: 'מאמר א'' of 5666 (7 rows of R' M.E. Gourarie): the title gives a number, not a name.
4. **The title's year over the playlist's** (`title_year_over_playlist`, 23): the channel files a class on Basi Legani 5710 in the playlist of the maamar the Rebbe said on it that year. y-4yh ('Basi Legani 5710 Chapter Thirteen' in the playlist of 5723) is on the Rebbe Rayatz's maamar. Only for maamarim, and only a year the title's own words give.
5. **The maamar by its opening words** (`dibur_words_year`, 75; `maamar_by_words`): a title with no ד"ה ('מאמר באתי לגני תשכ"ב') or with more words before the opening ('ד"ה וידבר וגו' זאת חוקת התורה תשכ"ט'), when exactly one maamar of the row's own year opens with those words. All were read: 74 right; doubtful y-6dz ('באתי לגני תש"י - תשכ"ד', an overview of both, has the first). Still split between a numbered run and a maamar: Reb Yoel Kahn's גדול יהיה 5722 (6 and 5) and אני לדודי (2 and 2), R' Wechter's ארבעה ראשי שנים (10 and 8), R' M.E. Gourarie's מים רבים (2 and 1).
6. **The part of a Likkutei Sichos class** (`ls_part`): not the volume. 'חלק א - לקוטי שיחות פרשת וישלח חלק ל' is part 1 of volume 30.
7. **Small ones**: 'יו"ד שבט' and 'איייר' are read as days; 'בחיי היום יום' (daily life) is not the sefer Hayom Yom (4 rows, among them y-wv); the playlists of G12 and G13 are in `archive_map.json`. The maamarim of Adar 5680 are the Rebbe Rashab's: he passed away on 2 Nisan of that year, and the rule by year gives the whole of 5680 to the Rebbe Rayatz.

### Spot checks

| Rule | Checked | Wrong |
|---|---|---|
| Speaker, every row that changed or was filled | all 51 | 0 |
| `class_audio` | the 9 in parts or by the elastic reading, and 28 random, against both titles | 0 |
| `reupload` | all 47, against both titles | 0 |
| `dibur_words_year` | all 75 | 0 wrong, 1 doubtful |
| `title_year_over_playlist` | all 23 | 0 |
| hemshech | all 77 by title | 0 |
| `ls_part` | the 2 that keep the number and 30 random of the others | 0 |

### Left

- **G9** is in unified now (`recordings.hm_event.adar`: 29 rows for a regular year, 29 for Adar II). **G11** (memories), **G22** (chasidut.net classes on a sefer with no course: single classes, not a run) and **G15** (two farbrengens with no language) have no clean rule here. G5's and G7's remainder as before.
- `class_audio_open` in review: a pair that shares part of its audio.

## Owner decisions

1. **The 78 new teachers** (2,139 videos, 1,331 h). **Answered (owner, 2026-12-21): "add them as archive speakers, along with Baras."** Done in unified (`unified/scripts/source_speakers.py`, [../../unified/docs/speakers.md](../../unified/docs/speakers.md) "Source teachers"): 68 are speakers of their own (ids 10,000 + `new_speaker`, `method` `source_teacher`), 8 were the same person as an existing speaker and are merged into it (Goldberg 120, Weiss 1557, Gurevitch 127, Ginsberg 118, Dmichovsky 1552, Pevzner 55, Landau 142, Nemenov 151), and 2 are held for the owner (32 יוסף יצחק גולדברג, maybe 120; 72 יהודה לייב שפירא, maybe 12). Rabbi Baras is unified speaker 9001 too, and video.chasidut.net's 23 unmatched teacher names went through the same rule (18 new speakers, 5 held). `archive_ids.py` points the videos at them (`unified_speaker_method`).
2. **Mini-sites:** add `ytchassidus` to `DEFAULT_SOURCES` (`sites/minisites/build/select.ts`)? **Answered** (owner, 2026-12-21): "Yes, add it as another default source." Done: 16 sites took the channel's rows, and kol-rabbeinu and niggunim select none of them. 14 leave it out, each with a `sources_note`: nine grow too much and need a replan first, gopin lacks a field (language), series has its course model, and baras, gurari and jacobson name their own sources. The per-site table and the data gaps it exposed are in [sites/docs/minisites/ytchassidus-default.md](../../sites/docs/minisites/ytchassidus-default.md).
3. **Six speakers newly over 250 h** (above): do any of them get a mini-site? **Answered** (owner, 2026-12-21): Paltiel, Klyne and Noson Gurary get their own (`paltiel`, `klyne`, `reb-noson`, built); the line is now 300 h, so Charitonov, Slavaticki and Sofer are not considered ([speaker-review](../../sites/docs/minisites/speaker-review.md)).
4. **The R2 layout:** **Answered** (owner, 2026-12-23): "make it a move". The mp3s are in readable folders under `ytchassidus/audio/`; the staging addresses are gone. [r2-layout.md](r2-layout.md).
5. **Tier B:** should a `probable_same` with a score near 0.7 be promoted without listening? Spot check sent to the owner 2026-12-21: only one of the 406 unclear pairs scores near 0.7 (n 350, the three windows agree); most are short Hayom Yom clips matching on the voice. The owner also ruled (INGESTING.md §2): parts of one evening in one source are the whole in another when speaker, event, title and summed length agree.

## Dubbed tracks

YouTube adds machine-dubbed audio to some videos. Such a video has no plain format `250` but one per language (`250-4`, `250-10` …), and asked for "the best audio" yt-dlp can hand over any of them.

**The rule** (owner, 2026-12-30): only the original track goes into the archive. If it can't be told which track that is, the video is flagged and nothing is taken. The rule lives in `scripts/yt_track.py`, and every script that downloads YouTube audio has to use it (`audio_pass.py` for every channel, `yoelchazara/scripts/fetch.py`):

- it asks for the track YouTube marks original first, then for the usual formats of a video that has one track;
- after the download it reads the video's list of tracks. The file is kept if its track is marked original, or if the video has tracks in one language only and nothing names it a dub. Otherwise the file is deleted and the video is `failed` with the reason `no original track: …`; `audio_pass.py` lists those at the end of a run, and tries them again on the next one;
- `yt_format` in `data/audio_pass/` ends in ` original` where YouTube marked the track.

`scripts/test_yt_track.py` (in the sites workflow) tests the rule, and fails if a row of any channel's `audio_pass` names one of several tracks without that mark, or if a script calls yt-dlp for audio without the rule. What it can't see: a video whose other tracks yt-dlp did not list and whose only listed track carries no name.

**Found so far.** All of them were taken before the rule:

- @chassidus, six: 11359, 11366, 11367, 11369, 11370, 11371. All have the original track since 2026-12-30.
- @rabbidalfin2301, sixteen, found 2026-12-30: n 2226–2232, 2236, 2237, 2239–2241, 2243, 2244, 2246, 2247. All have the original track since the same day. The language detector heard Indonesian in fifteen and Japanese in one (2228), at 0.98 or more in every window. Their languages had come from that audio (three said `he`); they are `en` now, by the teacher, the titles and YouTube's own tag of the original track, until a transcript says more.

The same detector finds no other: of all recordings it heard, the only others with one foreign language in every window are nigunim and two Yiddish classes.

**To replace one**, on a home connection:

`yt-dlp -f "ba[format_note*=original][abr<=100]/ba[format_note*=original]" -o "%(id)s.%(ext)s" "https://www.youtube.com/watch?v=<id>"`

It fails where no track is marked original; don't add a fallback, look at `yt-dlp -F` and ask. Then `python ytchassidus/scripts/replace_audio.py --lang eng --backup DIR --apply N=FILE`, with the language the class is taught in, and `--project NAME` for another channel (which also compares the new audio with the archive).
