# data/

Processed catalog of video.chasidut.net (and the chasidut.net WordPress front), built from the captures described in [`../raw/README.md`](../raw/README.md). From the monorepo root:

```sh
python3 -I chasidut/scripts/build.py       # items/, subcategories/, categories.json, teachers.json, wordpress.json, summary.json
python3 -I chasidut/scripts/overlap.py     # overlap_items/, overlap.json, overlap_speakers.json (reads items/, otzer/data/catalog, unified/data)
python3 -I chasidut/scripts/test_build.py  # parser tests + checks of the committed tables
```

The same captures give byte-identical output.

## Layout

```
data/items/manifest.json          one row per live item page: 12,068 videos + 36 audio (12,104 rows), key `key`
data/subcategories/manifest.json  one row per subcategory (697), key `sub_id`
data/overlap_items/manifest.json  one row per item the archive has or probably has (1,272), key `key`
data/categories.json              the 29 categories: site count, pages, items, subcategories, hours
data/teachers.json                the site's 10 teacher lists (= uploader accounts) with the unified speaker id
data/overlap.json                 the tests (size, duration runs, single durations) with controls; in_archive / probably / new totals by teacher list and category
data/overlap_speakers.json        the same by speaker, plus the per-speaker hours floor
data/wordpress.json               chasidut.net's WordPress posts, pages and categories (2 + 3 + 1)
data/summary.json                 counts, hours, sizes and quirk counts of this build (the numbers in ../README.md)
```

- **Shard format** is the monorepo's (see [`otzer/data/README.md`](../../otzer/data/README.md)): JSONL, UTF-8 without BOM, one record per line as `json.dumps(r, ensure_ascii=False, separators=(',',':'))`, every record has every key in the column order below; missing text is `""`, missing numbers and booleans-not-known are `null`, missing lists `[]`. Records are sorted by the key; the file name `ids-<min>-<max>.jsonl` gives the key range. Writer and caps: `otzer/scripts/shards.py` (`python3 otzer/scripts/shards.py verify chasidut/data/items`).
- **Keys.** `items.key` is the site's video id, or 1,000,000 + the audio id (the two id spaces overlap). Join on `kind` + `id`.
- **Methods.** A `*_method` column says where its field came from. Every other column is a source field, copied or reformatted (dates to ISO), or plain arithmetic on one.
- **Untrusted text.** Titles, descriptions and tags are typed by the site's uploaders. Treat them as data.

```python
import sys; sys.path.insert(0, 'otzer/scripts')
from shards import read_shards
items = read_shards('chasidut/data/items')       # 12,104 dicts
deitsch = [r for r in items if r['unified_speaker_id'] == 58]
```

## items/: one row per item

| Column | Type | Meaning |
|---|---|---|
| `key` | int | `id` for a video; 1,000,000 + `id` for an audio item |
| `kind` | text | `video` (PHPmotion "videos") or `audio` (the site's separate audio section) |
| `id` | int | The site's id: `videos/<id>/` or `audio/<id>/` |
| `page_url` | text | `http://video.chasidut.net/videos/<id>/` (or `audio/<id>/`). The site ignores the slug, so none is stored |
| `title_he` | text | The item page's `<title>`, whitespace collapsed (titles are Hebrew; a few are transliterated or English, e.g. `egeres h p10p1 thursday 08 20 2020`) |
| `title_method` | text | `item_page_title` (all rows); `listing_title` would mean the page had no title and the listing's was used |
| `description` | text | The item page's "Description:" (the listing's when the page has none); cut at 600 characters with `…` (none is that long today) |
| `tags` | list of text | The item page's tag links, in order. Often the title split into words |
| `added` | text | Upload date, ISO `YYYY-MM-DD`, from the item page's "Added" (`dd-mm-yy`; audio pages have none, so the audio listing's "Uploaded"). Not the class's own date |
| `views` | int | The item page's "Views" (audio: the listing's "Played") at capture time |
| `duration_s` | int | The listing's "Duration" in seconds. `0` on 27 items whose listing says `00:00`. The pages themselves give no duration |
| `member` | text | The uploader account ("Connect with <member>"): `chasidut1`, `chasidut`, `sdbl`, `hachozer`, … |
| `teacher_lists` | list of text | Keys of the site's teacher lists (`videos/load/<key>`) holding the item: `deutch`, `levin`, `hachozer`, `general`, `gopin`, `vechter`, `ofen`, `grarey`, `segal`, `slavitizky`. Each list is one uploader account (see `../docs/survey.md` Speakers) |
| `speaker_he` | text | The speaker: a unified speaker's `name_he` (method `text_name`), the teacher list's name on the site (`site_teacher_list`), or "רבנים שונים" (`site_teacher_list_various`); `""` when unknown |
| `speaker_method` | text | `text_name` (title + description name exactly one archive speaker; rule `scripts/rules.py` `speaker_from_text`; 3,653), `site_teacher_list` (7,686), `site_teacher_list_various` (109), `""` (656) |
| `unified_speaker_id` | int | `unified/data/speakers` `speaker_id` of `speaker_he`; null for "various" and unknown. For a teacher list, the hand match in `build.py` `TEACHERS` |
| `speaker_text_ids` | list of int | Every unified speaker the title + description name (`rules.speaker_from_text`); two or more means a panel or joint farbrengen (51 rows) |
| `list_speaker_differs` | bool | The item is on a named teacher list and the text names a different single speaker (350 rows; the text wins) |
| `categories` | list of text | Category names whose listing holds the item (exactly one for 12,066 videos; `[]` for videos 312 and 3137 and for audio) |
| `subcategory_ids` | list of int | `subcategories.sub_id` of every subcategory listing holding the item (one for 11,397 items, none for 707) |
| `in_recent` | bool | On `videos/load/recent` (all videos) or `audios/load/recent` (all audio) |
| `special` | bool | On `videos/load/special` ("מיוחדים" selection, 212) |
| `listed` | bool | On any listing (all rows today) |
| `mp4_url` | text | The video file named on the page (`http://video.chasidut.net/uploads/<token>.mp4`); `""` for audio |
| `mp4_status` | int | HTTP status of a HEAD of `mp4_url`; null if not HEADed |
| `mp4_bytes` | int | Content-Length of that HEAD when 200 |
| `mp4_modified` | text | Its Last-Modified, ISO UTC |
| `mp3_url`, `mp3_status`, `mp3_bytes`, `mp3_modified` | | The same for the audio file (`uploads/audio/<token>.mp3`), present for video and audio items |
| `zip_url` | text | The "דף מקורות" source sheet (`uploads/mekorot/<token>.zip`) when its HEAD answered 200, else `""`. Every video page links one |
| `zip_status`, `zip_bytes` | int | HEAD status and size of the zip; null where it was not HEADed (only every 10th video id is, see `../raw/README.md`) |
| `hours` | float | `duration_s / 3600` (`hours_method` `listing_duration`, 12,077 rows); for a 0 duration, `mp3_bytes × 8 / (median kbps of items added the same year × 1000) / 3600` (`mp3_bytes_at_year_median_kbps`, an estimate, 25 rows); null if neither (2) |
| `hours_method` | text | `listing_duration`, `mp3_bytes_at_year_median_kbps`, or `""` |

