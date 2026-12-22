# Applying the results to the other projects

This project writes only `transcripts/data/`. Each result below is for another project's build to read; none of those builds reads it yet. Counts are from `python -P transcripts/scripts/apply_counts.py` on 2026-12-22 (HM not yet read apart from 164 bake-off rows).

## Spoken language (`data/lang/`)

**Owner's decision, 2026-12-21: audio wins.** Use `applied_lang` / `applied_lang_method` from `data/lang/`: the audio's label (`audio_lid`, `audio_tiebreak` or `audio_lid_v3`) wherever the audio labelled the row, even over a different catalog value; the catalog's value where the audio left the row open. Keep the catalog's value beside it as `spoken_lang_catalog` / `spoken_lang_catalog_method` (already in `data/lang/`, to copy across), so every override can be traced. Overrides apply without waiting for review; [language.md](language.md#where-the-audio-overrides-the-catalog) lists them.

| Source | Join `data/lang/` on | Fills | Rows read | New (no language before): high / medium | Agree | Override | Open (catalog stays) |
|---|---|---|---|---|---|---|---|
| HM | `src` `hm`, `src_id` = `rid` | `unified/data/recordings` `spoken_lang`, `spoken_lang_method` (+ `spoken_lang_catalog`, `spoken_lang_catalog_method`) | 164 | 0 / 0 | 147 | 3 | 14 |
| otzer | `src` `otzer`, `src_id` = `rid` | the same | 8,955 | 117 / 45 | 7,988 | 120 | 685 |
| channel | `src` `yt`, `src_id` = `key` | `ytchassidus/data/archive_ids` `spoken_lang`, `spoken_lang_method` | 9,038 | 1,915 / 463 | 6,025 | 366 | 269 |
| chasidut | `src` `cn`, `src_id` = `key` | `chasidut/data/archive_ids` `spoken_lang`, `spoken_lang_method` | 10,683 | 381 / 270 | 9,159 | 264 | 609 |
| gurari | `src` `gu`, `src_id` = `key` | `gurari/data/catalog/files` `language` (add `language_method`) | 669 | 13 / 0 | 646 | 7 | 3 |
| baras | `src` `ba`, `src_id` = `key` | `baras/data/catalog/files` `language` (add `language_method`; drop `language` from `inferred_fields` where the audio set it) | 199 | 10 / 0 | 184 | 4 | 1 |
| mgourarie | `src` `mg`, `src_id` = `key` | `mgourarie/data/catalog/files` `language`, `language_method` | 10 | 7 / 0 | 2 | 0 | 1 |
| zichronos | `src` `zi`, `src_id` = `key` | `zichronos/data/recordings` `lang`, `lang_method` | 490 | 0 / 0 | 477 | 11 | 2 |

Run `apply_counts.py` for the exact current figures after each rebuild; the table above is a snapshot.

Notes for each build:
- **unified** (`scripts/spoken_lang.py`): read `transcripts/data/lang/` (shards, `unified/scripts/shards.py read_shards`), take the rows with `src` in (`hm`, `otzer`) and set `spoken_lang` = `applied_lang`, `spoken_lang_method` = `applied_lang_method` before the series rules, so `audio_*` wins over `otzer_lang`, `hm_library_en` and `otzer_match`. Whether an owner decision in `overrides/language.json` should still win over audio is the owner's call (it is a hand decision; the default here: it wins).
- **ytchassidus / chasidut** (`scripts/archive_ids.py`): the same, over `text_language_word`, `playlist_map`, `speaker_majority`, `series_majority`, `youtube_*`, `audio_check`; keep `owner_override` above it. Their series-level `lang` (`rows_majority`) then follows from the rows.
- **gurari, baras, mgourarie, zichronos**: they have no method column for the language; add one (`folder_name` / `source` / `default_en` / … for the current values, `audio_*` for the new).
- Rows of `data/lang/` whose `src_id` no longer exists in the source (a row that has since become a `same_as` copy) are to be ignored.

## Facts from the openings (`data/openings/`, pass 2)

Pass 2 has run only on the bake-off's openings so far (158 rows); nothing there is ready to apply. When it runs, its fields map as follows (method `asr_opening`, speaker `asr_intro`); apply only where the target is empty, and list disagreements for review:

| `data/openings/` | Fills |
|---|---|
| `piece_sid` (and `ls_piece_sid`) | `unified/data/recordings` `piece_sid`, `piece_method`; channel and chasidut `archive_ids` `piece_sid`, `piece_method` |
| `parsha` | `parsha` in the same tables |
| `cal` | `cal` |
| `speaker_id` | `speaker_id`, `speaker_method` (channel and chasidut rows with no speaker) |
