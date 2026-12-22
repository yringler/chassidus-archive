# Full transcripts on rented GPUs (Vast.ai): measured speed, cost, quality, and how to run it

Measured 2026-12-22 on the owner's Vast.ai account. This replaces the rental estimates in [runbook.md](runbook.md). **[M]** is measured here; **[E]** is worked out from measurements. Code: [../scripts/vast/](../scripts/vast/); where the files are kept: [storage.md](storage.md).

## In short

- **The whole archive (31,462 h, each recording once) costs about $27–35 [E]** at the prices of 2026-12-22, bandwidth included. The base figure is $0.85 per 1,000 audio hours × 31,462 h, plus up to 30% for start-up, slow hosts, retries and the rows whose language is unknown.
- **What is left of the $25 ($23.71) transcribes about 21,000–27,000 h [E]**, two thirds to 85% of the archive.
- **Time: about a day with 6 GPUs, under 2 days with 4 [E].** One RTX 5070 Ti hears about 245 h of audio an hour **[M]**.
- **Settings:** float16, beam 5, batch 16, VAD on, one GPU process fed by 4 CPU processes, looping chunks decoded again, a time for every word. Nothing faster was good enough (below).
- Pick a host by measured dollars per audio hour, not by card. A 4090 costs about 50% more per audio hour than a 5070 Ti. Two hosts with the same card can differ by a third, so the runner measures each host and leaves the slow ones.

## What the archive holds

`bulk_queue.py stats`: 52,617 recordings, 31,462 h, 908 GB (29 MB an hour). That is the archive's counted total (31,459 h) to within 3 h: 31,325 h of targets, plus 137 h of chasidut.net and channel items that may be copies of an archive recording (tier B). The target list leaves those out, the archive's total counts them, and a transcript of both sides settles them. Left out: copies inside a cluster, recordings inside a longer version (`copy_of`), stubs and deleted items.

| Language | Hours |
|---|---|
| Hebrew | 10,833 |
| Yiddish | 7,281 |
| English | 4,526 |
| not known yet | 8,822, of which 8,473 HM (the language run on Kaggle was still reading HM) |

Estimates below count the unknown hours as Yiddish, the slowest language. A row with no language gets both the Hebrew and the Yiddish model, which doubles its cost, so **start HM only after its language run is in**.

## Speed and price per GPU [M]

30 recordings (10 per language, 26–49 min, 10 speakers per language), the first 20 minutes of each, so 10 h of audio. Speeds are × real time. `$ per 1,000 h` is for the mix above (35% Hebrew, 50% Yiddish, 15% English) at the cheapest and the median usable offer at 16:08 UTC, storage and bandwidth included. "Usable" means a verified host, reliability ≥ 0.98, ≥ 5 cores, ≥ 200 Mb/s, bandwidth ≤ $0.01/GB, and not in China, Russia or Iran.

| GPU | he | yi | en | $ an hour | $ per 1,000 h | Offers |
|---|---|---|---|---|---|---|
| RTX 5070 Ti | 296 | 245 | 264 | 0.20–0.25 | **0.86**–0.99 | 10 |
| RTX 5080 | 367 | 302 | 330 | 0.27–0.33 | **0.83**–1.08 | 5 |
| RTX 5070 | 175 | 176 | 198 | 0.13–0.19 | **0.83**–1.21 | 8 |
| RTX 5060 Ti | 149 | 126 | 135 | 0.08–0.18 | **0.81**–1.45 | 7 |
| RTX 3060 12 GB | 90 | 74 | 80 | 0.06–0.07 | **0.84**–0.96 | 11 |
| RTX 4060 Ti | 130 | 104 | 115 | 0.09–0.14 | 0.88–1.32 | 9 |
| RTX 3080 | 177 | 155 | 165 | 0.14–0.15 | 0.94–0.99 | 6 |
| RTX A4000 | 149 | 117 | 128 | 0.09–0.12 | 0.96–1.05 | 4 |
| RTX 3090 (3 GPU processes) | 227 | 185 | 205 | 0.20–0.27 | 1.08–1.37 | 10 |
| RTX 5090 | 545 | 461 | 507 | 0.46–0.59 | 1.08–1.22 | 11 |
| RTX 4090 | 358 | 307 | 337 | 0.39–0.49 | 1.26–1.57 | 18 |
| RTX 4060 8 GB | 108 | 87 | 95 | 0.09 | 1.0 | 0 then |

