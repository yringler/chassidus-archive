# Follow along in Tehillim with Rashi

Where in Tehillim and Rashi a class is, second by second. The matching is the one built for Tanya ([follow.md](follow.md)), as it was used for the Rambam ([follow-rambam.md](follow-rambam.md)). This page has what is new, how accurate it is, and which classes were refiled.

The owner asked for it on 2026-12-27. It is on the reb-chaim-shalom site: one page for each chapter ([sites/docs/minisites/reb-chaim-shalom.md](../../sites/docs/minisites/reb-chaim-shalom.md#follow-along)). **The text is not in the repository**, as with the Rambam: `scripts/fetch.py` and `build_maamarim.py` make it in `work/`, which git ignores.

## The result (2026-12-27)

| | Classes tried | With sure places | None found |
|---|---|---|---|
| Hebrew | 939 | 925 | 14 |
| Yiddish | 7 | 6 | 1 |
| English | 19 | 12 | 7 |

**These counts are from before 2026-12-28**, when matches that were only a shared phrase were taken out: [follow-roles.md](follow-roles.md).

965 classes, 222 hours, of which 24.7 are sure reading, in 11,292 stays on a verse or on a comment of Rashi's. Nearly all the Hebrew and Yiddish classes are Reb Chaim Shalom Deitch's daily shiur in Tehillim with Rashi. The English ones are Rabbi Yossi Paltiel's; they were transcribed a second time by the Hebrew model (run `th1`, with 3 Yiddish classes that had no transcript: 14.1 hours, $0.03), as [follow-english.md](follow-english.md) explains.

**With nothing found.** Nine of the 14 Hebrew classes are filed under chapter 107. The two whose transcripts were read learn the Baal Shem Tov's commentary on it, whose words aren't here. The others with nothing found quote no verse for long enough, and six of the English ones are talks about Tehillim with no chapter in the catalog.

## The text

Sefaria's, from the package seforim-offline 0.3.0, 5,048 lines in 150 chapters: 2,527 verses and 2,521 comments of Rashi's.

| | Edition | License |
|---|---|---|
| The verses | Tanach with Ta'amei Hamikra (tanach.us) | Public domain |
| Rashi | Sefaria Vocalized Edition | CC0 |

- **A line is a verse, or one comment of Rashi's.** The comments stand after their verse, by the verse number that the package has for each (`at`). `verse` and `by` in the text say which it is, and `verses` in `data/tehillim-chapters.jsonl` has the line of every verse, so a page can be built without the text.
- **The trop is taken off** (`tehillim_parts.plain`). The fonts of the sites and the app don't have its signs. The vowel points stay.
- **The section** is `<sefer>/<chapter>` (`sefer_1/23`), the five books of the archive's ids and of the site's addresses.
- **Metzudas David and Metzudas Tzion are in the package, and are not matched or shown.** Reb Chaim Shalom does quote them. In the 60 classes below, matching with them too gives 97 stays on them, about a tenth of the time of all the stays. They would make each page about twice as long for that.

## How accurate

**The chapter.** Before the refiling below, 867 of the 928 Hebrew and Yiddish classes with a sure place and a chapter in the catalog read from that chapter. The other 61 mostly had the wrong number in their title. After it, 938 of 943, with the English ones.

**Against chance.** 60 random Hebrew classes (seed 5), 13.4 hours, matched with their own chapter and with as much text from other chapters:

| | Sure stays | Seconds |
|---|---|---|
| Their own chapter | 666 | 5,605 |
| The wrong text | 0 | 0 |

**Read against the transcript.** 45 random classes, one sure reading of each (seed 21). An AI agent compared the marked words with what the transcript has at that second. One class had no sure place. Of the other 44, 43 are plainly the same words, or Rashi told in the teacher's own words with Rashi's beside them. One is doubtful: `cn:6389`, chapter 104 verse 25, where he explains the verse and the mark is on Rashi's comment on it. Nobody listened.

The limits for `sure` are Torah Or's, 34 for Hebrew and 30 for Yiddish.

## Refiled: 58 classes

**The owner's rule of 2026-12-24** ("the things which you can refile based on the transcript, you should refile based on the transcript"), said of Likkutei Torah and Derech Mitzvosecha, was applied here too. The decisions, each with the words and verses read, are in [`chasidut/data/overrides/pieces.json`](../../chasidut/data/overrides/pieces.json) (57), with `section_method` `transcript`; what the site said is kept in `chasidut/data/refiled.json`. An AI agent read the evidence; nobody has listened.

- 45 read one other chapter, at least 40 words and five lines of it (or 90 words), and nothing of the chapter they were under. The number in the title is changed too. Many are one letter apart: קלא for קלה, עב for עט, צא for צז.
- 6 have the right chapter in their title, and only the site's folder was wrong: `cn:5457`, `6133`, `6148`, `6933`, `8837`, `10118`.
- 6 read less, or a title with more than one mistake, and were decided one by one: `cn:6680`, `6695`, `8307`, `9175`, `10856`, `11667`.
- `cn:7126` is chapter 1 of Igeres Hateshuva, by its title and by its words. It is under Tanya now ([`chasidut/data/archive_map.json`](../../chasidut/data/archive_map.json)), and fills the place that was missing in that year's course.

**Left as they were**, because they read too little of another chapter, or of two: `cn:5638` (filed under 24, reads 25 and 91), `cn:9265` (124, reads 105), `cn:9352` (58, reads one verse of 57), `cn:10745` (113, reads two of 135), `cn:11871` (100, reads one of 92). Three more read nothing of Tehillim, and seem to be on other things: `cn:7789` (60), `cn:10127` (104), `cn:11697` (7).

## Rebuild

As for Torah Or ([follow-torah-or.md](follow-torah-or.md#rebuild)), with `--book tehillim`.
