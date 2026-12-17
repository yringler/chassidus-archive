# chasidut: video.chasidut.net, R' Chaim Shalom Deitsch's shiurim site

This project catalogs **video.chasidut.net**, the video archive behind chasidut.net (PHPmotion V3, open, plain HTTP): shiurim and farbrengens uploaded since 2009, most of them R' Chaim Shalom Deitsch's daily classes (Tanya, Torah Or, Likkutei Torah, maamarim, halacha, Tehillim), with other teachers alongside. Metadata only: no audio or video was downloaded (media files were HEADed for status and size).

- **Size:** **12,104 items** (12,068 videos, 36 audio), **7,772 hours** (the site's own durations), uploaded 2009-06-24 to 2026-11-23. Files: 12,059 live mp4s (**2,915 GB**) and 12,064 live mp3s (**188 GB**, 32 kbps until 2013, 64 kbps since); 40 mp3s and 4 mp4s are dead.
- **Structure:** 29 categories (each video in exactly one) and 697 subcategories (Tanya chapters, parshiyos, Tehillim chapters, years); 10 "teacher" lists, each really one uploader account.
- **Speakers:** 75 of the archive's speakers appear. R' Chaim Shalom Deitsch 7,611 items (4,004 h); R' Sholom Ber Levin 829 (453 h, still uploading in 2026); R' Mendel Wechter 836 (392 h); R' Yoel Kahn 539 (431 h); R' Zalman Gopin 271 (299 h); R' Shlomo Kaplan 254 (258 h); R' Yekusiel Farkash 107 (103 h) and others. 656 items have no identified speaker.
- **Already in the archive vs new:** 936 items (539 h) are the same mp3 files otzer serves (size = site's + otzer's ~4.3 KB tag; ~840 true after the chance control), 336 more (208 h) probably are (duration runs, mostly HM). **New: 10,832 items, ~7,025 hours** (R' Deitsch 6,523 items / 3,410 h; R' Levin 447 h; R' Wechter 382 h; R' Yoel Kahn 394 h; farbrengens 1,793 h; halacha 1,152 h). Not audio-checked ([docs/survey.md](docs/survey.md#what-the-archive-already-has)).
- **chasidut.net** itself is a small WordPress page (2 posts, 3 pages: alert sign-up and two live streams) with no recordings; its old Joomla audio repository link is dead.

**Start here.** Find your question in this table. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| What the site is, how to enumerate it, counts by kind, category, year and speaker, sizes, hours, quirks, gaps | [docs/survey.md](docs/survey.md) |
| **One row per item:** title, description, tags, date added, views, duration, uploader, speaker (with method), categories, subcategories, mp4/mp3 URLs with HEAD status, size and date, hours | `data/items/` (sharded JSONL) |
| The 697 subcategories | `data/subcategories/` |
| The 29 categories; the 10 teacher lists with unified speaker ids | `data/categories.json`, `data/teachers.json` |
| **How much the archive already has**: file-size and duration-run matches per item, totals by teacher list, category and speaker | `data/overlap_items/`, `data/overlap.json`, `data/overlap_speakers.json`, [docs/survey.md](docs/survey.md#what-the-archive-already-has) |
| chasidut.net WordPress posts and pages | `data/wordpress.json` |
| All counts of this build | `data/summary.json` |
| Column definitions and the shard format | [data/README.md](data/README.md) |
| How to recapture (URLs, rate, expected counts, quirks); captures not committed | [raw/README.md](raw/README.md) |

## How to update

From the monorepo root (stdlib Python; the capture takes about 5 hours at 3 requests a second, and resumes where it stopped):

```sh
python3 -I chasidut/scripts/fetch.py all          # or: site, listings, items, heads, probe
python3 -I chasidut/scripts/build.py
python3 -I chasidut/scripts/overlap.py
python3 -I chasidut/scripts/rules.py              # speaker rule self-test
python3 -I chasidut/scripts/test_build.py
python3 -I chasidut/scripts/sums.py               # raw/SHA256SUMS
```

## Scripts

| Script | Does |
|---|---|
| `scripts/fetch.py` | Capture into `raw/`: site files, every listing page, every item id, HEAD of every media file, 16 KB MP3 probes |
| `scripts/parse.py` | Parsers for listing and item pages (regular expressions over untrusted HTML) |
| `scripts/rules.py` | The one text rule: speaker named in a title or description (`speaker_from_text`), with self-tests |
| `scripts/build.py` | `raw/` → `data/` (items, subcategories, categories, teachers, wordpress, summary); the teacher-list → unified speaker table `TEACHERS` |
| `scripts/overlap.py` | Compares items with otzer's media (file size + duration) and `unified/data/recordings` (duration runs), with chance controls; tables by teacher, category, speaker |
| `scripts/test_build.py` | Parser tests on template snippets and checks of the committed tables |
| `scripts/sums.py` | Writes `raw/SHA256SUMS` (folder digests) |
