# Pass 0: the bake-off (2026-12-21)

The first run on the owner's Kaggle account, to measure what [../../unified/docs/transcripts-models.md](../../unified/docs/transcripts-models.md) could only estimate: speed on a T4, how the session behaves, and how often each model gets an answer we already know. Queue: `scripts/queue_build.py bakeoff` (seed 20261221); scores: `scripts/bakeoff_eval.py`; kernel: `scripts/kernel/asr.py`, run `bakeoff` (GPU lane, kernel version 3).

## What ran

| Group | Rows | Tasks | Chosen from |
|---|---|---|---|
| `bake` | 60 (20 he, 20 yi, 20 en) | 3 LID windows + the first 120 s through every ASR model: ivrit-ai he turbo, ivrit-ai yi turbo, OpenAI large-v3-turbo (en), and ivrit-ai he large-v3 on the Hebrew 20 | HM and otzer recordings with a **stated** language (`otzer_lang`, `hm_library_en`, `otzer_match`), first parts only, at most 2 per speaker; per language 8 with a known piece, 6 with a parsha, 3 with a day, 3 with a section |
| `cal` | 300 (100 per language) | 3 LID windows | the same population, at most 6 per speaker |
| `farb` | 30 | LID + he and yi openings | channel and chasidut farbrengens (their languages are derived, so only indicative) |

387 of 390 rows came back; 3 failed to fetch (HTTP errors, not retried in that run).

Not run: Caspi-1.7B (CC-BY-NC, needs vLLM/transformers, Hebrew only) and MMS-LID (CC-BY-NC, a third opinion we turned out not to need). The bake-off ran on 2-minute openings, not on 60 s middle windows; the tie-break in pass 1 uses 60 s windows from the middle.

## The machine and the session

- **GPU T4 ×2** (`--accelerator NvidiaTeslaT4`; `nvidia-smi`: 2 × Tesla T4, 15,360 MiB, compute capability 7.5), 4 CPUs, Python 3.13.16, `faster-whisper` 1.2.1, `ctranslate2` 4.9.4, torch 2.11.0+cu130, SpeechBrain 1.1.2, ffmpeg present. `pip install faster-whisper speechbrain` takes about 20 s; CTranslate2 found cuDNN without help.
- Model downloads from Hugging Face: about 10–20 s per model, unauthenticated.
- **CPU sessions** (no accelerator) start the same image with 4 CPUs and no `nvidia-smi`.
- A GPU and a CPU session ran at the same time without complaint. No warning, flag or refusal from Kaggle in any run.
- The API gives no quota figure. The session cap is the kernel's own deadline plus `kernels push -t`; we stop every run before 11.5 h. The weekly GPU quota is read from the account page by the owner (see [runbook.md](runbook.md)).

## Speed (fp16, batched, beam 5, one worker per GPU)

| Model | GPU seconds | Audio seconds | Real-time factor per T4 |
|---|---|---|---|
| ivrit-ai `whisper-large-v3-turbo-ct2` (he) | 230 | 10,800 | **47×** |
| ivrit-ai `yi-whisper-large-v3-turbo-ct2` (yi) | 235 | 10,800 | **46×** |
| OpenAI `large-v3-turbo` (en; `mobiuslabsgmbh/faster-whisper-large-v3-turbo`) | 144 | 7,200 | **50×** |
| ivrit-ai `whisper-large-v3-ct2` (he, full large) | 125 | 2,400 | 19× |
| Whisper turbo `detect_language` (one 30 s window) | 400 | 34,830 | 87× (0.34 s a window) |
| SpeechBrain VoxLingua107 ECAPA | 83 | 34,830 | 422× |

The plan's estimate (25–40× per T4) was low: turbo runs at 46–50×, so **one T4 ×2 session-hour transcribes about 90 hours of audio** when the downloads keep up. The whole archive (~31,700 h) would take about 350 GPU-hours, roughly 12 weeks of a 30-hour free quota. The full large-v3 is 2.5× slower and was no better here (same piece and parsha hits as turbo on the Hebrew 20).

The 390 rows took 873 s of session time (about 15 minutes); the downloads (1,254 Range requests, 1.34 GB) and Whisper's language detection, not the transcription, set the pace.

## Language ID

360 rows with a stated language, 3 windows each (at 20/50/80% of the file).

Each classifier alone, per window (no threshold):

| | right | wrong | main confusions |
|---|---|---|---|
| ECAPA (VoxLingua107) | 873 | 198 | English heard as Yiddish 112, Hebrew as Yiddish 71 |
| Whisper turbo `detect_language` | 775 | 296 | Yiddish heard as English 219, as Hebrew 57 |
| Whisper turbo, only when its top language ≥ 0.9 | 568 | 8 | (495 windows abstain) |

So neither is enough alone. ECAPA labels Hebrew `iw` (its old code), hears English classes full of Yiddish terms as Yiddish, and some Hebrew speakers as Yiddish. Whisper is almost never wrong when it is sure, but it is rarely sure about Yiddish, which it hears as English or German.

