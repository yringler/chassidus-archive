# unified — one view of otzer and chassidus.com (Heichal Menachem)

This project joins the two archive catalogs in this repo, [otzer/](../otzer/README.md) (otzerhachassidus.com) and [chassidus/](../chassidus/README.md) (chassidus.com, "HM"), into one view: unified speakers, subjects, series and recordings; cross-site and within-site duplicate matches; misattribution flags; a review queue with hand-editable overrides; and a ranked list of recordings where a transcript would most improve the taxonomy. It reads only the committed `data/` of those two projects. Nothing is fetched and no model is called.

**Start here.** Look up your question in this table and open the file it points to. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| The headline numbers and what the view covers | [docs/overview.md](docs/overview.md) |
| What was found (Yoel Kahn Tanya series, the 3 s offset, duplication, ID3 credits) | [docs/findings.md](docs/findings.md) |
| The rules, thresholds, measured counts, fixes after the independent check and sample results | [docs/method.md](docs/method.md) |
| How to decide a review row and which override file to edit | [docs/review-guide.md](docs/review-guide.md) |
| Whose sefer: Sefer HaMaamarim, Sefer HaSichos and the kuntresim, one work for each Rebbe | [docs/authors.md](docs/authors.md) |
| Maamarim (pieces): which recordings study which maamar, one piece per maamar across both sites, what is left null; Sefer HaMaamarim year sections (d1-8); the owner's deferred to-dos | [docs/maamarim.md](docs/maamarim.md) |
| The external maamar lists (chabad.org, chabadlibrary, the hebrewbooks מפתח) linked to the pieces: methods, counts, the transliteration rule, right and doubtful matches | [docs/external-sources.md](docs/external-sources.md) |
| Speaker records: English names (`name_en_method`, from the otzer files' ID3 tags), the Reb Chaim Wolosow merge (217/218), the audit of duplicate and missing names, why there is no biography (data-gaps gap 18); source teachers: Rabbi Baras and the teachers the @chassidus channel and video.chasidut.net name, as speakers (2026-12-21); HM file names that name another speaker, the attribution decisions on them and the flag matcher's file-name name table (2026-12-18) | [docs/speakers.md](docs/speakers.md) |
| The spoken language of each recording (`spoken_lang_method`): what otzer's language terms and HM's libraries say, counts, what is left null (data-gaps gap 14) | [docs/spoken-lang.md](docs/spoken-lang.md) |
| Which recordings to transcribe first, and why | [docs/transcript-priority.md](docs/transcript-priority.md) |
| Which speech models to transcribe with (ivrit.ai Hebrew and Yiddish Whisper, stock turbo for English), spoken-language ID for Hebrew vs Yiddish, throughput on Kaggle's free GPUs, the pass plan, what transcripts can and can't settle (research, 2026-12-21) | [docs/transcripts-models.md](docs/transcripts-models.md) |
| How fast this machine transcribes (CPU and GT 1030, about 8.9× real time together on Hebrew), which language detector is right on known clips (stock large-v3), and the whole archive's time and cost here against Kaggle and rented GPUs (2026-12-21) | [docs/transcripts-local-benchmark.md](docs/transcripts-local-benchmark.md) |
| Where each series starts and ends in its work, and the one rank of all series (`series_ord`): the rule, counts, Reb Yoel Kahn's Likkutei Amarim series (pipeline d1-9) | [docs/series-order.md](docs/series-order.md) |
| Which section a recording is on (range folders narrowed by the title, Kuntres uMaayan's maamar before its perek (2026-12-18), hemshech maamarim, Kuntres Acharon simanim, Or HaTorah parts, Pirkei Avos mishnayos from HM file names and titles), section and piece labels, levels and sibling order, the Likkutei Sichos sicha as a piece, and maamar pieces fixed: rules, counts before and after, right and wrong examples (team 5) | [docs/sections.md](docs/sections.md) |
| Which Tanya chapters each daily-Tanya (Tanya Yomi) recording covers, and how much of each: the schedule, the rule, counts, the title cross-check (pipeline d1-10) | [docs/tanya-yomi.md](docs/tanya-yomi.md) |
| Per-recording facts the speaker mini-sites asked for (data gaps 3, 9, 13, 15, 16, 17): part order, filled work/parsha/genre, summaries, farbrengen occasions, lesson sides, dead audio; counts per site | [docs/recording-facts.md](docs/recording-facts.md) |
| Classes (otzer `חלק` runs joined, each recording's primary class, runs of a maamar, class titles), series gathered from classes, shelves and subjects, the order inside a series, a mirrored course's series, and courses: rules, counts, examples right and wrong, the check against Kaplan's and Reb Leibel's sites (pipeline d1-12) | [docs/classes-courses.md](docs/classes-courses.md) |
| When each class was given (`taught_year`, `recorded_date`) and its upper bound (`date_ceiling`, an upload or file time): sources, rules, coverage per speaker site, a 20-row spot check (gap 1) | [docs/class-dates.md](docs/class-dates.md) |
| One kind of name for the classes of a teacher who taught the same sefer or maamar more than once (Derech Chaim, Tanya and every other): the rule, counts, what it gets wrong | [docs/class-names.md](docs/class-names.md) |
| chabadlibrary.org as a source of maamar lists (order, occasion, year, first page) and sefer structure: its API, coverage against our data, risks, a proposed capture | [docs/chabadlibrary.md](docs/chabadlibrary.md) |
| hebrewbooks.org (scanned seforim): editions, volume and page anchors, the Kehot Samach-Vav מפתח checked against our hemshech list; its terms forbid scraping and deep links without written permission | [docs/hebrewbooks.md](docs/hebrewbooks.md) |
| chabad.org Torah Texts: its open, robots-allowed JSON API (book tables of contents with article ids, full text); Sefer HaMaamarim Melukat matched against our recordings (81%); no Rashab hemshechim | [docs/chabad-org-texts.md](docs/chabad-org-texts.md) |
| Duplicate pairing (gap 10): why Reb Meilich's, Reb Leibel's and Reb Fishel's duplicates stayed unpaired, the rules added (`title_part`, `part_sum`, `hm_same_name`, the MD5 title conflict), counts, hours before and after, examples; `hm_credit_offset` (2026-12-18); `hm_long_offset` (HM copies 5–15 s longer) and `event_parts` (one farbrengen in parts in one source and whole in another, used by chasidut and ytchassidus) with their controls, every speaker's hours before and after, and the groups left to settle later with transcripts (2026-12-21); `event_audio`: every event group checked by audio, whole files against whole files, the calibration, what changed and what is still open (2026-12-22) | [docs/pairing.md](docs/pairing.md) |
| The one-time LLM label mapping: scope, prompt, gate | [docs/llm-label-mapping.md](docs/llm-label-mapping.md) |
| **One row per recording** across both sites, with speaker, facets, series, cluster and match tier | `data/recordings/` |
| Unified speakers (otzer terms and HM authors merged, and source teachers) | `data/speakers/` |
| Source teachers held for review (no speaker row yet) | `data/source_speakers_held.json` |
| Subject concepts and how each source label maps to them | `data/subjects/`, `data/subject_sources/` |
| One row per maamar (piece) across both sites: canonical sid, aliases, rebbe, work, year, hemshech list entry | `data/pieces/` |
| One row per entry of an external maamar list, with book, volume, order, year, occasion, url and the piece it places | `data/ext_maamarim/` |
| One row per Tanya Yomi portion (cycle, day): the chapters it covers, with `part`, and its daily recordings | `data/tanya_yomi/` |
| Per-recording facts with their methods (how `part_no` was read and the class order, filled facets, class kind, occasion, lesson side, dead audio) | `data/recording_facts/` |
| The class date of a recording (taught year, recorded day, how it was read) and the date it existed by; split off `recordings/` in pipeline d1-13 | `data/recording_dates/` |
| Classes (multi-part units): title, how it was derived, parts in order | `data/classes/` |
| The names of classes in repeated series, with the source's title | `data/class_names/`, `data/class_names_hand.json` |
| Which of the times a teacher taught a chapter or maamar a class is from | `data/class_rounds/` |
| Series (with their span in the work and their rank), and which otzer series is which HM series | `data/series/`, `data/series_links/`, `data/series_retired.json` |
| Cross-site file matches and class alignments | `data/matches/`, `data/class_matches/` |
| Duplicate clusters, within and across the sites | `data/clusters/` |
| Misattribution and consistency flags | `data/flags/` |
| The review queue | `data/review/` |
| Transcript priority, one row per recording with a reason | `data/transcript_priority/` |
| Hand-made decisions that override the rules | `data/overrides/` |
| Column definitions, id rules, override format, recipes | [data/README.md](data/README.md) |
| Which inputs the build reads, and their recorded hashes | [raw/README.md](raw/README.md), `raw/SHA256SUMS` |
| The scripts, the stage list and the stage contract | [scripts/README.md](scripts/README.md) |
| Rebuild everything | `python3 -I scripts/build.py` |
| Check everything | `python3 -I scripts/verify.py` |

## Quick facts
From `data/summary.json`; see [docs/overview.md](docs/overview.md) and [docs/findings.md](docs/findings.md).

- **[V]** 35,202 recordings: 8,971 otzer files (6,025 h) and 26,231 HM items (12,880 h). HM grows by about 18 classes a week ([../chassidus/docs/resync.md](../chassidus/docs/resync.md)); counts below and in `docs/` are of the build they name, and `data/summary.json` has the current ones.
- **[V]** 2,344 otzer files (26.1%) are the same recording as an HM item (tier A) and 649 more probably are (tier B); 2,080 and 640 before gap 10 ([docs/pairing.md](docs/pairing.md)). HM's copy is about 3 s longer; no file is byte-identical.
- **[V]** otzer's Yoel Kahn Tanya classes are HM's "Series #1" phone classes, one category per part of Tanya (717, 690, 664, 651).
- **[V]** 294 unified speakers: 42 otzer presenters merged with HM authors, 1 ambiguous, 15 otzer-only, 149 HM-only (150 before HM authors 217 and 218, Reb Chaim Wolosow, were merged), and 87 source teachers (Rabbi Baras, 9001; 68 of the @chassidus channel's teachers; 18 names from video.chasidut.net; 2026-12-21). Every one has an English name ([docs/speakers.md](docs/speakers.md)). 17,043 recordings have a spoken language from a source label ([docs/spoken-lang.md](docs/spoken-lang.md)).
- **[V]** Row 27 (2026-12-15) added 87 Pirkei Avos mishna sections (`level` `mishna`; subjects 4,385 → 4,472 rows: [docs/sections.md](docs/sections.md) "Row 27"). Before it: 4,383 subject concepts (4,091 before team 5 added 196 pieces, most of them Likkutei Sichos sichos, and 111 sections, 85 of them hemshech maamarim, less 15 misread Pirkei Avos chapters: [docs/sections.md](docs/sections.md); 4,028 before d1-8 added the 63 Sefer HaMaamarim Rebbe and year sections; 3,955 before d1-7, which added new pieces and the numbered sections of Kuntres uMaayan and Etz HaChaim); 16,018 source labels, 12,708 mapped by rule and 656 by the one-time LLM mapping (since 2026-12-18 8 HM `Mamar N` folders of Kuntres uMaayan are mapped by `section_word`; `summary.json` `subject_sources` tier A 12,684 → 12,692: [docs/sections.md](docs/sections.md) "Kuntres uMaayan: the maamar before the perek"). (Before pipeline d1-6: 5,261 concepts and 15,033 labels mapped; 2,325 HM folder labels of niggun albums, stories, sicha excerpts and series that were pieces are now `title` folders with no piece: [docs/maamarim.md](docs/maamarim.md).)
- **[V]** 1,267 maamarim and sichos (pieces) carried by 9,475 recordings, 409 of them on both sites (1,071, 8,967 and 375 before team 5, which made 220 Likkutei Sichos sichos pieces: [docs/sections.md](docs/sections.md)); every piece has a rebbe and at least one recording. 426 link to their text online (chabad.org or chabadlibrary), placed from 2,679 entries of external maamar lists (pipeline d1-7; 1,044 pieces and 8,410 recordings before; d1-8 aligned the two Melukat lists by opening, 210 of 211). Sefer HaMaamarim is filed by Rebbe and year: 59 year sections hold its 206 pieces and 1,863 recordings (pipeline d1-8, [docs/maamarim.md](docs/maamarim.md)).
- **[V]** 1,095 open review rows (194 of them `hemshech_source_diff`), 97 flags, and 8,879 recordings ranked for transcription (after the d1-13 merge of the six data teams; 1,093, 104 and 9,258 before).
- **[V]** 11,000 recordings have the year they were taught and 7,775 the day (`data/recording_dates/`); 3,981 courses hold 27,749 recordings (pipeline d1-13, [docs/classes-courses.md](docs/classes-courses.md)).

## Conventions
- **[V]** marks a fact verified on the data, **[E]** an estimate or judgement, **[G]** a guess that still needs checking.
- Hebrew text is UTF-8. JSONL shards carry no BOM.
- Paths are relative to `unified/` unless they start with `../`.
- "HM" is chassidus.com (Heichal Menachem); "otzer" is otzerhachassidus.com.
