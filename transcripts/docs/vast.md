# Full transcripts on rented GPUs (Vast.ai): measured speed, cost, quality, and how to run it

Measured 2026-12-22 on the owner's Vast.ai account. This replaces the rental estimates in [runbook.md](runbook.md). **[M]** is measured here; **[E]** is worked out from measurements. Code: [../scripts/vast/](../scripts/vast/); where the files are kept: [storage.md](storage.md).

## In short

- **The whole archive (31,462 h, each recording once) costs about $@@ARCH_LO@@–@@ARCH_HI@@ [E]** at the prices of 2026-12-22, bandwidth included. The base figure is $@@BASE@@ per 1,000 audio hours × 31,462 h, plus @@MARGIN@@ for start-up, slow hosts, retries and the rows whose language is unknown.
- **What is left of the $25 ($@@BAL@@) transcribes about @@HOURS_LO@@–@@HOURS_HI@@ h [E]**, @@SHARE@@ of the archive.
- **Time: about a day with 6 GPUs, 2 days with 4 [E].** One RTX 5070 Ti hears about 245 h of audio an hour **[M]**.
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
| VAD off | 291 / 256 / 287 | 27.6 / 48.6 / 27.0%, and 4–13% fewer words | no: speech is lost |
| Timestamp tokens | 285 / 240 / 254 | 11.0 / 25.7 / 10.6%; Yiddish loses 13% of its words | no |
| **Word times by alignment** | 3–6% slower | **0** (the text is untouched) | use |
| **Repair of loops** | ~1% slower | 0.2 / 2.4 / 0.8%, no loops left | use |
| Flash attention | – | – | not in the CTranslate2 4.9.4 wheels |

**Why the CPU processes.** Decoding the mp3, finding speech and computing the spectrogram take 12–40 s of CPU per audio hour. With everything in one process the GPU waited a third of the time (3090: 66% busy, 177×). Four CPU processes in front of one GPU process keep it 85–95% busy with 4 GB of memory, so 8 GB cards work too.

**Loops.** The library's batched mode never retries a chunk that repeats itself, unlike its ordinary mode. Whisper's own loop test (compression ratio over 2.4) is also **wrong for Hebrew letters**: they take two bytes each in UTF-8 and compress better, so half of all ordinary Yiddish chunks fail it, and [bakeoff.md](bakeoff.md)'s "19 of 22 Yiddish openings loop" mostly counted good text. With one byte a letter, plus a count of repeated three-word runs (`worker.is_loop`), real loops are 0.3–0.6 an hour in Hebrew, 3–4 in Yiddish and 1 in English. They are decoded again with repetition forbidden, and the segment is flagged.

**What the text is like.** Hebrew and English read well, though names and quotations are often misspelled. Yiddish is readable for teaching speech and poor for old recordings, crowds and quotations: it writes Lashon Kodesh as it sounds. Nothing here measures accuracy against a human transcript; there is none.

## Times [M]

Every word has a start, a length and a probability. Phrases end at sentence marks, at commas once they are 3 s long, and at every pause of 1 s or more.

| Check | Result |
|---|---|
| Decoded position against an exact seek, 59 files, 5 points each | 0.000 s at every point: no drift, no constant offset. All 59 are constant-bitrate |
| The phrase's first words found again in a 12 s clip, cut by another decoder and transcribed alone (`time_check.py clip`) | @@CLIP@@ |
| Phrase starts after a pause, against the loudness of the audio itself (`time_check.py onset`) | @@ONSET@@ |
| Chunks where alignment failed | @@NOTIMES@@ |
| Segments over 30 s | @@LONG@@ |
| Segments with too many or too few words for their length (flag 4) | @@ODD@@ |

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

**HM's server.** HM's 24,995 files (330 GB) sit on Cloudflare R2, which charges its owner nothing for traffic and a fraction of a cent for the requests: the whole job is not a burden on it. The runner keeps to **1 request a second for all machines together**, half the limit in `chassidus/raw/README.md`. At 1,250× the whole fleet needs only about 0.7 files a second, so politeness does not slow the job. HM was not load-tested, because the Kaggle language run was using it; only two HM files were fetched, @@HMRATE@@. **Do not run HM here while the Kaggle run is reading it.**

## The sustained run [M]

@@RUN@@

## Ledger

@@LEDGER@@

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
   python -P transcripts/scripts/vast/run.py go --run full-1 --cap 30 --max-1000h 1.1 --minutes 1440 --queue .../full.1.jsonl --plan .../plan.1.json
   ```
   `--cap` is the most the whole ledger may ever reach, this tuning included. A rental whose worst case would pass it is refused. `--minutes` is the instance's hard life.
4. **When a runner stops** (host lost, too slow, time up), run the same command again. It skips every recording already in `recordings/`.
5. **Pack and upload** with `store.py` ([storage.md](storage.md)), then back up. A recording counts as done only when it is verified in R2.
6. **At the end**: `run.py ls` must say `total 0`. `run.py down` destroys everything. `run.py ledger` shows the spending.

**What keeps money and work safe**, each one tested on a real instance:

- *Teardown.* The runner destroys the instance on every way out and keeps asking until the API no longer lists it. A separate process on this PC does it at the time limit if the runner is dead. (The first version of that process died together with the runner; it is now started outside the runner's process tree.) A timer **inside** the instance does it if this PC is off, using the instance-only key Vast puts in every container: one instance destroyed itself 73 s after starting, with a limit of 75 s.
- *Work comes home first.* Finished transcripts are fetched every 15–20 s and written as one file per recording. Before an instance is destroyed, checksums of its output are compared with the copies here and every file is read back.
- *No credential of ours travels.* The instance gets public audio URLs, the worker script and a one-purpose SSH key's public half. Nothing is registered on the account.

## Quality of the held rows: 102 otzer recordings

@@HELD@@

## Three evenings

@@EVENINGS@@

## For later

- Yiddish and Hebrew accuracy against a human transcript: an hour of each, corrected by someone, would tell what the numbers here cannot.
- The Hebrew model on Yiddish classes (it spells Lashon Kodesh correctly) doubles the cost of those rows; not recommended for all of them.
- HM's language run must finish first (see above).
