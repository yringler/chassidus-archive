# Audio normalization

Every audio file from the Drive is re-encoded to one output format by [`drive-sync/scripts/normalize_audio.py`](../../drive-sync/scripts/normalize_audio.py), the shared module every Drive project uses. The sync script ([`drive-sync/scripts/sync.py`](../../drive-sync/docs/sync.md)) calls it on each new or changed file. This page covers what is wrong with the sources, what the output looks like and why, what the module checks, how failures are reported, and how long a full run takes.

The module is not tied to this project. It is also used for the `baras` archive, so the sample below includes baras files, and every record in the data files says which project it came from.

Evidence:

- `data/audio/source_probe_sample.json`: a full `probe()` of 25 hand-picked files (17 gurari, 8 baras). Each file was downloaded and decoded end to end.
- `data/audio/normalize_sample.json`: `normalize()` run on the same 25 files, plus 7 hand-damaged test files.
- `data/audio/header_survey/` (sharded JSONL): the first 256 KB and last 128 bytes of all 679 gurari and 199 baras files, fetched with HTTP Range requests and parsed. This covers headers only: format, ID3, first MPEG frame, Xing/LAME, WAV `fmt`.

Field definitions are in [../data/README.md](../data/README.md).

Counts are marked **[V]** when they were measured on the files named, and **[E]** when they are an estimate or an extrapolation from the sample.

## Problems in the sources

### Format and container

- **A ".mp3" that is a PDF.** `תניא - סיכום/Perokim 18-25.mp3` (337 KB, served as `application/octet-stream`, Drive shows a PDF icon) is a 2-page PDF **[V]**. Judging by the folder, it is probably a written summary. It is not audio, so `normalize()` refuses it. Whether to archive it as a PDF is a catalog decision. It is the only non-audio file in gurari **[V, header survey 679/679]**.
- **The name and the served type are not reliable in baras.** 22 baras files have no usable extension **[V]**. 18 have none at all, 3 end in a fragment like `. Text based class`, and one M4A has no extension (`can we actually bring Moshiach?`). All 22 sniff as real MP3 or MP4. The `.amr` file is served as `application/octet-stream` and is genuine AMR-NB **[V]**. The module sniffs the format from the bytes and never looks at the name or the Content-Type.
- **Container mix [V, header survey].** gurari: 669 MP3, 9 WAV, 1 PDF. baras: 141 MP3, 54 MP4/M4A (AAC, brand `3gp4`, a phone voice recorder, 2015), 3 WAV, 1 AMR-NB (8 kHz, 12.2 kbps).
- **All 9 gurari WAVs have a corrupt header [V, 9/9].** They are 16-bit mono 44.1 kHz, but the `fmt` chunk claims `block_align=4` and `byte_rate=882000` (it should be 2 and 88200). ffmpeg works out the duration from the bit depth and decodes them correctly. A player that trusts `byte_rate` shows 10× too short a duration (2:18 instead of 23:00) and seeks to the wrong places. Seeking with ffmpeg `-ss` before `-i` lands past the end and returns nothing. We checked the samples themselves: odd and even samples correlate equally (0.904 / 0.904), so the data really is mono and not mislabelled stereo. The 3 baras WAVs have correct headers **[V]**.
- **MP3s without an Info/Xing header [V, header survey].** 174 of 669 gurari MP3s and 140 of 141 baras MP3s have none. They are CBR, so the size-based duration is close, but it is still an estimate. In the sample it was 0.02 s off at most. 11 gurari files are VBR with a Xing header **[V]**. Every header-less file in the sample is CBR **[V, 8/8]**. The header survey reads only the first frame, so it cannot rule out VBR elsewhere.
- **Encoder zoo [V, header survey].** The MP3s come from LAME 3.99r (351), LAME 3.100 (112), ffmpeg remuxes (`Lavf`/`Lavc`, 32) and no tag at all (174, mostly NCH "Switch" and "Free Mp3 Wma Converter"). Two re-muxed files carry a LAME tag that says delay=0/padding=0 **[V, sample]**. As a result, the decoded length differs from the frame count by 11-22 ms, which is harmless.
- **Zero bytes after the ID3 tag.** 3 of 3 sampled baras "Free Mp3 Wma Converter" files have 208 zero bytes between the tag and the first frame **[V]**. This is harmless, and the module counts it as padding, not damage.
- **No decode errors in any real file [V, 24/24 sample].** No file had junk bytes between frames or audio lost. Damage handling was tested on hand-made files instead (below).

### Signal

