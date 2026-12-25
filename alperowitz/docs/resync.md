# Resync

Works from a fresh clone: the baseline is the committed `data/`, the manifests in R2 (`alperowitz/catalog/`) and the loudness envelopes there (`alperowitz/catalog/envelopes/`), so nothing already compared is downloaded again. Needs Python 3, numpy, boto3, ffmpeg and the R2 credentials in the environment (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `R2_ENDPOINT`).

```sh
python drive-sync/scripts/sync.py --project alperowitz --dry-run    # list the Drive again, rebuild the catalog, show what is new
python drive-sync/scripts/sync.py --project alperowitz              # then download, compare and copy only that
```

- **Cost.** Listing the Drive takes minutes. After that only new or changed files are fetched, one temporary file per worker on disk.
- **Duplicates.** Every new file is compared by audio with the archive, with the other copied sources and with this source's own files before it is uploaded. A confirmed copy is recorded as `held` and never uploaded, also in later runs. Anything longer, partial or unclear is uploaded and flagged.
- **Renames and moves** change `path` only: everything is keyed on the Drive id.
- **Gone files** keep their row (`removed`) and their copy. Don't use `--prune`.
- **Check:** `python drive-sync/scripts/sync.py --project alperowitz --no-crawl --dry-run` should plan nothing; `--verify` checks every object in R2; `git diff --stat alperowitz/data` shows what changed.
- **Before committing** update the numbers in `README.md` and `docs/survey.md`.
