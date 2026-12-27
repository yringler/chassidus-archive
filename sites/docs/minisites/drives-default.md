# The copied Google Drives as default mini-site sources (2026-12-25)

Six sources joined the data build in pipeline d1-20: [mayonei](../../../mayonei/README.md), [heichalmonsey](../../../heichalmonsey/README.md), [alperowitz](../../../alperowitz/README.md), [klyne](../../../klyne/README.md), [greenwald](../../../greenwald/README.md) and [kaplan](../../../kaplan/README.md). `select.ts` `DEFAULT_SOURCES` has all six, and since 2026-12-26 `dalfin` (Rabbi Chaim Dalfin's YouTube channel, 1,478 videos, copied the same way; the videos of the mayonei and heichalmonsey channels came in with their projects). That was the ingest's choice, for the reason given for the chazaras: a Drive's file that holds more sound than the archive's recording is the main one, and a site without the source would show only the shorter copy or nothing.

| source | files | listed (not a copy of another row) | hours | of them longer versions that replace the archive's copy |
|---|---:|---:|---:|---:|
| mayonei | 1,639 | 1,601 | 1,842 | 40 |
| heichalmonsey | 419 | 417 | 355 | 4 |
| alperowitz | 751 | 744 | 804 | 4 |
| klyne | 206 | 206 | 188 | 4 |
| greenwald | 232 | 232 | 267 | 0 |
| kaplan | 205 | 193 | 192 | 8 |

Files the audio check found to be plain copies were never copied to R2 and are not rows.

## What it adds

Canonical rows of the build's own `select`, before and after.

| site | before | after |
|---|---|---|
| gopin | 1,278 / 1,227 h | 2,324 / 2,396 h |
| reb-zushe | 352 / 418 h | 1,093 / 1,222 h |
| klyne | 199 / 361 h | 402 / 534 h |
| reb-shlomo-kaplan | 595 / 626 h | 780 / 809 h |
| maamarim | 10,165 / 7,404 h | 11,584 / 8,776 h |
| hemshechim | 1,442 / 1,244 h | 1,960 / 1,750 h |
| tanya | 7,509 / 4,790 h | 8,343 / 5,569 h |
| moadim | 13,833 / 12,041 h | 14,161 / 12,706 h |
| farbrengen | 4,144 / 5,805 h | 4,438 / 6,495 h |
| reb-chaim-shalom | 8,620 / 4,785 h | 8,740 / 4,894 h |
| derech-mitzvosecha | 870 / 626 h | 905 / 660 h |
| likkutei-torah | 2,605 / 1,715 h | 2,698 / 1,795 h |
| english | 7,823 / 4,267 h | 8,140 / 4,557 h |

`series` stays pinned to hm, otzer and chasidut. In seven places a course's class is now shown as a copy that links to the longer version on the archive, as with the @chassidus channel.

## What changed on the sites

- **reb-zushe**: each folder of his Drive that is a series is a course beside the otzer courses (58 in all), grouped by Rebbe and sefer; the groups start closed.
- **gopin**: farbrengens have a page a year (`/farbrengens/<year>/`); four or more classes of one recording under a heading are one list; Mayonei Yisroel is one row in the Samach-Vav gauge.
- **hemshechim**: the page of a hemshech's other classes is grouped by maamar.
- **Files under two minutes** (`drive_stub`, 11) are in no mini-site. They stay in the archive and Explore, flagged.
- **Language**: the Drives seldom say it. The audio pass read 3,445 files on 2026-12-25 (run `lid-g05`; the other 7 are nigunim) and heard a clear language in 3,176: 1,448 Yiddish, 1,400 Hebrew, 328 English. With what folders and names say, 198 of the 3,452 rows still have none. On gopin, 1,033 of his 1,113 Drive classes are now in one of the two language tracks, so a track's classes outside his courses are now a page an area (`/yi/<area>/`, `/he/<area>/`).

## For the owner

- **A longer copy is the main row only with a minute more sound** (`MAIN_S` in `drive-sync/scripts/source_fields.py`). A few seconds more would have moved classes out of courses whose other parts are the archive's.
- **Hemshech Ayin-Beis, 5674.** Heichal Menachem of Monsey has Reb Leima Wilhelm's classes on through 5674 (205 classes). The archive's list of the hemshech's maamarim stops before that year, so they have the hemshech and no maamar.
- **File limit.** `dist/mini` is at 17,966 files of 20,000 (2026-12-25, with the Rambam texts).
