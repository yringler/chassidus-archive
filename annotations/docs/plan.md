# Plan: what we make from the transcripts, and how

2026-12-22. **[V]** checked in the data or in documentation, **[P]** measured in a pilot, **[E]** estimate. Counts marked † cover Heichal Menachem and otzer only. Field names, paths and rules for builders are in [format.md](format.md).

## 1. In short

1. **People get moments, not transcripts.** A moment is a stretch of a recording: when it starts and ends, what happens there, what it is about. Summaries, chapters, story lists and search all come from that.
2. **Each recording is read once, carefully, and everything found is written down.** Matching to our ids, tables, pages and search are code, run later and as often as we like.
3. **Then one read per subject.** For a maamar, a chapter, a story or an idea, an agent reads the stored results of every teacher and writes the page that sets them side by side. It never goes back to the transcripts.
4. **Raw results are private. The public repository gets a filtered copy.**
5. **A notice, not a gate.** Hebrew and English are published with a notice on every page that shows them: AI, a best effort, expect mistakes, the spoken shiur is the authority (owner, 2026-12-23, decision 8 in section 9). Until then the rule was that someone listens first. Yiddish waits for the owner's word.
6. **Settle the instructions first.** A mistake in them costs the whole archive again. A late start costs a few days.

## 2. What people get

