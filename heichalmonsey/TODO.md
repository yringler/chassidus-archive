# TODO: heichalmonsey

<!-- BEGIN GENERATED REVIEW QUEUE: written by drive-sync/scripts/build_todo.py; edits here are overwritten -->

## Review queue (generated)

**Audio summary** (1428 synced files, 0 listed above, 419 with no warning at all): no warnings.

Nothing waiting for review.

<!-- END GENERATED REVIEW QUEUE -->

## YouTube videos flagged by the audio check (2026-12-26)

**Settled from the transcripts on 2026-12-27:** [settled-pairs.md](../drive-sync/docs/settled-pairs.md), one row per file in `data/settled_pairs.jsonl`. What is left is the rows with `outcome` `open`, and deleting the R2 objects of the `copy` rows after the deploy. The rest of this section is how it was set up.

The audio pass (`ytchassidus/scripts/audio_pass.py --project heichalmonsey`, compare step `drive-sync/scripts/audio_match.py`) uploaded **157 videos (218.2 h)** whose audio overlaps a recording the archive already has, but not as a whole copy: longer 75, partial 30, unclear 52. Their `same_as` is most often a Heichal Drive file (35), chasidut.net (30), a Mayonei Drive file (28), another Heichal video (20) or HM (19). They are in R2 and in the data like every other upload; the question is whether each one is a second copy of a class we have, a longer or shorter cut of it, or a different class.

- **Which:** the rows of `data/youtube/audio_pass/` whose `match.verdict` is `longer`, `partial` or `unclear` (`match.same_as` is the closest recording, `match.others` the rest, `match.extra_s` the audio only the video has).
- **How (owner, 2026-12-26):** resolve them later from the transcripts, not by ear. Until then they stay uploaded.
- **A confirmed duplicate is deleted (owner, 2026-12-26):** when the transcripts confirm that a flagged video is the same class as a recording the archive already has, delete its R2 object and mark its row held (`skipped_copy`, `same_as` the recording), as the audio pass does for a `same` verdict. The same goes for a flagged file copied from the Drive (`data/audio/files/` `match_verdict` `longer`, `partial` or `unclear`): this matters most for side sources like this one, whose copies of a class the archive has add nothing. A video that is *longer* than the archive's copy is the exception: it becomes the main recording (INGESTING.md section 2, "The longer version is the main one").

```
python -X utf8 -c "import sys; sys.path.insert(0,'ytchassidus/scripts'); import shards; [print(r['n'], r['video_id'], r['match']['verdict'], r['match']['same_as'], r['match']['score']) for r in shards.read_shards('heichalmonsey/data/youtube/audio_pass') if (r.get('match') or {}).get('verdict') in ('longer','partial','unclear')]"
```
