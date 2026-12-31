# data/

Built by `../scripts/build.py` from what Emunas serves online (`../source.json`). The sites make these rows anew at every build, so the live ones can be newer than the committed ones. Only `chapters_hand.json` is written by hand. JSONL shards with a `manifest.json` (format: `otzer/data/README.md`).

| Table | One row | Columns |
|---|---|---|
| `archive_ids/` | a class | the columns of a copied source ([kaplan/data/README.md](../../kaplan/data/README.md)), and `item_id`. `drive_id` and `video_id` are empty |
| `items/` | a class | `item_id` (Emunas's permanent id), `url` (its page there), `status` |
| `r2/` | a class | `public_url`: the original audio on Emunas's host. `kind` `linked`: the archive has no copy, so `r2_key` is empty |
| `series/` | a series | as in a copied source; `name_method` `source` |
| `rounds/` | a class on a chapter that both series reach | the columns of [unified/data/class_rounds](../../unified/data/README.md). `round` is `english` or `yiddish`: he taught the sefer in each language apart, so a chapter's classes are two shiurim, not the parts of one |
| `starts/` | a class on two chapters, of which the source says where each begins | `key`, `qid`, `starts` (`sid`, the chapter, and `s`, the second), `method`. Only for classes with no times of their lines. The sites show them as links that play from there. No folder when there is none |
| `follow/` | a class; a stay on a paragraph | as [texts/data/follow/](../../texts/data/README.md), with `by` `source` and no `score`. `qid` is `dr:<key>` |

`key` is a hash of `emunas:<item_id>`; the recording's address on the sites is `d-<key in base 36>`.

## Methods

| Value | Where | Meaning |
|---|---|---|
| `source` | title, speaker, series, language, work, chapter | Emunas says so in a field of its own |
| `timings` | chapter | Emunas's timings show the class reading other chapters than the ones its catalog names ([../docs/ingest.md](../docs/ingest.md)) |
| `hand` | chapter, title | from `chapters_hand.json`, which gives the reason |
| `work_rebbe` | rebbe | the author of the sefer |

## follow/

Emunas times whole lines of the text, not words, so a reading marks its whole line. A `chapters` entry has `role` `main` when the class is filed under that chapter, and `turns_to` when it only refers to it. `audio_sha256` is null, since the file is not ours to hash. `text_id` in the manifest is the version of the text the lines are from; the sites' build stops when it is not the one in `texts/data`.
