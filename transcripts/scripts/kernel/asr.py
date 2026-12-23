"""Kaggle kernel: language ID and speech recognition over a queue of audio URLs.

Pushed by ../run.py, which replaces the CONFIG line below with the run's settings.
Input: a private Kaggle dataset holding queue JSONL files (ids, audio URLs, clip plan;
never audio). The audio is streamed over HTTP into memory and only text is written,
to /kaggle/working/out/<run>-<worker>.jsonl, one line per queue row, as it goes.

Queue row fields (written by ../queue.py):
  qid     "rid:<n>" (unified), "yt:<key>" (ytchassidus), "cn:<key>" (chasidut)
  url     audio URL;  dur  duration in s (or null);  bytes  file size (or null);  ext  "mp3", ...
  tasks   any of "lid" (3 x 30 s clips at lid_pos), "open" (the first open_s seconds), "full",
          "tb" (the tie-break: tiebreak_s seconds from the middle through the he and yi models)
  route   "he" | "yi" | "en" | null (null: decide from this row's own lid clips)
  models  optional explicit model list for "open" (bake-off)
  open_s  optional length of the opening clip (default CONFIG open_s)
  genre   optional, informational

Runs one worker thread per GPU (CTranslate2 and torch release the GIL), each with its own
models; fetch threads keep a small buffer of decoded audio ahead of the workers, with a
per-host request rate.
"""
# run.py writes the run's settings (JSON) into the next line.
CONFIG = None  # @@CONFIG@@

import glob
import io
import json
import os
import queue
import shutil
import subprocess
import sys
import threading
import time
import traceback
from urllib.parse import urlparse

T0 = time.time()
DEFAULTS = {
    "run": "dev",
    "queue_glob": "queue*.jsonl",
    "deadline_s": 3600,          # stop starting new rows after this (from kernel start)
    "open_s": 120,
    "lid_pos": [0.15, 0.5, 0.85],
    "tiebreak": False,           # transcribe 60 s with the he and yi models when the windows are unsure
    "tiebreak_s": 60,
    "lid_len": 30,
    "lid_whisper": True,         # Whisper detect_language as a second LID opinion
    "lid_whisper_model": "en-turbo",
    "lid_whisper_extra": [],
    "multirange": True,          # the LID windows (and the tie-break window) in one HTTP request     # more Whisper detectors on the same windows (calibration), under "wlid"
    "fetch_threads": 8,
    "batch_size": 16,
    "beam_size": 5,
    "host_rate": {"media.heichalapp.com": 2.0, "us-east-1.linodeobjects.com": 3.0,
                  "otzerhachassidus.com": 1.0, "chassidus.torahlearningtools.com": 10.0,
                  "anchor.fm": 1.5, "audio.zichronos.app": 1.5},
    "default_rate": 2.0,
    "full_rtf_est": 25.0,        # audio s per GPU s, to avoid starting a full row that cannot finish
    "max_rows": None,
    "cpu_workers": 2,
    "en_prompt": "Chassidus, Tanya, maamar, sicha, farbrengen, the Rebbe, Likkutei Sichos, "
                 "Hayom Yom, Alter Rebbe, Mitteler Rebbe, Tzemach Tzedek, Rebbe Maharash, Rebbe Rashab, "
                 "Frierdiker Rebbe, Torah Ohr, Likkutei Torah, Hashem, Moshiach.",
}
CFG = dict(DEFAULTS, **(CONFIG or {}))
OUT_DIR = "/kaggle/working/out" if os.path.isdir("/kaggle/working") else os.path.abspath("out")
TMP = "/kaggle/temp" if os.path.isdir("/kaggle") else os.path.abspath("tmp")
UA = "chassidus-archive-asr/1.0"