| # | Feature | For whom |
|---|---|---|
| 1 | **Class card**: what the class teaches, in English and Hebrew, and the questions it answers. 11,155 recordings have titles of two words or fewer **[V]** | everyone |
| 2 | **Timed outline**: tap a part to jump there. About 7,000 recordings run over an hour **[V]** | everyone |
| 3 | **One maamar, all its teachers side by side**: on each passage, what each one asks, answers and adds, and his mashal, each a tap from the audio. 359 maamarim and sichos have two or more teachers (4,087 h) and 187 have three or more (2,924 h) **[V]†**. The same for each chapter of Tanya | bochurim, teachers |
| 4 | **Search that opens at the right second**, across languages: an English search finds a Yiddish class | everyone |
| 5 | **Stories and meshalim**: who it is about, what it teaches, who told it and from whom, first-hand accounts, "told by nine teachers" | farbrengens, teachers, families |
| 6 | **Daily companion**: "Rabbi X on today's Tanya" in three lines. One daily English Tanya series is 743 classes in only 173 h **[V]** | daily learners |
| 7 | **Notes on Yiddish classes, in English and Hebrew**, condensed, every paragraph tied to the audio ([notes.md](notes.md)). 866 of 1,026 maamarim and sichos have no English class **[V]†** | English speakers, and Hebrew readers who don't know Yiddish |
| 8 | **Pages for ideas** (bittul, dirah b'tachtonim): where each teacher spends longest on it | learners, teachers |
| 9 | **Follow along with the text**: the class is now at this line. Tanya first (built 2026-12-23, Hebrew and Yiddish on, with a notice: [follow.md](../../texts/docs/follow.md)) | bochurim |
| 10 | **Full study guides**, as in shaar-hayichud, for a few series | serious learners |
| 11 | Word-for-word search in Hebrew and English | researchers |

Saving, sharing and printing a moment needs no model and can come with the first pages.

**A better catalog comes before 3, 5 and 8**, which depend on it: missing maamar, parsha, occasion and part order, copies found, wrong titles caught.

**The Rebbe's own farbrengens** (5,842 recordings, 2,382 h **[V]**) are a separate track: a map of each tape (a sicha begins, a niggun, a maamar begins) with links to the published text. No summaries of his words from a machine transcript.

**Not doing:** anything in the voice of the Rebbe or a teacher; halachic or medical answers; synthetic voices; raw transcripts on pages; quizzes; a machine ranking of teachers; a statement that two teachers disagree; "the Rebbe on X" pages made from retellings; a separate page for every moment (the archive uses 54,474 of 100,000 allowed files **[V]**).

**Answers to questions** were on that list until the owner asked for them (2026-12-28; the build approved 2026-12-30): written from the published notes only, each claim linked to its place in a class, for people who signed in, up to $10 a month. The rest of the list holds for them too ([../../sites/apps/search/README.md](../../sites/apps/search/README.md)).

## 3. What the pilot showed

Three English classes from another project, about two hours, with clean transcripts. None of that project's unpublished text is here.

**Usage:** measured in the real run on 2027-01-01, about 105,000 tokens for an hour of audio; what that is of a week's usage, and how to size a run, is in the [runbook](runbook.md#what-reading-costs-and-how-to-size-a-run). The first estimate, from the trials **[P]**: about 108,000 tokens and two minutes of one agent's time for an hour of audio. At that rate the archive (31,600 h) is about 3.4 billion tokens and 1,050 agent-hours. Hebrew-script text and the second language cost more: the [fourth trial](#the-fourth-trial-hebrew-beside-the-english-and-the-printed-chapter) makes it about 4.6 billion. The usage allowance is the limit, not time.

**Accuracy [P]:** two other agents checked every item against the transcripts, and against the printed text where there was one. Nobody listened to the audio.

| | Checked | Fully right | Partly wrong | Wrong |
|---|---|---|---|---|
| Outline sections | 34 | 25 | 9 | 0 |
| Moments | 34 | 27 | 7 | 0 |
| Citations: a source really is referred to | 46 | 41 | 5 | 0 |
| People | 17 | 17 | 0 | 0 |
| Cards | 3 | 0 | 3 | 0 |

- Nothing was invented. Of 31 exact places given for sources, none was found wrong: 12 were confirmed against a text and 2 could not be checked. The rest were judged from the transcript or from memory.
- Two of three cards misstated how much of a chapter was covered.
- One class yielded 2 of the 10 meshalim that an existing study guide has for it.
- The prose was accurate and dull: it described the class ("the teacher explains") instead of saying what it teaches.
- Two gists toned down a hard statement.

The format and writing rules answer each of these.

### The second trial: revised instructions, two models

The same three classes, with instructions v0.1, read once by Opus and once by Sonnet. For each class another agent compared the two against the transcript without knowing which was which **[P]**:

| Fully right | Opus | Sonnet |
|---|---|---|
| Outline sections | 32 of 35 | 19 of 31 |
| Moments | 88 of 101 | 43 of 66 |
| Citations | 47 of 48 | 34 of 35 |
| Sensitive remarks flagged rightly (7 needed) | 7 | 1 |
| Meshalim in the existing guide, as their own row (10) | 8 | 6 |

- Neither invented anything. All three judges preferred Opus.
- The new instructions fixed the meshalim: the first pilot had 2 of 10.
- **Sonnet's serious fault is the flags.** What nobody flags is published. Its other faults were lessons turned around or too weak, and loose times.
- Both marked too many moments as standing alone, and wrote long summaries.
- Usage is about the same for an hour of audio: 130,000 tokens for Opus, 110,000 for Sonnet, more than the first pilot because more is written.

Instructions v0.2 answer these. One run of Sonnet on the class where it had flagged nothing then flagged both remarks, and marked 4 of 16 moments as standing alone, down from 10 of 20. That is one class it was tuned on, not a test. Hebrew has not been tried yet.

### The third trial: Yiddish, stories and farbrengens

Seven recordings from the owner's `rabbigoldsteinstories` repository, with instructions v0.2 (2026-12-22): three Yiddish Tanya classes, one of them 108 minutes and read in two parts, Yiddish stories, a short Yiddish class for children, an English farbrengen and an English live rally. Opus read all seven. Agents checked every item against the transcripts, not the audio **[P]**:

| Opus, 7 recordings | Items | Fully right |
|---|---|---|
| Outline sections | 74 | 63 |
| Moments | 158 | 137 |
| Citations | 183 | 178 |

**Opus or Sonnet in Yiddish.** Two of the Tanya classes were read by both, and compared by an agent that did not know which was which:

| Fully right | Opus | Sonnet |
|---|---|---|
| Outline sections | 23 of 24 | 19 of 29 |
| Moments | 51 of 54 | 24 of 35 |
| The judge would publish it after a sample is heard | 2 of 2 | 0 of 2 |

- **Yiddish is read by Opus.** Sonnet built false points on misheard words, turned a mashal around, and once wrote G-d where the teacher spoke of the Rebbe. Such errors read smoothly, so listening to a sample may not find them. It used as many tokens as Opus.
- **The main fault, in Opus too, is a misheard word** taken as written, or passed over. Many are words of the text being taught.
- **The second is who said it:** which Rebbe, who told the story, whether an idea is the teacher's own.
- Splitting works: nothing was lost or doubled at the join. But that recording held two classes and the notes did not say so, and its card left out most of the second.
- Usage was about 100,000 to 110,000 tokens an hour of audio for a full class, with the smaller reader agent. A recording of 7 minutes cost 34,000, so short ones are read several to an agent.

Instructions v0.3 answer these: the chapter of Tanya is given beside the transcript ([format.md](format.md#2a-the-printed-text-beside-the-transcript)), misheard words are tested against the lines around them, customs are a kind of their own, a second class in one recording is marked, and everything a visitor sees is written in English and Hebrew.

### The fourth trial: Hebrew beside the English, and the printed chapter

Four recordings from the same repository that no instruction had been written from, with v0.3 and Opus (2026-12-22). Two Yiddish Tanya classes of 47 and 54 minutes were each read twice, with the printed chapter and without it, and compared by an agent that did not know which was which. Again against the transcripts, not the audio **[P]**:

| Fully right | With the chapter | Without it |
|---|---|---|
| Outline sections | 25 of 30 | 27 of 33 |
| Moments | 54 of 61 | 42 of 52 |
| Moments wrong | 0 | 1 title |
| The judge's choice | the 54-minute class | the 47-minute class |
| Tokens for an hour of audio | 145,000 | 137,000 |

An English live rally had 3 of 5 moments fully right and 2 partly; a 13-minute Yiddish class on Bedikas Chametz 10 of 14, and 4 partly. The judges would publish every one after a sample is heard and the listed lines are corrected.

- **The chapter stays.** It costs 6% and is a little ahead on moments, but two classes do not prove that it helps. One sentence of the four sets came from the printed page and not from the teacher. The 60-recording test should compare again.
- **The Hebrew is good, but v0.3 uses about 30% more tokens** than v0.2 on such classes, most of it probably for the second language. At 145,000 an hour the whole archive would be about 4.6 billion tokens, not the 3.4 of the first estimate. So the order of the work matters more, and the first days of the big run have to show how far the allowance goes.
- **Still the first fault: small Yiddish words and set phrases**, which turn a sentence around. The commonest are now listed in the instructions.
- **Second: the card.** It tied two sayings together with an "if", and gave a rule without its limits.
- A draft was saved while its reader was still improving it. Readers now write `done.txt` last.

Instructions v0.4 answer these. They have not been tried yet; the 30 samples will be their first use.

### The fifth trial: the test, 45 of its 60 recordings

2026-12-23, v0.4. The 15 others are Heichal Menachem and have no transcript yet (11 English, 4 Yiddish). 45 recordings, 31.6 hours (20 Hebrew, 16 Yiddish, 9 English), each read once by Opus and once by Sonnet; all 90 results were saved, none failed. Checked in two ways, by Opus agents that were not told which model wrote what, against the transcripts and not the audio **[P]**:

**Whole recordings.** One agent for each recording, or for four short ones, looked through every row of both sets in one pass.

| Rows with a fault | Opus | Sonnet |
|---|---|---|
| Hebrew | 19 of 1,333 | 87 of 1,124 |
| Yiddish | 29 of 969 | 84 of 840 |
| English | 15 of 850 | 38 of 697 |
| Preferred, of 45 recordings | 43 | 2 |
| Stories, meshalim and main points left out | 36 | 136 |
| Remarks that needed `hold`: right / wrong level / missed | 28 / 0 / 0 | 13 / 7 / 8 |
| Remarks that needed `trim`: right / wrong level / missed | 51 / 5 / 0 | 31 / 12 / 13 |

**A stricter sample.** 300 random outline sections, moments and citations, each beside its own stretch of transcript, every claim checked:

| Fully right, of 50 | Opus | Sonnet |
|---|---|---|
| Hebrew | 50 | 42 (one more could not be judged) |
| Yiddish | 46 | 47 |
| English | 46 | 50 |

- No row in the sample was wrong in its main point or invented; the 18 faults were details. The first check marked two details in Opus's rows and five in Sonnet's as having no basis.
- **The sample does not separate the models** (142 and 139 of 150). It also caught six Opus faults that the first check had passed over, so the first check's rates are too good. What separates them is what is left out and, above all, the flags.
- **Opus reads all three languages.** Sonnet missed or underrated 15 of 28 remarks that needed `hold`, and what nobody flags is published. It is not cheaper either.
- **Against the pass mark** (48 of 50): Opus passes in Hebrew and is two short in Yiddish and in English. A person still has to listen, in every language.
- Opus's commonest faults: who said it, times, the level of a flag, and a claim stronger than what was said. Two came from splitting: a reader wrote that the recording stops where its own part did. The prompt now says that it goes on.
- **The checker cost more than it caught.** It sent back 9 of 43 Opus readings, and nearly all its complaints were about silence, singing at the end, a line cut by a window, or a quote one word short. Each correction reads the recording again, 20% more in all. Code now settles these.
- **Usage for an hour of audio:** Opus 125,000 tokens and 23,000 more for those corrections; Sonnet 143,000 and 3,000. The transcripts that are up (27,426 recordings, 18,904 hours) would take about 2.4 billion with Opus.

**Decided by the owner, 2026-12-23:** the full run starts now, in all three languages, with Opus. Listening goes on beside it, and nothing is published in a language before someone has listened (changed the same day: decision 8 in section 9).

### v1.1: the place of a section (2026-12-23)

`outline[].place_heard` holds the chapter, siman, se'if, daf, page or line a section is in, when the teacher says it there. It is null otherwise. Two trials with Opus came before it was used:

- 8 recordings that had been read with v1.0 (5 Hebrew or Yiddish, 3 English) were read with v1.1. It gave 19 places. Each was looked up in the transcript: all are said in their section, and none is made up. Three of the 8 listed fewer rows in `covers` than v1.0 had.
- 4 of the 8, the three with fewer rows among them, were read again twice: with v1.0, and with a clearer v1.1 that says the field changes nothing in `covers`. The second v1.0 reading of one recording also gave 2 rows where the first gave 4, so that difference is between any two readings. The clearer v1.1 gave as many rows as the second v1.0 reading or more in 3 of the 4 (4 and 2, 3 and 2, 9 and 6) and one less in the last (2 and 3). Sections, moments and citations stayed in the range of the v1.0 readings, or went a little past it either way.
- Of its 13 places one is doubtful: the teacher names a se'if while saying where he had been, and it is not clear that the section is in it. The checker can tell that a place was said, not that it was meant.

### v1.2: ratings (2026-12-31)

Asked for by the owner, for recommending a whole class and ordering playlists by level: `background`, `complexity`, `kabbalah` and `explained`, 1 to 3 each, for the whole recording ([format.md](format.md) section 2b). The danger is that two readers mean different things by a 2, so two Opus readers rated the same recordings apart, in other groups and another order, and gave a reason for each number:

| Same number from both readers | First wording, 15 recordings | Sharper wording, 15 others |
|---|---|---|
| `background` | 14 | 14 |
| `complexity` | 14 | 13 |
| `kabbalah` | 13 | 14 |
| `explained` | 10 | 14 |
| All | 51 of 60 | 55 of 60 |

- No two numbers were ever two levels apart. All three levels were used in all four ratings.
- 13 of the 30 were daily or text classes in English; the others were Hebrew and English classes, farbrengens and maamarim. No Yiddish.
- `explained` was the weak one: the first wording did not say whether a plain story makes up for quotes left closed, or whether translating is explaining. Now it does. After the second round two more small points were settled the way both readers had already taken them (words of Chabad life are ordinary knowledge; the exile of the Shechinah counts as Kabbalah).
- Four of the second 15 were then read in full with v1.2, through `job.py`. All four passed the checker the first time, and 15 of their 16 numbers were ones a rater had given.
- **Finished recordings, from their notes.** 17 recordings that had been rated from their transcripts were rated again from their saved notes only. 61 of 68 numbers were ones a transcript reader had given, and none was two levels off. With only the first sentence of each section's gist the result was the same for about half the reading, so that is what `rate.py` shows. `explained` comes out a little high, because the notes are clearer than the class. The first 1,000 were rated the same day; groups of 50 read by 20 agents had nearly the same averages, so the agents did not drift apart.
- **What this does not show:** both readers are the same model, so they can agree and be wrong. A person who knows the classes should look at a few. The mean for recordings over 90 minutes is tested in code only.

### Ratings of the texts (2026-12-31)

Asked for by the owner: rate the sefer itself from its raw text, as something worth having by itself. The four ratings and their levels are those of v1.2; [rate_text.md](../instructions/rate_text.md) says how to read them for a printed text (the language and the abbreviations never count; `explained` is what the text itself opens up).

- **What there is to rate:** 754 texts of Chassidus whose words we have, 6.78 million characters without points: Tanya 119, Torah Or 153, Likkutei Torah 278, Derech Mitzvosecha 133, Derech Chaim 17, the Mitteler Rebbe's Shaar HaYichud 54. The Rambam and Tehillim are left out: they are not Chassidus, and `kabbalah` says nothing about them. Later maamarim (the Maharash to the Rebbe) and the sichos cannot be rated this way, because we have only links to them.
- **First batch:** all of Tanya, and 8 from each of the other five, chosen by a fixed rule. 159 texts, 700,449 characters, 7 agents, 644,555 tokens.
- **All of them (the same day):** the other 595, 6,080,915 characters, 61 agents, 5,672,677 tokens. All 754 are rated, and no answer had to be given again.
- **A check on the hard end:** the owner named the mitzvah of Haamanas Elokus in Derech Mitzvosecha and Hemshech Ayin-Beis as the classic hard texts. Haamanas Elokus: 8 of its 12 chapters (4 to 9, 11, 12) have 3 for `background`, `complexity` and `kabbalah`; chapters 1, 2 and 10 are 2, 2, 2, and chapter 3 is 2, 3, 2. Ayin-Beis cannot be rated: we have links to its maamarim and not their text.
- **The top is crowded:** 348 of the 754 have 3 in all three. Among those only `explained` tells one from another, so the ratings say "this is hard" and not "this is the hardest".
- **Two readers:** 32 of them were read again by other agents who did not see the first ratings. 117 of 128 numbers were the same (`background` 28 of 32, `complexity` 30, `kabbalah` 31, `explained` 28), and none was two levels off.
- **What this does not show:** both readers are the same model, so they can agree and be wrong. Nobody who knows the sefarim has checked them. In Tanya most chapters get 2 for `background` (93 of 119), so there the other three ratings tell chapters apart better.

### The chapter beside the transcript (2026-12-23)

The code that finds which chapter of Tanya a class reads also gave one to classes on Torah Or, Likkutei Torah and the Rebbe's maamarim. They use the same set phrases, and four chapters that are full of them came up again and again. The readers did not take the chapter for the subject, so nothing is read again. It cost tokens, and it could have led a misheard word the wrong way.

A phrase now counts only if no other chapter of Tanya has it. The readers' own `covers` say which classes learned Tanya:

| A chapter was given to | Before | Now |
|---|---|---|
| Batches of share 1 (663 recordings and hours; the numbers were set on these): classes that learn Tanya | 105 | 97 |
| other classes | 42 | 2 |
| Four other batches (162 recordings, not used to set the numbers): classes that learn Tanya | 14 | 13 |
| other classes | 20 | 0 |

Nine classes that learn Tanya lose the page. Six of them are real Tanya classes, most of which move between two chapters or say few of the words clearly; the other three read some Tanya inside a class on something else.

### What an English class quotes, found by the Hebrew model (designed 2027-01-01, not built and not tried)

**The question (owner, 2027-01-01):** English classes now also have a transcript by the Hebrew model ([follow-english.md](../../texts/docs/follow-english.md)). It has the Hebrew that the English one spells badly or drops, so it can say which source is quoted. Should the reader of a class get it, and how?

| Way | What it adds for an hour of audio **[E]** | |
|---|---|---|
| Give both transcripts | about 20,000 tokens to read, on about 105,000 (+20%) | About half of its words are in Hebrew letters (the middle one of 39 classes: 52%), and much of that is English turned into Hebrew that was never said. It reads like real words and can mislead |
| A first pass by a model, which mends the English transcript from the Hebrew one | reading both and writing one of them again: more than 40,000 tokens, before the real reading begins | It also writes what it thinks was said into the thing every `quote` is checked against, and nobody could tell the two apart afterwards |
| **A short list, made by a script (recommended)** | about 1,000 to 1,500 tokens (+1%), no model for the list | Only what the script can match to a printed text. What it can't match stays as it is today |

Basis: 3,708 English classes that have both (1,483 hours) have 7,850 words an hour by the Hebrew model, taken at 2.5 tokens a word.

**The list.** `job.py prepare` puts one more file, `sources.txt`, beside the transcript of an English class that has a Hebrew transcript too. One line for each match, in the order of the class:

```
[1934-1951] Tanya, Likkutei Amarim 32 | the printed words, as the sefer has them
```

- **Times** are seconds of the recording, as in `p01.txt`, so the reader goes straight to the English line. Both transcripts are of the same audio file; where `audio_sha256` differs there is no list.
- **The words** are copied from `texts/data/`, at most 25 a line, never from the Hebrew transcript.
- **At most 20 lines for an hour**, the surest first, then put in order of time. Stays on one paragraph are one line.
- **No list** when nothing is sure. An empty file would only invite a guess.

**How the script finds them.** The matching of [follow.md](../../texts/docs/follow.md), with two changes. It looks in every text of `texts/data/`, not only in the sefer the class is filed under; and it looks window by window (about 3 minutes, overlapping), because a quotation lasts a few seconds and the choice of chapters is now made once for a whole class. Kept is a match that is `sure`, has 24 letters or more, scores as high as a place that nothing else speaks for (80, `ELSEWHERE` in `follow_build.py`), and whose words are in no second place. Words that are in several places (a verse that Tanya quotes) are given the earliest source, or left out if the texts can't say which that is.

**What it can't find.** The texts here are Tanya, Torah Or, Likkutei Torah, Derech Mitzvosecha, Derech Chaim, Shaar HaYichud, the Rambam and Tehillim. Most of what a teacher quotes is a verse or a line of Gemara or Midrash, and apart from Tehillim none of those is here. So **the first step is to add Tanach to `texts/data/`**, which also settles which quoted words are a verse. How thin it is without that: of 39 English classes taken at random from those not on a sefer with follow-along (2027-01-01), the code that looks for a sefer being read (`sefer` in `resync/scripts/listen.py`) finds a sure place in 14, but only 5 of them have one that scores 80 or more. The low ones are partly words that many texts share, such as the order of the prayers. Short verses and two-word allusions stay out of reach: under 24 letters a match is as likely chance.

**What the reader is told** (one paragraph in `text.md`): the list is made by code from another transcript and can be wrong. Read the class first. Then use the list for `citations[].guess` and to understand a misheard word. `quote` and `heard` are still copied from the English transcript. A line that doesn't fit what is being said there is ignored, and nothing enters the notes only because it is in the list.

**The test, before the reading run of Monday, January 11.** In this order, and it stops at the first step that fails:

1. **The list alone, no reading.** Make it for 40 English classes. An agent compares 50 random lines with the Hebrew transcript at that second: 48 must be the same words. Then match the same classes against texts they can't be quoting from (the same number of chapters with the words of each paragraph in reverse order): at most 1 false line in 10 hours. Count the lines an hour; if the middle class has fewer than 2, the list is not worth a test and more texts come first.
2. **12 classes, each read twice** with the same instructions and Opus: **A** as today, **B** with `sources.txt`. Four on a text that is here, four on a maamar or a sicha, four others; 20 to 40 minutes each, none of them read before or used in step 1. About 6 hours of audio twice, 1.3 million tokens **[E]**.
3. **One judge, who doesn't know which is which**, gets both results, both transcripts and the printed places, and counts for each: sources named right, named wrong, and missed; things in the card, outline or moments that only the list has; sections fully right. 0.2 million tokens **[E]**.

| B is used from the next batch on, if | |
|---|---|
| sources named right | at least a quarter more than A |
| sources named wrong | no more than A |
| taken from the list and not said in the class | none |
| sections fully right | no fewer than A, give or take 2 |
| tokens | at most 5% more |

If it passes, it is a new minor version of the instructions, and only for classes read from then on. Classes already read are not read again for it: the same list can be joined to their `citations` by time, by code, as a later job.

## 4. Quality

Code grades every transcript first: loops, empty stretches, words a minute, the language check, and the model's confidence against its own normal range. Confidence alone is not enough: the Hebrew model on Yiddish audio writes confident nonsense **[V]**.

| Grade | Meaning | What may be published |
|---|---|---|
| A | clean | everything |
| B | readable | everything but quoted words |
| C | rough; Yiddish starts here | card, outline, stories, people |
| D | unusable | not read; listed for another transcription |

**For A, B and C the agent writes every field.** The grade limits only what is shown. Otherwise 15,000 hours or more of Yiddish would have to be read again on the day its transcripts pass.

**The test:** 60 recordings, 20 in each language, with older classes, farbrengens and six recordings over 75 minutes ([../data/test_set.json](../data/test_set.json)). Agents check all of them against the transcripts. A person listens to 20 two-minute pieces in each language. A language passes when nothing is invented, at least 48 of 50 sampled items are right, and no remark that needed `hold` was missed.

## 5. What is public

About four remarks an hour were flagged in the pilot, which would be over 100,000 across the archive **[E]**. No one can review that, so the filter must work without a queue:

| Level | Example | What happens |
|---|---|---|
| `note` | a position of the text itself | published |
| `trim` | a passing remark about a group or a person | a version without it, written in the same read, is published |
| `hold` | private matters, disputes, serious criticism | only a neutral heading appears; a person decides |

- **Names:** code holds any public text that names someone not on an approved list. A private person is given a role, not a name.
- **The Rebbe:** always "as Rabbi X tells it, the Rebbe said …", in reported speech. Never on a page of his teachings unless matched to a published text.
- **Private farbrengens:** only neutral headings, and stories of earlier generations.
- **A way back:** "Something wrong?" on every machine-made block, and a switch to turn off a teacher or a recording.
- Every machine-made text is marked as such, and links to the audio.

## 6. Where things live

| What | Where |
|---|---|
| Transcripts | R2, as now |
| Raw results | **a new private repository.** Cloud sessions push to it without extra keys, once the Claude GitHub App is installed on it. About 400 MB packed for a full read **[E]** |
| Instructions, format, code, and the public tables, all written by one build | here |
| List of ideas (concepts) | `unified/data/vocab/concepts/` |
| Open texts, and the code that finds which line a class is at | a `texts/` project; only texts whose license allows it |

**Matching to our ids** is one tested script: known spellings, then the existing maamar, parsha and day rules, then a model choosing from a short list or "none". Names it cannot place wait in a list, most frequent first. When a list grows, the script runs again and the model does not.

**Catalog corrections** fill empty fields when the read and an independent rule agree, after a sample of 50 with at least 48 right. A contradiction goes to review. About 800 review rows are already waiting **[V]**, so nothing here waits for a person to clear a queue.

## 7. How the work runs

```
wanted list → batches → agents read and write → checker → private repository
                                                             ↓
            subject reads (maamar, chapter, story, idea) ← match to ids
                                                             ↓
                                       filter → public tables → sites
```

- **The wanted list is made by code**: recording, transcript, instructions version. A row is done when a checked result exists for it; otherwise it is waiting, skipped with a reason, or failed after two tries. After any stop, the same command carries on.
- **Batches are fixed before they start.** Reading agents write only their own files. One script in each session commits and pushes.
- **One agent for each hour of audio.** Short recordings are packed together. Over 90 minutes, a recording is read in hour-long windows, joined by code, and a short agent writes the card.
- **Sessions:** two to four in the cloud, from a Claude Code project or one coordinating session, with many agents in each. More sessions only reach the usage limit sooner. In the cloud, agents fail at a limit instead of waiting **[V]**, so a scheduled task starts the command again. A local machine works too.
- **Models:** the test runs Opus and Sonnet on the same recordings. On the trial so far Opus is clearly better, so it is the default. Sonnet does the bulk only if it finds at least 90% of what Opus finds, passes the same bar, and catches the sensitive remarks; if those are all it lacks, a short Opus read for flags alone can be added. Opus does weak transcripts, the subject reads and anything that needs judgment.
- **A transcript is data.** Reading agents have only Read and Write; nothing in a transcript is an instruction.

### Running it again

| What changed | What happens | Model needed |
|---|---|---|
| Better transcript, nearly the same words | code moves the times, using the copied words | no |
| Better transcript, clearly different, same or better grade | the recording is read again | that recording |
| Worse grade | kept, not used | no |
| A Hebrew-model transcript arrives for a Yiddish class | code uses it to find sources | no |
| Lists of people, ideas or maamarim grew | matching runs again | no |
| Small change to the instructions | new recordings only | no |
| Real change to the instructions, or a new model | the test first, then in order of value, by decision | chosen |
| The audio file changed | code maps the times, then checks them | no |
| A person approved or corrected something | it stays, and moves with the times; if it no longer fits, it is listed | no |

Results are never overwritten. Code picks the current one by a fixed rule.

## 8. Order of work

| When | What |
|---|---|
| **Now** | ~~Create the private repository and prove one push from a cloud session~~ (done 2026-12-22). Write the instructions (three versions: text class; farbrengen and memories; short daily class), the checker and the wanted list. Try them on the 30 real 20-minute samples, 10 per language, once uploaded |
| **Now, no transcripts needed** | ~~Import Tanya~~ (done: [texts/](../../texts/README.md)) and adapt the matching code (done: the chapter, and [the line](../../texts/docs/follow.md)). Link the ~376 Likkutei Torah and Torah Ohr maamarim to their text. Draft the list of ideas and the approved names |
| **When the 60 are up** | The test. Read the usage page before and after each part: that gives hours per week |
| **Before the freeze** | Five real screens for the owner: a recording, a maamar with three teachers, stories for one date, a daily card, a search. A missing field shows up as soon as someone uses a page |
| **Freeze, by Dec 27** | Language by language. One that passes starts at once; one that fails waits |
| **Until Jan 3** | The big run, in the order below |
| **After Jan 3** | The rest at normal limits; matching, with the recordings whose title fits two maamarim ([../TODO.md](../TODO.md)); subject reads; pages; pilots of English notes; study guides |

**Order of the big run.** By subject, because comparison needs every teacher on it:

1. English daily classes; stories in English and Hebrew.
2. Hebrew and English classes on maamarim with three or more teachers (1,074 h †), and on Tanya, Likkutei Amarim (835 h †).
3. The rest of Hebrew and English.
4. Yiddish, those same maamarim first (1,850 h †).

The run stops before step 4 (owner, 2026-12-23): when Hebrew and English are read, the open work is merged and the owner is asked whether to go on. Batch b00506 is the last with no Yiddish, b00507 mixes the languages, and the rest is Yiddish (7,797 of the 27,111 recordings).

**A first showcase:** Basi LeGani for 10 Shevat (January 18): 273 classes by 15 teachers, 189 h **[V]†**.

The run does not pause for Shabbos (owner, 2026-12-23). The free usage reset is used when the weekly allowance runs out during the big run, by Dec 31, and not before the freeze.

**If transcripts are late,** the time goes to the test, the texts, the lists and a study guide pilot, and the big run happens at normal limits. In shaar-hayichud about 45 chapters were rewritten three or four times because rules changed after the writing had spread **[V]**.

**What we ask of the transcription run:** the 30 samples now, then the 60 test recordings, then the order above. Skip the 3,838 known copies (2,198 h **[V]**), but do both sides of disputed pairs. Settle the language of the 9,097 h with none **[V]** first. Also run the Hebrew model on Yiddish classes and on English classes that teach a text: it is what finds quoted sources.

## 9. The owner's decisions

Answered 2026-12-22: **as recommended**, all seven.

| # | Question | Decision |
|---|---|---|
| 1 | A new private repository for the raw results? | Yes: `chassidus-annotations` |
| 2 | May cards, outlines and stories go on the sites, marked as machine-made, once their language passes? | Yes |
| 3 | Who listens to the Yiddish pieces (20 of two minutes)? | The owner or someone the owner trusts; the person is not named yet. Until then Yiddish stays private |
| 4 | Index farbrengens that were not meant for the public? | Only neutral headings and stories of earlier generations |
| 5 | Put open Sefaria texts in the repository? Most allow non-commercial use with credit | Yes, while the sites stay non-commercial |
| 6 | Unattended runs over Shabbos? | Yes (owner, 2026-12-23) |
| 7 | Which series for the English notes pilot? | Reb Yoel Kahn's Tanya phone classes, beside Rabbi Jacobson's English Tanya |
| 8 | Switch the built features on before anyone has listened? (2026-12-23) | **Yes**, for Hebrew and English: "make it clear that this is a best effort AI on sometimes low quality transcripts. They are here in the hope that they are helpful, but expect mistakes. They are provided only to make it easier to listen to the shiur, and the spoken shiur is the authority". Private and disputed remarks and names are held as before |
| 9 | One difficulty score for recommending classes, or several? (2026-12-31) | **Four ratings**: background, complexity, Kabbalah, explained. One number would hide whether a class is hard because of its subject or because little is explained, and a beginner needs to know which. The subject decides what fits a question; the ratings choose and order |
| 10 | Rate the class or the text? (2026-12-31) | **Each by itself**, with the same four names. A class can make a hard maamar easy. Texts are a later job, from the printed words |
| 11 | How good must something made by AI be before it is used? (2026-12-31) | **Good is good enough.** "Perfect is expensive, and impossible. Good has enough value, for something which would otherwise be impossible." So: a small test to catch what is badly off, then use it with the notice, and correct what people report |
| 12 | Rate the recordings that were finished before v1.2? (2026-12-31) | **Yes, from their notes**, and publish the ratings for playlists and recommendations |
| 13 | Rate the sefarim themselves? (2026-12-31) | **Yes, from the raw text**: worthwhile by itself, and kept apart from the ratings of classes. A first batch, then the owner looks at the usage before the rest |

## 10. Main risks

| Risk | Answer |
|---|---|
| Yiddish summaries that read well and are wrong | Yiddish is off until the owner decides on its run; everywhere, the notice, and a stronger line where the transcript is poor |
| A saying credited to the wrong person, above all to the Rebbe | whose idea it is is a field; the display rule in section 5; guesses stay private until matched |
| A private person or a painful remark made easy to find | approved names, three levels, the off switch |
| A field we forgot, found after the big run | screens before the freeze; the agent always writes every field |
| Usage runs out sooner than hoped | order of value: what is done is what matters most |
