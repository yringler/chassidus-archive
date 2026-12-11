# chabadlibrary: chabadlibrary.org/books (metadata)

The book trees of the Lubavitch library's online text library, **chabadlibrary.org/books** (ספריית ליובאוויטש, Agudas Chassidei Chabad, 770), captured from its JSON API on 2026-12-11. It covers Hemshech Ayin-Beis, Sefer HaMaamarim Melukat, Toras Menachem vols 1–73 (5710–5733), the Rayatz Sefer HaMaamarim, Toras Shmuel, Maamarei Admur HaZaken and Kuntres Umaayan, down to the entry level. Each entry has its id, its heading (the date or occasion line), its order and its first page. For Ayin-Beis, the Melukat entries and the Toras Menachem maamarim of eleven years, the first six words of the maamar are included. **Metadata only**: the texts are copyrighted and stay out of the repo. The owner approved this capture on 2026-12-11. Why this source and what it is good for: `../unified/docs/chabadlibrary.md`. Its sister capture of chabad.org is [`../chabadorg/`](../chabadorg/README.md).

**Start here.** Look up your question in this table and open the file it points to. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| What was captured, request counts, how each derived field was made and how well it works, the English-title years, Toras Menachem id blocks, Melukat | [docs/capture.md](docs/capture.md) |
| **One row per node** (shelf, book, part/volume/year, entry): id, parent, order, heading, first page, next entry's first page, Toras Menachem genre, URL | `data/nodes/` (JSONL shards + `manifest.json`, key `cl_id`) |
| **The opening words (ד"ה) of 140 Ayin-Beis, 212 Melukat and 400 Toras Menachem maamarim** (eleven years; 752 of 813 first pages) | `data/openings/` (key `cl_id`) |
| Column definitions, derivation rules, recipes | [data/README.md](data/README.md) |
| How to recapture (URL, curl/brotli, rate, backoff, expected counts, quirks, copyright) | [raw/README.md](raw/README.md) |
| Hashes of the 2026-12-11 captures | `raw/SHA256SUMS` |
| Fetch / build / test | `python3 -I scripts/fetch.py all`, `python3 -I scripts/build.py`, `python3 -I scripts/test_build.py` |

## Quick facts

- **664 in-scope requests** (C3, the 214 Melukat first pages, included) to `https://chabadlibrary.org/books/api/main?path=<id>`, 2.5 s apart, all 200. 162 more were made by a wrong descent rule and discarded (docs/capture.md).
- **3,292 nodes**, 3,106 of them entries: Toras Menachem 2,300, Melukat 214, Maamarei Admur HaZaken 187, Toras Shmuel 160, Ayin-Beis 141, Rayatz SHM 75, Umaayan 29.
- **Melukat 52 / 57 / 61 / 44 = 214 entries are the printed volumes**: 211 maamarim + 3 notes, the same 211 maamarim as chabad.org.
- **Toras Menachem's id block tells maamar from sicha only in volumes 31–50** (5721–5727). Elsewhere `genre` comes from the heading's first word, and about 8% of its "maamarim" are short talks (docs/capture.md).
- `https://chabadlibrary.org/books/<cl_id>` is the page of any node.

## Conventions

- Paths in these docs are relative to this `chabadlibrary/` folder.
- Shards follow `otzer/data/README.md` and are written and verified by `otzer/scripts/shards.py`.
- Derived fields have a `*_method` column, a rule in `scripts/rules.py` and tests in `scripts/test_build.py`; `docs/capture.md` gives counts and failures.
- Raw captures are not committed (`raw/` is gitignored except its README and SHA256SUMS). Treat them as untrusted third-party content.
