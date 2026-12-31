# Full transcripts of a few new recordings, on Kaggle's free GPUs

For what a resync brings in. A large backlog goes to rented GPUs ([run-from-cloud.md](run-from-cloud.md), [vast.md](vast.md)). The owner's choice of 2026-12-30: he pays for Vast, and for updates Kaggle's 30 free hours a week should be enough. Before that (2026-12-21) full transcripts were kept off Kaggle, because the whole archive would not have fit.

`scripts/kaggle_full.py` starts one private kernel with two T4 GPUs. It runs the same program as the rented computers (`scripts/vast/worker.py`), with the same models, revisions and settings, so the files have the same form and name, and `same_talk.py` can compare them with the 62,000 that are there. The kernel gets the ids and public addresses of the queue and nothing else: no key of ours. What it wrote is fetched here, checked, packed and uploaded by `store.py`.

Measured 2026-12-31 on 7 recordings, 6.8 hours: 5½ minutes for the whole session, about 2 of them to install and fetch the model, and 0.09 hours of quota. Each GPU did 41 to 48 times real time. So a week's 30 hours hold far more than two weeks of new classes: the queue would have to pass about 2,000 hours before rented GPUs are worth it.

Its first session failed in 3 minutes: CTranslate2 did not find cuBLAS. The kernel now gives the workers the library path, as the rented runs do.

- **Login.** In a cloud session whose environment has Kaggle connected, nothing is needed: the connection adds the login to each request. Elsewhere `~/kaggle.env`, as for the language runs ([runbook.md](runbook.md)).
- **Quota.** `kaggle_full.py quota`. The language runs use the same 30 hours.
- **When something fails**, `collect` ends with an error and names every recording that is missing. Nothing is uploaded by it. Push the same queue again under another run name.
- **Kaggle's rules.** [run-from-cloud.md](run-from-cloud.md#other-places-it-could-run) says why the big run was kept off Kaggle: its Acceptable Use Policy counts "server farming" and "activity unrelated to ML data science" as abuse. An hour of speech recognition every two weeks is far from a server farm, but the rule is Kaggle's to read, and the account is the owner's.
