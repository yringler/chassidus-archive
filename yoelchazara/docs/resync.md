# Resync

The podcast is still growing (its newest episodes were stored in December 2026); the Drive has not changed since 2014. About 10 minutes, plus the time to compare and copy what is new. The baseline is the committed `data/`, with the comparison's working files kept in R2, so a fresh clone is enough.

Needs Python 3 with numpy and boto3, ffmpeg, yt-dlp, node (only for a new calendar year), and the R2 credentials in a file outside the repository (`~/r2.env`).

```sh
S=yoelchazara/scripts
python -X utf8 $S/upload.py restore                     # raw/: envelopes, hashes and hits of every file already compared (about 1 minute)
python -I -X utf8 $S/fetch.py site                      # then feed, drive, youtube: the lists
python -I -X utf8 $S/fetch.py feed
python -I -X utf8 $S/fetch.py drive
python -I -X utf8 $S/fetch.py youtube
python -I -X utf8 $S/fetch.py heads --again             # sizes of every file: finds replaced ones
python -I -X utf8 $S/fetch.py audio --only podcast,gdrive,r2_archive,heichal   # downloads only files not compared yet, or of another size
python -E $S/match_audio.py env                         # envelopes of the new files
python -E $S/match_audio.py search                      # the new files against every file (about 25 s each)
python -I -X utf8 $S/catalog.py                         # data/items, summary, sync_state
python -I -X utf8 $S/tape_notes.py
python -E $S/match_audio.py build                       # data/audio_pairs
python -E -X utf8 $S/other_overlap.py audio             # the archive's other candidates not heard yet
python -E -X utf8 $S/other_overlap.py build
python -I -X utf8 $S/archive_ids.py                     # ids, series, links and the new files' keys
python -X utf8 $S/upload.py run && python -X utf8 $S/upload.py verify && python -X utf8 $S/upload.py build
python -I -X utf8 $S/archive_ids.py                     # again: the R2 addresses
python -X utf8 $S/upload.py state                       # keep the working files for next time
```

Then the tests (`test_rules.py`, `test_archive_ids.py`), and in `sites/` `npm run build`, `npm run verify` and the checks.

## What each step catches

- **New files** get the next numbers (`n`), a key of their own, and go through the audio comparison like the rest.
- **Files gone from a source** keep their row with `status` `removed` and `removed_seen`; their R2 copy stays and their link goes.
- **An occasion name that is not in the tables** stops `catalog.py` or `archive_ids.py` with the title. Add it to `rules.py` with a test.
- **A key never changes** once it is in `data/r2_layout/`, whatever is learned about the farbrengen later.

## What it does not

- **An episode replaced under the same address** is downloaded again (its size differs), but its old window hits stay in `raw/match/hits.jsonl` and its R2 copy is not overwritten. Delete its line from `hits.jsonl`, run `search` again, and decide by hand what to do with the copy.
- **A description edited later** is read (the feed is taken whole), but nothing reports that it changed. `git diff yoelchazara/data/items` does.
- `other_overlap.py` hears a candidate once. New recordings of his from the other sources are candidates only when their own resync has run first.

## How to check the run

- `catalog.py` prints each origin's count and how many the index does not list; compare with [survey.md](survey.md).
- `data/sync_state.json` has a new `update` entry and a new `last_capture`. Update the row in [INGESTING.md](../../INGESTING.md#scrape-points-by-source).
- `git diff --stat yoelchazara/data` should touch the last shards and the counts, not every shard.
- `upload.py verify` must say `0 do not verify` and `0 under audio/ not recorded`.
