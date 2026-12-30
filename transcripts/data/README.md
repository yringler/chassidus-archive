# data/

Written by `scripts/build.py` from the kernel outputs in `raw/out/` (not committed) and the other projects' committed data (read only). Sharded JSONL as in `../../unified/data/README.md` (manifest per dataset, UTF-8 without BOM, LF, lines ≤ 2,000 characters, shards ≤ 256 KB).

## Keys

`key` = source code × 10^13 + the source's own id:

| code | `src` | `src_id` is | joins to |
|---|---|---|---|
| 1 | `hm`, `otzer` | unified `rid` (HM item id; otzer media id + 1,000,000) | `unified/data/recordings` `rid` |
| 2 | `yt` | `key` | `ytchassidus/data/archive_ids` `key` |
| 3 | `cn` | `key` | `chasidut/data/archive_ids` `key` |
| 4 | `gu` | `key` | `gurari/data/audio/files` and `catalog/files` `key` |
| 5 | `ba` | `key` | `baras/data/audio/files` `key` |
| 6 | `mg` | `key` | `mgourarie/data/audio/files` `key` |
| 7 | `zi` | `key` | `zichronos/data/recordings` `key` |
| 8 | `yk` | `key` | `yoelchazara/data/archive_ids` `key` |

`qid` is the same as text: `rid:<n>`, `yt:<n>`, `cn:<n>`, `gu:<n>`, `ba:<n>`, `mg:<n>`, `zi:<n>`, `yk:<n>`.

Which recordings are read: every one with audio of its own ([../scripts/sources.py](../scripts/sources.py)): HM items with an `audio_url`, otzer audio files, channel and chasidut rows that are not copies of an archive recording (`same_as_*` empty) and have audio in R2, gurari / baras / mgourarie files uploaded to R2, zichronos recordings that are not installments of another recording or same-as copies, yoelchazara files with a copy in R2 that are not copies of another recording.

## lang/ (key `key`): the spoken language of each recording (pass 1)

One row per recording that has LID windows. Rules, thresholds and their measured accuracy: [../docs/language.md](../docs/language.md), [../docs/bakeoff.md](../docs/bakeoff.md).

