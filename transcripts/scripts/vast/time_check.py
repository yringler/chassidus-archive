"""Are the stated times true? Three checks of kept transcripts against the sound, on this PC (needs faster-whisper, ffmpeg).

    python time_check.py seek  FILES.jsonl           # a browser's seek against the decoded position, per mp3
    python time_check.py onset FILES.jsonl SETTINGS  # phrase starts after a pause, against the loudness curve
    python time_check.py clip  FILES.jsonl SETTINGS  # the first words of a phrase, found again in a short clip cut there

FILES.jsonl: queue rows (qid, url, models). Audio is fetched once into <VAST_HOME>/check-audio.

seek   A transcript's time counts decoded samples from the start of the file. Chrome seeks in an mp3 with ffmpeg's `fastseek`
       (the Xing table of contents, or size x time / length); so does this: an 8 s clip is cut with `-fflags +fastseek -ss T` and
       found in the full decode by correlation. The error is where the clip really lies minus T.
onset  Independent of any speech model: the first moment the loudness (10 ms steps) rises out of at least 0.3 s of quiet
       within 1.5 s of the stated start. Error = stated - heard.
clip   ffmpeg (not the decoder the transcripts used) cuts 12 s beginning 2-5 s before the stated start; the same model writes it
       alone, without VAD or batching, and the phrase's first words are looked up there. Error = stated - found. Spread over
       tenths of each recording, so a drift shows as an error that grows with the time.
"""
import json
import os
import random
import re
import statistics as st
import subprocess
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import records as R  # noqa: E402
import worker as W  # noqa: E402
from compare import norm  # noqa: E402

HOME = os.environ.get("VAST_HOME") or os.path.join(os.path.expanduser("~"), "vast-transcripts")
RATE = W.HostRate({"us-east-1.linodeobjects.com": 3.0, "chassidus.torahlearningtools.com": 10.0}, 1.0)


def audio_path(r):
    p = os.path.join(HOME, "check-audio", r["qid"].replace(":", "_") + "." + r["ext"])
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        W.fetch(r["url"], p, RATE)
    return p


def ffmpeg_clip(path, t, n, fast=False):
    cmd = ["ffmpeg", "-nostdin", "-v", "error", *(["-fflags", "+fastseek"] if fast else []), "-ss", f"{t:.3f}", "-t", str(n),
           "-i", path, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True).stdout, dtype=np.float32)


def find(clip, full, around, reach):
    """Where `clip` lies in `full` (s), searched within `reach` s of `around`: the peak of the normalized correlation."""
    a = max(0, int((around - reach) * 16000))
    seg = full[a: int((around + reach) * 16000) + len(clip)]
    if len(seg) < len(clip) + 16 or not len(clip):
        return None, 0.0
    n = 1 << (len(seg) + len(clip)).bit_length()
    c = np.fft.irfft(np.fft.rfft(seg, n) * np.conj(np.fft.rfft(clip, n)), n)[: len(seg) - len(clip)]
    cs = np.concatenate([[0.0], np.cumsum(seg.astype(np.float64) ** 2)])
    e = np.sqrt(np.maximum(cs[len(clip): len(clip) + len(c)] - cs[: len(c)], 1e-9))
    r = c / (e * np.sqrt((clip.astype(np.float64) ** 2).sum()) + 1e-9)
    k = int(r.argmax())
    return (a + k) / 16000, float(r[k])


BR1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]


def mp3_kind(b):
    """({bitrate: share of frames}, 'Xing' | 'Info' | 'VBRI' | '') read from the frame headers in the bytes `b`."""
    i = 0
    if b[:3] == b"ID3":
        i = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127))
    tag, rates, first = "", {}, True
    while i < len(b) - 4:
        h = int.from_bytes(b[i: i + 4], "big")
        ver, lay, br, sr = h >> 19 & 3, h >> 17 & 3, h >> 12 & 15, h >> 10 & 3
        if h >> 21 != 0x7FF or lay != 1 or br in (0, 15) or sr == 3 or ver == 1:
            i += 1
            continue
        kb = (BR1 if ver == 3 else BR2)[br]
        hz = [44100, 48000, 32000][sr] // {3: 1, 2: 2, 0: 4}[ver]
        size = (144 if ver == 3 else 72) * kb * 1000 // hz + (h >> 9 & 1)
        if first:
            m = re.search(rb"Xing|Info|VBRI", b[i: i + 200])
            tag, first = (m.group().decode() if m else ""), False
        rates[kb] = rates.get(kb, 0) + 1
        i += size
    n = sum(rates.values()) or 1
    return {k: round(v / n, 3) for k, v in sorted(rates.items()) if v / n > 0.005}, tag


