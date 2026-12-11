# Tanya Yomi: which chapters a daily-Tanya portion covers (pipeline d1-10)

HM files the yearly daily Tanya (Tanya Yomi, the "T" of Chitas, divided as in Hayom Yom) as `work:tanya/daily` recordings, one per day and language. Each row has a cycle (`tanya_cycle`: `regular` or `leap`) and a date (`cal:MM-DD`). Until d1-10 nothing in the data said which Tanya chapter a day's portion is in: `section` is empty on every daily row. So a site showing "today's Tanya" could not find the many classes on that whole chapter, and a chapter page could not list the daily classes inside it.

Since d1-10 every daily row says which chapters its portion covers, and how much of each. The answer comes from the published schedule keyed by (cycle, date). Titles are not read to set it.

## What was derived, and from what

| Output | From | Rule |
|---|---|---|
| `data/vocab/tanya_yomi.json` | `@hebcal/learning` 6.13.2 `dist/esm/tanyaYomi.json.js` | Exported by `scripts/export_tanya_yomi.mjs` without any change. The months are re-keyed to the data's cal month sids. |
| `data/tanya_yomi/` (744 rows, key `tyid`) | the schedule | One row per portion: each day of both cycles (355 regular, 385 leap), plus a 29+30 row for Cheshvan and Kislev in each cycle (4). Each row lists the chapters the portion covers, with `part`, and the daily recordings of it (`rids`). |
| recordings `tanya_portion`, `tanya_portion_method` | `tanya_cycle.cycle` and the row's `cal` day sids | Looks up the `tanya_yomi` row for that cycle and those days. Method `tanya_yomi_schedule`. |

The rule is in `scripts/tanya_yomi.py`, which has self-tests (`python3 -I scripts/tanya_yomi.py`; `verify.py` runs them too). The recordings stage calls it.

### The schedule

- **Source.** The schedule comes from hebcal (BSD-2-Clause), which transcribed it from Sefaria's Tanya Yomi calendar.
- **What one entry holds.** For each (cycle, Hebrew month, day), hebcal gives the paragraph where that day's portion starts, in Sefaria's numbering. Examples: `LA 33:6`, `IK 27:2`, `LA, Compiler's Foreword 9`, `SY, Chinukh Katan 1`, `LA, Approbation 3:1`. Here LA is Likkutei Amarim, SY Shaar HaYichud VehaEmunah, IT Iggeres HaTeshuva, IK Iggeres HaKodesh and KA Kuntres Acharon.
- **Where a portion ends.** It runs up to the next day's start. The cycle runs from 19 Kislev to 18 Kislev, and 18 Kislev runs to the end of Kuntres Acharon.
- **Which division a cycle uses.** It is the leap division when the year in which the cycle began (on 19 Kislev) is a leap year.
- **Short months.** When Cheshvan or Kislev has 29 days, the 30th's portion is learned on the 29th.
- **Month keys.** The vocab file uses the data's cal month sids. Adar, and a leap year's Adar II, is `cal:06`. Adar I is `cal:13`.
- **No node at build time.** The Python build reads the committed file.
- **When hebcal is bumped** in `../sites`, run `(cd ../sites && npm ci) && node scripts/export_tanya_yomi.mjs`, then rebuild. The file records the version it was exported from.

### Units and `part`

The units are listed in book order:

1. LA Title Page, Approbation, Compiler's Foreword, and chapters 1–53.
2. SY Chinukh Katan, and chapters 1–12.
3. IT 1–12.
4. IK 1–32.
5. KA 1–9.

That makes 122 units. Each has a subject sid:

- a numbered chapter is `sec:tanya/<part>:<n>`;
- the Title Page is `sec:tanya/likkutei_amarim:דף_השער`;
- the Compiler's Foreword is `sec:tanya/likkutei_amarim:הקדמת_המלקט`;
- Chinukh Katan is `sec:tanya/shaar_hayichud:חינוך_קטן`.

The Approbation has no subject, so its `sid` is null and the entry keeps its `unit` name. The build fails if any other unit's sid is not a subject.

A portion covers every unit from the unit of its start to the unit of its end. Each covered unit gets a `part`:

| `part` | Meaning | How a site can say it |
|---|---|---|
| `whole` | the portion holds the whole unit | the chapter's classes are on the same text |
| `start` | from the unit's first paragraph, ending inside it | the portion is part of the chapter, so the chapter's classes are a superset |
| `end` | from inside the unit to its end | same as `start` |
| `middle` | begins and ends inside the unit | same as `start` |

A unit begins at paragraph 1. For a named section with chapters, it begins at chapter 1, paragraph 1, so the Approbation's `3:1` is inside it. A portion reaches a unit's end in two cases: the next day starts at the first paragraph of the following unit, or it is the cycle's last day.

A portion that lists two units **spans** a chapter boundary. Both orders of the list are book order.

## Counts

All counts are **[V]**, from `data/summary.json` (`tanya_portion_*`, `tanya_yomi_*`) and `data/tanya_yomi/`.

Portions per cycle (one day each):

| cycle | days | middle | start | end | whole | two units |
|---|---|---|---|---|---|---|
| regular | 355 | 135 | 99 | 99 | 20 | 2: 19 Kislev (Title Page + Approbation, both whole); 11 Cheshvan (IK 26 end + IK 27 start) |
| leap | 385 | 180 | 83 | 84 | 36 | 2: 19 Kislev (Title Page whole + Approbation start); 10 Cheshvan (IK 26 end + IK 27 start) |

