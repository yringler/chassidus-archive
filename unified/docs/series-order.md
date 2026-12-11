# Series span and rank (pipeline d1-9)

Each row of `data/series/` now says where the series starts and ends in its work, and where it stands in one order of all series. Sites read these fields; they no longer work out a series' chapters or its place in a list themselves. The rule is in one script, `scripts/series_order.py` (tests: `python3 -I scripts/test_series_order.py`; invariants in `scripts/verify.py` `check_series`). The `recordings` stage calls it once the recordings exist and re-emits `series/`. Columns: [data/README.md](../data/README.md) "series/".

## Why it is derived

HM files a series under a category path, and only some of those paths name a section: `section_scope` is set on 242 of 628 series. The other series do say which chapters they cover, but only through their recordings. Reb Yoel Kahn (speaker 8) has 16 numbered HM series on Likkutei Amarim (categories 702–738) and two otzer groups (1001068, 1006718), and none of them has a `section_scope`. otzer groups are keyed by speaker, work and language, so they never had one. Nothing here parses text. The span comes from the `section` sids that the recordings already carry, and the order comes from the subject tree and the vocabularies.

## Span: `start_section`, `end_section`, `sections_covered`, `span_recordings`, `span_method`

- **Members.** A series' members are the recordings whose `series_id` is that series. The rule uses only the sections that descend from the series' `work`; a section of another work says nothing about where this series is in its book. Within each recording it keeps only the most specific section: a recording on `…:כלים:5` that also carries `…:כלים` counts once, on `:5`.
- **`members`.** If any member keeps a section, the span is the set of those sections. Start and end are its first and last sections in book order. `sections_covered` is how many distinct sections it holds, and `span_recordings` is how many members carry one.
- **`scope`.** If no member does, the span is the series' `section_scope` under its work. This only happens on 23 series. All 23 are Sefer HaMaamarim Melukat series with no member of their own: each of their items is first filed under another series (an item counts for the nearest series of its first category, `series.py`). Their scope is a volume, `sec:sefer_hamaamarim_melukat:v3`.
- **null.** Otherwise all five columns are null.

**[V]** Counts:

| `span_method` | HM | otzer | all |
|---|---|---|---|
| `members` | 359 | 156 | 515 |
| `scope` | 23 | 0 | 23 |
| null | 52 | 38 | 90 |

