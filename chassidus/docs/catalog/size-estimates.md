# Catalog size

These are **exact counts** from a full crawl on 2026-12-09/10, before the updates since ([../resync.md](../resync.md) "Runs"; `data/site/summary.json` has today's totals) (`cache-version` `2026-12-09T10:15:02.972Z` throughout). The data is in [`../../data/`](../../data/README.md) and every total below is recomputed into `data/site/summary.json` by `scripts/build_catalog.py`. How the crawl was done: [`raw/README.md`](../../raw/README.md#full-catalog-captures-c0c5-workraw-read-by-scriptsbuild_catalogpy). The earlier sampling estimates are kept at the end for comparison.

## Counts

| Entity | Count | Notes |
|---|---|---|
| **Item records** (`/items/{id}`) | **27,021** | All 34,068 IDs in 1–27,500, 44,954–50,217 (and a 1-in-20 sample of the gap) were requested; 7,047 were 404. ID ranges: **1–26,851** (25,086 items), **44,954–45,309** (20 items, unknown before), **47,186–49,217** (1,915 items) |
| Items only on a category page | 38 | Listed on a category page, but `/items/{id}` is a 404 (18 in 5,479–5,497, 20 in 47,557–49,205; 34 of them have a file). Kept in the catalog with `record_source` `page` |
| **Items with an audio file** | **26,178** | 26,144 item records + 34 page-only items. The rest are link items: 697 `SOUNDTRACK`, 233 `CATEGORY` |
| **Audio files the CDN serves** | **26,077** | `HEAD` 200. 101 return 404 (see below) |
| **Total audio size** | **341,612,836,169 bytes (341.6 GB)** | Sum of `Content-Length` over the files that answer 200 |
| **Total audio duration** | **12,849.5 hours** | Sum of `duration` over the items with a file; mean 29.5 minutes |
| **Categories** | **14,567** | Every category ID referenced from the tree, items, link targets and curated lists; 91 more referenced IDs are 404. By library: Yiddish 12,982, English 1,583, Lashon Kodesh 2. Highest ID 63,616. Depth 0–8, mostly 5–6 |
| Categories with items | 12,116 | `totalSoundtracks` > 0 |
| Categories off the tree | 459 | Their `path` starts at a root, but no parent lists them in `subCategories`: 419 under Yiddish, 40 under English. Found through items (423), paths (33), curated lists (2) and a link target (1) |
| **Speakers** | **192** | 184 in the `/authors/{lang}` indexes plus 8 that only appear on items. 2,242 items have `author.id` 0 (no speaker) |
| **Topics** | **933** | Distinct `topics[].id` over all items |
| Items in more than one category | 10,291 | |

## Where the site's own counts disagree

- **`totalSoundtracks` vs the items found.** After reconciliation (C3), 57 categories still disagree. For 185 categories the item records and `totalSoundtracks` disagreed; their pages were fetched, which added 207 item→category edges that the item records do not list (`edge_sources` `page`). What is left is mostly categories whose `totalSoundtracks` is far below the items that name them (e.g. 29153: 5 vs 449, 29149 "שיעורים מיוחדים": 5 vs 296), so item records keep memberships that the category pages no longer show. The full list is in `work/state/verify_report.json` after a build.
- **Dangling references.** 3 category IDs named by items (606, 607, 1132) and 7 `CATEGORY` link targets (e.g. item 19973 → 13323) are 404. 13 categories (63200–63234) have a `path` that does not match their parent's path.
- **`filePath`.** 25,002 files follow `{first two digits of the id, zero-padded}/{id}/` (so items 1–9 are `01/1/` … `09/9/`). The exceptions: 847 point at the folder of a different item ID (e.g. 19148 → `18/18943/`), 321 are daily sichos under `sicha-yomi/<uuid>/`, 7 have the placeholder `dummy` and 1 has `File-Setup Error: Input must be string`. Build URLs from the item's `filePath`, never from the ID.
- **Files the CDN does not serve.** 101 `HEAD`s return 404: 93 with numeric folder, 7 with filePath `dummy`, 1 with the `File-Setup Error` item (ids 2150, 2151, 2152, 2153, 2154, 2155, 2156, 2157, 2158, 2159, 14570, 14571, 14572, 14573, 14574, 14575, 14576, 14577, 14578, 14579, 17890, 18979, 19125, 19352, 19353, 19354, 19355, 19356, 19357, 19358, 20262, 21500, 21501, 21502, 21503, 21504, 21505, 21506, 21507, 21508 …).

## Field values seen across the whole catalog

- `seriesId`: set on 50 categories (all Yiddish; values 1, 2, 3), so on 28 items through their categories. Meaning still unknown.
- `metadata`: `null`, except the string `"hr2"` on 88 items (all speaker 87).
- `isDegraded`: true on 123 items (104 of them Reb Yoel Kahn).
- `hasBookVersion`: true on 9,093 items. `isAllowDownload`: false on 6,871.

## Earlier estimates (sampling, 2026-12-09)

| Entity | Estimate then | Exact now |
|---|---|---|
| Item records | ≈ 26,000 (±1.5k); ranges 1–~26,880 and ~47,100–~49,220 | 27,021; plus a third range 44,954–45,309 |
| Audio files | ≈ 25,000 | 26,178 items with a file |
| Categories | ≈ 16,500 (11k–22k) | 14,567 |
| Speakers | 184 | 192 |
| Duration | ≈ 11,000 h | 12,849.5 h |
| Storage | ≈ 300 GB | 341.6 GB |

The sampling method (150 random IDs; `scripts/audit/probe.js`, `probe2.js`, `probec.js`) is described in [`raw/README.md`](../../raw/README.md#probesitem-id-random-samplejson-random-item-id-sample). Items and categories landed inside their estimate bands. Speakers rose from 184 to 192 because 8 speakers appear only on items, not in the stale `/authors/{lang}` indexes. Duration came out 17% above the estimate and storage 14% above it; the storage is 26.6 MB per hour on average (about 59 kbps), so the 64 kbps assumption held and the gap comes from the duration.
