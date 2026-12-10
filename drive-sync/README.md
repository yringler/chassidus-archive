# drive-sync: shared tooling for mirroring Drive audio archives to R2

This is a tooling project, not an archive. Its scripts take any project folder in this monorepo that holds a `sync.json` (currently [gurari/](../gurari/) and [baras/](../baras/)) and keep a Cloudflare R2 copy of its public Google Drive folder up to date. The R2 copy holds normalized MP3s, the catalog, and a manifest of what is uploaded. Originals stay in Drive. Everything is re-runnable: a run crawls Drive again and does only what changed since the last run.

**Start here:** [docs/sync.md](docs/sync.md) covers how to run it, the action rules, the manifest schema, failure handling, timing, and how to add a project.

```sh
set -a; source /path/outside/repo/r2.env; set +a     # AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, R2_ENDPOINT
python3 drive-sync/scripts/sync.py --project baras --dry-run
python3 drive-sync/scripts/sync.py --project gurari --max-hours 2   # repeat until done
```

| If you need… | Open |
|---|---|
| How to run a sync, what each action does, the manifest format, adding a project | [docs/sync.md](docs/sync.md) |
| The sync itself | `scripts/sync.py` |
| Why the audio output looks the way it does (96 kbps mono, −18 LUFS, tags), with measurements | [gurari/docs/audio-normalization.md](../gurari/docs/audio-normalization.md) |
| The normalizer: `probe()`, `normalize()`, `retag()`, `VERSION` | `scripts/normalize_audio.py` |
| Crawl a Drive folder tree (no auth) → `<project>/raw/drive_tree.json` | `scripts/crawl_drive.py --project P` |
| File sizes and served types without downloading → `<project>/raw/drive_sizes.json` | `scripts/probe_sizes.py --project P` |
| Human decisions (`exclude`, `set`, `ack_flags`) re-applied on every build; imported by each project's `build_catalog.py` | `scripts/overrides.py` |
| Regenerate the review queue in `<project>/TODO.md` | `scripts/build_todo.py --project P` |
| `--project` resolution, `sync.json` loading, the album-tag template | `scripts/project.py` |
| Python packages | `scripts/requirements.txt` (`boto3`; also needs `ffmpeg`/`ffprobe` on PATH) |

## What stays in each project

- `sync.json`: Drive root ID, R2 bucket and prefix, ID3 artist and album format.
- `scripts/build_catalog.py`: the taxonomy, which is specific to each archive. It reads `raw/` and writes `data/catalog/`.
- `raw/`, `data/` (`catalog/`, `audio/files.*`, `audio/sync_log.csv`, `overrides.json`), `docs/`, `TODO.md`.

## Where things live in R2 (bucket `chassidus`)

| Key | What |
|---|---|
| `<prefix>audio/<Drive path>.mp3` | Normalized audio. Metadata: `drive-id`, `source-sha256`, `normalizer-version` |
| `<prefix>catalog/manifest.json` | What is uploaded, per drive_id: the source of truth for the sync |
| `<prefix>catalog/files.json`, `series.json` | The project's catalog, including `drive_url` links to the originals |
| `<prefix>catalog/sync.lock` | Present only while a sync runs |

The scripts never write or delete outside the project's prefix. The bucket holds other content.

## Tests

```sh
python3 drive-sync/tests/run_all.py     # all three files; exits non-zero on any failure
```

Offline regression tests (needs `ffmpeg`/`ffprobe` and `boto3`, about 20 s). They never touch R2 or the network: a fake S3 client stands in for boto3, credentials are stripped from the environment, and sockets are blocked. Everything they write goes into a temporary directory.

| File | Covers |
|---|---|
| `tests/test_sync.py` | `sync.py` plan/run rules: probe failures, encode verdicts, crawl-page validation and prune, the R2 lock, orphans and reconcile, move ordering, quarantine, manifest saves, an end-to-end run. Copies `baras/` (read-only) into the temp dir. |
| `tests/test_audio.py` | `normalize_audio.py` on synthetic audio: WAV header repairs, not-audio verdicts, killed decoders, Ctrl-C isolation |
| `tests/test_todo.py` | `build_todo.py` never drops hand-written text in `TODO.md` |
| `tests/fixtures/drive_pages/` | Saved public Drive listing pages (baras root and two empty folders) for the crawl parser |
