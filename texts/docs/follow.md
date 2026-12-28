# Where in the text a class is

`data/follow/` says, for each class on Tanya that has a usable transcript, which paragraph and which words of the printed text are being read, second by second. The Tanya mini-site uses it to follow along with the text. It is a machine's work, checked by reading and not by listening. The site shows Hebrew, Yiddish and English, with a notice that mistakes are to be expected and that the spoken shiur is the authority (`langs` in [sites/config/follow.json](../../sites/config/follow.json)).

The same matching on Torah Or: [follow-torah-or.md](follow-torah-or.md). In English classes, of every sefer: [follow-english.md](follow-english.md). This page's numbers are without them.

## The result (2026-12-23)

| | Classes tried | With sure places | None found | Transcript unusable | Hours of the timed classes | Of them, sure reading |
|---|---|---|---|---|---|---|
| Hebrew | 4,200 | 4,103 | 97 | 0 | 2,358 | 250 |
| Yiddish | 469 | 439 | 27 | 3 | 349 | 31 |

**These counts are from before 2026-12-28**, when matches that were only a shared phrase were taken out: [follow-roles.md](follow-roles.md).

42,287 stays on a paragraph, sure or not. The Tanya site shows 3,849 of the timed classes, 3,621 of them Hebrew; the rest are copies, or play from another file than the one timed.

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

`sure` is what a page may show. A stay is sure when its best hit scores at least 34 (Hebrew) or 26 (Yiddish), and it is next to the last sure place, or has six words behind it, or the next stay is beside it. A reading of fewer than 24 letters, about six words, is dropped: a page shows nothing rather than a guess, and most doubtful readings in the first samples were shorter than that. It costs about one reading in five.

**The scores against chance.** 20 classes a language were matched with their own chapter and with a wrong chapter of the same length, where every hit is a false one:

| | Score | Hits an hour, right chapter | Hits an hour, wrong chapter |
|---|---|---|---|
| Hebrew | 30 | 16.6 | 0.83 |
| | 40 | 13.4 | 0.25 |
| Yiddish | 26 | 12.1 | 0.24 |
| | 30 | 11.0 | 0.12 |

These classes were also used to choose the costs, so the true rates may be a little worse.

**Read against the transcript.** Random sure readings, from classes not used for the counts or the costs. An AI agent, not a person, compared the marked words with what the transcript has at that second. Nobody listened.

| | Shortest reading kept | Checked | Plainly the same words | Doubtful or wrong |
|---|---|---|---|---|
| Hebrew, the rule as it is now | 24 letters | 50 | 48 | 2 |
| Yiddish, the rule as it is now | 24 letters | 40 | 39 | 1 |
| Hebrew, before | 14 letters | 90 | 81 | 9 |
| Yiddish, before | 14 letters | 70 | 66 | 4 |

The limit was raised after the first samples, and the 50 and the 40 were drawn afresh after that.

What goes wrong, from those samples: a common phrase said for itself, and a teacher who retells a line in words close to it. What goes right includes lines that are hard to recognize in the transcript: "הלכך, גם בחינת המקום והזמן בטילים" is found where the transcript has "אם קילקור גם בחינש המוקוים והזמם בתהילים".

**The chapter.** Taking the chapter with the most words read, over the classes not used for tuning:

| | Classes | The catalog's chapter | The chapter beside it | Another chapter | The catalog gives none | No sure place |
|---|---|---|---|---|---|---|
| Hebrew | 4,098 | 3,738 | 107 | 68 | 89 | 96 |
| Yiddish | 366 | 300 | 16 | 3 | 21 | 26 |

Many of "another chapter" are classes that are filed under one chapter and read from several, or are filed wrongly:

## Classes that may be filed under the wrong chapter

In these the class reads at least 100 words of one chapter and has no sure place at all in the one the catalogs give. A mistake in the catalog is the likeliest reason; a file with another class's audio is another. Nobody has listened, and nothing in the catalogs was changed.

