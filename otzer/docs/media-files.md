# Media files

The source data is the media catalog in `data/catalog/media/` (one row per WordPress attachment) and `data/hosting/head_sample.json`.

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
  - The sampled mean size is 13.7–18.6 MB, which adds about 16–21 GB **[E]**.
- **Estimated total audio: about 220–225 GB, about 8,970 files, about 6,000+ hours [E].**
- PDFs: 1,035 files, mean about 0.65 MB each, about 0.7 GB in total **[E]**.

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
