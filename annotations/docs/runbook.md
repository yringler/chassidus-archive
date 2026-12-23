# Runbook: making results from transcripts

What is run, in order. The why is in [plan.md](plan.md), the fields and rules in [format.md](format.md).

## What is needed

- This repository, and the private one (`chassidus-annotations`) cloned beside it, or its path in `ANNOTATIONS_REPO`.
- Transcripts in R2 and their rows committed in `transcripts/data/files/`. Nothing here needs a key: transcripts are read from the public address and checked against the list's SHA-256.

## A batch

```bash
python3 annotations/scripts/wanted.py --instructions v1 --langs he,en --write     # one session, then commit the private repository
python3 annotations/scripts/job.py prepare --batch b00001 --model opus --session s1 --work /tmp/b00001
```

`prepare` grades each transcript, leaves out what is done or grade D, adds the chapter of Tanya when the class reads one (`text.txt`; `--no-text` leaves it out), and writes `tasks.json`: one prompt for each agent, and beside it `start`, one line that sends the agent to the same prompt in a file (`tasks/00.txt` …). Start an agent of type `transcript-reader` (`.claude/agents/`) for each, with its `start` as it stands and the same model as `--model`; about 20 at a time. Then:

```bash
python3 annotations/scripts/job.py finish --session s1 --work /tmp/b00001
```

A reader writes `done.txt` when its files are final; `finish` leaves out a folder without it, so it can be run while others still read. It checks every result, moves times to where the copied words are, and saves the good ones. When it writes `again.json`, start those agents too (corrections, and cards of long recordings) and run `finish` again. A recording that is still wrong after its second try is marked `failed`. Then:

```bash
python3 annotations/scripts/job.py push --session s1
```

- **After any stop**, run `prepare` for the same batch: it lists only what is missing.
- **Several sessions**: each has its own `--session` name and its own batches. They push to the same branch; their files never overlap.
- `job.py status` counts what is done, skipped and failed. `--again` redoes jobs that are marked done, skipped or failed.

## The test

1. `data/test_set.json` lists the 60 recordings (`scripts/pick_test.py` chose them): 20 in each language, of which 3 older classes, 6 classes on a text, 6 farbrengens and stories, 3 daily, 1 very short and 2 over 75 minutes in all. "Older" is before 5770: nearly every recording dated before 5750 is the Rebbe's own voice, which is a separate track.
2. When their transcripts are up, make a rows file for them and run `prepare --rows` once with `--model opus` and once with `--model sonnet`. Read the usage page before and after each.
3. Agents check every item against the transcripts; a person listens to 20 two-minute pieces in each language. The pass mark is in [plan.md](plan.md#4-quality).
4. Set the thresholds in `scripts/transcript.py`, `CAPPED` there, and `MODEL_ORDER` in `scripts/results.py` from what the test shows. Then set `instructions/VERSION` to `v1.0`.

Partial transcripts (the first 20 minutes) need `--partial`, and are for trying the instructions only.

## Tests of the code

```bash
python3 annotations/scripts/test_annotations.py
```

They need no network and no model, and include a whole run: a short class, a two-part one, a wrong answer corrected and failed, a rough transcript skipped, and two sessions pushing.

## Publish

```bash
python3 annotations/scripts/public.py --repo <private repository>                               # what config/release.json allows, to data/public/
python3 annotations/scripts/public.py --repo <private repository> --preview /tmp/preview        # every language, to look at
python3 annotations/scripts/public.py --repo <private repository> --release class-notes-<date>  # publishes: a GitHub release, and data/public.json
```

Which languages are published is the owner's decision, kept in `config/release.json` (`"en": ["en", "he"]` publishes both written languages for classes in English). Hebrew and English are on since 2026-12-23, with the notice; Yiddish is off.

1. Pull the private repository, so that its results and `config/names.json` are current.
2. Run the third command with a tag that has not been used, for example `class-notes-2026-12-30`. It takes about a minute for 2,500 recordings.
3. Commit `data/public.json`. The sites take the new texts when it reaches `main` ([../../sites/docs/transcript-features.md](../../sites/docs/transcript-features.md)).

**The files are not in git.** All recordings would be about 950 MB of tables (280 MB as files), and a text in git's history can't be taken back. A release can be deleted. To take a text back: switch the recording off in `config/rights.json` (or correct it in the private repository's `overrides/`), publish again, merge, then delete the older release.

## Not built yet

Matching to ids, moving times to a new transcript, subject reads.
