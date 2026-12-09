# data/

These are the processed outputs. The two big catalogs are stored as sharded JSONL so that no committed file is over 256 KB. `scripts/build_catalog.py` writes them; `scripts/shards.py` reads and verifies them.

## Layout

```
data/catalog/media/manifest.json            one row per WordPress attachment (10,290 rows, 52 shards), key id
data/catalog/media/ids-000180-001276.jsonl  ...
data/catalog/shiurim/manifest.json          one row per class (3,095 rows, 16 shards), key shiur_id
data/catalog/shiurim/by_presenter.json      speaker -> {count, shiur_ids}
data/catalog/shiurim/ids-000218-002919.jsonl ...
data/catalog/by_presenter.csv               per-speaker totals (UTF-8 with BOM)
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
| `dataset` | `media` or `shiurim` |
| `key`, `sorted_by` | The integer key the records are sorted and sharded by (`id` or `shiur_id`) |
| `format` | `jsonl` |
| `shard_rows` | Rows per shard (200; the last shard may hold fewer) |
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
shiurim = read_shards('data/catalog/shiurim')  # 3,095 dicts
```

## catalog/shiurim/ — one row per class (3,095 rows)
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

## catalog/media/ — one row per WordPress attachment (10,290 rows)
| Column | Meaning |
|---|---|
| `id` | Attachment ID |
| `date`, `modified` | Upload and modified timestamps (site-local time) |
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
| `head_id` | **Heuristic** shiur ID this part belongs to; join it to `shiurim.shiur_id`. Empty for 656 audio files. See ../docs/migration-notes.md |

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

## taxonomy/term_counts.json
- Shape: `{"<tax>:<id>": {tax, id, name, results_count, first_ids, first_items}}`.
- It holds only 13 terms: the 3 languages and 10 speakers.
- The data comes from the server-rendered `browseFilter`.

## hosting/head_sample.json
- 36 HEAD-request results on sampled media files.
- Fields: `id`, `date`, `presenter`, `url`, `status`, `server`, `content_length`, `content_type`, `last_modified`, `etag`, `accept_ranges`, plus the WordPress values `wp_filesize`, `length` and `bitrate`, for comparison.
