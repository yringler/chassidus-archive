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
| `--prune` | Also delete R2 objects whose file is gone from Drive, or that the catalog no longer counts as audio. Off by default (see the prune rules below). With `--reconcile`, delete the orphans it finds |
| `--retry-quarantined` | Retry files that failed 3 runs in a row on the same source (see Quarantine) |
| `--keep-old` | A `move` copies the object to its new key but leaves the old one, so the deployed sites keep working until they read the new keys. Delete the old keys afterwards with `--reconcile --prune` ([r2-layout.md](r2-layout.md#the-move)) |
| `--reconcile` | List `<r2_prefix>audio/` (`staging/` for a copied source) and report every object the manifest does not explain, plus manifest entries whose object is missing. Does no other work and skips the catalog rebuild. Read-only unless `--prune` is also given |
| `--verify` | HEAD every uploaded object first; any that is missing or is not what the manifest says gets re-encoded |
| `--no-crawl` | Reuse the captures in `raw/` (skip the crawl and size probe), but still rebuild the catalog. Use it after editing `overrides.json`. Captures are not committed, so a fresh clone has none: run without it once (or recapture by hand, see the project's `raw/README.md`) |
| `--moves-only` | Only server-side moves to the keys the catalog gives: no crawl, no `raw/` needed, no download, and no missing file is marked or deleted (a moved file's old key goes, unless `--keep-old`). For a computer without the Drive capture. Not with `--prune` or `--verify` |
| `--no-build` | Use `data/catalog/` exactly as it is (the committed shards). For tests |
| `--tmp-dir DIR` | Where per-file temp folders go (default: the system temp dir). Needs about 2× the largest source file per job |
| `--show N` | Planned jobs listed per action (default 25) |

Exit status: 0; 1 if any file failed or any size probe failed (failed files are retried on the next run); 3 if another run took the lock away (see the run lock below). A crawl that cannot be validated stops the run with an error before planning.

Ctrl-C or SIGTERM once behaves like `--max-hours`: running files finish and the manifest is saved. Press it a second time to abort: running ffmpeg/ffprobe children are killed, workers record and upload nothing more, and the lock is released only after every worker has stopped. A third press raises `KeyboardInterrupt`. Even then, at most the last 10 files or 5 minutes of work are lost from the manifest, and the next run redoes them.

## What one run does

1. **Catalog.** `crawl_drive.py` (which validates every folder page: it must be a real listing, every entry on it must parse, and an empty folder must show Drive's empty-folder marker; a page that fails is retried 4 times, then the whole crawl fails and the run stops) → `probe_sizes.py` → the project's `scripts/build_catalog.py`, which applies `data/overrides.json` → `build_todo.py`. These write the project's `raw/` captures (gitignored; recapture rules in its `raw/README.md`), `data/catalog/` (sharded JSONL tables `files/` and `series/`, plus `folders.csv`; full CSVs in the gitignored `data/export/`), `data/sync_state.json` (the scrape point: `build_catalog.py` adds the crawl's `crawled_at` through `tables.record_crawl`; see the project's `data/README.md`) and `TODO.md`.
2. **Manifest.** Reads `<r2_prefix>catalog/manifest.json` from R2. This is the source of truth for what is uploaded. It does not matter which machine ran the last sync. A manifest that exists but cannot be parsed stops the run; it is never overwritten.
3. **Plan.** Every catalog row is compared with its manifest entry by `drive_id`. Keys are built from Drive paths and change when a file is renamed or moved; the ID does not. The rules are below.
4. **Work.** Jobs that touch only R2 (deletes, copies, retags) run first, then downloads and encodes, `--jobs` at a time. For each file the sync:
   - makes a fresh temp folder and downloads to a fixed name in it (`source.bin`), so nothing from Drive picks a local path;
   - checks that the byte count equals the catalog's `size_bytes` and that the body is not an HTML page (Drive's virus-scan and quota pages). It tries 5 times in all, waiting 5, 10, 20 and 40 s between tries;
   - hashes it (SHA-256) and calls `normalize_audio.normalize()` with tags from the catalog. The module treats the file as untrusted: it sniffs the format from the bytes, gives ffmpeg an explicit demuxer and allows only local files;
   - uploads the MP3 with a single PUT: `Content-Type: audio/mpeg`, `Cache-Control: public, max-age=2592000`, Content-MD5, and metadata `x-amz-meta-drive-id`, `-source-sha256`, `-normalizer-version`. A HEAD then checks the size and ETag (= MD5);
   - deletes the temp folder.
5. **Save.** The manifest is rewritten in R2 after every 10 finished files, every 5 minutes, and at the end. One PUT replaces the object atomically. Then the sync writes `data/audio/files/` (sharded JSONL keyed by `hash_key(drive_id)`, plus a CSV export in the gitignored `data/export/audio_files.csv`) and appends to `data/audio/sync_log.csv` (both defined in the project's `data/README.md`), reruns `build_todo.py` so actionable audio results reach TODO.md, and uploads the catalog to `<r2_prefix>catalog/` as two single JSON files, `files.json` and `series.json` (rebuilt from the shards: rows in path order, without the shard `key`). If a row breaks a shard cap (a line over 2,000 characters), the R2 side is unaffected: the run logs the error, leaves the local table as it was and exits 1.
6. **Summary.** Prints counts per action, bytes moved, audio hours encoded and every failure.

A run lock (`<r2_prefix>catalog/sync.lock`) stops two people from syncing the same project at once. Every write to it is conditional: it is created with `If-None-Match: *`; a lock that has not been refreshed for 20 minutes belongs to a dead run and is taken over with `If-Match` on the ETag that was read, so of two runs racing for a stale lock only one wins; the heartbeat (every 5 minutes) and the release also use `If-Match`. If a heartbeat gets 412 or 404, another run owns the lock: this run stops starting files, uploads nothing more, does **not** save the manifest (the other run's copy wins), and exits with status 3.

Manifest saves are serialized: one save at a time takes a snapshot and PUTs it, so a slow older save can never overwrite a newer one.

**Prefix guard.** The R2 wrapper refuses to write or delete any key that does not start with the project's `r2_prefix`, or that contains an empty, `.` or `..` segment. The bucket is shared with other content. The sync also refuses to start if any catalog key lies outside `<r2_prefix>audio/`.

## Action rules

| Situation | Action | What happens |
|---|---|---|
| Not in the manifest | `new` | Download, normalize, upload |
| Manifest says `failed` | `retry` | Same as `new` |
| `size_bytes`, `drive_modified`, or the download's `Last-Modified` header (second precision, from the size probe) differs from the manifest | `changed` | Download. If the SHA-256 is unchanged (Drive bumps the date on some edits), no re-encode: only move or retag as needed (outcome `unchanged_source`). Otherwise normalize and upload. If the key also changed, the old object is deleted |
| Manifest `normalizer_version` ≠ `normalize_audio.VERSION` | `reencode` | Download, normalize, upload |
| Same source, new `r2_audio_key` (renamed or moved in Drive) | `move` | Server-side copy to the new key, check, delete the old key. No download, no re-encode |
| Same source and key, but the catalog-derived tags differ (title, album, artist, track, date, language, comment) | `retag` | Download the MP3 from R2, check its SHA-256 against the manifest, swap the ID3 tag (`normalize_audio.retag`), upload. The result is byte-identical to a fresh encode with the new tags. Changing the artist in `sync.json` costs minutes, not a 9-hour re-encode |
| Both | `move_retag` | Retag, write to the new key, delete the old one |
| Excluded in `overrides.json` | `delete_excluded` | Delete the object, drop the entry (logged) |
| Excluded, but the manifest has no upload | `check_excluded` | HEAD the key the catalog would use; if an object there carries this file's `drive-id` (an upload the manifest never recorded), delete it |
| The size probe failed (`size_bytes` empty; the catalog flags the row `probe_failed`) | `probe_failed` | Nothing: no download, no delete, no key change. The run warns and exits 1 |
| The catalog no longer gives an uploaded row an audio key | `kept_not_audio` | Default: the object and entry stay. With `--prune`: `delete_not_audio`, which deletes the object and drops the entry |
| Gone from Drive | `kept_deleted` | Default: the object stays, and the entry gets `missing_since`. Drive owners reorganize, and a file that comes back with the same ID is `reappeared`. With `--prune` the action is `delete_pruned`, but only when all of the prune rules below hold; otherwise it stays `kept_deleted` with the reason |
| Gone from Drive, or excluded, and never uploaded | `drop` | Remove the entry only |
| `normalize()` says not audio (PDF, ZIP, HTML, playlist, empty file) | outcome `skipped` | Recorded with its reason and source hash; nothing uploaded. Not retried until the source or `VERSION` changes (`skipped_unchanged`) |
| Anything else fails | outcome `failed` | Retried next run (`retry`). `NormalizeError` other than not-audio is retried once at once. If the file was already uploaded, the old object, its key and its entry stay and get `last_error`/`attempts`. After 3 failures on the same source it is `quarantined` |
| Failed 3 times on the same source | `quarantined` | Not tried again until the source changes or `--retry-quarantined` is given. Listed in TODO.md's audio section |
| Nothing changed | `noop` | — |

**Prune rules.** `--prune` deletes the object of a file gone from Drive only if all of these hold:
- the crawl was validated as complete (the crawl capture has `"complete": true`, which only the current `crawl_drive.py` writes; the gurari and baras captures of 2026-12-10 predate it, see their `raw/README.md`);
- the file was already missing on an earlier crawl at least 24 hours before this one (`missing_since` is set from the crawl time the first time a file is missed, so one bad crawl can never delete anything);
- its parent folder is in this crawl (by `drive_parent_id`, or by the folder path for entries written before that field existed). If the whole folder vanished, a person should look first;
- the crawl did not shrink below half the manifest (otherwise `--prune` refuses to run at all).

**Not audio, or a passing failure.** `normalize()` decides from the bytes. A file it calls `not_audio:<kind>` (pdf, zip, html, playlist, empty) is `skipped`; if an older upload of it exists, that object is deleted. A source that looks like audio but does not decode is an error, not a skip: if it was uploaded before, the upload is kept and the file is `failed`. An ffmpeg or ffprobe that is killed (by a signal, the OOM killer or a timeout) raises `TransientError`: the file is `failed` and retried, and nothing is deleted.

**Quarantine.** Each failure adds 1 to `attempts`, counted per source (`attempt_source`: size, date and `Last-Modified`). On the third failure the entry gets `quarantined: true`, and later runs plan `quarantined` instead of downloading it again. A new source resets the count. `--retry-quarantined` tries them anyway.

**Moves in order.** Renames that touch each other's keys run in waves: if A moves to B's old key and B moves to C's, C goes first, then B, then A. A cycle (two files swapping names) is broken by first copying one member to a parking key, `<r2_prefix>audio/.sync-tmp/<drive_id>.mp3`, which is deleted once the cycle is done. The manifest entry is updated before the old key is deleted, so a crash in between leaves an extra object, never a missing one.

**Reconcile.** `--reconcile` lists every object under `<r2_prefix>audio/`, HEADs it, and sorts it into `ok`, `no_drive_id_metadata`, `unrecorded_upload` (it sits at the key the catalog gives its file, but the manifest has no upload for it: a run killed between upload and save; kept, the next sync overwrites it), `orphan_unknown_drive_id` (its drive-id has no manifest entry and the catalog puts no file there), `orphan_stale_key` (its file has a manifest entry, but not at this key) or `vanished` (deleted while listing). Manifest entries whose object is missing are reported as `manifest_entry_without_object`; `--verify` re-encodes those. With `--prune`, only the two `orphan_*` classes are deleted. Objects without `drive-id` metadata are only reported.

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
   "source": {"size_bytes", "drive_modified", "drive_last_modified", "sha256", "format", "codec", "sample_rate", "channels",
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
   "drive_parent_id": "...",                            // the Drive folder it was in; prune checks it is still listed
   "last_error": "...", "last_error_at": "...",         // status failed, or a failed update of an uploaded file
   "attempts": 1, "attempt_source": {...},              // failures on this source; reset when the source changes
   "quarantined": true,                                 // 3 failures on the same source
   "missing_since": "..."                               // first crawl that missed it; kept in R2 unless pruned
  }
 }
}
```

Other objects under `<r2_prefix>catalog/`: `files.json` and `series.json` (the project's catalog as one JSON list each, rows in path order, with `drive_url` links to the originals and, in `files.json` only, `public_url`, set for files the manifest records as uploaded; join to the manifest on `drive_id` to see what is actually uploaded) and, while a sync runs, `sync.lock`. In the repo the same tables are sharded JSONL (`data/catalog/files/`, `series/`) because of the 256 KB cap on committed files; the R2 copies carry the same rows and columns except the derived shard `key`, plus `public_url` in `files.json` (too long for the 2,000-character shard lines once Hebrew is percent-encoded; `data/audio/files/` carries it).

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

1. Make the folder: `mkdir -p <name>/{scripts,data,docs,raw}` and add `<name>/data/overrides.json` containing `{"folders": {}, "files": {}}`. Captures in `raw/` are gitignored: write `<name>/raw/README.md` (recapture rules: URLs, params, scripts, rate, expected counts, quirks; copy baras's) and, after the first crawl, `raw/SHA256SUMS`.
2. Write `<name>/sync.json`: `{"name": "<name>", "drive_root_id": "<folder id from the Drive URL>", "r2_bucket": "chassidus", "r2_prefix": "<name>/", "artist": "...", "album_format": ["{series_clean}", "{collection}"], "public_base_url": "https://chassidus.torahlearningtools.com/"}`. `public_base_url` is optional: the public route to the bucket root (https, ending in `/`); with it, `public_url` = base + percent-encoded key. The prefix must be new and must not be used by anything else in the bucket.
3. Crawl: `python3 drive-sync/scripts/crawl_drive.py --project <name>` and `python3 drive-sync/scripts/probe_sizes.py --project <name>`.
4. Copy `baras/scripts/build_catalog.py` to `<name>/scripts/` (its extension handling is the more defensive of the two), set `R2_AUDIO_PREFIX = "<name>/audio/"`, and adapt the taxonomy (`classify`, the filename parsing) to the new folder layout. It writes `data/catalog/files/` and `series/` through `drive-sync/scripts/tables.py` (sharded JSONL keyed by `hash_key(drive_id)` / `hash_key(folder_drive_id)`). Keep the output columns, so all catalogs can be queried together; `drive_id`, `drive_url`, `drive_path`, `folder_path`, `size_bytes`, `drive_modified`, `title`, `series`, `part_number`, `recorded_date`, `language`, `r2_audio_key` and `excluded` are what the sync reads. Run it, read the flags, and write `docs/catalog.md` and `data/README.md` (copy the `audio/` sections from an existing project).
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
- **Audio warnings in TODO.md:** a file gets a row only for something a person can act on: failed, quarantined, skipped (not audio), `ok: false`, noisy, very quiet, loudness off target, a failed update, or severe clipping (at least 0.15% of the source's samples at full scale: full-scale samples ÷ (duration × sample rate × channels counted), `SEVERE_CLIP_FRACTION` in `build_todo.py`, chosen so that only the clear outliers of baras, 14 of 158 clipped files, are listed). Everything else (milder clipping, a source true peak over 0 dBTP, upsampling, minor decode errors) is one summary paragraph of counts. Ack a listed file with `audio_warning` in `ack_flags`.
- **Killed mid-run:** the manifest is never more than 10 files or 5 minutes behind. Objects uploaded after the last save are simply redone. The R2 copy is overwritten with identical bytes (the encode is deterministic).
- **Crawl failure:** a folder page that is not a listing, or whose entries do not all parse, fails the whole crawl after retries, and the run stops before planning. Even a crawl that passes validation but misses files deletes nothing on its own: deletions need `--prune` and a second crawl at least 24 hours later that still misses the file while listing its folder.
- **Size probe failure:** the row keeps its audio key, is flagged `probe_failed` in the catalog and is left alone by the sync; the run exits 1.
- **Lost lock:** stop, save nothing, exit 3.
- **Orphans** (objects the manifest does not know, e.g. from a run killed between upload and save): `--reconcile` lists them; `--reconcile --prune` deletes them.
- **Object missing or tampered with in R2:** `--verify` finds it and re-encodes.

## Copied sources: `"audio_mode": "copy"`

mayonei/, heichalmonsey/, alperowitz/, klyne/, greenwald/ and kaplan/ keep the source's own bytes instead of a normalized MP3. A project without the setting (gurari/, baras/) works exactly as described above. In copy mode:

| Setting in `sync.json` | Effect |
|---|---|
| `"audio_mode": "copy"` | Upload the bytes unchanged to `<prefix>staging/<drive_id>.<ext>`. The key depends on the Drive id alone, so a rename or a move changes nothing in R2. A video, a WMA or an uncompressed or lossless file (WAV, AIFF, FLAC) gives an mp3 of its audio (mono, 64 kbps; `method` `derived_from_...`). A lossless file that an earlier run copied as it was is done again, and its mp3 replaces the old object |
| `"drive_roots": [{"id", "label", "resource_key"}]` | Instead of `drive_root_id`: several Drive folders in one project (each path starts with its label), or a folder that needs a resource key |
| `"drive_public": false` | The Drive is not open to everyone, so the sites give no link from a recording to its file there (default true) |
| `"drive_local": true` | The folder is shared with one account, not public: read it through Google Drive for desktop (`scripts/local_drive.py`, which only reads). The mounted path is a setting of the computer (`DRIVE_LOCAL_<NAME>` or the gitignored `drive-sync/work/local.json`). With several `drive_roots`, the setting in `local.json` is `{"<folder id>": path}`; one folder that is off stops the whole run. A drive that is off stops the run |
| `"raw_pcm": {"<drive id>": {"sample_rate": 16000, "channels": 2}}` | A WAV that lost its header (16-bit samples alone, "nothing decoded"): the header is put back before the file is compared and becomes an mp3. Take the numbers from its sibling files and check that they give a likely length. The recorded `sha256` and size stay those of the file in the Drive |
| `"youtube": {"channel": "https://www.youtube.com/@..."}` | The same source's channel, read by `ytchassidus/scripts/` with `--project NAME` |

**Duplicate hold.** Before an upload every new file is compared by audio (`scripts/audio_match.py`: loudness envelopes, r ≥ 0.7 the same, r < 0.4 different) with the archive's recordings, with every file of the copied sources checked before it, and by sha256. For the archive, `scripts/archive_probes.py` keeps a two-minute stretch of every recording of the teachers concerned (one small Range request each; gitignored, resumable, with a copy in R2 at `drive-sync/probes.jsonl` that every run starts from; run it after a source has grown, and on a computer that has probes R2 lacks run it with `--push`), and the whole new file is searched for all of them, whatever their lengths, titles or teacher. Before 2026-12-24 only about a dozen recordings of like length were listened to, and copies trimmed differently were missed. A file that lies whole inside a recording we have is `same`, also when ours is longer (`contained_in`); more than 10 seconds of real audio beyond ours, at an end or inside, makes it `longer` (`extra_s`); silence does not count. Only a confirmed copy (`same`) is `held`: recorded in the manifest and `data/audio/files/`, never uploaded, not downloaded again while the source is unchanged. A longer, partial or unclear match goes up and keeps its verdict. Envelopes are kept in R2 (`<prefix>catalog/envelopes/`, about 14 KB an hour) and fetched at the start of a run (`scripts/match_store.py`), so a fresh clone compares without downloading audio again. When the rules change (`audio_match.VERSION`), `scripts/recheck.py` checks the files done earlier again from those envelopes; it deletes nothing, so an uploaded file found to be a copy stays in R2 as `uploaded` with `match_verdict` `same`.

**Quota.** Google stops serving a Drive after too many downloads (seen on 2026-12-24 after about 55 GB from one Drive in half an hour; its page says up to 24 hours). A copied source's run stops at the first such answer and records nothing against the file. Give big sources a daily limit, `--max-gb 40`, and run again the next day. Where the same folder is on a mounted drive, `--mounted` reads the files from there for that run; ids, keys and the manifest are the same, so the two routes continue each other's work.

The guards are the same: complete-crawl validation, the run lock, the prefix guard, the manifest in R2, no deletion without `--prune`. The catalog is built by `scripts/source_catalog.py`, called by each project's `scripts/build_catalog.py`. Tests: `tests/test_audio_match.py`, `tests/test_copy.py`, `tests/test_local_drive.py`. On Windows set `PYTHONUTF8=1`.
