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
python3 annotations/scripts/test_check_repo.py
```

They need no network and no model, and include a whole run: a short class, a two-part one, a wrong answer corrected and failed, a rough transcript skipped, and two sessions pushing.

`.github/workflows/annotations.yml` runs every `scripts/test_*.py` on a pull request and on `main`.

## Checks of the private repository

```bash
python3 annotations/scripts/check_repo.py
```

`finish` checks a result against its transcript before saving it. `check_repo.py` checks what is saved, without transcripts: every file reads, has the right form, both languages and both halves, and lies where its `made` says; every `done` line has its result; every approval names one; and no saved result was changed or deleted since it was first committed. A result that was changed is right again once its first text is put back.

The private repository's own workflow (`checks`) runs it with this repository's `main`: on pull requests, every six hours, and on a push that touches anything but results and status lines. Pushes of results alone do not start it, because minutes on a private repository are counted and there are hundreds of such pushes; they are covered by the next six-hourly run, which always checks everything. So a change to the format must be merged here before results that use it are pushed, or the checks fail.

## Not built yet

The public build (filter, tables), matching to ids, moving times to a new transcript, subject reads.
