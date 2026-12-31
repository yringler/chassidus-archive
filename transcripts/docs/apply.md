# Applying the results to the other projects

This project writes `transcripts/data/`. The spoken language is **applied** (2026-12-22): every build below reads `data/lang/` through one rule, [`../scripts/lang_apply.py`](../scripts/lang_apply.py) (tests: `test_rules.py` `test_lang_apply`). The facts from the openings are not applied yet.

## Spoken language (`data/lang/`): applied

**Owner's decision, 2026-12-21: audio wins.** `lang_apply.decide(audio, catalog, catalog_method)`:

1. an owner's decision for the recording (method `override` in unified, `owner_override` elsewhere) wins over the audio;
**A transcript read as Yiddish** (owner, 2026-12-23): 171 recordings whose Hebrew or English transcript reads as Yiddish or largely Yiddish ([`../data/lang_check.jsonl`](../data/lang_check.jsonl), method `transcript_read`) are filed as Yiddish, over the windows and the catalog; an owner's override still wins. Gurari and Baras (7 rows) were edited in their committed tables, as their full builds need raw captures.

2. **held** (decided 2026-12-22; settled by full transcripts where `data/lang/` has `transcript_lang`, method `transcript_he_yi`, which then wins like an audio label and is never held): the catalog says Yiddish in the source's own words (`otzer_lang`, `otzer_match`, `folder_name`, `source`) and the audio says Hebrew: the catalog's value stays and the row is flagged held, until transcripts of several stretches settle whether the teacher explains in Yiddish between passages read in Lashon Kodesh ([language.md](language.md#held-the-sources-own-yiddish-against-audio-hebrew));
3. otherwise the audio's label (`audio_lid`, `audio_tiebreak`, `audio_lid_v3`) wins wherever the audio labelled the row, over every label and rule (including chasidut's earlier `audio_check`, a whisper-small sample per series, which is a rule here, not an owner's decision);
4. where the audio left the row open, the catalog's value stays;
5. **a niggun has no spoken language** (owner, 2026-12-22): a row with `genre:niggun` and no genre of speech (`is_niggun`) gets null, method `none_niggun`, whatever the audio or the catalog says; only rule 1 wins over it. Only sources with a genre column pass it (`apply_rows(..., genres_of=)`): unified (HM; no other source has `genre:niggun`). Such rows are counted as `niggun`, not `open` ([language.md](language.md#niggunim-no-spoken-language));
6. **every other recording has a language** (owner, 2026-12-30): a row still open takes the answer of `scripts/settle_open.py` (`data/settled_language.jsonl`), a reading of its transcript or, failing that, an estimate; a row there marked `replace` corrects a wrong label. Counted as `settled` ([language.md](language.md#settled)).

`scripts/apply_committed.py` applies the rule to the committed tables of unified, chasidut and ytchassidus without a full build, and fails if anything but a language column would change. The Drives (`drive-sync/scripts/source_fields.py`) and yoelchazara (`scripts/archive_ids.py`) rebuild in under a minute; run them after it, not beside it, as they read the others' languages.

Every build keeps the value before the audio beside the new one, so each override can be traced: `<field>_catalog`, `<field>_catalog_method`, `<field>_held`. `transcripts/scripts/sources.py` reads those `_catalog` columns once a project has them, so `data/lang/` always compares the audio with the value before the audio (no circle).

| Source | Join `data/lang/` on | Build (step) | Field | Trace columns | New | Same | Override | Held | Open (catalog stays) |
|---|---|---|---|---|---|---|---|---|---|
| HM | `hm`, `src_id` = `rid` | `unified/scripts/spoken_lang.py` `apply_audio` (after `overrides/language.json`) | `unified/data/recordings` `spoken_lang`, `spoken_lang_method` | same table | 14,932 | 7,551 | 58 | 38 | 1,762 (and 1,837 niggunim, `none_niggun`) |
| otzer | `otzer`, `src_id` = `rid` | the same | the same | same table | 162 | 8,086 | 19 | 3 | 701 |
| chasidut | `cn`, `src_id` = `key` | `chasidut/scripts/archive_ids.py` `apply_audio_lang` (after the rules and overrides; series `lang` follows from the rows) | `chasidut/data/archive_ids` `spoken_lang`, `spoken_lang_method` | same table | 6,294 | 3,554 | 192 | 0 | 2,064 |
| channel | `yt`, `src_id` = `key` | `ytchassidus/scripts/archive_ids.py` (the same function) | `ytchassidus/data/archive_ids` | same table | 2,641 | 5,724 | 238 | 0 | 4,189 |
| gurari | `gu`, `src_id` = `hash_key(drive_id)` | `gurari/scripts/build_catalog.py` `apply_drive_language` | `catalog/files` `language`, new `language_method` (`folder_name`) | same table | 13 | 646 | 7 | 0 | 13 |
| baras | `ba`, `src_id` = `hash_key(drive_id)` | `baras/scripts/build_catalog.py` (the same; `language` leaves `inferred_fields` where the audio set it) | `catalog/files` `language`, new `language_method` (`inferred`) | same table | 10 | 184 | 4 | 0 | 1 |
| mgourarie | `mg`, `src_id` = `hash_key(source_id)` | `mgourarie/scripts/build_catalog.py` | `catalog/files` `language`, `language_method` | `catalog/language/` (files rows are at the line cap) | 7 | 2 | 0 | 0 | 177 |
| zichronos | `zi`, `src_id` = `key` | `zichronos/scripts/build.py` | `recordings` `lang`, `lang_method` | `archive_ids` `lang_catalog`, `lang_catalog_method`, `lang_held` (recordings rows are at the cap) | 0 | 477 | 11 | 0 | 428 |

Counts of the 2026-12-23 build (after `lid-g04` and `lid-c01`, with niggunim at `none_niggun`, with the held otzer rows settled by transcripts: 98 now `transcript_he_yi` yi and counted as same, `rid:1004867` he and counted as an override, 3 still held) (the build's summary: unified `summary.json` facts `spoken_lang_audio_*`, archive_ids.json `spoken_lang_audio`); "open" includes rows the audio has not read. chasidut's "new" jumped from 651 (morning) to 6,294 because its `speaker_majority` rule (90% of a speaker's archive recordings in one language) now lapses for most speakers once HM's audio is in: their recordings are in more than one language; those rows have the audio's label instead, and the 434 with no audio label are left open. A row the audio held is not counted as an override in `data/lang/` (`override` false, `held` true).

**The next round is a rebuild.** unified reads `data/lang/` as its input `tr_lang` (`unified/scripts/inputs.py`), so when HM's runs (`lid-g03`, `lid-g04`) are collected and `transcripts/scripts/build.py` rebuilt, run `unified/scripts/build.py --accept-inputs`, then chasidut and ytchassidus `archive_ids.py` (they read unified's languages for `archive_match` and each other's for `chasidut_match`), then the four small builds. HM rows are held by the same rule (an item's `otzer_match` Yiddish against audio Hebrew).

The gurari, baras and mgourarie builds need their raw captures (`raw/`, not committed); where a checkout lacks them, the same step was applied to the committed tables directly (2026-12-22), and the next full build reproduces it.

Side effect to know: `archive_match`, `chasidut_match`, `speaker_majority` and `series_majority` in the channel and chasidut now carry the applied (audio) language of the rows they copy from, so 25 channel rows with no language before got one from a series whose rows the audio labelled. Their `spoken_lang_catalog` is that value, not the pre-audio one.

## Facts from the openings (`data/openings/`, pass 2)

Pass 2 has run only on the bake-off's openings so far (158 rows); nothing there is ready to apply. When it runs, its fields map as follows (method `asr_opening`, speaker `asr_intro`); apply only where the target is empty, and list disagreements for review:

| `data/openings/` | Fills |
|---|---|
| `piece_sid` (and `ls_piece_sid`) | `unified/data/recordings` `piece_sid`, `piece_method`; channel and chasidut `archive_ids` `piece_sid`, `piece_method` |
| `parsha` | `parsha` in the same tables |
| `cal` | `cal` |
| `speaker_id` | `speaker_id`, `speaker_method` (channel and chasidut rows with no speaker) |
