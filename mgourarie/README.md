# mgourarie: R' Moshe Gourarie's shiurim on Telegram

This project catalogs the public Telegram channel **"Shiurim Bais Levi Yitzchock of Pomona"** (https://t.me/mgourarie): English shiurim by **R' Moshe Gourarie**, the same teacher as [gurari/](../gurari/README.md) (Reb Moshe Eliyohu Gourarie, unified speaker 73; owner-confirmed 2026-12-16). It answers two questions: which of the channel's recordings the archive already has, and, for the rest, where their normalized audio is.

- **Source:** https://t.me/mgourarie, 191 media messages posted 2018-07 to 2022-01. Of six classes by other or unknown speakers, one is catalogued (#5, R' Shlomy Kaplan, a speaker already in the archive) and five are left out under the owner's rule ([docs/catalog.md](docs/catalog.md#other-speakers)). That leaves **186 catalogued messages in 28 series**: Rebbe's maamarim and Hemshech 5666 (130), Tanya In Depth (47), Likkutei Sichos (6), Moadim (2), Halacha (1).
- **Already in the archive:** 173 of R' Gourarie's 185 are the same recordings as gurari Drive files, found by duration runs and checked by audio ([docs/crosswalk.md](docs/crosswalk.md)). Their rows link to the gurari file, its chassidus.com item and unified recording; they are not uploaded again.
- **New:** 10 recordings (5.4 hours) are uploaded to R2 as normalized MP3s (96 kbps mono, −18 LUFS, gurari's ID3 tags), under `mgourarie/audio/<English layout>.mp3`: `https://chassidus.torahlearningtools.com/mgourarie/audio/Tanya/Perek 17/Perek 17 - Part B.mp3`. Catalogued only: a repost (#40), a `.docx` of notes (#130), and #5, held until its audio is compared with a possible chassidus.com copy ([TODO.md](TODO.md)).
- **R2:** bucket `chassidus`, prefix `mgourarie/`: `audio/` and `catalog/` (`files.json`, `series.json`, `manifest.json`). **Originals are not copied.** Each catalog row links to its Telegram message (`source_url`).

**Start here.** Find your question in this table. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| **What still needs a human:** owner questions, decisions taken, what is left undone | [TODO.md](TODO.md) |
| What is in the channel, how each field is derived, the owner's structure, anomalies | [docs/catalog.md](docs/catalog.md) |
| **Which messages the archive already has**, the method, chance controls, right and wrong examples | [docs/crosswalk.md](docs/crosswalk.md) |
| **One row per message:** series, part, perek, title, dates, unified sids (`u_*`), the archive match, R2 key | `data/catalog/files/` (sharded JSONL) |
| One row per series | `data/catalog/series/` |
| Which gurari folder each message's series continues, and its part number there | `data/catalog/gurari_place/` |
| Per message: the matched gurari file, chassidus.com item, unified recording, tier and evidence | `data/crosswalk/archive/`, `data/crosswalk/summary.json` |
| What was uploaded, with per-file audio results | `data/audio/files/`, `data/audio/sync_log.csv` |
| The structure (series, part, perek per message) and the exclusions | `data/structure.json` |
| **Links to unified/**: the label map | `data/unified_map.json`, [docs/catalog.md](docs/catalog.md#how-each-field-is-derived) |
| Column definitions and the shard format | [data/README.md](data/README.md) |
| How to recapture the channel (not committed) | [raw/README.md](raw/README.md) |
| The audio output spec | [../gurari/docs/audio-normalization.md](../gurari/docs/audio-normalization.md) |
| Upload settings (bucket, prefix, artist, album format) | `sync.json` |

## How to update

The channel is not a Drive, so `drive-sync/scripts/sync.py` does not run it (`sync.json` has no `drive_root_id` on purpose). The scripts here reuse drive-sync's encoder, tags and R2 guard:

```sh
py mgourarie/scripts/probe_source.py --source <download folder> --ffprobe <ffprobe>   # raw/ (see raw/README.md)
MGOURARIE_SOURCE=<download folder> py mgourarie/scripts/crosswalk.py --audio             # data/crosswalk/
py mgourarie/scripts/build_catalog.py                                                    # data/catalog/
set -a; . /path/outside/repo/r2.env; set +a
py mgourarie/scripts/upload.py --source <download folder> --dry-run
py mgourarie/scripts/upload.py --source <download folder>
```

The upload is resumable and idempotent: it keeps drive-sync's manifest in R2 (`mgourarie/catalog/manifest.json`), skips a file whose source hash, normalizer version and tags are unchanged and whose R2 object is present at the recorded size, and only retags when only the tags changed. It never deletes. A new message needs an entry in `data/structure.json` first; the build stops on any message it does not know.

## Scripts

| Script | Does |
|---|---|
| `scripts/structure.py` | Loads `data/structure.json`; the layout rule (`key_stem`) |
| `scripts/probe_source.py` | Capture: copies the downloader's manifest and probes every file (sha256, ffprobe) into `raw/` |
| `scripts/crosswalk.py` | Matches each message to gurari (duration runs, audio envelopes) and chassidus.com; `--check` compares with the committed tables |
| `scripts/build_catalog.py` | Builds `data/catalog/` |
| `scripts/upload.py` | Normalizes and uploads the new recordings; writes `data/audio/` and the R2 catalog |
