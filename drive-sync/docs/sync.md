# Syncing a Drive project to R2

`scripts/sync.py` keeps a Cloudflare R2 copy of a public Google Drive folder of audio classes up to date. The copy holds normalized MP3s only. The originals stay in Drive, and the catalog's `drive_url` points to each one. Every run starts from a fresh crawl and does only the work that changed since the last run, so the same command works for the first full migration and for routine updates.

## Running it

Requirements: Python 3.10+, `boto3` (`pip install -r scripts/requirements.txt`), and `ffmpeg`/`ffprobe` built with libmp3lame and libsoxr (Ubuntu's `ffmpeg` package has both). Credentials are read only from the environment:

```sh
export AWS_ACCESS_KEY_ID=… AWS_SECRET_ACCESS_KEY=… R2_ENDPOINT=https://<account>.r2.cloudflarestorage.com
# AWS_DEFAULT_REGION defaults to "auto". Keep the keys in a file outside the repo and `set -a; source it; set +a`.

python3 drive-sync/scripts/sync.py --project baras --dry-run       # crawl + plan, no R2 writes
python3 drive-sync/scripts/sync.py --project baras                 # the real thing
python3 drive-sync/scripts/sync.py --project gurari --max-hours 2  # one chunk of a long migration; rerun to continue
```

| Option | Effect |
|---|---|
| `--project NAME` | A folder of the monorepo (`gurari`) or a path to one. It must hold `sync.json` |
| `--dry-run` | Crawls, rebuilds the catalog and TODO.md, reads the manifest, then prints the plan. Writes nothing to R2 and no `data/audio/` files. Works without credentials (it plans as if R2 were empty) |
| `--jobs N` | Files processed in parallel (default 4, one per core is right: ffmpeg's audio path is single-threaded) |
| `--max-hours H` | After H hours (counted from the start), start no new files. Files already running finish, then the manifest is saved |
| `--limit N` | Do only the first N planned jobs. Cheap R2-only jobs come first, then downloads |
| `--only ID,ID` | Plan and act on these drive_ids only. Useful for pilots and for redoing one file |
| `--prune` | Also delete R2 objects whose file is gone from Drive. Off by default (see below) |
| `--verify` | HEAD every uploaded object first; any that is missing or is not what the manifest says gets re-encoded |
| `--no-crawl` | Reuse `raw/` (skip the crawl and size probe), but still rebuild the catalog. Use it after editing `overrides.json` |
| `--no-build` | Use `data/catalog/` exactly as it is. For tests |
| `--tmp-dir DIR` | Where per-file temp folders go (default: the system temp dir). Needs about 2× the largest source file per job |
| `--show N` | Planned jobs listed per action (default 25) |

Exit status: 0, or 1 if any file failed. Failed files are retried on the next run.

Ctrl-C or SIGTERM once behaves like `--max-hours`: running files finish and the manifest is saved. Press it a second time to abort at once. Even then, at most the last 10 files or 5 minutes of work are lost from the manifest, and the next run redoes them.

## What one run does

1. **Catalog.** `crawl_drive.py` → `probe_sizes.py` → the project's `scripts/build_catalog.py`, which applies `data/overrides.json` → `build_todo.py`. These write the project's `raw/`, `data/catalog/` and `TODO.md`.
2. **Manifest.** Reads `<r2_prefix>catalog/manifest.json` from R2. This is the source of truth for what is uploaded. It does not matter which machine ran the last sync. A manifest that exists but cannot be parsed stops the run; it is never overwritten.
3. **Plan.** Every catalog row is compared with its manifest entry by `drive_id`. Keys are built from Drive paths and change when a file is renamed or moved; the ID does not. The rules are below.
4. **Work.** Jobs that touch only R2 (deletes, copies, retags) run first, then downloads and encodes, `--jobs` at a time. For each file the sync:
   - makes a fresh temp folder and downloads to a fixed name in it (`source.bin`), so nothing from Drive picks a local path;
   - checks that the byte count equals the catalog's `size_bytes` and that the body is not an HTML page (Drive's virus-scan and quota pages). It tries 5 times in all, waiting 5, 10, 20 and 40 s between tries;
   - hashes it (SHA-256) and calls `normalize_audio.normalize()` with tags from the catalog. The module treats the file as untrusted: it sniffs the format from the bytes, gives ffmpeg an explicit demuxer and allows only local files;
   - uploads the MP3 with a single PUT: `Content-Type: audio/mpeg`, `Cache-Control: public, max-age=2592000`, Content-MD5, and metadata `x-amz-meta-drive-id`, `-source-sha256`, `-normalizer-version`. A HEAD then checks the size and ETag (= MD5);
   - deletes the temp folder.
5. **Save.** The manifest is rewritten in R2 after every 10 finished files, every 5 minutes, and at the end. One PUT replaces the object atomically. Then the sync writes `data/audio/files.csv|json` and appends to `data/audio/sync_log.csv` (both defined in the project's `data/README.md`), reruns `build_todo.py` so audio warnings reach TODO.md, and uploads the catalog's `files.json` and `series.json` to `<r2_prefix>catalog/`.
6. **Summary.** Prints counts per action, bytes moved, audio hours encoded and every failure.

A run lock (`<r2_prefix>catalog/sync.lock`, created with a conditional PUT) stops two people from syncing the same project at once. The running sync refreshes it every 5 minutes. A lock that has not been refreshed for 20 minutes belongs to a dead run and is taken over.

**Prefix guard.** The R2 wrapper refuses to write or delete any key that does not start with the project's `r2_prefix`, or that contains an empty, `.` or `..` segment. The bucket is shared with other content. The sync also refuses to start if any catalog key lies outside `<r2_prefix>audio/`.

## Action rules

| Situation | Action | What happens |
|---|---|---|
| Not in the manifest | `new` | Download, normalize, upload |
| Manifest says `failed` | `retry` | Same as `new` |
| `size_bytes` or `drive_modified` differs from the manifest | `changed` | Download. If the SHA-256 is unchanged (Drive bumps the date on some edits), no re-encode: only move or retag as needed (outcome `unchanged_source`). Otherwise normalize and upload. If the key also changed, the old object is deleted |
| Manifest `normalizer_version` ≠ `normalize_audio.VERSION` | `reencode` | Download, normalize, upload |
| Same source, new `r2_audio_key` (renamed or moved in Drive) | `move` | Server-side copy to the new key, check, delete the old key. No download, no re-encode |
| Same source and key, but the catalog-derived tags differ (title, album, artist, track, date, language, comment) | `retag` | Download the MP3 from R2, check its SHA-256 against the manifest, swap the ID3 tag (`normalize_audio.retag`), upload. The result is byte-identical to a fresh encode with the new tags. Changing the artist in `sync.json` costs minutes, not a 9-hour re-encode |
| Both | `move_retag` | Retag, write to the new key, delete the old one |
| Excluded in `overrides.json` | `delete_excluded` | Delete the object, drop the entry (logged) |
| The catalog no longer gives the row an audio key | `delete_not_audio` | Delete the object, drop the entry |
| Gone from Drive | `kept_deleted` | Default: the object stays, and the entry gets `missing_since`. Drive owners reorganize, and a file that comes back with the same ID is `reappeared`. With `--prune` the action is `delete_pruned`. `--prune` refuses to run if the crawl found fewer than half as many files as the manifest has (a partial crawl must not wipe the archive) |
| Gone from Drive, or excluded, and never uploaded | `drop` | Remove the entry only |
| `normalize()` says not audio (PDF, HTML, …) | outcome `skipped` | Recorded with its reason and source hash; nothing uploaded. Not retried until the source or `VERSION` changes (`skipped_unchanged`) |
| Anything else fails | outcome `failed` | Retried next run. `NormalizeError` other than not-audio is retried once at once. If the file was already uploaded, the old object and entry stay and get `last_error` |
| Nothing changed | `noop` | — |

**Safety checks on R2-side work.** Before a copy, retag or delete, the sync reads the object's `drive-id` metadata (and its size, or for a retag its SHA-256). If the object is missing or belongs to another file, a copy or retag falls back to re-encoding from Drive, and a delete is skipped. Jobs that touch the same keys take a lock on them. This keeps key swaps (`Shiur 2` ↔ `Shiur 3`) and "deleted, then re-uploaded under the same name" correct. When a new upload lands on a key held by an entry whose file is gone from Drive, that entry is dropped from the manifest.

**`VERSION`.** `normalize_audio.VERSION` must be bumped whenever a change alters output bytes for the same source and tags. The next sync then re-encodes everything, which takes as long as a first full sync. Version history: 1 = −16 LUFS; 2 = −18 LUFS (2026-12-10).

## Manifest schema (`<r2_prefix>catalog/manifest.json`)

```jsonc
{
 "schema": 1, "project": "gurari", "r2_prefix": "gurari/",
 "updated_at": "2026-12-10T02:59:46Z", "normalizer_version": "2",
 "files": {
  "<drive_id>": {
   "drive_id": "...", "drive_path": "...",             // path at last sync, for humans
   "status": "uploaded" | "skipped" | "failed",
   "r2_audio_key": "gurari/audio/....mp3",              // null unless uploaded
   "ok": true,                                          // normalize() verdict; false = salvaged damaged source
   "warnings": ["..."],
   "source": {"size_bytes", "drive_modified", "sha256", "format", "codec", "sample_rate", "channels",
              "bit_rate", "duration_s", "loudness_I", "true_peak", "issues": [...]},
   "output": {"sha256", "size_bytes", "duration_s", "loudness_I", "true_peak", "loudness_range"},
   "params": {"bitrate_kbps", "channels", "sample_rate", "channel_strategy", "loudness_mode",
              "linear_gain_db", "loudnorm_offset", "correction_pass", "output_full_scale_samples"},
   "tags": {"title", "artist", "album", "track", "date", "language", "comment"},  // exactly what was written
   "tags_sha256": "...",                                // hash of tags; a mismatch with the catalog = retag
   "normalizer_version": "2",
   "tools": {"ffmpeg": "ffmpeg version 6.1.1-3ubuntu5", "mp3lame": "3.100", "soxr": "libsoxr-0.1.3"},
   "seconds": 55.0, "synced_at": "...",
   // only when relevant:
   "skip_reason": "...",                                // status skipped
   "last_error": "...", "last_error_at": "...", "attempts": 1,   // status failed, or a failed update
   "missing_since": "..."                               // gone from Drive, kept in R2
  }
 }
}
```

Other objects under `<r2_prefix>catalog/`: `files.json` and `series.json` (the project's catalog, with `drive_url` links to the originals; join to the manifest on `drive_id` to see what is actually uploaded) and, while a sync runs, `sync.lock`.

## Tags written

| ID3 | From |
|---|---|
| `TIT2` title | catalog `title` |
| `TPE1` artist | `sync.json` `artist` |
| `TALB` album | `sync.json` `album_format`: a list of `str.format` templates over catalog columns, plus `series_clean` (series without a leading `N. `) and `folder_title` (folder path joined with ` - `). The first template whose fields are all non-empty wins; a template with no fields is a literal fallback |
| `TRCK` track | catalog `part_number` |
| `TYER`/`TDAT` | catalog `recorded_date`, if any |
| `TLAN` | catalog `language` (`yi`/`en`/`he` → `yid`/`eng`/`heb`) |
| `COMM` | catalog `drive_url`, the pointer to the original |

## Adding a new Drive project in 5 steps

1. Make the folder: `mkdir -p <name>/{scripts,data,docs,raw}` and add `<name>/data/overrides.json` containing `{"folders": {}, "files": {}}`.
2. Write `<name>/sync.json`: `{"name": "<name>", "drive_root_id": "<folder id from the Drive URL>", "r2_bucket": "chassidus", "r2_prefix": "<name>/", "artist": "...", "album_format": ["{series_clean}", "{collection}"]}`. The prefix must be new and must not be used by anything else in the bucket.
3. Crawl: `python3 drive-sync/scripts/crawl_drive.py --project <name>` and `python3 drive-sync/scripts/probe_sizes.py --project <name>`.
4. Copy `baras/scripts/build_catalog.py` to `<name>/scripts/` (its extension handling is the more defensive of the two), set `R2_AUDIO_PREFIX = "<name>/audio/"`, and adapt the taxonomy (`classify`, the filename parsing) to the new folder layout. Keep the output columns, so all catalogs can be queried together; `drive_id`, `drive_url`, `drive_path`, `folder_path`, `size_bytes`, `drive_modified`, `title`, `series`, `part_number`, `recorded_date`, `language`, `r2_audio_key` and `excluded` are what the sync reads. Run it, read the flags, and write `docs/catalog.md` and `data/README.md` (copy the `audio/` sections from an existing project).
5. `sync.py --project <name> --dry-run`, then a pilot with `--only` on a few odd files, then the full run (in `--max-hours` chunks if needed). Add the project to the root `README.md`.

## How long it takes

Encoding dominates. With 4 parallel jobs on a 4-core machine, the normalizer's sample run measured **about 53 s of wall time per audio hour**. Downloads overlap with other files' encoding: the 17 gurari sample files (0.66 GB) downloaded in 14 s.

| Project | Sources | Audio | First full sync at 4 jobs | Output in R2 |
|---|---|---|---|---|
| gurari | 679 files, 16.7 GB | ≈ 492 h | ≈ 7–8 h (four `--max-hours 2` chunks) | ≈ 21 GB |
| baras | 199 files, 3.7 GB | ≈ 103 h | ≈ 1.5 h | ≈ 4.5 GB |

A run with nothing to do takes about 25 s for baras and 1.5 minutes for gurari, nearly all of it the crawl and the size probe. A rename costs one server-side copy (about 1 s). A retag downloads and re-uploads the MP3 (about 3 s for a 15 MB file). The pilot (13 files) took 125 s for baras (1.2 audio hours) and 95 s for gurari, where one long file dominated each run.

## Failure handling, in short

- **Drive download problems** (HTML instead of the file, wrong size, network): 5 tries with backoff. Then the file is `failed` and retried next run.
- **Not audio:** `skipped`, with its reason in TODO.md's audio section.
- **Damaged audio:** if normalize can salvage it, it is uploaded with `ok: false` and warnings, and listed in TODO.md for a person to listen to.
- **Killed mid-run:** the manifest is never more than 10 files or 5 minutes behind. Objects uploaded after the last save are simply redone. The R2 copy is overwritten with identical bytes (the encode is deterministic).
- **Crawl failure:** the run stops before planning. A partial crawl never deletes anything, because deletions need `--prune`, and `--prune` refuses a crawl that shrank by half.
- **Object missing or tampered with in R2:** `--verify` finds it and re-encodes.
