# Study guides

For whoever writes, checks or shows one. A study guide turns one teacher's series of classes on one text into pages to read, find one's way in and print, where every paragraph leads to the second of the recording it came from. It is there to connect a learner to the class, not to replace it. Plan: [plan.md](plan.md#2-what-people-get), feature 10.

**State (v0.1, 2026-12-23):** the first guide is written: Basi LeGani 5711 as taught by Reb Chaim Shalom Deitch (nine Hebrew classes, 5.7 hours, `rid` 1004111–1004119), nine chapters in English and Hebrew. Chapter 4 came first and settled the format, because in `shaar-hayichud-sections` about 45 chapters were rewritten when rules changed late. Every chapter was compared with its transcripts by an agent that did not write it. Nobody has listened yet. The shape comes from a UX review of that project's guides and of this one's material.

**Why this series first:** it goes through the whole maamar in order, all nine classes have a reading, and the maamar is learned for 10 Shevat (January 18).

## The files

In the private repository, until a person has listened: `guides/<guide_id>/guide.json` and `chapter-NN.json`. Nothing in a guide goes on a site or in this repository before that. `*` is a pair, `_en` and `_he`, that says the same.

| Level | Fields |
|---|---|
| Guide | `guide_id`, `teacher_id`, `piece_sid`, `title*`, `line*`, `overview*`, `text_links[]` (`site`, `url`), `classes[]` (`qid`, `n`, `audio_sha256`, `audio_url`, `title*`), `chapters[]`, `review_state` |
| Chapter | `n`, `title*`, `line*`, `overview*`, `text_links[]`, `class_seconds`, `covers[]` (`qid`, `s`, `e`: the part of each class this chapter takes up, since a class can end one chapter and begin the next), `questions[]` (`q*`, `section_id`), `terms[]` (`term_id`, `term*`, `gloss*`), `sections[]`, `made`, `review_state` |
| Section | `section_id`, `ord`, `on_text`, `title*`, `summary*`, `in_maamar*`, `opening_words_he`, `opening_words_method`, `audio[]`, `blocks[]` |
| Block | `block_id`, `ord`, `kind`, `title*` (mashal, story), `question*` (question), `text*`, `whose[]`, `source*`, `audio[]`, `begins_class` |
| Audio | `qid`, `s`, `e`, `role` (`main`, or `again` for a second telling), `quote` |
| Private, never published | `omitted[]` (`qid`, `s`, `e`, `reason`, `note`), `flags_handled[]`, `notes[]`, and every `quote` |

- `kind`: `explanation`, `question`, `mashal` (also a worked example), `story`, `practice`, `aside`.
- `whose`: `source` (the text taught), `teacher`, `rebbe` (any Rebbe he quotes; the text says which), `other`, `unclear`.
- `opening_words_he`: the first words of the printed text the section explains. At most six, taken from print (`print:chabadlibrary`), never from the transcript; null until the print has been checked.
- **What a player may play:** a block's `audio`, from `s` to `e`, stopping at `e`. A section's `audio` says where the section is, and may run across stretches that were left out: use only its start, or play the clips of its blocks.
- Ids are words, given once and never used again for something else.
- `text` may hold `*italics*` for a transliterated term, and nothing else.

## Writing one

Start from the saved results of the classes: the outline gives the sections, the moments the blocks, the flags what to keep out. Then write from the transcript. The results are a map; a guide needs the steps between.

1. **The text's chapters are the order**, and inside a chapter the order of the class. A story stays where he told it. A stretch of about four minutes or more away from the text is its own section with `on_text` false.
2. **One block is one thought**, 40 to 110 words, a story up to 150. A chapter has 3 to 8 sections and up to 1,900 words. A page shows one section open.
3. **`in_maamar`** says what the text itself claims, as this class teaches it. The blocks are the class. Never fill in from the printed text or from memory: the print settles a misheard word, a name or a date he said, and nothing else.
4. **Write the text as it may be published.** Leave out what a reading flagged `trim`, or write around it, and say so in `flags_handled`. Nothing from a stretch on `hold`.
5. **Name the teacher** when a "he" could be read as the Rebbe or as G-d.
6. When a voice cannot be told apart, write "someone in the class".
7. **Everything he taught is in a block or in `omitted`**, with a reason: `logistics`, `reading`, `repetition`, `unclear`, `sensitive`, `personal`, `other`.
8. A set phrase the transcript garbles the same way each time is read by its commonest form, and noted in `notes` if anything rests on it.
9. The questions at the top are the ones a learner would ask, and each opens the section that answers it. No quizzes.
10. The rest is as in [format.md](format.md#3-writing-rules).

For the times, give the second marks of the first and last line used. `guide.py fill` turns them into the start of the first line and the end of the last, and copies the opening words into `quote`. An entry that has a `quote` is left alone: to change a time, remove the `quote` and give second marks again.

```bash
python3 -I annotations/scripts/guide.py fill    <chapter.json> <transcripts folder>
python3 -I annotations/scripts/guide.py check   <chapter.json> <transcripts folder> <results folder>
python3 -I annotations/scripts/guide.py preview <chapter.json or guide.json> <page.html>
```

With `guide.json`, `preview` makes one file of the whole guide: a front page with the chapters, stories, meshalim and terms, then one chapter at a time on the screen, and all of it in print.

The checker finds missing languages, times outside the class, class that nothing mentions, and flags nobody dealt with. It cannot tell whether a block is true. So a second agent, which did not write the chapter, compares every block with the transcript, and then a person listens.

**What that second reading found.** Hardly a chapter passes untouched, so do not skip it:

| | Blocks | Wrong claim, speaker or place | Smaller fix | Right |
|---|---|---|---|---|
| Chapter 4 | 26 | 5 | 14 | 7 |
| The other eight | 127 | 10 | 91 | 25 |

(One block had only a time to correct.) The faults that came back most, to look for while writing:

- **A question told as an answer.** Someone in the class asks, and the block states it as taught. Read on to what is answered.
- **A hedge dropped.** "I heard", "I think", "I don't remember where" belong in the text, not in `notes`.
- **The point of a story missing**, because he says it a few lines after the story ends.
- **A section with no block for its own main point**, usually because that stretch was marked `repetition` or `reading` in `omitted`. Read those stretches again before finishing.
- **English and Hebrew that say different things**, most often in a title or a summary.
- **A clip that starts late or runs into the next subject.** End on the last line used.
- **A title that says more than its section.**

All were corrected in both languages. The corrected parts of those eight chapters were then checked once more (154 items): none wrong, 24 with a small fix, half of them in the clips. Several clips played a name or a remark that the text had left out on purpose, so check the clip as well as the words.

Words that rest on a garbled line, and names nobody could confirm, are listed in each chapter's `notes` with the time to listen at.

## On the sites

Agreed with the thread that places the transcript features: a guide lives on its teacher's mini-site, here `/reb-chaim-shalom/guides/basi-legani-5711/`, with a page for each chapter and one page for print. A teacher without a mini-site gets it under the course on the series site. The course, the maamar's page and each recording link to it. The page prints fields and decides nothing.
