# How the Emunas classes are brought in

First on 2026-12-30, from the package `emunas_snapshot`; since 2026-12-31 from what [app-data.emunas.com](https://app-data.emunas.com/v1/manifest.json) serves, read anew at every build. The method is [linked/README.md](../../linked/README.md). The counts below are of the committed rows.

## What is taken

The two Tanya series of the source's catalog, `tanya-en` (42) and `tanya-yi` (62). From each class: title, chapter, order, language, length, the address of its audio and of its page. From the notes: the summary, the outline, the questions with their answers and the stories, in English and Hebrew.

## What is not

- **His other shiurim.** The owner asked for the Tanya classes.
- **The write-up, key points, insights, takeaways and list of sources** of each class, and all notes in Yiddish. The archive's class page has no place for them. The class links to its page on Emunas, which has them.
- **Notes the source marks as less sure** (`soft`).
- **The improved audio.** Emunas also has a version of the sound improved by a model. The archive plays originals only.
- **The transcripts.** They are not in what it serves.
- **An overlap check.** The owner said it isn't needed (2026-12-28). The archive's 21 other recordings of his (speaker 184, from Heichal Menachem) are farbrengens, none on Tanya.

The archive's own machine notes on Yiddish classes are held back until the owner decides on them. These are shown, because Emunas already publishes them.

## What Emunas changed

2026-12-31: Emunas put four English classes on the chapter heard in the recording: 30 on 13, 38 on 18, 39 on 19 and 40 on 25. Three of them had their chapter from `chapters_hand.json`, read off the stray number in the title, which was wrong; those entries are gone. It also left out the Yiddish class on chapter 34 (`yi-tanya-2-17`): the owner listened, and it is too hard to make out. Chapter 34 has no Emunas class now.

## Which chapter a class is on

The source gives a chapter (`perek`) for 100 of the 104. It is text ("י״ז וי״ח"), read by `chapters()` in `scripts/build.py`, which stops on anything it doesn't know. Then:

| Method | Classes | Rule |
|---|---|---|
| `source` | 90 | the source's chapter |
| `timings` | 10 | the class has timings, and they don't fit the source's chapter: every chapter with at least 5 lines read counts, and a chapter of which no line is read goes |
| `hand` | 4 | the source leaves it empty; `data/chapters_hand.json` says what each was read from. In three the chapter's letter had slipped into the middle of the printed title |

Weak spots: a class with no timings keeps the source's chapter even where that is one off, which the timed classes show does happen. 56 classes have no timings.

## Coverage

| Field | Classes | Hours |
|---|---|---|
| Speaker, language, work, chapter, series, order, length | 104 | 79.8 |
| Notes | 104 | |
| Places in the text | 48 | |
| Date or year taught | 0 | 0 |

The source gives no dates. The places are 440 stays on paragraphs, from 974 readings of lines; all of them are lines of the text in `texts/data`, since both projects take Tanya from `seforim-offline`, whose line ids don't change.

## When something changes there

Nothing has to be done here: `sites.yml` takes it ([linked/README.md](../../linked/README.md#online-emunas)). To commit the rows as they are now, or to see why a build stopped:

```sh
python3 -I linked/scripts/package.py fetch emunas
python3 -I emunas/scripts/build.py                  # prints the counts; stops on a class with no chapter
python3 -I emunas/scripts/test_build.py
git diff --stat emunas
```

It takes seconds. A class the source gives no chapter stops the build: give it one there, or in `chapters_hand.json`. Then `npm run build` and the checks in `sites/`.

When the text of Tanya changes, `texts-update.yml` runs `build.py` again. If a line the classes read is gone, it stops: Emunas has to publish timings in the new text first.

`unified/scripts/class_names.py` is not run on these: it names the classes of series that repeat one title, and here every class has its own.