- **Sample rates are all over the place.** gurari MP3s: 44.1 kHz 496, 24 kHz 95, 48 kHz 63, 32 kHz 9, 22.05 kHz 3, 16 kHz 3 **[V, header survey]**. baras MP3s are almost all 22.05 kHz (129/141), the M4As 44.1 kHz, the WAVs 24 kHz, the AMR 8 kHz **[V]**. Anything below 32 kHz has no content above half its rate. Upsampling to 44.1 kHz adds no bandwidth but does no harm.
- **Bitrates are low.** gurari: 64 kbps 417, 56 kbps 170, 128 kbps 41, 192 kbps 19, other 22 **[V, header survey]**. baras MP3: 64 kbps 129 **[V]**.
- **Stereo is fake.** In gurari, 200 MP3s are joint-stereo and 57 stereo **[V, header survey]**. Of 9 two-channel files in the sample, 4 are exact dual-mono (side signal 65-72 dB below mid) and 5 are "near mono" (side 10-15 dB below mid: one voice in a stereo recorder, or joint-stereo coding noise). None has genuinely different channels **[V, 9/9]**. All of them are downmixed.
- **Too quiet, and clipped.** Integrated loudness across the sample ranges from −27.8 to −13.2 LUFS, a 14.6 LU spread **[V, 24 files]**. That spread is why the output is normalized. True peak is above 0 dBTP in 14 of 24 files, up to +2.9 **[V]**. 7 files have more than 0.01% of their samples at full scale (`clipping`) **[V]**. The "secretly recorded" baras farbrengen WAV is clipped (14,182 samples), with its true peak at +1.0 dBTP. Clipping cannot be undone, so it is reported and left alone.
- **Noise.** Speech minus background (the 10th percentile of 400 ms loudness) is 14-31 dB. One baras file falls below the 15 dB `noisy` threshold **[V]**. The output does not denoise. Denoising speech risks artifacts, and the brief was to make the audio consistent, not to restore it.
- **Silence.** No sampled file has 2 s or more below −50 dBFS at its start or end **[V, 24/24]**. Nothing is ever trimmed anyway.

### Tags

- **ID3 versions [V, header survey].** gurari: ID3v2.3 619, ID3v2.4 50, none 10 (the WAVs and the PDF). 385 files also carry an ID3v1 tag. baras: v2.3 135, v2.4 1, none 63 (M4A/WAV/AMR).
- **Hebrew destroyed in ID3v1.** One sampled file's ID3v1 title is `_???? ???? ??? R’ Moshe Goura` **[V]**. The Hebrew was lost when the tag was written, and its ID3v2 UTF-16 title is fine. Expect this in many of the 385 ID3v1 tags wherever the title is Hebrew **[E]**. No cp1255 or UTF-8-as-Latin-1 mojibake turned up in the ID3v2 frames that were parsed **[V, 878 files]**. 500 gurari files use Latin-1 frames only, which cannot hold Hebrew, and none of them decodes as mojibake **[V]**.
- **Junk values [V, sample].** These show up in 4 of 17 gurari sample files: `TYER=0000`, genre `(148)`/ID3v1 genre 12 or 148, empty `COMM`/`TALB`, titles ending in `.mp3`, and `TENC="Switch Trial Version © NCH Software"`. One file has a Hebrew year in `TYER` (`5780`), and a Sony recorder left a binary `GEOB` frame. The baras converter writes 11 empty frames per file (`TCOM`, `WXXX`, `TCOP`, `TOPE`…) with `TYER=2009` **[V, 3/3 sample]**. The same 11-frame layout appears in 134 of 141 baras MP3s **[V, header survey]**. Artist spellings differ from file to file (`Moshe'le Gourarie`, `Reb Moshe'le Gourarie`, `R' Moshe Gurary`).
- **No embedded pictures** in any of the 878 files **[V, header survey]**.

None of the source tags are kept. The output carries only tags from the catalog.

## Output format

| | |
|---|---|
| Container / codec | MP3, libmp3lame (LAME 3.100), `-compression_level 2` (= `lame -q 2`) |
| Bitrate | 96 kbps CBR, mono. A source with genuinely different channels would be kept as 128 kbps stereo. None did in the sample |
| Sample rate | 44.1 kHz, resampled with soxr |
| Channels | Mono. Downmix (L+R)/2, unless the channels really differ (see below) |
| Loudness | EBU R128: I = **−18 LUFS**, TP = −1.5 dBTP, LRA = 11 LU (normalizer `VERSION` 2; version 1 used −16 LUFS) |
| Header | Info (Xing) frame with frame count, TOC and LAME tag (encoder delay/padding), so every player shows the exact duration and playback is gapless |
| Tags | One ID3v2.3 tag, every text frame UTF-16 with BOM: `TIT2` title, `TPE1` artist, `TALB` album, `TRCK` track, `TYER`(+`TDAT`) date, `TLAN` language, `COMM` comment. No ID3v1, no APE, no pictures, no encoder frame |
| Determinism | `-fflags +bitexact`, `-flags:a +bitexact`, `-map_metadata -1`, fixed settings. The same source and tags give byte-identical output with the same ffmpeg/LAME/soxr versions **[V, 3 files ×2, and across two full runs]** |

