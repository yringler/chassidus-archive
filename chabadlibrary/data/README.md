# data/

Metadata from chabadlibrary.org/books (ספריית ליובאוויטש), captured 2026-12-11 and built by `scripts/build.py` from the captures described in [`../raw/README.md`](../raw/README.md). No text is committed beyond six opening words per maamar.

```
data/nodes/manifest.json     every node of the captured trees (3,292 rows, 17 shards), key cl_id
data/openings/manifest.json  the first words of each maamar whose first page was captured (813 rows, 5 shards), key cl_id
data/sync_state.json         the scrape point: when the tree and the pages were captured, and how to resync
```

- **Shards** are JSONL as in `otzer/data/README.md`: one record per line, UTF-8 without BOM, LF, `json.dumps(r, ensure_ascii=False, separators=(',',':'))`, every key in the column order below, sorted by the key, 200 rows per shard, file name `ids-<min>-<max>.jsonl`. Written and verified with `otzer/scripts/shards.py` (`python3 otzer/scripts/shards.py verify chabadlibrary/data/nodes chabadlibrary/data/openings`). The manifests have no timestamps; a rebuild from the same `raw/` gives identical bytes.
- Credit and link back to the library when you show any of this (see the copyright note in `../raw/README.md`).

## Source facts and derived fields

Most columns copy a field of the API answer or a position in the tree. Four are derived, each with a method column and a rule in `scripts/rules.py`, tested in `scripts/test_build.py`, and described with counts in [`../docs/capture.md`](../docs/capture.md):

| Field | Method value | Derived from | Rule |
|---|---|---|---|
| `heading`, `left_heading`, `page_last` | `heading_method` = `strip_markup` | the node's `heading` (`left.heading`) | HTML tags, `[ftnref…]`/`[ftn…]`/`[cup]` markers and `*` removed, entities decoded, whitespace collapsed. The words themselves are unchanged (niqqud kept) |
| `page_last` | `page_last_method` = `next_sibling_left` | the next sibling's `left.heading` | see below |
| `genre` | `genre_method` = `cl_id_block` or `cl_heading_type_word` | Toras Menachem entry ids and headings | `rules.classify_tm_volume` |
| `opening_he` | `opening_method` = `cl_first_page_words` | the text of the entry's first page | `rules.opening_words` |

## nodes/

One row per node: the root's 11 shelves and 73 books, and every child listed in a captured `children` answer (parts, volumes, years, entries). Entries are listed by their parent and were not fetched themselves.

