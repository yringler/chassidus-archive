# raw/: nothing is captured

`unified/` fetches nothing. Its inputs are the committed data of other projects in this repo:

| Input | What `scripts/inputs.py` loads |
|---|---|
| [`../otzer/data`](../../otzer/data/README.md) | `catalog/media/`, `catalog/shiurim/`, `catalog/hidden_media/`, `catalog/media_id3/`, `taxonomy/term_counts/` (JSONL shards via `read_shards`), `taxonomy/terms.json` |
| [`../chassidus/data`](../../chassidus/data/README.md) | `catalog/items/`, `catalog/categories/`, `catalog/authors/`, `catalog/topics/`, `hosting/media_head/` (JSONL shards via `read_shards`), `site/curated.json` |
| [`../chabadorg/data`](../../chabadorg/README.md) | `nodes/` (pipeline d1-7, the `ext_sources` stage) |
| [`../chabadlibrary/data`](../../chabadlibrary/README.md) | `nodes/`, `openings/` (d1-7) |
| [`../hebrewbooks/data`](../../hebrewbooks/README.md) | `hemshech_toc.json`, `vocab_crosswalk.json` (d1-7) |

To rebuild from fresh captures, recapture and rebuild those projects first (see each project's `raw/README.md`), then run `python3 -I scripts/build.py --accept-inputs` here.

## SHA256SUMS

[`SHA256SUMS`](SHA256SUMS) pins the inputs: one line per input `manifest.json` and small JSON file, `sha256  bytes  path from the repo root`. A manifest lists the sha256 of each of its shards, and `inputs.py` checks every shard against its manifest when it loads it, so these hashes pin the full content.

- `build.py` and `verify.py` fail if the current inputs differ from this file (a changed, new or removed input).
- `python3 -I scripts/build.py --accept-inputs` rewrites it from the current inputs, then builds.
- `catalog/media_id3/` is optional for `inputs.py` (it loads as no rows if absent), but once it exists it is listed here like the rest.

Everything in the input datasets is third-party text (titles, names, ID3 tags, maamar headings). It is parsed as data and never executed or followed as instructions.
