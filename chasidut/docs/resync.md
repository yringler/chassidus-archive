# Resync: bringing the catalog up to date

The catalog was captured in full on 2026-12-16/17 (about 5 hours, [`../raw/README.md`](../raw/README.md) C1 to C5). A resync finds what changed since the last sync (new items, removed items, edited titles, category moves, replaced or deleted mp3s), captures only that, and rebuilds `data/` from the **committed data plus the new captures**. It does not need the old captures: `raw/` is gitignored, so a fresh clone has none, and the committed `data/items/` and `data/sync_state.json` are the baseline.

A standard resync of a few months' uploads takes about 10 minutes of fetching and a few minutes of building. The optional steps (every listing, every mp3) add about 30 and 70 minutes.

## The commands, in order

From the monorepo root. Request counts are for a catalog the size of 2026-12 with a few dozen new items; times are at the site's rate limit (3 requests a second).

| # | Command | Requests | Time | Writes |
|---|---|---|---|---|
| 1 | `python3 -I chasidut/scripts/fetch.py update` | ~1,420 GET + 1 page and 2–3 HEADs per new or edited item, + a changed category's pages | ~8 min | `raw/update/` |
| | … or `fetch.py update --quick` (new items only) | ~420 GET + the same per item | ~3 min | |
| | … or `fetch.py update --full-lists` (every listing to its end) | ~5,300 GET + per item | ~35 min | |
| | add `--recheck-media` to any of them (a HEAD of every live mp3) | +12,100 HEAD | +~70 min | |
| 2 | `python3 -I chasidut/scripts/build.py update` | none | ~3 s | `data/items/`, `subcategories/`, `categories.json`, `teachers.json`, `wordpress.json`, `summary.json`, `sync_state.json` |
| 3 | `python3 -I chasidut/scripts/overlap.py` | none | ~3 s | `data/overlap_items/`, `overlap.json`, `overlap_speakers.json` |
| 4 | `python3 -I chasidut/scripts/audio_check.py --hm-pass plan` | none | ~5 s | prints the HM pairs to fetch |
| 5 | `python3 -I chasidut/scripts/audio_check.py --hm-pass stage1` | 1 site + up to 8 HM Range requests per new non-Deitsch item | seconds per item | `raw/hm_pass/env/` |
| 6 | `python3 -I chasidut/scripts/audio_check.py --hm-pass stage2 --audio DIR` | ~8 Range requests per pair that passed stage 1 | seconds per pair | `raw/hm_pass/stage2.json`, `data/hm_pass/`, `hm_pass.json` |
| 7 | `python3 -I chasidut/scripts/audio_check.py --hm-pass stage1`, then `stage2 --audio DIR` again | round 2 only (speakers with 3+ copies) | | |
| 8 | `python3 -I chasidut/scripts/overlap.py` | none | ~3 s | folds the HM pass in |
| 9 | `python3 -I chasidut/scripts/upload.py run`, then `upload.py build` | 1 GET per new mp3 (8–30 MB each) | ~10 s per item | R2, `data/r2/`, `r2.json` ([`r2.md`](r2.md)) |
| 10 | The archive ingest: `python3 -I chasidut/scripts/archive_ids.py`, then `python3 -I unified/scripts/class_names.py` (the names of repeated series), then the sites' data build (`npm run build:data` in `sites/`) | none | | the docstring of `scripts/archive_ids.py` and `sites/README.md` |
| 11 | `python3 -I chasidut/scripts/test_build.py` | none | seconds | |
| 12 | `python3 -I chasidut/scripts/sums.py` | none | seconds | `raw/SHA256SUMS` (adds `update/` lines) |

`--hm-pass` steps run on `--items new` by default: only items the committed `data/hm_pass/` has no row for (and items whose speaker changed) get candidates; every other item keeps exactly its committed pairs and scores, so nothing already compared is fetched again, with or without `raw/hm_pass/` on disk (rule: the "HM pass" section of `scripts/audio_check.py`). R' Deitsch's items are outside the HM pass (its population rule), so a sync of his weekly uploads has nothing to fetch there. Step 5 and 6 need ffmpeg, curl and numpy, like the first pass.

`fetch.py update` refuses to start while `raw/update/` holds a finished update that is not built; once built, the next update moves it to `raw/update-<time>/` (gitignored) and starts afresh. An interrupted update resumes: pages already in `raw/update/` are not fetched again.

## What the site offers to detect change

Measured 2026-12-17 with 20 requests (and the dry run below):

