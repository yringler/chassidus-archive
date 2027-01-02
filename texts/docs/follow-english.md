# Follow along in English classes

Where in the printed text an English class is, second by second, on Tanya, the Rambam, Torah Or and Likkutei Torah. The matching is the one built for Tanya ([follow.md](follow.md)), with nothing changed. This page has what makes it possible, and how accurate it is.

The owner asked for Reb Shloime Schwartzberg's Rambam classes on 2026-12-24, and the same day for all the other English classes on these sefarim.

## A second transcript, by the Hebrew model

An English class is transcribed by an English model, which writes the Hebrew the teacher reads in English letters. There is nothing in it to compare with the text. So these classes were transcribed again by the model for Hebrew. It writes what he reads in Hebrew letters, and turns much of the English around it into poor Hebrew. That second transcript is only for the matching: nothing shows it, and the notes are still made from the English one.

Both are in the list ([transcripts/data/files/](../../transcripts/data/files/README.md)), with `lang` `en` and `he`. `follow_build.py` takes the Hebrew one for a class whose spoken language is English, and the class's row says so: `lang` `en`, `by` `he`.

| Run | Classes | Hours | Cost |
|---|---|---|---|
| `rs1`: Reb Shloime Schwartzberg on the Rambam | 1,018 | 324 | $0.44 |
| `en1`: the others | 2,647, and 1 that failed | 1,130 | $1.31 |
| `enhe` and its trial `enhepilot` (2027-01-01 and 02): every other English class with an English transcript, whatever it is on | 6,201 | 3,870 | $4.84 |

After `enhe`, 9,905 of the 9,922 English classes with an English transcript have the Hebrew one too. **The matching below has not been run again with them**, so the counts on this page are without `enhe`. Of a random 39 of the trial's 40 classes, 14 had a sure place in one of the seven sefarim, 5 of them a strong one (a score of 80 or more).

## The result (2026-12-25)

| | Classes tried | With sure places | None found | Hours of the timed classes | Of them, sure reading |
|---|---|---|---|---|---|
| Rambam | 2,378 | 2,070 | 308 | 808 | 227 |
| Tanya | 1,204 | 1,075 | 129 | 424 | 33 |
| Torah Or | 44 | 43 | 1 | 46 | 6 |
| Likkutei Torah | 39 | 39 | 0 | 46 | 13 |

**These counts are from before 2026-12-28**, when matches that were only a shared phrase were taken out: [follow-roles.md](follow-roles.md).

Derech Mitzvosecha has no English classes. Tehillim has 19, added on 2026-12-27: [follow-tehillim.md](follow-tehillim.md).

- **Rambam.** Every class but Reb Berel Bell's on Sefer HaMitzvos, 306 of the 308 with nothing found: that is another work, whose text isn't here. All 1,009 sections have an English class.
- **Tanya** has much less reading in it: 8% of the time, against 28% on the Rambam. The teachers read a few words and explain at length, so the mark stands still for minutes, and a class has about four sure places. All 119 chapters have an English class.

## How accurate

**The chapter.** Where the catalog gives one:

| | Classes with a chapter and a sure place | Read from that chapter |
|---|---|---|
| Rambam | 2,000 | 2,000 |
| Tanya | 294 | 285 |
| Torah Or | 6 | 6 |
| Likkutei Torah | 24 | 22 |

Six of Tanya's nine read from the chapter beside theirs: `rid:11300`, `11514`, `11526`, `11527`, `2141`, `2147`. The other three have one paragraph each from a chapter further away, which looks like a quotation: `rid:11306`, `11347`, `11431`. The two on Likkutei Torah are `rid:47916` and `rid:48847`. **Nothing was refiled.** Another 781 Tanya classes have no chapter in the catalog and now have a sure place: 733 of them are Reb Manis Friedman's daily Tanya, filed by date.

**How much of a chapter is found.** In the first 266 of Reb Shloime Schwartzberg's classes that are on a chapter, 2,976 of its 3,532 halachos, 84%.

**Against chance.** Random classes, matched with as much text from chapters they are not on:

| | Classes | Hours | False sure stays |
|---|---|---|---|
| Rambam | 40 | 18.6 | 1 |
| Tanya | 60 | 25.2 | 0 |

**Read against the transcript.** Random sure readings. An AI agent compared the marked words with what the transcript has at that second. Nobody listened.

| | Checked | Plainly the same words | Doubtful |
|---|---|---|---|
| Rambam, Reb Shloime Schwartzberg | 40 | 39 | 1 |
| Rambam, the others | 20 | 19 | 1 |
| Tanya, Reb Yossi Jacobson mostly | 40 | 38 | 2 |
| Tanya, the others | 40 | 39 | 1 |

What is doubtful is mostly a line he translates and does not read: the model turns his English back into Hebrew, and that can come close to the text. The place is then right, and "reading" is not.

## Rebuild

A new English class needs a transcript by the Hebrew model first. That is a step of its own for every English class, after its English transcript is in the list: `cloud.py go --run enhe`, or under another name with the queue `bulk_queue.py named FILE --run enhe` writes ([transcripts/docs/run-from-cloud.md](../../transcripts/docs/run-from-cloud.md#english-classes-a-second-time)). Then, for each sefer:

```
python3 texts/scripts/follow_build.py place --book rambam --cache DIR --spoken en
python3 texts/scripts/follow_build.py write --book rambam --cache DIR --spoken en
```

Without `--spoken` both do every class of the book.
