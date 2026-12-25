# Resync

Works from a fresh clone: the baseline is the committed `data/`, the manifests in R2 (`mayonei/catalog/`) and the loudness envelopes there (`mayonei/catalog/envelopes/`), so nothing already compared is downloaded again. Needs Python 3, numpy, boto3, ffmpeg, yt-dlp and the R2 credentials in the environment (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `R2_ENDPOINT`).

```sh
python drive-sync/scripts/sync.py --project mayonei --dry-run    # list the Drive again, rebuild the catalog, show what is new
python drive-sync/scripts/sync.py --project mayonei              # then download, compare and copy only that
```

Then the channel:

```sh
python ytchassidus/scripts/fetch.py update --project mayonei
python ytchassidus/scripts/build.py update --project mayonei
python mayonei/scripts/build_catalog.py
python ytchassidus/scripts/drive_cover.py --project mayonei    # which videos we have already: not downloaded
python ytchassidus/scripts/audio_check.py run --project mayonei --audio DIR    # a scratch folder outside the repository
```

- **Quota.** Google limits downloads from one Drive (about 55 GB in half an hour was too much on 2026-12-24). Use `--max-gb 40` a day for a big update. Or, on a computer where Google Drive for desktop shows this folder, add `--mounted` and say where it is in `drive-sync/work/local.json` (gitignored; see `drive-sync/scripts/local_drive.py`).
- **Cost.** Listing the Drive takes minutes. After that only new or changed files are fetched, one temporary file per worker on disk. YouTube is read slowly (5 s between videos, 30 min between batches); on a bot check stop and try another day.
- **Duplicates.** Every new file is compared by audio with the archive, with the other copied sources and with this source's own files before it is uploaded. A confirmed copy is recorded as `held` and never uploaded, also in later runs. Anything longer, partial or unclear is uploaded and flagged.
- **Renames and moves** change `path` only: everything is keyed on the Drive id.
- **Gone files** keep their row (`removed`) and their copy. Don't use `--prune`.
- **Check:** `python drive-sync/scripts/sync.py --project mayonei --no-crawl --dry-run` should plan nothing; `--verify` checks every object in R2; `git diff --stat mayonei/data` shows what changed.
- **Before committing** update the numbers in `README.md` and `docs/survey.md`.
