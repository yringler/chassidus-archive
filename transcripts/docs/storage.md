# Where transcripts are kept, and how to back them up

**Owner's decisions, 2026-12-22**

- Transcripts, with their timestamps, live **in R2, not in git**. Git holds only the list of them ([../data/files/](../data/files/README.md)). A small script downloads everything, so that copies can be kept elsewhere (Google Drive, an offline disk): losing transcripts that were paid for is the thing to prevent.
- They **may be publicly downloadable**, like the audio. So backing up needs no password. No site links to them for now.

**What they are.** Raw machine transcripts, not corrected by anyone. Words, names, sources and quotations can be wrong. Every file says so in its first field (`note`), with the model and the date.

## Back up (for the owner)

You need Python 3.10 or later and an up-to-date copy of this repository (`git pull`). Open a terminal in the repository folder.

**To an external disk** (D: here):

```
python transcripts\scripts\backup.py --to "D:\Transcripts backup"
```

Run the same line again whenever there are new transcripts, or if it was interrupted. It reads what is already there, fetches only what is missing or damaged, and ends with `ALL GOOD` or a list of what is wrong. It never deletes anything in the folder.

**To Google Drive as well.** With Google Drive for desktop installed, your Drive is a drive letter (usually `G:\My Drive`):

```
python transcripts\scripts\backup.py --to "D:\Transcripts backup" --bundle "G:\My Drive\Transcripts backup"
```

This puts the transcripts on Drive as a few zip files of up to 250 MB, because Drive takes very long over tens of thousands of small files. Transcripts added later go into further zip files; those already uploaded stay as they are. Wait until the Drive icon says everything is synced before you turn the computer off: the script cannot see whether Google has finished uploading. If you do not want the separate files on a disk, any folder on the computer will do for `--to`.

**To check a backup** (once or twice a year, and after moving it to another disk):

```
python transcripts\scripts\backup.py --to "D:\Transcripts backup" --check
```

It downloads and changes nothing, and works on either folder. Each backup also holds the list and the program itself, so without this repository `python backup.py --check --to "D:\Transcripts backup"`, run inside the folder, does the same. On a Drive folder that is set to stream files, checking makes Drive fetch the zip files back.

**To put lost files back online**, from either folder:

```
python transcripts\scripts\backup.py --to "D:\Transcripts backup" --restore
python transcripts\scripts\backup.py --to "D:\Transcripts backup" --restore --confirm
```

The first line only shows what is missing online and what it would upload. The second uploads it. It never replaces or deletes anything online: a file that differs is reported and left. This needs `pip install boto3` and the key file `r2.env` in your user folder.

| Exit code | Meaning |
|---|---|
| 0 | everything on the list is there and correct |
| 1 | something is missing or damaged, or (`--restore` without `--confirm`) waits to be uploaded |
| 2 | could not run: no such disk, disk full, connection down, no list yet |
| 130 | stopped with Ctrl+C |

### What is in a backup folder

| | |
|---|---|
| `transcripts\<source>\<id>\….json.gz` | the transcripts, under the same names as in R2 |
| `bundles\transcripts-bundle-0001.zip`, `….index.jsonl` | with `--bundle`: the same files in zip files, and what each holds |
| `lists\transcripts-<date>-<checksum>.jsonl.gz` | the list with sizes and checksums; a new file each time it changed |
| `_damaged\` | copies that failed their checksum, set aside when a good one replaced them |
| `_incomplete\` | downloads that were cut off |
| `backup.py`, `READ ME.txt` | the program and a note |

One good copy of a transcript in the folder, separate or in a zip file, counts as there.

## The order that keeps them safe

**The bulk run** ([run-from-cloud.md](run-from-cloud.md)) does steps 1 to 3 by itself, without this computer: each result goes from the rented machine to a scratch folder in R2 (`transcripts/_run/…`), is checked and packed with the same rules, added under a free name, and its size and checksum are read back. Then `python transcripts/scripts/store.py adopt --run r1` writes the list in `data/files/` from what the run published; it needs no credentials. Steps 4 and 5 stay the same.

**A run from this computer** (tests). A transcript exists only on a rented machine, then only on this computer, until these steps are done:

1. The runner copies its output to `C:\Users\ybrin\vast-transcripts\recordings\`. **Do not delete that folder** until step 6.
2. `python transcripts/scripts/store.py pack`: checks each transcript and packs it into `~/transcripts-packed/`. Refused files are named; the rest go on.
3. `python transcripts/scripts/store.py upload`, read what it says, then again with `--confirm`: uploads what is missing, asks R2 for each file's size and checksums, and marks it `uploaded` in the list. It also fetches 3 files from the public address and compares them.
4. Commit `transcripts/data/files/` (once per batch, after the upload: marking the rows rewrites them).
5. `backup.py` to a disk and to Google Drive.
6. `store.py verify` and `backup.py --check` both clean: the transcripts are now in R2 and two other places, and the raw folder may go, except files `pack` refused: those exist nowhere else.

`pack` and `upload` can be repeated after any stop; `store.py verify` compares the list with R2 at any time and only reads.

## In R2

Names under `transcripts/` that begin with an underscore are not transcripts: `_public/` is the bulk run's status and lists, `_run/` its scratch folder. `store.py` and `backup.py` ignore them.

Bucket `chassidus` (the audio's), public at `https://chassidus.torahlearningtools.com/`:

```
transcripts/<source>/<id>/<model>-<model revision>-<settings>.json.gz
transcripts/gu/447174166919/en-0a363e9-fp16-beam5-b16-vad-repair.json.gz
transcripts/gu/447174166919/en-0a363e9-fp16-beam5-b16-vad-first1200s.json.gz    (partial: the first 20 minutes)
```

`<source>` and `<id>` are the two halves of `qid` ([../data/README.md](../data/README.md#keys)). The first 7 characters of the model's revision are in the name because the runner calls its models `he`, `yi` and `en`: a newer version of a model would otherwise want the same name.

**Nothing is ever overwritten.** Another model, revision or setting is another file. Every upload carries `If-None-Match: *`, so R2 itself refuses a name that is taken, and the code has no delete. If the same model and settings are run twice on one recording and the text comes out different, `pack` keeps the first and names the second; give the second run another settings id to keep both.

### The file

Gzipped UTF-8 JSON, one segment a line. Everything the runner wrote is kept, with `note` and `coverage` added:

```
{"note": "Machine transcript by mobiuslabsgmbh/faster-whisper-large-v3-turbo, 2026-12-22. Not corrected by a person: words, names and quotations can be wrong.",
 "format": 2, "qid": "gu:447174166919", "src": "gu", "id": 447174166919,
 "audio": {"url": "https://…/Shiur%209.mp3", "bytes": …, "sha256": "…", "duration_s": 1200.0},
 "language": "en", "model": {"name": "en", "repo": "mobiuslabsgmbh/faster-whisper-large-v3-turbo", "revision": "0a363e91…"},
 "settings": {"id": "fp16-beam5-b16-vad-first1200s", "compute": "float16", "beam": 5, …},
 "date": "2026-12-22T14:00:00Z", "speech_s": 1129.7, "chunks": 43, "loops": 0, "loops_fixed": 0, "words": 3704, "avg_logprob": -0.1556,
 "segment_fields": ["start", "end", "text", "avg_logprob", "no_speech_prob", "compression_ratio", "flags", "word_times"],
 "coverage": {"from_s": 0, "to_s": 1200.0, "partial": true}, "segments": [
[0.0, 28.19, "So anyway, so yeah, so we said, we're in the middle of essay, right? …", -0.181, 0.0, 1.87, 0, [0,21,98,21,30,95, …]],
…
]}
```

(The head is one line in the file.) **Every word has a time** (format 2, 2026-12-22): `word_times` holds three integers for each space-separated word of the text, in order: start after the phrase's start and length, both in hundredths of a second, and probability (0–100). `flags` is a sum: 1 decoded again after a loop, 2 no word times (alignment failed), 4 an unlikely number of words for its length. `audio` names the exact file that was heard. **A full transcript is refused without the audio's size and SHA-256.** A run over the first minutes only (`first<n>s` in its settings) is packed only with `--include-partial`, is marked `partial` in the file, in the list and in R2's metadata, and has the stretch in its name, so it cannot pass for the finished transcript.

### Served byte for byte

Checksums only help someone who downloads if the public address returns the very bytes that were uploaded. Seen on the live address on 2026-12-22 (read only; the bucket had no `.gz` file to try):

| Object | Asked with `Accept-Encoding: gzip, br, zstd` | Bytes as stored? |
|---|---|---|
| `application/json` (`chasidutnet/catalog/manifest.json`) | Cloudflare compresses it on the way (`Content-Encoding: zstd`, no length) | no |
| `application/zip` (`downloader/latest/…-linux.zip`, 16 MB) | as it is, with its length | yes, MD5 equal to R2's |

Cloudflare's [list of types it compresses](https://developers.cloudflare.com/speed/optimization/content/compression/) has `application/json` and not `application/gzip`; and an object stored with `Content-Encoding: gzip` may be unpacked for a client that does not ask for gzip. So transcripts are uploaded with:

- `Content-Type: application/gzip`, and **no** `Content-Encoding`;
- `Cache-Control: public, max-age=31536000, immutable, no-transform` (`no-transform` tells Cloudflare to leave the body alone; a file never changes, so it may be cached for good).

`backup.py` asks with `Accept-Encoding: identity` and its own `User-Agent` (Cloudflare answers 403 to Python's default). Tested on 2026-12-22 with the first real files: a `.json.gz` is served byte for byte, with and without `Accept-Encoding: gzip, br, zstd`, and `backup.py` with `--bundle` and `--check` passed on all of them. `store.py` still fetches a few files both ways every time and says so if the bytes differ.

### Same content, same bytes

The gzip header is fixed (no name, time or system), so packing again on the same Python gives the same file. Another build of zlib may pack the same text into other bytes (Python 3.14 on Windows uses zlib-ng: the 30 samples packed with it and with Python 3.10 have the same text and other bytes), which changes the SHA-256. That is why the list also has `content_id`, the hash of the text before compression: `pack` compares that, and a file already in R2 is never packed again.

## What `pack` checks

| | |
|---|---|
| Refused | does not parse, wrong place or word count; no text; a segment out of order, ending before it starts or more than 2 s after the audio; a missing time or confidence; a full transcript with no audio size and SHA-256 |
| Flagged, kept | `loops`: at least 60 s, or 5% of the audio, in segments that repeat themselves (over 30% of three-word sequences already heard in the segment, the runner's own rule) or repeat the segment before; `length_differs`, `size_differs`: from the catalog's length (over 1% and 5 s) or size; `speech_without_text`: segments cover under half of the speech found; `not_in_catalog`; `audio_not_identified`: a partial run with no size and SHA-256 |

On the 30 sample transcripts (2026-12-22) `loops` flagged 2: `rid:1005799` (Yiddish, 304 s of 1,200) and `yt:11449` (English, 62 s). A recording with no speech at all is refused as "no text"; the raw file stays where it is.

The runner's format is read in one place, `scripts/raw_reader.py`.

## Size and cost

Measured with `store.py measure` on the 30 real samples (10 per language, the first 20 minutes each, 10 hours in all):

| | Raw JSON, KB per audio hour | Packed, KB per audio hour |
|---|---|---|
| English | 59.1 | 22.6 |
| Hebrew | 60.4 | 19.7 |
| Yiddish | 75.1 | 21.7 |
| All | 64.9 | 21.3 |

That is without word times. With them, the first 14 files came to 135 KB raw and 48 KB gzipped an hour, about 4.2 GB and 1.5 GB for the archive. Without them, for the 31,403 hours to be transcribed, one transcript each (estimate): **2.0 GB raw, 0.67 GB packed**. Each further model over everything adds as much again.

R2 costs $0.015 per GB a month, $0.0185 from 2027-03-15 ([pricing](https://developers.cloudflare.com/r2/pricing/), read 2026-12-22): about **one cent a month**. Downloads are free. Uploading about 56,000 files is 56,000 write operations plus as many checks: about $0.27, or nothing if the month's free allowance is not used up.

The list in git: 676 bytes a row, so 38 MB for one transcript of each of the 56,228 recordings (6.7 MB compressed, which is what git stores). One source's folder can hold about 85,000 rows before its `manifest.json` reaches the repo's 40 KB limit; `store.py` warns at 80%.