**Why 96 kbps and not 64.** We ran an A/B test on 5 minutes of each of five sources. Each excerpt was loudness-normalized, encoded at 48-128 kbps, and compared against the pre-encode PCM. These are residual SNR figures, a crude proxy, but they rank the bitrates the same way listening would:

| Source | 48k | 64k | 80k | 96k | 128k |
|---|---|---|---|---|---|
| 24 kHz / 56 kbps stereo MP3 | 20.4 | 24.2 | 25.6 | 25.9 | 26.0 dB |
| 44.1 kHz / 64 kbps mono MP3 | 13.1 | 16.5 | 19.7 | 22.6 | 25.2 |
| 44.1 kHz / 64 kbps mono MP3 (other) | 15.0 | 17.9 | 21.1 | 23.6 | 25.5 |
| 44.1 kHz WAV | 12.3 | 14.8 | 17.4 | 20.0 | 23.2 |
| 44.1 kHz / 192 kbps Sony recorder | 17.3 | 19.2 | 21.5 | 23.5 | 25.1 |

For the 24 kHz sources (95 gurari files, most of baras), 64 kbps is already saturated. For the full-band sources, which are most of gurari, going from 64 to 96 kbps buys about 5 dB, and it keeps content above 15 kHz that LAME's 64 kbps lowpass removes. These are second-generation encodes. Re-encoding a 64 kbps MP3 at 64 kbps compounds the artifacts, while 96 kbps adds little on top of what the source already has. The cost is size. At 43.2 MB per audio hour, gurari comes to about 21 GB of output against 16.7 GB of sources **[E]**, because most sources are 56-64 kbps. 64 kbps would be about 14 GB. Either is cheap on R2, so the call goes to quality.

**Channels.** Every two-channel source is analysed in the same decode pass. The module takes the RMS of L, R, mid (L+R)/2 and side (L−R)/2. If the side is within 3 dB of the mid (inter-channel correlation below about 0.33), the channels carry different material and a downmix would smear or cancel it, so stereo is kept. If one channel is 20 dB or more quieter than the other, it is dropped and the louder one is used alone, so its hiss is not mixed in. Otherwise the file is downmixed. With that 3 dB threshold, all 9 two-channel files in the sample went to mono.

**Why −18 LUFS and not −16 (decided 2026-12-10).** The first version targeted −16 LUFS. At −16, MP3 encoding pushed output true peaks up to +1.0 dBTP, and 11 of 24 sample outputs had samples at full scale (see the overshoot paragraph below). The owner chose −18 LUFS for the headroom: the limiter gets 2 dB more room, and −18 to −19 LUFS is common for spoken word. The measurements in the next two paragraphs were made at −16 and are kept as the evidence for that choice. Re-measured at −18 on the 12 audio files of the sync pilot (8 baras, 4 gurari) **[V]**: integrated loudness −18.2 to −19.0 LUFS, all within the ±1 LU tolerance, with no correction pass except on one 25 s clip. True peaks went down wherever they had been high: +0.7 → +0.1, +0.3 → −0.6 and −0.5 → −1.6 dBTP. Two short files went from loudnorm to plain gain, which leaves their peaks well under the limit (−3.4 and −4.7 dBTP). One 30 s clip rose from −1.4 to −0.5 dBTP, still below 0. Full-scale output samples: 0 or 1 per file, except the two 31-minute phone recordings, which have 15 each (about 30 per hour). The correction rule (re-encode once when the output misses the target by more than 0.8 LU) and the warning tolerance (±1 LU) are both measured from the target, so they apply unchanged at −18.