- 99 usable on-demand offers at once, enough for any fleet this job needs. The 6 best together: 1,250×, $0.84 per 1,000 h, the archive in 1.05 days.
- The earlier paper estimates (blended speed) held up: RTX 3060 81× against 80× measured, 3080 163 / 164, 3090 192 / 201; the 4090 is faster than thought, 259 / 328, though still dear.
- **Hosts differ.** An RTX 5070 in France spent 48 s of GPU time on the Hebrew sample, one in Canada 64 s. The 5070 row is the slower one.
- **Yiddish is 15–20% slower than Hebrew** (more tokens a minute), not half the speed as the earlier estimate had it.
- **Interruptible** instances cost 10–45% less, but the one tried (a 5070 Ti at 15% above the minimum bid) was outbid after 3 minutes of work. The 9 transcripts it had finished were already home. Only worth it when minutes of start-up do not matter.

## Settings [M]

`fp16-beam5-b16-vad2-words-repair` is the name of the recommended set in the file names.

On the RTX 5070 Ti (one GPU process, 4 CPU processes) unless noted. `Words changed` is the word difference from beam 5 / float16 on the same card: not an error rate, because the reference has errors too. **The noise floor**: the same settings on two different cards already differ by 2.0–2.5% (he), 5.0–5.3% (yi), 0.7–1.0% (en), from rounding alone.

| Setting | Speed he / yi / en | Words changed he / yi / en | Verdict |
|---|---|---|---|
| **beam 5, float16, batch 16** | 296 / 245 / 264 | reference | use |
| beam 3 | 309 / 261 / 277 | 4.9 / 9.1 / 4.5% | 5% faster; twice the noise floor |
| beam 2 | 315 / 270 / 283 | 7.2 / 12.7 / 6.3% | no |
| beam 1 (3090) | +13% | 11.4 / 18.0 / 9.2%, twice the loops in Hebrew and English | no: hurts Yiddish most |
| int8_float16 (3090) | +1% | 9.0 / 19.4 / 5.0% | no: no gain |
| batch 8 / 32 | 277 / – ; 298 / – (he) | 1.0% ; 1.3% | no effect |
| 2 GPU processes | 287 / 236 / 255 | 0 | no gain; on an 11–12 GB card 3 processes run out of memory |
| VAD (speech finder) off | 291 / 256 / 287 | 27.6 / 48.6 / 27.0%, and 4–13% fewer words | no: speech is lost |
| Timestamp tokens | 285 / 240 / 254 | 11.0 / 25.7 / 10.6%; Yiddish loses 13% of its words | no |
| **Word times by alignment** | 3–6% slower | **0** (the text is untouched) | use |
| **Repair of loops** | ~1% slower | 0.2 / 2.4 / 0.8%, no loops left | use |
| Flash attention | – | – | not in the CTranslate2 4.9.4 wheels |

**Why the CPU processes.** Decoding the mp3, finding speech and computing the spectrogram take 12–40 s of CPU per audio hour. With everything in one process the GPU waited a third of the time (3090: 66% busy, 177×). Four CPU processes in front of one GPU process keep it 85–95% busy with 4 GB of memory, so 8 GB cards work too.

**Loops.** The library's batched mode never retries a chunk that repeats itself, unlike its ordinary mode. Whisper's own loop test (compression ratio over 2.4) is also **wrong for Hebrew letters**: they take two bytes each in UTF-8 and compress better, so half of all ordinary Yiddish chunks fail it, and [bakeoff.md](bakeoff.md)'s "19 of 22 Yiddish openings loop" mostly counted good text. With one byte a letter, plus a count of repeated three-word runs (`worker.is_loop`), real loops are 0.3–0.6 an hour in Hebrew, 3–4 in Yiddish and 1 in English on the sample, and 11 an hour (one chunk in ten) in the older otzer Yiddish of the big batch. They are decoded again with repetition forbidden (5 of 3,163 still looped), and the segment is flagged. A flagged segment is the weakest text there is.

**What the text is like.** Hebrew and English read well, though names and quotations are often misspelled. Yiddish is readable for teaching speech and poor for old recordings, crowds and quotations: it writes Lashon Kodesh as it sounds. Nothing here measures accuracy against a human transcript; there is none.

## Times [M]

Every word has a start, a length and a probability. Phrases end at sentence marks, at commas once they are 3 s long, and at every pause of 1 s or more.

