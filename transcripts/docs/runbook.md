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
- **Quota.** The API does not report it. Read it on kaggle.com → Settings → Quotas; record each week's figure in the table below. GPU time counts by session wall clock, T4 ×2 as one GPU.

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
| 1 language | `lid-g03` | gpu | 17,451 HM rows with no language; multi-range fetch, large-v3 extra | started 2026-12-22 12:40 UTC, deadline 10.5 h | running |
| 1 language | next | gpu | the 8,546 HM rows with a language: `queue_build.py lid --run lid-g04 --srcs hm` | ~5 h (estimate) | |
| 2 openings | later | gpu | `queue_build.py open --run open-g01` | | only with quota left after pass 1 |
| 3 full | — | — | not on Kaggle (owner 2026-12-21): see below | | |

**GPU quota used this week**: 15.3 hours to `lid-g02` (sum of the sessions' `elapsed_s`, which is what Kaggle counts), plus `lid-g03` (up to 11 h). The weekly allowance is shown on kaggle.com → Settings; the API does not report it.

To pick up after `lid-g03`: `python -P transcripts/scripts/run.py collect --run lid-g03 --lane gpu` (if the waiter did not), `build.py`, `apply_counts.py`, then queue `lid-g04` as above.

## Full transcripts on paid GPUs (pass 3, ~31,700 h)

The owner may run full transcripts himself on rented GPUs in a day. Numbers **[E]** are estimates from the bake-off's measured T4 speed (turbo 46–50× real time per T4, fp16, batch 16, beam 5) and typical relative GPU speeds.

| GPU (example offers) | Turbo speed per GPU | GPU-hours for 31,700 h | Price per GPU-hour | Cost |
|---|---|---|---|---|
| T4 (Kaggle, measured) | 47× | 675 | free, ~30 h/week | 0, ~22 weeks |
| L4 24 GB (HF Inference Endpoints ~$0.8/h; RunPod/Vast ~$0.4–0.7/h) | ~90–110× **[E]** | ~300–350 | $0.4–0.8 | **~$130–280** |
| A10G 24 GB (HF ~$1.0/h; AWS g5) | ~110–130× **[E]** | ~250–290 | $1.0 | ~$250–290 |
| H100 80 GB (~$2–4/h) | ~400× **[E]**, needs larger batches | ~80 | $2–4 | ~$160–320 |

To finish **in a day**, run 15–20 GPUs in parallel (e.g. 20 × L4 for ~16 h). How:

1. The same kernel script works anywhere: `python transcripts/scripts/kernel/asr.py` with a `q/queue-<run>.jsonl` next to it (it falls back to `./q/` and writes `./out/`). Set the CONFIG line (or edit `DEFAULTS`) to `{"run": "...", "deadline_s": 86400, "batch_size": 32}`; one process per GPU uses every visible GPU.
2. Queues: `queue_build.py full --run full-a` writes every row (priority rows first, then the rest by source), with the language from the data or pass 1 as the route. Split the file into N shards (`split -n l/N`), one per machine.
3. **Downloads are the limit, not the GPUs.** HM (26,178 files, ~1 TB) is to be fetched at ≤ 2 requests/s from one place (`media.heichalapp.com`); otzer ≤ 3/s. Fetch them once into the R2 bucket or a local disk and point the queue at those copies, or give the HM and otzer shards to one machine each.
4. Yiddish: the Yiddish model only (full Yiddish text); add the Hebrew model only if the ד"ה matters for that row.
5. Bring the `out/*.jsonl` back into `transcripts/raw/out/<run>/` and run `build.py`. Full transcripts stay out of git until the owner decides on publishing.

Hugging Face's own Inference Endpoints serve one request at a time per replica; for a batch job of this size a rented VM (or HF "Jobs"/Spaces with a GPU) running the script above is simpler and cheaper than an endpoint.
