# annotations/

What we make from the transcripts of the archive's classes: summaries, timed outlines, stories, sources quoted, and the tables the sites read. **The plan and the tools are here; so far only the 45-recording test has been read ([results](docs/plan.md#the-fifth-trial-the-test-45-of-its-60-recordings)).** The transcripts themselves are in [../transcripts/](../transcripts/README.md).

| File | What |
|---|---|
| [docs/plan.md](docs/plan.md) | The plan: what people get, how the work runs, how it is run again, the order of work, the owner's decisions |
| [docs/format.md](docs/format.md) | For the agents and scripts that do it: the fields of a result, writing rules, public filter, checks, paths, which result is current. A draft until the test freezes it |
| [docs/notes.md](docs/notes.md) | Notes on Yiddish classes, in English and Hebrew: the format, how they are made, what the pilot showed |
| [TODO.md](TODO.md) | What waits for the transcripts, or for a person |
| [docs/runbook.md](docs/runbook.md) | How to run a batch, what it costs, and the test |
| [docs/guides.md](docs/guides.md) | Study guides: one teacher's classes on one text, as pages to read and print. The ones on the sites are named in `config/release.json` |
| [instructions/](instructions/common.md) | What the reading agents are told |
| [data/test_set.json](data/test_set.json) | The 60 recordings of the test ([data/README.md](data/README.md)) |
| `scripts/` | Grading, the checker, the wanted list, a broad selection from it (`pick.py`), the job runner, tests |
| `scripts/rate.py` | Rates how hard finished recordings are to follow, from their notes ([how](docs/runbook.md#ratings-for-finished-recordings)) |
| `scripts/rate_text.py` | Rates how hard the printed texts themselves are ([how](docs/runbook.md#ratings-for-texts)); the ratings are in `texts/data/ratings/` |
| `scripts/problems.py` | The list of transcripts that are in the wrong language, unreadable or stop early ([how](docs/runbook.md#transcripts-with-problems)); the list is in the private repository |
| `scripts/public.py` | The public build: what may leave the private results. `config/release.json` (the languages the owner has switched on) and `config/rights.json` (off switches) decide |
| [index.json](index.json) | Machine-readable map |

This repository is public. Raw results, sensitivity flags and unchecked guesses never go in it.