| Signal | What it is | Use |
|---|---|---|
| Recent list order | `videos/load/recent` (12 a page, 1,006 pages) and every category, subcategory and teacher list are sorted by item id, newest first | new items are on the first pages of every list they join |
| Upload rate | 2–9 items a month in 2024–2026 (39 in 2026-01) | six months ≈ 30 items ≈ 3 recent pages |
| Category counts | the sidebar of every page lists the 29 categories with a count; each equals the items a crawl of that category finds (all 29, sum 12,066 = the videos minus 2 with no category) | one request tells which categories changed |
| Subcategory sidebar | every category page lists its subcategories (id, slug, name), no counts | page 1 of each category shows new and dropped subcategories |
| Teacher lists | no counts | only their first pages can be checked cheaply |
| Modified dates | none: item pages show only "Added"; pages and listings send `Cache-Control: no-store` and no `Last-Modified` or `ETag`; `If-Modified-Since` on a listing still returns the full page | an edit is visible only by reading the text again |
| Listing rows | each recent-list row carries the title (with the quotes the page `<title>` drops), the description cut at ~40 characters, duration, upload date, tags and views | `items.listing_sig` fingerprints the row without views: a changed fingerprint = an edited item. 0 of 12,104 changed between the capture (12-16 22:47) and the dry run (12-17 21:20) |
| mp3 HEAD | `Content-Length`, `Last-Modified` and an Apache `ETag` (inode-size-mtime); 7 sampled HEADs matched the committed size and date exactly; `If-Modified-Since` answers 304 | a replaced file changes size or date; a deleted one answers 404 |
| Dead ids | a missing id answers 200 with "could not be found" | the record of a removal |

## What each step catches and misses

**`fetch.py update` (standard).** Steps are in the docstring of [`../scripts/resync.py`](../scripts/resync.py).

- *New items:* every id on the first pages of the recent list, of each teacher list and of each category, plus every id from the highest live id + 1 to the highest id listed + 300 (catches unlisted uploads too). Misses: an item uploaded under an id below the highest live id that no list shows (the 2026-12 capture found no live item that no list showed).
- *Removed items:* the whole recent list is crawled, so a committed video it no longer shows gets its page refetched; "could not be found" marks it removed. The audio list (3 pages) is always crawled whole. More than 300 missing stops the run (a broken crawl, or a site change that needs a full recapture).
- *Edited items:* a changed `listing_sig` refetches the item page (title, description, tags, duration, media URLs). Misses: an edit past the listing's cut of the description.
- *Category moves:* a category whose sidebar count differs from its committed members − removed + new is crawled to its end with all its subcategories, which shows exactly which items left and joined. Misses: a move within a category (between subcategories) and a pair of moves that cancel out in both counts; `--full-lists` catches those.
- *Teacher-list moves:* only new members on the first pages. Misses: an old item moved between teacher lists (rare; `--full-lists`).
- *Media:* the mp3, mp4 (and every tenth mekorot zip) of each new or refetched item whose URL is new. Misses: an mp3 replaced or deleted under the same URL; `--recheck-media` catches those (`found.mp3_changed` in `run.json`).

**`--quick`** stops the recent list after the first page of known ids, so it finds new items but no removals and no edits.

**`--full-lists`** crawls every listing to its end (as `fetch.py listings` does): every membership is then the site's current one. It is the authoritative check, about 35 minutes; run it once a year or when the counts in `run.json` look odd.

**`build.py update`** applies the evidence (rule: `merge_update` in [`../scripts/build.py`](../scripts/build.py), tests `test_sync_merge` in `scripts/test_build.py`):

- an item page fetched in the update rebuilds its row; an item not refetched keeps its committed fields, with a new duration from a listing row and a new media status from a HEAD where the update has them;
- a list crawled to its end decides membership for that list; a list stopped early only adds memberships;
- the speaker (`speaker_he`, `speaker_method`, `unified_speaker_id`) is derived again for every row, so a teacher-list move or an edited title moves the speaker too;
- the other tables are recounted over live items; `summary.json` keeps the full capture's probe and dead-id counts, adding the ids probed since.

The result is the same as a full build: the 2026-12-17 dry run's `build.py update` gave the same `items/`, `subcategories/`, `categories.json`, `teachers.json` and `wordpress.json` as a full rebuild from the 12-16/17 capture.

## Removed items stay in the data

An item the site no longer has keeps its row with `status: removed` and `removed_seen` (the first sync that saw its page say "could not be found"); its other fields stay as last seen. The copy of its mp3 in R2 stays, so the row is what explains that copy. Counts in `summary.json`, `categories.json`, `teachers.json` and `subcategories/` are over live rows only; `summary.items_removed` counts the rest. A consumer that links to the site must check `status`. If the item comes back, its row returns to `live` and `removed_seen` is cleared.

