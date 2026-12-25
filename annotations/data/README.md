# data/

`test_set.json`: the 60 recordings the instructions are tested on, written by `../scripts/pick_test.py`.

| Column | What |
|---|---|
| `qid` | the recording, as in [../../transcripts/data/README.md](../../transcripts/data/README.md#keys) |
| `lang` | spoken language: settled by the audio with high confidence, or stated by the catalog |
| `kind` | `old_tape` (taught before 5770), `text`, `text_long`, `farbrengen`, `farbrengen_long` (over 75 minutes), `daily`, `very_short` (under 5 minutes) |
| `variant` | which instructions it gets |
| `dur_s`, `speaker_id`, `taught_year`, `url` | from the catalogs; `taught_year` is a Hebrew year, null when not known |

`open_models.jsonl`: the blind judges' scores of [../docs/open-models.md](../docs/open-models.md), a line for each guide in each round.

| Column | What |
|---|---|
| `round`, `id` | 1-4; the class, as in `../scripts/openmodels/items.json` |
| `writer` | `ref` (the existing guide), `opus`, `haiku`, `deepseek`, `glm`, `glm53`, `gemma`, `qwen4`, `kimi`; `-notes`: with notes by Opus; `-key-…`: with a key by that model, `-key-short` Kimi's short one; `-nothink`: thinking off |
| `rank` | 1 is best of the class in that round; ties share a rank |
| `checked` | claims the judge checked against the transcript |
| `serious`, `minor`, `missed`, `learn`, `usable` | as `../scripts/openmodels/judge.md` defines them |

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

### public/guides/

Study guides ([../docs/guides.md](../docs/guides.md)), one folder a guide, for the guides named in `../config/release.json`. Written by `../scripts/public.py` with the tables, and not in git either: a guide is corrected in the private repository. The warning above holds for them too.

`guide.json`: `guide_id`, `site` and `slug` (its address on the mini-sites: `/<site>/guides/<slug>/`), `teacher_id` (unified speaker), `piece_sid` (the text taught), `title_*`, `line_*`, `overview_*`, `text_links` (`site`, `url`), `classes` (`qid`, `n`, `title_*`, `rough` as in `cards`), `chapters` (numbers, in order).

`chapter-NN.json`: `n`, `title_*`, `line_*`, `overview_*`, `text_links`, `class_seconds` (class time on this chapter), `questions` (`q_*`, `section_id` that answers it), `terms` (`term_id`, `term_*`, `gloss_*`), and `sections`:

| Level | Columns |
|---|---|
| section | `section_id`, `ord`, `on_text` (false: away from the text), `title_*`, `summary_*`, `in_maamar_*` (what the text itself says; null away from it), `opening_words_he` (printed words the section begins at), `starts` (`qid`, `s`), `blocks` |
| block | `block_id`, `ord`, `kind` (`explanation`, `question`, `mashal`, `story`, `practice`, `aside`), `title_*`, `question_*`, `text_*`, `whose` (`source`, `teacher`, `rebbe`, `other`, `unclear`), `source_*`, `audio` |
| audio | `qid`, `s`, `e`, `role`: `main`, `again` (a second telling), `unclear` |

- Play a clip from `s` to `e` and stop at `e`: what follows may have been left out on purpose.
- A clip with the role `unclear` marks words the transcript lost. The page says so there and offers the clip. A block that is only that has no `text_*`.
- A text may hold `*italics*` for a transliterated term, and nothing else.
