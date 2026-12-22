# data/

Metadata from the chabad.org Torah Texts API, captured 2026-12-11 and built by `scripts/build.py` from the captures described in [`../raw/README.md`](../raw/README.md). No text is committed. Every column is either a field of the API answer, a position in the tree, or a URL built from an id: nothing here is derived from text, so there are no `*_method` columns.

```
data/books.csv          the 66 books of the library index (UTF-8 with BOM, CRLF)
data/nodes/manifest.json  every table-of-contents node of 11 books (6,134 rows, 31 shards), key aid
data/nodes/ids-005742-005975.jsonl ...
data/sync_state.json    the scrape point: when the source was captured, and how to resync
```

- **Shards** are JSONL as in `otzer/data/README.md`: one record per line, UTF-8 without BOM, LF, `json.dumps(r, ensure_ascii=False, separators=(',',':'))`, every key in the column order below, sorted by `aid`, 200 rows per shard, file name `ids-<min>-<max>.jsonl`. Written and verified with `otzer/scripts/shards.py` (`python3 otzer/scripts/shards.py verify chabadorg/data/nodes`). The manifest has no timestamps; a rebuild from the same `raw/` gives identical bytes.
- Credit and link back to chabad.org when you show any of this (see the copyright note in `../raw/README.md`).

## books.csv

One row per book in `GET /books`, sorted by `book_aid`.

| Column | Meaning |
|---|---|
| `book_aid` | The book's chabad.org article id |
| `name` | English name as listed (`name`) |
| `tag` | The listing's tag as served: `HEBREW` (21), `Hebrew` (13), `Featured` (5), `New!` (1), `Yiddish` (1), or empty (25) |
| `category_aids` | The ids of the categories it is listed in, `;`-separated, ascending. 5477786 Classic Texts, 7628105 Midrash & Aggadah, 5477789 Jewish Law, 5477787 Chassidic Texts, 5477788 The Rebbe |
| `book_url` | `https://www.chabad.org` + the listing's `book-url` |
| `volumes` | The listing's `volumes` (usually the number of top-level children; Hayom Yom says 1 and has 16) |
| `captured` | Date of the `/books` capture (UTC) |

## nodes/

One row per node of the `book-navigation` tree of these 11 books: Sefer Hamaamarim Melukat (3139962), Toras Menachem – Hisvaaduyos (2988329), Torah Ohr (5899302), Likkutei Torah (5899303), Likkutei Sichot (6484400), Hayom Yom (5742), Derech Mitzvosecha (5878334), Tanya Hashalem (3819651), Lessons in Sefer HaMaamarim (3797971), its Festivals (6969418) and Wedding Discourses (531523) series. The book itself is a row (`depth` 0). No `aid` occurs in two books.

| Column | Type | Meaning |
|---|---|---|
| `aid` | int | The node's article id (key). `https://www.chabad.org/<aid>` is its public page |
| `book_aid` | int | The book it belongs to |
| `parent_aid` | int or null | The parent node's `aid`; null for the book (the API's book `parent-id` is a category, see `books.csv`) |
| `depth` | int | 0 the book, 1 its top-level children (months, years, volumes, parshiyos …), 2 their children |
| `ord` | int | 1-based position among its siblings, in the order the API lists them (0 for the book). Ids are not in book order; use this |
| `path_ord` | string | The `ord`s from the book down, dot-joined (`"3.12"` = 12th child of the 3rd top-level node); `""` for the book. Sorting a book's rows by `path_ord` split on `.` as integers gives book order |
| `is_leaf` | bool | True when the node has no children (a maamar, sicha, day, chapter …) |
| `title_he` | string | `hebrew-title`, as served (Melukat leaves: `מאמר <opening words> <year>`; Toras Menachem leaves: the occasion, e.g. `משיחת ש"פ יתרו, מבה"ח אדר, ה'שי"ת`). Derech Mitzvosecha and Tanya Hashalem put an English name here at the book level |
| `title2_he` | string | `hebrew-title-2` (often the same; for Melukat the book is `ספר המאמרים מלוקט`) |
| `subtitle_he` | string | `hebrew-subtitle`, or `""` (Melukat: where it was first printed, `קונטרס ראש השנה – תנש"א`; Toras Menachem: `בלתי מוגה` 1,081, `הנחה בלתי מוגה` 608, `רשימה פרטית בלתי מוגה` 81 …, empty 1,243; Likkutei Sichos: the volume) |
| `title_en` | string | `native-title` (English), or `""`. Present only in the English-language books: Hayom Yom and the three Lessons in Sefer HaMaamarim books (595 rows) |
| `subtitle_en` | string | `native-subtitle`, or `""` (Lessons: the date, `10 Shevat 5711`) |
| `url` | string | `https://www.chabad.org/<aid>` |
| `source_url` | string | The API URL whose answer gave this row (`…/book-navigation/<book_aid>`) |
| `fetched` | string | When that answer was fetched (UTC, ISO 8601) |

Rows per book: Toras Menachem 3,373 (3,335 leaves), Likkutei Sichot 1,302 (1,262), Hayom Yom 400 (385), Likkutei Torah 313 (274), Melukat 231 (218), Torah Ohr 186 (154), Lessons – Festivals 129 (116), Derech Mitzvosecha 76 (75), Lessons 61 (55), Tanya Hashalem 58 (57), Lessons – Wedding 5 (4).

### Recipes

Run from `chabadorg/`.

```sh
# One node by aid
grep -rh '^{"aid":3140357,' data/nodes/
```

```python
import json, sys
sys.path.insert(0, '../otzer/scripts'); import shards
rows = shards.read_shards('data/nodes')
# Melukat in book order: month -> maamar
mel = sorted((r for r in rows if r['book_aid'] == 3139962 and r['depth'] > 0),
             key=lambda r: [int(x) for x in r['path_ord'].split('.')])
```

## sync_state.json

When this source was last captured, in the form every source project shares ([INGESTING.md §7](../../INGESTING.md#scrape-points-by-source)). `scripts/build.py` writes it from the newest `fetched` of `nodes/`.

| Key | Meaning |
|---|---|
| `project`, `site` | this project and the source it captures |
| `last_capture` | UTC time (ISO 8601) of the newest `full` or `update` capture, or its day where only the day is known: the archive's copy of this source is complete up to about then. Read across every source project's `data/sync_state.json`, it answers "until when could the archive hold a copy of something?" |
| `resync` | how to bring this source up to date, and what it costs |
| `written_by` | what writes the file |
| `captures` | one entry per capture, oldest first: `captured` (when; the day where only the day is known), `kind` (`full`: the whole catalog; `update`: an incremental pass against the committed data; `partial`: some fields or some items, which does not move `last_capture`), `what`, `source` (where the time comes from) |