MODELS = {
    "he-turbo": ("ivrit-ai/whisper-large-v3-turbo-ct2", "he"),
    "he-large": ("ivrit-ai/whisper-large-v3-ct2", "he"),
    "yi-turbo": ("ivrit-ai/yi-whisper-large-v3-turbo-ct2", "yi"),
    "en-turbo": ("mobiuslabsgmbh/faster-whisper-large-v3-turbo", "en"),
    "small": ("Systran/faster-whisper-small", None),   # LID only, on CPU sessions
    "large-v3": ("Systran/faster-whisper-large-v3", None),   # LID only: the primary detector from 2026-12-21
}
ECAPA_REPO = "speechbrain/lang-id-voxlingua107-ecapa"
KEEP_LANGS = ("iw", "he", "yi", "en", "de", "nl", "ar", "ru", "fr", "es", "pl", "hu", "lb", "af")


def log(*a):
    print(f"[{time.time() - T0:8.1f}s]", *a, flush=True)


def sh(cmd):
    log("+", " ".join(cmd))
    try:
        return subprocess.run(cmd, check=False, capture_output=True, text=True)
    except OSError as e:
        return subprocess.CompletedProcess(cmd, 127, "", repr(e))


def setup():
    r = sh([sys.executable, "-m", "pip", "install", "-q", "faster-whisper>=1.1", "speechbrain>=1.0"])
    if r.returncode:
        log("pip failed", r.stdout[-2000:], r.stderr[-2000:])
    # CTranslate2 dlopens cuDNN / cuBLAS by soname: preload the pip-installed NVIDIA libraries
    # globally so it finds the ones that match its build.
    import ctypes
    import site
    roots = site.getsitepackages() + [site.getusersitepackages()]
    for pat in ("nvidia/cublas/lib/libcublas*.so*", "nvidia/cudnn/lib/libcudnn*.so*"):
        for root in roots:
            for p in sorted(glob.glob(os.path.join(root, pat))):
                try:
                    ctypes.CDLL(p, mode=ctypes.RTLD_GLOBAL)
                except OSError:
                    pass


def versions():
    v = {"python": sys.version.split()[0]}
    for m in ("faster_whisper", "ctranslate2", "torch", "torchaudio", "speechbrain", "numpy"):
        try:
            v[m] = __import__(m).__version__
        except Exception as e:  # noqa: BLE001
            v[m] = f"missing: {e}"
    r = sh(["nvidia-smi", "--query-gpu=name,memory.total,compute_cap", "--format=csv,noheader"])
    v["gpus"] = [x.strip() for x in (r.stdout or "").splitlines() if x.strip()]
    v["ffmpeg"] = bool(shutil.which("ffmpeg"))
    v["cpus"] = os.cpu_count()
    return v


# ---------- fetching ----------

class HostRate:
    """At most host_rate requests a second per host. Stop guard (as the recapture rules): on
    HTTP 429, 403 or 5xx the host backs off 30, 60, 120, 240, 480 s; on the sixth in a row it
    is dropped for the rest of the run."""
    def __init__(self):
        self.lock = threading.Lock()
        self.next = {}
        self.strikes = {}
        self.dead = set()

    def bad(self, url):
        host = urlparse(url).hostname or ""
        with self.lock:
            k = self.strikes[host] = self.strikes.get(host, 0) + 1
            if k >= 6:
                self.dead.add(host)
                return
            self.next[host] = max(self.next.get(host, 0.0), time.time() + 30 * 2 ** (k - 1))
        log(f"stop guard: {host} strike {k}")

    def good(self, url):
        host = urlparse(url).hostname or ""
        if self.strikes.get(host):
            with self.lock:
                self.strikes[host] = 0

    def wait(self, url):
        host = urlparse(url).hostname or ""
        if host in self.dead:
            raise IOError(f"host {host} stopped by the stop guard")
        rate = CFG["host_rate"].get(host, CFG["default_rate"])
        with self.lock:
            now = time.time()
            t = max(now, self.next.get(host, 0.0))
            self.next[host] = t + 1.0 / rate
        if t > now:
            time.sleep(t - now)


RATE = HostRate()
STATS = {"requests": 0, "bytes": 0, "fetch_err": 0}
STATS_LOCK = threading.Lock()


