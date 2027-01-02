# The bulk transcription run, from a Claude Code cloud session

For the owner (first part) and for the cloud session that carries the run (second part). Decided by the owner on 2026-12-22: the run is controlled from a Claude Code cloud session, not from his PC and not from Kaggle.

**What happens.** Rented computers with GPUs (Vast.ai) transcribe the archive's recordings. A small program, the *controller*, runs in the cloud session: it rents them, gives them work, checks each transcript, puts it in the public storage (R2) and gives the computers back. Everything it needs to know is kept in R2, so the session can fall asleep, crash or be replaced at any moment. The computers go on by themselves for up to 6 hours and end by themselves; the next start collects what they did.

**First run, `r1`:** everything except HM: 27,622 recordings, 19,059 hours (the 187 transcripts made while testing are among them and are not done again), about $16–21 and 14–17 hours of work **[E]**. **Second run, `hm`:** HM, 12,403 hours, about $11–14 **[E]**, once its languages are known. **Third run, `yk`:** R' Yoel Kahn's chazaras (`yoelchazara/`, added after `r1` began): 189 recordings, 167 hours, 41 of them heard by both the Hebrew and the Yiddish model, well under $1 **[E]**. It starts after `hm` has ended: one controller holds the runs at a time. (The owner decided on 2026-12-23 not to start `yk`: the Yiddish model's text is not good enough to use.)

**Any time after, `new`:** whatever has no transcript by its own language's model: sources added since, files an earlier run set aside, and recordings whose language was corrected after they were transcribed. `python3 -P transcripts/scripts/vast/bulk_queue.py missing` counts it by source. Add `--langs he,en` to that, and to the first `go`, to leave Yiddish out. On 2026-12-30:

| | Recordings | Hours to transcribe | Cost at $0.84–0.88 per 1,000 h (what `r1` and `hm` cost) |
|---|---|---|---|
| everything | 5,412 | 4,858 | $4.10–4.30 |
| Hebrew, English and the 225 with no known language | 3,204 | 2,746 | $2.30–2.45 |

Of the 5,412, 4,853 are from the seven copied Drives and channels, 189 are `yk`, and 427 (any source) have only a transcript in another language. A recording with no known language is heard by both models, so its hours count twice.

**What happened (2026-12-30, 11:19 AM to 9:14 PM New York time).** Run `new`: 5,628 transcripts of 4,856 hours for $5.34 ($1.10 per 1,000 hours: the session slept between check-ins, and five short-lived computers each paid for their start). Set aside, "no text": `cn:49`, `cn:84`, `cn:12911` (the audio files are stubs of 4 to 109 KB; `cn:12911`'s audio was then made from the source's video, `chasidut/docs/r2.md`, and transcribed on 2026-12-31 in run `deitch`, $0.01), `dr:202302533278` (1 s), `dr:373343173888` (11 s) and `dr:755773532858` (67 minutes, and the two minutes checked are digital silence). The files run `r1` could not decode are done. Run `dub`: 22 videos whose machine dub was replaced, English, $0.02; `new` had already heard 15 of them as the dub, and those 29 transcripts are in R2 but not in `data/files/`. Run `rest`: 28 recordings whose language the new transcripts changed.

The owner allowed the credentials to be made in the cloud session itself, from the environment's `VAST_API_KEY` and R2 keys. How: write `~/vast.env` (`VAST_API_KEY=`) and `~/r2.env` (`R2_ENDPOINT=`, and as `AWS_ACCESS_KEY_ID=` and `AWS_SECRET_ACCESS_KEY=` the values of the environment's `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`; its own `AWS_*` variables are stand-ins that R2 refuses with `InvalidArgument`), run `bundle.py --out ~/bundle.txt --days 4`, and give each command `TRANSCRIPTS_RUN="$(cat ~/bundle.txt)"`. Delete the three files after the run.

### English classes a second time

**`enhe`** (owner, 2027-01-01: "go ahead and run that"): every English class that has its English transcript and none by the Hebrew model, given to the Hebrew model. What comes out is for finding the text that is read or quoted, never for showing or reading: [texts/docs/follow-english.md](../../texts/docs/follow-english.md). `python3 -P transcripts/scripts/vast/bulk_queue.py named FILE.jsonl.gz --run enhe` writes the queue and prints the hours; for a later round use the run name `enhe2` and so on with `--queue FILE.jsonl.gz`. Only classes settled as English are in it. Another 39 are possible copies of other recordings, with no settled language: for those a newer Hebrew transcript could be taken for the class's own, so they are left out.

