# Whose sefer: works several Rebbeim share a name for

Since 2026-12-30, by the owner's request of 2026-12-29. Rule: `scripts/authors.py`; what it reads: `by_rebbe` in `data/vocab/works.json`; tests: `python3 -I scripts/test_authors.py`.

## The problem

Three names are the name of more than one sefer. Sefer HaMaamarim is four series, one each of the Rebbe Maharash, the Rebbe Rashab, the Rebbe Rayatz and the Rebbe. The Rebbe and the Rebbe Rayatz each have a Sefer HaSichos. Both have maamarim printed as a kuntres. The sources give the name only, so the data had one work for each name, and a work has one parent: with several authors it could hang under none. The seforim page counted a Rebbe's classes by their Rebbe and listed his sefarim by their parent, so the Rebbe Rayatz showed 909 classes and one sefer, with the rest under "Other works".

## What it is now

One work for each Rebbe's sefer, under that Rebbe:

| Name in the sources | Works | Sections |
| --- | --- | --- |
| Sefer HaMaamarim | `work:sefer_hamaamarim_maharash`, `_rashab`, `_rayatz`, `_rebbe` | `sec:sefer_hamaamarim_<rebbe>:<year>` (was `sec:sefer_hamaamarim:<rebbe>:<year>`); the Rebbe sections between are gone, the work stands for them |
| Kuntresim | `work:kuntresim` (the Rebbe's, with Inyana Shel Toras HaChassidus), `work:kuntresim_rayatz` | |
| Sefer HaSichos | `work:sefer_hasichos` (the Rebbe's), `work:sefer_hasichos_rayatz` | |

- Each has the shared name as `short_he` / `short_en`, for a list that already stands under the Rebbe.
- The Rebbe Rashab's kuntresim (HaAvodah, HaTefillah, Etz HaChaim …) are each a work already, so his rows drop the `work:kuntresim` tag (`by_rebbe` null). A maamar of the Alter Rebbe goes to `work:maamarei_admur_hazaken`.
- `work:sefer_hamaamarim` stays in `works.json` and `subjects/`, on no recording. **[V]** 14 otzer series that run over several Rebbeim name it.
- Melukat stays a work of its own. Its maamarim are also in the Rebbe's yearly volumes, so `vocab/work_relations.json` now names `work:sefer_hamaamarim_rebbe`.

## The rule

A recording with a shared name is the Rebbe's whose sefer it is, by the first of these that says:

1. its section (the year volume of one Rebbe);
2. its one Rebbe tag, when he has such a sefer;
3. the Rebbe of its maamar (`pieces.rebbe`);
4. the Rebbe of its one year (`rebbes.json` `years`).

The Rebbe's own begin in 5711. A row tagged his with only earlier years is the Rebbe Rayatz's, where he has that sefer.

Where the row had no Rebbe, or that wrong one, `rebbe` is filled and `recording_facts.rebbe_method` is `work_author` (the Rebbe it had is in `source_rebbe`). In the other sources' `archive_ids` the method in `subject_methods` is `work_author` too: their builds call `refile_methods` on their own rows (chasidut and drive-sync through `archive_rules.file_under_author`, ytchassidus the same).

**[V]** Counts in `data/summary.json` (`authors_*`): 3,570 shared tags refiled, none without an author, 43 recordings given their Rebbe.

## By hand

- chasidut.net's subcategory `ספר השיחות תרצו` (7 classes; 1000091 in `chasidut/data/archive_map.json`) is the Rebbe Rayatz's (owner, 2026-12-29). The site gives it no Rebbe and no year.
- Two chasidut.net maamarim filed there under ספר שערי תשובה (11978, 14494) and the two of `לך אמר לבי תרצו` (1000494): the Rebbe is the one of the year in their titles.
- The owner also named "פז" as the Rebbe Rayatz's. No Sefer HaSichos class of 5687 is in the data. The classes whose titles have פ"ז are Rabbi Avtzon's of the year תשפ"ז, on sichos of 5749, and they stay the Rebbe's. Open until he says which he meant.

## Adding a name

Give the shared work `by_rebbe` in `works.json`, add a work for each Rebbe (`rebbe`, `short_he`, `short_en`), and rebuild `unified/`, then `chasidut/`, `ytchassidus/` and `drive-sync/`. `test_authors.py` fails when a recording is left on a sefer that is nobody's.
