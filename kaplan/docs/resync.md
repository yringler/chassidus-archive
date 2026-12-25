# Resync

The folder is not public, so this runs only on a computer where Google Drive for desktop is running, signed in to an account the folder is shared with, and the folder has a shortcut in that account's My Drive.

1. Say where the folder is mounted, once per computer: in `drive-sync/work/local.json` (gitignored) as `{"kaplan": "<path of the folder>"}`, or in the environment variable `DRIVE_LOCAL_KAPLAN`. Never commit the path.
2. Run (Python 3, numpy, boto3, ffmpeg, and the R2 credentials in the environment):

```sh
python drive-sync/scripts/sync.py --project kaplan --dry-run    # list the folder again, rebuild the catalog, show what is new
python drive-sync/scripts/sync.py --project kaplan              # then read, compare and copy only that
```

- **A drive that is off stops the run.** Nothing is written, and no file is marked as removed, when the folder is not mounted, is another folder, cannot be read, shows no file, or lacks more than 5 files and more than 10% of the known ones. If the owner really did remove that many: `crawl_drive.py --project kaplan --allow-missing`, then `sync.py --project kaplan --no-crawl`.
- **Read only.** Nothing on the drive is created, changed or deleted.
- **Disk.** Google Drive keeps a local cache of every file it reads. The run stops when less than 40 GB is free.
- **Duplicates.** Every new file is compared by audio with the archive, with the other copied sources and with this source's own files. A confirmed copy is recorded as `held` and not uploaded. Anything longer, partial or unclear is uploaded and flagged.
- **Renames and moves** change `path` only: everything is keyed on the Drive id.
- **Gone files** keep their row (`removed`) and their copy. Don't use `--prune`.