- **Few days cross a boundary.** About 92% of days sit inside one chapter as `start`, `middle` or `end` (94% regular, 90% leap), and only one day per cycle crosses from one chapter into the next (IK 26:30 → 27:2).
- **The 29+30 rows.** Regular Kislev (LA 4:11 → 5:7) spans chapters 4 and 5. Regular Cheshvan (KA 3:1 → 3:4) and leap Cheshvan (KA 3:4 → 4:1) each stay inside one chapter. Leap Kislev (LA 4:1 → 4:5) is the start of chapter 4.
- **Days per chapter.** A chapter takes 1 to 12 days. The longest is KA 4, with 11 regular and 12 leap days.

Recordings:

- **All daily rows resolve.** 1,487 rows carry `work:tanya/daily`, all 1,487 get a `tanya_portion`, and 0 are unresolved. All 744 portions have at least one recording.
- **Rows on two days.** 7 rows are filed under two days (`29-30 Cheshvan`, `29-30 Kislev`) and use the 29+30 rows.
- **Rows that span.** 10 rows list two units: the 19 Kislev and Cheshvan crossing days in both languages, and regular 29-30 Kislev.
- **Rows with a null sid.** 6 rows touch the Approbation: the 19 Kislev rows of both cycles and the leap 20 Kislev rows.
- **Chapter entries by `part`.** Over all rows: 630 `middle`, 375 `start`, 374 `end`, 118 `whole`.

## Checked against the titles

The English titles give only the date (`24 Kislev`), so they cannot be checked. Many Yiddish titles name a chapter, though (`פרק ב ונפש... בראשית`), and those were compared with the field. This check reads titles only to measure agreement: no field is set from it. The code is `tanya_yomi.title_check`, and the counts are summary `tanya_portion_title_*`.

There are two kinds of check:

- **The title opens with `פרק X`.** It agrees when the portion's first unit is chapter X, from its start (`whole` or `start`). **[V]** 116 of 117 agree.
- **The title names `פרק X` later on.** It agrees when X is a covered chapter, or the chapter right after the last one: a title may quote the next chapter's opening words. **[V]** 32 of 32 agree.

In all, 148 of 149 titles agree.

Examples it gets right:

- rid 15678, `פרק ב ונפש... בראשית` on regular 24 Kislev → LA 2, `whole`.
- rid 15635, `אגרת כו` on leap 10 Cheshvan → IK 26 `end` + IK 27 `start`. It names the letter, not `פרק`, so the check does not count it.
- rid 16856, `ומאחר שהתורה… פרק ה ולתוספת…` on regular 29-30 Kislev → LA 4 `end` + LA 5 `start`.

Disagreements and doubtful cases:

- **rid 13976, regular 14 Shevat.** The title is `פרק כ וזה... "ל" בו וכו'`, but the schedule says LA 24:1. Chapter 24 opens `וזה לעומת זה`, so the title's `כ` looks like a typo for `כד`. The field keeps the schedule.
- **rid 13875, leap 7 Adar II.** The title is `ואפסי עוד "90" - פרק לז. והנה`, and the schedule says LA 36:1–36:4. The lenient "next chapter" rule counts this as agreeing, but HM's division may run into chapter 37 that day. HM follows Hayom Yom and hebcal follows Sefaria, so a single day can differ by a paragraph. That matters only at a boundary.

## Why not put the chapters in `section`

`section` says what a recording is about as a whole. If a daily row's chapters were added to `section`, it would count in each chapter's `recordings` and `total` and in the part's headline totals. The chapter's pages and filters would then list it as a class on the chapter, which it is not: it is a fragment of the chapter, or of two chapters.

`tanya_portion` keeps that relation separate and says how much of each chapter the row holds. The `tanya_yomi/` rows give both directions cheaply:

- **date → portion → recordings:** the (cycle, cal) key gives the row, and the row gives `rids`.
- **chapter → portions → recordings:** scan the 744 rows for the sid.

## Known gaps

- **The Approbation has no subject.** That gives a null `sid` on 6 rows and 3 portions. A section subject for the הסכמות could be added in `vocab/works.json`, and the rows would then pick it up.
- **Combined sections are not related.** Classes tagged with the combined or extra sections (`sec:tanya/likkutei_amarim:בלאט_הקדמה`, `…:הקדמה_פרק`, `…:v1`, `sec:tanya/shaar_hayichud:הקדמה_פרק`, `…:סוף_פרק`) are not linked to any portion.
- **Leap Adar I month tag (fixed 2026-12-11).** Leap-cycle Adar I daily rows carried the month tag `cal:06` from the HM month category `אדר` beside `אדר ב׳`. The subjects stage now tags them `cal:13` (method.md "Adar I under a plain Adar"). Their day tags were always right, so `tanya_portion` was never affected.

## TODO: exact portion boundaries from transcripts or timestamps

`tanya_portion` assumes every daily class teaches exactly the scheduled portion: start at `from`, stop before `until`, and `part` follows from that. The real recording can start a little early, run past `until`, or skip some of it, and nothing in the data shows that today. Two kinds of source would make the mapping exact:

- **Transcripts.** Match the transcript against the Tanya text to find which lines were actually taught. That gives the real `from`/`until` and the real `part` for each chapter.
- **Timestamps.** Offsets where the class crosses a chapter boundary (e.g. "LA 4 ends at 12:40") would also let a site start a spanning class at the chapter the reader asked for.

Either way it would be its own `*_method` value (e.g. `transcript_alignment`) next to `tanya_yomi_schedule`, so readers can still tell schedule-derived rows from measured ones. The same approach would also cover whole-chapter shiurim that actually teach only part of a chapter. See [transcript-priority.md](transcript-priority.md) for which recordings get transcribed first.
