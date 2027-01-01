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
- **The later list** (owner, 2026-12-24): some teachers taught the whole Tanya many times. `config/later.json` names them, the series that are read in the normal order, and why. The unread recordings of the others are in `wanted/later/` (batches `l00001` and on): `prepare` leaves them out of their first batch, and `prepare --batch l00001` reads them, only when the owner asks. `wanted.py --write` puts new transcripts of those series there by itself.
- **A broad run** (owner, 2027-01-01: across many teachers, seforim and kinds, farbrengens too, not in batch order): `pick.py --hours 700 --shares 4 --write` picks from the unread batches and writes `wanted/picked/p00001.json` and on; commit them in the private repository. Share 1 of 4 reads `p00001`, `p00005` and so on, in order, with `prepare --batch p00001`. Each pick is the recording whose teacher, sefer, kind and series have had the fewest hours so far, with a tenth of what was read before; inside a series it goes in order. So the list is broad from the start, and a run can stop after any batch. The weights are at the top of the script. `--leave` names batches that other sessions are working on. Run it without `--write` first: it prints the hours of each kind, sefer and teacher. `--list FILE` gives out recordings the owner asked for by name instead, in the order of the file, also from the later list. First use, 2027-01-01: the 247 Hebrew classes on that list that Today's Tanya points to (`he` of the built `calendar/tanya-yomi.json`), the coming days first.
- `job.py status` counts what is done, skipped and failed. `--again` redoes jobs that are marked done, skipped or failed.

## What reading costs, and how to size a run

Measured 2027-01-01, in four sessions at once with instructions v1.2 and Opus: **954 recordings, 507 hours and 53.2 million subagent tokens took the week's usage from 18% to 41%.** It was a week of doubled usage, and nothing else of any size was running.

| For one point (1%) of the week's usage | Doubled week (measured) | Normal week (half of it) |
|---|---|---|
| Subagent tokens | 2.2 to 2.3 million | 1.1 to 1.15 million |
| Hours of audio, batches in order | 22 | 11 |
| Hours of audio, a broad run (`pick.py`) | 18 | 9 |
| Batches of 25 hours | 0.7 to 0.9 | 0.35 to 0.45 |

Two measurements, both on 2027-01-01 in a doubled week:

