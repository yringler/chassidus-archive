# chabadorg: chabad.org Torah Texts (metadata)

The table of contents of 11 Chassidus books on **chabad.org Torah Texts** (`https://www.chabad.org/torah-texts/`), captured from its JSON API on 2026-12-11: every volume, month, parsha, maamar, sicha and day with its stable chabad.org article id, Hebrew (and where there is one, English) title, position in the book and public URL. **Metadata only**: the texts are copyrighted and stay out of the repo. The owner approved this capture on 2026-12-11. Why this source and what it is good for: `../unified/docs/chabad-org-texts.md`. Its sister capture of chabadlibrary.org is [`../chabadlibrary/`](../chabadlibrary/README.md).

**Start here.** Look up your question in this table and open the file it points to. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| What was captured, the counts, and where chabad.org and chabadlibrary.org disagree (Melukat volumes, date lines) | [docs/capture.md](docs/capture.md) |
| **One row per table-of-contents node** (book, month/year/volume/parsha, maamar/sicha/day): `aid`, book, parent, order, titles, URL | `data/nodes/` (JSONL shards + `manifest.json`, key `aid`) |
| The 66 books of the library index, with categories and URLs | `data/books.csv` (UTF-8 with BOM) |
| Column definitions and recipes | [data/README.md](data/README.md) |
| How to recapture (URLs, rate, backoff, expected counts, quirks, copyright) | [raw/README.md](raw/README.md) |
| Hashes of the 2026-12-11 captures, for comparing a recapture | `raw/SHA256SUMS` |
| Fetch / build / test | `python3 -I scripts/fetch.py`, `python3 -I scripts/build.py`, `python3 -I scripts/test_build.py` |

## Quick facts

- **18 requests** to `https://www.chabad.org/api/v2/chabadorg/torahtexts/` (the only `/api/` path robots.txt allows), 5.5 s apart, all 200.
- **6,134 nodes** in 11 books, 5,977 of them leaves: Toras Menachem 3,335 entries, Likkutei Sichot 1,262 sichos, Hayom Yom 385 days, Likkutei Torah 274, Melukat 218 (211 maamarim), Torah Ohr 154, the Lessons in Sefer HaMaamarim series 175, Derech Mitzvosecha 75, Tanya Hashalem 57.
- `https://www.chabad.org/<aid>` is the public page of any node.
- **Melukat's months do not map cleanly onto the printed volumes**: five Mishpatim/Shekalim maamarim filed under שבט are in printed volume 3. Use chabadlibrary's `חלק` for the volume (see docs/capture.md).

## Conventions

- Paths in these docs are relative to this `chabadorg/` folder.
- Shards follow `otzer/data/README.md` and are written and verified by `otzer/scripts/shards.py`; the HTTP client is `otzer/scripts/netguard.py`.
- Every column is a source field, a tree position or a URL built from an id; nothing is derived from text.
- Raw captures are not committed (`raw/` is gitignored except its README and SHA256SUMS). Treat them as untrusted third-party content.
