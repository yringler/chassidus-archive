# Flagged copies, settled from the transcripts

The audio check (`scripts/audio_match.py`) compares loudness curves. It is sure of a whole copy, and it flags what it is not sure of: `longer`, `partial`, `unclear`. Full transcripts settle the flags (owner, 2026-12-26: from the transcripts, not by ear; a confirmed duplicate is deleted, and a longer one becomes the main recording). First done on 2026-12-27 for 464 flagged files of the seven copied sources, and for 8 Dalfin videos that the audio check had missed and their titles and lengths gave away.

## The steps

```sh
# 1. both sides of each pair transcribed by the same model (transcripts/docs/vast.md; run dup1: cloud.py go --queue FILE)
python3 -P transcripts/scripts/store.py adopt --run dup1
# 2. compare: PAIRS.jsonl rows {"a": flagged qid, "b": qid it may copy, "extra_s": the audio check's}
python3 -P transcripts/scripts/vast/same_talk.py PAIRS.jsonl --out RESULT.jsonl
# 3. record, then rebuild the fields
python3 -I -X utf8 drive-sync/scripts/settle.py RESULT.jsonl
python3 -I -X utf8 drive-sync/scripts/source_fields.py NAME
# 4. once the sites are deployed without the copies and the owner has approved the deletion: delete their R2 objects
#    (check first that each kept recording still answers), then record it, so that no later sync uploads them again
python -X utf8 drive-sync/scripts/record_removed.py --apply
```

`settle.py` writes `<project>/data/settled_pairs.jsonl` anew from RESULT: a later round must hold the earlier pairs too. With `--add` it keeps the rows that are there and adds the new ones: a resync's few pairs ([../../resync/docs/listen.md](../../resync/docs/listen.md)).

## The rule

The definition is the docstring of `transcripts/scripts/vast/same_talk.py`; tests in `test_same_talk.py`, `drive-sync/tests/test_settle.py`. Shared words prove nothing, because two classes on one maamar read the same text. What two copies of one recording share is the **clock**: every phrase is the same number of seconds later in one than in the other. A minute counts as found when its rare four-word runs agree on one offset, and a jump of the offset is sound that one side lacks.

| `outcome` | When | What the build does |
|---|---|---|
| `copy` | At least 90% of the file's spoken minutes are found in the other, and it has under a minute of sound of its own, by the transcripts and by the audio check | No row in `archive_ids/`. Its R2 object can be deleted once the sites are deployed without it |
| `longer` | The same of the other recording, and the file has a minute or more besides | `same_as` tier A, method `transcript_longer`; the main recording |
| `different` | At most 4% found on either side, with words in at least 30% of the minutes | The flag is lifted: no `same_as` |
| `open` | A part in common, too few words, the two checks disagree, or no transcript | Nothing changes: the audio check's flag stays |

## `settled_pairs.jsonl`

One row per flagged file: `key` (as in `archive_ids/`), `file`, `outcome`, `same_as` (the recording that stays; a copy of a copy names the last one), `compared_with`, `verdict` (same_talk's), `found_here` / `found_there` (share of spoken minutes found), `only_here_s` / `only_there_s` (seconds only one side has), `transcript_lang` (the model both were read by), `method` (`transcript_match`).

## Deleted copies

All 114 copies of the first round (70 Drive files, 44 videos) were deleted from R2 on 2026-12-27 with the owner's approval. Before each deletion the object's size was checked against the list, and the kept recording was checked: 52 in R2, 36 on heichalapp.com and 26 in Otzer HaChassidus's storage. `record_removed.py` then marked them: a Drive file is `held` in `data/audio/files/` and the R2 manifest, a video `skipped_copy` in `data/youtube/audio_pass/`, both with `match_method` / `match.method` `transcript_match`. The files are still on their Drives and channels.

## How far to trust it

- **Against the audio check's own measurement.** Where the audio check measured how much longer a file is, the transcripts gave the same figure within 10 seconds for nearly all of them.
- **Against pairs known to differ.** 48 random pairs of different classes on one maamar: none came out as a copy or as longer.
- **Where the two checks contradict each other**, the transcripts were read: the audio check had joined parts 27 and 28 of one hemshech (r 0.98), and a farbrengen by one teacher with a class by another (r 0.95). A steady speaker's loudness curve is flat enough to resemble another's.
- **What it leaves open:** recordings that are mostly singing, and evenings recorded twice with different cuts.
