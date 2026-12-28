# Follow along in Derech Chaim

Where in the Mitteler Rebbe's Derech Chaim a class is, second by second. The matching is the one built for Tanya ([follow.md](follow.md)), as it was used for Torah Or ([follow-torah-or.md](follow-torah-or.md)). This page has what is new, how accurate it is, and which classes were given a chapter.

The owner asked for it on 2026-12-27. It is on a site of its own, `/derech-chaim/` ([sites/docs/minisites/derech-chaim.md](../../sites/docs/minisites/derech-chaim.md)). **The text is not in the repository**, as with the other sefarim: `scripts/fetch.py` and `build_maamarim.py` make it in `work/`, which git ignores.

## The result (2026-12-27)

| | Classes tried | With sure places | None found |
|---|---|---|---|
| Hebrew | 257 | 244 | 13 |
| Yiddish | 1 | 0 | 1 |

**These counts are from before 2026-12-28**, when matches that were only a shared phrase were taken out: [follow-roles.md](follow-roles.md).

258 classes, 128 hours, of which 20.5 are sure reading, in 1,662 sure stays on a line. All but one are Reb Chaim Shalom Deitch's, or have no name and are filed with his.

**With nothing found.** `cn:1579`, `1580`, `1584`, `1595`, `3469`, `3472`, `6241`, `11399`, `13333`, `13336`, `13368`, `13371`, `rid:1010503` and `yt:11271`. Most read chapters after 16, which the package doesn't have: the titles of `3469` and `3472` say chapter 21, that of `6241` says Shaar HaTefillah chapter 28, and the 5780 classes name pages from 70 on.

## The text

From the package seforim-offline 0.4.0: 314 lines in 17 sections, the introduction (`hakdamah`) and chapters 1 to 16 of Shaar HaTeshuvah.

- **It is not from Sefaria**, which doesn't have the sefer. The package's text was read by computer from a scan of the Kehot edition of 2012 and proofread against it, so some misreadings may be left. `source` in `data/manifest.json` is `scan`, and the page's credit says so.
- **The license**: the package has `unknown`. The edition itself says that all rights are reserved, and that is what `license` in the manifest says and the page shows.
- **A line is a sentence**, as the package has them. `data/derech_chaim-pages.jsonl` has where each column of the print begins.

## How accurate

**The chapter.** All 237 classes that have both a chapter in the catalog and a sure place read from that chapter. This says little by itself, because more than half of them were given their chapter by the same matching.

**Against chance.** 40 random Hebrew classes (seed 5), 18.3 hours, matched with their own text and with as much of Derech Mitzvosecha:

| | Sure stays | Seconds |
|---|---|---|
| Derech Chaim | 211 | 9,651 |
| The wrong text | 0 | 0 |

**Read against the transcript.** 45 random classes, one sure reading of each (seed 21). An AI agent compared the marked words with what the transcript has at those seconds. 43 are plainly the same words, or the same sentence told in the teacher's own words. Two are doubtful, `cn:13330` and `cn:1589`. Nobody listened.

**Classes on later chapters are the weak spot.** Both doubtful ones have no chapter in the catalog. Seven such classes have sure places (`cn:1589`, `1592`, `3432`, `3435`, `3442`, `6245`, `13330`), a sentence or two each: a verse or a phrase that the later chapter shares with an earlier one, or a passage he goes back to. The rule of 2026-12-28 took out all but `cn:3432`'s. Once the package has the later chapters they should be matched again.

The limits for `sure` are Torah Or's, 34 for Hebrew and 30 for Yiddish.

## Given a chapter: 143 classes

Most of the classes said only `דרך חיים חלק ד`, the number of the class and not of a chapter. By the owner's rule of 2026-12-24 ("the things which you can refile based on the transcript, you should refile based on the transcript"), each got the chapter its transcript reads: 123 in [`chasidut/data/overrides/pieces.json`](../../chasidut/data/overrides/pieces.json) and 20 in [`ytchassidus/data/overrides/pieces.json`](../../ytchassidus/data/overrides/pieces.json), each with the words and lines it rests on. The section's method is `transcript`, and `refiled.json` in each project keeps what the source said. An AI agent read the evidence; nobody has listened.

- A class that reads from two chapters is filed under the one it reads more of. The text page still follows it into the other.
- `cn:11395`, titled Tehillim 33, reads Derech Chaim chapter 7. Its title is changed, and so is that of `cn:6022`, `6031` and `14897`, which named the wrong chapter.
- `cn:1555` reads too little to tell, and is under chapter 15 because the classes before and after it are.
- `cn:7459` is not on Derech Chaim but on the hemshech וככה תרל"ז, and was taken out ([`chasidut/data/archive_map.json`](../../chasidut/data/archive_map.json)).
- unified had no subject for chapters 10 and 11, since no source names them; `section_count` 16 in `unified/data/vocab/works.json` adds them.
- With their chapters known, the rule that finds a year's course through a sefer (`pass_*`) found seven more, and Derech Chaim now stands by year on his own site.

**Probably uploaded twice**, and left as they are: `cn:13336` and `13371` have the same transcript, and `yt:5565` and `5767` look alike.

## Rebuild

As for Torah Or ([follow-torah-or.md](follow-torah-or.md#rebuild)), with `--book derech_chaim`.
