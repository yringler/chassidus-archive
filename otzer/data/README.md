# data/

These are the processed outputs. The two big catalogs are stored as sharded JSONL so that no committed file is over 256 KB. `scripts/build_catalog.py` writes them; `scripts/shards.py` reads and verifies them.

## Layout

```
data/catalog/media/manifest.json            one row per WordPress attachment (10,290 rows, 52 shards), key id
data/catalog/media/ids-000180-001276.jsonl  ...
data/catalog/media_id3/manifest.json        ID3 tags of the attachments that have any (6,902 rows, 35 shards), key id
data/catalog/media_dates/manifest.json      ID3 date tags (year, DDMM, HHMM) of the attachments that have any (896 rows, 5 shards), key id
data/catalog/shiurim/manifest.json          one row per class (3,110 rows, 16 shards), key shiur_id
data/catalog/shiurim/by_presenter.json      speaker -> {count, shiur_ids}
data/catalog/shiurim/ids-000218-002919.jsonl ...
data/catalog/hidden_media/manifest.json     attachments the REST listing leaves out (215 rows, 2 shards), key id
data/catalog/by_presenter.csv               per-speaker totals (UTF-8 with BOM)
data/taxonomy/term_counts/manifest.json     the site's result count per taxonomy term (579 rows, 3 shards), key id
data/sync_state.json                        the scrape point: when the source was captured, and how to resync
data/export/                                gitignored; full CSVs from scripts/export_csv.py
```

- **Shards** are JSONL: one record per line, UTF-8 without BOM, LF line ends, written as `json.dumps(r, ensure_ascii=False, separators=(',',':'))`. Every record has every key, in the column order below, including empty `""` values. Numbers stay numbers.
- Records are sorted by the key, 200 per shard. The file name `ids-<min>-<max>.jsonl` gives the shard's key range, zero-padded to 6 digits, so you can find a record's shard from its ID alone.
- Caps: a shard is at most 256 KB, a line at most 2,000 characters, a manifest or lookup file at most 40 KB. The writer fails rather than break them, and `python3 scripts/shards.py verify <dir>` re-checks them.
- **Need a CSV** (for Excel)? Run `python3 scripts/export_csv.py`. It writes `data/export/media.csv` and `data/export/shiurim.csv` with a UTF-8 BOM, byte-identical to the CSVs that used to be committed here.

### manifest.json

The manifest has no timestamps, so a rebuild from the same raw data gives identical bytes.

| Field | Meaning |
|---|---|
| `dataset` | The folder name: `media`, `media_id3`, `media_dates`, `shiurim`, `hidden_media` or `term_counts` |
| `key`, `sorted_by` | The integer key the records are sorted and sharded by (`id` or `shiur_id`) |
| `format` | `jsonl` |
| `shard_rows` | Most rows a shard holds (200 unless the writer says otherwise). A shard holds fewer when it is the last one, or when the next row would take it past 256 KB (`shards.py` closes it early; since 2026-12-14). Each shard's `rows` below is the count |
| `rows`, `bytes` | Totals over all shards |
| `fields` | Column names, in the order every record's keys appear |
| `built_by` | The script that wrote it |
| `shards` | One entry per shard, in key order: `file`, `rows`, `key_min`, `key_max`, `bytes`, `sha256` |

### Recipes

Run these from the `otzer/` folder.

```sh
# One attachment by id (the id is the first key on its line)
grep -rh '^{"id":5000,' data/catalog/media/
# One class by shiur_id
grep -rh '^{"shiur_id":218,' data/catalog/shiurim/
# All parts of a class: head_id is the LAST key of a media record, so anchor on "}$"
grep -rh '"head_id":218}$' data/catalog/media/
# Which shard holds id 5000, from the manifest key ranges
python3 -c "import json; m=json.load(open('data/catalog/media/manifest.json')); print(next(s['file'] for s in m['shards'] if s['key_min']<=5000<=s['key_max']))"
```

```python
# All classes by one speaker
import json
from pathlib import Path
d = Path('data/catalog/shiurim')
ids = set(json.load(open(d / 'by_presenter.json', encoding='utf-8'))['הרב יואל כהן']['shiur_ids'])
rows = [r for p in sorted(d.glob('ids-*.jsonl')) for r in map(json.loads, open(p, encoding='utf-8')) if r['shiur_id'] in ids]

# Load a whole dataset as a list of dicts, in key order
import sys; sys.path.insert(0, 'scripts')
from shards import read_shards
media = read_shards('data/catalog/media')      # 10,290 dicts
shiurim = read_shards('data/catalog/shiurim')  # 3,110 dicts
```

