# Pass 1: the primary spoken language of every recording

The owner's first priority (2026-12-21): the spoken language of every recording in every source, recorded next to the language the source already gives, with the places they disagree. Table: [../data/lang/](../data/README.md#lang-key-key-the-spoken-language-of-each-recording-pass-1); summary: [../data/lang_summary.json](../data/lang_summary.json); rule: `scripts/rule_lang.py` (`decide`), tests in `scripts/test_rules.py`.

**Owner's decision, 2026-12-21: audio wins.** When the audio labels a recording, its label is the recording's language, even where the catalog's tag (`otzer_lang`, `hm_library_en`, `otzer_match`, `speaker_majority`, `text_language_word`, a folder name …) says otherwise. The overridden value and its method stay beside it (`spoken_lang_catalog`, `spoken_lang_catalog_method`; the row is flagged `override`). Applied to every project on 2026-12-22 ([apply.md](apply.md)); an owner's decision for one recording still wins, and the source's own Yiddish against audio Hebrew is held. Rows the audio leaves open keep the catalog's value. The overrides below apply without waiting for review; they are listed so the owner can see them. In the owner's words, catalog language tags are "the biggest weak point of the metadata".

## Method

Every recording with audio of its own is read at **three 30-second windows** centred at 15%, 50% and 85% of its length (past HM's spoken announcement and the niggunim that open farbrengens). Only the bytes of each window are fetched (HTTP Range); on HM's server and R2 the three windows come in one multi-range request. No audio is stored.

1. **`audio_lid`**: each window is heard by SpeechBrain VoxLingua107 (ECAPA) and by Whisper large-v3-turbo's language detector, and votes by the rule calibrated in the bake-off ([bakeoff.md](bakeoff.md#language-id)): English when Whisper gives English ≥ 0.9; Hebrew when Whisper gives Hebrew ≥ 0.7; Yiddish when ECAPA's Yiddish (German, Dutch, Luxembourgish and Afrikaans folded in) ≥ 0.6 while Whisper's Hebrew < 0.5; Hebrew when ECAPA's Hebrew ≥ 0.6 while Whisper's Hebrew ≥ 0.3; otherwise no vote. The row is labelled when at least 2 windows vote and every vote agrees (`high` with 3 votes, `medium` with 2). Two windows voting different languages set `mixed` and leave the row to step 2.
2. **`audio_tiebreak`**: where step 1 leaves the row open, 60 s around the middle are transcribed by both ivrit.ai models (Hebrew and Yiddish) and the transcripts decide: English when either has ≥ 10 English function words per 100; Hebrew when the Hebrew model's mean log-probability is higher by ≥ 0.05 and the Yiddish transcript has < 20 Yiddish function words per 100; Yiddish when the Yiddish model is higher by ≥ 0.04 and its transcript has ≥ 20.
3. **The third vote, Whisper large-v3** (added 2026-12-22, `audio_lid_v3`): stock `large-v3`'s detector on the same windows (a window votes its top language at p ≥ 0.5; 2 agreeing votes label the row). It runs on every HM and otzer row and, for the channel, chasidut and the smaller sources, on the rows that steps 1–2 left open, that overrode a catalog value, or that were labelled Yiddish or Hebrew while Whisper turbo heard English in a window. It can:
   - **veto** an `audio_lid` label when it labels the row otherwise and the tie-break does not back `audio_lid` (the row then takes the tie-break's label when that equals large-v3's, else stays open);
   - **block** a tie-break label it contradicts (open);
   - **label** a row the windows and the tie-break left open (`audio_lid_v3`).

`lid_models` names the detectors that read each row; `windows` and `windows_v3` keep every window's vote and probabilities, `tiebreak` the tie-break's numbers.

## Calibration: why this rule, and large-v3's place in it

A benchmark on the owner's PC ([../../unified/docs/transcripts-local-benchmark.md](../../unified/docs/transcripts-local-benchmark.md)) found large-v3's detector right on all 6 of its clips where ECAPA got 2 and turbo 3. Six clips cannot calibrate, so the run `cal2` (2026-12-22) read **409 recordings with a stated language** (232 otzer, 60 gurari, 19 baras, 32 zichronos, 40 chasidut `audio_check`, 20 channel `playlist_map`, and the benchmark's 6) with all three detectors on the same windows, plus the tie-break on every row:

| Detector or rule (409 rows) | agrees with catalog | differs | open |
|---|---|---|---|
| ECAPA alone (any p) | 250 | 51 | 108 |
| Whisper turbo alone (p ≥ 0.5) | 260 | 44 | 105 |
| **Whisper large-v3 alone** (p ≥ 0.5) | 349 | 13 | 47 |
| `audio_lid` (ECAPA + turbo, step 1) | 343 | **6** | 60 |
| `audio_lid` with large-v3 in turbo's place | 313 | 20 | 76 |
| tie-break alone | 345 | 7 | 57 |
| steps 1 + 2 (before 2026-12-22) | 389 | 7 | 13 |
| **steps 1 + 2 + 3 (the rule now)** | **395** | **6** | **8** |

So large-v3 is much the best single detector (its errors: English heard as Yiddish, Hebrew as Yiddish and the reverse), but the bake-off's combined rule is more precise, and large-v3 does not fit into that rule in turbo's place (its probabilities are spread differently). As a third vote it closes 5 of the 13 rows left open and removes one disagreement, adding none. On the 60 rows step 1 left open, large-v3 alone labelled 44, 40 of them as the catalog does.

Whisper large-v3 costs what turbo's detector costs (the same encoder; 0.36 s a window on a T4), so it was added to every later run.

The CPU lane (ECAPA + Whisper `small`, no GPU quota) was tried in run `lid-b01`: 2,275 rows in 11 hours, and on the 1,703 rows both lanes labelled, 67 (3.9%) disagreed with the GPU lane. Its labels are not used where a GPU run read the same row.

## Results

Written by `scripts/apply_counts.py` after the last run (counts are recordings, hours in brackets):

| Source | Recordings read (h) | Labelled (h) | he / yi / en | Open (h) | Audio overrides catalog (h) |
|---|---|---|---|---|---|
| `hm` | 17,499 (8,810) | 15,352 (7,982) | 293 / 14,675 / 384 | 2,147 (828) | 3 (1) |
| `otzer` | 8,955 (6,015) | 8,270 (5,531) | 4,907 / 3,339 / 24 | 685 (484) | 120 (86) |
| `yt` | 8,864 (7,169) | 8,603 (6,627) | 2,872 / 3,897 / 1,834 | 261 (541) | 238 (137) |
| `cn` | 10,647 (6,710) | 10,040 (6,237) | 7,983 / 1,905 / 152 | 607 (473) | 192 (178) |
| `gu` | 669 (487) | 666 (485) | 0 / 236 / 430 | 3 (2) | 7 (6) |
| `ba` | 199 (103) | 198 (103) | 0 / 4 / 194 | 1 (0) | 4 (2) |
| `mg` | 10 (5) | 9 (5) | 0 / 0 / 9 | 1 (0) | 0 (0) |
| `zi` | 490 (175) | 488 (175) | 29 / 10 / 449 | 2 (0) | 11 (2) |
| **all** | 47,333 (29,474) | 43,626 (27,145) | 16,084 / 24,066 / 3,476 | 3,707 (2,329) | 575 (413) |

As of 2026-12-22 evening, after runs `bakeoff`, `lid-g01`, `cal2`, `third-g01`, `lid-g02`, `lid-g03` (and `lid-b01` on CPU). **HM**: `lid-g03` read the 17,451 HM recordings with no language (8.07 GPU-hours; 90 files are gone from HM's host, 404 already in `chassidus/data/hosting/media_head`, and 27 did not decode in the kernel, see [runbook.md](runbook.md)): 15,352 labelled, mostly Yiddish (14,675), 2,147 left open. The 8,563 HM recordings that already have a language are run `lid-g04`. The 'overrides' column counts differences from the projects' current catalog values: the channel's and chasidut's `speaker_majority` now mostly lapses, because HM's audio shows those speakers teaching in more than one language (Reb Zalman Gopin, speaker 40: 676 Yiddish, 520 Hebrew), so those rows count as new rather than overridden. The channel and chasidut counts are of the rows that are recordings of their own on today's main (`same_as_*` empty); the 50 rows read earlier that main now marks as copies are dropped.

By method: `audio_lid` the large majority, `audio_tiebreak` and `audio_lid_v3` for the rest ([../data/lang_summary.json](../data/lang_summary.json) `methods`, `confs`). 2,468 rows are `mixed` (two windows heard different languages); most of them were then labelled by the tie-break or large-v3, the rest are open.

## Where the audio overrides the catalog

575 recordings (413 hours) where the audio labels a recording differently from the projects' current catalog value (2026-12-22 evening, after `lid-g03`), per source and catalog method (catalog → audio). 473 of them are applied; the 102 otzer `otzer_lang` yi→he are **held** ([below](#held-the-sources-own-yiddish-against-audio-hebrew)). (The count was 775 before the audio was applied and 764 in the morning: the channel's and chasidut's `speaker_majority` and `series_majority` now draw on languages the audio set, so many of the rows they used to mislabel now have no catalog value or one that already agrees. Every row is in `data/lang/`.)

| Source | Overrides |
|---|---|
| HM | `otzer_match` he→yi 3 |
| otzer | `otzer_lang` yi→he 102 (held), he→yi 15, he→en 1, yi→en 1, en→he 1 |
| channel | `series_majority` yi→he 127, yi→en 5; `youtube_de_nl` yi→en 16, yi→he 15; `speaker_majority` yi→he 11, he→yi 8, en→yi 8, yi→en 7, en→he 4; `text_language_word` yi→he 11, yi→en 5; `youtube_en_latin_title` en→yi 10; and a few more in pairs of 1–2 |
| chasidut | `series_majority` yi→he 66, he→yi 2; `text_language_word` yi→he 60, yi→en 5; `audio_check` he→yi 18, yi→he 14, he→en 6, yi→en 4; `speaker_majority` yi→he 7, en→he 3, en→yi 2, he→yi 2 |
| gurari | `folder_name` en→yi 6, yi→en 1 |
| baras | `inferred` en→yi 4 |
| zichronos | `default_en` en→yi 9; `source` he→yi 1, he→en 1 |

All sources by pair: yi→he 413, he→yi 51, yi→en 46, en→yi 45, en→he 12, he→en 8. By method: `audio_lid` 448, `audio_tiebreak` 102, `audio_lid_v3` 25. Every applied override is in `data/lang/` with `override: true`, every held row with `held: true`; `python -P transcripts/scripts/apply_counts.py` lists the counts.

What they look like:
- **Rules that spread a language over a speaker or a series** (`speaker_majority`, `series_majority`) account for most: a speaker who teaches in two languages gets one. Channel speaker 73 and 12 (labelled English by majority) have Yiddish classes: on 195 of the 202 channel en→yi rows checked on 2026-12-22, the Yiddish model's transcript of the middle minute had 20–50 Yiddish function words per 100 and no English (`yt:12273`, `yt:5429`, `yt:8742`).
- **Title words** (`text_language_word`, `youtube_de_nl`): a Yiddish word in a title of a Hebrew class (yi→he, `cn` 61, `yt` 27).
- **otzer's own language term** (`otzer_lang`): the audio labels 102 classes Hebrew that otzer files under אידיש, 63 of them by speaker 8 and 30 by speaker 77, mostly maamarim (המשך תרס"ו, ספר המאמרים מלוקט) where the teacher may read long passages in Lashon Kodesh. The evidence is thinner than a clean override (corrected 2026-12-22; an earlier version said "Hebrew at all three windows", which the data does not show): 74 were labelled by the windows (`audio_lid`), 14 by the tie-break, 14 by large-v3 alone; only 21 have three Hebrew window votes, only 9 of those also have large-v3 hearing Hebrew in all three, large-v3 heard Yiddish in at least one window of 48 (`rid:1000254`: windows Hebrew, Hebrew, none; large-v3 Yiddish, Hebrew, Yiddish), and 73 never had the tie-break. These are **held** (below). And the bake-off's `rid:2412`–`2414` (מחיית עמלק, filed לשון הקודש, Yiddish throughout).
- **The earlier audio check** (`audio_check`, chasidut's own 3-window check with large-v3-turbo and ECAPA): 42 differ, both ways; these are the rows where two audio methods disagree, the weakest overrides.

## Held: the source's own Yiddish against audio Hebrew

Decided 2026-12-22 (coordinator, for the owner): where the catalog's Yiddish is the source's own statement (otzer's language term `otzer_lang`; an HM item's `otzer_match`; a Drive folder name; zichronos' `source`) and the audio says Hebrew, the catalog's value stays and the row is flagged `held` (`data/lang/` `held`; in the projects `spoken_lang_held`, `language_held`, `lang_held`), until a transcript of several stretches of the recording shows whether the teacher explains in Yiddish between passages read in Lashon Kodesh (then the class is Yiddish). The rule is `scripts/lang_apply.py` `decide`. As of 2026-12-22: **102 rows, all otzer** (`otzer_lang` yi, audio he).

**Settled by full transcripts** (2026-12-22, [vast.md](vast.md#quality-of-the-held-rows-102-otzer-recordings), table `data/held_language.jsonl`): 98 Yiddish (the teacher explains in Yiddish throughout; the windows were misled by the Lashon Kodesh), 1 Hebrew (`rid:1004867`), 3 open. The verdicts are in `data/lang/` `transcript_lang` and win over the windows (`lang_apply.py`), so 98 rows keep otzer's Yiddish with method `transcript_he_yi`, `rid:1004867` becomes Hebrew, and only the 3 open rows stay held. For HM rows held later the rule is the same; the transcripts suggest the source's Yiddish is nearly always right there (98 of 99).

## Doubts

- **Mixed-language classes.** "Primary language" is the language of most of three 30-second windows. A Yiddish class that reads a maamar in Lashon Kodesh can be heard as Hebrew if the windows land in the reading (the otzer speaker 8 rows above). Large-v3 alone is not allowed to call such a row Hebrew when the tie-break's Yiddish transcript reads as Yiddish (≥ 20 Yiddish function words per 100); that leaves 546 rows open that large-v3 alone would have called Hebrew (catalog: 343 he, 160 yi, 43 none), and they keep the catalog's value.
- **The Yiddish function-word rate is not clean**: the Yiddish model writes Yiddish-looking text for some Hebrew audio, so it backs a label but does not decide one by itself.
- **Catalog errors or model errors?** On the 409 calibration rows the rule differs from the catalog on 6 (1.5%); of the 5 bake-off disagreements, the tie-break later sided with the catalog on `rid:1008706` (Likkutei Torah, filed Yiddish; the windows and large-v3 say Hebrew, the transcripts Yiddish). The owner decided that audio wins.
- **Not yet read**: HM (26,014 recordings, ~12,700 hours) and 16 otzer files that failed to download; the open rows (1,584) keep their catalog value.
- **Candidates for later**: transcribing a longer stretch (pass 2's first 2 minutes, or a full transcript) settles the open and mixed rows better than any detector.
