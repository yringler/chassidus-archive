# Runbook: the audio pass on your own computer

The channel's overlap with the archive ([overlap.md](overlap.md)) is an estimate from durations and titles. This pass checks it by audio and copies the channel's audio into R2, a batch at a time:

**download a batch (about 50 GB) → compare every video with its archive candidates → make the mp3 → upload to R2 → verify → delete the batch → record → next batch.**

It has to run on your computer: YouTube answers per-video requests from a cloud server with a bot check, and we do not work around that. The rules are in [`../scripts/audio_pass.py`](../scripts/audio_pass.py) (the batch) and [`../scripts/audio_check.py`](../scripts/audio_check.py) (sample, comparison, build). The recapture rule is C3 in [`../raw/README.md`](../raw/README.md).

## Owner decisions (2026-12-18)

- **What goes into R2:** an mp3 made from the video's audio stream (YouTube has no mp3): mono, 64 kbps, 44.1 kHz, method `derived_from_youtube_audio`. The downloaded stream itself is not kept.
- **What is uploaded:** every video except those the audio confirms as copies of a chasidut.net item (chasidut's own copy is already in R2 under `chasidutnet/`). Copies of HM or otzer recordings are uploaded, and so are chasidut matches the audio does not confirm or is unsure of.
- **Audio shorter than the listing** (2026-12-21): an mp3 more than 2 s or 1% shorter than the listed length is held back (state `compared`, retried next run). When it stays short on a second download, YouTube's own stream is short (the video runs on after the sound ends). With the owner's OK, upload it as is: `--only <n,...> --accept-short <n,...>`, which uploads it when the mp3 is as long as the stream and records `duration_note` `stream_shorter_than_listing`. The first five: n 7784, 8872, 8873, 8958, 8988.
- **Where:** bucket `chassidus`, root prefix `ytchassidus/`. A new upload goes to `ytchassidus/staging/<video_id>.mp3`; `r2_layout.py` and `r2_move.py` then move it to its readable folder under `ytchassidus/audio/` ([r2-layout.md](r2-layout.md)), where all 10,100 of 2026-12 are. The record in R2 is `ytchassidus/catalog/manifest.json`.

## 1. Once: prerequisites (Windows)

Open PowerShell.

1. **Python 3.10 or later.** `py --version`. If it is missing: `winget install Python.Python.3.12`, then open a new PowerShell.
2. **Python packages:** `py -m pip install -U yt-dlp numpy boto3`
3. **ffmpeg** (includes ffprobe): `winget install Gyan.FFmpeg`, then **open a new PowerShell** so it is on PATH. Check with `ffmpeg -version` and `ffprobe -version`.
4. **Node (optional, recommended):** `winget install OpenJS.NodeJS.LTS`. yt-dlp uses it to read YouTube's player. The script adds `--js-runtimes node` only when `node` is found.
5. **R2 credentials** in a file **outside the repository**, by default `C:\Users\<you>\r2.env` (the script's `--r2-env` default is `~/r2.env`):

   ```
   AWS_ACCESS_KEY_ID=...
   AWS_SECRET_ACCESS_KEY=...
   R2_ENDPOINT=https://<account id>.r2.cloudflarestorage.com
   ```

   The same three values as drive-sync's `r2.env`. The script reads only these, never prints them, and refuses a file inside the repository. Never commit this file.
6. **A scratch folder with room**, outside the repository, for example `D:\yt-audio` or `C:\yt-audio`. Each batch uses up to `--budget-gb` (default 50 GB) and is deleted at the end of the batch. Downloads stop early when the disk has less than 20 GB free (`--min-free-gb`).

(macOS or Linux: the same steps with `python3`, `pip`, `brew install ffmpeg` or `apt install ffmpeg`; paths with `/`.)

## 2. Get the code

```powershell
cd <your clone>\chassidus-archive
git fetch
git checkout claude/inspiring-newton-vbexnt
git pull
```

## 3. Look before you start (no network)

```powershell
py ytchassidus\scripts\audio_check.py run --dry-run --batches 3
```

It prints the next batches (videos, their `n` range, audio hours, estimated GB) and how much is left. The whole channel is about 12,800 videos, 10,500 hours: at 50 GB a batch, about **8 batches**.

Optional offline self-test (about a minute, no network): `py ytchassidus\scripts\test_audio_check.py`.

## 4. Run

**First run: the sample** (198 videos, ~180 h, ~18 GB). It gives the first rates per stratum quickly:

```powershell
py ytchassidus\scripts\audio_check.py run --sample --audio D:\yt-audio
```

**Then one batch at a time**, oldest videos first (`n` order):

```powershell
py ytchassidus\scripts\audio_check.py run --audio D:\yt-audio --budget-gb 50
```

`--batches N` runs N batches in a row (default 1; the full run used `--batches 20`, committing as each batch finished). Other switches: `--no-upload` (compare only, nothing goes to R2; those videos are downloaded again later to upload), `--workers 3` (compare and encode threads), `--only 17,18`.

**Overlap and pause.** The next batch downloads while the one before is compared and uploaded (`--on-disk 2`: at most two batches on disk, about twice the budget; `--on-disk 1` runs them one after the other). Between two batches' downloads the script waits `--pause-min 30` minutes (owner, 2026-12-19, after the first bot check came at ~7 h of nonstop downloading); comparing and uploading go on during the pause.

**Metadata.** The same yt-dlp call that downloads a video prints its watch-page metadata (description, exact upload timestamp, live status, chapters, tags, category, language, counts, caption language codes): `ytchassidus\raw\yt_meta\<video_id>.json.gz`, not committed (C4 in raw/README.md). Videos done before 2026-12-18 ~22:00 UTC have none yet.

What you see: one line per download (`b<batch> i/N`, `n`, video id, MB), one per comparison (`same` / `different` / `unclear` / `no_candidate` and the best match), then the batch summary.

**Stop and resume.** Ctrl+C is safe: progress is saved after every video in `ytchassidus\raw\audio_pass\state.json` (not committed) and in `ytchassidus\data\audio_pass\` at the end of each batch. Run the same command again to resume: downloads a stopped run left in `batch-*` folders are kept when their size and SHA-256 match the record, and compared and uploaded first, without downloading them again.

## 5. After each batch: commit and push

```powershell
git add ytchassidus/data/audio_pass ytchassidus/data/audio_checks ytchassidus/data/audio_checks.json
git commit -m "ytchassidus: audio pass batch <k>"
git push
```

Those are the only files the run changes in the repository: the per-video status table, the sample's verdicts and the summary. The cloud session builds the estimate and the docs from them. Audio never goes into the repository.

## How long, how much

Rough figures for a 50 GB batch (about 1,300 hours of audio, 1,300–1,700 videos) on a home connection of ~100 Mbit/s down, ~20 Mbit/s up. They depend on your line; the first batch will tell.

| Step | Per batch | Whole channel |
|---|---|---|
| Download from YouTube (opus format 250, ~70 kbit/s; at least 5 s between videos) | 50 GB, ~3–4 h (the 5 s gaps dominate) | ~330–400 GB, read and deleted in batches |
| Compare (HTTP Range reads of the archive files on chasidut.net, HM, otzer, R2: ~15–25 MB a video) | ~30 GB, ~2 h | ~200 GB |
| Encode to mp3 (CPU) and upload | ~35 GB up, ~4–5 h | ~230 GB in R2 (~8,000 h; chasidut copies skipped) |
| **Total** | **~8–11 h** | **~8 batches, 65–90 h of running** |

Disk: the batch's downloads (≤ budget) plus one mp3 per worker at a time.

## If YouTube shows a bot check

If YouTube answers "Sign in to confirm you're not a bot", HTTP 429 or "This content isn't available, try again later", the script **stops downloading at once**. It still compares and uploads what that batch already has, then ends. Do this:

1. **Stop.** Do not change yt-dlp clients or use a VPN or proxy. Cookies only as below. (Project rule, raw/README.md.)
2. Commit and push what the batch recorded (section 5).
3. Wait a day, update yt-dlp (`py -m pip install -U yt-dlp`), then run the same command again. It resumes. Before restarting, one metadata request (`yt-dlp --skip-download --print id <url>`) shows whether the block has lifted: the first one (2026-12-19, 06:00 UTC) had lifted about 17 h later.

There is no challenge to click: YouTube refuses the connection's signed-out requests, and a browser on the same computer proving itself does not change that for yt-dlp. Only a signed-in browser's cookies do.

**Cookies (owner decision, 2026-12-19).** The first block lifted after ~17 h; the second came ~10 min after resuming. The owner then chose to download signed in: a **throwaway** Google account, used for nothing else, signed into YouTube in Firefox, passed with `--cookies-from-browser firefox` (yt-dlp reads Firefox's cookie store at each download; nothing is copied into the repository). Never the owner's own account: yt-dlp warns that accounts used this way can be flagged or banned. Before a run, check that Firefox is signed into that account. The pacing (5 s between videos, 30 min between batches) and the stop on a bot check stay; if the throwaway account gets the bot check too, stop and ask the owner. The account's name is not written in the repository.

```powershell
py ytchassidus\scripts\audio_check.py run --audio D:\yt-audio --budget-gb 50 --batches 20 --cookies-from-browser firefox
```

After 5 failed downloads in a row (`--max-fail`) the script also stops downloading. A video YouTube no longer serves (removed, private, age-restricted) is recorded as `gone` and not tried again.

**Dubs.** A run ends with a list headed "NOT TAKEN" when YouTube offered several language tracks and none was marked original. Nothing of those was kept. What to do: [archive-ingest.md](archive-ingest.md#dubbed-tracks).

## What the run writes

| Where | What | Committed |
|---|---|---|
| `ytchassidus/data/audio_pass/` | one row per video: state, verdict, the candidates compared with their scores, R2 key, sha256, md5, bytes, format, method, YouTube's exact upload date | yes |
| `ytchassidus/data/audio_checks/`, `audio_checks.json` | the sample's pairs with verdicts; rates, the estimate, calibration (rebuilt at the end of every run) | yes |
| `ytchassidus/raw/audio_pass/state.json`, `runs.json` | progress after every video; one log entry per run | no (gitignored) |
| `ytchassidus/data/r2/` | where each uploaded mp3 is (written with `audio_pass/`) | yes |
| R2 `ytchassidus/staging/<video_id>.mp3` | new mp3s, until `r2_move.py` moves them to `ytchassidus/audio/` | — |
| R2 `ytchassidus/catalog/manifest.json` | every uploaded or skipped video's record (the R2 copy of `audio_pass` for those), rewritten after every batch | — |
| your scratch folder `batch-<k>\` | the batch's downloads; deleted at the end of the batch | never |

If `data/audio_pass/` were lost, the next run recovers every uploaded video from the R2 manifest.
