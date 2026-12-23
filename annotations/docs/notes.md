# Notes on Yiddish classes, in English and Hebrew

Feature 7 of the [plan](plan.md#2-what-people-get): condensed notes for people who can't follow a Yiddish class, every paragraph tied to the audio. Started 2026-12-23 on the owner's word, after a UX agent's review. The plan said English; the owner asked the same day why not Hebrew too, so every note is written in both, in one pass.

**Pilot:** Reb Yoel Kahn's Tanya phone classes, beside Rabbi Jacobson's English Tanya. **State:** the first six classes are written and checked by agents against the transcripts. Nobody has listened yet, so nothing is public. The notes are in the private repository, under `notes/`.

## For whom, and what follows

| Reader | What it asks of the notes |
|---|---|
| Reads **instead of** listening, on a phone (the main one) | They make sense in silence. A mistake matters more than a gap, because this reader can't notice it |
| Knows some Yiddish and reads along | Short stretches, each with its time |
| Teaches or reviews | Headings, the line of Tanya, print |

- **They follow the class, not the text**: the class's order carries the audio, and the printed line is a field for the other way in.
- **Every second is accounted for**: a paragraph, or a gap that says what it is. A smooth summary over a stretch that could not be heard is the worst fault here.
- **The label says whose point it is**: the text, the teacher, or someone he quotes. The paragraph then states the idea itself.
- **The Hebrew is for readers of Hebrew who don't know Yiddish.** It is written from the class in the language of a Chabad sefer, and its word list explains the terms of Chassidus, not the Hebrew.

## The file

`notes/<source>/<last two digits>/<id>/<content id>.<version>.<model>.notes.json` in the private repository. Times are seconds in the audio file. `_en` and `_he` are always both there or both null.

| Field | What | Public |
|---|---|---|
| `made` | recording (`qid`), audio, transcript, grade, version, model, chapters given; `unclear_share`: the part of the recording the writer could not follow; `checked_by_agent` | `qid`, `audio_sha256`, `unclear_share` |
| `sections[]` | `s`, `title_en`, `title_he`: the claim or question; each starts with a block | yes |
| `blocks[]` | in time order, meeting end to start: `s`, `e`, `type` (`note`, `gap`) | yes |
| … `gap` | `unclear`, `withheld`, `not_teaching` | yes |
| … `text_en`, `text_he` | the paragraph | yes |
| … `source`, `who_en`, `who_he` | `text`, `teacher`, `other` (then `who` names him), `unclear` | yes |
| … `form` | `point`, `question`, `mashal`, `example`, `story` | yes |
| … `on_text[]` | `section`, `excerpt`: the printed words explained, checked word for word | yes, with credit to Kehot and Sefaria |
| … `sure`, `unsure_en`, `unsure_he` | `partly`: something the paragraph says rests on a doubtful word, and `unsure` names it | yes |
| … `missed[]` | `s`, `e`: words inside the paragraph that could not be followed and that it does not rely on | yes |
| … `from_print` | the point could be read only with the printed text; never `clear` | no |
| … `quotes[]` | `s`, `words`: what he said, copied from the transcript | no |
| … `reason` | why a stretch is withheld | no |
| `terms[]` | `en`, `he`, `gloss_en`, `gloss_he` | yes |

## How they are made

```bash
python3 annotations/scripts/notes.py prepare --qids rid:1002719 rid:1002721 --model opus --work /tmp/n
#   start an agent (transcript-reader) for each prompt in tasks.json; it writes notes.json
#   start an agent that did not write them, with instructions/notes_check.md and the folders; it writes verdict.json
python3 annotations/scripts/notes.py apply  --work /tmp/n     # puts its corrections in, and prints what was left out
python3 annotations/scripts/notes.py finish --work /tmp/n     # the code's checks; saves in the private repository
python3 annotations/scripts/notes.py sheet  --qids … --out sheet.html     # two pieces of each class, to listen to
python3 annotations/scripts/notes.py read   --qids … --out notes.html     # a private reading copy
```

The chapter is given by the catalog's section, not found from the words as in the reading run: notes are for a reader and not a second opinion on the catalog. `finish` rejects notes with a hole, a quote that is not in the transcript, an excerpt that is not in the chapter, a language missing, or a doubt not named. Agents run it again on `errors.txt`. `sheet` and `read` make private pages: they show unpublished text.

## What the pilot showed

Checked by agents against the transcripts, not the audio.

| | Paragraphs | Fully right | A detail wrong or unsupported | Main point wrong |
|---|---|---|---|---|
| One class, first instructions | 28 | 20 | 7 | 1 (credited to the wrong person) |
| Six classes, corrected instructions | 182 and 6 gaps read by the checker | 170 | 17 | 1 (a readable stretch left as a gap) |

- One of the six is the class the instructions were corrected on. The checker's corrections are in the saved notes, except one: a remark about opponents of the chassidim stays withheld until a person decides.
- **The limit is the transcript.** The writers could not follow 18% to 42% of a class, 31% over all six, and marked 89 of 183 paragraphs `partly`. The UX review suggested not publishing notes on a class above 20%. A better Yiddish transcript would help more than any change here.
- The commonest faults: a small claim from the printed text or from general knowledge passing as heard, a misread Yiddish word, and a source that could be heard but was not named. The first instructions also mixed up whose point it was, and put a caution on nearly every paragraph; both are now ruled on.
- Usage: about 60,000 tokens to write a class of 25 to 30 minutes and as much again to check it, so about 250,000 for an hour of audio. That is twice the reading run.

## Before it widens

1. A person who understands Yiddish listens to the 12 pieces of the listening sheet. One invented or reversed point, or a point credited to the wrong person, holds that class; two such classes send the method back.
2. Transcripts: of the four phone series only 21 classes had a Yiddish transcript on 2026-12-23. Heichal Menachem's own copies had none.
3. The printed text of the title page, the approbations and the compiler's preface is not in [texts/](../../texts/README.md), so three of the six classes were written without it.
4. Rabbi Jacobson's English classes on the same chapters have no transcript yet. Until they do, the link beside the notes is by chapter.

Where the notes stand on the sites is decided with the other transcript features.