| Column | What |
|---|---|
| `key`, `qid`, `src`, `src_id` | as above |
| `spoken_lang` | `he`, `yi` or `en`: the primary spoken language; null when the windows and the tie-break leave it open |
| `spoken_lang_method` | `audio_lid` (the windows agree, `scripts/rule_lang.py` `audio_lid`), `audio_tiebreak` (the he/yi tie-break transcripts decided, `asr_text`), null |
| `spoken_lang_conf` | `high` (3 windows agree, or a tie-break log-prob gap ≥ 0.15), `medium` (2 windows, or a smaller gap), null |
| `mixed` | true when two windows vote different languages (a class that switches language, or a recording of several parts) |
| `windows` | per window `[start_s, lang, p, ecapa_top, ecapa_p, whisper_top, whisper_p]`: the window's vote (null when it abstains) and the probability that decided it, then each classifier's top label and probability (ECAPA's Hebrew is `iw`) |
| `lid_models` | `ecapa-voxlingua107+whisper-large-v3-turbo` (GPU lane) or `ecapa-voxlingua107+whisper-small` (CPU lane) |
| `tiebreak` | when the tie-break ran: `lp_he_minus_yi` (mean log-prob of the Hebrew model minus the Yiddish model's), `yi_rate` (Yiddish function words per 100 in the Yiddish transcript), `en_rate` (English function words per 100); else null |
| `spoken_lang_catalog`, `spoken_lang_catalog_method` | the language the source's data gives before the audio, and its method (unified and archive_ids `spoken_lang_catalog*`; gurari/baras/mgourarie `language_catalog*`; zichronos archive_ids `lang_catalog*`; the plain columns before a project applied the audio), null when none |
| `agrees` | `spoken_lang == spoken_lang_catalog` when both are set, else null |
| `applied_lang`, `applied_lang_method` | the value the source carries (`scripts/lang_apply.py` `decide`, [../docs/apply.md](../docs/apply.md)): an owner's decision; else, a niggun (`genre:niggun` and no genre of speech: `lang_apply.is_niggun`), null with method `none_niggun` (owner 2026-12-22: a song has no spoken language; `spoken_lang` keeps what the audio heard); else, held, the catalog's; else `spoken_lang` and its method when the audio labelled the row (**audio wins**, owner 2026-12-21); else the catalog's value and method |
| `override` | true when the applied audio label replaces a different catalog value (the catalog value stays in `spoken_lang_catalog`) |
| `held` | true when the source's own Yiddish (`otzer_lang`, `otzer_match`, `folder_name`, `source`) meets audio Hebrew: the catalog's value is kept until a transcript settles it ([../docs/language.md](../docs/language.md#held-the-sources-own-yiddish-against-audio-hebrew)); 102 otzer rows on 2026-12-22 |
| `transcript_lang`, `transcript_lang_method`, `transcript_lang_conf` | the verdict of a transcript: a recording settled by full transcripts of both models (`held_language.jsonl` and `pair_language.jsonl`, below; method `transcript_he_yi`), else a Hebrew or English transcript read as Yiddish (`lang_check.jsonl`, below; method `transcript_read`). This label, where set, is the row's label for `applied_lang`, over the windows', and is never held. Null on every other row, and where the transcripts left the language open |
| `run` | the kernel run that read the windows |

## lang_summary.json

Rows by source and language, by method and confidence, `mixed` count, `override`, `held` and `niggun` (rows whose `applied_lang_method` is `none_niggun`) counts, and `agreement`: for each source and data method, how many rows agree and how many the audio puts in another language (`he->yi` = the data says Hebrew, the audio Yiddish).

## openings/ (key `key`): facts from the first 2 minutes (pass 2)

One row per recording with an opening transcript. Rules: [../docs/openings.md](../docs/openings.md).

| Column | What |
|---|---|
| `key`, `qid`, `src`, `src_id` | as above |
| `opening`, `opening_model`, `opening_logprob`, `opening_words` | the first 200 characters of the opening transcript the rules read first (the routed language's model), the model, its mean log-prob, and the words in the 2 minutes. Third-party speech, model output: evidence, not a transcript to publish |
| `full` | a full transcript exists in `raw/` |
| `piece_sid`, `piece_ext_key`, `piece_method`, `piece_conf`, `piece_dibur`, `piece_evidence` | the maamar (`unified/data/pieces` sid, and the `ext_maamarim` key when the match came from an external list), method `asr_opening`, `high`/`medium`; `piece_dibur` the matched opening words (also when several years share them and no piece is chosen), `piece_evidence` the transcript's words |
| `ls_volume`, `ls_sicha`, `ls_piece_sid`, `ls_method`, `ls_evidence` | Likkutei Sichos volume and sicha number said, and the sid when a volume and a parsha were both said |
| `parsha`, `parsha_method`, `parsha_conf`, `parsha_evidence` | parsha sids (two for a double parsha) |
| `cal`, `cal_method`, `cal_conf`, `cal_evidence` | the day: `cal:MM-DD` (Tishrei = 01) or a named-day sid |
| `speaker_id`, `speaker_method`, `speaker_evidence` | a unified speaker named in an introduction, method `asr_intro` |
| `data_piece`, `data_parsha`, `data_cal`, `data_speaker_id` | what the data has now, for comparison |

## summary.json

Counts of this build: rows per dataset, decided languages, filled opening fields, the runs read.

## held_language.jsonl: the 102 held otzer rows settled by full transcripts

Rows of `lang/` with `held: true` on 2026-12-22 (otzer files the source calls Yiddish and the audio detectors called Hebrew), judged from full transcripts by both the Hebrew and the Yiddish model. Written by `scripts/vast/settle_lang.py`; method, calibration and examples: [../docs/vast.md](../docs/vast.md#quality-of-the-held-rows-102-otzer-recordings). Applied (2026-12-22): `scripts/build.py` copies each verdict into `lang/` `transcript_lang*`, and `scripts/lang_apply.py` takes it over the windows' label, so 99 of the 102 rows are no longer held (98 keep the source's Yiddish, now with method `transcript_he_yi`; `rid:1004867` becomes Hebrew); the 3 left open stay held.

| Column | What |
|---|---|
| `key`, `qid` | as above |
| `spoken_lang` | the language the teacher speaks: `yi`, `he`, or null when the recording does not show it |
| `spoken_lang_method` | `transcript_he_yi` |
| `spoken_lang_conf` | `high`: at least half of the chunks, and some in every third of the recording; `medium`: at least a quarter and twice the other language; `low`: not settled |
| `dur_s`, `chunks` | length; 30-second chunks of speech that were judged |
| `share_yi`, `share_he`, `share_text` | shares of the chunks that are Yiddish speech, spoken Hebrew, or neither (text read in Lashon Kodesh, or unclear) |
| `share_yi_by_third` | `share_yi` in the first, middle and last third: a high share in each means the teaching is Yiddish throughout |
| `lp_he_minus_yi` | the Hebrew model's mean confidence minus the Yiddish model's |
| `quote` | the clearest chunk as evidence: `at_s`, `model`, its first 22 words (machine transcript) |

## pair_language.jsonl: two-model recordings settled by their transcripts

A recording with no known language was transcribed by both the Hebrew and the Yiddish model. 2026-12-23: the rule of `scripts/vast/settle_lang.py` (calibration: [../docs/vast.md](../docs/vast.md)), run over the published transcripts of all 1,705 recordings listed in `files/` with both, read 1,165 as Yiddish, 186 as Hebrew and 354 as unclear. Listed and applied (method `transcript_he_yi`): the 1,165 Yiddish ones, and the 176 Hebrew ones that had no language (owner). The rest keep the label they had. Columns: `qid`; `spoken_lang` (`yi`, `he`); `conf` (`high`, `medium`); `share_yi`, `share_he` (share of the compared 30 s chunks that read as Yiddish, as spoken Hebrew); `chunks`.

## settled_language.jsonl: the recordings nothing else gave a language

Written by `scripts/settle_open.py` (2026-12-30; [../docs/language.md](../docs/language.md#settled)). One row for each recording the source, the detectors and the two-model rule left with no language.

| Column | What |
|---|---|
| `qid` | the recording |
| `spoken_lang` | `he`, `yi`, `en`; null for a song |
| `method` | `transcript_excerpts`, `transcript_words`: read in the transcript. `same_recording`, `audio_and_teacher`, `teacher_language`: **estimates**. `none_niggun`: a song |
| `conf` | `high`, `medium`, `low` |
| `note` | what it rests on (the counts of the series or teacher, the copy, what was read) |
| `replace` | true where it corrects a label of the detectors; else absent |

`settled_hand.json` is its input written by hand: `qid`, `lang`, `conf`, `note`, and where needed `replace` and `method`.

## lang_check.jsonl: transcripts whose language looks wrong

2026-12-23, over the 19,817 full Hebrew and English transcripts listed in `files/` then (HM's not yet among them). Models judged each from three 30-word excerpts of the transcript (15%, 50%, 80%); nobody listened to the audio. **Applied (owner, 2026-12-23)**: every `yi` and `mix` row is filed as Yiddish ("Yiddish" means mostly Yiddish; Chabad Yiddish carries much Hebrew): `scripts/build.py` puts it in `lang/` `transcript_lang` (method `transcript_read`), over the audio windows and the catalog; an owner's override for one recording still wins. `part` (an English transcript with some Yiddish, still mostly English), `other` and `bad` rows change nothing.

**Run hm's transcripts** (same day, rows added): of the 8,318 files not screened above, 3,056 were read the same way (2,647 suspicious, 9 borderline, 400 random: no `yi`, 2 `mix`). For run hm only `yi`, `mix`, `part` and `other` rows are kept, `bad` is left out, and a recording the two-model rule reads as Yiddish or Hebrew has no row here.

Not every transcript was read. A script screened all of them and 5,071 were read: 4,371 suspicious (mean confidence under -0.30 he / -0.35 en, Yiddish function words in a Hebrew transcript, under 28 English function words per 100, Yiddish heard in 2+ of the audio windows of `lang/`, the Yiddish rate of its tie-break, or also transcribed by the Yiddish model), 300 Hebrew ones that passed with confidence under -0.22, and 400 drawn at random from the rest. The random 400 held no `yi` or `mix` (2 `bad`); the 300 held 2 `mix`, both low.

| Column | What |
|---|---|
| `qid`, `r2_key` | the recording and the transcript judged |
| `told` | the language the model was told to write |
| `verdict` | `yi`: the teacher speaks Yiddish; `mix`: a substantial part is Yiddish; `part`: some Yiddish in a mostly English one; `other`: the other of he/en; `bad`: unreadable, cause not told apart (audio, singing, read Lashon Kodesh, maybe Yiddish) |
| `conf` | `high` or `low` |
| `has_yi` | the recording also has a Yiddish transcript in `files/` |
| `note` | what was seen |
| `method` | `model_read_3_excerpts` |

Recordings read and found right have no row.

