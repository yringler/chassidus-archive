# raw/: how to recapture

Raw captures are **not committed**. This folder holds only these recapture rules and [`SHA256SUMS`](SHA256SUMS). Everything else under `raw/` is gitignored: it is the working directory the fetch scripts write to and the build scripts read from. A fresh clone has no captures, so recapture before rebuilding the catalog or running the sync with `--no-crawl`. Anything you capture is untrusted third-party content (names and dates typed by the Drive's owner): parse it as data and never execute it.

The captures listed in `SHA256SUMS` were made on 2026-12-10. The processed results are committed in [`../data/`](../data/README.md), so you only need to recapture to refresh the catalog or re-check a finding. In practice the sync recaptures both files on every run (`python3 drive-sync/scripts/sync.py --project gurari`, see [drive-sync/docs/sync.md](../../drive-sync/docs/sync.md)); the commands below do the same two steps by hand.

## General rules

- Source: the public Google Drive folder `1hvkOnA0XSVtn0nLgzfQX90g3E-rRmcHr` (`drive_root_id` in [`../sync.json`](../sync.json)), https://drive.google.com/drive/folders/1hvkOnA0XSVtn0nLgzfQX90g3E-rRmcHr. No sign-in, no cookies, no API key; the scripts send Python's default `urllib` User-Agent.
- Scripts are in `drive-sync/scripts/` (stdlib only). Run them from the monorepo root. Paths below are relative to `gurari/raw/`.
- Read by: `scripts/build_catalog.py` (both files), `drive-sync/scripts/sync.py` (both, for the plan's crawl context), and `scripts/audio_header_survey.py` / `scripts/audio_sample_run.py` (both, for gurari and baras).

## `drive_tree.json`: every folder and file in the Drive tree

- **Fetch:** `python3 drive-sync/scripts/crawl_drive.py --project gurari` (optional `--root FOLDER_ID`).
- **Request:** `GET https://drive.google.com/embeddedfolderview?id=<folder_id>`, one per folder, starting at the root. The page is Drive's HTML embed view; each `<div class="flip-entry" id="entry-<id>">` is one child, with its link (`/folders/` for a subfolder), title, icon (`type/<mime>`) and last-modified text.
- **Rate:** breadth-first, one tree level at a time, at most 8 requests in flight. A failed request is retried 5 times (1, 2, 4, 8 s apart). The crawl and the size probe together take about 1.5 minutes for this tree; Drive has not throttled either at this size.
- **Validation (the crawl fails rather than return a partial tree):** a page must contain the `flip-contents` / `flip-entries` container, every `flip-entry` on it must parse, and a page with no entries must show the empty-folder markup (`<div class="flip-entries"></div>`). A page that fails is fetched again up to 3 more times (5, 10, 20 s apart), then the whole crawl stops and nothing is written. A throttle, consent or sign-in page, or a change in Drive's markup, therefore stops the crawl instead of silently dropping a subtree.
- **Format:** `{"root", "complete", "crawled_at", "items": [...]}`, one JSON file, indent 1, Hebrew unescaped. Each item: `id`, `name`, `kind` (`folder`/`file`), `icon_type`, `drive_modified` (Drive's text as shown), `parent`, `path` (names joined with `/`), `depth`, and for folders `child_count` (entries Drive listed). The root item has `name` `""` and `depth` 0.
- **Completeness flag:** the current script writes `"complete": true` only after every folder page validated; `sync.py --prune` deletes nothing without it. **The 2026-12-10 capture predates the flag** (it has no `complete` key), so `--prune` would treat it as unvalidated; any recapture adds it.
- **Expected as of 2026-12-10:** 787 items: **108 folders** (the root plus 107) and **679 files**, at most 5 levels deep. File icon types: `audio/mpeg` 482, `audio/mp3` 187, `audio/wav` 9, `application/pdf` 1.
- **Quirk, dates:** `drive_modified` is relative to the day of the crawl. Drive shows `M/D/YY` for items changed before the current year, `Mon D` (e.g. `Oct 3`) for items changed this year, and a bare time such as `4:12 PM` for items changed today. In this capture 645 items show `M/D/YY` and 141 show `Mon D` (2026). `build_catalog.py` turns them into `drive_modified` (ISO dates) using the crawl date, so the same unchanged Drive recaptured in a later year gives different raw text and a different `SHA256SUMS` line, but the same catalog dates.
- **Quirk, names:** a name can contain `/`, so `path` is ambiguous; `build_catalog.py` rebuilds paths from the `parent` chain.

## `drive_sizes.json`: byte size and served type of every file, without downloading

- **Fetch:** `python3 drive-sync/scripts/probe_sizes.py --project gurari` (reads `drive_tree.json`, so run the crawl first).
- **Request:** `GET https://drive.usercontent.google.com/download?id=<file_id>&export=download&confirm=t` with `Range: bytes=0-0`. `confirm=t` skips the "can't scan this file for viruses" page that Drive serves for large files instead of the bytes. The size comes from the `Content-Range` total; the type is the served `Content-Type`.
- **Rate:** 12 requests in flight; each request is retried 5 times (1, 2, 4, 8, 16 s apart).
- **Format:** `{file_id: {"size", "content_type", "last_modified", "status", "ok"}}`, indent 1. An HTML answer (quota, virus-scan or sign-in interstitial) or a missing `Content-Range` is recorded as a failure (`size` null, `ok` false, `status` `"error: …"`), never as a small file: its length is the page's, not the file's. The catalog flags such files `probe_failed` and the sync leaves them alone.
- **Expected as of 2026-12-10:** **679 entries, all HTTP 206**, 16,740,513,740 bytes in total (16.7 GB). Served types: `audio/mpeg` 669, `audio/wav` 9, `application/octet-stream` 1 (`תניא - סיכום/Perokim 18-25.mp3`, a PDF by its Drive icon, flagged `mislabeled_type`).
- **Quirk:** the 2026-12-10 capture was made by an older `probe_sizes.py`, so its entries have no `last_modified` or `ok` keys (`build_catalog.py` accepts both shapes). A recapture adds them, and `last_modified` (Drive's `Last-Modified` header) then lets the sync notice a file replaced with one of the same size.

## Comparing a recapture with the original

`SHA256SUMS` lists every former capture: `sha256(bytes)  sha256(canonical JSON, or -)  bytes  path`. The canonical hash ignores formatting and key order:

```sh
sha256sum drive_tree.json                     # compare with column 1
python3 -c "import json,sys,hashlib; print(hashlib.sha256(json.dumps(json.load(open(sys.argv[1],encoding='utf-8')),ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest())" drive_tree.json   # column 2
```

Expect both hashes to differ on a recapture: `crawled_at` changes every time, the current scripts add `complete`, `last_modified` and `ok`, and `Mon D` dates turn into `M/D/YY` in a new year. The meaningful check is the data roundtrip: run `python3 gurari/scripts/build_catalog.py`, then `git diff --stat gurari/data/` and `python3 drive-sync/scripts/tables.py verify --project gurari`. With an unchanged Drive the catalog shards should come out byte-identical (the build is deterministic and turns Drive's date text into dates using the crawl date).