| Run | The percentage | Recordings | Hours | Subagent tokens | Tokens an hour |
|---|---|---|---|---|---|
| Batches in order | 18% to 41% | 954 | 507 | 53.2 million | 105,000 |
| Broad run (most of `pick.py`'s lists p00001 to p00032) | 46% to 85% | 1,268 | 709 | 86.8 million | 122,000 |

Two small features of the sites were built during the second run, so the reading alone cost slightly less than it shows.

- **Count hours, not recordings.** Cost follows the length of the audio: about 105,000 tokens an hour. A broad run (`pick.py`) costs more, about 122,000, because more of its classes are short and every reader carries the same instructions. Batches are cut at about 25 hours, so one is 2.6 to 3.1 million tokens: 1.1 to 1.4 points of a doubled week, twice that of a normal one. It can be 13 long classes or 130 short ones.
- **Batches differ.** In one of the four sessions, five batches ran from about 96,000 to 132,000 tokens an hour. The dearest had 64 daily classes of 20 to 29 minutes, each too long to share an agent; 130 shorter ones, read several to an agent, were the cheapest. Long farbrengens were in between: they are read in windows and need a card afterwards.
- **To size a run:** (the percentage to stop at − the percentage now) × the hours for one point = the hours to read. Divide by 25 for the batches, and share them between the sessions. Leave a few points for corrections and for the other work of the week.
- **To measure again:** take the percentage from the usage page, run, let every session stop, then take it again. Agents that are still reading are not all counted yet. The page shows whole points, so each reading can be off by half a point: measure over 10 points or more. Note the recordings, the hours (the `dur` of the batch's rows) and the `subagent_tokens` each agent reports. Do it again when the instructions, the model or the plan changes, and replace the figures here.
- **Ratings cost much less.** On 2026-12-31, rating 6,468 finished classes from their notes and the 754 texts took about 3 points of the same doubled week (13% to 16%), for about 15 million tokens. That is more tokens for a point than reading gives, so don't use the table above for ratings.

## Transcripts with problems

Readers find transcripts that are in the wrong language, unreadable, or end long before the audio. They are kept in one list, which is also the queue for transcribing again (owner, 2027-01-01):

```bash
python3 annotations/scripts/problems.py            # counts
python3 annotations/scripts/problems.py --write    # problems/transcripts.jsonl in the private repository
```

Run it after each reading run and after new transcripts are in `transcripts/data/files/`, and commit the list. It is made from nothing each time, out of four sources (`method` says which): `grade` (skipped by `prepare`), `reading` (the current result), `excerpts` (`transcripts/data/lang_check.jsonl`, only for recordings nobody has read and that have no newer transcript), and `reported`.

**To report one, or correct the list,** add a line to `overrides/problems.jsonl` there: `{"qid", "kind", "by", "at"}`, and where known `seems`, `spans`, `text_ends`, `note`. It goes over what the script finds. Kind `fine` takes a recording off the list (with `"of": "ends_early"`, only that finding), `listen` asks for a person's ear. Don't keep such findings in chat or notes.

| `kind` | When | What a second transcription needs |
|---|---|---|
| `wrong_language` | skipped for it, or 60% of the recording lies in garbled stretches whose note names another language | the whole recording with the model for `seems` |
| `unreadable` | loops or hardly any words, score 1, or no card could be written | find the cause first: another language, bad audio, singing |
| `ends_early` | the outline ends before 70% of the audio | measure the loudness of the end first. All 41 on the first list were blank tape, with complete transcripts, and were marked `fine` |
| `part_language` | 20 to 60% as above, mostly the Rebbe's words in Yiddish played in an English class | only `spans`, with the model for `seems` |
| `garbled` | half of the recording is garbled, and nothing above fits | last: a better model |

A recording has one line, under the first kind that fits; the rest are in `also`. `transcribed_as` is the language the model was told, `seems` the one that was heard (null: not known), `archive_lang` the catalog's. `transcript` and `new_transcript` are R2 keys. `todo` is `transcribe`, or `read_again` once there is a newer transcript (in the language of `seems`, where that is known): then `prepare --again` reads it. `wait_yiddish` is a recording that needs the Yiddish model: none are made again until the better one is ready (owner, 2027-01-01). When it is, change that one line in `problems.py`. For `part_language` that is so once any whole transcript in that language is there.

What it gets wrong: the language comes from a word in the reader's note ("Yiddish", "Ukrainian"), so a Hebrew class transcribed as English is found only by report; and a closing niggun can look like an early end. Nobody has listened to these. The list stays in the private repository.

## Ratings for finished recordings

A result of instructions v1.2 or later holds its ratings. Older ones are rated from their saved notes, which costs a small part of a new reading:

```bash
python3 annotations/scripts/rate.py prepare --count 1000 --work /tmp/r1      # 50 recordings for each agent; needs the private repository beside this one
python3 annotations/scripts/rate.py finish --session r1 --work /tmp/r1
```

1. `prepare` takes the next recordings that have no ratings, in a mixed but fixed order, and writes `tasks.json`. Start an agent of type `transcript-reader` with the same model for each `start`, as it stands, 20 at a time.
2. `finish` checks the answers and writes `ratings/<session>-<number>.jsonl` in the private repository. Start again the agents it names, if any, and run it again.
3. Commit `ratings/` there and push. The next build of the sites publishes them.

After any stop, `prepare` with a new `--work` folder takes only what is still missing. Use a `--session` name of its own for each session, and let one session at a time prepare: two at once would take the same recordings.

What the agents are told is [../instructions/rate_notes.md](../instructions/rate_notes.md), and the levels themselves come from [../instructions/common.md](../instructions/common.md), "Ratings", so both kinds of ratings follow one text. To change a level's meaning, change it there and test it as [plan.md](plan.md#v12-ratings-2026-12-31) tells: two readers, the same recordings, apart.

## Ratings for texts

The printed text itself, a chapter or a maamar, has the same four ratings, given from its words and kept apart from those of the classes on it. They are in [../../texts/data/ratings/](../../texts/data/README.md), in this repository: they hold no transcript and no private matter.

```bash
python3 -I texts/scripts/fetch.py && python3 -I texts/scripts/build_maamarim.py && python3 -I shaarhayichud/scripts/text.py   # the texts, which are not committed
python3 annotations/scripts/rate_text.py count                                    # how many there are and how many are rated
python3 annotations/scripts/rate_text.py prepare --work /tmp/t1 --books torah_or  # without --books: every sefer; --sample 8: that many of each
python3 annotations/scripts/rate_text.py finish --work /tmp/t1
```

1. `prepare` takes the texts that have no ratings, in the order of the sefer, about 110,000 characters (without points) for each agent. Start an agent of type `transcript-reader` with the same model for each `start` in `tasks.json`, as it stands.
2. `finish` checks the answers and saves them. Start again the agents it names, if any, and run it again.
3. To see if two readers agree: `prepare --again --sample 8` with another `--work`, start the agents, then `compare`. It saves nothing.

**Cost, measured 2026-12-31:** about 0.92 subagent tokens for each character. What the agents are told is [../instructions/rate_text.md](../instructions/rate_text.md), with the levels of `common.md`. The trial: [plan.md](plan.md#ratings-of-the-texts-2026-12-31).

## Notes on Yiddish classes

Their own script and instructions: [notes.md](notes.md#how-they-are-made).

## The test

1. `data/test_set.json` lists the 60 recordings (`scripts/pick_test.py` chose them): 20 in each language, of which 3 older classes, 6 classes on a text, 6 farbrengens and stories, 3 daily, 1 very short and 2 over 75 minutes in all. "Older" is before 5770: nearly every recording dated before 5750 is the Rebbe's own voice, which is a separate track.
2. When their transcripts are up, make a rows file for them and run `prepare --rows` once with `--model opus` and once with `--model sonnet`. Read the usage page before and after each.
3. Agents check every item against the transcripts; a person listens to 20 two-minute pieces in each language. The pass mark is in [plan.md](plan.md#4-quality).
4. Set the thresholds in `scripts/transcript.py`, `CAPPED` there, and `MODEL_ORDER` in `scripts/results.py` from what the test shows. Then set `instructions/VERSION` to `v1.0`.

Partial transcripts (the first 20 minutes) need `--partial`, and are for trying the instructions only.

## Tests of the code

```bash
python3 annotations/scripts/test_annotations.py
python3 annotations/scripts/test_notes.py
python3 annotations/scripts/test_check_repo.py
python3 annotations/scripts/test_problems.py
python3 annotations/scripts/test_rate.py
python3 annotations/scripts/test_rate_text.py
```

They need no network and no model, and include a whole run: a short class, a two-part one, a wrong answer corrected and failed, a rough transcript skipped, and two sessions pushing.

`.github/workflows/annotations.yml` runs every `scripts/test_*.py` on a pull request and on `main`.

## Checks of the private repository

```bash
python3 annotations/scripts/check_repo.py
```

`finish` checks a result against its transcript before saving it. `check_repo.py` checks what is saved, without transcripts: every file reads, has the right form, both languages and both halves, and lies where its `made` says; every `done` line has its result; every approval names one; and no saved result was changed or deleted since it was first committed. A result that was changed is right again once its first text is put back.

The private repository's own workflow (`checks`) runs it with this repository's `main`: on pull requests, every six hours, and on a push that touches anything but results and status lines. Pushes of results alone do not start it, because minutes on a private repository are counted and there are hundreds of such pushes; they are covered by the next six-hourly run, which always checks everything. So a change to the format must be merged here before results that use it are pushed, or the checks fail.

## Publish

```bash
python3 annotations/scripts/public.py --repo <private repository>                               # what config/release.json allows, to data/public/
python3 annotations/scripts/public.py --repo <private repository> --preview /tmp/preview        # every language, to look at
```

Which languages are published is the owner's decision, kept in `config/release.json` (`"en": ["en", "he"]` publishes both written languages for classes in English). Hebrew and English are on since 2026-12-23, with the notice; Yiddish is off.

**Every build of the sites publishes what the private repository's `main` holds at that moment.** The job `notes` in `.github/workflows/sites.yml` checks that repository out, runs the first command above, and hands the filtered tables and [study guides](guides.md#publishing) to the build; nothing else sees the private files. So:

- New results appear at the next deploy, **on the sites and in search alike**: the job `search` of the same workflow adds the new sections to the index that finds by meaning, which the app and people's own AIs search too ([sites/apps/search](../../sites/apps/search/README.md)). Nothing has to be run for search by itself.
- A push to the private repository starts no deploy, so **every night** `.github/workflows/notes-publish.yml` looks whether that repository has anything newer than the last deploy, and starts one if so. To publish at once: *Actions → sites → Run workflow* on `main`. Any push to `main` here that touches the sites or the data publishes too. GitHub stops nightly runs in a repository with no commits for 60 days and sends an email; they are switched on again under *Actions → notes-publish*.
- The index costs about $3 for 57,778 sections and only new ones are paid for, from the OpenRouter credit. If the credit or the key's monthly limit runs out, the job `search` fails, the sites are deployed all the same, and the next run goes on from where it stopped.
- To take a text back: switch the recording off in `config/rights.json`, or correct it in the private repository's `overrides/`, and deploy. No copy of the tables is kept in git (all recordings would be about 950 MB); the workflow's own copy is deleted after 3 days.
- The log is public, so the job shows only how many classes have notes. If the filter fails there, run the first command on your own machine to see why.

**The key.** The job reads the private repository with a deploy key: the public half under *chassidus-annotations → Settings → Deploy keys*, without write access; the private half as the Actions secret `ANNOTATIONS_DEPLOY_KEY` of this repository. Without it a pull request builds the sites with no notes, and `main` fails before it deploys, so the sites stay as they were. To change the key, replace both halves.

**Room to grow.** The filter takes about 10 seconds for 1,000 classes, so 3 to 4 minutes for the 19,000 Hebrew and English ones. Measured on 2026-12-23 with 19,000 classes (copies of the first 2,586): the data build takes 97 seconds instead of 20, the archive's build 40 seconds; explore goes from 2,934 to 20,190 files and the archive stays at about 86,000, of the 100,000 a Worker may have; no file is over the 25 MB limit.

## Not built yet

Matching to ids, moving times to a new transcript, subject reads.
