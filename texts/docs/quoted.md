# What the English classes read and quote

`data/quoted/` says where the words of a printed sefer are said in an English class, whatever the class is filed under. `data/follow*/` answers another question: where a class is in the sefer it is known to be on. Nothing shows this data yet.

It was made on 2027-01-02, after every English class had a transcript by the Hebrew model ([follow-english.md](follow-english.md)). The coordinator of the project asked for it; the owner has not decided what to use it for, or whether to add Tanach.

## The result

| | Classes | With a place | With a strong place (score 80 or more) |
|---|---|---|---|
| All English classes with a Hebrew-model transcript | 9,766 (5,313 h) | 4,813 | 4,016 |
| Of them, the 6,063 that had no such transcript before 2027-01-01 (3,832 h) | 6,063 | 1,597 | 894 |

Of those 894, 398 have no sefer in the catalog, 124 are filed under a work that isn't here, and 372 under one that is. 581 of them have a strong place in Tanya, 147 in the Rambam, 92 in Derech Mitzvosecha, 53 in Likkutei Torah, 43 in Torah Or, 9 in Tehillim and none in Derech Chaim (a class can have several). In 271 the strong readings come to two minutes or more: those are likely classes *on* that text. **Nothing was refiled.**

## What is derived, from what

| | |
|---|---|
| **From** | `segments[].wt`, the word times of the Hebrew-model transcripts, and the texts of the seven sefarim in `scripts/books.py` |
| **To** | `data/quoted/places-*.jsonl` and `classes-*.jsonl`; columns in [../data/README.md](../data/README.md) |
| **By** | `scripts/quoted.py`, tests in `scripts/test_quoted.py`. No language model |
| **Why from text** | No source says what a class quotes, and many have no sefer at all |

**The rule.** Runs of 8 letters that are in at most 4 paragraphs of a sefer are looked up in the class. Where two different runs of one paragraph are said within 10 seconds, that paragraph and its neighbours are aligned with the two minutes before and after, by the matching of [follow.md](follow.md) with its scores and its rule of 24 letters. Places that score 50 or more are kept. Where several texts have the same words, the best match stands and `also` names the others.

Aligning every class with whole chapters finds the same: on 62 classes, every chapter it gave a score of 50 or more was found here too, with the same score but for one long reading (284 here, 382 there), in a tenth of the time.

## How far to trust it

- **By chance:** 120 random classes (67 h) against the same texts with the words of each paragraph in reverse order gave 1 place, with a score under 60. In the real texts they gave 405.
- **Read against the transcript** (by an AI agent; nobody listened): of 24 random places with a score of 80 or more, all 24 are the printed words. Of 12 from 50 to 79, 11 are.
- **Against the catalog:** of 3,494 classes that are filed under exactly one of these sefarim and have a strong place, 3,485 have one in that sefer.
- **The words are right, the source may not be.** Below 80 many are a verse, a Mishnah or a piece of davening that the sefer itself quotes: `yt:10785` says the brocha of the Haggadah, and is given the Rambam's Hilchos Chametz u'Matzah. Until Tanach and the rest are here, a place under 80 says "these words are in that sefer", not "he quotes that sefer".
- **What is missed:** whatever is said only in English, quotations of under about six words, and every sefer that isn't here.

## Rebuild, and adding a sefer

```
pip install numpy numba
python3 texts/scripts/fetch.py && python3 texts/scripts/build_maamarim.py          # the texts
python3 texts/scripts/quoted.py find  --cache DIR                                 # two to three hours on 4 cores; goes on where it stopped
python3 texts/scripts/quoted.py write --cache DIR
python3 texts/scripts/quoted.py chance --cache DIR --classes 120                  # how much is chance
```

**A new sefer** (Tanach, say) needs a class in `books.py`, and then only `find --book tanach` and `write --book tanach`: the rows of the others stay, and `write` settles which text each stretch goes to. After that, look at the counts of `also`: a verse that Tanya quotes should go to Tanach. **New classes** are found by running both again with the same DIR; with an empty DIR everything is done again. When a text changes, `find` sees it by `text_id`.