def http_get(url, rng=None, limit=None):
    import requests
    RATE.wait(url)
    h = {"User-Agent": UA}
    if rng:
        h["Range"] = f"bytes={rng[0]}-{rng[1]}"
    for attempt in range(3):
        try:
            with requests.get(url, headers=h, timeout=(20, 120), stream=True) as r:
                if r.status_code in (403, 429) or r.status_code >= 500:
                    RATE.bad(url)
                    raise IOError(f"HTTP {r.status_code}")
                if r.status_code not in (200, 206):
                    raise IOError(f"HTTP {r.status_code}")
                RATE.good(url)
                want = None
                if rng and r.status_code == 200:  # server ignored the range: read only what is needed
                    want = rng[1] + 1
                elif limit:
                    want = limit
                buf = io.BytesIO()
                for chunk in r.iter_content(1 << 16):
                    buf.write(chunk)
                    if want and buf.tell() >= want:
                        break
                data = buf.getvalue()
                if rng and r.status_code == 200:
                    data = data[rng[0]:rng[1] + 1]
                with STATS_LOCK:
                    STATS["requests"] += 1
                    STATS["bytes"] += len(data)
                return data
        except Exception:  # noqa: BLE001
            if attempt == 2:
                raise
            time.sleep(5 * (attempt + 1))
            RATE.wait(url)


def http_size(url):
    import requests
    RATE.wait(url)
    r = requests.head(url, headers={"User-Agent": UA}, timeout=30, allow_redirects=True)
    with STATS_LOCK:
        STATS["requests"] += 1
    n = r.headers.get("Content-Length")
    return int(n) if n else None


def decode(data):
    """Bytes of (part of) an audio file -> float32 mono 16 kHz numpy array."""
    import numpy as np
    if shutil.which("ffmpeg"):
        p = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error",
                            "-protocol_whitelist", "pipe", "-i", "pipe:0", "-vn", "-ac", "1",
                            "-ar", "16000", "-f", "f32le", "pipe:1"],
                           input=data, capture_output=True)
        a = np.frombuffer(p.stdout, dtype=np.float32)
        if len(a):
            return a
        # an MP4 (some HM ".mp3" files are) with its index at the end cannot be read from a pipe: read it from a file
        import tempfile
        with tempfile.NamedTemporaryFile(suffix=".bin", delete=False) as f:
            f.write(data)
        try:
            p = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-i", f.name, "-vn",
                                "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"], capture_output=True)
        finally:
            os.unlink(f.name)
        a = np.frombuffer(p.stdout, dtype=np.float32)
        if len(a):
            return a
    try:
        from faster_whisper.audio import decode_audio
        return decode_audio(io.BytesIO(data), sampling_rate=16000)
    except Exception:  # noqa: BLE001  (lid-g03/g04: a PyAV version mismatch hid the real failure)
        return np.zeros(0, dtype=np.float32)


def http_get_multi(url, ranges):
    """Several byte ranges of one file in ONE request (multipart/byteranges; HM's Cloudflare and
    R2 answer it). ranges: sorted, non-overlapping [(a, b), ...]. Returns [bytes, ...] in that
    order, or None when the server does not answer with one part per range (the caller then
    fetches range by range)."""
    import re
    import requests
    RATE.wait(url)
    h = {"User-Agent": UA, "Range": "bytes=" + ",".join(f"{a}-{b}" for a, b in ranges)}
    for attempt in range(3):
        try:
            with requests.get(url, headers=h, timeout=(20, 120)) as r:
                if r.status_code in (403, 429) or r.status_code >= 500:
                    RATE.bad(url)
                    raise IOError(f"HTTP {r.status_code}")
                if r.status_code != 206:
                    raise IOError(f"HTTP {r.status_code}")
                RATE.good(url)
                ct = r.headers.get("Content-Type", "")
                body = r.content
            with STATS_LOCK:
                STATS["requests"] += 1
                STATS["bytes"] += len(body)
            m = re.search(r"boundary=\"?([^\";]+)", ct)
            if "multipart/byteranges" not in ct or not m:
                return None
            delim = b"--" + m.group(1).encode()
            parts, pos = {}, 0
            while True:
                i = body.find(delim, pos)
                if i < 0 or body[i + len(delim): i + len(delim) + 2] == b"--":
                    break
                j = body.find(b"\r\n\r\n", i)
                head = body[i:j].decode("latin-1")
                cr = re.search(r"bytes (\d+)-(\d+)/", head, re.I)
                if not cr:
                    return None
                a, b = int(cr.group(1)), int(cr.group(2))
                parts[a] = body[j + 4: j + 4 + (b - a + 1)]
                pos = j + 4 + (b - a + 1)
            if sorted(parts) != [a for a, _ in ranges]:
                return None
            return [parts[a] for a, _ in ranges]
        except (IOError, requests.RequestException) as e:
            if attempt == 2 or "HTTP 4" in str(e):
                raise
            time.sleep(5 * (attempt + 1))


