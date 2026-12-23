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

The public tables, written by `../scripts/public.py` from the private results, for the languages in `../config/release.json`. They are not in git: the sites' workflow makes them for each build ([how](../docs/runbook.md#publish)). They are `<table>-<source>.jsonl.gz`, one JSON object a line.

**These texts were written by AI from computer transcripts, some of them poor. Expect mistakes; the spoken shiur is the authority.** Say so wherever they are shown.

| Table | One row for | Columns |
|---|---|---|
| `cards` | a recording | `qid`, `lang` spoken, `langs` written, `made`, `map` (the Rebbe's voice: times and kinds only), `rough` (the transcript is poor: grade C, or 2 or less of 5 from the reader), `sessions` (starts of classes, seconds), `sections`, `moments`, `title_*`, `line_*` |
| `summaries` | a recording | `qid`, `summary_*` |
| `questions` | a question it answers | `qid`, `s`, `q_*` |
| `outline` | a section | `qid`, `s`, `e`, `kind`, `title_*`, `gist_*`; a held section has its kind as title and no gist |
| `moments` | a moment | `qid`, `s`, `e`, `kind`, `title_*`, `gist_*`, `teaches_*`, `answer_*`, `extent`, `basis`, `stands_alone`, `hedged` |
| `passages` (one file, `passages-all`) | a passage of a maamar | `piece` (first 10 hex digits of the sha256 of its `piece_sid`, as in the maamarim site's addresses), `id`, `title_*` (a neutral heading, no teacher's words), `at`: `[qid, s]` of each section on it, always the start of a row in `outline`. In the maamar's order |

`*` is `en` and `he`; a language that is not approved is left out of the row. Times are seconds.
