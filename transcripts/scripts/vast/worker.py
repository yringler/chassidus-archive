"""Runs ON a rented GPU instance: transcribe a queue of audio URLs with faster-whisper / CTranslate2.

Sent over by run.py. It holds no credentials: it reads public (or presigned read-only) URLs and
writes text. Everything lives under --dir (default /w):

  plan.json          {"mode": "bench"|"bulk"|"stream", "configs": [...], "host_rate": {...}, "fetch_threads": n}
                     stream = bulk whose queue/ files arrive while it runs (agent.py), until queue/END exists
  queue/*.jsonl      rows {"qid", "url", "ext", "dur", "models": ["he"|"yi"|"en"|"he-large", ...]}
  audio/             downloads (deleted after use in bulk mode)
  out/<config>.jsonl one line per (qid, model), written as each finishes
  out/<config>.meta.json   wall time, audio seconds, stage seconds, GPU load, versions, revisions
  DONE               written at the very end

One config = one set of settings: procs (processes on the GPU, each with its own model copy), prep (CPU
processes that decode, find speech and compute mel ahead of them; 0 = each GPU process does its own), batch, beam, compute
(float16 | int8_float16 | int8), vad (true/false), ts (timestamp tokens inside a 30 s chunk), align
(the time of every word, by aligning the finished text to the audio; the text is not changed),
repair (decode looping chunks again), models (only these), limit_s (first seconds of each file).

The decoding is faster-whisper's BatchedInferencePipeline taken apart (same VAD defaults, same chunks,
same generate call), so each stage can be timed and looping chunks decoded again.
"""
import argparse
import glob
import hashlib
import json
import multiprocessing as mp
import os
import re
import subprocess
import sys
import threading
import time
import zlib
import urllib.error
import urllib.request
from urllib.parse import quote, urlparse

MODELS = {
    "he": ("ivrit-ai/whisper-large-v3-turbo-ct2", "he"),
    "yi": ("ivrit-ai/yi-whisper-large-v3-turbo-ct2", "yi"),
    "en": ("mobiuslabsgmbh/faster-whisper-large-v3-turbo", "en"),
    "he-large": ("ivrit-ai/whisper-large-v3-ct2", "he"),      # the slower, fuller models: a second try (docs/second-pass.md)
    "en-large": ("Systran/faster-whisper-large-v3", "en"),
}
# The model revisions everything was measured with: a run asks for exactly these
REVISIONS = {"he": "72ad623a37947395efcc3933132353790e5a12f5", "yi": "31dd790a4f7aca71b4ed1933142306e094a77a6d",
             "en": "0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf",
             "he-large": "e9ed4a4a98d761b0f617d668303de2c514236c66", "en-large": "edaa852ec7e145841d8ffdb056a99866b5f0a478"}
EN_PROMPT = ("Chassidus, Tanya, maamar, sicha, farbrengen, the Rebbe, Likkutei Sichos, Hayom Yom, Alter Rebbe, "
             "Mitteler Rebbe, Tzemach Tzedek, Rebbe Maharash, Rebbe Rashab, Frierdiker Rebbe, Torah Ohr, "
             "Likkutei Torah, Hashem, Moshiach.")
DEFAULT_CFG = {"name": "base", "procs": 1, "prep": 0, "batch": 16, "beam": 5, "compute": "float16", "vad": True, "ts": False, "align": False,
               "repair": False, "limit_s": None, "models": None, "max_new": None}
LOOP_CR = 2.4     # comp_ratio above this, or
FIXED, NO_TIMES, ODD_RATE, NO_VAD = 1, 2, 4, 8    # flags of a segment
LOW_SPEECH = 0.6  # the speech finder accepts less than this share of a file: hear what it dropped too
LONGEST_WORD = 4.0   # seconds; a longer one is a word stretched over singing or noise
GAP_LP = -0.8     # ... and keep that text only from this confidence on
LOOP_REP = 0.3    # repeats above this: a decoding loop
T0 = time.time()


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


# ---------- downloads ----------

class HostRate:
    """At most rate[host] requests a second; on 403, 429 or 5xx the host pauses 30, 60, 120, 240, 480 s,
    and on the sixth strike in a row it is dropped for the run."""
    def __init__(self, rates, default=2.0):
        self.rates, self.default = rates, default
        self.lock, self.next, self.strikes, self.dead = threading.Lock(), {}, {}, set()

    def wait(self, host):
        if host in self.dead:
            raise IOError(f"host {host} dropped by the stop guard")
        with self.lock:
            now = time.time()
            t = max(now, self.next.get(host, 0.0))
            self.next[host] = t + 1.0 / self.rates.get(host, self.default)
        if t > now:
            time.sleep(t - now)

    def bad(self, host):
        with self.lock:
            k = self.strikes[host] = self.strikes.get(host, 0) + 1
            if k >= 6:
                self.dead.add(host)
            else:
                self.next[host] = max(self.next.get(host, 0.0), time.time() + 30 * 2 ** (k - 1))
        log("stop guard:", host, "strike", k)

    def good(self, host):
        self.strikes[host] = 0