| Check | Result |
|---|---|
| Decoded position against an exact seek, 59 files, 5 points each | 0.000 s at every point: no drift, no constant offset. All 59 are constant-bitrate |
| The phrase's first words found again in a 12 s clip, cut by another decoder and transcribed alone (`time_check.py clip`) | 66 phrases found, from 11 recordings, the longest 205 min: median error **0.10 s**, 90% within 0.41 s, worst 1.2 s; median offset −0.01 s; past the first hour (21 phrases) 90% within 0.23 s, so no drift. By language, median and 90%: he 0.12 / 0.73, yi 0.07 / 0.23, en 0.13 / 0.55. (One more reading, 2.77 s, was the check matching an earlier repeat of the same words.) About half of the Hebrew and Yiddish phrases could not be looked up, because a clip on its own was written with other words |
| Phrase starts after a pause, against the loudness of the audio itself (`time_check.py onset`) | 6,169 starts: he 0.26 s early, yi 0.29 s early, en 0.15 s early (medians); 90% within 0.40–0.46 s, worst 1.4 s |
| Chunks where alignment failed | **0 of 22,968**. If one fails, its segment keeps the chunk's times, has flag 2, and the file counts it in `chunks_no_times` |
| Segments over 30 s | 2 of 175,219, both a word stretched over singing or hum, fixed since: a word is at most 4 s, and a speech clip over 30 s, of which the model hears only the first 30, is split. The earlier version's segments of up to 415 s came from cutting phrases before the removed pauses were put back |
| Segments with too many or too few words for their length (flag 4) | 239 of 175,219 |

- Starts after a pause are about a quarter of a second **early**, because the speech finder keeps a little silence before speech. That is right for "play from here", so it is not corrected.
- **A browser's own seek can be further off than the transcript.** Chrome seeks in an mp3 by a table in the file, or by file size when there is none. On 57 of 59 files it lands within 0.1–0.3 s, but on 2 otzer files with no table (`rid:1006726`, `rid:1005314`) it drifts to 8–9 s by the end. This is a matter for the players, not for the transcripts.

## End to end [M]

| Step | Time |
|---|---|
| Image pull until the instance runs | 32 s – 5 min, not billed as GPU time |
| Packages (`uv`) | 9–80 s (plain `pip`: 224 s) |
| Three models from Hugging Face, 4.8 GB | 20–70 s on a good line; three hosts crawled at about 1 MB/s or less and were dropped |
| Ready to work | 63 s – 7.5 min, usually 2.5–4 |
| Bandwidth per instance before any audio | 6.6 GB, about 2 cents |
| Audio from our R2 | 14–20 MB/s per connection |
| Audio from otzer's server | 2 MB/s per connection |

**Downloads are not a limit.** A GPU at 250× reads 2 MB of audio a second. Files are fetched ahead, so the GPU never waited for one.

**HM's server.** HM's 24,995 files (330 GB) sit on Cloudflare R2, which charges its owner nothing for traffic and a fraction of a cent for the requests: the whole job is not a burden on it. The runner keeps to **1 request a second for all machines together**, half the limit in `chassidus/raw/README.md`. At 1,250× the whole fleet needs only about 0.7 files a second, so politeness does not slow the job. HM was not load-tested, because the Kaggle language run was using it; only two HM files were fetched, at 14 MB/s. **Do not run HM here while the Kaggle run is reading it.**

## The sustained run [M]

165 recordings (the 102 held rows, 28 calibration classes, 5 evening recordings, 30 sample classes) with one or two models each, 302 transcripts, **211 h of audio in 53 minutes on one RTX 5070 Ti: 240× real time** including every wait, with word times and repair. No row failed. The GPU was 86% busy and 1.8 CPU cores were in use.

**All in, from rental to destruction, it was billed $0.21: $1.00 per 1,000 audio hours** (GPU $0.174, bandwidth $0.029, disk $0.006), on a $0.187/h host. The same work on the cheapest usable 5070 Ti would have been about $0.80.

That is where the archive's range comes from **[E]**: 31,462 h at $0.85 (today's best offers, long runs) is $27; at $1.10 (average hosts, restarts, some rows with two models) it is $35. If HM is transcribed before its languages are known, add about $8 for its second model.

## Ledger

