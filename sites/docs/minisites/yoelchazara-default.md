# R' Yoel Kahn's chazaras as a default mini-site source (2026-12-23)

The owner asked for the chazaras as a source of their own ([yoelchazara/](../../../yoelchazara/README.md)). `select.ts` `DEFAULT_SOURCES` is now `["hm", "otzer", "chasidut", "ytchassidus", "yoelchazara"]`. That made it a default like the two sources before it, which was the ingest's choice and not a decision of the owner's.

They were first filed as farbrengens. The owner decided the same day that they are not ([owner decision 20](../owner-decisions.md)): "A new category. If anything, it's a shiur on a sicha. In the yoel kahn site, there should be a section for chazara". Everything below is after that decision.

## What it adds

Counts from the build's own `select`, canonical rows only. A copy never shows twice: it is in the cluster of the recording it is the same as, and `select` leaves it out.

| site | rows / hours | from this source | of them longer versions that replace the archive's copy | chazaras from every source |
|---|---|---|---|---|
| reb-yoel | 5,297 / 4,005 | 189 / 167 h | 77 | 386 / 346 h |
| moadim | 13,863 / 12,060 | 174 / 159 h | 76 | 375 / 341 h |
| parsha | 7,358 / 4,879 | 131 / 126 h | 69 | 308 / 287 h |
| farbrengen | 4,144 / 5,805 | 0 | 0 | 0 |
| jacobson, english | 713 / 689, 7,873 / 4,325 | 0 | 0 | 4 / 4 h, 1 / 1 h (other people's) |

The other sites get no row: they are other speakers' or of a sefer, and no source says which sefer or maamar a chazara goes into. `series` stays pinned; its `sources_note` says why.

## The Chazara section of reb-yoel

`site:chazara` (`minisites/sites/reb-yoel/modules/chazara.ts`), from the home page's door and the navigation.

- **`/reb-yoel/chazara/`** says what a chazara is and gives the years (5740 to 5751) with their counts, then "Year not known".
- **`/reb-yoel/chazara/<year>/`** has the year's months as groups, and in each the farbrengens in the order of the calendar with their Hebrew and civil dates. Every recording of a farbrengen's chazara is under it, whichever source it came from. A year's rows whose farbrengen has no day are last, under "The day of the farbrengen is not known".
- **`/reb-yoel/chazara/undated/`** holds the 15 with no year: those whose occasion is known, then those no source names.

The year is that of the farbrengen (`farbrengen.days`, else `year`). `/reb-yoel/farbrengens/` is now only the farbrengens he held. The course board leaves out the seven yearly chazara series that passed its 10 hours, since the section has them.

## The other sites

- **farbrengen** has no chazara. It went from 4,530 recordings and 6,150 hours to 4,144 and 5,805. The page a year from 250 recordings and the two one-hour "Sit down" bands, added when the chazaras passed the page size there, are taken back.
- **moadim** has a seventh band, "Chazaras of the Rebbe's farbrengens" / "חזרות על התוועדויות הרבי", by year and farbrengen.
- **parsha** has a band "Chazaras" / "חזרות" after the sichos.
- **Blank tapes** (14 files, and one with a minute of speech; flag `yoelchazara_stub`) are left out of the mini-sites. They stay in the archive and Explore, flagged.

## For the owner

- **File limit.** `dist/mini` is at 14,245 files of the build's 15,000. The next source or site will need the limit looked at.
