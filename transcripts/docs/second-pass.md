# A second pass: transcripts that are wrong or unreadable

Readers who go through the transcripts closely find some that are in the wrong language, garbled or cut short. The owner asked on 2027-01-01 to transcribe those again. This page says what a new run can fix, what it cannot, and how to do it. The list of recordings is kept in the private repository chassidus-annotations (`problems/transcripts.jsonl`, [how](../../annotations/docs/runbook.md)) and is not copied here.

**No Yiddish** (owner, 2027-01-01): no new Yiddish transcripts until a better Yiddish model is there, neither of whole classes nor of Yiddish stretches in English ones. Those rows wait in the list as `wait_yiddish`.

## What to do with each kind

| Kind | What was found on 2027-01-01 | Do |
|---|---|---|
| Wrong language | A run in the language that is spoken is plainly better | Transcribe again, and correct the language (below) |
| Ends early | 41 of 41: speech stops where the text stops, within 20 seconds, and the rest of the file is silence or hiss | Measure the loudness first. Nothing to transcribe |
| Unreadable | Three causes: no speech on the recording (blank tape, constant noise, singing); Yiddish heard by the Hebrew model; poor sound | Look for the first two before any run |
| Garbled | Mostly a teacher far from the microphone, or Hebrew in Ashkenazi pronunciation, which the Hebrew model writes by its sound | Leave it. A larger model of the same family is no better (below) |

**How to tell Yiddish written by the Hebrew model:** it is unsure of itself (mean log-prob about -0.38 or lower), it writes few everyday Hebrew words (`settle_open.features`: `he` under 13 per 100, where Hebrew classes have 15 or more), and a few Yiddish words come through (`yi` 0.2 or more). `settle_open.from_words` has the stricter rule that needs no judgement (`yi` 0.8).

**Where the source's file stops being sound** the class is lost there: for seven chasidut.net classes (`cn:46`, `68`, `78`, `342`, `435`, `1813`, `5265`) the site's video was checked too, and it is silent, or noise, at the same places.

## The larger model does not help

`he-large` (ivrit.ai's whisper-large-v3) and `en-large` (Whisper large-v3) are about four times slower than the turbo models everything was made with. Tried on 33 recordings (26 Hebrew, 7 English; a random sample of the unreadable and garbled ones): the grade that decides whether a transcript can be read (`annotations/scripts/transcript.py` `grade`) stayed the same for 31, went up for one and down for one. The model's confidence changed by 0.005 at the median. Read side by side, each gets some words the other misses, and what was unreadable stays so. Nobody listened.

They stay in `vast/worker.py` for another try, and are not used for anything published.

## How to run it

```
python -P transcripts/scripts/kaggle_full.py push QUEUE.jsonl --run NAME
python -P transcripts/scripts/kaggle_full.py collect QUEUE.jsonl --run NAME --home DIR
```

The queue's rows are as `vast/bulk_queue.py` writes them (`qid`, `url`, `ext`, `dur`, `bytes`, `models`), with the spoken language in `models`. Then:

1. Compare the new text with the old one. Keep the old one unless the new one is clearly better: delete the rest from DIR, since everything packed is published and the readers take the newest transcript in the recording's language.
2. `store.py pack --raw DIR` and `store.py upload --confirm` ([storage.md](storage.md)). A published file is never written over; another language is another file name.
3. **Correct the language**, or nobody reads the new file: readers skip a transcript that is not in the recording's language. Add a row with `"replace": true` to `data/settled_hand.json`, then `settle_open.py`, `build.py --verdicts` and `apply_committed.py` ([language.md](language.md#settled)).
4. `annotations/scripts/problems.py --write` in chassidus-annotations turns the repaired rows to `read_again`.

In a cloud session the R2 keys may be in `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`; `store.py` reads them as `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`.

**Memory.** A T4 does not hold 16 chunks at a time of a `-large` model: the first run lost 22 of its 49 transcripts to that, because after one such error every later file of that GPU fails too. `kaggle_full.py` now gives such a run 6 at a time.

## Repaired on 2027-01-01

| Recording | Was written as | Is |
|---|---|---|
| `yt:5207` | English | Hebrew |
| `yt:6028` | English | Hebrew |
| `yt:6442` | Hebrew and Yiddish | English |
| `rid:21780`, `rid:21815`, `rid:21892` (children's rallies) | Hebrew and Yiddish | English |
| `rid:22562` | Hebrew and Yiddish | English |

A corrected language moves a class between lists on the sites, so the check `outbound:mini` may ask for the mini-sites' link lists again: `npm run build:data`, `build:mini`, then `outbound:mini -- --site english` in `sites/` (without the class notes `yomi` looks stale too; leave it).
