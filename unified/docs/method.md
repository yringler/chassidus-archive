# Method

*Pending in full: the rules, thresholds and measured counts of every stage, and the differences from the SPEC §4 expectations (for now they are in each stage's docstring and in `scripts/verify.py` `EXPLAINED`). This page records the fixes made after the independent check of commit ca810dd, and the §8 sample commands.*

## Fixes after the independent check (commit ca810dd)

| Fix | Rule now | Effect |
|---|---|---|
| B4 chapters | `xref.nums` reads `פרק` and `פרקים`, with ranges: `פרקים י"ב-י"ד` is {12, 13, 14}, `פרק א-ה` is {1..5}. Chapter sets match only when equal | Tanya summaries 1009939, 1009940, 1009958, 1009968 now match their own HM summaries (10158, 10159, 10177, 10186), not 10155/10163/9890 |
| B4 strong J | J ≥ 0.5 counts as strong (tier-A) evidence only over at least 3 otzer content words | 1006596/1006625 → HM 2884 (one shared word, ישראל) are tier B; pre-alignment tier A 1,907 → 1,779 |
| B5 alignment evidence | An alignment must also have mean J ≥ 0.2, a chapter match, an HM credit, or (not for the no-speaker pool) part durations that are not uniform (stdev/mean ≥ 0.02) | Classes 12935, 12974 (no-speaker Tanya into niggun category 591) and 2131 (Adon Olam 5743 into ~2,845 s Lag BaOmer tape sides) are no longer accepted; accepted 359 → 356 classes, 1,775 → 1,766 files |
| Multi-hit hold | Tier-A rule matches that claim one HM recording (an item or its within-site cluster) for otzer files that are not within-site duplicates of each other become tier B, method `multi_hit`, and stay out of `cross_site` until a `match_multi_hit` review decision | 28 files held (e.g. HM 5482 ← 1002864/1002865, two different parts of one length) |
| HM weak near | `hm_near_weak` also requires that the two items are not filed under different works | Tanya ch. 5 #1 and Shaar Hayichud ch. 5 #1 (6988/9828) are no longer one cluster; the false cluster made the multi-hit rule hold 3 YK anchor files |
| B7 pieces | A class is `dibur_year` only when exactly one HM piece shares its owner, year (0 for an undated work's maamar) and opening words, and then takes that HM `piece_sid`; several HM pieces (e.g. חייב אינש (א)/(ב)) make it `dibur_only`. Only the first piece of HM items with audio is indexed (the sid its recording carries) | dibur_year 797 → 665 classes; every dibur_year recording's sid is an HM recording's sid (verified) |
| B9 otzer near | An `otzer_near` pair must also state the same numbers in its titles (`xref.title_numbers`: dates, years, shiur numbers, English part numbers, the number after חלק; a trailing `(n)` re-upload suffix ignored) and the same chapter set | otzer near pairs 43 → 25 (Ha'Chodesh Hazeh 2 vs 6, י"ד טבת vs כ"ה אדר, 45412/45425, 46102/46111); cluster 10155 no longer mixes summaries of ch. 12–14 and 15–17 with 1–5 |
| B11 transcript score | Σ W·T·(1 + log2 lev) per reason; see [transcript-priority.md](transcript-priority.md) | the top no longer is whole unplaced series |
| Language series | `language_series` review rows for every speaker with at least one `lang_conflict` flag (was 3) | after the fixes YK has 1 such flag; the rows cover YK, Ofen and Gopin (29 series) |

## Sample commands (SPEC §8)

All with `python3 -I scripts/sample.py`; rows are sorted by key before sampling, so a draw is reproducible. `--contains col=val` keeps rows whose list column holds the value (`val*` matches by prefix).

| Sample | Command |
|---|---|
| Tier A by score | `matches A 20 1 --where method=score` |
| Tier A by `seq` | `matches A 30 2 --where method=seq` |
| Tier B | `matches B 20 3` |
| `X` by `rejected_by_seq` | `matches X 20 4 --where method=rejected_by_seq` |
| Strong speaker merges | `speakers A all 0 --where method=strong` |
| HM category facets | `subject_sources A 50 5 --where src_kind=hm_category` |
| Title-filled year, date, section | `recordings any 50 6 --contains flags=from_title:*` |
| `dibur_year` piece matches | `recordings any 30 7 --where piece_method=dibur_year` |
| Near clusters, tier B | `clusters B 20 8` |
| LLM `accepted` rows | `mappings/label_map any 50 11 --where status=accepted` |

Results: pending (hand-checked by a second agent).
