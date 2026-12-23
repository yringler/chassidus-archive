# Survey: what there is, and where it comes from

[otzar-reb-yoel.vercel.app](https://otzar-reb-yoel.vercel.app/) indexes recordings of R' Yoel Kahn from several places. Its section "chazaros" lists his **chazaras**: the Rebbe's farbrengens as he repeated them from memory, within days of each one. This project covers that section only (1,018 of the index's 11,443 rows), plus four files the section's own sources hold and it does not list. Captured 2026-12-23.

## Origins

| Origin | Files | Hours | GB | What it is |
|---|---:|---:|---:|---|
| `podcast` | 271 | 282.4 | 11.21 | The podcast "Yoel Kahn Chazara" (Spotify for Creators, `anchor.fm/s/da801cec`): whole chazaras, one episode a farbrengen, many from newly digitized tapes. Stored between 2023-02-08 and 2026-12-17, and still growing |
| `gdrive` | 427 | 321.6 | 9.29 | The Google Drive folder "006-chzoroh": cassette sides, `<tape> .mp3` and `<tape> b.mp3`, in folders by year (5740 to 5748, and OTHER), with a text index of the tapes for each year from 5741 to 5748 |
| `r2_archive` | 21 | 8.9 | 0.17 | Files in the index's own bucket |
| `heichal` | 278 | 259.4 | 4.13 | Heichal Menachem's chazaras (chassidus.com). The archive already has all 278 |
| `youtube` | 25 | 23.4 | | The 25 videos the index lists of the YouTube channel "Yoel Kahn Chazara" |

Total: 1,022 files. The first three are this source's own: **719 files, 612.9 hours, 20.7 GB**.

| Year | Podcast episodes | Hours | Drive files | Hours |
|---|---:|---:|---:|---:|
| 5740 | 18 | 15.9 | 2 | 1.6 |
| 5741 | 31 | 33.1 | 50 | 42.3 |
| 5742 | 31 | 34.8 | 62 | 52.6 |
| 5743 | 39 | 45.3 | 52 | 44.4 |
| 5744 | 30 | 39.3 | 56 | 40.8 |
| 5745 | 33 | 40.5 | 54 | 41.2 |
| 5746 | 37 | 36.3 | 62 | 41.8 |
| 5747 | 37 | 33.6 | 68 | 41.6 |
| 5748 | 5 | 1.1 | 2 | 1.6 |
| 5749 to 5751 | 10 | 2.4 | | |
| OTHER | | | 19 | 13.7 |

The Drive's years are its folder names, which cannot all be believed: much of the folder 5743 is a second copy of 5741's tapes ([overlap.md](overlap.md)).

## Two routes, and whether they agree

Each origin was listed twice: through the index and at the origin itself.

- **The index against itself:** the 20 chunks hold 11,443 rows, the total its own metadata gives.
- **Podcast:** the feed has 271 episodes and the index 269. The two it lacks: `5751 Vayigash [partial]` and `5748 Vayigash [partial]`, the newest. Nothing in the index is missing from the feed.
- **Drive:** the folder has 427 mp3s and the index 425. The two it lacks: `5743/17.wav.MP3` and `5743/17 b.wav.MP3`.
- **Heichal Menachem:** all 278 ids are HM items the archive has, under speaker 8.
- **YouTube:** the channel has 273 videos, 271 of them public uploads. The 25 the index lists have an episode's exact title each.
- **Sizes:** the feed's `length` equals the size the host serves for all 271 episodes.

## The YouTube videos are the podcast's

The channel belongs to the podcast's publisher and has the same titles and lengths. That is the ground for not listing the 25 as recordings of their own (**inferred**: their audio could not be fetched, since YouTube asks for a sign-in, and that check was not worked around). Each episode carries its video's id (`youtube_ids`).

## What the sources say about each chazara

- **Podcast titles** give the year and the farbrengen (`5743 Vayeishev`), sometimes a part `(2)`, a state (`[partial]`, `[missing end]`, `[mostly inaudible]`) or `(old)`, which marks an earlier digitization of a tape that was posted again.
- **Podcast descriptions** link 264 of the 271 to the farbrengen's page on mafteiach.app, whose address is its Hebrew date. That is the date the data uses (`source_link`).
- **`pubDate`** is backdated by the publisher to one to four days after the farbrengen, for 185 episodes. It confirms the dates; it is not when the chazara was recorded, and it is kept as `published`.
- **Drive tapes** are only numbered. The uploader's text index says what each number is (`5743`, tape 9: `vayashev`).
- **No source says when a chazara was given**, only what it reviews.
- 78 episodes credit a tape to RebbeDrive (`provided_by`).

## Quirks

- Three Drive files are empty (0.1 seconds): two named `16 .wav.MP3` and one `7 b.wav.MP3`.
- The index marks duplicates of its own (`site_dup_of`, 539 files), by title. This project does not use them: its own comparison is by audio.
