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
| **What still needs a person:** parked questions, known gaps, decisions taken | [TODO.md](TODO.md) |
| What the site is, how to enumerate it, counts by kind, category, year and speaker, sizes, hours, quirks, gaps | [docs/survey.md](docs/survey.md) |
| **One row per item:** title, description, tags, date added, views, duration, uploader, speaker (with method), categories, subcategories, mp4/mp3 URLs with HEAD status, size and date, hours | `data/items/` (sharded JSONL) |
| The 697 subcategories | `data/subcategories/` |
| The 29 categories; the 10 teacher lists with unified speaker ids | `data/categories.json`, `data/teachers.json` |
| Title names no archive speaker had, numbered for unified (2026-12-21, hand-made) | `data/new_speakers.json` |
| **How much the archive already has**: file-size and duration-run matches per item, totals by teacher list, category and speaker | `data/overlap_items/`, `data/overlap.json`, `data/overlap_speakers.json`, [docs/survey.md](docs/survey.md#what-the-archive-already-has) |
| **Full HM pass**: every unmatched non-Deitsch item against its speaker's HM recordings by audio, in two stages (score, offsets, verdict per pair), results by speaker and category, how HM trims | `data/hm_pass/`, `data/hm_pass.json`, [docs/survey.md](docs/survey.md#full-hm-pass) |
| **Audio check of the overlap**: a stratified sample compared by audio (score, offset, verdict per pair), rates per stratum, the corrected estimate, how HM's copies differ | `data/audio_checks/`, `data/audio_checks.json`, [docs/survey.md](docs/survey.md#audio-check-of-the-overlap) |
| **Event groups checked by audio (2026-12-22)**: every farbrengen group the event rule paired or left open (chasidut and YouTube copies against HM, otzer, chasidut.net), whole files searched against whole files: a verdict per group (same, partial, different, unclear) with coverage and missing stretches per file; the calibration; the pairing reads it (method `event_audio`) | `data/event_audio/`, `data/event_audio_files/`, `data/event_audio.json`; [../unified/docs/pairing.md](../unified/docs/pairing.md) "event_audio" |
| chasidut.net WordPress posts and pages | `data/wordpress.json` |
| All counts of this build | `data/summary.json` |
| Column definitions and the shard format | [data/README.md](data/README.md) |
| How to recapture (URLs, rate, expected counts, quirks); captures not committed | [raw/README.md](raw/README.md) |
| **In the archive** (pipeline d1-15): each item's archive ids (speaker, subject sids, series, part, class date, language, R2 audio URL, the archive recording it is), every derived one with its method; the speaker a speaker-less item's title credits, matched across spellings and short first names, else the name to show (one per person); the maamar, hemshech maamar, course and event each item is; the site's series and what each is (`shape`); the maamarim and sichos unified has no piece for; the review queue; the hand map of categories and subcategories to subjects | `data/archive_ids/`, `data/series/`, `data/pieces/`, `data/archive_review/`, `data/archive_ids.json`, `data/archive_map.json`, [docs/archive-ingest.md](docs/archive-ingest.md) |
| **Audio checks (2026-12-18)**: spoken language of 1,643 rows by language ID, per series (159 series, 709 rows left for the owner with what was heard); 70 chasidut items that are HM recordings (R' Kaplan 68, R' Gopin's 2 Iyar 5773) and what is not (Gopin's Shaar HaYichud) | `data/overrides/`, [docs/archive-ingest.md](docs/archive-ingest.md#audio-checks-2026-12-18) |
| **Readable R2 layout**: each item's R2 key in folders (speaker / work / section / series) with English or transliterated names, the method of each part, the hand names, the transliteration rule; the planned moves from the flat staging keys | `data/r2_layout/`, `data/r2_layout.json`, `data/layout_names.json`, [docs/r2-layout.md](docs/r2-layout.md) |
| **Audio in R2**: every live mp3 copied byte for byte (12,063) plus 33 made from the mp4, 188.5 GB at `https://chassidus.torahlearningtools.com/chasidutnet/audio/…`; per item: key, public URL, size, sha256/md5, method, source; 8 lost; how to resume, recopy and relocate | `data/r2/`, `data/r2.json`, [docs/r2.md](docs/r2.md) |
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
| `scripts/event_audio.py` | The event groups' audio check: `groups` (from the committed data), `fetch` (whole files by Range request → loudness envelopes in `raw/event_audio/`, audio deleted), `calibrate`, `build` → `data/event_audio/`, `event_audio_files/`, `event_audio.json`; tests `scripts/test_event_audio.py` (`python -E`, numpy) |
| `scripts/test_build.py` | Parser tests on template snippets and checks of the committed tables |
| `scripts/sums.py` | Writes `raw/SHA256SUMS` (folder digests) |
| `scripts/archive_ids.py` | `data/items/` + `archive_map.json` + `data/r2/` + `data/overlap_items/` + unified's vocabulary → `data/archive_ids/`, `data/series/`, `data/pieces/`, `data/archive_review/`, `archive_ids.json` ([docs/archive-ingest.md](docs/archive-ingest.md)); reads `data/overrides/` when present; then `npm run build:data` in `sites/` |
| `scripts/archive_place.py` | The maamar an item studies: its subcategory's or title's ד"ה against unified's pieces, Likkutei Sichos volume and sicha, the hemshech maamar by unified's `hemshech.py`; new pieces for `data/pieces/` |
| `scripts/archive_rules.py` | The ingest's rules (subcategory → sids, bare Hebrew years, "חלק n", dates from descriptions, quality, language word, ד"ה words, Likkutei Sichos volume, 'שנת' and short years, a farbrengen's speaker from its title); tests in `scripts/test_archive_ids.py` |
| `scripts/audio_overrides.py` | Language ID (faster-whisper) of sampled rows per series, and whole-file envelope matching of R' Kaplan's and R' Gopin's items against HM / otzer → `data/overrides/` (spoken_lang, spoken_lang_series, duplicates) |
| `scripts/transcript_check.py` | The suspected copies (`size_otzer_B`) checked by their full transcripts: `fetch`, `build` → `data/transcript_checks/`, `transcript_checks.json`; `test`. The pairs to merge are approved by the owner in `data/overrides/transcript_duplicates.json` |
| `scripts/r2_layout.py` | `data/items/` + `archive_ids/` + `series/` + unified's subjects and speakers + `layout_names.json` → `data/r2_layout/`, `r2_layout.json` (keeps committed keys; prints the planned moves); tests in `scripts/test_r2_layout.py` ([docs/r2-layout.md](docs/r2-layout.md)) |
| `scripts/resync.py` | `fetch.py update`: the resync against the committed data into `raw/update/` ([docs/resync.md](docs/resync.md)); `build.py update` merges it |
| `scripts/upload.py` | Copies the live mp3s (and mp3s made from the mp4 where the mp3 is dead) into R2 under `chasidutnet/`, resumable (`run`); moves staged objects to their `data/r2_layout/` keys (`relocate`); `build` writes `data/r2/` and `r2.json` ([docs/r2.md](docs/r2.md)) |
| `scripts/r2keys.py` | The R2 key rules shared by upload and ingest: flat staging key, layout-map lookup (`target_key`), public URL, Content-Disposition |

## Audio in R2

Owner decision 2026-12-17: the site's mp3s are copied into the archive's R2 bucket **unmodified** (no re-encode, no retag), no videos; where the mp3 is dead and the mp4 alive, an mp3 is made from the mp4. Done 2026-12-17: **12,096 items in R2, 188.5 GB** (12,064 byte-identical copies, 32 `from_mp4`), 0 failed, 8 lost (neither file alive). On 2026-12-31 one copied mp3 that was an empty stub (12911) was made from its mp4 too, beside the stub. Each object sits at its readable key from `data/r2_layout/`; `data/r2/` gives every item's current `r2_key` and `public_url` (sites and the ingest read them there, never build them). Details, checks and how to resume, recopy after a resync, or relocate: [docs/r2.md](docs/r2.md).

```sh
set -a; . <r2 env file>; set +a
python3 -I chasidut/scripts/upload.py run        # resumable; copies new or changed items
python3 -I chasidut/scripts/upload.py build      # data/r2/, data/r2.json
```
