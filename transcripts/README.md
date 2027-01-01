# transcripts/

Speech models over the archive's audio, to settle what a recording's sound can settle: first **the spoken language of every recording** in every source, then, from the first two minutes, the maamar, parsha, Likkutei Sichos sicha, day and speaker that the catalog lacks. Runs on the owner's Kaggle account (free GPU T4 ×2 and CPU sessions) from scripts here; the models and plan were chosen in [../unified/docs/transcripts-models.md](../unified/docs/transcripts-models.md). Only derived fields and short openings are committed; full transcripts are kept in R2, with a list of them here ([docs/storage.md](docs/storage.md)).

**Back up all transcripts** to a folder of your own (repeat any time; it fetches only what is new):

```
python transcripts\scripts\backup.py --to "D:\Transcripts backup"
```

Also to Google Drive, checking a backup, putting lost files back: [docs/storage.md](docs/storage.md).

| File | What |
|---|---|
| [docs/bakeoff.md](docs/bakeoff.md) | Pass 0: speed on a T4 (turbo 46–50× real time), Kaggle session facts, LID accuracy per classifier and the combined rule (85% labelled, 1.4% disagreeing with the catalog on 360 rows), ASR task accuracy per model, Yiddish samples |
| [docs/language.md](docs/language.md) | Pass 1: the primary spoken language of every recording: method (ECAPA + Whisper turbo windows, a he/yi transcript tie-break, Whisper large-v3 as a third vote), its calibration on 409 rows, counts and hours by source, the recordings where the audio and the catalog differ (owner: audio wins; after `lid-c01`: 529 applied, 41 held), and niggunim, which have no spoken language (owner, 2026-12-22: method `none_niggun`) |
| [docs/openings.md](docs/openings.md) | Pass 2: the rules that read the first 2 minutes (piece, Likkutei Sichos, parsha, day, speaker), with right and wrong examples |
| [docs/apply.md](docs/apply.md) | Which field of which project each result fills, with counts: the spoken language is applied (2026-12-22, `scripts/lang_apply.py`, with the held rule); the openings are not |
| [docs/runbook.md](docs/runbook.md) | How to run and resume the passes; the state of each |
| [docs/vast.md](docs/vast.md) | Full transcripts on rented GPUs: measured speed and price per GPU, settings, quality, whether the word times are true, cost and time for the whole archive, spending ledger; the 102 held Yiddish/Hebrew rows settled |
| [docs/run-from-cloud.md](docs/run-from-cloud.md) | **The bulk run**, from a Claude Code cloud session: the owner's steps and the prompt to paste, what the session does, its limits, how it survives sleeping, what the secret can do |
| [docs/kaggle-full.md](docs/kaggle-full.md) | **A resync's new classes**, on Kaggle's free GPUs: the same transcripts as the bulk run's, without cost |
| [docs/second-pass.md](docs/second-pass.md) | **Transcripts that are wrong or unreadable**: which a new run can fix (wrong language) and which it cannot (blank tape, poor sound), how to do it, and the larger models tried |
| [docs/storage.md](docs/storage.md) | Full transcripts: in R2, publicly readable, not in git (owner, 2026-12-22); backing up, checking and restoring; layout and file format; the order of steps that keeps them safe; sizes and cost |
| [data/files/README.md](data/files/README.md) | Columns of `data/files/`, the list of transcripts in R2 |
| [data/README.md](data/README.md) | Columns of `data/lang/`, `data/held_language.jsonl`, `data/pair_language.jsonl`, `data/lang_check.jsonl`, `data/openings/`, the summaries |
| [raw/README.md](raw/README.md) | Recapture rules: the kernel, hosts and rates, windows, output format |
| `scripts/` | `sources.py` (targets from committed data), `queue_build.py` and `gaps.py` (work lists), `kernel/asr.py` (the Kaggle kernel), `run.py` and `kg.py` (Kaggle runner; token from a file outside the repo), `outputs.py`, `build.py`, `lang_apply.py` (the rule every project build uses to apply the language), the rules `rule_lang.py`, `rule_piece.py`, `rule_ls.py`, `rule_parsha.py`, `rule_day.py`, `rule_speaker.py`, `textnorm.py`, `vocab.py`, tests `test_rules.py`, `bakeoff_eval.py`, `cal2_eval.py`, `apply_counts.py` |
| `scripts/vast/` (bulk run) | `cloud.py` (the one command), `controller.py` (rents, checks, publishes; its state is in R2), `agent.py` (on the instance), `bundle.py` and `r2temp.py` (the narrow credentials), tests `test_controller.py` (simulated R2, market and hosts) and `test_network.py` (a blocking proxy) |
| `scripts/vast/` | The Vast.ai runner for tests: `run.py` (rent, run, bring home, destroy; spending cap), `worker.py` (runs on the instance), `plan.py` (money, queue and teardown logic), `api.py`, `records.py` (the transcript file format), `bulk_queue.py` (the queue: each recording once), `compare.py`, `speeds.py`, `time_check.py`, `overlap.py` (which stretches of a recording another lacks), `settle_lang.py`, tests `test_vast.py` |
| `scripts/backup.py`, `scripts/store.py` | The owner's backup script (Python only); packing, uploading and verifying transcripts, with `raw_reader.py` (the runner's format), `fake_r2.py` (a local stand-in for R2) and `test_storage.py` |
