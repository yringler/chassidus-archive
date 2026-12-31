# Runbook: running the passes on Kaggle, and full transcripts elsewhere

Everything runs from the monorepo root on the owner's machine. The scripts read committed data, write work lists and outputs under `transcripts/raw/` (not committed) and the results under `transcripts/data/`.

## Once

1. `pip install kaggle` (2.x; tested with 2.2.5).
2. The Kaggle token in `~/kaggle.env`, one line `KAGGLE_API_TOKEN=...` (or point `KAGGLE_ENV_FILE` at another file). Only `scripts/kg.py` reads it, into its own process; nothing prints or stores it.
3. `transcripts/raw/kaggle/account.json`: `{"user": "<kaggle user name>"}` (gitignored).
4. Phone-verified Kaggle account (internet in kernels needs it).

## A run

```
python -P transcripts/scripts/queue_build.py lid --run lid-g02 --srcs yt,cn,gu,ba,mg,zi   # or open / full / bakeoff
python -P transcripts/scripts/run.py dataset -m "lid-g02"          # private dataset <user>/chassidus-asr-queue
python -P transcripts/scripts/run.py push --run lid-g02 --lane gpu --hours 9 --set tiebreak=true
python -P transcripts/scripts/run.py wait --run lid-g02 --lane gpu  # polls every 2 min, then collects
python -P transcripts/scripts/build.py                             # raw/out -> data/
python -P transcripts/scripts/test_rules.py
```

- **Lanes.** `gpu` (kernel `chassidus-asr-gpu`, GPU T4 ×2) and `cpu` (kernel `chassidus-asr-cpu`, no accelerator, no GPU quota). One session per lane, so never more than two at once. A push while the lane's session runs starts another version: don't.
- **Collect before the next push** on the same lane: `kernels output` reads the latest version. An older version: `run.py collect --run X --lane L --version N`.
- **Resumable.** `queue_build.py` leaves out every row that already has an answer for the task in `raw/out/`, and `--exclude-runs` the rows queued in a run still going on the other lane. Rerun the same command after any stop.
- **Hosts.** Never put the same host on both lanes at once (the per-host rates are per session): HM (`media.heichalapp.com`, 2/s) and otzer (`us-east-1.linodeobjects.com`, 3/s) on one lane, R2 (`chassidus.torahlearningtools.com`, 10/s) and zichronos (1.5/s) on the other. The kernel's stop guard backs off on 403/429/5xx and drops a host after the sixth strike in a row.
- **Deadline.** `--hours` stops the kernel from starting rows after that time; `kernels push -t` is set half an hour later. Keep it under 11.5 h.
- **Logs.** `raw/out/<run>/chassidus-asr-<lane>.log` (JSON lines of stdout/stderr) and `raw/out/<run>/out/<run>.summary.json` (rows done, errors, HTTP requests and bytes, GPU seconds per model, versions, model revisions). `raw/kaggle/runs.jsonl` is the history of every push and collect.
- **Quota.** `kaggle_full.py quota` prints it (CLI 2.2.5). It is also on kaggle.com → Settings → Quotas. Record each week's figure in the table below. GPU time counts by session wall clock, T4 ×2 as one GPU.

## Where it stands (2026-12-22)

| Pass | Run | Lane | Rows | Session | State |
|---|---|---|---|---|---|
| smoke | `smoke` | gpu, cpu | 6 | ~0.1 h | done |
| 0 bake-off | `bakeoff` | gpu | 390 | 0.24 h | done 2026-12-21 |
| 1 language | `lid-b01` | cpu | 2,275 of 21,607 (CPU too slow: ECAPA + Whisper small ~17 s a row) | 11.1 h CPU | stopped at its deadline; superseded by the GPU runs |
| 1 language | `lid-g01` | gpu | 21,159: every channel, chasidut, gurari, baras, mgourarie, zichronos row, tie-break inline | 7.12 h | done |
| 1 calibration | `cal2` | gpu | 409 rows with a stated language: large-v3, turbo, ECAPA, tie-break | 0.42 h | done |
| 1 third vote | `third-g01` | gpu | 5,759 open, overriding or turbo-heard-English rows: large-v3 + tie-break | 2.92 h | done |
| 1 language | `lid-g02` | gpu | 8,971 otzer rows, large-v3 as an extra vote | 4.53 h | done (16 fetch errors) |
| 1 language | `lid-g03` | gpu | 17,451 HM rows with no language; multi-range fetch, large-v3 extra | 8.07 h | done: 17,335 read; 90 HTTP 404 (missing on HM's host, also 404 in `media_head`: not retryable), 27 not decoded in the kernel (ffmpeg returned nothing and the faster-whisper fallback failed on a PyAV argument; the files decode locally from one range: retryable) |
| 1 language | `lid-g04` | gpu | 8,679: the 8,563 HM rows with a language and lid-g03's 116 errors | 3.34 h | done: 8,508 read; 101 HTTP 404 (all 404 in `media_head`: queues now skip them, `queue_build.live`); 71 not decoded (26 of lid-g03's 27 again) |
| 1 language retry | `lid-c01` | cpu | the 70 decode failures, multi-range off, turbo + large-v3 on CPU (no GPU quota); 15 are MP4 files named .mp3, now decoded from a file and read whole (kernel `decode`, `_whole`) | 2.27 h CPU (8,182 s, 4 CPUs) | done: 70 of 70 read, 0 errors (MP4s included); 42 are niggunim (no language by rule); the 28 talks labelled en 19, he 6, yi 3 |
| 2 openings | later | gpu | `queue_build.py open --run open-g01` | | only with quota left after pass 1 |
| 3 full | — | — | not on Kaggle (owner 2026-12-21): see below. A resync's few new classes are (owner 2026-12-30): [kaggle-full.md](kaggle-full.md) | | |

**GPU quota used this week**: 26.7 hours (15.3 to `lid-g02`, `lid-g03` 8.07, `lid-g04` 3.34; the sum of the sessions' `elapsed_s`, which is what Kaggle counts). Pass 1 on Kaggle is done; the CPU-lane retry uses no GPU quota.

`lid-c01` is collected and applied (2026-12-23). After any later run: `python -P transcripts/scripts/run.py collect --run <run> --lane <lane>` (if the waiter did not), then the rebuild in [apply.md](apply.md) (transcripts `build.py`, unified `build.py --accept-inputs`, chasidut and ytchassidus `archive_ids.py`, the four small builds, then transcripts `build.py` once more so `data/lang/` compares with the rebuilt catalogs).

## Full transcripts on paid GPUs (pass 3)

Measured on Vast.ai on 2026-12-22 and moved to its own document: [vast.md](vast.md) has the speeds, prices, settings, quality, and the runbook for a bulk run (`scripts/vast/`). The estimates that stood here (L4, A10G, H100, $130–320) are superseded.