| Class | The catalogs say | It reads from | Words |
|---|---|---|---|
| `yt:5679` | likkutei_amarim:25 | igeres_hakodesh:25 | 692 |
| `yt:6213` | likkutei_amarim:5 | likkutei_amarim:2 | 606 |
| `rid:1004869` | shaar_hayichud:10 | shaar_hayichud:7 | 519 |
| `rid:1004870` | shaar_hayichud:11 | shaar_hayichud:7 | 513 |
| `rid:1004867` | shaar_hayichud:9 | shaar_hayichud:7 | 508 |
| `rid:1004863` | shaar_hayichud:8 | shaar_hayichud:6 | 475 |
| `cn:11692` | likkutei_amarim:17 | likkutei_amarim:15 | 460 |
| `cn:15042` | likkutei_amarim:12 | likkutei_amarim:14 | 454 |
| `rid:1004872` | shaar_hayichud:12 | shaar_hayichud:7 | 411 |
| `cn:8191` | likkutei_amarim:46 | likkutei_amarim:44 | 408 |
| `cn:8782` | igeres_hakodesh:17 | igeres_hakodesh:15 | 397 |
| `cn:13440` | igeres_hakodesh:1 | igeres_hakodesh:29 | 385 |
| `cn:13790` | likkutei_amarim:31 | likkutei_amarim:33 | 372 |
| `cn:9566` | likkutei_amarim:44 | likkutei_amarim:46 | 341 |
| `cn:278` | igeres_hakodesh:11 | igeres_hakodesh:26 | 332 |
| `yt:5675` | likkutei_amarim:25 | igeres_hakodesh:25 | 299 |
| `cn:13775` | likkutei_amarim:38 | likkutei_amarim:51 | 280 |
| `cn:14857` | igeres_hakodesh:2 | igeres_hakodesh:12 | 268 |
| `cn:1014` | likkutei_amarim:27 | likkutei_amarim:37 | 268 |
| `yt:5687` | likkutei_amarim:25 | igeres_hakodesh:25 | 258 |
| `cn:14140` | igeres_hateshuva:8 | likkutei_amarim:51 | 258 |
| `cn:14706` | igeres_hakodesh:1 | igeres_hakodesh:8 | 256 |
| `cn:372` | igeres_hakodesh:12 | igeres_hakodesh:7 | 255 |
| `cn:9573` | likkutei_amarim:44 | likkutei_amarim:46 | 233 |
| `cn:11861` | likkutei_amarim:31 | likkutei_amarim:29 | 231 |
| `cn:8667` | igeres_hakodesh:1 | igeres_hakodesh:10 | 222 |
| `cn:4760` | igeres_hakodesh:24 | igeres_hakodesh:22 | 221 |
| `yt:5164` | likkutei_amarim:46 | likkutei_amarim:48 | 220 |
| `cn:5867` | igeres_hakodesh:1 | igeres_hakodesh:5 | 208 |
| `rid:1045920` | likkutei_amarim:47 | likkutei_amarim:31 | 201 |
| `cn:8178` | likkutei_amarim:42 | likkutei_amarim:44 | 196 |
| `cn:46` | likkutei_amarim:39 | likkutei_amarim:29 | 191 |
| `yt:5652` | likkutei_amarim:24 | igeres_hakodesh:24 | 171 |
| `yt:5697` | likkutei_amarim:26 | igeres_hakodesh:25 | 170 |
| `cn:2575` | likkutei_amarim:48 | likkutei_amarim:46 | 134 |

## What is not known

- **He explains or he digresses?** Between two readings the data says nothing. A page may say "last read here", never "explaining this line".
- **Reading or quoting?** A line of Tanya quoted from memory looks the same as a line read.
- **The text is Sefaria's division** into paragraphs. The words are Kehot's.
- **When the text changes**, the places are moved into the new one by comparing the two, without the audio: [package.md](package.md).

## Rebuild

```
pip install numpy numba                                                       # numba only for speed, but all classes are out of reach without it
python3 texts/scripts/follow_build.py place --cache DIR --part 1/4            # and 2/4, 3/4, 4/4 at the same time; can be stopped and started again
python3 texts/scripts/follow_build.py write --cache DIR
python3 texts/scripts/test_follow.py
```

`place` downloads the transcripts it needs to DIR (145 MB) and takes about four hours of one processor's time. New transcripts: run both again; only classes that are new or whose transcript changed are placed. After a change in `follow.py` or in the costs, delete `DIR/placed` first. `learn` makes the two models again, and is needed only when the transcripts come from another model.

## To show a language

`langs` in `sites/config/follow.json`; each language is its own switch, and taking it out turns it off. Hebrew and Yiddish were put there on 2026-12-23, and English on 2026-12-25 ([follow-english.md](follow-english.md)). The owner decided that day that the transcript features go on with a clear notice, without waiting for someone to listen. That was said of the notes on Hebrew and English classes; applying it to this page, and to Yiddish, is a reading of it that the owner confirms by merging. A person listening to 30 random places would still tell more than any check so far.

`FOLLOW_LANGS=he,yi npm run build:data` (in `sites/`) shows it on your own machine without that. What the page does: [sites/docs/minisites/tanya.md](../../sites/docs/minisites/tanya.md#follow-along).
