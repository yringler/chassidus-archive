# Study guides by cheap open models: can the archive be done for $30-50?

2026-12-25. The question (owner): the archive is too large to write long guides for with Opus at more than a little a month. Is there an open-weight model whose guides are good enough, and what would it save?

## In short

- **Alone, no cheap model is good enough.** They read well and build false points on misheard words: 1 to 4 serious mistakes a class.
- **With the notes Opus has already made of a class put beside the transcript, DeepSeek V4.1 Flash comes close to our own guides.** Blind judges put it ahead of the existing guide in 3 of 7 classes and behind in 4. Serious mistakes in 7 classes: 4, against 18 for the same model without notes and 3 for our existing guides.
- **Cost, measured: $0.0062 an hour of audio.** All English about $27; all English and Hebrew about $110; $50 does about 8,000 hours.
- **Do not rent GPUs for this.** The good open models need 330-510 GB of GPU memory, $8-12 an hour at Vast; hosting companies sell the same models for less than that costs, because they keep the machines full.
- **Not tested: Hebrew classes with notes.** That is the next step before any bulk run.

## How it was tested

Fourteen classes, 8.9 hours: 4 chapters of Shaar HaYichud (English, clean transcripts, printed text given), 4 English and 3 Yiddish shiurim of emunas (Whisper transcripts), 3 Hebrew classes of the archive (no existing guide). Every writer got the same prompt ([prompt.md](../scripts/openmodels/prompt.md)) and wrote English in one plain format. The existing guides were put in that format too, titles removed, letters shuffled. One Opus judge a class, told nothing about the writers, checked each guide against the transcript and had to give an example for every serious fault ([judge.md](../scripts/openmodels/judge.md)). Scores: `../data/open_models.jsonl`.

`usable`: **yes** as it is; **notice**: under a notice that a weaker AI made it and it will be redone; **no**: would mislead even so.

### First round: transcript only

| Writer | Classes | Serious mistakes a class | Missed points | yes / notice / no | Against the existing guide |
|---|---|---|---|---|---|
| Opus 5.6, one pass | 14 | 0.0 | 1.1 | 14 / 0 / 0 | 10 won, 1 tied |
| Our existing guides | 11 | 0.2 | 3.1 | 9 / 2 / 0 | |
| DeepSeek V4.1 Flash | 14 | 1.2 | 3.1 | 3 / 10 / 1 | 2 won, 9 lost |
| GLM-5.3 Flash | 14 | 2.8 | 1.1 | 2 / 8 / 4 | 2 won, 9 lost |
| Haiku 5.5 | 14 | 2.8 | 5.1 | 0 / 8 / 6 | 1 won, 10 lost |
| Gemma 4 31B | 14 | 3.1 | 6.0 | 0 / 10 / 4 | 11 lost |
| Qwen4-35B-A3B | 14 | 4.0 | 3.4 | 0 / 5 / 9 | 1 won, 10 lost |

- On the four Shaar HaYichud chapters DeepSeek had no serious mistake and beat the existing guide in two. Those had the better transcripts and the printed text. The archive's transcripts are like the emunas ones.
- Typical faults: Har Eisav became the Mount of Olives (Gemma); "the rabbis created the seven days" for the Ribono Shel Olam (GLM); kedushah became "gadushah, pride" (Haiku); da'as elyon and tachton exchanged (Haiku).

### Second round: with notes

The seven emunas classes, one pass, with the English of their `extraction.json` before the transcript (`with_notes.py`): sections, points, stories, questions, sources, 800-1,450 words.

| Writer | Serious, 7 classes | Missed points a class | yes / notice / no | Against the existing guide |
|---|---|---|---|---|
| Our existing guides | 3 | 3.6 | 4 / 3 / 0 | |
| **DeepSeek with notes** | **4** | 3.1 | 3 / 4 / 0 | **3 won, 4 lost** |
| Gemma with notes | 7 | 5.7 | 0 / 7 / 0 | 7 lost |
| DeepSeek without | 18 | 2.1 | 0 / 5 / 2 | 7 lost |
| GLM with notes | 23 | 0.6 | 1 / 5 / 1 | 1 won, 6 lost |

GLM writes twice the length asked and errs in the extra text. Its notes run was one pass, its first-round guides two.

## Cost

Hours: transcripts of 10 minutes or more in `transcripts/data/files/`, once per recording and language: English 4,351, Hebrew 13,401, Yiddish 15,325. Some Yiddish classes also have a Hebrew transcript, so the Hebrew hours are an upper bound.

| Way | $ an hour of audio | English | English + Hebrew |
|---|---|---|---|
| DeepSeek with notes, one pass | 0.0062 | $27 | $110 |
| DeepSeek without, draft and check | 0.031 | $137 | $558 |
| GLM, draft and check | 0.013 | $58 | $237 |

- These are what openrouter.ai charged, broken-off answers included. Prices of open models move by the day, and a batch price (about half, on the price list) was not tried.
- **The notes save money as well.** Without them DeepSeek thinks past its limit and writes nothing in about a third of its attempts at "low" effort. With them all seven came out the first time.
- Qwen3.8-27B was dropped: $0.81 for 13 classes, over $1,000 for the archive.
- DeepSeek V4 Pro, GLM-5.4 and Kimi K3.1 Pro cost 10 to 50 times as much a token and were not tried.
- The test cost $3.64 at openrouter.ai and $0.03 at Vast.

## What to keep in mind

- **The judges are Opus**, as are the notes, the existing guides and the one-pass Opus guides. That may favor all of these. The count of serious faults, each with its place, is firmer than the ranks. Nobody has listened to the audio.
- Seven classes, one judge each: enough to choose a direction, not to promise a rate. The judges of the two rounds gave the same existing guides 1 and 3 serious faults.
- The existing emunas guides were written from the same notes, so they share their mistakes with the DeepSeek ones.
- A class needs its notes first. The archive's reading notes (outline and moments, [format.md](format.md)) hold the same things, but were not themselves tried.
- These are guides of one class in plain paragraphs, not the audited guides of a series in [guides.md](guides.md), and they are in English only.
- No filter for flagged remarks was tried. A guide must leave out what the reading put on `hold` or `trim`.

## If it goes ahead

1. Three to five Hebrew classes and a few English ones with the archive's own notes; the same blind test. Under $1.
2. One or two guides of each read by the owner.
3. English first, by value, with a spending cap. Each guide carries `made` (model, prompt version), so that a stronger one replaces it.
4. The notice, in the owner's words (2026-12-25): "Made with AI with a weaker model, אי״ה these will be redone with a stronger model over the next few months."

## Running it

```bash
cd annotations/scripts/openmodels
python3 build.py WORK                                      # prompts, transcripts, existing guides
python3 with_notes.py WORK WORK2                           # the same with notes (emunas classes)
python3 hosted.py WORK2 OUT deepseek-notes deepseek/deepseek-v4.1-flash-1214 low 0.4 1
python3 blind.py WORK PACKS KEY.json ref=reference deepseek-notes=OUT/deepseek-notes
# one judge for each folder of PACKS, with judge.md; then
python3 tally.py VERDICTS.json KEY.json
```

The key for openrouter.ai is a network secret of the cloud environment; the scripts never see it.
