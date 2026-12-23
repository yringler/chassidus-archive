# Where in the text a class is

`data/follow/` says, for each class on Tanya that has a usable transcript, which paragraph and which words of the printed text are being read, second by second. The Tanya mini-site uses it to follow along with the text. It is a machine's work, checked by reading and not yet by listening, and the sites show a language only after a person who understands it has listened (`langs` in [sites/config/follow.json](../../sites/config/follow.json)).

## What is derived, from what

| | |
|---|---|
| **From** | `segments[].wt`, the word times in the transcripts ([transcripts/data/README.md](../../transcripts/data/README.md)), and `text` in `data/tanya-*.jsonl` |
| **To** | `data/follow/visits-*.jsonl`: this stay on this paragraph, these characters, from this second to this one |
| **By** | `scripts/follow.py` (the matching) and `scripts/follow_build.py` (which classes, which chapters, what is sure). No language model |
| **Why from text** | No source says where in the chapter a teacher is. The catalogs stop at the chapter |

A chapter's place in the data is not changed by this. Where the words lead to another chapter than the catalog's, `catalog_agrees` is `false` and nothing else is done: that is a list for a person to look at.

## Why the plain comparison fails

A teacher reads three words of Tanya, translates them, reads three more, goes back, and quotes a verse from somewhere else. The transcript model does not know the text, so it writes what it hears: in a class with Ashkenazi pronunciation, "מבחינת" comes out as "מבחינס" and "ומלתם את ערלת" as "ומלתם את עורלת". In Yiddish classes words are cut in other places altogether. Comparing words finds little.

So both sides become strings of consonants:

1. **Letters.** Points, final forms and spaces go. So do the letters that spelling adds or leaves out at will: ו and י in Hebrew, and also א ה ע in Yiddish.
2. **What a letter proves.** `model-he.json` and `model-yi.json` count how each printed letter comes out in the transcripts (ת is often written ס) over matches beyond doubt in 60 classes a language. A pair of letters is worth the log of how much likelier it is when that letter is being read than otherwise. The letters of one word are together worth no more than the word: "של" is said all day and proves nothing.
3. **`hits`.** The best local alignments of the class with the text (Smith and Waterman's method, with a cheap long gap on the spoken side, because the teacher stops to explain). A gap of about 30 words ends one.
4. **`chain`.** The set of hits that holds together best over the class. Going on from the last place costs little, going back a little more, a jump most. That is what keeps a verse quoted in passing from moving the place.
5. **`readings`.** The chosen hits, letter by letter, cut at pauses of 6 seconds. That gives the words and their times.

**Which chapters are tried:** those the catalogs give, the ones before and after each, and the three with the most rare runs of five letters in common with the class. So a class with a wrong or missing chapter can still be placed.

## How sure

`sure` is what a page may show. A stay is sure when its best hit scores at least 34 (Hebrew) or 26 (Yiddish), and it is next to the last sure place, or has six words behind it, or the next stay is beside it. A reading of fewer than 14 letters is dropped: in the samples, errors were nearly all scraps of one or two words that are common everywhere.

**The scores against chance.** 20 classes a language were matched with their own chapter and with a wrong chapter of the same length, where every hit is a false one:

| | Score | Hits an hour, right chapter | Hits an hour, wrong chapter |
|---|---|---|---|
| Hebrew | 30 | 16.6 | 0.83 |
| | 40 | 13.4 | 0.25 |
| Yiddish | 26 | 12.1 | 0.24 |
| | 30 | 11.0 | 0.12 |

These classes were also used to choose the costs, so the true rates may be a little worse.

**Read against the transcript.** Random sure readings, from classes not used for the counts or the costs, after the rules above were fixed: the marked words and what the transcript has at that second were compared by an AI agent, not by a person, and nobody listened.

| | Checked | Plainly the same words | Doubtful or wrong |
|---|---|---|---|
| Hebrew | 50 | 46 | 4 |
| Yiddish | 40 | 37 | 3 |

What goes wrong, from those samples: a common phrase said for itself ("הכל בכתבי האר״י", in the middle of talk about the Arizal), and a teacher who retells a line in words close to it. What goes right includes lines that are hard to recognize in the transcript: "הלכך, גם בחינת המקום והזמן בטילים" is found where the transcript has "אם קילקור גם בחינש המוקוים והזמם בתהילים".

**The chapter.** Taking the chapter with the most words read, over the classes not used for tuning:

(filled in with the data)

## What is not known

- **He explains or he digresses?** Between two readings the data says nothing. A page may say "last read here", never "explaining this line".
- **Reading or quoting?** A line of Tanya quoted from memory looks the same as a line read.
- **The English classes** have no rows: their transcripts spell Hebrew in English letters. A Hebrew transcript of the same class would do.
- **The text is Sefaria's division** into paragraphs. The words are Kehot's.

## Rebuild

```
pip install numpy numba                                                       # numba only for speed, but all classes are out of reach without it
python3 texts/scripts/follow_build.py place --cache DIR --part 1/4            # and 2/4, 3/4, 4/4 at the same time; can be stopped and started again
python3 texts/scripts/follow_build.py write --cache DIR
python3 texts/scripts/test_follow.py
```

`place` downloads the transcripts it needs to DIR (145 MB) and takes about four hours of one processor's time. New transcripts: run both again; only classes that are new or whose transcript changed are placed. After a change in `follow.py` or in the costs, delete `DIR/placed` first. `learn` makes the two models again, and is needed only when the transcripts come from another model.

## To show a language

1. A person who understands it listens to random places (30 are enough to see whether it is good).
2. Add the language to `langs` in `sites/config/follow.json`, and build.

`FOLLOW_LANGS=he,yi npm run build:data` (in `sites/`) shows it on your own machine without that. What the page does: [sites/docs/minisites/tanya.md](../../sites/docs/minisites/tanya.md#follow-along).
