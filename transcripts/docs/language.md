# Pass 1: the primary spoken language of every recording

The owner's first priority (2026-12-21): the spoken language of every recording in every source, recorded next to the language the source already gives, with the places they disagree. Table: [../data/lang/](../data/README.md#lang-key-key-the-spoken-language-of-each-recording-pass-1); summary: [../data/lang_summary.json](../data/lang_summary.json); rule: `scripts/rule_lang.py` (`decide`), tests in `scripts/test_rules.py`.

**Owner's decision, 2026-12-21: audio wins.** When the audio labels a recording, its label is the recording's language, even where the catalog's tag (`otzer_lang`, `hm_library_en`, `otzer_match`, `speaker_majority`, `text_language_word`, a folder name …) says otherwise. The overridden value and its method stay beside it (`spoken_lang_catalog`, `spoken_lang_catalog_method`; the row is flagged `override`). Rows the audio leaves open keep the catalog's value. The overrides below apply without waiting for review; they are listed so the owner can see them. In the owner's words, catalog language tags are "the biggest weak point of the metadata".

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

@@RESULTS@@

## Where the audio overrides the catalog

@@OVERRIDES@@

## Doubts

@@DOUBTS@@