**The rule** (`scripts/rule_lang.py` `clip_lang`, `audio_lid`), chosen on these rows: a window is English when Whisper gives English ≥ 0.9; Hebrew when Whisper gives Hebrew ≥ 0.7; Yiddish when ECAPA's Yiddish (with German, Dutch, Luxembourgish, Afrikaans folded in) ≥ 0.6 while Whisper's Hebrew < 0.5; Hebrew when ECAPA's Hebrew ≥ 0.6 while Whisper's Hebrew ≥ 0.3; else the window does not vote. A row is labelled when 2 or 3 windows vote and all votes agree.

| Stated | labelled right | labelled otherwise | left open |
|---|---|---|---|
| Hebrew (120) | 105 | 4 | 11 |
| Yiddish (120) | 89 | 1 | 30 |
| English (120) | 111 | 0 | 9 |
| **All (360)** | **305 (85%)** | **5 (1.4%)** | **50 (14%)** |

Stricter or looser thresholds traded coverage for nothing: (0.9, 0.9, 0.7) labelled 293 with the same 5 disagreements; (0.8, 0.8, 0.7) labelled 289 with 5.

The 5 disagreements look like **catalog errors more than model errors**; they are listed for the owner, not counted as model mistakes:
- `rid:2412`, `2413`, `2414` (`מחיית עמלק`, speaker 28, otzer class labelled לשון הקודש): every voting window Yiddish at 0.95–0.999 by ECAPA, Whisper never sure of Hebrew.
- `rid:1010264` (`שיעור בענין מלך בשדה`, speaker 1686, labelled לשון הקודש): all 3 windows English by Whisper at 0.94–0.97.
- `rid:1008706` (Likkutei Torah ד"ה תקעו בחודש שופר (השני), speaker 19, HM item labelled Yiddish by its otzer match): all 3 windows Hebrew by Whisper at 0.78–0.91.

**The tie-break** for the rows the windows leave open (`rule_lang.asr_text`): transcribe the same audio with the Hebrew and the Yiddish model. English when either transcript has ≥ 10 English function words per 100 (both models write English when they hear it); Hebrew when the Hebrew model's mean log-probability beats the Yiddish model's by ≥ 0.05 and the Yiddish transcript has < 20 Yiddish function words per 100; Yiddish when the Yiddish model wins by ≥ 0.04 and its transcript has ≥ 20. On the 60 `bake` openings (2 min) and the 30 farbrengens:

| Stated | right | otherwise | open |
|---|---|---|---|
| he (20 bake + 8 farb) | 19 | 2 | 7 |
| yi (20 bake + 6 farb) | 22 | 0 | 4 |
| en (20 bake + 5 farb) | 22 | 1 | 2 |

The two "Hebrew" rows it calls Yiddish have Yiddish transcripts with 26–30 Yiddish function words per 100: probably Yiddish classes the catalog marks Hebrew. The log-probability gap alone separated he from yi on 34 of 40 `bake` rows.

## ASR task accuracy (the first 2 minutes of the 60 `bake` rows)

Each row was transcribed by every model, and the rules of pass 2 ([openings.md](openings.md)) were run on each transcript. "Right" means the rule gave the answer the catalog already has; "wrong" a different one; the rest gave nothing (most openings do not say it).

| Language | Model | piece right / wrong (of 10) | parsha right / wrong (of 11–13) | day right / wrong (of 5–10) | runaway loops |
|---|---|---|---|---|---|
| en | **en turbo** | 2 / 0 | **8 / 0** | 3 / 1 | 1 of 22 |
| en | yi turbo | 1 / 3 | 5 / 0 | 3 / 1 | 2 |
| en | he turbo | 1 / 1 | 1 / 0 | 1 / 1 | 11 |
| he | **he turbo** | 3 / 0 | 3 / 1 | 0 / 1 | 4 |
| he | he large-v3 | 3 / 0 | 3 / 1 | 0 / 0 | 5 |
| he | yi turbo | 4 / 1 | 2 / 0 | 0 / 1 | 8 |
| yi | **he turbo** | 3 / 0 | 1 / 1 | 2 / 3 | 8 |
| yi | yi turbo | 1 / 0 | 2 / 1 | 1 / 4 | 19 |

What this says:
- **Use the language's own model** for English and Hebrew. For **Yiddish, run both**: the Hebrew model writes the Lashon Kodesh of a ד"ה in Hebrew spelling (3 of 10 pieces found), the Yiddish model writes it phonetically (`עלקוטי תירת` for לקוטי תורה, `מיימער` for מאמר) and found 1.
- The **day rule misfires on Yiddish transcripts** (7 wrong of 20): numbers and month-like words in garbled text. Pass 2 keeps day answers from Yiddish rows only when the Hebrew model's transcript gives them, and reports them as `medium` at most (see [openings.md](openings.md)).
- **Correction, 2026-12-22:** the loop counts in this table are too high for Hebrew and Yiddish. The test (compression ratio over 2.4 on UTF-8 text) also fires on ordinary text in Hebrew letters: half of normal Yiddish chunks fail it. So the pass 2 rules also skip good segments. A test that works: `scripts/vast/worker.py` `is_loop` ([vast.md](vast.md)).
- **Loops**: a model fed the wrong language repeats a phrase (`What do you mean? What do you mean? ...`, `רעדן רעדן רעדן`). The Yiddish model loops on 19 of 22 Yiddish openings at some segment (compression ratio > 2.4), mostly on HM's opening announcement and on music. Segments with a compression ratio above 2.4 are not read by the rules.
- The openings rarely name the piece: of 30 known pieces, the best model found 3–4 per language. Most classes start with a review or with the text itself mid-way; the plan's "high" reliability for maamarim was optimistic for part 1 of a series and holds only when the teacher reads the ד"ה aloud.

## Yiddish samples for the owner to read

The first ~150 characters of the Yiddish model's opening (and the Hebrew model's on the same audio), from `raw/bakeoff_eval.json`:

| rid | Title | Yiddish model | Hebrew model |
|---|---|---|---|
| 1009275 | לקוטי תורה פרשת קרח ד"ה והנה פרח מטה אהרן | קען מען דארט לערנען די לעצטע מימה פון פרשת קרח? עס איז גראדע א קורצער און א גרינגע מימה | אוקיי, מדוע לרנן, לולץ דה מימה פעם פרשס קיירך, זה כרדה |
| 1009013 | א חסידיש'ער געדאנק אויפן פרשה – פרשת ויחי | מיל אנהייבן, אין היינטיגע פרשה – פרשה ויחי – איז ענע פון די צענטראלע זאכן וואס רעדט זאך איז די ברכה פון יעקב צו די קינדער | לא נעים, אין היינטגר פרשה, פרשה והיחי |
| 1008892 | א חסידיש'ער געדאנק אויפן פרשה – פרשת מטות | די יאר בין פרשת השבועה, דאס האט אנטהאלטן צוויי חלקים | סיור מפרשת השבוע דסטנדהאות מצווה חלוקים |
| 1002137 | ספר המאמרים מלוקט ד"ה באתי לגני תשי"א | וועבי עס קומט אבאלד יוד שבט, וואס יוד שבט ווי באוואוסט האט אים דיך צו וועניאנען | בי בסכמתו על יוד שבט. בסיוד שבט ובבוסט היו מכתבי עניין |
| 1001663 | ספר המאמרים תש"א ד"ה מאי חנוכה | געדאווענט, פאר מען העבט אליינען די מיימער, עס איז אביסעל א גדמה | אדוני היושב-ראש, חבריי חברי הכנסת, בבקשה (a hallucination) |
| 1006789 | ליקוטי תורה שיר השירים ד"ה קול דודי | די מיימער איז דא די מיימער איז אין עלקוטי תירת די מיימער געדראגט אין שור השורים | דמיימר, זאת אומרת, דמיימר אינלכות היתר |
| 1008521 | לקוטי שיחות חלק י"ז פרשת שמיני שיחה א' | טאמפס נישט פון די גאנצע ווייסע. דיבער פוים רבי'ס ... אויף דער חלק איז א פרשה אין די תורה | דיבר פה עם רבי אבויס |
| 5721 | להבין ענין נרות חנוכה - תשכ"ו - #1 | דער שיעור איז צוגרעט געווארן דורך חיכל מנחם בארא פארק | דרך שיר לסוגרית גוואלן דרכיך ומנחם ברו פארק |
| 2693 | העונשים על קורח ... מדה כנגד מדה | דער שור איז צוגרעט געווארן דורך חיכל מנחם בארא פארק ... רעדן רעדן רעדן (a loop) | דרשי לסוגרי גוואלן דורכיך ומנחם ברו פארק |
| 1010044 | לקוטי שיחות חלק ו' פרשת יתרו שיחה ב' | מען דארף ברענגען בעל צולמים און דערווייל וועט מען רעדן | אוקיי, מטב פנים קיבל צילומים |

The Yiddish model gives readable Chassidic Yiddish in everyday spelling, garbles Lashon Kodesh terms phonetically, and copes with HM's announcement ("דער שיעור איז צוגרעט געווארן דורך היכל מנחם בארא פארק"). The Hebrew model on Yiddish audio produces Hebrew-looking nonsense with the occasional correct quotation. Good enough to tell the languages apart and to catch a parsha or a ד"ה said clearly; not clean running text.

## Decisions taken from it

1. Pass 1 (language) runs the windows through **both** ECAPA and Whisper and labels by the combined rule above; the GPU lane uses Whisper turbo, the CPU lane Whisper `small` (calibrated separately on rows with a stated language, [language.md](language.md)).
2. Rows the windows leave open get the **60 s he + yi tie-break** on GPU.
3. Openings (pass 2): the routed language's turbo model; Yiddish rows also get the Hebrew model.
4. turbo, not large-v3, for Hebrew.
