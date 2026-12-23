# R' Yoel Kahn's chazaras as a default mini-site source (2026-12-23)

The owner asked for the chazaras as a source of their own ([yoelchazara/](../../../yoelchazara/README.md)). `select.ts` `DEFAULT_SOURCES` is now `["hm", "otzer", "chasidut", "ytchassidus", "yoelchazara"]`. That made it a default like the two sources before it, which was the ingest's choice and not a decision of the owner's.

## What it adds

Counts from the build's own `select`, canonical rows only. A copy never shows twice: it is in the cluster of the recording it is the same as, and `select` leaves it out.

| site | rows / hours now | from this source | of them longer versions that replace the archive's copy | HM rows that got a parsha, day or genre from an episode |
|---|---|---|---|---|
| reb-yoel | 5,297 / 4,005 | 189 / 167 h | 77 | 80 |
| farbrengen | 4,530 / 6,150 | 189 / 167 h | 77 | 80 |
| moadim | 13,863 / 12,060 | 174 / 159 h | 76 | 80 |
| parsha | 7,303 / 4,851 | 131 / 126 h | 69 | 67 |

The other sites get no row: they are other speakers' or of a sefer, and no source says which sefer or maamar a chazara goes into. R' Yoel's total goes from 5,195 recordings and 3,921 hours to 5,297 and 4,005. `series` stays pinned; its `sources_note` says why.

## What changed in the sites

- **Blank tapes** (14 files, and one with a minute of speech; flag `yoelchazara_stub`) are left out of all four. They stay in the archive and Explore, flagged.
- **farbrengen, a page a year sooner.** R' Yoel's 5740s passed the build's 450 KB a page (654 KB): one recording an evening, each a playing row. A decade now gives each year its own page from 250 recordings, not 400 (`overDecade` in `modules/_lib.ts`). A speaker or a date still gets decade pages from 400.
- **farbrengen, "Sit down".** The band of an hour to an hour and a half passed it too (556 KB) and is now two: to an hour and a quarter, and from there.

## For the owner

- **Are chazaras farbrengens?** They are filed `genre:farbrengen`, so on the farbrengen site R' Yoel's reviews of the Rebbe's farbrengens stand beside farbrengens he held himself. HM's chazaras now do too, where the audio matched one to an episode. A genre of their own would let that site leave them out or give them a section.
- **File limit.** `dist/mini` is at 14,334 files of the build's 15,000. The next source or site will need the limit looked at.
