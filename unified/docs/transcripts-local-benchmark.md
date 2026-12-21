# Transcripts and language ID on the owner's own PC: a benchmark

As of 2026-12-21. Measured on this machine with the models chosen in [transcripts-models.md](transcripts-models.md), to answer: how many times faster than real time can this PC transcribe and identify the language, how long would the whole archive take here, and how does that compare with cloud GPUs. Claims are marked **[V]** (measured here or read in a cited source) or **[E]** (estimate). Nothing here was written to `data/`; the transcripts were thrown away.

## Verdict

- **Best local setup for transcripts: the GT 1030 and the CPU running at the same time**, one faster-whisper worker on each: **8.9× real time** together on Hebrew (GPU 5.4× + CPU 3.5×, measured concurrently) **[V]**. The GPU alone does 5.3–5.5×, whisper.cpp on the GPU 6.2×. The CPU alone does 3.2–3.5× with one process, about 4.1× with two.
- **The whole archive (31,700 h) would take about 5 months running 24/7 at Hebrew speed, closer to 6½ months with Yiddish in the mix** (Yiddish ran at about half the speed of Hebrew). The cheap pass, the first 2 minutes of ~16,000 clips (~530 h of audio), takes **3–4 days**.
- **Language ID of every recording (~50,000 × 3 windows) takes about 4–7 days here** with the detector that actually worked (stock Whisper **large-v3**), or about 10–30 hours with VoxLingua107 ECAPA, which got only 2 of our 6 clips right.
- **Recommendation: language ID locally; transcripts in the cloud.** A rented RTX 3090 or L4 does the whole archive for roughly **$350–900** in 1–6 weeks depending on how many GPUs run at once, or Kaggle does it free in about 21 weeks. This PC can do the first-2-minutes pass and soak up leftovers, but it is about a quarter of one L4.
- **Change to the language-ID plan:** on our clips, the VoxLingua107 ECAPA model and the `large-v3-turbo` detector were both poor (2–3 of 6), while **stock `large-v3`'s detector got all 6** (16 of 18 windows). Six clips is a tiny sample; the 300-row calibration in [transcripts-models.md](transcripts-models.md) §2 should include it as a candidate, and probably as the primary vote.

## Setup

