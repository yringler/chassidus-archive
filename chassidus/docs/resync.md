# Resync: bringing the catalog up to date

An update reads what is new on chassidus.com (HM) since the last one and merges it into the **committed data**. It does not need the old captures: `raw/` and `work/` are gitignored, so a fresh clone has none. About 3,800 requests and 32 minutes (2026-12-31: 2,711 to the catalog, 1,055 audio `HEAD`s), against 49,000 requests, 26,000 `HEAD`s and 7 hours for a full recapture. It runs from the cloud, unattended.

HM's content is theirs. An update reads catalog metadata and `HEAD`s only: no audio is downloaded and nothing goes to R2. The sites link to HM's files.

## The steps

From the repository root, on an up-to-date `main`:

```sh
# 1. chassidus/data
python3 -I chassidus/scripts/fetch_catalog.py update --max-minutes 100   # exit 0 finished; 10: run it again; 3: failed, run it again later
python3 -I chassidus/scripts/build_catalog.py update                     # merges, prints what it found, runs the checks

# 2. unified/data and what reads it (about 7 minutes)
python3 -I unified/scripts/build.py --accept-inputs
python3 -P transcripts/scripts/settle_open.py                            # a language for each new class that has none
python3 -P transcripts/scripts/build.py --verdicts
python3 -I unified/scripts/build.py --accept-inputs                      # again, now with those languages
python3 -I chasidut/scripts/archive_ids.py                               # these two join their courses to unified's
python3 -I ytchassidus/scripts/archive_ids.py
python3 -I unified/scripts/class_names.py                                # always last

# 3. the mini-sites' link lists
cd sites && npm ci && npm run build && npm run outbound:mini && cd ..
```

Step 2 is the whole of what regenerates `unified/data/`. Nothing in it is written by hand, so if `main` moved under an update, drop that commit and run step 2 again.

Commit the parts separately: `chassidus/data`; then `unified/data`, `unified/raw/SHA256SUMS`, `transcripts/data`, `chasidut/data`, `ytchassidus/data` and `sites/minisites/sites/*/test/outbound.json`.

**The fetch is resumable.** Captures go to `chassidus/work/update/`. `run.json` there gets `finished` only when every request had a final answer (200 or 404). The build refuses an unfinished run, one already built, and one made against other data. So a broken run fails; it never reads as "nothing new". In a new container an unfinished run is lost: start again.

## Verify

```sh
python3 -I chassidus/scripts/test_update.py
for t in unified/scripts/test_*.py; do python3 -I $t || echo "FAILED $t"; done
python3 -I unified/scripts/verify.py
python3 -P transcripts/scripts/test_rules.py
(cd sites && npm run verify && npm run check:pages && npm run check:sources && npm run check:consumable)
python3 resync/scripts/resync.py check chassidus        # 0 new, or what came since
```

Then read the diff by row, not by line: one new row moves the shard boundaries. `build_catalog.py update` prints the new classes by teacher and everything it found changed. In `unified/data/`, expect:

- **New rows** for the new classes, and for the subjects, pieces, series, clusters and courses they start.
- **Order columns renumbered** (`ord`, `course_ord`, `series_ord`, `class_ord`, `rank`): one new row moves those after it.
- **Counts** on the speakers, subjects, courses, classes and series that gained a class, and on their neighbours: a series that reaches the size to be one gives its older classes a `series_id`.
- **No id changes.** `rid` is HM's item id, `ser_id` its category id, `speaker_id` the lowest author id, a piece's `sid` its words. The sites' addresses are made of these.

### Stop, and ask instead of committing, when

- the fetch fails (exit 3) because committed items "are gone": more than 2% of those it read again (and more than 10) answered 404. That is a broken site, not removals. `--allow-removals` only after looking;
- `new` is more than twice what `resync.py check` said;
- a row of `unified/data/` is lost, or an existing id changed;
- there is a **new author** (`found.new_authors`). Look at the new row of `unified/data/speakers/`: it needs a `role`, and an "author" who is really the Rebbe's own talks goes with him, never among the teachers (`unified/data/overrides/speakers.json`);
- a test fails that did not fail before.

