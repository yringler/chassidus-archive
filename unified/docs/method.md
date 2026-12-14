# Method

How `scripts/build.py` turns the two catalogs into `data/`, with the thresholds, the measured counts (from `data/summary.json`), the fixes made after the independent checks, and the §8 sample results. The full rules are in each stage's module docstring; the differences from the SPEC §4 expectations, with their reasons, are in `scripts/verify.py` (`EXPECTED`, `EXPLAINED`), which `verify.py` prints on every run.

## Stages, rules and counts

| Stage | Rule (short) | Measured |
|---|---|---|
| speakers | otzer presenter terms and HM authors merged by name: identical after titles (exact) or one unique spelling-variant candidate (strong); surname alone never merges | 207 speakers: 28 exact, 14 strong, 16 otzer-only (Piekarski ambiguous, tier B), 149 HM-only (150 before HM authors 217 and 218 were merged by override; [speakers.md](speakers.md)) |
| subjects | every source label (otzer term, HM category, HM topic) typed and mapped to sids by rules, the vocabulary in `data/vocab/`, then the reviewed LLM label map; facets on recordings are the union over all of an item's paths, then title fills | see `docs/llm-label-mapping.md` and the subjects facts in `summary.json` |
| clusters | within-site: same URL or MD5 (A); near pairs of one speaker within 1–1.5 s with the same file name (HM, B) or the same numbers, chapters and ≥ 0.8 title Jaccard (otzer, B); weak HM pairs (C) form a cluster only if both ends are unclustered | 845 shared HM URLs, 255 HM MD5 groups (535 items), 6 otzer MD5 groups; near pairs: HM 17, HM weak 47, otzer 25 |
| matches | per otzer file, HM candidates of its speaker with hm − otzer duration in [−1.5, +6.5] s, scored by duration, chapter set, part and title words; A when dd ∈ [−4.5, −1.5] with chapter or strong title evidence and a lead | before alignment: A 1,879, B 869, C 1,149, X 587; no candidate 3,529, speaker without HM author 958 |
| class_matches | ordered alignment of an otzer class's parts to an HM category by durations (LCS), accepted with ≥ 3 parts and 60% coverage or ≥ 5 parts, and evidence beyond durations; then the multi-hit hold; tier-A matches join `cross_site` clusters | 456 classes aligned, 356 accepted (1,766 files); final A 2,080, B 640, C 1,137, X 627; 8 files held as multi_hit; 2,069 cross-site clusters |
| series | HM `Series #n` and speaker categories with a work; otzer classes grouped by (speaker, work, language); links by the share of an otzer series' tier-A files landing in an HM series (A at ≥ 0.8 and ≥ 5 files) | 434 HM, 194 otzer series; 126 links, 15 tier A |
| recordings | one row per recording, facets from subjects, pieces matched by owner, year and opening words | 35,149 rows (8,971 otzer, 26,178 HM); otzer classes with a piece: dibur_year 649, dibur_only 465, none 263 |
| flags, review, transcripts | see `docs/review-guide.md` and `docs/transcript-priority.md` | 104 flags; review and transcript counts in `summary.json` |

## Fixes after the independent check (commit ca810dd)