- The `members` spans rest on 9,082 of their series' 10,617 recordings.
- 343 spans are a single section.
- Of the 219 series that have both a `section_scope` and a `members` span, every one starts and ends on a scope section.
- The null spans are series on a maamar or on a work without sections: Sefer HaMaamarim Melukat (29), Inyana shel Toras HaChassidus (9), Hadranim (9), Hemshech Samach-Vav (9), Sefer HaSichos (4), …. For these the piece (`path` `seg` `piece`, the members' `piece_sid`) says what the series covers.

## Book order

This is the order the sites already use for `Subject.ord` and for a series' member order (`sites/packages/data/src/build.ts` `sortKey` and `sectionKey`). Unified does not store an `ord`: the sites data build computes it from unified's own sources, and this script uses those same sources. They are the subjects' `parent_sid` and sid, and the order of `data/vocab/works.json`, `rebbes.json` and `parshiyos.json`.

A section's key is its chain of ancestors, root first:

- A numbered section (a sid ending in `:<digits>`) is `(1, n)`. Front matter therefore comes before chapter 1, and chapter 6 comes before chapter 10.
- Any other subject is `(0, sibling key, sid)`:
  - a work by its place in the works vocabulary;
  - a Rebbe, or a per-Rebbe section such as `sec:sefer_hamaamarim:rashab`, by the rebbes vocabulary;
  - a named section by its label after the sites' `normalize` (ported as `series_order.normalize`).

**[V]** On the current data this orders all 1,637 works and sections exactly as the sites build does: each of their 135 sibling groups, and the whole list. This was checked once against `sites/dist/data/v1/subjects.json`.

Known weak spot: named front-matter sections sort by label, not by their real place in the book. Likkutei Amarim's `הקדמה - פרק א`, `הקדמת המלקט`, `שער בלאט` and `שער בלאט - הקדמה` come in that (alphabetical) order. A front-matter order in `vocab/works.json` would fix this for the sites and here alike.

## Rank: `series_ord`, `series_ord_method`

`series_ord` runs from 1 to 628, once each. Its method is `speaker_work_span`. Series are sorted by these keys in turn:

1. **Speaker.** Most recordings in unified `recordings/` first, ties broken by `speaker_id`; series with no speaker come last. There is no curated speaker order in the data. Names don't sort usefully: they mix Hebrew and English and start with honorifics (`ר'`, `הרב`). The recording count is in the data, is easy to state and puts the main teachers first. It counts both sites; a recording on both is counted twice, once on each. The site stopgap counted the sites' index, which also holds the teacher-archive files. **[V]** The first six speakers are 8 (ר' יואל כהן), 58, 40, 9, 64 and 82.
2. **Work** in book order (a parent work before its parts, `work:tanya` before `work:tanya/likkutei_amarim`); no work last.
3. **`start_section`** in book order. A series with no span comes first, as a series on the whole work.
4. **`series_no`.** The source's `Series #n`; unnumbered series come last.
5. **`recordings`.** Largest first.
6. **`ser_id`.**

The series of one speaker are contiguous, and so are the series of one speaker on one work. A site that wants another grouping (work first, say) filters or groups by the field and keeps `series_ord` inside each group.

### Reb Yoel Kahn on Likkutei Amarim (speaker 8, `work:tanya/likkutei_amarim`)

**[V]** From `data/series/`:

| `series_ord` | `ser_id` | Series # | start → end | sections | members on a section / recordings |
|---|---|---|---|---|---|
| 2 | 730 | 10 | `הקדמה_פרק:1` → 51 | 48 | 35 / 35 |
| 3 | 1001068 (otzer) | – | `הקדמת_המלקט` → 53 | 55 | 310 / 310 |
| 4 | 1006718 (otzer) | – | `הקדמת_המלקט` → 53 | 55 | 58 / 58 |
| 5 | 717 | 1 | `בלאט_הקדמה` → 53 | 54 | 283 / 283 |
| 6 | 715 | 2 | 1 → 53 | 51 | 106 / 107 |
| 7 | 726 | 7 | 1 → 21 | 18 | 25 / 26 |
| 8 | 713 | 11 | 1 → 22 | 19 | 23 / 23 |
| 9 | 718 | 15 | 1 → 35 | 30 | 41 / 41 |
| 10 | 707 | 16 (סיכום) | 1 → 53 | 53 | 29 / 29 |
| 11 | 703 | 4 | 9 → 16 | 6 | 8 / 8 |
| 12 | 738 | 8 | 18 → 31 | 14 | 19 / 19 |
| 13 | 734 | 6 | 20 → 21 | 2 | 3 / 3 |
| 14 | 723 | 3 | 26 → 38 | 13 | 23 / 23 |
| 15 | 731 | 12 | 26 → 38 | 11 | 18 / 18 |
| 16 | 732 | 5 | 41 → 50 | 10 | 21 / 21 |
| 17 | 702 | 9 | 41 → 41 | 1 | 3 / 3 |
| 18 | 724 | 13 | 41 → 42 | 2 | 5 / 5 |
| 19 | 714 | 14 | 41 → 48 | 7 | 11 / 11 |

Section sids are shown without their `sec:tanya/likkutei_amarim:` prefix. `series_ord` 1 is his otzer group on `work:tanya` (1004938), which sits on the parent work. Series 730 starts on a front-matter section, `הקדמה_פרק:1`. That is a numbered child of the named section `הקדמה - פרק א`, so it sorts with the front matter.

## Teacher folders are not ranked

The Gurari and Baras folders (`../gurari/data/catalog/series/`, `../baras/data/catalog/series/`) carry `u_work`, `u_section` and a folder `series_no`, so their own catalogs could give them a span. They are not unified series, though: this build reads only `../otzer/data` and `../chassidus/data`. A rank across unified series and teacher folders would need one build that reads both. Until a catalog build or a later unified stage does that, the sites' `Series.series_ord` is null on teacher folders.