| What | GPU | Billed |
|---|---|---|
| smoke tests, crash and self-destroy tests (4 instances) | RTX 3060, 5070 | $0.084 |
| settings sweep | RTX 3090 | $0.105 |
| settings sweep and quality | RTX 5070 Ti | $0.092 |
| speed: 5070 (4 hosts), 4060 Ti (2), 3080 (2), 4090, 5090, 5080, 4060, 3060, 5060 Ti, A4000 (2) | as named | $0.567 |
| test batch, old format (interruptible, then on demand) | RTX 5070 Ti ×2 | $0.131 |
| test batch in the final format, 211 h | RTX 5070 Ti | $0.210 |
| three evenings and four long recordings, 15 h (2 hosts) | RTX 5070 Ti ×2 | $0.037 |
| rerun of the files with hum, 16 h (2 hosts) | RTX 5080, 5070 Ti | $0.060 |
| **Total, 29 instances** | | **$1.29** of the $5 allowed |

Balance: $25.00 before, **$23.71** after. Per instance: `run.py ledger` (its estimate runs within a few cents of Vast's bill). Over a quarter of the bill is bandwidth: the 6.6 GB of packages and models that every short test downloads again.

## Runbook: the bulk run

Everything runs from the repository's root on the owner's PC, which must stay on, awake and online: results come home to it all the time. The key is read from `~/vast.env` and never leaves this PC. Raw output goes to `~/vast-transcripts`.

1. **Update the data and the queue** (after HM's language run is built into `data/lang/`):
   ```
   python -P transcripts/scripts/vast/bulk_queue.py stats
   python -P transcripts/scripts/vast/bulk_queue.py write C:/Users/ybrin/vast-transcripts/queues/full.jsonl
   python -P transcripts/scripts/vast/bulk_queue.py split C:/Users/ybrin/vast-transcripts/queues/full.jsonl --machines 6
   ```
   The order inside each part is: held, to settle and possible copies, transcript-priority, unknown language, Yiddish, Hebrew, English. `--first` and `--hours` cut a smaller queue; `split` shares each server's request limit between the machines.
2. **Look at the market**: `python -P transcripts/scripts/vast/run.py offers` (best value first).
3. **Start one runner per part**, each in its own window:
   ```
   python -P transcripts/scripts/vast/run.py go --run full-1 --cap 25 --max-1000h 1.1 --minutes 720 --queue .../full.1.jsonl --plan .../plan.1.json
   ```
   `--cap` is the most the whole ledger may ever reach, this tuning included. A rental whose worst case would pass it is refused. `--minutes` is the instance's hard life. Start the windows a minute apart, or two will try to rent the same machine.
4. **When a runner stops** (host lost, too slow, time up), run the same command again. It skips every recording already in `recordings/`.
5. **Pack and upload** with `store.py` ([storage.md](storage.md)), then back up. A recording counts as done only when it is verified in R2.
   The test batch's files (`vad`, not `vad2`, in the name) are done again by a bulk run, about 200 h, 20 cents, so that the archive has one kind of file.
6. **At the end**: `run.py ls` must say `total 0`. `run.py down` destroys everything. `run.py ledger` shows the spending.

**What keeps money and work safe**, each one tested on a real instance:

- *Teardown.* The runner destroys the instance on every way out and keeps asking until the API no longer lists it. A separate process on this PC does it at the time limit if the runner is dead. (The first version of that process died together with the runner; it is now started outside the runner's process tree.) A timer **inside** the instance does it if this PC is off, using the instance-only key Vast puts in every container: one instance destroyed itself 73 s after starting, with a limit of 75 s.
- *Work comes home first.* Finished transcripts are fetched every 15–20 s and written as one file per recording. Before an instance is destroyed, checksums of its output are compared with the copies here and every file is read back.
- *No credential of ours travels.* The instance gets public audio URLs, the worker script and a one-purpose SSH key's public half. Nothing is registered on the account.

## Quality of the held rows: 102 otzer recordings

Rows otzer files under Yiddish and the audio detectors called Hebrew ([language.md](language.md#held-the-sources-own-yiddish-against-audio-hebrew)). All 102 were transcribed in full (73.5 h) by both models, with 28 classes of known language as calibration. Each 30 s chunk is judged alone: Yiddish speech, spoken Hebrew, or neither (text read in Lashon Kodesh). Rule: `scripts/vast/settle_lang.py`; table with a quote per row: [../data/held_language.jsonl](../data/held_language.jsonl) (columns in [../data/README.md](../data/README.md)).

| | Verdict |
|---|---|
| **Yiddish** | **98** (71 h). The teacher speaks Yiddish throughout: a median 86% of chunks, at least 28% in every third of every recording, spoken Hebrew 4%, reading 10%. So the catalog is right, and the detectors were misled by the Lashon Kodesh |
| **Hebrew** | **1**: `rid:1004867` (שער היחוד והאמונה פרק ט'). No Yiddish chunk in 85, plain Hebrew teaching (`אני לא מבין מה שאתה שואל. אתה צוחק, אדוני`). Here the audio is right and the catalog wrong |
| **Not settled** | **3**: `rid:1002661` and `rid:1002666` mix both languages (54% / 36% and 35% / 26%); `rid:1001990` is 86 s long and only reads the maamar |

*Calibration:* 11 of 12 known Hebrew classes come out Hebrew, with at most 3% Yiddish chunks; all 16 known Yiddish classes come out Yiddish, with 74% or more. The twelfth Hebrew class, `rid:1006698`, really changes: its last third is 89% Yiddish. No class was put on the wrong side.

**Suggested rule** for held rows still to come (HM): keep the source's Yiddish. 98 of the 99 rows that could be settled confirm it.

**A loss found on the way, and fixed.** In 3 of these 165 files the speech finder threw away 75–97% of the speech. Electrical hum below 60 Hz, which most speakers do not play, held 96–97% of the sound's energy and hid the voice from it. The hum is now filtered out first (`rid:1012862`: 115 words before, 4,135 after). One badly degraded file (`rid:1013040`) is refused without any hum, so where the finder accepts under 60% of a file that is not quiet, the rest is transcribed too, flagged (8), and kept only above a confidence of −0.8 (202 → 3,513 words). Three normal files gave exactly the same words before and after; files with little speech change more (34–55% of the words in three hard recordings), because their chunks are cut elsewhere: the text of a hard recording is that unstable. Of 60 random recordings, 1 had such hum.

## Three evenings

What the longer version holds and the other lacks, from the Yiddish transcripts. Where no words were heard the sound is loud, not silent, so it is singing. The voices were not compared: "the same farbrengen" is by the subject.

| Recording | Stretch | What it is |
|---|---|---|
| c-4on | 0:00–2:34 | A niggun (sung syllables only) |
| | 1:11:29–1:29:25 | More of the farbrengen: after a niggun (from about 1:07) Reb Yoel goes on, on the Alter Rebbe, the Baal Shem Tov and revealing Elokus, to the end |
| y-it | 0:00–1:45 | No speech: a niggun before he begins. Everything he says is in HM 12164 as well (its words match minute by minute, with short pauses cut) |
| y-2ud | 1:32–1:46 | HM 12195 (Reb Leibel Altein's part), word for word |
| c-auc | 0:00–1:34 | The opening of the talk (on great chassidim) |
| | 47:41–2:29:02 | More of the farbrengen, about 100 minutes in Yiddish with some English: stories of the Rebbe, Moshiach, emunah, tefillin, with questions from the listeners; singing around 0:48–0:52 and 1:27–1:37 |
| c-5pq | 0:00–27:33 | The beginning of the farbrengen: Rosh Hashana, Torah and mitzvos, kavana; from about 22:00 a niggun |
| | 1:34:27–2:02:12 | Five minutes of a niggun, then more of the farbrengen (davening, a letter of the Alter Rebbe, the Mitteler Rebbe), ending with a niggun |
| y-v7 | 44:00–49:06, 1:14:03–1:18:20 | Niggunim, with a few words between |
| | 2:32:49–2:35:38 | A minute of talk, then a niggun |
| | 3:06:00–3:17:33 | A niggun of about nine minutes, then the farbrengen goes on (a story of the Kotzker on saying a bracha) |

`scripts/vast/overlap.py A.json B.json` does this comparison for any pair: which minutes of one recording's words are found in the other. It is the tool for the rest of `event_parts.to_settle`.

## What to transcribe first [E]

1. **Everything but HM, 19,059 h, about $16–21.** It fits in the $23.71 that is left, and nothing in it waits for the language run. Its queue begins with what answers open questions: the possible copies and `event_parts.to_settle` groups, then the [transcript-priority](../../unified/docs/transcript-priority.md) rows, then the rows with no language, then Yiddish, Hebrew, English. If the money ends early, the most useful part is done. `bulk_queue.py write ... --not-host media.heichalapp.com`.
2. **HM, 12,403 h, about $11–14**, once its languages are known. This needs about $5–10 more credit.

## For later

- Yiddish and Hebrew accuracy against a human transcript: an hour of each, corrected by someone, would tell what the numbers here cannot.
- The Hebrew model on Yiddish classes (it spells Lashon Kodesh correctly) doubles the cost of those rows; not recommended for all of them.
- HM's language run must finish first (see above).