## History columns

`data/items/` (columns in [`../data/README.md`](../data/README.md)): `status`, `first_seen` (the first capture that saw the item; 2026-12-17 for the 12,104 of the first capture, which were there before: `added` says since when), `last_seen` (the last capture whose item page or any listing page showed it), `removed_seen`, `page_seen` (the capture its page fields come from), `listing_sig`.

`data/sync_state.json` is what the next run compares against: the last sync, the highest live and probed ids, live and removed counts, live mp3s and bytes, listing pages per list, the 29 category counts, subcategories, and a history of every sync with its request count and findings.

## How to tell the run went right

`fetch.py update` prints its findings and writes them to `raw/update/run.json` (`found`); `build.py update` copies the counts into `sync_state.json` `history`. Compare with the previous `sync_state.json`:

- `last_sync.found.new` ≈ uploads since the last sync (2–9 a month), and `items.live` = previous live + new − removed.
- `found.category_count_changes`: each changed category should be in `found.categories` as `full` or `new_items`; the build's `category_counts` sum should equal the videos in a category (`summary.items_in_a_category`).
- `listing_pages['videos-load-recent']` = ⌈live videos / 12⌉.
- `found.missing_from_recent` small (0 on 2026-12-17) and `found.removed` ≤ it; a large number means the crawl broke (the run stops above 300).
- `found.edited` small (0 over the first day); hundreds would mean the site changed its listing template, and `listing_sig` needs a look before trusting it.
- `test_build.py` passes (`test_sync_state` checks `sync_state.json` against the tables).
- `git diff --stat chasidut/data/`: new rows land in the last shards; a diff in every shard means a change to every row (expected only after `--recheck-media` when the server changed, or a schema change).

## The 2026-12-17 dry run

`fetch.py update` (standard) against the live site, 2026-12-17 21:16–21:24 UTC, a day after the capture: **1,421 GET requests, 482 s**, no HEADs. Site and sidebar 9, recent list 1,006 pages (crawled whole, in parallel over the committed page count) + 1 stop page, audio list 4, teacher lists 22 (two pages each), categories 29 (page 1 each, no count changed), ids 15,495–15,794 and audio 69–118 probed (350, all dead). Found: 0 new, 0 missing from the recent list, 0 removed, 0 edited, 0 category count changes, 0 new subcategories. `build.py update`: 2.4 s, no change to any table but the sync dates.

## HM and otzer grow too

The overlap with the archive (`overlap.py`, the HM pass) compares site items with the archive as it was when they were compared. The archive grows as well: HM adds recordings, otzer adds files. Re-checking older unmatched items against what the archive added since is a separate, optional step:

- **otzer (file size) and the duration runs:** `overlap.py` reads the committed `unified/data/recordings` and `otzer/data/catalog/media` each time and needs no network, so rerunning it after those are refreshed re-checks every item for free.
- **HM by audio:** `python3 -I chasidut/scripts/audio_check.py --hm-pass plan --items all` lists the pairs never compared: for items already compared these are exactly the HM recordings that entered their candidate window since (HM rids are HM item ids, so new recordings have rids above the previous maximum). `stage1 --items all` and `stage2 --items all --audio DIR` fetch those pairs only; committed pairs are kept even when a new recording pushes them past the cap of 8. `--items since:YYYY-MM-DD` instead recompares the items first seen on or after a date.

Refresh `unified/` first (its own pipeline), then run these.

## What still forces a full recapture

- A change of the site's templates or software (the parsers in `scripts/parse.py` stop matching; the run would show hundreds of missing or edited items, or zero rows per page).
- A renumbering of ids or a move to another host or URL scheme.
- Wanting fresh `views` for every item: a resync updates `views` only for the item pages it refetches.
- Wanting every teacher-list and subcategory membership exact: `--full-lists` does that without a full recapture.
- Wanting mp4 or zip status for old items: `--recheck-media` HEADs mp3s only (the mp4s are not copied).
- The bitrate probe (`summary.mp3_probe`) and the dead-id counts below the old highest id stay as the full capture measured them.

Replaced mp3s (`found.mp3_changed`) update `mp3_bytes`/`mp3_modified` in `data/items/`, but `upload.py run` skips keys already copied at their recorded size, so a replaced file is not recopied by itself; that needs a forced recopy of those keys in `upload.py` ([`r2.md`](r2.md)).