def byte_range(row, start, length):
    """The bytes that hold [start, start+length) s of an mp3 of known size and duration."""
    size, dur = row["bytes"], row["dur"]
    bps = size / max(dur, 1)
    if start <= 0:
        a, b = 0, int(length * bps * 1.1) + 262144   # allowance for an ID3 tag with pictures
    else:
        a = max(0, int(start * bps) - 8192)
        b = int((start + length) * bps * 1.05) + 16384
    return a, min(b, size - 1)


def fetch_windows(row, specs):
    """[(start, length), ...] -> [audio, ...]: one multi-range request when CFG["multirange"],
    the file is mp3 of known size and duration and the ranges do not overlap; else one request
    per window."""
    sr = 16000
    if (CFG.get("multirange") and (row.get("ext") or "mp3") == "mp3" and row.get("bytes") and row.get("dur")
            and len(specs) > 1):
        rs = [byte_range(row, s, L) for s, L in specs]
        if all(rs[k][1] < rs[k + 1][0] for k in range(len(rs) - 1)):
            try:
                datas = http_get_multi(row["url"], rs)
            except Exception:  # noqa: BLE001
                datas = None
            if datas:
                return [decode(d)[: int(L * sr)] for d, (s, L) in zip(datas, specs)]
    return [fetch_window(row, s, L) for s, L in specs]


def fetch_window(row, start, length):
    """Audio for [start, start+length) seconds, by one HTTP Range request when the file is mp3
    with a known size and duration; else the whole file (capped)."""
    url, dur, size = row["url"], row.get("dur"), row.get("bytes")
    if size is None and (row.get("ext") or "mp3") == "mp3":
        size = row["bytes"] = http_size(url)
    sr = 16000
    if (row.get("ext") or "mp3") == "mp3" and size and dur:
        bps = size / max(dur, 1)
        if start <= 0:
            a, b = 0, int(length * bps * 1.1) + 262144   # allowance for an ID3 tag with pictures
        else:
            a = max(0, int(start * bps) - 8192)
            b = int((start + length) * bps * 1.05) + 16384
        b = min(b, size - 1)
        audio = decode(http_get(url, (a, b)))
        if len(audio):
            return audio[: int(length * sr)]
        # a part of the file does not decode alone (an MP4 named .mp3): read the whole file below
    audio = _whole(url)
    return audio[int(start * sr): int((start + length) * sr)]


_WHOLE = {}
_WHOLE_LOCK = threading.Lock()


def _whole(url):
    """The whole file decoded, kept for the row's other windows (one file per fetch thread at most)."""
    with _WHOLE_LOCK:
        if url in _WHOLE:
            return _WHOLE[url]
    audio = decode(http_get(url, limit=400 * 1024 * 1024))
    with _WHOLE_LOCK:
        if len(_WHOLE) >= 2:
            _WHOLE.pop(next(iter(_WHOLE)))
        _WHOLE[url] = audio
    return audio