| Fix | Rule now | Effect |
|---|---|---|
| B1 English Rambam chapters *(Subjects)* | A forced named-section sid sets the path's base section; the title fill no longer falls back to the bare sefer for works with named sections | 295 sefer-level `sec:rambam/<book>:<n>` sids on 2,000 recordings → 0; English and Hebrew chapters share sids such as `sec:rambam/nezikin:נזקי_ממון:13` |
| B2 people mapped to null *(Subjects, user decision)* | A label naming a person a recording is about maps to a `person:` sid (`data/vocab/persons.json` plus every rebbe); the new `persons` facet and recordings column | 64 hm_topic labels re-answered; 975 HM recordings have persons |
| B3 the year after ד"ה *(Subjects)* | The title year is the first year after ד"ה (else the first year in the title); section numbers are read only before the ד"ה | 162 files changed year (e.g. המשך תרס"ו ד"ה … תרס"ז is 5667); 4 classes still differ because their otzer term gives the year |
| B4 chapters | `xref.nums` reads `פרק` and `פרקים`, with ranges: `פרקים י"ב-י"ד` is {12, 13, 14}, `פרק א-ה` is {1..5}. Chapter sets match only when equal | Tanya summaries 1009939, 1009940, 1009958, 1009968 now match their own HM summaries (10158, 10159, 10177, 10186), not 10155/10163/9890 |
| B4 strong J | J ≥ 0.5 counts as strong (tier-A) evidence only over at least 3 otzer content words | 1006596/1006625 → HM 2884 (one shared word, ישראל) are tier B; pre-alignment tier A 1,907 → 1,779 |
| B6 Latin piece ids *(Subjects)* | English labels get no piece id | 127 sids on 1,531 HM recordings → 0 (one leftover, `piece:rebbe:5726:פדה_בשלום_weekly`) |
| B5 alignment evidence | An alignment must also have mean J ≥ 0.2, a chapter match, an HM credit, or (not for the no-speaker pool) part durations that are not uniform (stdev/mean ≥ 0.02) | Classes 12935, 12974 (no-speaker Tanya into niggun category 591) and 2131 (Adon Olam 5743 into ~2,845 s Lag BaOmer tape sides) are no longer accepted; accepted 359 → 356 classes, 1,775 → 1,766 files |
| Multi-hit hold | Tier-A rule matches that claim one HM recording (an item or its within-site cluster) for otzer files that are not within-site duplicates of each other become tier B, method `multi_hit`, and stay out of `cross_site` until a `match_multi_hit` review decision | 28 files held (e.g. HM 5482 ← 1002864/1002865, two different parts of one length) |
| HM weak near | `hm_near_weak` also requires that the two items are not filed under different works | Tanya ch. 5 #1 and Shaar Hayichud ch. 5 #1 (6988/9828) are no longer one cluster; the false cluster made the multi-hit rule hold 3 YK anchor files |
| B7 pieces | A class is `dibur_year` only when exactly one HM piece shares its owner, year (0 for an undated work's maamar) and opening words, and then takes that HM `piece_sid`; several HM pieces (e.g. חייב אינש (א)/(ב)) make it `dibur_only`. Only the first piece of HM items with audio is indexed (the sid its recording carries) | dibur_year 797 → 665 classes; every dibur_year recording's sid is an HM recording's sid (verified) |
| B8 numbered sections *(Subjects)* | The title fill gives a numbered section only under a named-section base, for a work whose labels give numbered sections, or for a work marked `"numbered": true` in `works.json` | 57 bogus sids (daily Tanya, Kuntres uMaayan) on 197 recordings → 0 |
| B9 otzer near | An `otzer_near` pair must also state the same numbers in its titles (`xref.title_numbers`: dates, years, shiur numbers, English part numbers, the number after חלק; a trailing `(n)` re-upload suffix ignored) and the same chapter set | otzer near pairs 43 → 25 (Ha'Chodesh Hazeh 2 vs 6, י"ד טבת vs כ"ה אדר, 45412/45425, 46102/46111); cluster 10155 no longer mixes summaries of ch. 12–14 and 15–17 with 1–5 |
| B10 category facets *(Subjects)* | LT/TO groupings are not sections; switching work drops the other work's sid; ר"ח X and ער"ח X are parsed | category 3244 (Torah Or Megillas Esther) carries only `work:torah_or`; 3558 has `cal:11-01` |
| B11 transcript score | Σ W·T·(1 + log2 lev) per reason; see [transcript-priority.md](transcript-priority.md) | the top no longer is whole unplaced series |
| Recall (round 3) | J ≥ 0.5 counts as strong on fewer than 3 words when the part is not contradicted and the maamar's opening words (title words after ד"ה, as a word prefix, or the piece words) or the section match (`xref.dibur_match`). The multi-hit hold treats two files in different otzer classes with lengths within 1 s and agreeing opening words as one upload, not held | tier A 2,028 → 2,080, with 0 lost and 0 changed targets; multi-hit held 28 → 8. 26 of the 27 listed correct matches came back, plus the 16 duplicate-upload files (Ki HaMitzvah 4423/6303, 6629/6659). 1002719 stays B (its two best HM candidates tie). Every listed wrong match stays out. All are anchors in `verify.py` (`RECALL_A`, `NOT_A`) |
| Language series | `language_series` review rows for every speaker with at least one `lang_conflict` flag (was 3) | after the fixes YK has 1 such flag; the rows cover YK, Ofen and Gopin (29 series) |

## Adar I under a plain Adar (subjects stage, 2026-12-11)

HM files Adar I days under a month category named plain `אדר` / `Adar`. Examples are the leap-year daily Tanya trees (`אדר` with children `א אדר א` … `ל אדר א`, beside an `אדר ב׳` sibling), Hayom Yom, and the farbrengens by month (`אדר / א - אדר / א אדר א׳ תשנ"ב`). The vocabulary reads `אדר` as Adar (`cal:06`), the right reading in a regular year and for Adar II. So every recording under such a branch carried the Adar month tag next to an Adar I day (`cal:06` + `cal:13-14`).

**What was derived, and from what.** The source is the HM category path and nothing else. No title is read.

**The rule** is `subjects.adar_i_refine`, tested by `scripts/test_adar_i.py` and checked by `verify.py` `check_adar_i`. It works on one branch of the category path:
- When a date segment resolves to an Adar I day (`cal:13-DD`), and the branch's month came from a month segment that resolved to `cal:06`, that inherited month becomes `cal:13`.
- An inherited Adar day of the same date also becomes Adar I (`cal:06-01` → `cal:13-01`), because the more specific label names the month.
- A month category whose dated children are all Adar I days is itself tagged `cal:13` in `subject_sources`. That covers the two leap-year daily Tanya `Adar` categories, 1936 and 55509.
- A label naming both Adars, or an Adar day, is left as filed.

**Why the data could not give it directly.** HM's category title is `אדר` in both years. Only the children's titles say which Adar it is.

**Counts.**
- 152 recordings changed `cal` and `cal_role`: 60 leap-year daily Tanya, 30 Hayom Yom, 22 Sefer HaMaamarim Melukat, and the rest farbrengens and sichos. Before, 158 rows carried an Adar I day beside `cal:06`, 120 of them without `cal:13`. The other 38 were filed both under a plain Adar by month and under Adar I by year. Now none do (with the topic rule below).
- 7 rows changed `hm_event.name`, because it strips the row's month names:
  - `ואתה תצוה - · חלק ג - אדר-סיון` keeps the `אדר` it had wrongly lost;
  - a bare date label `יד אדר א'` is no longer taken as an event name, so `hm_event_named` went from 19,670 to 19,668.

**From an HM topic** (`adar_i_from_topics`, same tests). Six more rows got their Adar I day from the HM topic פורים קטן (`cal:13-14`), which is added after the path is folded, while the path put them under a plain `אדר`. They are Purim sichos and maamarim in the topic trees (לקט שיחות and קול רבינו: `אדר / יד - אדר`, which holds dozens of Purim sichos tagged 14 Adar), and all six are from leap years (5687, 5738, 5741, 5744, 5746). The function applies only when every year tag of the item is a leap year: outside a leap year, Purim Katan can only be a reference. It changes the item as follows:
- the path's `cal:06` becomes `cal:13`;
- a path day of the same date is folded into the topic's day (`cal:06-14` beside `cal:13-14`);
- a path day of another date stays as filed.

Results (summary `cal_adar_i_from_topic` 6):
- rid 7062, 8712, 8724 and 8726 are now `cal:13` + `cal:13-14`.
- rid 8658 and 8661 sit under `יב - אדר`. They keep `cal:06` + `cal:06-12` and add `cal:13` beside `cal:13-14`, because neither the path nor the topic says which Adar their 12th was. Their three siblings under that folder are Pnei Menachem yechidus entries and stay 12 Adar.

**Left, correctly.** Two sichos under `שבט / י - שבט` (rid 8358, 8607) carry `cal:06-07` and `cal:06-09` from the HM topics ז אדר and ט אדר. These are the days they speak about (Moshe Rabbeinu's passing, the Frierdiker Rebbe's arrival in America), with role `occasion`, not when they were said.

## Samples (SPEC §8)

All with `python3 -I scripts/sample.py`; rows are sorted by key before sampling, so a draw is reproducible. `--contains col=val` keeps rows whose list column holds the value (`val*` matches by prefix, `a|b` either). Round 1 was drawn on commit ca810dd, round 2 on 3e9a417, both by an independent checker agent.

| Sample | Command | Pass | Round 1 | Round 2 |
|---|---|---|---|---|
| Tier A by score | `matches A 20 1 --where method=score` | ≥ 19 | 20/20 | not redrawn |
| Tier A by `seq` | `matches A 30 2 --where method=seq` | ≥ 28 | 29/30 (1012978, a duration-only alignment: fixed by B5) | 30/30 |
| Tier B | `matches B 20 3` | report | 6 right, 1 unclear, 13 wrong | 15 right, 4 wrong (1002543, 1005678, 1005919, 1009621), 1 unclear (1009619) |
| `X` by `rejected_by_seq` | `matches X 20 4 --where method=rejected_by_seq` | ≤ 1 wrong | 0 wrong | not redrawn |
| Strong speaker merges | `speakers A all 0 --where method=strong` | all | 14/14 | not redrawn |
| HM category facets | `subject_sources A 50 5 --where src_kind=hm_category` | ≥ 48 | 46/50 (fixed by B6, B10) | 49/50 (54272: a ספר המאמרים מלוקט category under ענינא דיומא gets `work:sefer_hamaamarim`) |
| Title-filled year, date, section | `recordings any 50 6 --contains 'flags=from_title:year\|from_title:cal\|from_title:section'` | ≥ 48 | 36/50 (fixed by B1, B3, B8) | 49/50* |
| `dibur_year` piece matches | `recordings any 30 7 --where piece_method=dibur_year` | ≥ 27 | 28/30 (fixed by B7) | not redrawn |
| Near clusters, tier B | `clusters B 20 8` | report | 15 right, 3 wrong, 2 probably wrong (fixed by B9) | 20/20 |
| LLM `accepted` rows | `mappings/label_map any 50 11 --where status=accepted` | ≥ 48 | 44/50 (people mapped to null: fixed by B2) | 50/50 |
| Persons (new) | `recordings any 30 12 --contains persons=person:*` (the population the checker drew from; its exact command was not recorded) | report | — | 30/30 |

\* Round 2 drew title fills with `--contains flags=from_title:*`, which also draws piece-only fills; every year, date and section fill was right, and the one miss was a piece on 48343. The command above restricts the draw to year, date and section, as SPEC §8 asks.

After round 3 (the recall change) tier A grew by 52 files; the tier-A-by-score sample (seed 1) should be redrawn.