def ascii_url(url):
    """Percent-encode Hebrew letters and spaces; what is already encoded stays."""
    return quote(url, safe="%/:=&?~#+!$,;'@()*[]")


def fetch(url, path, rate):
    url = ascii_url(url)
    host = urlparse(url).hostname or ""
    for attempt in range(4):
        rate.wait(host)
        t = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "audio-fetch/1.0"})
            n, sha = 0, hashlib.sha256()
            with urllib.request.urlopen(req, timeout=60) as r, open(path + ".part", "wb") as f:
                want = int(r.headers.get("Content-Length") or 0)
                while True:
                    b = r.read(1 << 18)
                    if not b:
                        break
                    f.write(b)
                    sha.update(b)
                    n += len(b)
            if want and n != want:
                raise IOError(f"short read {n}/{want}")
            os.replace(path + ".part", path)
            rate.good(host)
            return {"host": host, "bytes": n, "s": round(time.time() - t, 3), "sha256": sha.hexdigest()}
        except urllib.error.HTTPError as e:
            if e.code in (403, 429) or e.code >= 500:
                rate.bad(host)
            else:
                raise IOError(f"HTTP {e.code}") from None
        except (OSError, TimeoutError) as e:
            log("fetch retry", attempt, repr(e)[:120])
            time.sleep(3 * (attempt + 1))
    raise IOError("fetch failed")


# ---------- transcription (in worker processes) ----------

def comp_ratio(text):
    """Compression ratio with one byte a letter. Whisper's own test compresses UTF-8, where every Hebrew letter
    shares a lead byte: ordinary Yiddish then scores 2.4 at the median and half of it looks like a loop."""
    b = text.encode("cp1255", "ignore")
    return len(b) / len(zlib.compress(b)) if b else 0.0


def repeats(text):
    """Share of the text's three-word sequences that already occurred in it."""
    w = re.findall(r"\w+", text)
    n = len(w) - 2
    return 1 - len({tuple(w[i: i + 3]) for i in range(n)}) / n if n >= 6 else 0.0


def is_loop(text):
    return comp_ratio(text) > LOOP_CR or repeats(text) > LOOP_REP


def decode(path, limit_s=None):
    """Any audio file -> mono 16 kHz float32. Our own loop over PyAV: faster-whisper 1.2.1's decode_audio does not
    run on PyAV 19, and this one skips damaged packets instead of failing the file. A file whose sample rate or channels
    change on the way (8 files of run r1) gets a new resampler at each change: PyAV's refuses a frame unlike its first."""
    import av
    import numpy as np
    out, n, shape = [], 0, None

    def keep(xs):
        nonlocal n
        for x in xs:
            out.append(x.to_ndarray().reshape(-1))
            n += len(out[-1])
    with av.open(path) as c:
        st = c.streams.audio[0]
        rs = None
        for pk in c.demux(st):
            try:
                frames = pk.decode()
            except av.error.InvalidDataError:
                continue
            for fr in frames:
                fr.pts = None
                now = (fr.sample_rate, fr.layout.name, fr.format.name)
                if now != shape:
                    if rs:
                        keep(rs.resample(None))      # what the old one still holds
                    rs, shape = av.AudioResampler(format="flt", layout="mono", rate=16000), now
                keep(rs.resample(fr))
            if limit_s and n >= limit_s * 16000:
                break
    a = np.concatenate(out).astype(np.float32) if out else np.zeros(0, np.float32)
    return a[: int(limit_s * 16000)] if limit_s else a


def to_file_times(words, meta, sr=16000):
    """Word times inside a glued chunk -> seconds in the file. A chunk is speech clips with the silence between them left
    out; each word belongs to the clip its middle falls in and never reaches past that clip, so no word is
    stretched over a removed pause."""
    import bisect
    ends = [0.0]
    for c in meta["segments"]:
        ends.append(ends[-1] + (c["end"] - c["start"]) / sr)
    out, last = [], 0.0
    for w in words:
        a, b = w["start"] - meta["offset"], w["end"] - meta["offset"]
        j = min(max(bisect.bisect_right(ends, (a + b) / 2) - 1, 0), len(ends) - 2)
        base = meta["segments"][j]["start"] / sr - ends[j]
        a, b = min(max(a, ends[j]), ends[j + 1]) + base, max(min(b, ends[j + 1]), ends[j]) + base
        a = max(a, last)
        last = max(a, min(b, a + LONGEST_WORD))
        out.append({"word": w["word"], "start": a, "end": last, "probability": w.get("probability", 0.0)})
    return out


