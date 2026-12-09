# data/

These are the processed outputs. Each JSON file holds the same rows as the CSV of the same name. The CSVs are UTF-8 with a BOM.

## catalog/shiurim.csv / .json — one row per class (3,095 rows)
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

## catalog/media.csv / .json — one row per WordPress attachment (10,290 rows)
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

## catalog/by_presenter.csv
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