| Item | Value |
|---|---|
| CPU | AMD Ryzen 7 3700X, 8 cores / 16 threads |
| RAM | 16 GB |
| GPU | NVIDIA GeForce GT 1030, 2 GB, Pascal, compute capability 6.1, driver 560.94 (CUDA 12.6). The Windows desktop already holds 0.6–1.1 GB of its memory |
| Python | 3.10.7 venv at `C:\Users\ybrin\asr-venv` (outside the repository): faster-whisper 1.2.1, CTranslate2 4.9.4, torch 2.14.1+cpu, SpeechBrain 1.1.2, `nvidia-cublas-cu12` 12.9 and `nvidia-cudnn-cu12` 9.29 (their `bin` folders added to `PATH` for CUDA) |
| whisper.cpp | prebuilt release b5907, `whisper-bin-x64` (CPU) and `whisper-bin-win-cuda-12.4.0-x64`. `ivrit-ai/whisper-large-v3-turbo-ggml` quantized here to q5_0 and q8_0 with `whisper-quantize`; `ggerganov/whisper.cpp` `ggml-large-v3-q5_0.bin` for language ID |
| Scratch | `C:\Users\ybrin\asr-bench\` (scripts `fw_bench.py`, `lid_bench.py`, `wlid_bench.py`; audio; result JSONL). Not in the repository |
| Shared machine | A metadata crawl and other agents' work ran during the tests (CPU load 4–11% before we started, one Python process using about one core). The numbers are therefore **slightly pessimistic** |

CUDA setup took about 5 minutes: two pip packages and `PATH`, no system install. CTranslate2's int8 runs on compute capability 6.1, so the GT 1030 works; float16 does not (needs 7.0).

### Test audio

Six public mp3s from the channel's R2 copies (`ytchassidus/data/archive_ids`, `audio_url`), 64 kbps mono, with a stated `spoken_lang`. Speed tests used a 5-minute excerpt from 1:00 to 6:00 (`ffmpeg -c copy`); language ID used the whole file.

| Clip | archive `key` | Video | Length | `spoken_lang` (method) |
|---|---|---|---|---|
| he1 | 12 | `y_xfIRm8_QE` | 19:30 | he (`speaker_majority`) |
| he2 | 4462 | `EuI5AG-rr0Q` | 16:25 | he (`speaker_majority`) |
| yi1 | 17 | `Ej5MJsbNxx4` | 12:12 | yi (`text_language_word`) |
| yi2 | 2996 | `KKcY5Yhaufo` | 13:07 | yi (`text_language_word`) |
| en1 | 5653 | `LPOfVGWevIs` | 21:23 | en (`playlist_map`) |
| en2 | 5762 | `Ps9B3xPGcUw` | 18:37 | en (`series_majority`) |

The transcripts confirm every label: he1 and he2 are fluent Israeli-accented Hebrew, yi1 and yi2 clearly Yiddish (נישט, איז, מען דארף…), en1 and en2 English with Hebrew terms.

## Results: transcription

Real-time factor (RTF) = seconds of audio per second of wall clock, decoding the mp3 included. faster-whisper settings: `vad_filter=True`, `condition_on_previous_text=False`, language set. whisper.cpp: greedy (`-bs 1 -bo 1`), no VAD. All **[V]**.

| # | Engine, device | Model | Settings | Clip(s) | RTF | Memory |
|---|---|---|---|---|---|---|
| 1 | faster-whisper, CPU | ivrit-ai turbo (he) | int8, 8 threads, beam 1 | he1 / he2 | **3.18× / 3.52×** | 1.6 GB RAM |
| 2 | faster-whisper, CPU | ivrit-ai turbo | int8, 16 threads, beam 1 | he1 | 3.33× | 1.8 GB |
| 3 | faster-whisper, CPU | ivrit-ai turbo | int8, 8 threads, beam 5 | he1 | 2.72× | 1.8 GB |
| 4 | faster-whisper, CPU | ivrit-ai turbo | int8, 8 threads, batched (8) | he1 | 3.55× | 2.7 GB; output had a "כן, כן, כן…" loop the sequential runs did not |
| 5 | faster-whisper, CPU, **2 processes at once** | ivrit-ai turbo | int8, 4 threads each, beam 1 | he1 + he2 | 2.13× + 1.97× = **~4.1× together** | 1.5–1.7 GB each |
| 6 | faster-whisper, CPU | ivrit-ai **yi** turbo | int8, 8 threads, beam 1 | yi1 / yi2 | **1.94× / 1.51×** | 1.6 GB |
| 7 | faster-whisper, CPU | OpenAI turbo (en) | int8, 8 threads, beam 1 | en1 / en2 | 3.08× / 2.93× | 1.7 GB |
| 8 | faster-whisper, CPU | `small` (speed floor) | int8, 8 threads, beam 1 | he1 | 8.03× | 0.5 GB; visibly worse Hebrew |
| 9 | faster-whisper, **GT 1030** | ivrit-ai turbo | int8, beam 1 | he1 | **5.31×** | ~0.9 GB of VRAM for the model |
| 10 | faster-whisper, GT 1030 | ivrit-ai turbo | int8, beam 5 | he1 | **5.52×** | 1.48 GB device total |
| 11 | faster-whisper, GT 1030 | ivrit-ai turbo | int8_float32, beam 1 | he1 | 4.55× | |
| 12 | faster-whisper, GT 1030 | ivrit-ai turbo | int8, batched 4 / 8 | he1 | 3.56× / 2.23× | 1.54 / 1.94 GB: the card runs out of memory and slows |
| 13 | **GT 1030 + CPU at once** | ivrit-ai turbo | GPU int8 beam 5 + CPU int8 8 threads | he1 + he2 | 5.42× + 3.47× = **8.9× together** | |
| 14 | whisper.cpp, CPU | ivrit-ai turbo GGML | q5_0 / q8_0, 8 threads | he1 | 2.50× / 3.04× | |
| 15 | whisper.cpp, **GT 1030** (CUDA) | ivrit-ai turbo GGML | q5_0 / q8_0, 4 CPU threads | he1 | 4.54× / **6.19×** | 1.37 / 1.60 GB device total |

What the table says:

- **CPU:** 16 threads hardly beat 8 (SMT), and batching barely helps. Two processes of 4 threads each get about 25% more out of the CPU than one of 8. Beam 5 costs 15% on the CPU and nothing on the GPU, where the encoder is the bottleneck.
- **GPU:** the GT 1030 runs the turbo model in int8 at about 5.4×, and it leaves the CPU almost idle (14–23% system load), so a CPU worker beside it keeps its full speed (row 13). Batching does not fit in 2 GB. whisper.cpp's CUDA build with q8_0 was a little faster (6.2×, greedy, no VAD) but was not tested beside a CPU worker.
- **Yiddish runs at about half the speed of Hebrew** (1.5–1.9× against 3.2–3.5× on the same CPU settings). The Yiddish clips produce more tokens per second of speech; we did not dig further.
- **The text is real:** Hebrew reads correctly ("המקום. המקום פירושו המרכז. משם מתחיל הכל…"), with the expected misspellings where the speaker quotes in Ashkenazi pronunciation: Tanya ch. 9's "שמקליפת נוגה" came out "משמעטליפס נויגה". English is fluent ("Parashas Bereshis, the Fidic Rebbe, writes in a letter…", with "Eur" for אור). Yiddish is readable Chassidic Yiddish with Lashon Kodesh in Hebrew spelling (יוסף, מנשה, סור מהרע), some garbled words. The speed numbers measure real transcription, not loops on silence.

## Results: language ID

Three 30 s windows per recording, centred at 20%, 50% and 80%. A row counts as right when 2 of 3 windows give its language. Whisper's de/nl are folded to yi, as in `chasidut/scripts/audio_overrides.py`. All **[V]**.

| Method | Device | Seconds per window | Right (of 6 clips) | Windows right (of 18) | Notes |
|---|---|---|---|---|---|
| SpeechBrain VoxLingua107 ECAPA | CPU, 4 threads | **0.76** | 2 (3 with nl→yi) | 8 (10 with nl→yi) | he2 → yi, yi1 → he, en1 → yi. Load 2.8 s |
| same | CPU, 1 thread | 1.87 | same | | |
| Whisper `large-v3-turbo` detector (faster-whisper) | GT 1030 | 3.10 | 3 | 10 | he1 and he2 → **en**; yi1 → he |
| same | CPU, 8 threads | 7.83 | 3 | 10 | |
| **Whisper `large-v3` detector** (faster-whisper, int8) | CPU, 8 threads | **8.79** | **6** | **16** | the misses: one he2 window → ar (p 0.40), one en1 window → yi |
| **Whisper `large-v3` q5_0** (whisper.cpp `-dl`) | GT 1030 | **6.89** | **6** | **16** | same two misses. Device memory full (1.9 GB), so possibly slowed by spill |
| Whisper `large-v3` int8 (faster-whisper) | GT 1030 | — | — | — | does not fit beside the desktop: 2 files in 400 s, then stopped |
| he/yi likelihood tie-break (60 s with each ivrit-ai model, higher `avg_logprob` wins) | CPU, 8 threads | 31 s per 60 s run, ~63 s per row | 3 of the 4 he/yi clips | | yi1 → he. The two models' log-probabilities are not on one scale |

Six clips cannot calibrate anything, but they are enough to show that the cheap detectors fail on exactly the material we care about (Israeli Hebrew taken for English or Yiddish, Chassidic Yiddish taken for Hebrew). The turbo detector is the turbo decoder, which was fine-tuned for transcription; the large-v3 decoder keeps the original language head. Because both share the same 32-layer encoder, large-v3 detection costs about the same as turbo's.

## Whole-archive estimates for this PC

Rates are the measured Hebrew ones; "with Yiddish" assumes a third of the hours are Yiddish at half speed **[E]**. Running 24/7; "d" = days.

| Setup | RTF (Hebrew) | Full archive, 31,700 h | … with Yiddish | First 2 min of ~16,000 clips (533 h) |
|---|---|---|---|---|
| CPU only, 1 process × 8 threads | 3.3× | 9,600 h = 400 d | ~12,600 h = 525 d | ~9 d |
| CPU only, 2 processes × 4 threads | 4.1× | 7,700 h = 320 d | ~10,100 h = 420 d | ~7 d |
| GT 1030 only (faster-whisper int8) | 5.4× | 5,900 h = 245 d | ~7,700 h = 320 d | ~5½ d |
| GT 1030 only (whisper.cpp q8_0) | 6.2× | 5,100 h = 213 d | ~6,700 h = 280 d | ~4½ d |
| **GT 1030 + CPU together** (measured, row 13) | **8.9×** | **3,560 h = 148 d (~5 months)** | **~4,650 h = 194 d (~6½ months)** | **~3–3½ d** |

Language ID, 50,000 recordings × 3 windows = 150,000 windows:

| Method | Rate | Time |
|---|---|---|
| ECAPA, CPU, one 4-thread process | 0.76 s/window | 32 h; ~10–15 h with 3–4 processes **[E]**. Not accurate enough alone |
| large-v3 detector, CPU only | 8.8 s/window | 366 h = 15 d |
| large-v3 detector, GT 1030 (whisper.cpp) + CPU (faster-whisper) at once | ~3.9 s/window combined **[E]** | 161 h = **6.7 d** |
| same, adaptive: one window, two more only when p < 0.8 or the top language is not he/yi/en (2 of our 6 clips needed them, so ~1.7 windows per row) **[E]** | | ~90 h = **3.8 d** |

Only the rows with no spoken language need it, so the real job is smaller than 50,000 rows ([spoken-lang.md](spoken-lang.md): 17,043 recordings already have a stated language).

**Downloads are not the bottleneck.** The six files came from R2 at 7.7–15 MB/s (about 90 Mbit/s on average) **[V]**. At 64 kbps an hour of audio is 28.8 MB, so the whole archive is about 910 GB, about 25 h of downloading (HM and otzer originals may be up to twice that). Language ID with HTTP Range requests needs about 0.7 MB per recording, 36 GB in all, about an hour; at the recapture rules' ≤ 2 requests a second per host, the 150,000 requests take about 21 h for a single host, in parallel with the computing **[E]**.

**Power:** at ~150–200 W for 4,650 h, about 700–900 kWh, roughly **$100–180** of electricity at $0.15–0.20/kWh **[E]**.

## Comparison with the cloud

Cloud speeds are **single-stream** faster-whisper `large-v3-turbo` int8 from RunPod's 23-GPU benchmark ([RunPod](https://www.runpod.io/articles/guides/best-gpu-for-whisper), no batching) **[V]**, except the T4 (the estimate in [transcripts-models.md](transcripts-models.md)) and the A10G (not measured anywhere we found; set between L4 and A100) **[E]**. Batching on a 24 GB card is typically 2–4× faster again (faster-whisper's README: 3.7× for large-v2 on an RTX 3070 Ti), so these costs are upper bounds **[E]**. Prices: [Hugging Face Inference Endpoints](https://huggingface.co/docs/inference-endpoints/en/pricing) and [RunPod Secure Cloud](https://www.runpod.io/pricing), read 2026-12-21 **[V]**. Add ~30% to time and cost if a third of the hours are Yiddish **[E]**.

| Option | $/GPU-hour | RTF (turbo) | GPU-hours for 31,700 h | Cost | Wall clock, 1 GPU / 4 GPUs |
|---|---|---|---|---|---|
| **This PC (GT 1030 + CPU)** | electricity | 8.9× | 3,560 | ~$100–180 | **148 d** / — |
| **Kaggle, T4 ×2, free** | $0 | 25–40× per T4 **[E]**; 50 audio-h per session-hour | ~630 session-h | $0 | **~21 weeks** at ~30 GPU-h a week |
| HF Endpoint, T4 | $0.50 | ~25× **[E]** | 1,270 | ~$630 | 53 d / 13 d |
| HF Endpoint, L4 (AWS; GCP $0.70) | $0.80 | 31.5× | 1,010 | ~$810 (GCP ~$700) | 42 d / 10.5 d |
| HF Endpoint, A10G | $1.00 | ~35× **[E]** | 910 | ~$910 | 38 d / 9.5 d |
| HF Endpoint, A100 80 GB (AWS) | $2.50 | 45.1× (PCIe) | 700 | ~$1,760 | 29 d / 7.3 d |
| RunPod, RTX 3090 | $0.50 | 43.8× | 720 | **~$360** | 30 d / 7.5 d |
| RunPod, L4 | $0.69 | 31.5× | 1,010 | ~$690 | 42 d / 10.5 d |
| RunPod, L40S | $1.09 | 58.3× | 540 | ~$590 | 23 d / 5.7 d |
| RunPod, A100 PCIe | $2.09 | 45.1× | 700 | ~$1,470 | 29 d / 7.3 d |

This PC is worth about **a quarter of one L4** (8.9× against 31.5×). Running it for five months saves roughly $350–800 of rental, or does in parallel what Kaggle's quota does free in the same five months.

## Recommendation

1. **Language ID: here, locally.** Use the stock `large-v3` detector on the GT 1030 (whisper.cpp q5_0) and on the CPU (faster-whisper int8) at the same time, adaptively (one window, more when unsure): about 4 days for everything, nothing to pay, no quota used. Keep ECAPA as a fast second vote, not the deciding one. Calibrate on the 300 rows planned in [transcripts-models.md](transcripts-models.md) §2 before trusting it.
2. **First 2 minutes (~16,000 clips): here or on Kaggle.** 3–4 days on this PC, or 10–15 GPU-hours of Kaggle's quota. Either is fine; locally it needs no upload of queues.
3. **Full transcripts: in the cloud.** Kaggle's free T4s if 5 months is acceptable; otherwise rent RTX 3090s or L4s on RunPod (~$350–700 for everything, 1–2 weeks with 4 GPUs, less with batching). Hugging Face Endpoints cost about the same per hour as RunPod but need a custom handler and bill idle minutes; a plain pod running our own script is simpler. This PC can run full transcripts as a background filler at ~9× (about 210 hours of audio a day) between passes.

## Open points

- Six clips. Speeds are stable across clips (±10%), but the language-ID accuracy figures are anecdotes until the calibration set measures them.
- Yiddish speed was measured on the CPU only; on the GPU it is assumed to be half of Hebrew as well **[E]**.
- whisper.cpp on the GPU was not run beside a CPU worker, and the large-v3 language-ID run filled the card's memory; closing desktop apps (which hold 0.6–1.1 GB of the GT 1030) would likely make both faster **[E]**.
- RunPod's figures are one published benchmark, single-stream; the bake-off on Kaggle (pass 0 in [transcripts-models.md](transcripts-models.md)) should replace the T4 estimate.

## Sources

- RunPod, [Best GPU for Whisper](https://www.runpod.io/articles/guides/best-gpu-for-whisper) (faster-whisper int8, single-stream, 23 GPUs); [RunPod pricing](https://www.runpod.io/pricing)
- Hugging Face, [Inference Endpoints pricing](https://huggingface.co/docs/inference-endpoints/en/pricing)
- [faster-whisper README](https://github.com/SYSTRAN/faster-whisper) (batched vs sequential benchmark); [faster-whisper #1030](https://github.com/SYSTRAN/faster-whisper/issues/1030)
- [whisper.cpp releases](https://github.com/ggml-org/whisper.cpp/releases) (b5907 Windows builds); models [ivrit-ai/whisper-large-v3-turbo-ggml](https://huggingface.co/ivrit-ai/whisper-large-v3-turbo-ggml), [ggerganov/whisper.cpp](https://huggingface.co/ggerganov/whisper.cpp), [ivrit-ai/whisper-large-v3-turbo-ct2](https://huggingface.co/ivrit-ai/whisper-large-v3-turbo-ct2), [ivrit-ai/yi-whisper-large-v3-turbo-ct2](https://huggingface.co/ivrit-ai/yi-whisper-large-v3-turbo-ct2), [mobiuslabsgmbh/faster-whisper-large-v3-turbo](https://huggingface.co/mobiuslabsgmbh/faster-whisper-large-v3-turbo), [Systran/faster-whisper-large-v3](https://huggingface.co/Systran/faster-whisper-large-v3), [speechbrain/lang-id-voxlingua107-ecapa](https://huggingface.co/speechbrain/lang-id-voxlingua107-ecapa)
- [CTranslate2 quantization](https://opennmt.net/CTranslate2/quantization.html) (int8 on compute capability ≥ 6.1, float16 ≥ 7.0)
