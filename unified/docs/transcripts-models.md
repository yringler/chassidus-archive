# Transcripts: which speech models, on what compute, in what order

As of 2026-12-21. This is research and a recommendation: nothing was transcribed, no model was run and no credentials were used. Claims are marked **[V]** (seen in a source or in our data), **[E]** (estimate) or **[G]** (guess still to check). Sources are listed at the end. It builds on [transcript-priority.md](transcript-priority.md) (which recordings to transcribe and why) and on the earlier audio language check in [../../chasidut/docs/archive-ingest.md](../../chasidut/docs/archive-ingest.md) "Audio checks (2026-12-18)".

## Verdict

| Job | Use | Why |
|---|---|---|
| Hebrew ASR | **`ivrit-ai/whisper-large-v3-turbo-ct2`** (faster-whisper, `language="he"`) | The best open Hebrew model on ivrit.ai's leaderboard, as good as their large-v3 build and about twice as fast. Apache-2.0 |
| Yiddish ASR | **`ivrit-ai/yi-whisper-large-v3-turbo-ct2`** (`language="yi"`, always set) | The only maintained open Yiddish model. Stock Whisper is unusable on Yiddish. Apache-2.0. No published WER: we measure it ourselves (bake-off below) |
| English ASR | **`large-v3-turbo`** (OpenAI weights, faster-whisper, `language="en"`) | Stock Whisper is strong on English. Turbo is about as accurate as large-v3 there and 1.7–2× faster |
| Spoken-language ID | **SpeechBrain `lang-id-voxlingua107-ecapa`** on 3 × 30 s clips, plus Whisper's own detection folded as we already do (de/nl/yi → yi), plus a **likelihood tie-break** (transcribe 60 s with both the he and yi models and keep the one with the better `avg_logprob`), plus a **function-word check** on the transcript | Whisper alone hears Yiddish as German or Dutch: our faster-whisper `small` run labelled only 20 of 40 known-Yiddish rows. ECAPA was trained on 46 h of YouTube Yiddish. The two ASR models give a strong second opinion. Every part is cheap |
| Speaker | **Voice embeddings** (SpeechBrain `spkrec-ecapa-voxceleb`) against reference recordings of each known speaker, not transcripts | Most classes start without an introduction |
| Duplicates | The **loudness-envelope check we already have** (`chasidut/scripts/audio_check.py`); transcripts only for pairs it leaves unclear | Fingerprints compare the audio itself. Transcripts of two different lectures on the same text overlap heavily |
| Compute | **Kaggle, GPU T4 ×2**, one faster-whisper worker per GPU, float16, `BatchedInferencePipeline`. Not the P100 | CTranslate2 runs float16 and int8 only on compute capability ≥ 7.0 (T4 is 7.5). The P100 (6.0) falls back to float32 |

Expected throughput: about **1,500 hours of audio a week** for full transcripts with turbo models on the ~30 GPU-hours Kaggle gives, so the whole archive (31,700 h) takes about 21 weeks. The cheap pass is language ID plus the first 2 minutes for every gap row, about 16,000 clips. It fits in **one week**, using about 10–15 GPU-hours, and the language ID itself can run on Kaggle CPU sessions or on this machine **[E]**.

## 1. ASR models

### Hebrew

