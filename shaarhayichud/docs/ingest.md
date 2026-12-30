# How the Shaar HaYichud classes are brought in

2026-12-30, from `shaar_hayichud_snapshot` 1.20261230.1. The method is [linked/README.md](../../linked/README.md).

## What is taken

| Series in the source | Classes of | Id | Filed under |
|---|---|---|---|
| Shaar HaYichud | Rabbi Walters | 0 | the sefer |
| Original Series | Rabbi Walters | 127 | the sefer, chapters 1, 2 and 10: his first recording of what he later taught again |
| On the Essence of Chassidus | Rabbi Walters | 102 | Kuntres Inyana Shel Toras HaChassidus |
| Shaar HaYichud (Advanced) | Rabbi Markel | 37 | the sefer |

From each class: title, chapter, order, language, length, the address of its audio and of its page. From the package at build time: Rabbi Walters's study guide of the 54 chapters, as pages of the mini-site and as the notes of the classes it is made of, and the lists of topics of the other classes, as their outline.

The owner decided (2026-12-30) that the original recordings of chapters 1, 2 and 10 stand under "More", in a section "Original Series". In the data they are the round `original` (`data/rounds/`), and each site leaves them out of a chapter by that field.

## What is not

- **Series 75**, the unedited copies of chapters 1 to 10, which the source hides, and **73**, the unedited copies of 102.
- **Rabbi Markel's study guide.** The source keeps it off its public pages, and the package doesn't have it.
- **The transcripts.** They are not in the package.
- **An overlap check.** The owner owns both (2026-12-28).

## Title and chapter

The source has no field for a chapter: it is in the headings a class is under ("Chapter 3", "End Chapter 29 and 30") or in its own title. `chapters()` and `title()` in `scripts/build.py` read them, and no other code does. The nearest heading that names a chapter counts; a heading over many ("Chapters 1-4") doesn't.

| Method | Classes | Rule |
|---|---|---|
| `source` | 357 | the heading or the title |
| `timings` | 10 | the class has timings, and they show it reading other chapters |
| `hand` | 1 | the maamar "Keitz Sam LaChoshech": Maamarim Melukat, Tisha B'Av 5724, by what the class says at its beginning |
| none | 31 | the introduction, the cover page and the two addenda |

## Coverage

| Field | Classes | Hours |
|---|---|---|
| Speaker, language, work, series, order, length | 399 | 142.6 |
| Chapter or part of a sefer | 368 | |
| Notes | 328 | |
| Places in the text | 282 | |
| Date or year taught | 0 | 0 |

The names of the two teachers in Hebrew (וואלטערס, מרקל) are our spelling: the source has them in English only.

## The text

`scripts/text.py` takes the sefer from the package, 2,737 lines in 54 chapters, with the source's permanent line ids, which its timings name. It is the Neirot edition of 2023, through Sefaria, which states no license for it. Like the other sefarim but Tanya, its text is not in the repository: it is written to `texts/work/`, and only the list of chapters to `texts/data/`.

## A new version

```sh
python3 -I linked/scripts/package.py pin shaarhayichud     # the newest; or name a version
python3 -I shaarhayichud/scripts/text.py                   # the text first: the places name its lines
python3 -I shaarhayichud/scripts/build.py                  # prints the counts; stops on a series it doesn't know
python3 -I shaarhayichud/scripts/test_build.py
git diff --stat shaarhayichud texts
```

It takes seconds. Then `npm run build` and the checks in `sites/`. A new teacher goes into `drive-sync/data/new_speakers.json` and `SERIES` first.