def tokens(words):
    """Whisper's words regrouped as the space-separated words of the joined text: [[text, start, end, probability], ...]"""
    text = "".join(w["word"] for w in words)
    own = [w for w in words for _ in w["word"]]
    return [[m.group(), own[m.start()]["start"], own[m.end() - 1]["end"],
             min(w["probability"] for w in own[m.start(): m.end()])] for m in re.finditer(r"\S+", text)]


def phrases(toks, least=3.0, most=12.0, gap=1.0):
    """The words of one chunk (tokens()) cut into phrases: after . ? ! once a phrase is a second long, after a comma or a
    pause of half a second once it is `least` seconds long, at `most` seconds, and always at a pause of `gap` seconds."""
    out, cur = [], []
    for i, t in enumerate(toks):
        cur.append(t)
        n = t[2] - cur[0][1]
        nxt = toks[i + 1] if i + 1 < len(toks) else None
        pause = nxt[1] - t[2] if nxt else 0
        if nxt is None or pause >= gap or n >= most or (n >= 1 and t[0][-1:] in ".?!") or \
                (n >= least and (t[0][-1:] in ",;:" or pause > 0.5)):
            out.append(cur)
            cur = []
    return out


def odd_rate(n_words, seconds):
    """Too many or too few words for the time: singing, a loop, or text invented over noise."""
    return n_words > 7 * max(seconds, 0.3) + 2 or (seconds > 6 and n_words < 0.35 * seconds)


