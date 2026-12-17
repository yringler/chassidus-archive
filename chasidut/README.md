# chasidut: video.chasidut.net, R' Chaim Shalom Deitsch's shiurim site

This project catalogs **video.chasidut.net**, the video archive behind chasidut.net (PHPmotion V3, open, plain HTTP): shiurim and farbrengens uploaded since 2009, most of them R' Chaim Shalom Deitsch's daily classes (Tanya, Torah Or, Likkutei Torah, maamarim, halacha, Tehillim), with other teachers alongside. Metadata only: no audio or video was downloaded (media files were HEADed for status and size).

- **Size:** **12,104 items** (12,068 videos, 36 audio), **7,772 hours** (the site's own durations), uploaded 2009-06-24 to 2026-11-23. Files: 12,059 live mp4s (**2,915 GB**) and 12,064 live mp3s (**188 GB**, 32 kbps until 2013, 64 kbps since); 40 mp3s and 4 mp4s are dead.
- **Structure:** 29 categories (each video in exactly one) and 697 subcategories (Tanya chapters, parshiyos, Tehillim chapters, years); 10 "teacher" lists, each really one uploader account.
- **Speakers:** 75 of the archive's speakers appear. R' Chaim Shalom Deitsch 7,611 items (4,004 h); R' Sholom Ber Levin 829 (453 h, still uploading in 2026); R' Mendel Wechter 836 (392 h); R' Yoel Kahn 539 (431 h); R' Zalman Gopin 271 (299 h); R' Shlomo Kaplan 254 (258 h); R' Yekusiel Farkash 107 (103 h) and others. 656 items have no identified speaker.
- **Already in the archive vs new:** 936 items (539 h) match otzer's files by size (site mp3 + otzer's ~4.3 KB tag) and 56 (46 h) HM's by duration runs (HM adds a ~3.8 s intro). **Audio-checked on a 190-item sample**: 90% of tight-band size matches, 60% of wide-band ones and ~70% of HM runs are the same recording; 3 of 35 random "new" items are HM copies of other speakers' classes; none of 49 sampled new R' Deitsch items is in the archive. **Full HM pass** (every unmatched item of the other speakers, 26,147 pairs compared by audio): **357 items (305 h) are HM copies**, mostly R' Shlomo Kaplan (140), R' Yoel Kahn (45), R' Gourarie (44) and R' Wechter (32). HM's copies are often trimmed differently from the site's, so neither is always the fuller one. **New: about 7,000 hours (6,690–7,080)**, R' Deitsch's ~3,490 h of it ([docs/survey.md](docs/survey.md#full-hm-pass)).
- **chasidut.net** itself is a small WordPress page (2 posts, 3 pages: alert sign-up and two live streams) with no recordings; its old Joomla audio repository link is dead.