**Loudness, and why it is not linear (measured at −16).** Loudness is EBU R128 two-pass. A single fixed gain ("linear") is used when the source's true peak after gain stays under −1.5 dBTP. That happened in 1 of 24 files **[V]**. Lecture speech has a peak-to-loudness ratio of 15-20 dB, so reaching −16 LUFS needs 2-6 dB of peak limiting. The other 23 files therefore go through ffmpeg `loudnorm` in dynamic mode. It is fed the measured values from pass 1, including `target_offset`. Even then, loudnorm's limiter eats some loudness: the first encode landed between −16.2 and −17.0 LUFS. When it misses by more than 0.8 LU, the module re-encodes once with the miss added to the offset. That happened for 8 of 24 files. Final outputs are −16.2 to −16.8 LUFS, plus one outlier at −18.9, a 25-second clip with an LRA of 23 LU **[V]**. Output LRA is 4.5-8.4 LU for normal files.

**True-peak overshoot (measured at −16; the reason for −18).** loudnorm holds the PCM to −1.5 dBTP, but MP3 coding of limited speech overshoots by 1.5-2.5 dB on isolated transients **[V]**. Output true peaks range from −2.6 to +1.0 dBTP. 11 of 24 outputs have between 1 and 113 decoded samples at full scale. These are single samples, a few per hour, not audible. A 16-bit fixed-point decoder clips them, while float decoders (most phone and browser players) do not. Lowering the TP target to −3 dBTP still left peaks above −1.5 and cost about 1 LU of loudness, which the correction pass then has to win back with more limiting. This is listed under decisions below.

## What `probe()` and `normalize()` do

`probe(path)` makes one decode pass plus some pure-Python header parsing:

1. Hash the file (SHA-256) and sniff the format from its first bytes, skipping any ID3v2 tags. Non-audio (`pdf`, `html`, `zip`, `playlist`, `unknown`) stops here.
2. Parse the structure without decoding:
   - MP3: walk every frame for the frame count, bitrate histogram (CBR/VBR), sample rates, channel modes, Info/Xing/VBRI and LAME delay/padding, junk bytes between frames, and ID3/APE signatures inside the audio.
   - WAV: chunk walk and `fmt` sanity checks.
   - AMR: frame walk.
   - Tags: ID3v2.2/2.3/2.4 frames with their text encodings, ID3v1, APE, Lyrics3, RIFF INFO. Text is checked for `???`, U+FFFD, control characters and Hebrew mojibake (UTF-8 or cp1255 bytes read as Latin-1).
3. ffprobe for codec, rate, channels and streams.
4. One ffmpeg decode, with `-err_detect ignore_err`, through a filter graph that measures in parallel: L/R/mid/side RMS, sample count (the decoded duration), full-scale sample count, silences of 2 s or more below −50 dBFS, EBU R128 I/LRA/true peak, and the 400 ms momentary loudness that gives the background level. ffmpeg error- and warning-level lines are captured as decode errors.

`normalize(src, dst, tags)` does the following:

1. Runs the same analysis on the source, with loudnorm pass 1 added to the same decode pass.
2. Raises `NormalizeError` if the source is not audio, decodes to zero samples, or is digitally silent.
3. Chooses the channel strategy and the loudness mode (linear gain or loudnorm dynamic).
4. Encodes in one pass: decode → (downmix) → gain or loudnorm → float → soxr to 44.1 kHz → LAME 96k CBR. Output goes to a temp file next to `dst`. Then the catalog ID3v2.3 tag is prepended and the file is renamed over `dst` atomically.
5. Probes the output. If loudnorm missed by more than 0.8 LU, it re-encodes once (step 4).
6. Verifies the output: it must be an MP3 that decodes with zero errors; its decoded duration must be within max(0.5 s, 0.1%) of the source's decoded duration (the largest difference in the sample was 0.000 s); it must have an Info header with a LAME tag; it must be CBR, 44.1 kHz, with the planned channel count; it must have no junk between frames; and its tag layout must be exactly one ID3v2 tag and no ID3v1. Any failure deletes `dst` and raises `NormalizeError`, with everything gathered so far in `.result`.
7. Returns `{"ok", "source", "output", "warnings", "params", "tool_versions", "verification"}`.

Security: the downloaded file is never executed. ffmpeg and ffprobe get an explicit demuxer chosen from the sniffed format (never auto-detect), `-protocol_whitelist file`, and a `file:` path. That means a file disguised as a playlist cannot make ffmpeg open other files or URLs. This was tested: an `#EXTM3U` file pointing at `/etc/passwd` is refused as `not_audio:playlist`. Each ffmpeg call has a timeout of 300 s plus one second per second of audio.

## Failure modes and how they are reported

