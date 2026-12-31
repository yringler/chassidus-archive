# data/

The full chassidus.com catalog metadata: a full crawl of 2026-12-09 (`cache-version` `2026-12-09T10:15:02.972Z` at the start and at the end of the crawl), brought up to date on 2026-12-31 by an incremental update ([../docs/resync.md](../docs/resync.md)). It was built by `scripts/build_catalog.py` from the captures of `scripts/fetch_catalog.py` (phases C0–C5, see [../raw/README.md](../raw/README.md)). No audio is stored anywhere; `hosting/media_head/` holds what an HTTP `HEAD` says about each file.

## Layout

```
data/catalog/items/        one row per item (soundtrack), key id        27,150 rows
data/catalog/categories/   one row per category, key id                 14,578 rows
data/catalog/authors/      one row per speaker, key id                     192 rows
data/catalog/topics/       one row per topic, key id                       933 rows
data/catalog/item_history/ one row per item an update added, changed or found gone   92 rows
data/hosting/media_head/   one row per audio file HEAD, key item id     26,231 rows
data/site/curated.json     the curated/config snapshot (C0)
data/site/summary.json     the totals, recomputed by every build and update (`*_requested`, `*_status`: the full crawl's)
data/sync_state.json       the scrape point: when the source was captured, and how to resync
```