## catalog/shiurim/ — one row per class (3,110 rows)
3,095 classes come from the walk by speaker (`oz_presenter`) and 15 more from the walk by language (`oz_lang`): those 15 have no speaker term, so their `presenter` is `""`. See ../docs/migration-notes.md.

| Column | Meaning |
|---|---|
| `shiur_id` | WordPress attachment ID of part 1. This is the class's ID |
| `display_title` | Title shown on the site, in Hebrew |
| `presenter` | Speaker (`oz_presenter` name) |
| `lang` | `oz_lang` name: לשון הקודש / אידיש / English |
| `subject` | `oz_subject` name |
| `litwork` | `oz_litwork` (book) name. This is the leaf term |
| `topic` | `oz_topic` name, often empty |
| `parts` | Number of audio parts the site reports |
| `first_part_length` | Duration of part 1, as `H:MM:SS` or `MM:SS` |
| `courtesy`, `courtesy_url` | Third-party source credit, if there is one |
| `pdf` | URL of the companion PDF, if there is one |
| `first_part_url` | Audio URL of part 1 |
| `presenter_ids`, `lang_ids`, `subject_ids`, `litwork_ids`, `topic_ids` | Term IDs of the class, ascending; they join to `taxonomy/terms.json` and `taxonomy/term_counts/`. `[]` when there is none |
| `date`, `modified` | Upload and modified timestamps of the head attachment (part 1), site-local time. The upload time is when the file reached the site, **not when the class was given**: most of the archive was uploaded in 2013–2014 from older recordings. It is an upper bound on the class date (`../../unified/docs/class-dates.md`) |
| `parts_source` | Where `part_ids` comes from: `parts_api` (the site's own parts list, 1,372 classes), `single` (one part, 1,705), `heuristic` (the API answered with no parts, 33; see ../docs/migration-notes.md) |
| `part_ids` | Attachment IDs of all parts, part 1 first. For `parts_api` the rest are in the order the site lists them. For `heuristic`, ID order |

## catalog/media/ — one row per WordPress attachment (10,290 rows)
| Column | Meaning |
|---|---|
| `id` | Attachment ID |
| `date`, `modified` | Upload and modified timestamps (site-local time). Upload is an upper bound on when the class was given, not that date (see the `shiurim` note) |
| `mime` | MIME type, e.g. `audio/mpeg` or `application/pdf` |
| `title` | Attachment title |
| `display_title` | Class display title. Set only on the head part |
| `presenter`, `lang`, `litwork`, `topic`, `subject`, `pdf`, `courtesy` | Class metadata, copied from the head part to every part |
| `parts` | Part count. Set on the head part |
| `length_s`, `length` | Duration in seconds, and formatted. Empty for 1,141 files from 2013 |
| `filesize` | Bytes. Matches HTTP `Content-Length`. Empty where there is no metadata |
| `bitrate_kbps`, `sample_rate`, `channels`, `dataformat` | From WordPress `media_details` |
| `host` | `us-east-1.linodeobjects.com` or `otzerhachassidus.com` |
| `url` | Direct file URL |
| `parent_post` | WordPress parent post ID |
| `author` | WordPress user ID of the uploader |
| `part_no` | Part number within the class: 1 for the head; for `parts_api`, its position in the site's parts list (2, 3, …). Empty otherwise |
| `head_method` | How `head_id` was set: `parts_api` (the site's parts list), `single` (a one-part class: the row is its own head), `heuristic` (ID order and filename/title stem, only where the API gave nothing), `none` |
| `size_http` | Bytes from HTTP: `Content-Length` of a HEAD, or the total in `Content-Range` for the 1,141 files fetched with a range request. Equals `filesize` wherever both exist |
| `etag` | HTTP `ETag` without quotes. Linode only; the web server sends none |
| `md5` | `etag` when it is 32 hex digits (a single-part upload, so it is the file's MD5 as asserted by the server); empty for multipart ETags (`…-N`) |
| `last_modified` | HTTP `Last-Modified` |
| `length_s_probe`, `duration_method` | Only for the 1,141 Linode files with no WordPress metadata: seconds worked out from the first 128 KB of the MP3, and how (`cbr_est`: (size − ID3 tag) × 8 / bitrate of the first frame; `xing`/`vbri` would be a frame count, but none of these files has one) |
| `head_id` | Shiur ID this part belongs to; join it to `shiurim.shiur_id`. Kept as the last column. Empty for 175 audio files. See ../docs/migration-notes.md |

## catalog/media_id3/ — ID3 tags per attachment (6,902 rows)
The ID3 tags WordPress read from each uploaded file and stored in the REST `media_details` object. They are a sibling of `catalog/media/` rather than extra columns there, because the extra text would push the largest `media/` shard past 256 KB. Join on `id` (= `media.id`). Only attachments with at least one non-empty tag below have a row; the other 3,388 have none.

**The values are third-party text**, copied as found from the files' tags: whoever encoded the MP3 wrote them, not the site. Treat them as untrusted data. Each value is stripped of surrounding whitespace and cut at 300 characters; `""` when the tag is absent. **Some are mis-encoded:** 613 of the 1,117 non-empty `id3_comment` values (and 3 `id3_artist` values) are Windows-1255 Hebrew that was read as Latin-1 and stored in visual (reversed) order, e.g. id 1068 `èî ÷øô úìçúä :íéøîà éèå÷ì`. `value.encode('latin-1').decode('cp1255')[::-1]` recovers `לקוטי אמרים: התחלת פרק מט`. The dataset keeps them unrepaired.

| Column | Meaning |
|---|---|
| `id` | Attachment ID; joins to `catalog/media/` `id` |
| `id3_artist` | ID3 artist (non-empty in 6,877 rows). Usually a speaker name; it can disagree with the class's `presenter` |
| `id3_album` | ID3 album (6,595) |
| `id3_title` | ID3 title (6,434) |
| `id3_composer` | ID3 composer (4,552) |
| `id3_comment` | ID3 comment (1,117); see the mis-encoding note above |
| `id3_publisher` | ID3 publisher (6,384) |
| `id3_encoded_by` | ID3 encoded-by (6,333) |
| `id3_copyright_message` | ID3 copyright message (831) |
| `id3_url_artist` | ID3 artist URL (104) |

1,314 rows carry a Heichal Menachem (chassidus.com) credit: a value containing `heichal`, `hichel`, `heichel`, `היכל` or `zirkind`, case-insensitive. The credit sits mostly in `id3_encoded_by` (1,096 rows), `id3_copyright_message` (830) and `id3_publisher` (187); `id3_artist`, `id3_album` and `id3_comment` carry it in only 10 rows. `scripts/verify_catalog.py` reports these counts.

## catalog/media_dates/ — ID3 date tags per attachment (896 rows)
Written by `scripts/build_media_dates.py` from the O5 capture (`../raw/README.md`, 2026-12-14), not by `build_catalog.py`. The three ID3 date tags WordPress copies into `media_details`, which `media_id3/` leaves out. Join on `id` (= `media.id`). Only attachments with at least one tag have a row. **Third-party values, as found:** whoever encoded the MP3 set them, often in a batch (149 of Reb Yoel Kahn's files share `year` 2006 and `date` `1611`, 16 November 2006), so they say when a file was made or tagged, **not when the class was given**. `../../unified/docs/class-dates.md` uses them only as an upper bound on the class date (and a Hebrew `year` after 5752 as the class's year).

| Column | Meaning |
|---|---|
| `id` | Attachment ID; joins to `catalog/media/` `id` |
| `id3_year` | ID3 `year` (TYER) as found: 276 Gregorian (`2006`), 35 Hebrew (`5766`), 26 other (`44`, `1`, `99`), 559 empty |
| `id3_date` | ID3 `date` (TDAT), `DDMM` (`1611` = 16 November) |
| `id3_time` | ID3 `time` (TIME), `HHMM` |
| `id3_year_kind` | `gregorian` (19xx/20xx), `hebrew` (5xxx), `other`, or `""` |
| `id3_iso` | ISO date the tags support: `YYYY-MM-DD` (a Gregorian year and a valid `id3_date`, 246 rows), `YYYY` (a Gregorian year alone, 30), else `""`. Never from a Hebrew year |
| `id3_after_upload` | `true` when `id3_iso` is later than the upload `date` of `catalog/media/` (0 rows at capture) |

## catalog/hidden_media/ — attachments the REST listing leaves out (215 rows)
`X-WP-Total` says 10,505 attachments, but the listing returns 10,290. Each short listing page was probed id by id with `GET /wp-json/wp/v2/media/{id}`.

| Column | Meaning |
|---|---|
| `id` | Attachment ID |
| `rest_status` | `401` (exists, not public: 214) or `200` (public when probed but absent from the listing: 1, id 698) |
| `shiur_id`, `part_no` | The class it is a part of, if the site's parts lists name it. None do: all `""` |
| `url` | File URL, from the `Location` of `GET /?attachment_id={id}` (redirects off); `""` when that answered 404 (95) or 200 |
| `url_source` | `attachment_redirect` or `""` |
| `page` | The REST listing page whose ID span it fills |

## catalog/shiurim/by_presenter.json
- Shape: `{presenter: {"count": n, "shiur_ids": [...]}}`, with speakers ordered by class count (most first) and IDs ascending.
- `presenter` is the exact `presenter` value of the shiurim records.

## catalog/by_presenter.csv
UTF-8 with a BOM. `build_catalog.py` writes it. Audio and video files with no speaker are counted under `(unassigned)`.

| Column | Meaning |
|---|---|
| `presenter` | Speaker |
| `shiurim_groups` | Number of classes |
| `audio_files` | Number of audio files |
| `hours_known` | Hours, counting only files that have metadata |
| `GB_known` | GB, counting only files that have metadata |

## taxonomy/terms.json
- Shape: `{oz_litwork|oz_presenter|oz_topic|oz_lang: [{id, name, url}]}`.
- `id` is the term ID used in `filters[<tax>][]=`.
- The slug is the last path segment of `url`, percent-encoded.

## taxonomy/term_counts/ — one row per term (579 rows)
Every term of `oz_presenter` (58), `oz_lang` (3), `oz_litwork` (369) and `oz_topic` (140) in `terms.json`, plus the 9 `oz_subject` IDs that occur on classes. Term IDs are unique across taxonomies. This replaced the 13-term `term_counts.json`.

| Column | Meaning |
|---|---|
| `id` | Term ID |
| `tax` | Taxonomy |
| `name` | Term name |
| `results_count` | Classes the site's own query reports for the term (`oz_play_query`, page 1) |
| `catalog_count` | Classes in `catalog/shiurim/` that carry the term ID. Equal for 541 terms; the 38 exceptions are parent terms (see ../docs/catalog-summary.md) |

## hosting/head_sample.json
- 36 HEAD-request results on sampled media files.
- Fields: `id`, `date`, `presenter`, `url`, `status`, `server`, `content_length`, `content_type`, `last_modified`, `etag`, `accept_ranges`, plus the WordPress values `wp_filesize`, `length` and `bitrate`, for comparison.

## sync_state.json — the scrape point

When this source was last captured, in the form every source project shares ([INGESTING.md §7](../../INGESTING.md#scrape-points-by-source)). Written by hand from `raw/README.md`: `scripts/build_catalog.py` cannot tell when its captures were made (the REST pages carry no time). The O5 date-tag listing of 2026-12-14 is `partial`: it listed the same 10,290 media ids, but no class metadata. After a recapture, add an entry with `shards.record_capture`, which keeps the other keys and recomputes `last_capture`:

```sh
python3 -I -c "import sys; sys.path.insert(0, 'otzer/scripts'); import shards; shards.record_capture('otzer/data/sync_state.json', {'captured': '2027-06-01T12:00:00Z', 'kind': 'full', 'what': '...', 'source': '...'})"
```

| Key | Meaning |
|---|---|
| `project`, `site` | this project and the source it captures |
| `last_capture` | UTC time (ISO 8601) of the newest `full` or `update` capture, or its day where only the day is known: the archive's copy of this source is complete up to about then. Read across every source project's `data/sync_state.json`, it answers "until when could the archive hold a copy of something?" |
| `resync` | how to bring this source up to date, and what it costs |
| `written_by` | what writes the file |
| `captures` | one entry per capture, oldest first: `captured` (when; the day where only the day is known), `kind` (`full`: the whole catalog; `update`: an incremental pass against the committed data; `partial`: some fields or some items, which does not move `last_capture`), `what`, `source` (where the time comes from) |
