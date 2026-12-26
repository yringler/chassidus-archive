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
| Crawl a Drive folder tree (no auth) → `<project>/raw/drive_tree.json` (a gitignored capture; see the project's `raw/README.md`) | `scripts/crawl_drive.py --project P` |
| File sizes and served types without downloading → `<project>/raw/drive_sizes.json` (gitignored capture) | `scripts/probe_sizes.py --project P` |
| Read/write the projects' sharded JSONL tables (`files`, `series`, `audio_files`; key `key` = `hash_key(drive_id)`), verify them, export full CSVs | `scripts/tables.py` (`verify` / `export --project P`) on top of `scripts/shards.py` |
| Human decisions (`exclude`, `set`, `ack_flags`) re-applied on every build; imported by each project's `build_catalog.py` | `scripts/overrides.py` |
| Regenerate the review queue in `<project>/TODO.md` (flags, plus the audio triage: rows only for actionable results, counts for the rest) | `scripts/build_todo.py --project P` |
| `--project` resolution, `sync.json` loading, the album-tag template | `scripts/project.py` |
| Link a project's catalog to unified/'s subject vocabulary (`u_*` columns, from `<project>/data/unified_map.json`); used by both `build_catalog.py` | `scripts/unified_link.py` |
| Derived catalog columns the sites read instead of parsing names: `class_date`/`class_time`/`class_date_method` (files), `series_name`, `series_no`, `book_dibur`, `book_year`, `series_has_book` … (series), each with its `*_method`; used by both `build_catalog.py` | `scripts/derived_fields.py` |
| Copying a source byte for byte, with the duplicate check (`"audio_mode": "copy"`) | [docs/sync.md](docs/sync.md#copied-sources-audio_mode-copy), `scripts/audio_match.py`, `scripts/match_store.py`, `scripts/source_catalog.py` |
| Readable R2 folders for copied sources (`<prefix>audio/<speaker>/<work>/…`, one rule for Drive files and YouTube videos) → committed `<project>/data/r2_layout/`; `sync.py` moves Drive objects there, `ytchassidus/scripts/r2_move.py --project` moves the videos | [docs/r2-layout.md](docs/r2-layout.md), `scripts/r2_layout.py` |
| Python packages | `scripts/requirements.txt` (`boto3`; also needs `ffmpeg`/`ffprobe` on PATH) |

## What stays in each project

- `sync.json`: Drive root ID, R2 bucket and prefix, ID3 artist and album format.
- `scripts/build_catalog.py`: the taxonomy, which is specific to each archive. It reads the captures in `raw/` and writes `data/catalog/` through `scripts/tables.py`.
- `raw/` (only `README.md` with the recapture rules and `SHA256SUMS` are committed; the captures are gitignored), `data/` (`catalog/files/`, `catalog/series/`, `catalog/folders.csv`, `audio/files/`, `audio/sync_log.csv`, `overrides.json`; gitignored `export/` with full CSVs), `docs/`, `TODO.md`.

## Data format

Tables are sharded JSONL plus `manifest.json`, the monorepo format of `otzer/data/` and `unified/data/` (no committed file over 256 KB, no line over 2,000 characters). `scripts/shards.py` is a **verbatim copy** of `unified/scripts/shards.py` (keep it identical; `tests/test_tables.py` checks), and `scripts/tables.py` adds what the Drive projects need: the integer shard key `key = hash_key(<id>)` = `int(sha1(id)[:10], 16)` (the rule of `unified/scripts/ids.py`) of `drive_id` (series: `folder_drive_id`), `load()` in path order, the single-JSON form uploaded to R2, and CSV export. Every reader and writer (both `build_catalog.py`, `sync.py`, `build_todo.py`, `gurari/scripts/audio_header_survey.py`, the tests) goes through it. Layout and columns: each project's `data/README.md`.

## Where things live in R2 (bucket `chassidus`)

| Key | What |
|---|---|
| `<prefix>audio/<Drive path>.mp3` | Normalized audio. Metadata: `drive-id`, `source-sha256`, `normalizer-version` |
| `<prefix>catalog/manifest.json` | What is uploaded, per drive_id: the source of truth for the sync |
| `<prefix>catalog/files.json`, `series.json` | The project's catalog as single JSON lists (rows in path order, no shard `key`), including `drive_url` links to the originals and, in `files.json`, `public_url` for each uploaded file |

**Public route:** the bucket is served at `https://chassidus.torahlearningtools.com/` (each project's `sync.json` `public_base_url`), so an object's public URL is that base + its key, percent-encoded per path segment (`project.public_url`). Plain HTTP GET with range support; some clients' default user agents (Python `urllib`) get a 403 from Cloudflare, `curl` and browsers do not.
| `<prefix>catalog/sync.lock` | Present only while a sync runs |

The scripts never write or delete outside the project's prefix. The bucket holds other content: `downloader/` is the desktop downloader's latest release, written only by `.github/workflows/downloader-site.yml` (see [sites/docs/deploy.md](../sites/docs/deploy.md#downloader-files)); don't use that prefix for a project. `chasidutnet/` is not a Drive project: it holds byte-for-byte copies of video.chasidut.net's mp3s at readable keys (`chasidutnet/audio/<speaker>/<work>/…/<file>.mp3`, mapped per item in `chasidut/data/r2_layout/`) and their record `chasidutnet/catalog/manifest.json`, written only by `chasidut/scripts/upload.py` through this folder's `R2` wrapper bound to that prefix (see [chasidut/docs/r2.md](../chasidut/docs/r2.md)).

## Tests

```sh
python3 drive-sync/tests/run_all.py     # all four files; exits non-zero on any failure
```

Offline regression tests (needs `ffmpeg`/`ffprobe` and `boto3`, about 20 s). `test_sync.py` copies `baras/raw/`, which is not committed: on a fresh clone, recapture it first (`baras/raw/README.md`). They never touch R2 or the network: a fake S3 client stands in for boto3, credentials are stripped from the environment, and sockets are blocked. Everything they write goes into a temporary directory.

| File | Covers |
|---|---|
| `tests/test_sync.py` | `sync.py` plan/run rules: probe failures, encode verdicts, crawl-page validation and prune, the R2 lock, orphans and reconcile, move ordering, quarantine, manifest saves, an end-to-end run. Copies `baras/` (read-only) into the temp dir. |
| `tests/test_audio.py` | `normalize_audio.py` on synthetic audio: WAV header repairs, not-audio verdicts, killed decoders, Ctrl-C isolation |
| `tests/test_todo.py` | `build_todo.py` never drops hand-written text in `TODO.md`; the audio triage lists only actionable results (severe-clipping threshold, informational warnings, `audio_warning` acks, summary counts) |
| `tests/test_tables.py` | `tables.py`/`shards.py`: round trip, caps, collisions, empty tables, R2 JSON and CSV formats; the committed gurari/baras tables verify, no tracked file over 256 KB, `raw/` tracks only README.md and SHA256SUMS |
| `tests/test_derived_fields.py` | `derived_fields.py`: the Hebrew-calendar conversion (fixed days; 5700–5800 consecutive), Hebrew dates, series numbers, a book's trailing year, and that the committed gurari/baras catalogs carry the derived columns as the rule gives them |
| `tests/fixtures/drive_pages/` | Saved public Drive listing pages (baras root and two empty folders) for the crawl parser |