def hum_share(audio, sr=16000):
    """Share of the sound's energy below 60 Hz (mains hum, a constant offset), the median of up to nine 30 s windows."""
    import numpy as np
    n = 30 * sr
    if len(audio) < n:
        return 0.0
    out = []
    for k in range(min(9, len(audio) // n)):
        a = int(k * (len(audio) - n) / max(1, min(9, len(audio) // n) - 1))
        f = np.abs(np.fft.rfft(audio[a: a + n])) ** 2
        out.append(float(f[: 60 * 30].sum() / max(f.sum(), 1e-12)))
    return sorted(out)[len(out) // 2]


def high_pass(audio, hz=100.0, sr=16000, block=60):
    """The sound without what lies below `hz`, a minute at a time with a second of overlap on each side."""
    import numpy as np
    out = np.empty_like(audio)
    n = block * sr
    for i in range(0, len(audio), n):
        a, b = max(0, i - sr), min(len(audio), i + n + sr)
        f = np.fft.rfft(audio[a: b])
        w = np.fft.rfftfreq(b - a, 1 / sr)
        f *= 1 / np.sqrt(1 + (hz / np.maximum(w, 1e-3)) ** 8)
        x = np.fft.irfft(f, b - a)
        out[i: i + n] = x[i - a: i - a + min(n, len(audio) - i)]
    return out


def dropped(audio, clips, sr=16000, least=10, piece=30):
    """Stretches of at least `least` s between the speech finder's clips that are not quiet, in pieces of up to 30 s, as clips
    marked `gap`. Quiet = 20 dB or more under the file's loud seconds."""
    import numpy as np
    sec = audio[: len(audio) // sr * sr].reshape(-1, sr)
    if not len(sec):
        return []
    db = 20 * np.log10(np.sqrt((sec ** 2).mean(1)) + 1e-6)
    floor = np.percentile(db, 90) - 20
    out, at = [], 0
    for c in [*clips, {"start": len(audio), "end": len(audio)}]:
        if c["start"] - at >= least * sr:
            for a in range(at, c["start"], piece * sr):
                b = min(a + piece * sr, c["start"])
                loud = db[a // sr: max(a // sr + 1, b // sr)]
                if b - a >= 2 * sr and len(loud) and (loud > floor).mean() > 0.3:
                    out.append({"start": a, "end": b, "gap": True})
        at = c["end"]
    return out


def glue(audio, clips, sr=16000, longest=30):
    """Join consecutive speech clips into chunks of at most 30 s, silence left out: what faster-whisper's
    collect_chunks does, except that its metadata drops the first clip of every chunk after the first (1.2.1),
    which would shift the times."""
    import numpy as np
    groups, n, most = [], 0, longest * sr
    # the finder now and then returns a clip longer than a chunk; the model would hear only its first 30 s
    clips = [{**c, "start": a, "end": min(a + most, c["end"])} for c in clips for a in range(c["start"], c["end"], most)]
    for c in clips:
        d = c["end"] - c["start"]
        if not groups or n + d > longest * sr or c.get("gap") or groups[-1][-1].get("gap"):
            groups.append([])
            n = 0
        groups[-1].append(c)
        n += d
    chunks, meta, total = [], [], 0
    for g in groups:
        chunks.append(np.concatenate([audio[c["start"]: c["end"]] for c in g]))
        d = len(chunks[-1])
        meta.append({"offset": total / sr, "duration": d / sr, "segments": g, "gap": bool(g[0].get("gap"))})
        total += d
    return chunks, meta


class Engine:
    def __init__(self, cfg, model_dir):
        import logging
        from faster_whisper import BatchedInferencePipeline, WhisperModel
        logging.getLogger("faster_whisper").setLevel(logging.ERROR)
        self.cfg, self.model_dir, self.models = cfg, model_dir, {}
        self.WhisperModel, self.Pipe = WhisperModel, BatchedInferencePipeline
        self.st = {"decode": 0.0, "vad": 0.0, "mel": 0.0, "gpu": 0.0, "repair": 0.0, "load": 0.0}

    def get(self, name):
        if name not in self.models:
            t = time.time()
            m = self.WhisperModel(os.path.join(self.model_dir, name), device=os.environ.get("ASR_DEVICE", "cuda"),
                                  compute_type=self.cfg["compute"],
                                  cpu_threads=1)
            self.models[name] = (m, self.Pipe(model=m))
            self.st["load"] += time.time() - t
        return self.models[name]

    def prepare(self, path):
        """Decode, VAD and mel of one file: reused by every model that reads it (same mel settings)."""
        from faster_whisper.vad import VadOptions, get_speech_timestamps
        t = time.time()
        audio = decode(path, self.cfg["limit_s"])
        self.st["decode"] += time.time() - t
        t = time.time()
        dur = len(audio) / 16000
        self.hum = round(hum_share(audio), 2)
        if self.hum > 0.3:
            audio = high_pass(audio)
        if self.cfg["vad"]:
            clips = get_speech_timestamps(audio, VadOptions(max_speech_duration_s=30, min_silence_duration_ms=160))
            speech = sum(c["end"] - c["start"] for c in clips) / 16000
            if speech < LOW_SPEECH * dur:
                clips = sorted([*clips, *dropped(audio, clips)], key=lambda c: c["start"])
            chunks, meta = glue(audio, clips)
        else:
            n = 30 * 16000
            chunks = [audio[i: i + n] for i in range(0, len(audio), n) if len(audio[i: i + n]) > 1600]
            meta = [{"offset": i * 30.0, "duration": len(c) / 16000,
                     "segments": [{"start": i * n, "end": i * n + len(c)}]} for i, c in enumerate(chunks)]
            speech = dur
        self.st["vad"] += time.time() - t
        return audio, dur, speech, chunks, meta, {"hum": self.hum}

    def mel(self, prep, fe):
        import numpy as np
        from faster_whisper.audio import pad_or_trim
        _, _, _, chunks, _, cache = prep
        if None in cache:     # computed by a prep process
            return cache[None]
        k = getattr(fe, "n_fft", 0), fe.mel_filters.shape
        if k not in cache:
            t = time.time()
            cache[k] = np.stack([pad_or_trim(fe(c)[..., :-1]) for c in chunks]) if chunks else []
            self.st["mel"] += time.time() - t
        return cache[k]

    def options(self, tok, lang, **over):
        from faster_whisper.transcribe import TranscriptionOptions, get_suppressed_tokens
        kw = dict(beam_size=self.cfg["beam"], best_of=5, patience=1, length_penalty=1, repetition_penalty=1,
                  no_repeat_ngram_size=0, log_prob_threshold=-1.0, no_speech_threshold=0.6,
                  compression_ratio_threshold=LOOP_CR, condition_on_previous_text=False,
                  prompt_reset_on_temperature=0.5, temperatures=[0.0],
                  initial_prompt=EN_PROMPT if lang == "en" else None, prefix=None, suppress_blank=True,
                  suppress_tokens=get_suppressed_tokens(tok, [-1]), without_timestamps=not self.cfg["ts"],
                  max_initial_timestamp=0.0, word_timestamps=self.cfg["align"], prepend_punctuations="\"'“¿([{-",
                  append_punctuations="\"'.。,，!！?？:：”)]}、",
                  multilingual=False, max_new_tokens=self.cfg["max_new"], clip_timestamps=[],
                  hallucination_silence_threshold=None, hotwords=None)
        kw.update(over)
        return TranscriptionOptions(**kw)

    def run(self, prep, name):
        from faster_whisper.tokenizer import Tokenizer
        model, pipe = self.get(name)
        lang = MODELS[name][1]
        feats = self.mel(prep, model.feature_extractor)
        _, dur, speech, chunks, meta, _ = prep
        tok = Tokenizer(model.hf_tokenizer, model.model.is_multilingual, task="transcribe", language=lang)
        opt = self.options(tok, lang)
        t = time.time()
        out = []

        def forward(f, m, o):
            pipe.last_speech_timestamp = 0.0
            try:
                return pipe.forward(f, tok, m, o)
            except (IndexError, ValueError, TypeError):   # alignment can fail on an odd chunk: find it, keep its text
                if not o.word_timestamps:
                    raise
                if len(m) > 1:
                    return [forward(f[k: k + 1], m[k: k + 1], o)[0] for k in range(len(m))]
                o.word_timestamps = False
                try:
                    return pipe.forward(f, tok, m, o)
                finally:
                    o.word_timestamps = True
        for i in range(0, len(chunks), self.cfg["batch"]):
            out += forward(feats[i: i + self.cfg["batch"]], meta[i: i + self.cfg["batch"]], opt)
        self.st["gpu"] += time.time() - t
        whole = lambda g: "".join(s["text"] for s in g)  # noqa: E731
        loops = [i for i, segs in enumerate(out) if is_loop(whole(segs))]
        fixed = 0
        if self.cfg["repair"] and loops:
            t = time.time()
            for over in ({"no_repeat_ngram_size": 4, "repetition_penalty": 1.1},
                         {"temperatures": [0.4], "beam_size": 1, "no_repeat_ngram_size": 4}):
                left = [i for i in loops if is_loop(whole(out[i]))]
                if not left:
                    break
                o2 = self.options(tok, lang, **over)
                for j in range(0, len(left), self.cfg["batch"]):
                    ix = left[j: j + self.cfg["batch"]]
                    for i, segs in zip(ix, forward(feats[ix], [meta[i] for i in ix], o2)):
                        if comp_ratio(whole(segs)) < comp_ratio(whole(out[i])):
                            out[i] = segs
                            for s in segs:
                                s["fixed"] = 1
            fixed = sum(1 for i in loops if not is_loop(whole(out[i])))
            self.st["repair"] += time.time() - t
        segs, no_times = [], 0
        for k, group in enumerate(out):
            gap = meta[k].get("gap")
            if gap and (is_loop(whole(group)) or min((s["avg_logprob"] for s in group), default=-9) < GAP_LP):
                continue
            for s in group:
                if not s["text"].strip():
                    continue
                flag = (FIXED if s.get("fixed") else 0) | (NO_VAD if gap else 0)
                conf = [round(s["avg_logprob"], 3), round(s["no_speech_prob"], 3), round(comp_ratio(s["text"]), 2)]
                if s.get("words"):
                    for ph in phrases(tokens(to_file_times(s["words"], meta[k]))):
                        a, b = round(ph[0][1], 2), round(ph[-1][2], 2)
                        ws = [x for _, u, v, p in ph for x in (round(100 * (u - a)), round(100 * (v - u)), round(100 * p))]
                        segs.append([a, b, " ".join(t[0] for t in ph), *conf,
                                     flag | (ODD_RATE if odd_rate(len(ph), b - a) else 0), ws])
                else:
                    no_times += 1
                    # the whole chunk, or with timestamp tokens a piece of it
                    ends = to_file_times([{"word": "", "start": x, "end": x} for x in (s["start"], s["end"])], meta[k])
                    segs.append([round(ends[0]["start"], 2), round(ends[1]["end"], 2), s["text"].strip(), *conf,
                                 flag | NO_TIMES, []])
        w = [max(0.01, s[1] - s[0]) for s in segs]
        return {"dur": round(dur, 1), "speech": round(speech, 1), "chunks": len(chunks), "loops": len(loops),
                "fixed": fixed, "no_times": no_times, "hum": prep[-1].get("hum", 0.0), "words": sum(len(s[2].split()) for s in segs),
                "avg_logprob": round(sum(s[3] * x for s, x in zip(segs, w)) / sum(w), 4) if segs else None,
                "segs": segs}


def prep_main(idx, cfg, base, files, jobs, results):
    """A CPU process: audio file -> speech chunks and their mel, saved for a GPU process."""
    import numpy as np
    from faster_whisper.feature_extractor import FeatureExtractor
    eng = Engine(cfg, None)
    fe = FeatureExtractor(feature_size=cfg.get("n_mels", 128))
    while True:
        job = files.get()
        if job is None:
            break
        try:
            _, dur, speech, chunks, meta, cache = eng.prepare(job["path"])
            f = eng.mel((None, dur, speech, chunks, meta, cache), fe)
            job["mel"] = os.path.join(base, "audio", f"mel{idx}_{job['qid'].replace(':', '_')}.npy")
            np.save(job["mel"], np.asarray(f, dtype=np.float32))
            job["prep"] = (dur, speech, len(chunks), meta, eng.hum)
        except Exception as e:  # noqa: BLE001
            job["prep_err"] = f"prep: {e!r}"[:300]
        if job.get("rm"):
            try:
                os.remove(job["path"])
            except OSError:
                pass
        jobs.put(job)
    results.put(("prep_exit", idx, eng.st))


def proc_main(idx, cfg, base, jobs, results, barrier):
    try:
        eng = Engine(cfg, os.path.join(base, "models"))
        for m in cfg["preload"]:
            eng.get(m)
        results.put(("ready", idx, None))
        barrier.wait()
        while True:
            job = jobs.get()
            if job is None:
                break
            path = job["path"]
            try:
                if job.get("prep_err"):
                    raise RuntimeError(job["prep_err"])
                if "prep" in job:
                    import numpy as np
                    dur, speech, n, meta, hum = job["prep"]
                    prep = (None, dur, speech, range(n), meta, {None: np.load(job["mel"]), "hum": hum})
                    os.remove(job["mel"])
                else:
                    prep = eng.prepare(path)
                for m in job["models"]:
                    t = time.time()
                    r = eng.run(prep, m)
                    r.update(qid=job["qid"], model=m, cfg=cfg["name"], secs=round(time.time() - t, 2),
                             at=round(time.time()), audio=job.get("audio"))
                    results.put(("row", idx, r))
            except Exception as e:  # noqa: BLE001
                import traceback
                results.put(("row", idx, {"qid": job["qid"], "cfg": cfg["name"], "err": repr(e)[:300],
                                          "tb": traceback.format_exc()[-600:]}))
            if job.get("rm") and "prep" not in job:
                try:
                    os.remove(path)
                except OSError:
                    pass
            results.put(("filedone", idx, job["qid"]))
        results.put(("exit", idx, eng.st))
    except Exception as e:  # noqa: BLE001
        import traceback
        results.put(("dead", idx, repr(e)[:300] + traceback.format_exc()[-800:]))
        try:
            barrier.abort()
        except Exception:  # noqa: BLE001
            pass


class GpuWatch(threading.Thread):
    def __init__(self):
        super().__init__(daemon=True)
        self.p = subprocess.Popen(["nvidia-smi", "--query-gpu=utilization.gpu,memory.used,power.draw",
                                   "--format=csv,noheader,nounits", "-l", "1"], stdout=subprocess.PIPE, text=True)
        self.rows, self.cpu0 = [], self.cpu()
        self.start()

    @staticmethod
    def cpu():
        """CPU seconds used by this container's processes, from the cgroup (else the whole host's)."""
        for p, k in (("/sys/fs/cgroup/cpu.stat", "usage_usec"),):
            try:
                for line in open(p):
                    if line.startswith(k):
                        return int(line.split()[1]) / 1e6
            except OSError:
                pass
        try:
            return int(open("/sys/fs/cgroup/cpuacct/cpuacct.usage").read()) / 1e9
        except OSError:
            return 0.0

    def run(self):
        for line in self.p.stdout:
            try:
                self.rows.append([float(x) for x in line.split(",")])
            except ValueError:
                pass

    def stop(self, wall):
        self.p.terminate()
        r = self.rows[1:] or [[0, 0, 0]]
        n = len(r)
        return {"gpu_util": round(sum(x[0] for x in r) / n, 1), "vram_mb": max(x[1] for x in r),
                "watts": round(sum(x[2] for x in r) / n), "cpu_cores_used": round((self.cpu() - self.cpu0) / max(wall, 1), 2)}


def run_config(base, cfg, feed, n_files_hint=None):
    """feed(put): calls put(job) for every file; blocks as it needs. Returns the config's meta."""
    ctx = mp.get_context("spawn")
    jobs, results = ctx.Queue(maxsize=cfg["procs"] * 2 + 2), ctx.Queue()
    barrier = ctx.Barrier(cfg["procs"] + 1)
    n_prep = cfg["prep"]
    files = ctx.Queue(maxsize=n_prep * 2) if n_prep else jobs
    preps = [ctx.Process(target=prep_main, args=(i, cfg, base, files, jobs, results), daemon=True) for i in range(n_prep)]
    ps = [ctx.Process(target=proc_main, args=(i, cfg, base, jobs, results, barrier), daemon=True)
          for i in range(cfg["procs"])]
    t_load = time.time()
    for p in ps + preps:
        p.start()
    ready = 0
    while ready < len(ps):
        kind, idx, val = results.get(timeout=600)
        if kind == "dead":
            for p in ps + preps:
                p.terminate()
            return {"cfg": cfg, "err": val}
        ready += kind == "ready"
    t_load = time.time() - t_load
    watch = GpuWatch()
    t = time.time()
    barrier.wait()

    def feeder():
        feed(files.put)
        for _ in preps or ps:
            files.put(None)
    threading.Thread(target=feeder, daemon=True).start()
    os.makedirs(os.path.join(base, "out"), exist_ok=True)
    stages, audio_s, errs, live, last = {}, {}, 0, len(ps), time.time()
    with open(os.path.join(base, "out", cfg["name"] + ".jsonl"), "a", encoding="utf-8") as f:
        while live:
            try:
                kind, idx, val = results.get(timeout=30)
            except Exception:  # noqa: BLE001  (queue.Empty)
                if all(not p.is_alive() for p in ps):
                    break
                continue
            if kind == "row":
                f.write(json.dumps(val, ensure_ascii=False) + "\n")
                f.flush()
                if "err" in val:
                    errs += 1
                    if errs < 6:
                        log("row error", val["qid"], val["err"][:200], val.get("tb", "")[-300:])
                else:
                    audio_s[val["model"]] = audio_s.get(val["model"], 0) + val["dur"]
                last = time.time()
            elif kind == "prep_exit":
                n_prep -= 1
                for k, v in val.items():
                    stages[k] = round(stages.get(k, 0) + v, 2)
                if not n_prep:      # every file is prepared: the GPU processes may finish
                    for _ in ps:
                        jobs.put(None)
            elif kind == "exit":
                live -= 1
                for k, v in val.items():
                    stages[k] = round(stages.get(k, 0) + v, 2)
            elif kind == "dead":
                live -= 1
                errs += 1
                log("worker process died", val)
    wall = last - t
    meta = {"cfg": cfg, "wall_s": round(wall, 1), "load_s": round(t_load, 1), "audio_s": audio_s, "errors": errs,
            "xrt": round(sum(audio_s.values()) / max(wall, 0.1), 1), "stages": stages, **watch.stop(wall)}
    for p in ps + preps:
        p.join(timeout=20)
        if p.is_alive():
            p.terminate()
    return meta


# ---------- main ----------

def versions(base):
    v = {"python": sys.version.split()[0], "nproc": os.cpu_count()}
    from importlib.metadata import version
    for m in ("faster-whisper", "ctranslate2", "onnxruntime", "av", "numpy"):
        try:
            v[m] = version(m)
        except Exception:  # noqa: BLE001
            v[m] = None
    r = subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total,driver_version,power.limit", "--format=csv,noheader"],
                       capture_output=True, text=True)
    v["gpu"] = r.stdout.strip()
    try:
        v["cpu"] = next((x.split(":")[1].strip() for x in open("/proc/cpuinfo") if x.startswith("model name")), "")
        v["cpu_max"] = open("/sys/fs/cgroup/cpu.max").read().strip()
    except OSError:
        pass
    try:
        v["models"] = json.load(open(os.path.join(base, "models", "revisions.json")))
    except OSError:
        pass
    return v


def stream_rows(base, deadline, sleep=time.sleep):
    """Queue rows from queue/*.jsonl in name order as the files arrive; ends when queue/END is there and all are read, or at
    the deadline. A file appears whole (written beside and renamed)."""
    seen = set()
    while time.time() < deadline:
        end = os.path.exists(os.path.join(base, "queue", "END"))
        new = [p for p in sorted(glob.glob(os.path.join(base, "queue", "*.jsonl"))) if p not in seen]
        for p in new:
            seen.add(p)
            with open(p, encoding="utf-8") as f:
                rows = [json.loads(x) for x in f if x.strip()]
            log("queue", os.path.basename(p), len(rows), "rows")
            yield from rows
        if not new:
            if end:
                return
            sleep(3)


def main():
    # one BLAS thread everywhere: the processes are the parallelism, and mel rounding is then the same in every set-up
    os.environ["OMP_NUM_THREADS"] = os.environ["OPENBLAS_NUM_THREADS"] = "1"
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default="/w")
    base = ap.parse_args().dir
    plan = json.load(open(os.path.join(base, "plan.json"), encoding="utf-8"))
    os.makedirs(os.path.join(base, "audio"), exist_ok=True)
    os.makedirs(os.path.join(base, "out"), exist_ok=True)
    v = versions(base)
    log(json.dumps(v))
    with open(os.path.join(base, "out", "versions.json"), "w", encoding="utf-8") as f:
        json.dump(v, f)
    rows = []
    for p in sorted(glob.glob(os.path.join(base, "queue", "*.jsonl"))):
        rows += [json.loads(x) for x in open(p, encoding="utf-8") if x.strip()]
    rate = HostRate(plan.get("host_rate", {}))
    fetched, flock, audio = [], threading.Lock(), {}
    deadline = plan.get("deadline_epoch") or time.time() + 86400

    def path_of(r):
        return os.path.join(base, "audio", r["qid"].replace(":", "_") + "." + (r.get("ext") or "mp3"))

    def get_one(r):
        p = path_of(r)
        if not os.path.exists(p):
            f = fetch(r["url"], p, rate)
            with flock:
                fetched.append(f)
                audio[r["qid"]] = {"bytes": f["bytes"], "sha256": f["sha256"]}
        return p

    def fetch_summary(wall):
        s = {}
        for f in fetched:
            x = s.setdefault(f["host"], {"files": 0, "bytes": 0, "s": 0.0})
            x["files"] += 1
            x["bytes"] += f["bytes"]
            x["s"] += f["s"]
        return {"wall_s": round(wall, 1), "threads": plan.get("fetch_threads", 6), "hosts": s}

    import concurrent.futures as cf
    metas = []
    if plan["mode"] == "bench":
        t = time.time()
        with cf.ThreadPoolExecutor(plan.get("fetch_threads", 6)) as ex:
            def try_one(r):
                try:
                    return get_one(r)
                except Exception as e:  # noqa: BLE001
                    log("not fetched", r["qid"], repr(e)[:200])
            got = {r["qid"] for r, p in zip(rows, ex.map(try_one, rows)) if p}
        rows = [r for r in rows if r["qid"] in got]
        fs = fetch_summary(time.time() - t)
        log("downloads", json.dumps(fs))
        for c in plan["configs"]:
            if time.time() > deadline:
                log("deadline: configs left out from", c["name"])
                break
            cfg = {**DEFAULT_CFG, **c}
            todo = []
            for r in rows:
                ms = [m for m in r["models"] if not cfg["models"] or m in cfg["models"]]
                if ms:
                    todo.append({"qid": r["qid"], "path": path_of(r), "models": ms, "dur": r.get("dur") or 0,
                                 "audio": audio.get(r["qid"])})
            todo.sort(key=lambda j: -j["dur"])   # longest first: no lone tail
            cfg["preload"] = sorted({m for j in todo for m in j["models"]})
            meta = run_config(base, cfg, lambda put, todo=todo: [put(j) for j in todo])
            meta["versions"], meta["fetch"] = v, fs
            json.dump(meta, open(os.path.join(base, "out", cfg["name"] + ".meta.json"), "w"), indent=0)
            log(cfg["name"], json.dumps({k: meta.get(k) for k in ("xrt", "wall_s", "load_s", "gpu_util", "vram_mb",
                                                                  "cpu_cores_used", "stages", "err")}))
    else:
        cfg = {**DEFAULT_CFG, **plan["configs"][0]}
        out = os.path.join(base, "out", cfg["name"] + ".jsonl")
        done = set()
        if os.path.exists(out):
            for x in open(out, encoding="utf-8"):
                try:
                    o = json.loads(x)
                    if "err" not in o:
                        done.add((o["qid"], o["model"]))
                except (ValueError, KeyError):
                    pass
        def left(rs):
            for r in rs:
                ms = [m for m in r["models"] if (r["qid"], m) not in done]
                if ms:
                    yield {**r, "models": ms}

        if plan["mode"] == "stream":
            todo = left(stream_rows(base, deadline))
            cfg["preload"] = plan["models"]
        else:
            todo = list(left(rows))
            cfg["preload"] = sorted({m for r in todo for m in r["models"]})
            log("bulk rows", len(todo), "of", len(rows))
        ahead = threading.Semaphore(plan.get("ahead", 24))   # files on disk waiting for the GPU
        fails = []

        def feed(put):
            def one(r):
                if time.time() > deadline:
                    ahead.release()
                    return
                try:
                    p = get_one(r)
                    put({"qid": r["qid"], "path": p, "models": r["models"], "rm": True, "audio": audio.get(r["qid"])})
                except Exception as e:  # noqa: BLE001
                    x = {"qid": r["qid"], "cfg": cfg["name"], "err": f"fetch: {e!r}"[:300]}
                    if plan["mode"] == "stream":      # known at once, in a file of its own
                        with flock, open(os.path.join(base, "out", "fails.jsonl"), "a", encoding="utf-8") as ff:
                            ff.write(json.dumps(x) + "\n")
                    else:
                        fails.append(x)
                finally:
                    ahead.release()
            with cf.ThreadPoolExecutor(plan.get("fetch_threads", 6)) as ex:
                for r in todo:
                    ahead.acquire()
                    ex.submit(one, r)
        t = time.time()
        meta = run_config(base, cfg, feed) if todo else {"cfg": cfg, "note": "nothing to do"}
        if fails:
            with open(out, "a", encoding="utf-8") as f:
                for x in fails:
                    f.write(json.dumps(x) + "\n")
        meta["versions"], meta["fetch"] = v, fetch_summary(time.time() - t)
        json.dump(meta, open(os.path.join(base, "out", cfg["name"] + ".meta.json"), "w"), indent=0)
        log(cfg["name"], json.dumps({k: meta.get(k) for k in ("xrt", "wall_s", "gpu_util", "cpu_cores_used", "stages",
                                                              "errors", "err")}))
    open(os.path.join(base, "DONE"), "w").write("ok")
    log("DONE")


if __name__ == "__main__":
    main()
