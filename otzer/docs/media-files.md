# Media files

The source data is the media catalog in `data/catalog/media/` (one row per WordPress attachment). Its `size_http`, `etag`, `md5` and `last_modified` columns come from an HTTP check of every file on 2026-12-09 (`scripts/http_head.py`; HEAD, or a 128 KB range GET for the files with no metadata). `data/hosting/head_sample.json` is the earlier 36-file sample.

## Where the files are [V]
| Host | Files | What |
|---|---|---|
| `us-east-1.linodeobjects.com/ba754db94f9340e79835a5550ed2f3c9/` | 8,970 | Audio (MP3, WAV, M4A) |
| `otzerhachassidus.com/wp-content/uploads/` | 1,320 | 1,035 PDFs, 277 images, 1 MP4, 1 test MP3, a few HTML/RTF/TXT files |

Example audio URL:
`https://us-east-1.linodeobjects.com/ba754db94f9340e79835a5550ed2f3c9/2014/01/הקדמה-לספר-אמרי-בינה-ר-יוסף-יצחק-אופן-1.mp3`

## Formats [V]
| Format | Files |
|---|---|
| MP3 | 8,859 |
| WAV | 66 (2024 Farkash uploads) |
| M4A | 46 (2020 Wechter) |
| MP4 | 1 |

- WordPress reports the M4A files as `audio/mpeg`.
- Most files are 44.1 kHz.

## Bitrate distribution (kbps)
| Bitrate | Files |
|---|---|
| 32 | 2,674 |
| 128 | 2,459 |
| 56 | 621 |
| 192 | 511 |
| 96 | 506 |
| 64 | 429 |
| Others | 8–172 each |
| Unknown | 1,141 |

## Sizes and totals
- **7,831 files** have WordPress `filesize`/`length` metadata. Together they are **203.5 GB and 5,346 hours [V]**, a mean of 26 MB and 41 minutes per file.
- **1,141 files from 2013 have no metadata.** All of them have a random 8-character filename prefix, e.g. `ezNdspxy-…`.
  - Their HTTP sizes total **18.70 GB [V]** (mean 16.4 MB).
  - Their durations, worked out from the first frame of each MP3 (none has a Xing/VBRI header, so size × 8 / bitrate), total **678.8 hours [E]**. Bitrates: 32 kbps 560, 128 kbps 268, 16 kbps 152, 56 kbps 97, 192 kbps 25, 64 kbps 21, 160 kbps 16, 24 and 96 kbps 1 each. These are in `length_s_probe`; check against the real files after download.
- **Total audio on Linode: 8,970 files, 222,188,090,862 bytes (222.19 GB) [V], about 6,025 hours (5,346 h known + 679 h estimated).** The one audio file on the web server adds 45 MB.
- **Everything listed (10,290 files): 223,058,166,041 bytes (223.06 GB) [V].**
- PDFs: 1,035 files, 750,311,614 bytes (0.75 GB), mean 0.72 MB **[V]**. Images: 277 files, 69.1 MB.

## HTTP check of every file [V]
- All 10,290 files answered: 9,149 HEADs with 200, and 1,141 range requests with 206.
- `size_http` equals WordPress `filesize` for every one of the 7,831 files that have both (0 mismatches).
- Linode sends an ETag for every file. 4,711 are plain 32-hex MD5s (single-part uploads; in the `md5` column); 4,259 are multipart ETags (`…-N`) and are not the file's MD5. The web server sends `Last-Modified` but no ETag.
- `Last-Modified`: 8,361 of the 8,970 Linode objects uploaded before 2022 are dated 2022-01, the bulk move to Linode.

## HEAD-request sample [V]
- 36 files were checked, spread across 2013–2025 and including the WAV, M4A and MP4 types. All returned 200.
- For every file where WordPress records `filesize`, it exactly equals the HTTP `Content-Length` (23 of 23 checked).
- Sizes ranged from 0.4 MB to 58 MB.
- Every pre-2022 object has `Last-Modified` around 2022-01-09/10, which points to the bulk move to Linode.

## Uploads per year (audio files) [V]
| Year | Files |
|---|---|
| 2013 | 1,934 |
| 2014 | 5,294 |
| 2015 | 280 |
| 2016–17 | 38 |
| 2018 | 109 |
| 2019 | 298 |
| 2020 | 342 |
| 2021 | 66 |
| 2024 | 360 |
| 2025 | 248 |

These are upload dates, **not** recording dates.