What happened: 6,201 classes, 3,870 hours, none set aside, $4.84 ($1.25 per 1,000 hours), in 12 hours with the session awake for a few minutes every hour or so. 490 have the flag `loops`; the annotations' readers never take any of them for the class's own transcript (checked with `wanted.choose`). A queue given with `--queue` must be gzipped; the controller fails on plain lines, and the run name is then spoiled, so take another.

## For the owner

You do this once, about 5 minutes. You need your PC only for step 1.

1. **Copy the secret.** On your PC, in a terminal in the repository folder (after `git pull`):

   ```
   python transcripts\scripts\vast\bundle.py --clipboard
   ```

   It prints only an expiry date, 6 days ahead. The secret is now on the clipboard, as one long line that begins with `TRANSCRIPTS_RUN=`.
2. **Paste it in one place.** On [claude.ai/code](https://claude.ai/code), in the new-session screen, click the environment selector under the message box and add a new environment ("Add environment"; name it `transcripts`):
   - **Network access:** Limited, with "Allow package managers" checked. Under **Allowed domains**, these two lines:
     ```
     console.vast.ai
     chassidus.torahlearningtools.com
     ```
   - **Environment variables:** paste (one line), and add these two lines below it:
     ```
     BASH_DEFAULT_TIMEOUT_MS=600000
     BASH_MAX_TIMEOUT_MS=43200000
     ```
   - Save. Then copy any other text, so the secret leaves your clipboard.
3. **Press start.** Start a session on this repository with the environment `transcripts` and paste the prompt below.

**The prompt for the first run:**

```
Read transcripts/docs/run-from-cloud.md and carry out the bulk transcription run r1 as its second part says.
You may spend the Vast.ai credit down to $1 on this run, with at most 6 computers. Start it, keep it going until it is
finished, and tell me briefly whenever something needs me. At the end build the list, open a pull request (never push to
main), and tell me what it cost, how many recordings were set aside and why.
```

**While it runs.** Nothing is needed from you. To look, ask the session "status?". If it has gone quiet for some hours, write "go on" in it: it wakes up and continues. If the session is gone altogether, start a new one the same way with the same prompt; it goes on where the last one stopped. To end the run early, write "stop the run".

**Afterwards**, make a backup on your PC as in [storage.md](storage.md): `git pull`, then `python transcripts\scripts\backup.py --to "D:\Transcripts backup"`. Then delete the environment `transcripts`, or at least its `TRANSCRIPTS_RUN` line.

**For HM later:** the secret will probably have expired. Repeat step 1, open the environment's settings, replace the `TRANSCRIPTS_RUN=` line with the new one, start a session, and use the same prompt with `hm` instead of `r1`. There must be about $15 of credit at Vast first, and HM's language run must be in the repository.

### What the secret can do

| Part | Reach | Until |
|---|---|---|
| Your Vast key | Your whole Vast account: it can rent with the credit there. The program never adds credit or changes billing; the key itself could | until you delete the key at Vast |
| A storage credential | Read, list and write files under `transcripts/` in the archive's bucket. It cannot touch the audio and cannot delete. The program only ever adds; in other hands it could overwrite transcripts, which is one more reason for your backup | 6 days |
| A cleaning credential | Delete the run's own scratch folder, nothing else | 6 days |
| 60 folder credentials | One for each rented computer: read and write its own scratch folder, nothing else | 6 days |

Your long-lived storage key is not in it and cannot be worked out from it. The rented computers get only links to their own folder; the session and the computers never see each other's.

"Anyone who uses the environment can read the values" of its variables ([Claude Code docs](https://code.claude.com/docs/en/cloud-environments#set-environment-variables)), and so can the session itself. So use an environment of your own, not a shared one.

**Safer, with one more paste.** The docs recommend a *network secret* "for a key the agent proxy can attach to a request": it stays outside the session's machine, and the session never sees it. That fits the Vast key, not the storage credentials, which sign every request on the machine. To do it: in step 1 use `bundle.py --clipboard --without-vast-key`; then in the environment's settings, Network secrets, Add secret: type Bearer, Allowed websites `console.vast.ai`, value your Vast key. The `check` tells at once whether it works. (This way was tested with a stand-in for the proxy, not with the real one.)

## For the cloud session

You carry the run. All commands are from the repository's root, and all of them are safe to repeat.

```
python3 transcripts/scripts/vast/cloud.py status     # how it is doing; needs no credentials
python3 transcripts/scripts/vast/cloud.py check      # can this session run it? rents nothing
python3 transcripts/scripts/vast/cloud.py go         # start, or go on, for 95 minutes
python3 transcripts/scripts/vast/cloud.py stop       # end the run now
python3 transcripts/scripts/vast/cloud.py cleanup    # after the end
```

Add `--run hm` to each for the second run, `--run yk` for the third, `--run new` for what is still missing; without it they mean `r1`. In step 4, put the run's name where it says `r1`.

### Limits you never pass

- At most **6** computers. Never lower `--keep 1` (the dollar that stays). Never add credit or change anything in the Vast account by hand.
- **Never print, echo, log, commit or repeat `TRANSCRIPTS_RUN`** or any part of it, and do not list the environment's variables. The programs never print it either.
- Never push to `main`; never delete or replace anything under `transcripts/` in R2 except through `cleanup`.
- Do not change the settings, models or queue of a run that has begun. If something seems wrong, `stop` and tell the owner.
- Only one session at a time carries a run. A second one is refused by itself.

### 1. Check

Run `check`. It ends with `ALL GOOD`, or with one plain sentence that begins with `STOP:` and says what is missing: a domain to allow, an expired or damaged secret, a key Vast refuses. Pass that sentence on to the owner; he must change the environment and start a new session.

### 2. Start, and go on

Run `go` **in the background** with a timeout of 2 hours (7200000 ms). It starts the run, or goes on with it, for 95 minutes, and then ends by itself with a summary. When it ends, look at the last line and at `status`:

| It says | Do |
|---|---|
| `paused` or `interrupted` | run `go` again, at once |
| `finished` | go to step 4 |
| `stopped: the money ...` | go to step 4 without its `cleanup`, and tell the owner how many hours are left and that more credit is needed. When there is more, `go --again` goes on |
| `stopped on request` | someone ran `stop`. Ask the owner before `go --again` |
| `STOP: another controller holds the run until ...` | another session has it. Wait, look at `status` after that time, and run `go` only if nothing moves |
| `STOP:` anything else, or `ERROR:` | tell the owner the sentence. The computers are safe: they end by themselves |

**How often to look in.** One `go` after another keeps the run at full speed. Nothing is lost if you sleep: a cloud session's machine pauses "after a few minutes without activity" and may be reclaimed ([docs](https://code.claude.com/docs/en/cloud-environments#time-limits)), and background commands are stopped after 2 hours at most unless `BASH_MAX_TIMEOUT_MS` is raised ([docs](https://code.claude.com/docs/en/tools-reference#time-limit-for-background-commands)). The computers have 6 hours of work ahead. So **whenever you wake up, for whatever reason, run `status`, then `go`.** Look in at least every 6 hours; every 2 is plenty. If you can schedule a wake-up for yourself (`/loop`, or a cloud scheduled task every 2 hours with this environment), do.

If the machine was replaced, the repository is there again and `go` installs what it needs. After a hard end the first `go` waits up to 6 minutes, until it is certain that the controller before it is dead.

### 3. Following it

`status` shows hours done and left, money, computers, speed, the estimated finish and the last error. Tell the owner briefly: at the start, about every quarter of the way, and when something needs him. Single errors are normal (an offer that is gone, a computer that did not start): the controller deals with them. Unusual, so look closer: no progress over two `go`s with computers working; more than 1% of the files set aside; more than $1.30 per 1,000 audio hours.

What was printed is also in `~/transcripts-run.log`.

**To stop:** `stop`. A controller that is running notices within two minutes, publishes what has arrived, destroys the computers and ends. With none running, `stop` does it itself. Then `status` must say `Computers 0`. Work that was half done is done again if the run goes on.

### 4. Finish

1. `status` says `finished` (or stopped), and `Computers 0`.
2. Build the list of transcripts for git, on a branch:
   ```
   git switch -c transcripts-r1
   python3 transcripts/scripts/store.py adopt --run r1
   git add transcripts/data/files && git commit -m "transcripts: the list of what run r1 published"
   git push -u origin transcripts-r1
   ```
   `adopt` needs no credentials. It must end without `NOT TAKEN` and say that the files it fetched are the same byte for byte.
3. Open a pull request with the session's GitHub tools. In it: hours and files published, files set aside, cost, and cost per 1,000 hours, all from `status`. Do not merge it.
4. `cleanup`: deletes the run's scratch folder in R2. Only after step 2, and only when the run is `finished`: the scratch folder is what a stopped run goes on from.
5. Tell the owner: the pull request, the cost, what was set aside, and that he should now make his backup and remove the secret.

### Audio that was replaced

A published transcript is never written over, and a recording that has one counts as done. When the audio at an address was replaced (YouTube's machine dubs, 2026-12-30), give the run a queue of its own and a second file name: `TRANSCRIPTS_TAKE=2 python3 transcripts/scripts/vast/cloud.py go --run dub --queue FILE`. Keep the variable on every `go` of that run. The new files end in `-take2`; readers take the newest in the recording's language. If Cloudflare may still hold the old audio, add a query string to the queue's URLs and compare `audio_bytes` in `data/files/` with the source's table.

## How it stays safe

| What could go wrong | What happens |
|---|---|
| The session sleeps, or its machine is lost | The computers work off what they have (up to 6 hours), send it to R2, wait 13 minutes for more, and destroy themselves. The next `go` publishes all of it. They destroy themselves only when R2 has confirmed the checksum of everything they sent |
| The session never comes back | The computers work off their 6 hours and end by themselves: about $1.30 each, $8 for all six, of which about 5 cents each is for waiting. Never more than was set aside for them when they were rented. Nothing of the work is lost: it waits in R2, and any later `go` collects it, also with a new secret |
| Two sessions at once | A lease in R2, renewed every minute, runs out after 5. The second one is refused; one that wakes up late finds its lease gone and stops without touching anything |
| The money | A computer is rented only if, with every live one running to its own time limit, more than $1 would still be left. Each has a timer of its own that destroys it |
| A rented computer lies | It can write only to its own folder. What it sends is checked: only recordings it was given, only by the right model, in the right form. The controller packs and publishes, under a free name, never over a file, and reads the size and checksum back. Only then does a recording count as done |
| A computer dies, is slow or silent | What it had not finished goes back into the queue; it is destroyed and not rented again |

**What sleeping costs [E]**, from a simulation of the first run with measured speeds and prices ($0.20 an hour, 240 hours of audio an hour):

| Session | Time | GPU cost |
|---|---|---|
| always awake | 17 h | $16.3 |
| 95 minutes awake, 4 hours asleep | 17 h | $16.8 |
| 95 minutes awake, 10 hours asleep | 25 h | $16.9 |
| 20 minutes awake every 6 hours | 24 h | $16.8 |

With only 1.5 hours of work ahead, sleeping 4 hours at a time took 28 h and $17.9. More than 6 hours ahead gained nothing. Start-up traffic, about 2 cents an instance, comes on top.

## Tested on the real services, 2026-12-22

124 hours of audio in two runs, 187 transcripts, for **$0.24**, everything included. All 187 are published, listed in `data/files/`, and passed `backup.py`.

1. **Killed and taken over at once** (`e2e1`, 60 h). The controller was killed with two computers working. A second one, started 20 seconds later, was refused until the dead one's lease ran out; meanwhile the computers went from 5 to 40 hours done. The next controller, with an empty working folder, collected them, wrote the 16 list entries the dead one had not come to, and finished.
2. **The session dies and nobody looks** (`e2e2`, 64 h). From a fresh clone, with an empty home folder, no boto3, and all traffic through a proxy that blocks every domain but the ones above, `cloud.py go` installed what it needs, rented two computers and was killed at 4 hours done. The computers did the other 60 hours by themselves, sent them, and destroyed themselves: one 3 minutes after its last piece of work, the other after waiting 13 minutes for more. Then another fresh clone with an empty home ran `go`: it collected everything and finished in 20 seconds.
3. **The network.** Behind that proxy the programs asked only for `console.vast.ai`, `chassidus.torahlearningtools.com`, `<account>.r2.cloudflarestorage.com`, `pypi.org` and `files.pythonhosted.org`; the last three are in the cloud's default list. They use the proxy and the machine's own certificates (`test_network.py`).
4. **In simulation** (`test_controller.py`): the controller killed at 8 different rounds and at 15 different writes to R2; answers from Vast that get lost; computers that die, hang, fall silent, are slow or send garbage; results for recordings a computer was never given; R2 out of reach; the money running out. Each time every recording was published once, nothing was left running, and the dollar was kept.

Not tested: a real cloud session, because only the owner can put the secret there; and more than two computers at once with this controller.

## Other places it could run

The controller needs only Python, HTTPS and the secret, so the same commands work on any computer (`controller.py`, `--bundle FILE`). GitHub Actions would work too, with the secret as a repository secret; nothing is prepared for it. Kaggle was considered for the bulk run and dropped: its [Acceptable Use Policy](https://www.kaggle.com/aup) counts "server farming" and "activity unrelated to ML data science" as abuse, and the language runs need that account. Since 2026-12-30 it does the few new classes of a resync ([kaggle-full.md](kaggle-full.md)).