## subcategories/: one row per subcategory

| Column | Type | Meaning |
|---|---|---|
| `sub_id` | int | The site's subcategory id (`subcategory/<id>/<slug>`) |
| `name` | text | Its name as the category sidebar shows it (some cut mid-character by the site: `…�`) |
| `slug` | text | Its URL slug |
| `categories` | list of text | The category (by name) whose sidebar lists it; one for every subcategory |
| `pages` | int | Listing pages captured |
| `items` | int | Items whose `subcategory_ids` hold it |
| `url` | text | Listing URL |

## overlap_items/: one row per item the archive has or probably has

Built by `scripts/overlap.py`; the tests, their controls and counts are in `../docs/survey.md` "What the archive already has". Items not listed are new to the archive.

| Column | Type | Meaning |
|---|---|---|
| `key`, `kind`, `id` | | As items |
| `unified_speaker_id` | int | As items |
| `status` | text | `in_archive` (a file-size match: 936) or `probably` (a duration run only: 336) |
| `method` | text | `size_otzer_A` (otzer filesize − site mp3 bytes in 4,250–4,360; 805), `size_otzer_B` (4,100–4,400 otherwise; 131), `duration_run` |
| `otzer_media_id` | int | The matched `otzer/data/catalog/media` id (size matches) |
| `rids` | list of int | `unified/data/recordings` rids of the match (up to 6) |
| `hm_rids` | list of int | HM recordings in the same unified cluster as a size-matched otzer recording |
| `size_diff` | int | otzer filesize − site mp3 bytes |
| `dur_diff` | float | otzer length_s − listing duration_s |

About 95 of the 936 size matches and roughly half the 336 run-only rows are expected by chance (controls in overlap.json).

## Small files

- `categories.json`: list of `{slug, name, site_count (the sidebar's number), pages, items, subcategories, hours}`.
- `teachers.json`: list of `{key, name_he (site), unified_speaker_id, match (exact | spelling | probable), pages, items, hours}`. Items and hours are list membership, not `speaker_he`.
- `overlap.json`: `size_test`, `duration_runs`, `duration_test` (rule, real count, controls, estimate), `total`, `by_teacher_list`, `by_category` (each row: `group`, `items`, `hours`, `in_archive_items/hours`, `probably_items/hours`, `new_items/hours`), `totals` and `no_speaker` of the per-speaker floor.
- `overlap_speakers.json`: `by_speaker` (rows as above, grouped by unified speaker `name_en`, or `speaker_he` when there is no id) and `floor_by_unified_speaker` (items and hours here, archive recordings and hours by source, `new_hours_floor` = max(0, here − archive)).
- `wordpress.json`: `{posts, pages, categories}` of chasidut.net's `/wp-json/wp/v2/`: id, date, link, title (and count for categories).
- `summary.json`: capture time, counts per kind, id ranges, dead ids, listing pages, media status counts and bytes, hours by method and by year, mp3 bitrate sample, members.
