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
python -P transcripts/scripts/yi_ab/ab.py clips             # cuts the sheet's audio on Kaggle's CPU, no GPU quota
python -P transcripts/scripts/yi_ab/ab.py sheet
python -P transcripts/scripts/yi_ab/ab.py votes --answers "1A 2= 3B"
```

It needs `pip install kaggle numpy`, the token as in [runbook.md](runbook.md), and `www.kaggle.com`, `api.kaggle.com`, `www.kaggleusercontent.com` in the cloud environment's allowed domains. Transcripts stay in `raw/yi_ab/`, which is not committed.

## Results

Run on 2026-12-23, all 64 transcripts ([scores.json](../data/yi_ab/scores.json)). **Listening has not been done, so the verdict is provisional.**

| All 16 recordings, 4.05 h | `turbo-batch` (archive) | `large-batch` | `turbo-seq` | `large-seq` (emunas) |
|---|---|---|---|---|
| Unknown words | 19.0% | **14.2%** | 20.8% | 15.9% |
| Words that differ from Sofer.ai (2 recordings) | 57.1% | 53.0% | 57.3% | **52.6%** |
| Lashon Kodesh words found (same 2) | 33.5% | 40.4% | 33.5% | **42.8%** |
| Words an hour | 7,256 | 7,270 | 7,857 | 7,879 |
| Loops an hour | 0 | 0 | 0.25 | 0.25 |
| Speed on a Kaggle T4, × real time | 43 | 14 | 11 | 2.1 |

1. **The full large-v3 looks better.** It has fewer unknown words in all 16 recordings, 9 speakers, with either decoding, and is closer to Sofer.ai in both recordings that have one. The size of the gain is modest: about a quarter fewer unknown words, and 7 more Lashon Kodesh words found in every 100. Both models stay far from Sofer.ai.
2. **Batching seems to skip speech, with either model.** The archive's settings return 8% fewer words than sequential decoding. On the archive's own recordings the sequential large-v3 text has 306 seconds an hour with (almost) no batched text beside them, on emunas's 57. The words there are unknown about as often as elsewhere (17.1% against 15.9%), so they read as speech, not invention; nobody has listened to them. The cause is not found. Unknown words are lower with batching, perhaps because the hard stretches are the ones left out.
3. The two models' texts differ in 47.5% of words with the archive's settings; the noise floor for Yiddish is about 5% ([vast.md](vast.md)).
4. Sequential large-v3 is slow because it retries: 243 of 575 windows were decoded again at a higher temperature, many of them set off by the loop check that misreads Hebrew letters.

**What a redo would cost** (estimate): large-v3 with the archive's settings takes 3 times turbo's GPU time. With Yiddish turbo at 245 × real time on an RTX 5070 Ti at $0.20–0.25 an hour, large-v3 is about $2.50–3.10 per 1,000 hours, so $22–27 for the 8,899 hours known to be Yiddish on 2026-12-23. Sequential decoding would cost about 7 times that.
