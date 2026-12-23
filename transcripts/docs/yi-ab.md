# The Yiddish model test: turbo or the full large-v3

Asked by the owner on 2026-12-23. The archive's Yiddish is transcribed with ivrit-ai's Yiddish Whisper **turbo**, in batches ([vast.md](vast.md)); the emunas project used the **full large-v3** of the same family, one window after another. Which text is better, and is the difference worth transcribing the archive's Yiddish again?

## What runs

Two models × two ways of decoding, on the same audio, so the model's effect can be told from the decoding's:

| Condition | Model | Decoding |
|---|---|---|
| `turbo-batch` | `ivrit-ai/yi-whisper-large-v3-turbo-ct2` @31dd790 | the archive's: `scripts/vast/worker.py`, loops decoded again |
| `large-batch` | `ivrit-ai/yi-whisper-large-v3-ct2` | the same |
| `turbo-seq` | turbo | as emunas: faster-whisper sequential, beam 5, VAD, no previous text, its default loop check |
| `large-seq` | large-v3 | the same: what emunas ran |

**Audio:** 16 recordings, 4.05 hours ([sample.json](../data/yi_ab/sample.json), fixed seed). 8 from the archive, 8 different speakers, minutes 5–20 of each; none from HM's server, which a bulk run was reading. 8 from emunas, one speaker: 6 at minutes 5–20 and, whole, the two that also have a Sofer.ai transcript.

**An earlier run** (Kaggle `yiddish-asr-bench`, 2026-11-11) put 25 one-minute clips of the emunas speaker through both models. The texts differed in 24–27% of their characters. Nobody wrote reference texts, so it does not say which is right.

## How it is judged

1. **Listening** (`ab.py sheet`): two random half-minutes of each recording, `turbo-batch` against `large-batch`, order hidden. The only measure here that hears the audio, so it decides.
2. **Against Sofer.ai** (two recordings, 33 minutes, one speaker): word difference, and the share of Lashon Kodesh words found. Sofer.ai's text is not proofread, and it spells differently from both models, so only the difference between conditions means anything.
3. **Unknown words:** the share of words in Hebrew letters found neither in emunas's edited Yiddish write-ups (3 times or more; those of the sampled shiurim left out) nor in Tanya. It rises when Lashon Kodesh is written by sound. On the two Sofer.ai recordings: Sofer.ai about 6%, emunas's Whisper text 15–18%. A fluent wrong guess passes it, and the write-ups were made from large-v3 transcripts, which could favor that model a little.
4. Loops (`worker.is_loop`, on half-minutes) and words an hour.

## Run it

```
python -P transcripts/scripts/yi_ab/ab.py sample            # only to change the sample
python -P transcripts/scripts/yi_ab/ab.py push --smoke      # two recordings, 90 seconds each
python -P transcripts/scripts/yi_ab/ab.py push              # about an hour of GPU quota; stops starting work after 75 minutes
python -P transcripts/scripts/yi_ab/ab.py status
python -P transcripts/scripts/yi_ab/ab.py collect
python -P transcripts/scripts/yi_ab/ab.py score             # needs the emunas repository beside this one
python -P transcripts/scripts/yi_ab/ab.py sheet
python -P transcripts/scripts/yi_ab/ab.py votes --answers "1A 2= 3B"
```

It needs `pip install kaggle numpy`, the token as in [runbook.md](runbook.md), and `www.kaggle.com`, `api.kaggle.com`, `www.kaggleusercontent.com` in the cloud environment's allowed domains. Transcripts stay in `raw/yi_ab/`, which is not committed.

## Results

Not run yet.