def fetch_row(row):
    """Returns {"lid": [(t, audio)], "open": audio, "full": audio} as the row's tasks ask."""
    t = time.time()
    out = {}
    dur = row.get("dur") or 0
    tasks = row["tasks"]
    if "full" in tasks:
        data = http_get(row["url"], limit=600 * 1024 * 1024)
        out["full"] = decode(data)
    if "open" in tasks and "full" not in tasks:
        out["open"] = fetch_window(row, 0, row.get("open_s") or CFG["open_s"])
    if "tb" in tasks:
        L = CFG["tiebreak_s"]
        st = max(0.0, dur * 0.5 - L / 2) if dur > L else 0.0
        out["tb"] = (round(st, 1), fetch_window(row, st, L))
    if "lid" in tasks:
        L = CFG["lid_len"]
        clips = []
        if "full" in out or (dur and dur <= L * 4 and "open" in out and dur <= (row.get("open_s") or CFG["open_s"])):
            src = out.get("full", out.get("open"))
            n = len(src) / 16000
            for p in CFG["lid_pos"]:
                s = max(0.0, min(n - L, p * n))
                clips.append((round(s, 1), src[int(s * 16000): int((s + L) * 16000)]))
        else:
            specs = [(max(0.0, (dur or 0) * p - L / 2), L) for p in CFG["lid_pos"]]
            T = CFG["tiebreak_s"]
            mid = next((k for k, p in enumerate(CFG["lid_pos"]) if p == 0.5), None)
            # prefetch the tie-break window around the middle in the same request (it holds the
            # middle LID window), so the inline tie-break needs no second request
            pre = CFG["tiebreak"] and CFG.get("multirange") and mid is not None and dur > 4 * T and "tb" not in tasks
            if pre:
                tb_st = dur * 0.5 - T / 2
                specs[mid] = (tb_st, T)
            auds = fetch_windows(row, specs)
            for k, ((s, l), a) in enumerate(zip(specs, auds)):
                if pre and k == mid:
                    out["tb_pre"] = (round(s, 1), a)
                    s0 = (dur * 0.5 - L / 2) - s
                    clips.append((round(dur * 0.5 - L / 2, 1), a[int(s0 * 16000): int((s0 + L) * 16000)]))
                else:
                    clips.append((round(s, 1), a))
        out["lid"] = clips
    out["t_fetch"] = round(time.time() - t, 2)
    return out


# ---------- models ----------

_DL_LOCK = threading.Lock()
REVISIONS = {}


def model_path(name):
    from huggingface_hub import snapshot_download
    repo = MODELS[name][0]
    with _DL_LOCK:
        p = snapshot_download(repo)
    REVISIONS[name] = {"repo": repo, "revision": os.path.basename(p.rstrip("/"))}
    return p


