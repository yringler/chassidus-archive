# data/

`test_set.json`: the 60 recordings the instructions are tested on, written by `../scripts/pick_test.py`.

| Column | What |
|---|---|
| `qid` | the recording, as in [../../transcripts/data/README.md](../../transcripts/data/README.md#keys) |
| `lang` | spoken language: settled by the audio with high confidence, or stated by the catalog |
| `kind` | `old_tape` (taught before 5770), `text`, `text_long`, `farbrengen`, `farbrengen_long` (over 75 minutes), `daily`, `very_short` (under 5 minutes) |
| `variant` | which instructions it gets |
| `dur_s`, `speaker_id`, `taught_year`, `url` | from the catalogs; `taught_year` is a Hebrew year, null when not known |
