---
name: resync
description: Bring the archive's sources up to date (Drives, YouTube channels, sites). Use for "resync", "what is due", "check the sources for new classes", a scheduled update run, or one lane of a run (cloud, mac, wrap).
---

# Resync

`resync/scripts/resync.py` says what is due and what is new. Each project's runbook does the ingest. This skill is the order of work. Why the sources are on the tracks they are on, and the numbers: `resync/README.md`.

Argument: none (coordinate a run), or one lane: `cloud`, `mac`, `wrap`. `status` prints the table and stops.

## Coordinate (no argument)

1. From an up-to-date `main`: `python3 resync/scripts/resync.py check`, then `plan --json`. YouTube checks need `pip install yt-dlp`. A check that FAILED is not "nothing new": run it once more, then report it.
2. Nothing in `order`: say so in one line and stop, with no pull request. The new lines in `resync/data/checks/` may be lost: the next run then only looks again.
3. Otherwise commit `resync/data/checks/` to the plan's `branch`, push it, and run the lanes in `order`, **one after the other**. Each lane is one thread or session, given: "Run `/resync <lane>` on branch `<branch>`" and that lane's jobs from the plan. If a thread can push only to its own branch, give the next lane that branch to start from.
   - `cloud`: any cloud session in the `chassidus-archive` environment.
   - `mac`: a session that works in the clone on the owner's Mac mini. From the cloud, `list_computer_folders`, then `request_computer_folder`: the owner taps Allow each time. If the Mac is offline or the request is not answered, say so, let `wrap` publish the cloud part, and leave the Mac's sources due.
   - `wrap`: last, in the cloud.
4. Report `blocked` and `owner` jobs. Never start a full recapture of a `blocked` source without the owner's word.

Never run two lanes at once: every new file is compared by audio with what the sources before it brought in, so two at a time upload the same recording twice.

## Lane `cloud`

```sh
pip install boto3 numpy yt-dlp
export AWS_ACCESS_KEY_ID=$R2_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY=$R2_SECRET_ACCESS_KEY    # R2_ENDPOINT is set
```

For each Drive in the plan (P is its project):

```sh
python3 drive-sync/scripts/sync.py --project P --dry-run              # `new` should be the plan's number
python3 drive-sync/scripts/sync.py --project P --no-crawl --max-gb 40 # again the next day if it stops at the limit
```

The log says how many archive probes it has (`archive probes: … here`). They are what a new file is compared with. At 0 the comparison still works, but it hears only about a dozen recordings a file and misses copies that were trimmed differently: say so in the pull request, and run `drive-sync/scripts/recheck.py --project P` once there are probes. A file marked `archive_error` was not compared with everything: find the host that failed, then recheck.

Then, for a copied Drive (`"audio_mode": "copy"` in `P/sync.json`; not gurari or baras), turn the new files into archive data and give them their keys ([r2-layout.md](../../../drive-sync/docs/r2-layout.md#the-move)):

```sh
python3 -I drive-sync/scripts/source_fields.py P
python3 -I drive-sync/scripts/r2_layout.py --project P
python3 drive-sync/scripts/sync.py --project P --moves-only --keep-old
python3 -I drive-sync/scripts/source_fields.py P
```

Commit per project (`git add P/data P/TODO.md`), push.

Stop and ask instead of going on when: the dry run plans more than twice the checked number; it plans deletes; over 5% of a Drive's files are `kept_deleted`; a table in `P/data/` loses rows (`rows` in its `manifest.json`). A diff in most shards is normal: one new row moves the shard boundaries.

## Lane `mac`

Follow each job's `runbook`, in the plan's order (sites, then the Drive that is mounted, then the channels: a video whose recording a Drive already gave is then not downloaded). Python from the clone's virtual environment, R2 keys from the env file outside the repository, audio in a scratch folder outside it.

- Update yt-dlp first: `pip install -U yt-dlp`. Most YouTube failures are an old yt-dlp.
- A bot check stops the channel for the day. Never work around it, and never sign in with the owner's own account (`ytchassidus/docs/audio-check-runbook.md`).
- dalfin: run `dalfin/scripts/decide.py` for the new videos and read its result before the audio step. Videos it leaves waiting go to the owner, as a list of titles in the pull request.
- After each channel of a copied source, also run the videos' part of [r2-layout.md](../../../drive-sync/docs/r2-layout.md#the-move): `plan`, `copy`, `record`, and `source_fields.py` again.

Commit per project, push.

## Lane `wrap`

1. Every playable recording needs a spoken language (the sites' `verify` fails without): `python -P transcripts/scripts/settle_open.py`, then `python -P transcripts/scripts/build.py --verdicts`, then the build of each project it settled rows for (a copied Drive: `source_fields.py P`; unified, chasidut, ytchassidus: `python -P transcripts/scripts/apply_committed.py`). Then `python3 -I unified/scripts/class_names.py`.
2. `python3 resync/scripts/resync.py tracks --apply`: moves sources between tracks by what they published. Put each move, with its numbers, in the pull request.
3. Update the counts in each touched project's `README.md` and `docs/survey.md`, and its row in INGESTING.md "Scrape points by source".
4. In `sites/`: `npm ci`, `npm run build:data`, `npm run build:mini`, then `npm run outbound:mini`: new classes change the committed `outbound.json` lists, and CI fails while they are stale. Commit them.
5. Tests: `python3 resync/scripts/test_resync.py`, `python3 drive-sync/tests/run_all.py`, each touched project's own `test_*.py`; in `sites/`: `npm ci`, `npm run build`, `npm run check:sources`, `npm run check:pages`, `npm run check:consumable`. Run what does not depend on each other side by side.
6. One pull request for the run. Its text: new classes and hours per source; copies held back; failures; teachers no archive speaker matches (`speaker_name`); new classes with no subject; speakers newly over 300 hours (AGENTS.md "Speaker mini-sites"); decisions the owner has to make; track moves. The owner merges it, and that deploys the sites.
7. After the deploy, the old staging copies can go: `sync.py --project P --reconcile`, then with `--prune`; for videos `r2_move.py delete`. Do it at the start of the next run.

Not part of a resync: transcripts, language detection and class notes for the new recordings. They have their own runs (`transcripts/`, `annotations/`). Give the number of recordings waiting for them in the pull request.
