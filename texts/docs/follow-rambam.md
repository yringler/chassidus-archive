# Follow along in the Rambam

Where in the printed Mishneh Torah a class is, second by second. The matching is the one built for Tanya ([follow.md](follow.md)), as it was used for Torah Or ([follow-torah-or.md](follow-torah-or.md)). This page has what is new, how accurate it is, and what can't be followed.

The owner asked for it on 2026-12-24. It is on the rambam site: one page for each chapter ([sites/docs/minisites/rambam.md](../../sites/docs/minisites/rambam.md#follow-along)). **The text is not in the repository**, as with Torah Or: `scripts/fetch.py` and `build_maamarim.py` make it in `work/`, which git ignores.

## The result (2026-12-24)

| | Classes tried | With sure places | None found | Hours of the timed classes | Of them, sure reading |
|---|---|---|---|---|---|
| Yiddish | 1,115 | 1,059 | 56 | 508 | 132 |

**These counts are from before 2026-12-28**, when matches that were only a shared phrase were taken out: [follow-roles.md](follow-roles.md).

These are all the Yiddish classes on the Rambam that have a full transcript: 1,018 of Reb Elazar Nisan Rubin's, chapter by chapter through the whole work, 96 from the @chassidus channel and one of Reb Yoel Kahn's. 16,497 stays on a halacha, 41,780 sure readings. Every one of the 1,009 sections has at least one class that reads from it. Of the 56 with nothing found, 55 are from the channel and one is a siyum (`rid:3345`).

The English classes, 2,378 of them, were added a day later: [follow-english.md](follow-english.md). The numbers here are without them.

## The text

Sefaria's, from the package seforim-offline 0.2.0. 15,895 paragraphs in 1,009 sections. A paragraph is one halacha.

| | Sections | Edition | License |
|---|---|---|---|
| The chapters, with vowel points | 1,005 | Torat Emet (363 and 370) | CC-BY-NC |
| The introduction: the giving of the Oral Torah, the positive commandments, the negative ones, and the contents | 4 | Wikisource | CC-BY-SA |

Sefaria doesn't have the introduction in Torat Emet's edition. A section of another edition than the book's says so in `edition`, and its page gives that credit.

**Nothing is looked for in the text.** A section is `<book>/<halachos>/<chapter>`, by Sefaria's own numbers, and `scripts/rambam_parts.py` pairs the 84 halachos with the archive's `sec:` ids by hand. One chapter has no id: the fifth of the Order of Prayer, which the classes count as four.

**The Haggadah is missing.** Sefaria doesn't have נוסח ההגדה, which the Rambam puts after chapter 8 of Chametz uMatzah. Two recordings are on it, `rid:17025` (titled "פרק ט") and `rid:49066`, of nearly the same length and probably the same class. Both show only what they quote from chapters 7 and 8.

## How accurate

**The chapter.** 1,016 classes from the archive's own sources have a chapter in the catalog and a sure place. **All 1,016 read from that chapter.** There was nothing to refile.

**Against chance.** 40 random classes, 18.7 hours, matched with their own chapter and with as much text from other books of the Rambam:

| | Sure stays | Seconds |
|---|---|---|
| Their own chapter | 513 | 17,761 |
| The wrong text | 0 | 0 |

In the real run a class has all the chapters of its halachos to choose from, so there is more room for chance than this shows.

**Read against the transcript.** 40 random sure readings (seed 21). An AI agent compared the marked words with what the transcript has at that second: 39 are plainly the same words. One is doubtful (`rid:17031`, Shofar, Sukkah veLulav 5:19), where the teacher is retelling the halacha. Nobody listened.

The limit for `sure` is Torah Or's, 30 for Yiddish.

## Channel classes that have no chapter in the catalog

41 classes from the channel are filed under the Rambam or under Beis HaBechirah with no chapter, and have a sure place. **Nothing was changed.** These read enough, or are filed closely enough, to be given a chapter:

| They read from | Classes |
|---|---|
| Beis HaBechirah 1 (Reb Leibel Altein) | `yt:5313`, `5323`, `5330`, `5332`, `5337`, `5340`, `5344`, `5346`, `5353`, `7427`, `7430`, `7445`, `7455`, `7469`, `7499`, `9394`, `12213`, `12228`, `12229`, `12240` |
| Beis HaBechirah 5 (Reb Leibel Altein) | `yt:12215` |
| Beis HaBechirah 2 and 6 (Reb Yakov Peretz Bluming) | `yt:7502`, `yt:12211` |
| Keilim 8, Melachim 1 (Reb Yakov Peretz Bluming) | `yt:11789`, `yt:11768` |

The other 16, all Reb Yakov Peretz Bluming's, quote a line or a few, 5 to 74 seconds of a class. That says what was quoted and not what the class is on: `yt:11410`, `11626`, `11761`, `11774`, `11810`, `11833`, `11906`, `11936`, `12003`, `12019`, `12063`, `12070`, `12426`, `12506`, `12524`, `12638`.

## Rebuild

As for Torah Or ([follow-torah-or.md](follow-torah-or.md#rebuild)), with `--book rambam`.
