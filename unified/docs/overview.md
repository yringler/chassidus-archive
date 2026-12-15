# Overview

`unified/` joins the two archive catalogs in this repo, otzer (otzerhachassidus.com, [../otzer/](../../otzer/README.md)) and HM (chassidus.com, Heichal Menachem, [../chassidus/](../../chassidus/README.md)), into one view. It reads only their committed `data/`. Nothing is fetched, and no model is called at build time; the one-time LLM label mapping is stored in `data/mappings/` (see [llm-label-mapping.md](llm-label-mapping.md)). Every number here is from `data/summary.json`.

## What it covers

| | otzer | HM | Together |
|---|---|---|---|
| Recordings (`data/recordings/`) | 8,971 files, 6,025 h | 26,178 items, 12,850 h | 35,149 |
| Series (`data/series/`) | 194 | 434 | 628 |
| Speakers (`data/speakers/`) | 58 presenters | | 207 unified speakers (208 before the Wolosow merge, [speakers.md](speakers.md)) |

- **Speakers.** 42 otzer presenters are merged with an HM author (28 exact, 14 strong), one is ambiguous between two, 15 are otzer-only and 150 are HM-only.
- **Subjects.** 5,261 subject concepts (works, sections, parshiyos, calendar, rebbes, persons, genres, topics). 16,018 source labels map onto them: 15,033 by rule (tier A), 656 by the one-time LLM mapping (tier B), 329 to nothing.
- **Pieces.** 3,834 otzer files name a maamar or sicha by its ד"ה; 2,078 of those are pinned to a year as well. 5,808 HM items have a piece.

## Duplicates and matches

| Matches of otzer files to HM (`data/matches/`) | files |
|---|---|
| A: the same recording | 2,080 (23.2%) |
| B: probably the same, to review | 640 |
| C: a candidate that fails a rule | 1,137 |
| X: ruled out | 627 |
| no candidate | 4,487 |

- 356 otzer classes are aligned part for part with an HM category (`data/class_matches/`), and 100 more are tier B.
- 2,069 cross-site clusters join a matched otzer file and HM item (`data/clusters/`). Within HM, 839 clusters share one URL and 255 are the same file under two URLs; within otzer, 6 are the same file and 23 are near duplicates.
- HM's copy of a shared recording is about 3 s longer than otzer's, and no file is byte-identical across the sites ([findings.md](findings.md)).
- 15 otzer series link to an HM series at tier A and 111 at tier B (`data/series_links/`). The largest is Yoel Kahn's Tanya, which is HM's "Series #1".

## What needs a person

- **Flags** (`data/flags/`): 104 misattribution and consistency flags, 81 tier B and 23 tier C.
- **Review queue** (`data/review/`): 1,094 open rows (900 before pipeline d1-7, which added 194 `hemshech_source_diff` rows, priority 2). Priority 1 is 79 attribution, 107 multi-hit match, 1 ambiguous speaker and 2 HM duplicate author rows. Priority 2 is 420 class matches, 35 language rows, 7 unmatched speakers and 1 file match. Priority 3 is near clusters, mislabels, strong speaker merges and 145 low-confidence labels. [review-guide.md](review-guide.md) says how to answer each.
- **Transcript priority** (`data/transcript_priority/`): 9,806 recordings where a transcript would most improve the taxonomy. 9,296 need only the first two minutes, 491 the first two minutes of both copies, and 19 a full transcript ([transcript-priority.md](transcript-priority.md)).

## Where to read more

- [findings.md](findings.md): what the data shows, each claim marked [V], [E] or [G].
- [method.md](method.md): the rules, thresholds, measured counts, fixes after the independent check and the sample results.
- [../data/README.md](../data/README.md): columns, id rules and the override format.
