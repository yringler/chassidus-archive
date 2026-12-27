# Resync: bringing the channel up to date

The channel was captured in full on 2026-12-18 ([`../raw/README.md`](../raw/README.md) C1, C2), then every video's audio went through the audio pass (C3) and its watch page was read (C4, C5). A resync finds what changed since the last sync: new videos, removed ones, edited titles, playlist changes. It handles only those, and rebuilds `data/` from the **committed data plus the new capture**. It does not need the old captures: `raw/` is gitignored, so a fresh clone has none, and the committed `data/items/`, `data/playlists/`, `data/playlist_extra/`, `data/descriptions/`, `data/chapters/`, `data/audio_pass/` and `data/sync_state.json` are the baseline.

A resync of a few weeks' uploads takes about 5 minutes of listings, then about half a minute per new video in the audio pass. Nothing already done is downloaded, compared or uploaded again.

## The commands, in order

From the monorepo root, on the owner's computer: watch pages and audio need a home connection (raw/README.md C3). The listings in step 1 work from anywhere.

| # | Command | Requests | Time | Writes |
|---|---|---|---|---|
| 1 | `python ytchassidus/scripts/fetch.py update` | the 3 tabs in full (~450 listing pages) + every playlist that is new or holds one of the 300 newest committed videos (~35 in 2026-12) | ~5 min | `raw/update/` |
| | … or `fetch.py update --full-lists` (every playlist) | + ~490 playlist listings | ~45 min | |
| 2 | `python ytchassidus/scripts/build.py update` | none | ~20 s | `data/items/`, `playlists/`, `playlist_extra/`, `descriptions/`, `chapters/`, `new_speakers.json`, `summary.json`, `sync_state.json` (with the shared scrape point `last_capture`) |
| 3 | `python ytchassidus/scripts/overlap.py` | none | ~40 s | `data/overlap_items/` (new videos get rows), `overlap.json`, `overlap_strata.json` |
| 4 | `python ytchassidus/scripts/audio_check.py run --audio C:\yt-audio --cookies-from-browser firefox --dry-run` | none | seconds | prints how many videos are left: should be the new ones |
| 5 | `python ytchassidus/scripts/audio_check.py run --audio C:\yt-audio --cookies-from-browser firefox` | 1 watch page + audio per new video; no archive requests (not compared, below) | ~20 s a video | R2 `ytchassidus/staging/`, `data/audio_pass/`, `data/audio_checks*`, `raw/yt_meta/` |
| 6 | `python ytchassidus/scripts/meta_pass.py --cookies-from-browser firefox` | 1 watch page per live video that still has no watch-page record (usually none: step 5 records every video it downloads) | ~4.5 s a video | `raw/yt_meta/` |
| 7 | `python ytchassidus/scripts/build.py meta` | none | ~20 s | the new videos' exact dates, descriptions, chapters into `data/` |
| 8 | `python -I -X utf8 ytchassidus/scripts/archive_ids.py`, then `python -I -X utf8 ytchassidus/scripts/r2_layout.py`, then `python -I -X utf8 unified/scripts/class_names.py` (the names of repeated series) | none | ~5 min | the new videos' archive fields (`data/archive_ids/`, `series/`, `archive_review/`) and their readable R2 keys (`data/r2_layout/`) |
| 9 | `python -X utf8 ytchassidus/scripts/r2_move.py plan`, then `copy`, `record`, `delete` ([r2-layout.md](r2-layout.md): commit after `record`, deploy before `delete`) | R2 only | ~10 videos a second | the mp3s from R2 `staging/` to `audio/`; `data/audio_pass/`, `data/r2/` |
| 10 | `python ytchassidus/scripts/test_r2_layout.py`, `test_archive_ids.py`, `test_build.py`, `test_rules.py`, `test_audio_check.py`; `python ytchassidus/scripts/shards.py verify ytchassidus/data/items …` | none | ~1 min | |

Then commit `ytchassidus/data/` (step 5 asks for a commit after each batch; one batch is enough for a few hundred new videos).

`--cookies-from-browser firefox` is the owner's decision of 2026-12-19, after two bot checks: a throwaway Google account signed into Firefox, never the owner's own. If YouTube shows a bot check anyway, steps 5 and 6 stop at once; ask the owner before going on ([audio-check-runbook.md](audio-check-runbook.md), "If YouTube shows a bot check").

`fetch.py update` refuses to start while `raw/update/` holds a finished update that `build.py update` has not built. Once one is built, the next update moves it to `raw/update-<time>/` (gitignored) and starts afresh. An interrupted update resumes: a tab or playlist already in `raw/update/` is not fetched again.

## What the channel offers to detect change