Every dataset folder is JSONL shards plus a `manifest.json`, in the same format as `otzer/data/` (see [../../otzer/data/README.md](../../otzer/data/README.md#manifestjson)): one record per line, UTF-8 without BOM, every record has every key in the manifest's `fields` order, missing values are `null`, rows sorted by the integer key, 200 per shard, `ids-<min>-<max>.jsonl`. No shard is over 256 KB and no line over 2,000 characters. Check them with `python3 -I scripts/shards.py verify data/catalog/items data/catalog/categories data/catalog/authors data/catalog/topics data/catalog/item_history data/hosting/media_head`, and the cross-checks with `python3 -I scripts/build_catalog.py --verify`.

```python
import sys; sys.path.insert(0, 'scripts')
from shards import read_shards
items = read_shards('data/catalog/items')
```

```sh
grep -rh '^{"id":11013,' data/catalog/items/      # one item by id
```

## catalog/items/ — one row per item (27,150 rows)
The updates since the full crawl added 91. Of the 27,059 before them, 27,021 come from `GET /items/{id}` (all 34,068 IDs scanned, see [../docs/catalog/size-estimates.md](../docs/catalog/size-estimates.md)); 38 more are listed on a category page although `/items/{id}` is a 404, and are kept from the page record (`record_source` `page`).

| Column | Meaning |
|---|---|
| `id` | Item ID |
| `title`, `subtitle` | As served (single language: the library's) |
| `author_id` | `author.id`; `0` means no author (2,242 items). Joins `authors/` |
| `duration_s` | `duration` in seconds; `null` for link items |
| `file_path`, `file_name` | `filePath`, `fileName` as served. `null` for link items |
| `audio_url` | `https://media.heichalapp.com/` + `file_path` + URL-encoded `file_name` + `.mp3` (path segments URL-encoded too). `null` without a file |
| `category_ids` | Categories the item is in: those its own record lists, then any added from category pages (C3). Numeric IDs; join `categories/` |
| `category_positions` | Aligned with `category_ids`: `currentTrackPosition` from `upcomingSoundtracks` (or the position on the category page for a page edge); `null` where unknown, and the whole column `null` when none is known |
| `topic_ids` | `topics[].id`; join `topics/` |
| `link_type`, `link_target` | `SOUNDTRACK` (target is an item ID) or `CATEGORY` (target is a category ID); `null` for normal items |
| `has_book_version`, `is_degraded`, `is_allow_download` | As served |
| `series_ids` | Distinct non-null `seriesId` of the item's categories (28 items), else `null` |
| `metadata` | As served: `null`, or the string `"hr2"` (88 items) |
| `edge_sources` | Aligned with `category_ids`: `item` or `page` (the membership was only seen on a category page). `null` when every membership comes from the item record |
| `record_source` | `item` or `page` (see above) |

An item HM takes down keeps its row (`item_history/` says since when); none has been, so far.

**No date.** An item record has no created, published or recorded date (`/items/{id}` serves none; see [../docs/api/json-cdn.md](../docs/api/json-cdn.md)). What dates a class is in `file_name`: most speakers' series put the class's Hebrew year after the speaker's name (`…_page_299_reb_yoel_kahn_5778_mr187-d_part_1`; a year before the name is the text's), the Rebbe's talks are named by their Hebrew date (`5739-12-06d Sicha 3`), chassidim's farbrengens (`his<n>`) by the occasion (`19_kislev_5756_01_…`), and Sicha Yomi's by the day the sicha is scheduled for. `hosting/media_head/` `last_modified` is when the file was last written (an upper bound). `../../unified/docs/class-dates.md` reads them into `recordings`.

## catalog/categories/ — one row per category (14,578 rows)
The updates added 11. In the full crawl, every category ID referenced anywhere (tree, items, link targets, curated lists) was fetched once; 91 of the 14,658 IDs returned 404. Composite `{author}-{category}` IDs were never referenced from these sources, so none were fetched.

| Column | Meaning |
|---|---|
| `id` | Category ID |
| `title`, `subtitle` | As served |
| `parent_id` | The second-to-last entry of `path` (`null` for a root) |
| `root_id`, `lang` | The first entry of `path`, and its library: `1` en, `96` yi, `378` he |
| `depth` | Length of `path` − 1 (roots are 0) |
| `path_ids` | `path[].id` (entries of type `category`), root first, ending with the category itself |
| `is_toggle`, `series_id` | `isToggle`, `seriesId` |
| `total_subcategories`, `total_soundtracks`, `total_pages` | As served |
| `items_found` | Items in `items/` whose `category_ids` contain this category |
| `reachable_from_root` | Reachable from 1, 96 or 378 through `subCategories` |
| `discovered_via` | `bfs` (reachable), else the first other source that named it: `item_ref` (an item's categories), `link_target`, `curated` (C0 files), `path` (only another category's path) |

## catalog/authors/ — one row per speaker (192 rows)

| Column | Meaning |
|---|---|
| `id` | Author ID (0 is not a speaker and has no row) |
| `name_en`, `name_he`, `name_yi` | From `/authors/{id}`, else the index or an item |
| `total_classes` | `author.totalClasses` on the author's highest-ID item (fresher than the indexes), else the index value |
| `items_count_en`, `items_count_he`, `items_count_yi` | `itemsCount` of `/authors/{id}`, as integers (served partly as strings) |
| `in_index` | Which `/authors/{lang}` lists name it, e.g. `["en","yi"]`; `null` if none |
| `detail_status` | HTTP status of `/authors/{id}` (4 are 404) |
| `items_found` | Items in `items/` with this `author_id` |

The plan asked for the list of item IDs per author; for large speakers that list is over the 2,000-character line cap, so the count is stored and the list is a filter on `items.author_id`.

## catalog/topics/ — one row per topic (933 rows)

| Column | Meaning |
|---|---|
| `id` | Topic ID |
| `title_en`, `title_he`, `title_yi` | From the items' `topics[].title` |
| `item_count` | Items carrying the topic |

## catalog/item_history/ — what the updates saw (92 rows)
One row per item an update touched. An item with no row here is as the full crawl of 2026-12-09 found it.

| Column | Meaning |
|---|---|
| `id` | Item ID |
| `first_seen` | The day of the update that first found it; `null` for an item of the full crawl. HM gives no date of its own; the file's `last_modified` in `hosting/media_head/` is closer to when it was uploaded |
| `changed_seen`, `changed_fields` | The day of the last update that found it changed, and which columns of `items/` that was |
| `removed_seen` | The day an update found `/items/{id}` gone; back to `null` if it returns |

## hosting/media_head/ — one row per audio file (26,231 rows)
`HEAD` of `audio_url` for every item with a file, 2026-12-09/10 (C5). An update reads those of new items, of the older ones it sweeps, and of an item whose address changed.

| Column | Meaning |
|---|---|
| `id` | Item ID |
| `status` | HTTP status (`200`, or `404` where the CDN has no such file) |
| `content_length` | Bytes |
| `etag` | ETag without quotes |
| `md5` | `etag` when it is 32 hex digits: the file's MD5 as the server asserts it (R2 single-part upload); else `null` |
| `last_modified` | `Last-Modified`: when the R2 object was last written, so an upper bound on when the class was given, never that date. 17,303 files share 3 June 2024 (the bulk upload) |

## site/curated.json
`cache_version_start`/`_end`, the capture time and status of each C0 file, `available_libraries`, and per language the weekly/holiday category IDs from `config`, `daily_studies` and `suggestions` from `home-content`, and the top-level IDs of `weekly-categories`/`holiday-categories`. Hebrew (`he`) has no `config`, `weekly-categories` or `holiday-categories` file (404).

## sync_state.json — the scrape point

When this source was last captured, in the form every source project shares ([INGESTING.md §7](../../INGESTING.md#scrape-points-by-source)). `scripts/build_catalog.py` adds the crawl on every build. Its time is the `cv` phase (`site/curated.json` `captured_at['cache-version@end']`), the cache-version read again after C0–C4; C5 (the audio HEADs) runs alongside on another host and may end later. The 2026-12-09 audit entry was added by hand.

| Key | Meaning |
|---|---|
| `project`, `site` | this project and the source it captures |
| `last_capture` | UTC time (ISO 8601) of the newest `full` or `update` capture, or its day where only the day is known: the archive's copy of this source is complete up to about then. Read across every source project's `data/sync_state.json`, it answers "until when could the archive hold a copy of something?" |
| `update` | where the sweep of older items and categories stands (`swept_items_to`, `swept_categories_to`: the next update goes on from there) and the highest id looked for (`scanned_to`) |
| `resync` | how to bring this source up to date, and what it costs |
| `written_by` | what writes the file |
| `captures` | one entry per capture, oldest first: `captured` (when; the day where only the day is known), `kind` (`full`: the whole catalog; `update`: an incremental pass against the committed data; `partial`: some fields or some items, which does not move `last_capture`), `what`, `source` (where the time comes from); an `update` also `found` (counts of new, changed and removed rows), `requests` and `seconds` |