class Worker:
    def __init__(self, idx, device, device_index):
        self.idx, self.device, self.device_index = idx, device, device_index
        self.models = {}
        self.ecapa = None
        self.ecapa_labels = None
        self.gpu_s = {}
        self.audio_s = {}

    def whisper(self, name):
        if name not in self.models:
            from faster_whisper import BatchedInferencePipeline, WhisperModel
            ct = "float16" if self.device == "cuda" else "int8"
            m = WhisperModel(model_path(name), device=self.device, device_index=self.device_index,
                             compute_type=ct, cpu_threads=max(1, (os.cpu_count() or 2) // max(1, CFG["cpu_workers"])))
            self.models[name] = (m, BatchedInferencePipeline(model=m))
            log(f"w{self.idx} loaded {name} ({ct})")
        return self.models[name]

    def ecapa_model(self):
        if self.ecapa is None:
            try:
                from speechbrain.inference.classifiers import EncoderClassifier
            except ImportError:
                from speechbrain.pretrained import EncoderClassifier
            dev = f"cuda:{self.device_index}" if self.device == "cuda" else "cpu"
            with _DL_LOCK:
                self.ecapa = EncoderClassifier.from_hparams(
                    source=ECAPA_REPO, savedir=os.path.join(TMP, f"ecapa{self.idx}"), run_opts={"device": dev})
            enc = self.ecapa.hparams.label_encoder
            n = len(enc.ind2lab)
            self.ecapa_labels = [enc.ind2lab[i].split(":")[0].strip() for i in range(n)]
            log(f"w{self.idx} loaded ecapa on {dev}")
        return self.ecapa

    def lid(self, clips):
        import torch
        res = []
        clf = self.ecapa_model()
        for t, a in clips:
            rec = {"t": t, "len": round(len(a) / 16000, 1)}
            if len(a) < 16000 * 3:
                rec["err"] = "short"
                res.append(rec)
                continue
            t1 = time.time()
            with torch.no_grad():
                wav = torch.from_numpy(a.copy()).float().unsqueeze(0)
                out_prob = clf.classify_batch(wav)[0][0]
                p = torch.softmax(out_prob.float(), dim=-1).cpu().numpy()
            order = p.argsort()[::-1]
            rec["ecapa"] = {"top": [[self.ecapa_labels[i], round(float(p[i]), 4)] for i in order[:3]],
                            "p": {k: round(float(p[self.ecapa_labels.index(k)]), 4)
                                  for k in KEEP_LANGS if k in self.ecapa_labels}}
            self._acct("ecapa", time.time() - t1, len(a) / 16000)
            if CFG["lid_whisper"]:
                for j, mname in enumerate([CFG["lid_whisper_model"]] + list(CFG["lid_whisper_extra"])):
                    try:
                        m, _ = self.whisper(mname)
                        t1 = time.time()
                        lang, prob, allp = m.detect_language(a)
                        d = dict(allp)
                        top = sorted(d.items(), key=lambda kv: -kv[1])[:3]
                        w = {"model": mname, "top": [[k, round(v, 4)] for k, v in top],
                             "p": {k: round(d.get(k, 0.0), 4) for k in KEEP_LANGS}}
                        if j == 0:
                            rec["whisper"] = w
                        else:
                            rec.setdefault("wlid", {})[mname] = w
                        self._acct(f"lid_{mname}", time.time() - t1, len(a) / 16000)
                    except Exception as e:  # noqa: BLE001
                        rec[f"whisper_err_{mname}"] = repr(e)[:200]
            res.append(rec)
        return res

    def asr(self, audio, name, start=0.0):
        import inspect
        m, pipe = self.whisper(name)
        lang = MODELS[name][1]
        kw = dict(language=lang, beam_size=CFG["beam_size"], batch_size=CFG["batch_size"],
                  vad_filter=True, condition_on_previous_text=False,
                  initial_prompt=CFG["en_prompt"] if lang == "en" else None)
        ok = set(inspect.signature(pipe.transcribe).parameters)
        kw = {k: v for k, v in kw.items() if k in ok}
        t1 = time.time()
        segs, info = pipe.transcribe(audio, **kw)
        segs = list(segs)
        secs = time.time() - t1
        n = len(audio) / 16000
        self._acct(name, secs, n)
        words = sum(len(s.text.split()) for s in segs)
        lp = [s.avg_logprob for s in segs]
        wts = [max(1e-3, s.end - s.start) for s in segs]
        avg = sum(a * w for a, w in zip(lp, wts)) / sum(wts) if segs else None
        return {"model": name, "lang": lang, "start": start, "len": round(n, 1),
                "text": " ".join(s.text.strip() for s in segs),
                "segs": [[round(s.start + start, 2), round(s.end + start, 2), round(s.avg_logprob, 3),
                          round(s.no_speech_prob, 3), round(s.compression_ratio, 2), s.text.strip()] for s in segs],
                "avg_logprob": round(avg, 4) if avg is not None else None,
                "words": words, "secs": round(secs, 2)}

    def _acct(self, k, secs, audio_s):
        self.gpu_s[k] = self.gpu_s.get(k, 0.0) + secs
        self.audio_s[k] = self.audio_s.get(k, 0.0) + audio_s

    def process(self, row, audio):
        out = {"qid": row["qid"], "run": CFG["run"], "w": self.idx, "t_fetch": audio.get("t_fetch")}
        t = time.time()
        if "lid" in audio:
            out["lid"] = self.lid(audio["lid"])
        asr = []
        if "full" in audio:
            name = f"{row['route']}-turbo" if row.get("route") else None
            names = [name] if name else self.route_from_lid(out.get("lid"))
            for nm in names:
                asr.append(self.asr(audio["full"], nm))
        elif "open" in audio:
            if row.get("models"):
                names = row["models"]
            elif row.get("route") == "yi":
                names = ["yi-turbo", "he-turbo"]   # the Hebrew model spells the Lashon Kodesh (bakeoff.md)
            elif row.get("route"):
                names = [f"{row['route']}-turbo"]
            else:
                names = self.route_from_lid(out.get("lid"))
                if "yi-turbo" in names and "he-turbo" not in names:
                    names.append("he-turbo")
            for nm in names:
                asr.append(self.asr(audio["open"], nm))
        if "tb" in audio:
            st, a = audio["tb"]
            for nm in ("he-turbo", "yi-turbo"):
                asr.append(self.asr(a, nm, start=st))
        if CFG["tiebreak"] and "lid" in out and "open" not in audio and "full" not in audio:
            langs, sure = lid_mirror(out["lid"])
            if not sure:
                L = CFG["tiebreak_s"]
                dur = row.get("dur") or 0
                st = max(0.0, dur * 0.5 - L / 2) if dur > L else 0.0
                try:
                    if "tb_pre" in audio:
                        st, a = audio["tb_pre"]
                    else:
                        a = fetch_window(row, st, L)
                    names = ["he-turbo", "yi-turbo"] + (["en-turbo"] if "en" in langs else [])
                    for nm in names:
                        asr.append(self.asr(a, nm, start=round(st, 1)))
                except Exception as e:  # noqa: BLE001
                    out["tiebreak_err"] = repr(e)[:200]
        if asr:
            out["asr"] = asr
        out["t_gpu"] = round(time.time() - t, 2)
        return out

    @staticmethod
    def route_from_lid(lid):
        """Which models to run when the row's language is unknown. Per clip: English when Whisper
        gives English at least 0.9 (ECAPA hears English classes full of Yiddish terms as Yiddish);
        else ECAPA's top label folded (iw is ECAPA's Hebrew; German, Dutch, Luxembourgish,
        Afrikaans count as Yiddish). One model when every clip agrees; else every language the
        clips point to, always with both Hebrew and Yiddish."""
        fold = {"iw": "he", "he": "he", "de": "yi", "nl": "yi", "lb": "yi", "af": "yi", "yi": "yi", "en": "en"}
        labs = []
        for c in lid or []:
            w = (c.get("whisper") or {}).get("p") or {}
            if w.get("en", 0) >= 0.9:
                labs.append("en")
            elif "ecapa" in c:
                labs.append(fold.get(c["ecapa"]["top"][0][0], "other"))
        want = [x for x in ("he", "yi", "en") if x in labs]
        if len(set(labs)) == 1 and want:
            return [f"{want[0]}-turbo"]
        want = sorted(set(want) | {"he", "yi"}, key=["he", "yi", "en"].index)
        return [f"{x}-turbo" for x in want]


def lid_mirror(lid):
    """The repository's rule_lang.clip_lang / audio_lid, repeated here only to decide whether a
    row needs the tie-break (the data's decision is made by rule_lang in the build).
    Returns (set of voted languages, sure)."""
    fold = {"iw": "he", "he": "he", "de": "yi", "nl": "yi", "lb": "yi", "af": "yi", "yi": "yi", "en": "en"}

    def f(p):
        o = {"he": 0.0, "yi": 0.0, "en": 0.0}
        for k, v in (p or {}).items():
            if k in fold:
                o[fold[k]] += v
        return o
    votes = []
    for c in lid or []:
        e = f(c["ecapa"]["p"]) if "ecapa" in c else None
        w = f(c["whisper"]["p"]) if "whisper" in c else None
        v = None
        if w and w["en"] >= 0.9:
            v = "en"
        elif w and w["he"] >= 0.7:
            v = "he"
        elif e and e["yi"] >= 0.6 and (w is None or w["he"] < 0.5):
            v = "yi"
        elif e and e["he"] >= 0.6 and (w is None or w["he"] >= 0.3):
            v = "he"
        if v:
            votes.append(v)
    sure = len(votes) >= 2 and len(set(votes)) == 1
    return set(votes), sure


# ---------- main ----------

def find_queue():
    pats = [os.path.join("/kaggle/input", "**", CFG["queue_glob"]), os.path.join("q", CFG["queue_glob"])]
    files = []
    for p in pats:
        files += glob.glob(p, recursive=True)
    files = sorted(set(files))
    log("queue files", files)
    rows = []
    for f in files:
        with open(f, encoding="utf-8") as fh:
            rows += [json.loads(x) for x in fh if x.strip()]
    if CFG.get("max_rows"):
        rows = rows[: CFG["max_rows"]]
    return rows


def main():
    setup()
    v = versions()
    log("versions", json.dumps(v))
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(TMP, exist_ok=True)
    rows = find_queue()
    log("rows", len(rows))
    import ctranslate2
    n_gpu = ctranslate2.get_cuda_device_count()
    workers = [Worker(i, "cuda", i) for i in range(n_gpu)] or \
        [Worker(i, "cpu", 0) for i in range(CFG["cpu_workers"])]
    log("workers", [(w.device, w.device_index) for w in workers])

    jobs = queue.Queue()
    for r in rows:
        jobs.put(r)
    ready = queue.Queue(maxsize=len(workers) * 3 + 2)
    stop_at = T0 + CFG["deadline_s"]
    done_n = {"ok": 0, "err": 0, "skipped": 0}
    out_lock = threading.Lock()
    out_path = os.path.join(OUT_DIR, f"{CFG['run']}.jsonl")
    fh = open(out_path, "a", encoding="utf-8")

    def write(rec):
        with out_lock:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
            fh.flush()

    def fetcher():
        while time.time() < stop_at:
            try:
                r = jobs.get_nowait()
            except queue.Empty:
                return
            if "full" in r["tasks"]:
                left = stop_at - time.time()
                need = (r.get("dur") or 3600) / CFG["full_rtf_est"] + 120
                if need > left:
                    done_n["skipped"] += 1
                    continue
            try:
                a = fetch_row(r)
                ready.put((r, a))
            except Exception as e:  # noqa: BLE001
                with STATS_LOCK:
                    STATS["fetch_err"] += 1
                done_n["err"] += 1
                write({"qid": r["qid"], "run": CFG["run"], "err": f"fetch: {e!r}"[:300]})

    def worker_loop(w):
        while True:
            item = ready.get()
            if item is None:
                return
            r, a = item
            try:
                rec = w.process(r, a)
                done_n["ok"] += 1
            except Exception as e:  # noqa: BLE001
                rec = {"qid": r["qid"], "run": CFG["run"], "err": f"gpu: {e!r}"[:300],
                       "tb": traceback.format_exc()[-800:]}
                done_n["err"] += 1
            write(rec)

    # warm the models before the clock-heavy part, so load time is not charged to a row
    for w in workers:
        try:
            w.ecapa_model()
        except Exception as e:  # noqa: BLE001
            log("ecapa load failed", repr(e))
            traceback.print_exc()
    fts = [threading.Thread(target=fetcher, daemon=True) for _ in range(CFG["fetch_threads"])]
    wts = [threading.Thread(target=worker_loop, args=(w,), daemon=True) for w in workers]
    for t in fts + wts:
        t.start()
    last = 0
    while any(t.is_alive() for t in fts):
        time.sleep(5)
        if time.time() - last > 300:
            last = time.time()
            log("progress", done_n, "queued", jobs.qsize(), "ready", ready.qsize(), STATS)
    for _ in wts:
        ready.put(None)
    for t in wts:
        t.join()
    fh.close()
    summary = {"run": CFG["run"], "elapsed_s": round(time.time() - T0, 1), "rows": len(rows),
               "done": done_n, "left": jobs.qsize(), "http": STATS, "versions": v,
               "revisions": REVISIONS, "config": CFG,
               "workers": [{"w": w.idx, "device": w.device, "gpu_s": {k: round(x, 1) for k, x in w.gpu_s.items()},
                            "audio_s": {k: round(x, 1) for k, x in w.audio_s.items()}} for w in workers]}
    with open(os.path.join(OUT_DIR, f"{CFG['run']}.summary.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=1)
    log("done", json.dumps(summary)[:3000])


if __name__ == "__main__" or "get_ipython" in globals():
    main()