| Signal | What it is | Use |
|---|---|---|
| Videos tab order | newest first; the whole tab is ~450 flat-listing pages, ~3 min at 2 requests a second | every new video is at the top; reading it all also shows which videos left |
| Listing rows | id, title, duration, views, "N … ago" | a changed title is an edit; a missing id is a removal or a video made private |
| Playlists tab | every playlist's id and title, no counts and no dates | a new or dropped playlist; a renamed one |
| Watch page | exact upload day and time, description, chapters, live status, caption languages (C4) | read once per video, by the audio pass; a later edit of a description is not looked for |

There are no modified dates or ETags on listings, so an edit is visible only by reading the text again.

## What each step catches and misses

**`fetch.py update`** ([`../scripts/fetch.py`](../scripts/fetch.py), `update` and `choose_playlists`):

- *New videos:* all of them. The Videos and Live tabs are read to their end.
- *Removed videos:* all of them, for the same reason. If the tabs list more than 300 fewer videos than the committed live ones, `build.py update` stops without writing anything: a broken crawl or a site change, not removals.
- *Edited titles:* all of them; the speaker is derived again from the new title.
- *Playlists:* a new playlist is read whole. So is a playlist holding one of the 300 newest committed videos: a running series is where new videos go. Misses: a new video added to a playlist that has none of the 300 newest videos, and a video moved between old playlists. `--full-lists` catches both: run it once a year, or when a new video's speaker is missing and its title doesn't explain why.
- *Descriptions and chapters* of videos already done are not read again.

**`build.py update`** applies the evidence (rule: `merge` in [`../scripts/build.py`](../scripts/build.py); tests `Merge` in `scripts/test_build.py`):

- A listed video gets its title, duration, views, live status and tab from the listing. Status is `live` and `last_seen` is this capture.
- A committed video that is not listed becomes `removed`, with `removed_seen` set to the first capture that missed it. If it comes back it is `live` again.
- A new video gets the next `n` (oldest first) and `first_seen`. Its approximate `upload_date` comes from this capture's "N … ago" (method `listing_relative`), until the audio pass reads its watch page.
- A playlist this capture read sets its own membership (`items.playlists`) and its non-channel entries (`playlist_extra/`). A playlist not read keeps its committed membership. A playlist gone from the tab becomes `removed` and loses its membership. `pn` is stable: new playlists get the next numbers.
- A playlist entry that was not a channel video and now is one becomes a membership, even when the playlist was not read again.
- The speaker (`speaker_id`, `new_speaker`, methods) is derived again for every row.
- The watch-page fields come from `raw/yt_meta/` where a file exists. Otherwise the committed values stay (`apply_meta`; test `Meta`).

**Audio pass** (step 5): it selects every row of `data/audio_pass/` that is not done (`audio_pass.select`). After a full pass that means only the rows `overlap.py` just added, so only new videos are downloaded and uploaded. A removed video still pending becomes `gone`.

New videos are **not compared** with the archive (owner, 2026-12-20): a video uploaded after every source the pass compares with was last captured cannot be in them. The sources' scrape points are their committed `data/sync_state.json` `last_capture` ([INGESTING.md §7](../../INGESTING.md), "Scrape points by source"); `audio_pass.sources_captured` takes the newest (2026-12-17, chasidut.net, on 2026-12-20). The video's upload day is its exact day from this download, or at least the channel's first capture (2026-12-18) for a video that capture did not list (`upload_floor`). A video uploaded after the newest scrape point gets the verdict `after_sources` (counted as not a copy) and is uploaded; one uploaded on or before it is compared as usual, so when a source is resynced, videos it could now hold are compared again automatically. A source with no scrape point means everything is compared. Missed by this rule: a new upload that re-posts an old class a source already holds (115 of the 2,483 likely copies were on the site a year or more before the channel had them; docs/overlap.md); it gets a second copy in R2.

## Removed videos stay in the data

A video the channel no longer lists keeps its row with `status: removed` and `removed_seen`. Its other fields stay as last seen, and its mp3 stays in R2, so the row explains that copy. Counts in `summary.json`, `new_speakers.json` and `playlists/` are over live rows only; `summary.items_removed` counts the rest. A consumer that links to YouTube must check `status`.

## History columns

`data/items/` ([`../data/README.md`](../data/README.md)): `status`, `first_seen` (2026-12-18 for the 12,792 of the first capture: `upload_date` says since when), `last_seen` (the last capture that listed it), `removed_seen`, `meta_seen` (the day its watch page was read). `data/sync_state.json` lists every sync: its capture time, kind, videos listed, new, removed, returned, edited titles, playlists read.

## How to verify

- `build.py update` prints the sync record: `new` should match what the channel shows since the last sync (the top of the Videos tab), and `removed` should be small.
- `audio_check.py run --dry-run` before step 5: `videos_left` equals the new videos, and `states` shows everything else done.
- After step 7, `summary.json` `upload_date_methods` should show `listing_relative` only for videos the audio pass has not reached.
- The tests in step 10 pass.