| Column | Type | Meaning |
|---|---|---|
| `cl_id` | int | The node id (key). `https://chabadlibrary.org/books/<cl_id>` is its page. Ids are 9–11 digits; see `id_block` |
| `book_id` | int or null | The book (depth 1) the node belongs to; null for a shelf |
| `parent_id` | int or null | The parent node; null for a shelf |
| `depth` | int | 0 shelf, 1 book, 2 its children (part, volume, year), 3 … |
| `ord` | int | 1-based position among its siblings in the order the site lists them. For an entry this is its order in the part or volume (Ayin-Beis: delivery order) |
| `heading` | string | The node's heading with markup stripped (`heading_method`). Entries in Ayin-Beis, Melukat, Toras Menachem and the Rayatz 5692–5693 volume are headed by their date or occasion line (`בס"ד. יום ב' דראש-השנה ה'תשכ"ג`); Rayatz 5689 entries by their opening; volumes by their name (`– א – שנת ה'שי"ת`) |
| `heading_method` | string | Always `strip_markup` |
| `node_type` | string | `shelf` (depth 0), `book` (depth 1), `section` (a node below a book whose children were captured: part, volume, year), `entry` (listed, not fetched: maamar, sicha, chapter …). Structural only |
| `children` | int or null | The number of children of a captured node; null for nodes that were not fetched (entries, and books outside the capture) |
| `left_id` | int or null | The id of `left`, the entry's first leaf (its first page; for Kuntres Umaayan its first chapter). Null when the site gives none (volumes, Rayatz entries) |
| `left_heading` | string | `left.heading` stripped: the **first page** label (`א`, `טו`, `3`, `44א`), or `""` |
| `page_last` | string | The first page of the next entry in the same parent (its `left_heading`), or `""` for the last entry and where there is no `left`. The entry ends on that page or the page before it; the site has no last-page field |
| `page_last_method` | string | `next_sibling_left` when `page_last` is set, else `""` |
| `id_block` | int or null | Digits 3–6 of a 10-digit id (`1402660002` → 266). Null for 9-digit shelf ids and the 11-digit `112000xxxxx` ids |
| `genre` | string | Toras Menachem entries only: `maamar`, `sicha`, `reshimas_devarim` (ר"ד), `bracha`, `telegram` (נוסח המברק/הברכה), `letter` (מכתב), `front_matter` (title page, indexes), `other` (הוספה, הערות, a numbered section `ד. …` of a talk …); `""` elsewhere |
| `genre_method` | string | `cl_id_block`: in volumes 31–50, whose entries fall into two id blocks, the block in which most headings are bare date lines is the maamar block; an entry in it with a bare date line is `maamar`, every other entry takes the kind its heading names (`sicha` when it names none). `cl_heading_type_word`: in the other volumes, an entry whose heading is a bare date line is `maamar`, the others take the kind their heading names. `""` outside Toras Menachem |
| `url` | string | `https://chabadlibrary.org/books/<cl_id>` |
| `source_url` | string | The API URL whose answer listed this row (`…/api/main?path=<parent>`; the root for shelves and books) |
| `fetched` | string | When that answer was fetched (UTC, ISO 8601) |

## openings/

One row per entry whose first page was captured: all 141 Ayin-Beis entries, all 214 Melukat entries (C3) and the Toras Menachem maamarim of the years listed in `../raw/README.md` (C2 and C2b: 5713–5716, 5718, 5724–5726, 5729, 5731, 5732).

| Column | Type | Meaning |
|---|---|---|
| `cl_id` | int | The entry (key); its row in `nodes/` has the heading, order and pages |
| `book_id` | int | 3600000000 Ayin-Beis, 1500000000 Melukat or 1400000000 Toras Menachem |
| `page_id` | int | The first page's id (`left_id` of the entry) |
| `page_heading` | string | The first page's label (`left_heading`) |
| `opening_he` | string | The first **six** words of the maamar, markup stripped, or `""` when the rule finds none. Never more than six words |
| `opening_method` | string | `cl_first_page_words` when `opening_he` is set, else `""` |
| `source_url` | string | `…/api/main?path=<page_id>` |
| `fetched` | string | When the page was fetched (UTC) |

**The rule** (`rules.opening_words`): on the first page, take the text after the entry's date heading (the first `</h1>`–`</h3>`; the whole page if it has none), drop `<h4 class="page-number">` headings (and, first, the mso conditional comments and digit-only `<h2>` page numbers of the Word-exported volumes 51–73), and split it into lines (CR/LF, `<p>`, `<br>`). Skip empty lines, a parenthesised note on its own line (`(הנחה בלתי מוגה)`), a note between dashes (`– לפני התפלה, בחדרו הק' –`) and a line of bold text only (a second heading line). The next line must start the maamar with its first word marked: a `[cup]` drop cap, or (newer Toras Menachem pages) that word alone in its own `<p>`, the maamar going on in the next one. Strip markup (including `<sup>` footnote numbers) and keep the first six words. Anything else gives `""`: a later `[cup]` opens a chapter (`ה) [cup]והדוגמא[/cup]`), and a talk that is not a maamar (a condolence visit, a blessing) starts with plain text. Counts and failures: `../docs/capture.md`.

### Recipes

Run from `chabadlibrary/`.

```sh
grep -rh '^{"cl_id":1402660002,' data/nodes/ data/openings/
```

```python
import sys
sys.path.insert(0, '../otzer/scripts'); import shards
nodes = {r['cl_id']: r for r in shards.read_shards('data/nodes')}
# Ayin-Beis in order, with occasion, first page and opening
ops = {r['cl_id']: r['opening_he'] for r in shards.read_shards('data/openings')}
parts = sorted((r for r in nodes.values() if r['parent_id'] == 3600000000), key=lambda r: r['ord'])
for p in parts:
    for e in sorted((r for r in nodes.values() if r['parent_id'] == p['cl_id']), key=lambda r: r['ord']):
        print(p['ord'], e['ord'], e['heading'], e['left_heading'], ops.get(e['cl_id'], ''))
```

## sync_state.json

When this source was last captured, in the form every source project shares ([INGESTING.md §7](../../INGESTING.md#scrape-points-by-source)). `scripts/build.py` writes it from the newest `fetched` of `nodes/` (the trees, `full`) and of `openings/` (the first pages, `partial`).

| Key | Meaning |
|---|---|
| `project`, `site` | this project and the source it captures |
| `last_capture` | UTC time (ISO 8601) of the newest `full` or `update` capture, or its day where only the day is known: the archive's copy of this source is complete up to about then. Read across every source project's `data/sync_state.json`, it answers "until when could the archive hold a copy of something?" |
| `resync` | how to bring this source up to date, and what it costs |
| `written_by` | what writes the file |
| `captures` | one entry per capture, oldest first: `captured` (when; the day where only the day is known), `kind` (`full`: the whole catalog; `update`: an incremental pass against the committed data; `partial`: some fields or some items, which does not move `last_capture`), `what`, `source` (where the time comes from) |
