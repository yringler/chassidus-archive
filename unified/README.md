# unified — one view of otzer and chassidus.com (Heichal Menachem)

> **Scaffold.** The build runs end to end, but every stage is still a stub, so `data/` holds only the empty override files. The tables below list what each dataset will hold; rows marked *(pending)* do not exist yet.

This project joins the two archive catalogs in this repo, [otzer/](../otzer/README.md) (otzerhachassidus.com) and [chassidus/](../chassidus/README.md) (chassidus.com, "HM"), into one view: unified speakers, subjects, series and recordings; cross-site and within-site duplicate matches; misattribution flags; a review queue with hand-editable overrides; and a ranked list of recordings where a transcript would most improve the taxonomy. It reads only the committed `data/` of those two projects. Nothing is fetched and no model is called.

**Start here.** Look up your question in this table and open the file it points to. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| The headline numbers and what the view covers *(pending)* | [docs/overview.md](docs/overview.md) |
| What was found (Yoel Kahn Tanya series, the 3 s offset, duplication, ID3 credits) *(pending)* | [docs/findings.md](docs/findings.md) |
| The rules, thresholds, measured counts and sample results *(partly pending: fixes after the check and the sample commands are in)* | [docs/method.md](docs/method.md) |
| How to decide a review row and which override file to edit *(pending)* | [docs/review-guide.md](docs/review-guide.md) |
| Which recordings to transcribe first, and why | [docs/transcript-priority.md](docs/transcript-priority.md) |
| The one-time LLM label mapping: scope, prompt, gate *(pending)* | [docs/llm-label-mapping.md](docs/llm-label-mapping.md) |
| **One row per recording** across both sites, with speaker, facets, series, cluster and match tier *(pending)* | `data/recordings/` |
| Unified speakers (otzer terms and HM authors merged) *(pending)* | `data/speakers/` |
| Subject concepts and how each source label maps to them *(pending)* | `data/subjects/`, `data/subject_sources/` |
| Series, and which otzer series is which HM series *(pending)* | `data/series/`, `data/series_links/` |
| Cross-site file matches and class alignments *(pending)* | `data/matches/`, `data/class_matches/` |
| Duplicate clusters, within and across the sites *(pending)* | `data/clusters/` |
| Misattribution and consistency flags *(pending)* | `data/flags/` |
| The review queue *(pending)* | `data/review/` |
| Transcript priority, one row per recording with a reason *(pending)* | `data/transcript_priority/` |
| Hand-made decisions that override the rules | `data/overrides/` |
| Column definitions, id rules, override format, recipes | [data/README.md](data/README.md) |
| Which inputs the build reads, and their recorded hashes | [raw/README.md](raw/README.md), `raw/SHA256SUMS` |
| The scripts, the stage list and the stage contract | [scripts/README.md](scripts/README.md) |
| Rebuild everything | `python3 -I scripts/build.py` |
| Check everything | `python3 -I scripts/verify.py` |

## Quick facts
*(pending: filled from `data/summary.json` once the stages are written.)*

## Conventions
- **[V]** marks a fact verified on the data, **[E]** an estimate or judgement, **[G]** a guess that still needs checking.
- Hebrew text is UTF-8. JSONL shards carry no BOM.
- Paths are relative to `unified/` unless they start with `../`.
- "HM" is chassidus.com (Heichal Menachem); "otzer" is otzerhachassidus.com.