def seek(rows):
    worst = []
    for r in rows:
        p = audio_path(r)
        with open(p, "rb") as f:
            kind, tag = mp3_kind(f.read()) if r["ext"] == "mp3" else ({}, r["ext"])
        full = W.decode(p)
        d = len(full) / 16000
        out = []
        for f in (0.05, 0.25, 0.5, 0.75, 0.95):
            t = round(d * f, 1)
            row = []
            for fast in (True, False):
                at, q = find(ffmpeg_clip(p, t, 8, fast), full, t, 60)
                row.append(None if at is None or q < 0.5 else round(at - t, 3))
            out.append(row)
        worst += [(abs(x[0]), r["qid"]) for x in out if x[0] is not None]
        print(json.dumps({"qid": r["qid"], "dur": round(d), "vbr": len(kind) > 1, "rates": kind, "tag": tag,
                          "chrome": [x[0] for x in out], "exact": [x[1] for x in out]}), flush=True)
    summary("browser seek", [w[0] for w in worst])


def summary(name, errs):
    if not errs:
        print(name, "nothing measured")
        return
    a = sorted(abs(e) for e in errs)
    q = lambda f: a[min(len(a) - 1, int(f * len(a)))]  # noqa: E731
    print(f"{name}: n {len(errs)}, median offset {st.median(errs):+.2f} s, |error| median {st.median(a):.2f}, 90% {q(0.9):.2f}, "
          f"95% {q(0.95):.2f}, worst {a[-1]:.2f}; within 0.5 s {100 * sum(x <= 0.5 for x in a) / len(a):.0f}%, "
          f"within 1 s {100 * sum(x <= 1 for x in a) / len(a):.0f}%")


def rec(r, m, sid):
    return R.check(R.path(HOME, r["qid"], m, sid))


def onset(rows, sid):
    allerr = {}
    for r in rows:
        full = W.decode(audio_path(r))
        x = full[: len(full) // 160 * 160].reshape(-1, 160)
        db = 20 * np.log10(np.sqrt((x ** 2).mean(1)) + 1e-6)
        for m in r["models"]:
            segs = [s for s in rec(r, m, sid)["segments"] if not s[6]]
            for p, s in zip(segs, segs[1:]):
                if s[0] - p[1] < 0.7:
                    continue
                c, k = int(s[0] * 100), 150
                w = db[max(0, c - k): c + k]
                if len(w) < 2 * k:
                    continue
                w = np.convolve(w, np.ones(5) / 5, "same")
                lo, hi = np.percentile(w, 10), np.percentile(w, 90)
                if hi - lo < 15:
                    continue
                loud = w > lo + 0.4 * (hi - lo)
                on = [i for i in range(30, len(w) - 10) if loud[i] and not loud[i - 30: i].any() and loud[i: i + 10].mean() > 0.7]
                if on:
                    h = min(on, key=lambda i: abs(i - k))
                    allerr.setdefault(m, []).append((k - h) / 100)
    for m, e in allerr.items():
        summary("onset " + m, e)


def clip(rows, sid, per=10, seed=7):
    from faster_whisper import WhisperModel
    from huggingface_hub import snapshot_download
    rng, models, res = random.Random(seed), {}, []
    for r in rows:
        p = audio_path(r)
        for m in r["models"]:
            if m not in models:
                models[m] = WhisperModel(snapshot_download(W.MODELS[m][0], local_files_only=True), device="cpu",
                                         compute_type="int8", cpu_threads=8)
            t = rec(r, m, sid)
            d = t["audio"]["duration_s"]
            good = [s for s in t["segments"] if not s[6] and len(s[2].split()) >= 5 and s[3] > -0.5 and s[1] - s[0] < 9]
            for k in range(per):
                part = [s for s in good if k * d / per <= s[0] < (k + 1) * d / per]
                if not part:
                    continue
                s = rng.choice(part)
                cut = max(0.0, s[0] - rng.uniform(2, 5))
                out, _ = models[m].transcribe(ffmpeg_clip(p, cut, 12), language=m[:2], beam_size=5, word_timestamps=True,
                                              vad_filter=False, condition_on_previous_text=False)
                ws = [(norm(w.word), w.start) for x in out for w in x.words or []]
                ws = [(w[0], a) for w, a in ws if w]
                want = [w for x in s[2].split() for w in norm(x)[:1]][:4]
                best = max(((sum(a == b for a, b in zip(want, [w for w, _ in ws[i: i + 4]])), -abs(ws[i][1] + cut - s[0]), i)
                            for i in range(len(ws))), default=(0, 0, 0))
                e = {"qid": r["qid"], "m": m, "at": s[0], "of": round(d), "hit": best[0]}
                if best[0] >= 3:
                    e["err"] = round(s[0] - (cut + ws[best[2]][1]), 2)
                res.append(e)
                print(json.dumps(e), flush=True)
    for m in ("he", "yi", "en"):
        x = [e for e in res if e["m"] == m]
        if x:
            summary(f"clip {m} (found {sum('err' in e for e in x)} of {len(x)})", [e["err"] for e in x if "err" in e])
    for a, b in ((0, 600), (600, 1800), (1800, 3600), (3600, 99999)):
        summary(f"clip at {a}-{b} s", [e["err"] for e in res if "err" in e and a <= e["at"] < b])


if __name__ == "__main__":
    with open(sys.argv[2], encoding="utf-8") as fh:
        rs = [json.loads(x) for x in fh if x.strip()]
    {"seek": seek, "onset": lambda q: onset(q, sys.argv[3]), "clip": lambda q: clip(q, sys.argv[3])}[sys.argv[1]](rs)
