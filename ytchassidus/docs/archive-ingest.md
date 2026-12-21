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
- **One evening in parts and whole (2026-12-21):** a farbrengen whose videos and the counted rows of HM, otzer or chasidut.net of one speaker, day and class year add up to the same length within 5% is the same recording (owner, 2026-12-21; unified `pairing.event_pairs`, applied by `archive_ids.event_parts`; [../../unified/docs/pairing.md](../../unified/docs/pairing.md) "event_parts"). Each video becomes a tier-A copy of the part it overlaps most (`same_as_method` `event_parts`, every part in the new column `same_as_ids`): 31 videos, 27 evenings (HM 14, chasidut.net 13), 70.8 h. A pair the audio pass found different blocks its group; a video that fits evenings in two sources is left (`event_parts_ambiguous`, 1: y-3xb, Reb Yoel Kahn's Lag BaOmer 5773). The counts in the table above are from before this rule.

## The fields

| Field | Source | Method values (counts of 12,792) |
|---|---|---|
| speaker | items `unified_speaker_id` (the title rule, else the playlist's teacher; [speakers.md](speakers.md)); for a video whose teacher is one of the channel's 78 new teachers, that teacher's unified speaker (since 2026-12-21, decision 1 below) | `speaker_method` (how the teacher was found): `title_rule` 11,351 (`text_name` in the sites), `playlist` 323 (`source`), none 1,118. `unified_speaker_method` (how the id was reached): `items` 9,540; `source_teacher` 2,060 (the new teacher's own unified row, ids 10001–10078); `source_teacher_merged` 74 (unified matched the teacher to an existing speaker); none 1,118, of which 5 name a teacher held for review and keep only the name (`speaker_name`, method `new_speaker_title_rule` / `new_speaker_playlist`) |
| subjects (rebbe, work, section, parsha, cal, year, genre, topics, persons, piece) | every playlist of the video: by `archive_map.json` (`playlist_map`), else by rule from the playlist title (`playlist_rule`); then Hayom Yom days from the title (`title_day`), the title classifier for facets still empty (`title_classifier`), a genre word (`title_genre_word`), parents (`subject_parent`, `work_parent`, `work_rebbe`, `work_genre`) and a farbrengen's year (`farbrengen_class_year`) | `subject_methods` per sid. Per video, `subject_method`: `playlist_rule` 7,495, `playlist_map` 1,480, `title_classifier` 2,160, `title_genre_word` 175, none 1,482. Playlists: 72 by the map, 384 by rule, 68 with none |
| series | the video's playlist (the teacher's own playlist, else the smallest) and its speaker, in playlist order; a series of more than 400 splits by upload year | `series_method` `playlist_title` / `playlist_title_upload_year`; 1,869 series, 11,153 rows in one, largest 366. `shape` from the map or `ingest_rules.shape_rule` |
| part order | `series_pos` = position in the playlist; `part_no` = the last "חלק n" of the title | `title_chelek` 2,966 |
| class date (kept apart from the upload date) | chasidut's rules: a Gregorian date in the description (only when the upload day is exact), a Hebrew date or a year after 5752 in the title or description, שנת, a farbrengen's short year, else the playlist's class year | `title_hebrew_year` 10,208, `title_shnas_year` 813, `desc_hebrew_year` 56, `title_hebrew_date` 43, `title_bare_year` 11, others 10, none 1,651. Every row has `date_ceiling` = the upload day (`youtube_upload_day` 10,370) or the first listing capture that showed it (`listing_capture_day` 2,422) |
| spoken language | a language word in the text; the playlist's language (map or word); YouTube's language label, in two narrow cases only; the archive or chasidut copy's language; the speaker's; the series' | `chasidut_match` 2,174, `youtube_de_nl` 1,785, `speaker_majority` 1,765, `series_majority` 1,325, `text_language_word` 737, `playlist_map` 620, `youtube_en_latin_title` 596, `archive_match` 168, none 3,622. Result: yi 5,519, en 1,949, he 1,702 |
| audio | `audio_pass` `r2_key` under `https://chassidus.torahlearningtools.com/` (uploaded rows only) | `r2_staging`; `audio_status` ok 10,095, copy 2,692, none 5 |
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

## Owner decisions

1. **The 78 new teachers** (2,139 videos, 1,331 h). **Answered (owner, 2026-12-21): "add them as archive speakers, along with Baras."** Done in unified (`unified/scripts/source_speakers.py`, [../../unified/docs/speakers.md](../../unified/docs/speakers.md) "Source teachers"): 68 are speakers of their own (ids 10,000 + `new_speaker`, `method` `source_teacher`), 8 were the same person as an existing speaker and are merged into it (Goldberg 120, Weiss 1557, Gurevitch 127, Ginsberg 118, Dmichovsky 1552, Pevzner 55, Landau 142, Nemenov 151), and 2 are held for the owner (32 יוסף יצחק גולדברג, maybe 120; 72 יהודה לייב שפירא, maybe 12). Rabbi Baras is unified speaker 9001 too, and video.chasidut.net's 23 unmatched teacher names went through the same rule (18 new speakers, 5 held). `archive_ids.py` points the videos at them (`unified_speaker_method`).
2. **Mini-sites:** add `ytchassidus` to `DEFAULT_SOURCES` (`sites/minisites/build/select.ts`)? **Answered** (owner, 2026-12-21): "Yes, add it as another default source." Done: 16 sites took the channel's rows, and kol-rabbeinu and niggunim select none of them. 14 leave it out, each with a `sources_note`: nine grow too much and need a replan first, gopin lacks a field (language), series has its course model, and baras, gurari and jacobson name their own sources. The per-site table and the data gaps it exposed are in [sites/docs/minisites/ytchassidus-default.md](../../sites/docs/minisites/ytchassidus-default.md).
3. **Six speakers newly over 250 h** (above): do any of them get a mini-site? **Answered** (owner, 2026-12-21): Paltiel, Klyne and Noson Gurary get their own (`paltiel`, `klyne`, `reb-noson`, built); the line is now 300 h, so Charitonov, Slavaticki and Sofer are not considered ([speaker-review](../../sites/docs/minisites/speaker-review.md)).
4. **The R2 layout:** the audio plays from `ytchassidus/staging/<video_id>.mp3`. A readable layout (INGESTING.md §4) means moving the copies and changing `audio_url`. The `audio_url_method` `r2_staging` marks what has to move.
5. **Tier B:** should a `probable_same` with a score near 0.7 be promoted without listening? Spot check sent to the owner 2026-12-21: only one of the 406 unclear pairs scores near 0.7 (n 350, the three windows agree); most are short Hayom Yom clips matching on the voice. The owner also ruled (INGESTING.md §2): parts of one evening in one source are the whole in another when speaker, event, title and summed length agree.