ivrit.ai keeps an open Hebrew benchmark ([leaderboard](https://huggingface.co/spaces/ivrit-ai/hebrew-transcription-leaderboard), code at [hebrew-asr-bench](https://github.com/ivrit-ai/hebrew-asr-bench)). WER from its `benchmark.csv` **[V]**:

| Model | eval-d1 | eval-whatsapp | saspeech | FLEURS he | Kan (broadcast) | License |
|---|---|---|---|---|---|---|
| ivrit-ai whisper-large-v3-turbo-ct2 (2025-05-13) | 0.053 | 0.071 | 0.066 | 0.181 | 0.082 | Apache-2.0 |
| ivrit-ai whisper-large-v3-ct2 (2025-05-13) | 0.051 | 0.072 | 0.064 | 0.174 | 0.081 | Apache-2.0 |
| OpenAI large-v3-turbo (faster-whisper) | 0.084 | 0.128 | 0.104 | 0.289 | 0.156 | MIT |
| OpenAI large-v3 (faster-whisper) | 0.098 | 0.132 | 0.094 | 0.262 | 0.134 | MIT |
| zipformer2-66m streaming (sherpa-onnx) | 0.053 | 0.088 | 0.064 | 0.234 | 0.118 | open |
| gpt-4o-transcribe (API) | 0.073 | 0.126 | 0.109 | 0.210 | 0.394 | paid |
| Soniox stt-async-v6 (API) | 0.058 | 0.088 | 0.061 | 0.173 | 0.109 | paid |
| yoob-asr-pro-v1 (API) | 0.044 | 0.066 | 0.062 | 0.159 | 0.061 | paid |

- On Hebrew the ivrit.ai fine-tunes have about 40% fewer errors than stock Whisper, and their **turbo build is as accurate as their large-v3 build** (within 0.002–0.007 WER on every set). We get turbo's speed for free.
- The ivrit.ai models were trained on about 295 h of crowd-transcribed and 93 h of professionally transcribed Israeli Hebrew ([model card](https://huggingface.co/ivrit-ai/whisper-large-v3-turbo-ct2); [Interspeech 2025 paper](https://www.isca-archive.org/interspeech_2025/marmor25_interspeech.pdf)) **[V]**. They have not been trained on Ashkenazi-pronounced Lashon Kodesh, so quotations read "Toyroh, Shabbos, Boruch" may come out misspelled **[G]**. The opening-words matcher must allow for it (section 4).
- In a Yale study of Holocaust testimonies, this same turbo model gave 13.1% mean WER on 5 Hebrew testimonies of old, accented, emotional speech ([Mattingly & Bailey-Tomecek, LREC 2026](https://www.lrec-conf.org/proceedings/lrec2026/workshops/htres/pdf/2026.htres-1.10.pdf)) **[V]**. That is the closest published analogue to our old recordings.
- **Newer open models.** The only open model we found that reports beating ivrit.ai on Hebrew is **OzLabs Caspi-1.7B**, a Qwen3-ASR-1.7B fine-tune on ivrit.ai's data. Its model card claims an average WER of 4.96% against 5.6% for "Ivrit v3": better on eval-d1 (4.2 vs 5.1) and WhatsApp (6.0 vs 7.2), worse on Kan broadcast (7.1 vs 6.4) ([card](https://huggingface.co/OzLabs/Caspi-1.7B)) **[V]**. Against it: the numbers are self-reported, the license is **CC-BY-NC-4.0**, it is a 2B-parameter BF16 model that needs vLLM or transformers rather than CTranslate2, the card says to cut long audio into short pieces, and it does nothing for Yiddish. Worth one column in the bake-off for Hebrew; not the default. Stock Qwen3-ASR does not list Hebrew. Meta's Omnilingual ASR (300M–7B, Apache-2.0) covers 1,600+ languages, but we found no published Hebrew or Yiddish figure ([paper](https://arxiv.org/abs/2511.09690)). A self-reported "ZPE" Hebrew model ([card](https://huggingface.co/Ivreet/zpe-hebrew-asr)) claims 9.83% average WER but has no independent check **[V]**.

### Yiddish

- **Stock Whisper does not work.** In the Yale study, Yiddish testimonies scored 111.7% mean WER (4 testimonies) **[V]**: worse than nothing. That is partly the model and partly spelling conventions. Our own run of faster-whisper `small` heard Yiddish as German or Dutch (chasidut archive-ingest, "Audio checks").
- **ivrit.ai Yi-Whisper** ([large-v3](https://huggingface.co/ivrit-ai/yi-whisper-large-v3), [turbo-ct2](https://huggingface.co/ivrit-ai/yi-whisper-large-v3-turbo-ct2)) continues training Whisper on about 97 h of crowd-sourced Yiddish: about 78 h of read Wikipedia and Michlol snippets and 19 h of WhatsApp-style voice notes. The card gives **no WER: the eval set is unpublished**. Its language detection was degraded in training, so the language token must be set to Yiddish; it cannot translate. Apache-2.0 **[V]**.
- The Yale reviewers found Yi-Whisper "promising" but noted that it writes modern spelling and pronunciation rather than YIVO standard **[V]**. For us that is probably an advantage: Chabad Yiddish today is written in Chassidic spelling, not YIVO **[G]**.
- Other Yiddish work: a community model, `akiva-yiddish/yiddish-whisper-phone`, reports 62.8% words right on ivrit.ai's Yiddish eval split against 59.3% for its base. The card now returns 401. The `alphaedge-ai/whisper-*-ydd` models are vocabulary-trimmed small Whispers with no published scores. An LREC 2026 HTRES paper on 42 h of the Corpus of Spoken Yiddish in Europe reached 38% WER at best, with a phonemic Hebrew-script setup ([PDF](http://www.lrec-conf.org/proceedings/lrec2026/workshops/htres/pdf/2026.htres-1.3.pdf)) **[V]**. We found no Yiddish Book Center ASR model or released dataset.
- **Expect Yiddish to be the weak language.** We can expect usable text for finding an opening ד"ה, a parsha or a day, because those are Lashon Kodesh words said clearly. We cannot expect clean running Yiddish **[E]**. How far the Yiddish model handles Lashon Kodesh quotations is unknown, and the bake-off has to show it **[G]**.

### English

Use stock `large-v3-turbo`. The Yale study measured 15.4% mean WER over 1,699 English testimonies with it, much of it accented speech **[V]**. Give it a short vocabulary prompt (`initial_prompt`: Chassidus, Tanya, maamar, sicha, farbrengen, Rebbe, Likkutei Sichos, Hayom Yom …) for spelling. **Never prompt with the catalog's own title**: that biases the transcript toward confirming what we are trying to check.

### A paid, domain-specific comparison

**Sofer.ai** transcribes Torah classes in English, Hebrew, Yiddish and French, with mixed English and Hebrew, and Ashkenazi or Sephardi transliteration. It takes an `audio_url`. v1 costs **$1.00 per audio hour in standard batch** ($1.50 single); individual v1 submissions are limited to 50 an hour and 300 a day; word timing for Yiddish is in private beta ([docs](https://docs.sofer.ai/api-reference/transcribe/create-transcription), [limits](https://docs.sofer.ai/api-limits-and-errors)) **[V]**. It is not needed for the plan. It is a cheap way to get a second opinion on a 10–20 h Yiddish calibration set (about $10–20) **[E]**.

### Speed and memory

No published benchmark gives faster-whisper on a T4. What exists:

- faster-whisper's README: 13 min of audio with large-v2 on an RTX 3070 Ti took 1 min 3 s sequentially (fp16, 4.5 GB VRAM) and **17 s batched** (batch 8, 6.1 GB), about 46× real time **[V]**.
- Turbo (4 decoder layers instead of 32) runs 1.7–2× faster than large-v3 at about the same WER ([RunPod](https://www.runpod.io/articles/guides/best-gpu-for-whisper); [faster-whisper #1030](https://github.com/SYSTRAN/faster-whisper/issues/1030)). Turbo int8 peaks at 1.1–1.8 GB of VRAM **[V]**.
- A T4 has about half a 3070 Ti's memory bandwidth (320 against 608 GB/s), and its power limit is 70 W.

Planning figures **[E]**, to be replaced by the bake-off's measured numbers:

| Model (faster-whisper, batched, fp16) | Real-time factor on one T4 | Audio hours per Kaggle session-hour (T4 ×2, one worker per GPU) | VRAM |
|---|---|---|---|
| ivrit-ai turbo (he), Yi turbo (yi), OpenAI turbo (en) | 25–40× | **50–80**, plan on 50 | 2–4 GB |
| ivrit-ai large-v3 (he) | 12–20× | 25–40 | 4.5–6 GB |
| Caspi-1.7B (he; transformers or vLLM, BF16 not supported on T4, so fp16) | unknown | unknown | ~5 GB weights |

## 2. Spoken-language ID

What we already know from our own run (chasidut, 2026-12-18) **[V]**: with faster-whisper `small`, four 30 s clips per row and a 3-of-4 vote, **no labelled row was wrong**, but recall was low: Hebrew 38 of 40, Yiddish 20 of 40, English 8 of 25. Errors came from farbrengens (singing, crowd) and from classes that switch languages. Whisper's detector has seen little Yiddish, and the ivrit.ai Yiddish model's detector is degraded by design. Whisper alone is not enough.

| Method | Covers he / yi / en | Cost per recording (3 × 30 s) | License | Notes |
|---|---|---|---|---|
| **SpeechBrain VoxLingua107 ECAPA** | yes / yes / yes | ~0.1 s on GPU, ~1 s on CPU **[E]**; download dominates | Apache-2.0 | 6.7% error on the VoxLingua107 dev set. 46 h of Yiddish training data from YouTube, much of it likely Chassidic **[G]**. Weaker on female speech and accents (card) |
| Whisper `detect_language`, folded (de/nl/yi → yi) | weak on yi | one encoder pass per clip | MIT | Already built (`chasidut/scripts/audio_overrides.py lid`). Reuse as a second vote; large-v3 is likely better than `small` **[G]** |
| MMS-LID-126 (Meta, wav2vec2 1B) | yes (`heb`, `yid`) / yes | ~0.2 s on GPU **[E]** | **CC-BY-NC-4.0** | A third opinion if needed. Heavier |
| **Likelihood tie-break**: transcribe 60 s with the he and yi models and compare `avg_logprob` and compression ratio | yes / yes / (en model) | 2 × 60 s of turbo ≈ 2–4 s on GPU **[E]** | — | Uses the models we run anyway. The right model is the more confident one **[E]** |
| **Function words** on the transcript (Yiddish איז, דאס, נישט, מען, אויף, פון, זיך against Hebrew של, זה, אנחנו, היא, גם) | yes / yes | free | — | Robust to Lashon Kodesh quotations, because quotations contain no Yiddish function words. Rate per 100 words, threshold set by calibration |

Recommended rule **[E]**: a row is labelled when ECAPA and the folded Whisper vote agree on 2 of 3 clips (taken at 20/50/80%, past any opening niggun). Otherwise run the likelihood tie-break and the function-word check on its first-2-min transcript, and label only when they agree. Else, as now, the row goes to the owner. Record it as `spoken_lang_method` `audio_lid` (or `asr_text` when the transcript decided). **Calibrate first** on about 300 rows whose language a source states (17,043 recordings have one: [spoken-lang.md](spoken-lang.md)), stratified by language and teacher. Include the code-switching teachers (Gopin, Wechter, Yoel Kahn, Levin) and farbrengens.

## 3. Throughput and plan

### Kaggle's free tier (what we could confirm)

| Item | Value | Status |
|---|---|---|
| GPU quota | about 30 h a week, shown in account settings, varies; resets weekly | **[V]** reported by third parties, not in Kaggle's docs ([gpuperhour](https://gpuperhour.com/blog/free-cloud-gpus-and-credits)) |
| Accelerators | GPU T4 ×2 (`NvidiaTeslaT4`) or P100; the API also lists `NvidiaL4` and others, some restricted | **[V]** ([kaggle-api docs](https://github.com/Kaggle/kaggle-api/blob/main/docs/kernels.md)) |
| Session length | 12 h for CPU and GPU (9 h for TPU), per Kaggle's notebook docs as read 2026-09-21; older guides say 9 h for GPU | **[V]** second-hand; check on first run |
| Quota counting | wall-clock session time, idle or not | **[E]** |
| Output | `/kaggle/working`, about 20 GB | **[G]** |
| Internet | per kernel (`enable_internet`); needs a phone-verified account | **[V]** field / **[G]** verification |
| CPU sessions | do not use GPU quota | **[E]** |

Use **T4 ×2, not the P100**: CTranslate2's float16 and int8 need compute capability ≥ 7.0 (or 6.1 for int8), and the P100 is 6.0, so it would run in float32 ([CTranslate2](https://opennmt.net/CTranslate2/quantization.html)) **[V]**. Run two worker processes, each with `CUDA_VISIBLE_DEVICES` set to one GPU, so one session uses both cards.

### Sizes of the work (our data, 2026-12-21) **[V]**

| Population | Rows | Hours | Source |
|---|---|---|---|
| `transcript_priority` rows, `first_2min` | 8,571 | 2,537 | `data/transcript_priority/` (8,841 rows today; the doc's 9,806 is from an earlier build) |
| … `first_2min_both` (each with its pair, 422 refs) | 259 | 205 | same |
| … `full` | 11 | 9.7 | same |
| Priority rows by stated language | none 4,522, en 2,790, yi 934, he 595 | | joined to `data/recordings` |
| Channel (`ytchassidus`) new recordings with no spoken language | 3,367 | 3,644 | `../ytchassidus/data/archive_ids` |
| chasidut.net canonical rows with no spoken language | 722 | 488 | `../chasidut/data/archive_ids` |
| Channel maamar rows with no `piece` / chasidut | 1,019 / 811 | 887 / 474 | same |
| Channel Likkutei Sichos rows with no sicha / chasidut | 344 / 81 | 317 / 75 | same |
| Channel / chasidut rows with no speaker id | 699 / 507 | 870 / 408 | same |
| Channel / chasidut farbrengens | 1,563 / 1,118 | 3,353 / 1,788 | same (niggunim: take clips past the singing) |
| otzer + HM hours with no spoken language | — | 8,934 of 18,874 | `data/recordings` |

### Pass plan

| Pass | What | Size | Compute **[E]** |
|---|---|---|---|
| 0. Bake-off | 60 clips of 2 min (20 he, 20 yi, 20 en; old audio and farbrengens included), with known language, piece, parsha and speaker. Run every candidate: ivrit turbo and large-v3, Yi turbo and large-v3, OpenAI turbo, Caspi (he only); ECAPA, Whisper LID, MMS-LID. Measure the real-time factor per model, and **task accuracy**: does the opening match the known piece or parsha, does LID give the stated language. The owner reads a dozen Yiddish outputs | ~2 h of audio | 1 session, under 2 GPU-h |
| 1. Language ID | Every row with no spoken language, in order of the sites that need it (gopin, jacobson, wechter, farbrengen, moadim, farkash, klyne, paltiel; then the rest of the channel and chasidut; then otzer and HM). 3 × 30 s clips each | ~4,100 channel and chasidut rows, then otzer/HM | Kaggle CPU sessions or this machine (the 2026-12-18 run did 4,560 clips in about 3 h on 4 cores); no GPU quota |
| 2. First 2 minutes | Every `first_2min` and `first_2min_both` priority row and both sides of each pair, plus the channel and chasidut gaps (maamar and Likkutei Sichos rows with no piece, Parsha rows with no parsha, special-day rows with no day, rows with no speaker). Routed by language; uncertain rows get the he/yi tie-break | ~16,000 clips, ~550 h of audio | ~10–15 GPU-h: week 1 |
| 3. Full transcripts | By `transcript_priority` rank (the top 1,000 rows are 645 h), then the rest of the archive by site: the rows the mini-sites ask about first, then everything | 31,700 h in all | ~1,500 h a week: ~21 weeks of free quota |

Short clips fill the batches poorly (a 2 min clip is four 30 s chunks). Pass 2 is therefore bound by downloads and per-file overhead, not by the GPU: prefetch with a few threads and take only the bytes you need with an HTTP Range request (2 min of a 64 kbps mp3 is about 1 MB) **[E]**.

## 4. What transcripts can settle, and how well

Reliability is our estimate **[E]** until the bake-off measures it on rows whose answer we know.

| Question (reason) | Settled by | Reliability | Notes |
|---|---|---|---|
| Spoken language (`lang_suspect`, the gaps) | the transcript plus LID | **High** | Function words decide it even when a Yiddish class quotes Hebrew |
| Which maamar or sicha (`piece_unmatched`, `piece_dibur_only`, channel maamar rows) | the ד"ה in the opening minutes, matched to `pieces` titles and `ext_maamarim` openings | **High for the maamar's words; medium for which year's maamar** | Match on a consonant skeleton with fuzzy distance (Ashkenazi ס/ת, spelling variants). Which year's maamar of the same words needs the year or occasion said aloud, or the text that follows (chabad.org and chabadlibrary texts: [chabad-org-texts.md](chabad-org-texts.md)) |
| Sefer and chapter (`no_work`, `no_section`) | the opening ("תניא פרק ...", "לקוטי תורה פרשת ...") | **Medium–high** | Many classes name the place. Some just resume. Matching the quoted text against the sefer's text would settle more |
| Parsha (Parsha classes with none) | the parsha name early in the class | **High** | |
| Likkutei Sichos volume and sicha | "חלק י"ז ... שיחה ב" if said; else the opening line matched to the text | **Medium** | We have no full text of vols 1–29 (chabadlibrary has 30–39 only) |
| Special day or occasion (farbrengens, `cal`) | "י"ט כסלו", "ש"פ ...", "ערב ..." said early | **Medium–high** for the occasion, **low** for the year | |
| Date or year | rarely said | **Low** | Upload or file dates stay the better source (`date_ceiling`) |
| Speaker (`speaker_unknown`, `speaker_conflict`) | an introduction ("שיעור מאת הרב ...") | **Low**: most recordings have none | Use voice embeddings against confirmed recordings of the 294 speakers instead. The same works for `speaker_identity` (Piekarski 14/70) |
| Duplicates (`dup_ambiguous`, `near_dup_within`, tier B, Reb Noson's farbrengens) | — | **Envelope or fingerprint first** | Two copies of one recording give near-identical transcripts at a fixed offset. Two lectures on one text by one teacher also overlap heavily. Transcripts help on pairs the envelope check leaves unclear |
| Part order (`part_no`) | "last time we …", where the text resumes | **Low–medium**, needs the end of the previous part | A full-transcript job |
| `possible_mislabel` (19 rows, `full`) | the whole text against the two sections | **High** | |

Rules for writing it into the data (AGENTS.md): every derived field carries its method (`spoken_lang_method` `audio_lid` or `asr_text`, `piece_method` `asr_opening`, …), with the model name and revision in the transcript row. The matcher lives in one script with tests and a doc that gives counts and examples right and wrong. Transcripts are derived from third-party audio. Commit the **derived fields** and short openings (the first ~30 words, enough to show the evidence). Keep **full transcripts** out of git (gitignored `raw/transcripts/` or R2) until the owner decides how they may be published.

## 5. Setup on Kaggle, from this machine

1. **Token.** Keep it out of the repository: `~/.kaggle/kaggle.json`, or `KAGGLE_API_TOKEN` in the environment (recent CLIs accept the `KGAT_` access tokens) **[G]**. `pip install kaggle`.
2. **Queue (input).** A proposed script, `unified/scripts/asr_queue.py`, writes JSONL work lists from committed data. One row per clip: `rid` or source key, `audio_url` (R2 `public_url` for the channel and chasidut, HM and otzer direct URLs), `start_s`, `dur_s`, `route` (`he`/`yi`/`en`/`lid`), `need`, `rank`. Publish them as a **private** dataset: `kaggle datasets init -p q/`, then `kaggle datasets create -p q/` once and `kaggle datasets version -p q/ -m "batch N"` after.
3. **Kernel.** A folder with `asr.py` and `kernel-metadata.json`: `"kernel_type": "script"`, `"enable_gpu": true`, `"enable_internet": true`, `"machine_shape": "NvidiaTeslaT4"`, `"is_private": true`, `"dataset_sources": ["<user>/chassidus-asr-queue"]`. The script `pip install`s `faster-whisper` (and `speechbrain` for LID; pin `ctranslate2` to the image's CUDA and cuDNN), downloads the models from Hugging Face, starts one worker per GPU, and fetches audio by Range request: ≤ 2 requests a second per host, as in `audio_check.HostRate`. It decodes with ffmpeg to 16 kHz PCM in memory and writes one JSONL line per clip to `/kaggle/working/out/` as it goes: text, segments with times, `avg_logprob`, `no_speech_prob`, language, model id and revision, the clip window. Settings: `vad_filter=True`, `condition_on_previous_text=False` (fewer runaway loops on music), beam 5 for passes 2 and 3. It stops itself before about 11 h (`kaggle kernels push --timeout`).
4. **Run and collect.** `kaggle kernels push -p kernel/`, poll `kaggle kernels status <user>/<slug>`, then `kaggle kernels output <user>/<slug> -p unified/raw/transcripts/batch-N/` (gitignored). Add a recapture rule to `raw/README.md` and checksums to `raw/SHA256SUMS`. A rerun skips clips already in earlier outputs: add the previous version's output with `kernel_sources`, or fold it into the queue.
5. **Build.** A build stage reads `raw/transcripts/` and writes `data/` fields with their methods. Recordings it decided leave the `transcript_priority` queue.

**Terms that matter** **[G]**: Kaggle's terms and acceptable-use pages would not render for us, so check them on kaggle.com before the first bulk run. What we know: one account per person, so don't add accounts to stretch the quota; keep notebooks and datasets private; mining and quota abuse are grounds for termination. **Never upload audio to Kaggle**: stream it from the source into the session and keep only text. Bulk downloads from Kaggle come from Google Cloud addresses. Prefer our own R2 copies and keep to the per-host rates of our recapture rules for HM and otzer.

## Open questions

1. **Yiddish quality on our audio** is unmeasured: no published WER, and the training data is read Wikipedia and voice notes, not shiurim. The bake-off decides whether Yiddish openings are usable, and whether the Yiddish model keeps Lashon Kodesh quotations in Hebrew spelling.
2. **Ashkenazi Lashon Kodesh** in Hebrew and Yiddish classes, against models trained on Israeli Hebrew. The matcher has to tolerate it. How much it costs is a guess.
3. **T4 speed** is extrapolated from other cards; the bake-off measures it. The session length (9 or 12 h) and weekly quota are to be confirmed on the account.
4. **Farbrengens**: niggunim at the start, a crowd, several speakers. Clip placement (past the first singing) and VAD settings need tuning on a few dozen.
5. **Caspi-1.7B** may be better for Hebrew, but it is non-commercial and slower to run. Decide after the bake-off.
6. **Publishing transcripts** of third-party recordings is the owner's decision. The plan commits only derived fields and short openings.

## Sources

- ivrit.ai Hebrew leaderboard: [Space](https://huggingface.co/spaces/ivrit-ai/hebrew-transcription-leaderboard), [benchmark.csv](https://huggingface.co/spaces/ivrit-ai/hebrew-transcription-leaderboard/raw/main/benchmark.csv), [hebrew-asr-bench](https://github.com/ivrit-ai/hebrew-asr-bench)
- ivrit.ai models: [org](https://huggingface.co/ivrit-ai), [whisper-large-v3-turbo-ct2](https://huggingface.co/ivrit-ai/whisper-large-v3-turbo-ct2), [yi-whisper-large-v3](https://huggingface.co/ivrit-ai/yi-whisper-large-v3), [yi-whisper-large-v3-turbo-ct2](https://huggingface.co/ivrit-ai/yi-whisper-large-v3-turbo-ct2); Marmor et al., [Building an Accurate Open-Source Hebrew ASR System through Crowdsourcing](https://www.isca-archive.org/interspeech_2025/marmor25_interspeech.pdf), Interspeech 2025
- Mattingly & Bailey-Tomecek, [Evaluating ASR for Holocaust Testimonies (Fortunoff)](https://www.lrec-conf.org/proceedings/lrec2026/workshops/htres/pdf/2026.htres-1.10.pdf), LREC 2026 HTRES; [Yiddish testimony ASR (Corpus of Spoken Yiddish in Europe)](http://www.lrec-conf.org/proceedings/lrec2026/workshops/htres/pdf/2026.htres-1.3.pdf), LREC 2026 HTRES
- Other models: [OzLabs Caspi-1.7B](https://huggingface.co/OzLabs/Caspi-1.7B), [Qwen3-ASR report](https://arxiv.org/abs/2601.21337), [Omnilingual ASR](https://arxiv.org/abs/2511.09690), [ZPE Hebrew](https://huggingface.co/Ivreet/zpe-hebrew-asr), [akiva-yiddish/yiddish-whisper-phone](https://huggingface.co/akiva-yiddish/yiddish-whisper-phone), [alphaedge-ai whisper-medium-ydd](https://huggingface.co/alphaedge-ai/whisper-medium-ydd-16384)
- Language ID: [speechbrain/lang-id-voxlingua107-ecapa](https://huggingface.co/speechbrain/lang-id-voxlingua107-ecapa), [VoxLingua107](https://cs.taltech.ee/staff/tanel.alumae/data/voxlingua107/), [facebook/mms-lid-126](https://huggingface.co/facebook/mms-lid-126)
- Speed: [faster-whisper README](https://github.com/SYSTRAN/faster-whisper), [faster-whisper #1030](https://github.com/SYSTRAN/faster-whisper/issues/1030), [RunPod GPU guide](https://www.runpod.io/articles/guides/best-gpu-for-whisper), [CTranslate2 quantization](https://opennmt.net/CTranslate2/quantization.html)
- Kaggle: [notebooks docs](https://www.kaggle.com/docs/notebooks) (JS-rendered; figures via [gpuperhour](https://gpuperhour.com/blog/free-cloud-gpus-and-credits)), [kaggle-api kernels](https://github.com/Kaggle/kaggle-api/blob/main/docs/kernels.md), [kernel metadata](https://github.com/Kaggle/kaggle-api/blob/main/docs/kernels_metadata.md), [datasets](https://github.com/Kaggle/kaggle-api/blob/main/docs/datasets.md), [terms](https://www.kaggle.com/terms)
- Sofer.ai: [create transcription](https://docs.sofer.ai/api-reference/transcribe/create-transcription), [limits](https://docs.sofer.ai/api-limits-and-errors)