| Situation | Result |
|---|---|
| Not audio (PDF, HTML virus-scan page, empty, playlist, unknown bytes) | `NormalizeError("source is not decodable audio (not_audio:<kind>)")`, nothing written. Tested on the real PDF and on fake HTML, empty and playlist files **[V]** |
| Decodes, but digitally silent | `NormalizeError("source has no measurable loudness")` |
| Damaged MP3, less than 1 s lost | Output written, `ok: true`, warning `source partially damaged: N decode error(s), ~X s …`. Test: 2 KB garbled in mid-file gave 2 errors and ~0.26 s, `ok` **[V]** |
| Damaged MP3, 1 s or more lost | Output written (everything that decodes is kept), `ok: false`, same warning. Test: 80 KB garbled gave 30 errors and ~10 s, `ok: false` **[V]** |
| Bytes cut out or file truncated | **Not detectable from the file alone.** The decoder resyncs at the next frame, and without a Xing frame count nothing says audio is missing. Tests: 5 s cut out read as ~0.05 s lost, and a file cut in half was reported clean **[V]**. The sync script must check that the downloaded size and hash match what Drive reports before normalizing |
| Output fails a check (decode errors, wrong duration, missing Info header, wrong format) | `dst` deleted, `NormalizeError("output failed verification: …")`, details in `.result["verification"]["problems"]` |
| Output loudness more than 1 LU off target after the correction pass | Output kept, warning `loudness off target …`, `verification.loudness_within_tolerance: false`. Per the lead, hard-to-level recordings are kept and flagged, not rejected. 1 of 24 in the sample: the 25 s clip |
| Very quiet (I < −35 LUFS), noisy (background within 15 dB), clipped, true peak over 0, sample rate below 32 kHz | Warnings only, plus issue codes in `source.issues` |
| More than 1,000 output samples per hour at 0 dBFS after MP3 encoding | Warning `MP3 overshoot …`. The count is always in `params.output_full_scale_samples` |
| ffmpeg hangs | `NormalizeError("ffmpeg timed out …")`. A real ffmpeg 6.1 hang was found and avoided: soxr with `precision=28` on loudnorm's double-precision output never reaches EOF on some files. The chain now converts to float first and uses soxr's default precision |

Suggested sync-script policy: on `NormalizeError` with `not_audio`, record the file as not-audio and skip it. On any other `NormalizeError`, retry once, then flag it for a person. On `ok: false`, upload the salvaged output but flag it. Store `params`, `warnings`, `source.sha256` and `tool_versions` per file. Re-encode when the source hash changes, not when tool versions change, because output bytes only match across runs with the same tool versions.

## Speed and full-run estimate

Measured on this 4-core box, with 4 files in parallel and 12.69 h of sample audio: **52.7 s of wall time per audio hour** **[V]**. Run serially, one file takes 140-300 s per audio hour, depending on sample rate, whether a correction pass was needed, and the 192 kHz work inside loudnorm. A file runs about 12-26× faster than real time on one core. ffmpeg's audio path is single-threaded, so parallelism comes from running several files at once.

Total audio comes from the header survey: size ÷ bitrate for CBR MP3, the Xing frame count for VBR, and the data size for WAV.

| Project | Audio | Wall time at 4 parallel |
|---|---|---|
| gurari (16.7 GB) | ≈ 492 h **[E]** | ≈ 7.2 h **[E]** |
| baras (3.7 GB) | ≈ 103 h **[E]** (84.5 h MP3/WAV + ≈ 18 h M4A/AMR at their bitrates) | ≈ 1.5 h **[E]** |

Download time is extra. The 17 gurari sample files (0.66 GB) downloaded in 14 s with 6 in parallel. Output: 43.2 MB per audio hour, so about 21 GB for gurari and 4.5 GB for baras **[E]**.

Ways to go faster if needed: raise the correction threshold to 1.0 LU, which at −16 would have saved 8 of 24 second encodes; or skip the output probe's true-peak measurement. Neither is done now.

## Decisions to make

1. **True-peak overshoot. Decided 2026-12-10: −18 LUFS.** At −16 LUFS, output true peaks reached +1.0 dBTP, with a handful of full-scale samples per hour. The options were: (a) accept it; (b) lower the target to −18 LUFS; (c) keep −16 and limit harder. The owner chose (b). See "Why −18 LUFS" above for the re-measurement.
2. **96 vs 64 kbps.** 96 kbps is chosen for quality on the full-band sources, which is most of gurari. 64 kbps would save about a third of the storage and listener bandwidth, at a measurable quality cost on 44.1 kHz sources.
3. **The PDF named `Perokim 18-25.mp3`.** It is not audio, so it is skipped. Should it be archived as a PDF?
4. **Duplicates in baras.** Two `… - Copy.m4a` files appear to have the same size as their originals. That is a catalog question, but each copy would otherwise be normalized and stored twice.
