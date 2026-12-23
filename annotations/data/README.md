# data/

`test_set.json`: the 60 recordings the instructions are tested on, written by `../scripts/pick_test.py`.

| Column | What |
|---|---|
| `qid` | the recording, as in [../../transcripts/data/README.md](../../transcripts/data/README.md#keys) |
| `lang` | spoken language: settled by the audio with high confidence, or stated by the catalog |
| `kind` | `old_tape` (taught before 5770), `text`, `text_long`, `farbrengen`, `farbrengen_long` (over 75 minutes), `daily`, `very_short` (under 5 minutes) |
| `variant` | which instructions it gets |
| `dur_s`, `speaker_id`, `taught_year`, `url` | from the catalogs; `taught_year` is a Hebrew year, null when not known |

## public/

Written by `../scripts/public.py`, and only for languages approved in `../config/release.json`: none yet, so the folder does not exist. One folder a table, then `<source>-<nnn>/` (2,000 ids each, or 16 buckets for the sources with long hashed ids), each with JSONL shards and a `manifest.json`.

| Table | One row for | Columns |
|---|---|---|
| `cards` | a recording | `qid`, `lang` spoken, `langs` written, `made`, `map` (the Rebbe's voice: times and kinds only), `sessions` (starts of classes, seconds), `sections`, `moments`, `title_*`, `line_*` |
| `summaries` | a recording | `qid`, `summary_*` |
| `questions` | a question it answers | `qid`, `s`, `q_*` |
| `outline` | a section | `qid`, `s`, `e`, `kind`, `title_*`, `gist_*`; a held section has its kind as title and no gist |
| `moments` | a moment | `qid`, `s`, `e`, `kind`, `title_*`, `gist_*`, `teaches_*`, `answer_*`, `extent`, `basis`, `stands_alone`, `hedged` |

`*` is `en` and `he`; a language that is not approved is left out of the row. Times are seconds.