**Start here.** Find your question in this table. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| What the site is, how to enumerate it, counts by kind, category, year and speaker, sizes, hours, quirks, gaps | [docs/survey.md](docs/survey.md) |
| **One row per item:** title, description, tags, date added, views, duration, uploader, speaker (with method), categories, subcategories, mp4/mp3 URLs with HEAD status, size and date, hours | `data/items/` (sharded JSONL) |
| The 697 subcategories | `data/subcategories/` |
| The 29 categories; the 10 teacher lists with unified speaker ids | `data/categories.json`, `data/teachers.json` |
| **How much the archive already has**: file-size and duration-run matches per item, totals by teacher list, category and speaker | `data/overlap_items/`, `data/overlap.json`, `data/overlap_speakers.json`, [docs/survey.md](docs/survey.md#what-the-archive-already-has) |
| **Full HM pass**: every unmatched non-Deitsch item against its speaker's HM recordings by audio, in two stages (score, offsets, verdict per pair), results by speaker and category, how HM trims | `data/hm_pass/`, `data/hm_pass.json`, [docs/survey.md](docs/survey.md#full-hm-pass) |
| **Audio check of the overlap**: a stratified sample compared by audio (score, offset, verdict per pair), rates per stratum, the corrected estimate, how HM's copies differ | `data/audio_checks/`, `data/audio_checks.json`, [docs/survey.md](docs/survey.md#audio-check-of-the-overlap) |
| chasidut.net WordPress posts and pages | `data/wordpress.json` |
| All counts of this build | `data/summary.json` |
| Column definitions and the shard format | [data/README.md](data/README.md) |
| How to recapture (URLs, rate, expected counts, quirks); captures not committed | [raw/README.md](raw/README.md) |
| **In the archive** (pipeline d1-15): each item's archive ids (speaker, subject sids, series, part, class date, language, R2 audio URL, the archive recording it is), every derived one with its method; the site's series; the review queue; the hand map of categories and subcategories to subjects | `data/archive_ids/`, `data/series/`, `data/archive_review/`, `data/archive_ids.json`, `data/archive_map.json`, [docs/archive-ingest.md](docs/archive-ingest.md) |
| **Resync** (new, removed and edited items since the last sync, from the committed data; ~10 min): commands, costs, what each step catches, how to check the run | [docs/resync.md](docs/resync.md), `data/sync_state.json` |

## How to update

From the monorepo root (stdlib Python; the capture takes about 5 hours at 3 requests a second, and resumes where it stopped):

```sh
python3 -I chasidut/scripts/fetch.py all          # or: site, listings, items, heads, probe
python3 -I chasidut/scripts/build.py
python3 -I chasidut/scripts/overlap.py
python3 -I chasidut/scripts/audio_check.py        # rebuild from the cache; --audio DIR fetches (see raw/README.md)
python3 -I chasidut/scripts/audio_check.py --hm-pass build   # HM pass from raw/hm_pass/ (stage1 / stage2 --audio DIR fetch)
python3 -I chasidut/scripts/overlap.py            # again, to fold the HM pass into overlap_items
python3 -I chasidut/scripts/rules.py              # speaker rule self-test
python3 -I chasidut/scripts/test_build.py
python3 -I chasidut/scripts/sums.py               # raw/SHA256SUMS
```

### Resync (the usual update)

The full capture above is needed once. After that, `fetch.py update` finds what changed since the last sync starting from the committed data (a fresh clone has no captures) and `build.py update` folds it in; new items then go through `overlap.py`, the HM pass on `--items new` and `upload.py`. Runbook: [docs/resync.md](docs/resync.md).

```sh
python3 -I chasidut/scripts/fetch.py update       # ~1,400 requests, ~8 min (--quick, --full-lists, --recheck-media)
python3 -I chasidut/scripts/build.py update
```

## Scripts

| Script | Does |
|---|---|
| `scripts/fetch.py` | Capture into `raw/`: site files, every listing page, every item id, HEAD of every media file, 16 KB MP3 probes |
| `scripts/parse.py` | Parsers for listing and item pages (regular expressions over untrusted HTML) |
| `scripts/rules.py` | The one text rule: speaker named in a title or description (`speaker_from_text`), with self-tests |
| `scripts/build.py` | `raw/` → `data/` (items, subcategories, categories, teachers, wordpress, summary); the teacher-list → unified speaker table `TEACHERS` |
| `scripts/overlap.py` | Compares items with otzer's media (file size + duration) and HM's recordings in `unified/data/recordings` (duration runs), with chance controls; folds in the HM pass (`audio_hm`) and the held/new estimate; tables by teacher, category, speaker |
| `scripts/audio_check.py` | Draws the stratified sample (seed 20261217), fetches stretches of the site and archive mp3s by Range request, compares loudness envelopes; writes `data/audio_checks/` and `audio_checks.json`. `--hm-pass`: the two-stage pass of every unmatched non-Deitsch item against HM; writes `data/hm_pass/` and `hm_pass.json` |
| `scripts/test_build.py` | Parser tests on template snippets and checks of the committed tables |
| `scripts/sums.py` | Writes `raw/SHA256SUMS` (folder digests) |
| `scripts/archive_ids.py` | `data/items/` + `archive_map.json` + `data/r2/` + `data/overlap_items/` + unified's vocabulary → `data/archive_ids/`, `data/series/`, `data/archive_review/`, `archive_ids.json` ([docs/archive-ingest.md](docs/archive-ingest.md)); then `npm run build:data` in `sites/` |
| `scripts/archive_rules.py` | The ingest's rules (subcategory → sids, bare Hebrew years, "חלק n", dates from descriptions, quality, language word); tests in `scripts/test_archive_ids.py` |
| `scripts/resync.py` | `fetch.py update`: the resync against the committed data into `raw/update/` ([docs/resync.md](docs/resync.md)); `build.py update` merges it |
