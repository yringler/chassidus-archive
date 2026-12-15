# zichronos: "Zichronos of the Rebbe" (zichronos.app)

A full catalog of **https://zichronos.app/**, *Zichronos of the Rebbe* (זכרונות פון רבי'ן): stories and insights of the Rebbe told by **Rabbi Michoel A. Seligson**, recorded since 12 Tishrei 5778 (2017) and arranged around the year. Mostly stories, mostly English, with a Hebrew series. The site is a small static app whose whole content is two JSON files; this project captures both, HEADs every audio file (no audio downloaded), and turns them into documented tables.

- **Source:** https://zichronos.app/ (`/episodes.json`, `/subjects.json`); audio on anchor.fm/cloudfront and audio.zichronos.app. Also a podcast on Spotify and Apple Podcasts.
- **Speaker:** Rabbi Michoel A. Seligson (909 recordings); 7 short clips are the Rebbe's own voice (`speaker` = The Lubavitcher Rebbe).
- **Captured:** 2026-12-14. Captures are not committed; see [raw/README.md](raw/README.md).

**Start here.** Find your question and open the file it points to. [`index.json`](index.json) is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| How the site is built, its two JSON endpoints, every source key, ids and numbers, full/short/pieces/copies, parts, what is **not** available | [docs/site.md](docs/site.md) |
| Which fields are derived from text (month/day of the year, subject kinds and dates, years, part counts) and how accurate they are | [docs/derived-fields.md](docs/derived-fields.md) |
| Which archive subjects (people, works, themes, places) each of the 165 topic subjects is about: 13 by exact name, 57 by hand, 95 read and left without | `data/subjects/` `topic_sids`; [docs/derived-fields.md](docs/derived-fields.md) §6 |
| Whether any recording is the same audio as Rabbi Seligson's 417 HM/otzer recordings: checked, none (those are Yiddish daily luach readings) | [docs/derived-fields.md](docs/derived-fields.md) §8 |
| **One row per recording**: id, number, title, description, speaker, language, listing, page URL, duration, audio URL/bytes/type, Spotify link, feed date, parts, piece→full links, shelf, month/day of the year, years, subjects | `data/recordings/` (sharded JSONL) |
| One row per installment of a recording, with start/end and the separately posted piece | `data/installments/` |
| One row per subject of Rabbi Seligson's index, with kind (date/occasion/month/year/topic) and calendar place | `data/subjects/` |
| One row per subject → recording reference, with the index's label | `data/subject_refs/` |
| The archive's ids for each recording: unified speaker (98 Seligson, 87 the Rebbe), calendar day/month sids (`cal:03-19`), year sids, the index's topic sids (`person:rashi`, `work:hayom_yom`), and genre (`genre:story` on all 916, the owner's statement; `genre:rebbe_voice` on 7), for the shared data layer of `../sites/` | `data/archive_ids/`; rules in [docs/derived-fields.md](docs/derived-fields.md) §5–7 |
| Counts and hours of the build | `data/summary.json` |
| Column definitions, shard format, keys | [data/README.md](data/README.md) |
| How to recapture, rate, expected counts, quirks | [raw/README.md](raw/README.md) |
| The code | `scripts/fetch.py` (capture), `scripts/rules.py` (every text rule and the archive-id tables), `scripts/build.py` (data/), `scripts/test_rules.py` (tests) |

## Quick facts (capture of 2026-12-14)

- **916 recordings** in episodes.json, **250.1 hours** in all. The site lists **492** on their own: **228 full** recordings (≥ 15 min or in parts, 130.9 h), **233 short** clips (24.0 h), **31 Hebrew** (20.8 h); together **175.8 hours**. The other 424 are **405 pieces** also contained in a full recording (67.3 h) and **19 copies** (7.0 h). [V]
- **Numbers:** Rabbi Seligson numbers his recordings; the highest is **1237** (the site's "more than 1,200"), 880 distinct numbers appear (717 distinct base numbers), so several hundred numbers are not on the site. 15 numbers are held by 2–3 postings. [V]
- **Parts:** 301 recordings have installments (**1,506** in all, with start times); 402 of the 405 pieces are matched to their installment. [V]
- **Index:** **237 subjects**, 439 references to **331** recordings, all resolving. By kind (derived): 26 dates, 21 occasions, 8 months, 17 years, 165 topics. [V]/[D]
- **In the archive's terms** (`data/archive_ids/`): 408 recordings (240 listed) fall on a calendar sid of the archive (`cal:03-19`, `cal:03`), from the title rule (401) or Rabbi Seligson's index (104); 57 subjects map to calendar sids, 22 to year sids. Speaker: unified 98 (Reb Michoel Seligson) for 909, 87 (the Rebbe) for the 7 clips. [D]
- **Through the year:** 401 recordings have a month of the Hebrew year (2 from the source, 399 by the site's own title rule); 233 of the 492 listed. [D]
- **Dates:** the source has **no recording dates**. `feed_date` (500 rows, 2021-01-28 … 2026-12-09) is when a feed item was last re-posted. 231 titles name a Hebrew year (5559–5786). [V]/[D]
- **Audio:** 497 files via anchor.fm (Spotify feed), 418 on audio.zichronos.app, 1 on megaphone; 676 `audio/mpeg`, 240 `audio/mp4` (M4A). All 916 answered a HEAD (200): **19.5 GB** in all (`audio_bytes`). [V]
- **Language:** 863 English (default, the source marks only Hebrew), 53 Hebrew. [V]

[V] verified from the source fields; [D] derived from text by `scripts/rules.py` (see docs/derived-fields.md).

## How to update

```sh
python3 -I zichronos/scripts/fetch.py site     # 5 requests
python3 -I zichronos/scripts/fetch.py audio    # 916 HEADs, ~50 min, resumable
python3 -I zichronos/scripts/build.py          # writes data/
python3 -I zichronos/scripts/test_rules.py     # rules + checks of the committed data
```

Then update `raw/SHA256SUMS` (append the new captures' lines), this README's facts and `index.json`, and commit `data/` (never `raw/` captures).

## Conventions

- Text is UTF-8; JSONL shards have no BOM. Shards follow the monorepo format (`otzer/scripts/shards.py`, ≤ 256 KB a shard, ≤ 2,000 characters a line).
- `id` (the site's) is the stable key of a recording; `key` columns are `hash_key` of a readable id (data/README.md).
- Sites read fields, never titles: every text-derived field has a `*_method` column and is documented in docs/derived-fields.md.
