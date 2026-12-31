# data/

Built by `../scripts/build.py` from what the site serves (`../source.json`). The sites make these rows anew at every build, so the live ones can be newer than the committed ones. Nothing here is written by hand. JSONL shards with a `manifest.json` (format: `otzer/data/README.md`).

| Table | One row | Columns |
|---|---|---|
| `archive_ids/` | a class | the columns of a copied source ([kaplan/data/README.md](../../kaplan/data/README.md)), and `item_id`. `drive_id` and `video_id` are empty |
| `items/` | a class | `item_id` (the source's permanent id), `url` (the class on its page there), `status` |
| `r2/` | a class | `public_url`: the audio on the source's host; `audio_mime`. `kind` `linked`: the archive has no copy, so `r2_key` is empty |
| `series/` | a series | as in a copied source; `name_method` `source` |
| `rounds/` | a class on chapter 1, 2 or 10 by Rabbi Walters, who recorded those twice | the columns of [unified/data/class_rounds](../../unified/data/README.md). `round` `original` is the first recording, `full` the one in his full series |
| `follow/` | a class; a stay on a paragraph | as [texts/data/follow/](../../texts/data/README.md), with `by` `source` and no `score`. `qid` is `dr:<key>` |

`key` is a hash of `shaarhayichud:<item_id>`; the recording's address on the sites is `d-<key in base 36>`.

## Methods

| Value | Where | Meaning |
|---|---|---|
| `source` | speaker, language, work, series, order, chapter | the source says so; for a chapter, in the headings the class is under |
| `series_and_title` | title | made of the heading and the class's own title there, which is often only "Part 3" |
| `title_part_word` | part | the number after "Part" in the source's title |
| `timings` | chapter | the source's timings show the class reading another chapter than its heading names ([../docs/ingest.md](../docs/ingest.md)) |
| `hand` | the one class that is on neither sefer | what the class itself says at its beginning (`OF_MAAMAR` in the script) |
| `work_rebbe`, `work_parent` | rebbe, the work above | from the sefer |

## follow/

The source times whole lines of the text, so a reading marks its whole line. `text_id` in the manifest is the version of the text the lines are from; the sites' build stops when it is not the one in `texts/data`.