**Pages that pass a size limit.** The sites choose some layouts by how many rows a list has, so a few new classes can move a page over a line. Then `check:consumable` reports a page above its baseline, or a mini-site's outline changes how it is split, and with that the addresses under it. No data is wrong. It needs a layout change or the owner's word to raise `sites/test/consumable.baseline.json`: put it in the pull request, with the pages.

New rows of `unified/data/review/` do not stop an update. List them in the pull request: `unmapped_label` is a new category whose subject no rule knows, `attribution` a file HM credits to two teachers.

## What an update reads

| | What | Catches |
|---|---|---|
| 1 | `cache-version` and the curated files | the home page's lists |
| 2 | ids above the highest one held, until 200 in a row do not exist (the widest gap among recent ids was 33) | every new class |
| 3 | the 500 ids below it, again | corrections to recent uploads, and ids filled in late |
| 4 | a sweep: the next 1,000 older items and 560 categories, from where the last update stopped (`data/sync_state.json` `update`) | edits and removals of any age, a slice at a time: at one update every two weeks, the whole catalog in about a year |
| 5 | the categories of new and changed items, every category above them, and any new ones they name. A category that moved brings all those under it | new, renamed and moved categories, where the new classes are |
| 6 | the pages of a category whose own count does not fit its members; an item they contradict is read again | an old class moved into, or out of, a category read here |
| 7 | the author lists and every author | new teachers, names |
| 8 | a `HEAD` of the audio of new, swept and re-addressed items | size, MD5, a replaced file |

`--sweep-items N --sweep-categories N` make the slice larger, and `--all` sweeps everything in one run (about 70,000 requests, 10 hours or more).

**The merge.** Every committed row stays. A row not read again is unchanged. A removed item keeps its row, and `data/catalog/item_history/` says when it was found gone; the same table has the first day an item was seen and what changed in it. A category that no longer answers keeps its row and is named in the capture's `found.gone_categories`.

## What an update misses

There is no signal for an edit: HM's files carry an ETag each, but there is no list of them, so asking whether one changed costs as much as reading it. The authors' `itemsCount` is stale (79 of 192 disagreed with the items on 2026-12-09), so it cannot show a removal either. Until the sweep comes round to it, up to a year, an update does not see:

- a title, teacher or audio file corrected on an item more than 500 ids old;
- a removed old item, unless one of its categories was read;
- a category renamed or moved where nothing new was added.

How much that is: on 2026-12-31, three weeks after the full crawl, 250 old items drawn at random had 0 edits and 0 removals (so under about 1.2%), and of 200 random categories one had changed, by gaining a new child. The sweep of that day (1,000 items, 560 categories) found one old item changed: the site had put it in its "Trending" list. It is slow drift, not a risk to new classes.

The lists that rotate ("Trending", the week's parsha: categories 56077, 56341, 29149, 29153) show only today's classes on their pages, while the items keep naming them. The data keeps what the items say.

**Once a year** a full recapture ([`../raw/README.md`](../raw/README.md), C0 to C5) or `update --all` closes what is left: ids created in the old gap (27,501 to 44,953), and categories nothing names.

## Copies of what the archive already has

A new HM class may be a recording held from another source. What happens to it:

- **otzer, and HM itself:** compared on every unified build, by title, piece, length and MD5 (`clusters`, `matches`, `class_matches`). Nothing to do. On 2026-12-31, 6 new pairs, all inside HM.
- **chasidut.net, @chassidus and the Drives:** compared by audio, and an update does **not** run that. It needs HM's audio (range requests, not only `HEAD`s). Until it runs, a class held from both counts twice. The existing tools, with their limits, are `python3 -I chasidut/scripts/audio_check.py --hm-pass plan --items all` and then its two stages ([chasidut/docs/resync.md](../../chasidut/docs/resync.md)), and for the Drives `drive-sync/scripts/archive_probes.py`, then `recheck.py --project P`. A Drive file that arrives **after** the HM class is compared with it as usual.

## Runs

| Update | New | Changed | Requests |
|---|---|---|---|
| 2026-12-31T02:49Z, first; 21.1 days after the full crawl | 91 items (53 classes, 30.8 hours; 38 links to other items and categories), 11 categories, no new teacher | 1 item, 0 removed; 15 teachers' Hebrew names respelled by HM | 2,711 + 1,055, 32 minutes |
