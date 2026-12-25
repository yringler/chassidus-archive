# Study guides by cheap open models: can the archive be done for $30-50?

2026-12-25. The question (owner): the archive is too large to write long guides for with Opus at more than a little a month. Is there an open-weight model whose guides are good enough, and what would it save?

## In short

- **The whole archive does not fit in $30-50 at a quality worth publishing.** Part of it does.
- **A class with no notes: Kimi K3.1 Pro with its thinking switched off, writing the guide itself.** $0.040 an hour of audio, so $50 does about 1,240 hours. Of 10 guides the blind judges called 2 usable as they are, 7 usable under a notice and 1 not usable; 1.6 serious mistakes a class. With thinking on it is a little better (4 / 6 / 0 and 1.3) and costs twice as much.
- **A class that already has notes by Opus: DeepSeek V4.1 Flash with the notes beside the transcript.** $0.0062 an hour. In two rounds it had 4 and 2 serious mistakes in 7 classes, where the existing guides had 3 and 0. The owner estimates (2026-12-25) that 15-20% of the archive has even short notes; short ones were not tried.
- **A strong model that guides a cheap one (the owner's idea) works, but saves nothing.** What costs money is what the strong model writes and thinks, and a key to a class is nearly as much of that as the guide. See the third and fourth rounds.
- **Opus was first in every one of its 24 rankings (one tie), with no serious mistake.** Nothing here comes near it.
- **Do not rent GPUs for this.** The good open models need 330-510 GB of GPU memory, $8-12 an hour at Vast; hosting companies sell the same models for less, because they keep the machines full.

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

### Third round: a key by a stronger model

For classes without notes: a stronger model reads the transcript and writes a key of 600-1,000 words ([key.md](../scripts/openmodels/key.md): the argument, misheard words, names and sources, places easy to turn around), and DeepSeek writes the guide with it (`keys.py`). Beside it, the stronger model writing the guide itself. Ten classes, 6.7 hours: the 7 of emunas and the 3 Hebrew ones.

| Writer | Classes | Serious a class | yes / notice / no | $ an hour of audio |
|---|---|---|---|---|
| Our existing guides | 7 | 0.0 | 7 / 0 / 0 | |
| DeepSeek with notes by Opus | 7 | 0.3 | 4 / 3 / 0 | 0.006 |
| **Kimi K3.1 Pro itself** | 10 | 0.9 | 5 / 5 / 0 | 0.081 |
| DeepSeek with a key by Kimi | 10 | 0.9 | 3 / 7 / 0 | 0.093 |
| DeepSeek alone, draft and check | 10 | 1.7 | 0 / 7 / 3 | 0.031 |
| DeepSeek with a key by GLM-5.3 | 10 | 3.8 | 0 / 6 / 4 | 0.029 |
| GLM-5.3 itself | 10 | 4.2 | 0 / 4 / 6 | 0.025 |

The key is only as good as the model that writes it: GLM-5.3's made DeepSeek worse than it is alone. DeepSeek Flash as its own key-writer broke off in 4 of 10; DeepSeek V4 Pro wrote mostly 3,000-9,000 words in place of 1,000. Neither was judged.

### Fourth round: a short key, and thinking off

Two thirds of what Kimi writes is thinking, and "minimal" effort does not stop it; switching it off does. Key of at most 300 words, only the misheard words, names and reversals ([key_short.md](../scripts/openmodels/key_short.md)).

| Writer | Classes | Serious a class | Missed points | yes / notice / no | $ an hour of audio |
|---|---|---|---|---|---|
| Opus 5.6, one pass | 10 | 0.0 | 1.0 | 10 / 0 / 0 | |
| Our existing guides | 7 | 0.1 | 4.0 | 5 / 2 / 0 | |
| Kimi | 10 | 1.3 | 2.6 | 4 / 6 / 0 | 0.081 |
| **Kimi, thinking off** | 10 | 1.6 | 2.1 | 2 / 7 / 1 | **0.040** |
| DeepSeek alone, draft and check | 10 | 2.1 | 4.1 | 0 / 6 / 4 | 0.031 |
| DeepSeek with Kimi's short key, thinking off | 9 | 2.9 | 2.4 | 0 / 6 / 3 | 0.034 |

Without thinking the key guesses: it made the Raavad into Rabbenu Tam, and DeepSeek follows a wrong key faithfully. On one class it ran on once and came back empty once; that class's guide was never finished, so it is missing here.

On the three Hebrew classes of the archive, Kimi with thinking off had 0.7 serious mistakes a class (1 yes, 2 notice).

## Cost

Hours: transcripts of 10 minutes or more in `transcripts/data/files/`, once per recording and language: English 4,351, Hebrew 13,401, Yiddish 15,325. Some Yiddish classes also have a Hebrew transcript, so the Hebrew hours are an upper bound.

| Way | $ an hour of audio | English | English + Hebrew | $50 does |
|---|---|---|---|---|
| Kimi, thinking off | 0.040 | $175 | $716 | 1,240 h |
| Kimi | 0.081 | $351 | $1,431 | 620 h |
| DeepSeek with notes (only classes that have them) | 0.0062 | $27 | $110 | 8,000 h |

- These are what openrouter.ai charged. Prices of open models move by the day. Hosts of the same model differ up to tenfold; the scripts ask for the cheapest first, and that is not always what they got. Batch prices were not tried.
- **Notes save money as well.** Without them DeepSeek often thinks past its limit and writes nothing; with them all seven came out the first time.
- Qwen3.8-27B was dropped: $0.81 for 13 classes, over $1,000 for the archive.
- The test cost $7.39 at openrouter.ai and $0.03 at Vast.

## What to keep in mind

- **The judges are Opus**, as are the notes, the existing guides and the one-pass Opus guides. That may favor all of these. The count of serious faults, each with its place, is firmer than the ranks. Nobody has listened to the audio.
- Seven to ten classes, one judge each: enough to choose a direction, not to promise a rate. The same guide gets different counts from different judges: DeepSeek with notes 4 and 2 serious faults in all, Kimi 0.9 and 1.3 a class.
- The existing emunas guides were written from the same notes, so they share their mistakes with the DeepSeek ones.
- Hebrew is three classes, all without notes.
- These are guides of one class in plain paragraphs, not the audited guides of a series in [guides.md](guides.md), and they are in English only.
- No filter for flagged remarks was tried. A guide must leave out what the reading put on `hold` or `trim`; a class with no reading has no such flags, so this needs a step of its own before anything is published.

## If it goes ahead

1. The owner reads one or two guides.
2. The most wanted 700-1,200 hours without notes by Kimi with thinking off, with a spending cap; the classes with notes by DeepSeek, after a test on a few with the archive's own notes.
3. Each guide carries `made` (model, prompt version), so that a stronger one replaces it.
4. The notice, in the owner's words (2026-12-25): "Made with AI with a weaker model, אי״ה these will be redone with a stronger model over the next few months."

## Running it

```bash
cd annotations/scripts/openmodels
python3 build.py WORK                                      # prompts, transcripts, existing guides
python3 with_notes.py WORK WORK2                           # the same with notes (emunas classes)
python3 hosted.py WORK2 OUT deepseek-notes deepseek/deepseek-v4.1-flash-1214 low 0.4 1
python3 hosted.py WORK OUT kimi-nothink moonshotai/kimi-k3.1-pro none 0.8 1      # thinking off, one pass
python3 keys.py WORK KEYS moonshotai/kimi-k3.1-pro low 1.2                       # then hosted.py KEYS OUT ...
python3 blind.py WORK PACKS KEY.json ref=reference deepseek-notes=OUT/deepseek-notes
# one judge for each folder of PACKS, with judge.md; then
python3 tally.py VERDICTS.json KEY.json
```

The key for openrouter.ai is a network secret of the cloud environment; the scripts never see it.
