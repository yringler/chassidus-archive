"""Is this recording one we already have? The check a copied source (sync.json "audio_mode": "copy") makes on every new
file before it is uploaded: against the archive, against the other copied sources, and against its own files.

Evidence, strongest first (INGESTING.md section 2; a length or a title alone never makes a duplicate):
  1. the same bytes (sha256) as a file already checked;
  2. audio: loudness envelopes (FRAME_S frames in dB of 8 kHz mono), Pearson r of windows at every offset. The same
     method and thresholds as chasidut, ytchassidus and mgourarie: r >= SAME is the same audio, r < DIFF is not.

Two searches:
  - copied sources (Index): the whole envelope of every file checked so far is kept, so a new file's windows are
    searched through all of them, whatever their titles, lengths or teachers. This also finds parts of a whole.
  - the archive (Archive): its files are elsewhere. A two-minute probe of every recording of the teachers concerned is
    kept on this computer (archive_probes.py) and looked for in the whole new file, whatever the lengths or the teacher.
    Besides those hits, candidates are chosen from the committed data (same size in
    bytes; same teacher and near length; same teacher and a like title at any length) and only the stretches around
    the new file's windows are read, by HTTP Range. No window is at t = 0 (HM copies open with their own intro).
    The teacher comes from the path or title and only chooses what to listen to; it is not written to the data.

Verdicts, from WINDOWS windows spread over the new file (A) against the other (B):
  same       all of A is in B: every window matches, in order, and A has at most END_S more at an end, or only silence.
             B may be longer (`contained_in`, with head_s and tail_s): held
  longer     A also has real audio B lacks, at an end or inside (`extra_s` seconds): uploaded and flagged
  partial    some windows match and others do not, or each has a minute the other lacks: uploaded and flagged
  unclear    no two windows agree at SAME, but two reach DIFF (WHOLE_UNCLEAR in a copied source's file): uploaded and
             flagged
  new        nothing reaches that: uploaded
  too_short  under MIN_S: not compared, uploaded
  archive_error  a candidate could not be read and nothing else is the same: uploaded and flagged
"""
from __future__ import annotations

import io
import json
import math
import re
import subprocess
import sys
import threading
from collections import defaultdict
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
MONO = HERE.parents[1]
FRAME_S = 0.25
COARSE = 4                      # coarse frames of 1 s for the search through every copied file
SAME, DIFF = 0.7, 0.4
# Searching a window through whole files finds higher chance scores than reading near an expected place: among 1,721
# pairs of different recordings (2026-12-24) the second-best window reached 0.56 at most, a single window 0.7 in 0.3%.
WHOLE_UNCLEAR = 0.6
SHORT_WIN_S, STRICT = 60, 0.85  # windows under a minute, or only one window that is not silence: ask for more
COARSE_KEEP = 0.5               # a coarse hit worth reading closely
WIN_S, COARSE_WIN_S = 120, 180
WINDOWS = 6
MIN_S = 60
EXTRA_S = 60                    # chasidut's figure for a stretch only one side has
EDGE_S = 8
END_S = 10                      # more of A than this at an end is extra audio, unless it is silence
MID_S = 10                      # ... and inside
MAX_SPEED = 0.03
SPEECH_DB = 12
NEAR_OK = 0.5                   # settle(): a window at the place its neighbours point to
PLACE_S = 3
NOISY = 3                       # doubtful()
FLAT_DB = 1.0
LAG_S = 180                     # archive: how far around the expected place to search, once a first window has matched
FIRST_LAG_S = 60                # ... and for the first window (ytchassidus Q_PAD_S: one window, then the profile)
NEAR_MISS = 0.3                 # a first window this close to DIFF gets a second one before the pair is let go
BLOCK = 1 << 16
MAX_ARCHIVE = 12
VERSION = "2"                     # 2: every recording of the teacher is searched (archive_probes.py); contained = same
HOLD = ("same",)
FLAGGED = ("partial", "unclear", "archive_error")


# ---------------------------------------------------------------- envelopes
def envelope(path, ffmpeg="ffmpeg") -> np.ndarray:
    """Whole-file loudness envelope, dB per FRAME_S. The file is untrusted: local files only."""
    n = int(8000 * FRAME_S)
    p = subprocess.Popen([ffmpeg, "-nostdin", "-v", "quiet", "-protocol_whitelist", "file", "-i", str(path), "-map", "0:a:0",
                          "-ac", "1", "-ar", "8000", "-f", "s16le", "pipe:1"], stdout=subprocess.PIPE)
    out, rest = [], b""
    while chunk := p.stdout.read(n * 2 * 4000):
        rest += chunk
        k = len(rest) // (n * 2)
        a = np.frombuffer(rest[: k * n * 2], dtype="<i2").reshape(-1, n).astype(np.float64)
        out.append(10 * np.log10((a ** 2).mean(axis=1) + 1.0))
        rest = rest[k * n * 2:]
    p.wait()
    return np.concatenate(out).astype(np.float32) if out else np.zeros(0, np.float32)


def pack(e: np.ndarray) -> bytes:
    """An envelope as .npy bytes, 0.4 dB steps in a uint8 (about 14 KB an hour)."""
    b = io.BytesIO()
    np.save(b, np.clip(np.round(e * 2.5), 0, 255).astype(np.uint8), allow_pickle=False)
    return b.getvalue()


def unpack(b: bytes) -> np.ndarray:
    return np.load(io.BytesIO(b), allow_pickle=False).astype(np.float32) / 2.5


def coarse(e):
    k = len(e) // COARSE
    return e[: k * COARSE].reshape(k, COARSE).mean(axis=1)


def best_lag(x, y):
    """(best Pearson r of x against every same-length stretch of y, its index), or None."""
    n = len(x)
    if len(y) < n or n < 60:
        return None
    x = x.astype(np.float64)
    y = y.astype(np.float64)
    if x.std() < FLAT_DB:
        return None
    x = (x - x.mean()) / x.std()
    c, c2 = np.cumsum(np.r_[0, y]), np.cumsum(np.r_[0, y * y])
    s, s2 = c[n:] - c[:-n], c2[n:] - c2[:-n]
    sd = np.sqrt(np.maximum(s2 / n - (s / n) ** 2, 1e-9))
    if len(y) * n > 5e6:
        m = 1 << (len(y) + n - 1).bit_length()
        r = np.fft.irfft(np.fft.rfft(y, m) * np.conj(np.fft.rfft(x, m)), m)[: len(y) - n + 1]
    else:
        r = np.correlate(y, x, "valid")
    r = np.where(sd < FLAT_DB, 0, r / (n * sd))
    k = int(np.argmax(r))
    return float(r[k]), k


def near_lag(x, y, y0: float, place: float):
    """best_lag of x in y (which starts at y0 s) within PLACE_S of `place`; (r, place) or None."""
    a = int((place - PLACE_S - y0) / FRAME_S)
    if a < 0 or len(y) == 0:
        a = 0
    m = best_lag(x, np.asarray(y)[a: a + len(x) + int(2 * PLACE_S / FRAME_S)])
    return (m[0], y0 + (a + m[1]) * FRAME_S) if m else None


def window_starts(d: float, w: float, count=WINDOWS) -> list[float]:
    """Start times over a file of d seconds, never at t = 0 in a file long enough to avoid it."""
    if d <= w + 2 * EDGE_S:
        return [max(0.0, (d - w) / 2)]
    count = max(2, min(count, int((d - 2 * EDGE_S) // w) + 1))
    return [float(t) for t in np.linspace(EDGE_S, d - EDGE_S - w, count)]


# ---------------------------------------------------------------- verdict
def settle(ws: list, again: dict, need: float) -> list:
    """A window under `need` counts when it does match (r >= NEAR_OK) at the very place its neighbours point to: there
    the place is not searched for, so chance has no room. again[t](place) -> (r, place) within PLACE_S of that place."""
    good = [w for w in ws if w[1] >= need]
    out = []
    for w in ws:
        if w[1] < need and good and w[0] in again:
            near = sorted(good, key=lambda g: abs(g[0] - w[0]))[:2]
            for g in near:
                m = again[w[0]](w[0] + g[2] - g[0])
                if m and m[0] >= NEAR_OK:
                    w = (w[0], max(m[0], w[1]), m[1], True)
                    break
        out.append(w)
    return out


def silent(e, a: float, b: float) -> bool:
    """Is the stretch a..b (s) of envelope e without speech? Under 5% of it comes within SPEECH_DB of the file's median."""
    x = e[max(0, int(a / FRAME_S)): int(b / FRAME_S)]
    return len(x) == 0 or float((x > np.median(e) - SPEECH_DB).mean()) < 0.05


def judge(ws: list, da: float, db: float, unclear: float = DIFF, need: float = SAME, e=None) -> dict:
    """ws: [(t in A, r, place in B)] of A's windows that are not silence (a fourth item True: settle() placed it).
    Lengths da, db (seconds). e: A's envelope, to tell extra audio from extra silence."""
    ws = [w for w in ws if w[1] is not None]
    if not ws:
        return {"verdict": "unclear", "score": None}
    rs = sorted((w[1] for w in ws), reverse=True)
    score = round(rs[1] if len(rs) > 1 else rs[0], 3)
    if len(ws) == 1:
        need = max(need, STRICT)
    good = [w for w in ws if w[1] >= need or len(w) > 3]
    # two windows must agree on the order of the audio; a single one can be a niggun, a trim or a fluke
    good = [w for w in good if len(ws) == 1 or any(
        v is not w and abs((v[2] - w[2]) - (v[0] - w[0])) <= max(20.0, 0.1 * abs(v[0] - w[0])) for v in good)]
    out = {"score": score}
    if not good:
        out["verdict"] = "unclear" if score >= unclear else "different"
        return out
    good.sort()
    first, last = good[0], good[-1]
    head = first[2] - first[0]                     # + : B has more before; - : A has more before
    tail = (db - last[2]) - (da - last[0])         # + : B has more after;  - : A has more after
    missing = [w for w in ws if w not in good]
    # inside: where the lag falls from one matched window to the next, A has audio there that B lacks
    lag = np.array([w[2] - w[0] for w in good])
    at = np.array([w[0] for w in good])
    mid, holes = 0.0, []
    if len(good) >= 4:                             # one tape a little faster than the other: a slope, not a cut
        k = np.polyfit(at, lag, 1)
        slope = abs(k[0]) <= MAX_SPEED and np.abs(np.polyval(k, at) - lag).max() <= 2.5
    else:
        slope = False
    if not slope:
        for a, b in zip(good, good[1:]):
            step = (a[2] - a[0]) - (b[2] - b[0])
            if step > MID_S:
                holes.append((a[0], b[0]))
                mid += 0.0 if e is not None and _hole_silent(e, a[0], b[0], step) else step
    before = -head if -head > END_S and not (e is not None and silent(e, 0, -head)) else 0.0
    after = -tail if -tail > END_S and not (e is not None and silent(e, da + tail, da)) else 0.0
    extra = before + after + mid
    out.update(head_s=round(head, 1), tail_s=round(tail, 1), extra_s=round(extra, 1), windows=len(ws), matched=len(good))
    unlike = [w for w in missing if not any(a < w[0] < b for a, b in holes) and not (w[0] < first[0] and -head > END_S)
              and not (w[0] > last[0] and -tail > END_S)]
    if unlike:                                     # audio that is not in B and is no extra piece either: another version
        out["verdict"] = "partial"
    elif not extra:
        out["verdict"] = "same"                    # all of A is in B, whatever B has beyond it
    elif max(0.0, head) + max(0.0, tail) >= EXTRA_S:
        out["verdict"] = "partial"                 # each has what the other lacks
    else:
        out["verdict"] = "longer"
    return out


def _hole_silent(e, a: float, b: float, step: float) -> bool:
    """Could the `step` seconds A has more between a and b be a pause? Its longest silent run there is that long."""
    x = e[int(a / FRAME_S): int(b / FRAME_S)] > np.median(e) - SPEECH_DB
    run = best = 0
    for loud in x:
        run = 0 if loud else run + 1
        best = max(best, run)
    return best * FRAME_S >= step - 3


RANK = {"same": 6, "longer": 4, "partial": 3, "unclear": 1, "different": 0}


def doubtful(found: list) -> dict:
    """The best judgement, unless the file is one that resembles everything: some noisy tapes (a farbrengen recorded from
    afar) reach DIFF against many unrelated recordings, and once SAME by chance. A `same` under STRICT with NOISY or
    more other likenesses is `unclear`: uploaded and flagged, not held. So is a `same` at any score with NOISY or more
    other definite matches (same, longer, partial): a true copy had two at most among 2,100 held files (2026-12-25)."""
    j = found[0][1]
    definite = sum(x["verdict"] not in ("unclear", "different") for _, x in found[1:])
    if j["verdict"] in HOLD and (definite >= NOISY or ((j["score"] or 0) < STRICT and len(found) > NOISY)):
        return {**j, "verdict": "unclear"}
    return j


# ---------------------------------------------------------------- the copied sources' own envelopes
class Index:
    """Every envelope checked so far. add() and search() are safe to call from several threads."""

    def __init__(self):
        self.env, self.where = {}, {}          # id -> envelope; id -> (block, offset)
        self.blocks = []                       # [{"x", "used", "files": [(offset, len, id)], "spec", "inv"}]
        self.lock = threading.RLock()

    def add(self, i: str, e: np.ndarray) -> None:
        with self.lock:
            if i in self.env:
                self.remove(i)
            self.env[i] = e
            c = coarse(e)[: BLOCK - COARSE_WIN_S]
            if len(c) < MIN_S:
                return
            b = self.blocks[-1] if self.blocks else None
            if b is None or b["used"] + len(c) > BLOCK - COARSE_WIN_S:
                b = {"x": np.zeros(BLOCK, np.float32), "used": 0, "files": [], "spec": None}
                self.blocks.append(b)
            b["x"][b["used"]: b["used"] + len(c)] = c - c.mean()
            b["files"].append((b["used"], len(c), i))
            self.where[i] = b
            b["used"] += len(c)
            b["spec"] = None

    def remove(self, i: str) -> None:
        with self.lock:
            self.env.pop(i, None)
            b = self.where.pop(i, None)
            if b:
                b["files"] = [f for f in b["files"] if f[2] != i]
                b["spec"] = None

    @staticmethod
    def _prepare(b, n):
        x = b["x"].astype(np.float64)
        c, c2 = np.cumsum(np.r_[0.0, x]), np.cumsum(np.r_[0.0, x ** 2])
        sd = np.sqrt(np.maximum((c2[n:] - c2[:-n]) / n - ((c[n:] - c[:-n]) / n) ** 2, 1e-9))
        b["spec"] = np.fft.rfft(b["x"])
        b["inv"] = np.where(sd < FLAT_DB, 0, 1 / (n * sd)).astype(np.float32)
        b["n"] = n

    def coarse_hits(self, e, skip=()) -> dict:
        """{id: [best coarse r of each window]} for files where some window reaches COARSE_KEEP."""
        c = coarse(e)
        n = int(min(COARSE_WIN_S, max(45, 0.6 * len(c))))
        out = defaultdict(list)
        with self.lock:
            blocks = list(self.blocks)
            for b in blocks:
                if b["spec"] is None or b["n"] != n:
                    self._prepare(b, n)
            views = [(b["spec"], b["inv"], list(b["files"])) for b in blocks]
        for t in window_starts(len(c), n):
            w = c[int(t): int(t) + n]
            if len(w) < n or w.std() < FLAT_DB:
                continue
            q = np.conj(np.fft.rfft(((w - w.mean()) / w.std()).astype(np.float32), BLOCK))
            for spec, inv, files in views:
                r = np.fft.irfft(spec * q, BLOCK)[: len(inv)] * inv
                for off, ln, i in files:
                    if ln >= n and i not in skip:
                        m = float(r[off: off + ln - n + 1].max())
                        if m >= COARSE_KEEP:
                            out[i].append(m)
        return out

    def search(self, e, skip=(), top=8) -> list[tuple[str, dict]]:
        """[(id, judgement)] of the files that share audio with e, the best first. A short file is also compared the
        other way round: a whole that was checked before one of its parts."""
        hits = self.coarse_hits(e, skip)
        best = sorted(hits, key=lambda i: (-len(hits[i]), -max(hits[i])))[:top]
        with self.lock:
            envs = {i: self.env[i] for i in best if i in self.env}
        out = [(i, compare(e, o)) for i, o in envs.items()]
        return sorted((x for x in out if x[1]["verdict"] != "different"),
                      key=lambda x: (-RANK[x[1]["verdict"]], -(x[1]["score"] or 0), x[0]))


def compare(a: np.ndarray, b: np.ndarray, count=WINDOWS) -> dict:
    """Judge envelope a against envelope b, both whole."""
    da, db = len(a) * FRAME_S, len(b) * FRAME_S
    w = min(WIN_S, 0.6 * da, max(20.0, 0.6 * db))
    n = int(w / FRAME_S)
    ws, again = [], {}
    for t in window_starts(da, w, count):
        k = int(t / FRAME_S)
        x = a[k: k + n]
        m = best_lag(x, b)
        if m:
            ws.append((t, m[0], m[1] * FRAME_S))
            again[t] = lambda place, x=x: near_lag(x, b, 0.0, place)
    need = STRICT if w < SHORT_WIN_S else SAME
    j = judge(settle(ws, again, need), da, db, WHOLE_UNCLEAR, need, a)
    if j["verdict"] in ("different", "unclear") and db < 0.8 * da:   # b may be a part of a: ask from b's side
        r = compare(b, a, count)
        if r["verdict"] == "same":
            return {**r, "verdict": "longer", "head_s": -r["head_s"], "tail_s": -r["tail_s"],
                    "extra_s": round(max(0, r["head_s"]) + max(0, r["tail_s"]), 1)}
    return j


# ---------------------------------------------------------------- the archive
# Surnames the title rules of ytchassidus do not know or spell otherwise: only to choose what to listen to.
HINTS = [(re.compile(a), s) for a, s in (
    (r"ערלנגר|ארלנגר|ערלאנגער", 10005), (r"קרישבסקי", 10008), (r"הורביץ", 10011), (r"וואלבערג|וולברג", 44),
    (r"ברייער", 10016), (r"פרסמן", 10039), (r"לעווינגער", 10031), (r"גאנזבורג|גנזבורג", 10026), (r"אורנשטיין", 10041),
    (r"\bבעק\b", 10056), (r"דובו?רו?סקין", 1547), (r"חיים שלום", 58), (r"פערלאוו", 72), (r"פיקארסקי \[מאריסטאון", 70),
    (r"פיקארסקי \[קר", 14), (r"גולדברג|גאלדבערג", 120), (r"קליין|Klyne", 66), (r"אלפרוביץ|Alperowitz", 27))]


class Archive:
    """Candidates from the committed data of every archive source, read by HTTP Range."""

    def __init__(self, default_teacher=None, ffmpeg="ffmpeg", exclude_src=()):
        sys.path.insert(0, str(MONO / "ytchassidus" / "scripts"))
        import audio_check as AC
        import overlap
        import rules
        self.AC, self.ov, self.rules = AC, overlap, rules
        self.default, self.ffmpeg = default_teacher, ffmpeg
        self.variants = rules.speaker_variants(AC.rd("unified/data/speakers"))
        self.play = AC.playable_index()
        for r in AC.rd("chasidut/data/r2"):     # its site is plain HTTP, closed to a cloud session: listen to our own copy
            if r["status"] == "ok" and r["duration_s"] and ("chasidut", r["key"]) in self.play:
                self.play[("chasidut", r["key"])] = (r["public_url"], r["bytes"], r["duration_s"])
        self.rows = []
        for src, L in overlap.load_sources().items():
            self.rows += [(src, c["id"], c["dur"], c["spk"], c["tok"]) for c in L if (src, c["id"]) in self.play]
        spk = {r["key"]: r["unified_speaker_id"] for r in AC.rd("ytchassidus/data/archive_ids")}
        items = {r["n"]: r for r in AC.rd("ytchassidus/data/items")}
        for r in AC.rd("ytchassidus/data/r2"):
            self.play[("ytchassidus", r["key"])] = (r["public_url"], r["bytes"], r["duration_s"])
            self.rows.append(("ytchassidus", r["key"], r["duration_s"], spk.get(r["key"]),
                              overlap.tokens(items[r["key"]]["title"])))
        self.rows = [r for r in self.rows if r[0] not in exclude_src and r[2]]
        self.by_spk, self.by_size = defaultdict(list), defaultdict(list)
        for r in self.rows:
            self.by_spk[r[3]].append(r)
            self.by_size[self.play[(r[0], r[1])][1]].append(r)
        self.http = AC.Archive(ffmpeg)
        import archive_probes
        self.probes = archive_probes.Probes(archive_probes.load(), self.rows)

        have, self.cover = {k[:2] for k in self.probes.keys}, {}
        for s, rs in self.by_spk.items():
            self.cover[s] = sum((r[0], r[1]) in have for r in rs) >= 0.9 * len(rs)

    def covered(self, text: str) -> bool:
        s = self.teacher(text)
        return s is not None and self.cover.get(s, False)

    def probed(self, e) -> list[tuple]:
        """[(src, id, B's time minus A's)] of the recordings, of any teacher, whose probe is somewhere in e."""
        return self.probes.search(e)

    def teacher(self, text: str):
        sid, _ = self.rules.speaker_from_text(text or "", self.variants)
        if sid is None:
            t = re.sub(r"[\"'״׳”“’‘`]", "", text or "")
            hit = {s for rx, s in HINTS if rx.search(t)}
            sid = hit.pop() if len(hit) == 1 else None
        return sid if sid is not None else self.default

    def candidates(self, text: str, dur: float, size: int | None = None) -> list[tuple]:
        """[(src, id, dur)] to listen to: at most MAX_ARCHIVE."""
        sid = self.teacher(text)
        tok = self.ov.tokens(text)
        out = [(0, 0, r) for r in self.by_size.get(size, [])[:3]]
        pool = self.by_spk.get(sid, []) + self.by_spk.get(None, []) if sid is not None else self.rows
        near = 12 if sid is not None else 1.5
        close = sorted((abs(r[2] - dur), r[0], r[1], r) for r in pool if abs(r[2] - dur) <= near)
        out += [(1, d, r) for d, _, _, r in close[:7]]
        if sid is not None:
            own = self.by_spk.get(sid, [])
            hm = sorted((abs(r[2] - dur - 3), r[1], r) for r in own if r[0] in ("hm", "otzer") and -180 <= r[2] - dur <= 120)
            out += [(2, d, r) for d, _, r in hm[:4]]
            like = sorted((-self.ov.dice(tok, r[4]), abs(r[2] - dur), r[0], r[1], r) for r in own
                          if self.ov.dice(tok, r[4]) >= 0.6)
            out += [(1.5, -s, r) for s, _, _, _, r in like[:4]]
        seen, got = set(), []
        for _, _, r in sorted(out, key=lambda x: (x[0], x[1], x[2][0], x[2][1])):
            if (r[0], r[1]) not in seen:
                seen.add((r[0], r[1]))
                got.append(r[:3])
        return got[:MAX_ARCHIVE]

    def compare(self, e: np.ndarray, src: str, i, off: float | None = None) -> dict:
        """off: B's time minus A's where a probe already matched (archive_probes.py)."""
        url, size, db = self.play[(src, i)]
        da = len(e) * FRAME_S
        w = min(WIN_S, 0.6 * da, 0.6 * db)
        n, delta = int(w / FRAME_S), db - da
        lo, hi = min(0, delta) - FIRST_LAG_S, max(0, delta) + FIRST_LAG_S
        hi, lo = min(hi, 1500), max(lo, -1500)     # a much longer or shorter file: its first and last 25 minutes only

        def at(t):
            x = e[int(t / FRAME_S): int(t / FRAME_S) + n]
            if len(x) < n or x.std() < FLAT_DB:
                return None
            y, a0 = self.http.envelope(url, size, db, t + lo, t + w + hi)
            y = np.asarray(y)
            m = best_lag(x, y)
            again[t] = lambda place: near_lag(x, y, a0, place)
            return (t, m[0], a0 + m[1] * FRAME_S) if m else (t, 0.0, 0.0)
        again = {}
        ts = window_starts(da, w)
        mid = at(ts[len(ts) // 2]) if off is None else None
        if off is None and (mid is None or mid[1] < DIFF):           # one window says no: ask a second before letting it go
            two = at(ts[max(0, len(ts) // 2 - 1)]) if len(ts) > 2 and (mid is None or mid[1] >= NEAR_MISS) else None
            if two is None or two[1] < DIFF:
                return {"verdict": "different", "score": round(max(x[1] for x in (mid, two) if x), 3) if mid or two else None}
        off = mid[2] - mid[0] if mid and mid[1] >= SAME else off
        if off is not None:
            lo, hi = off - LAG_S, off + LAG_S      # the place is known
        else:
            lo, hi = max(min(0, delta) - LAG_S, -1500), min(max(0, delta) + LAG_S, 1500)
        need = STRICT if w < SHORT_WIN_S else SAME
        return judge(settle([x for x in (at(t) for t in ts) if x], again, need), da, db, need=need, e=e)


# ---------------------------------------------------------------- one file
class Matcher:
    """check(): the verdict of one new file. The envelopes of every copied source are in `store` (Store)."""

    def __init__(self, store: "Store", archive: Archive | None):
        self.store, self.archive = store, archive
        self.lock = threading.Lock()               # one search-and-register at a time, so twins cannot both be new

    def check(self, item: str, path, text: str, size: int | None, sha: str | None, ffmpeg="ffmpeg") -> dict:
        e = envelope(path, ffmpeg)
        return self.check_envelope(item, e, text, size, sha)

    def check_envelope(self, item, e, text, size=None, sha=None, register=True) -> dict:
        """register=False: only the answer (recheck.py); the store stays as it is."""
        d = len(e) * FRAME_S
        base = {"duration_s": round(d, 1), "sha256": sha, "matcher": VERSION, "same_as": None, "score": None,
                "head_s": None, "tail_s": None, "extra_s": None, "contained_in": None, "others": [], "method": None}
        found, err = [], None
        if d >= MIN_S and self.archive:
            hits = self.archive.probed(e)
            seen = {h[:2] for h in hits}
            more = [(s, i, None) for s, i, _ in self.archive.candidates(text, d, size) if (s, i) not in seen]
            if self.archive.covered(text):         # every recording of the teacher was searched: a short second look
                more = more[:3]
            for n, (src, i, off) in enumerate(hits + more):
                if n >= len(hits) and any(RANK[j["verdict"]] >= RANK["partial"] for _, j in found):
                    break                          # its recording is found: the guesses by length add nothing
                try:
                    j = self.archive.compare(e, src, i, off)
                except Exception as ex:  # noqa: BLE001  (a file the archive could not serve)
                    err = f"{src}:{i}: {str(ex)[:120]}"
                    continue
                if j["verdict"] != "different":
                    found.append((f"{src}:{i}", {**j, "via": "probe" if off is not None else "list"}))
                if j["verdict"] == "same":
                    break
        with self.lock:
            twin = self.store.by_sha.get(sha) if sha else None
            if twin and twin != item:
                res = {**base, "verdict": "same", "same_as": twin, "score": 1.0, "method": "bytes"}
            elif d < MIN_S:
                res = {**base, "verdict": "too_short"}
            else:
                found += self.store.index.search(e, skip={item} | {i for i, r in self.store.root.items() if r == item})
                found.sort(key=lambda x: (-RANK[x[1]["verdict"]], -(x[1]["score"] or 0), x[0]))
                if found:
                    o, j = found[0]
                    j = doubtful(found)
                    res = {**base, "verdict": j["verdict"], "same_as": o, "score": j["score"], "head_s": j.get("head_s"),
                           "tail_s": j.get("tail_s"), "extra_s": j.get("extra_s"), "method": "audio_envelope", "via": j.get("via", "copied"),
                           "contained_in": o if j["verdict"] in HOLD and max(j.get("head_s") or 0, j.get("tail_s") or 0) > END_S else None,
                           "others": [[x, y["verdict"], y["score"]] for x, y in found[1:6]]}
                else:
                    res = {**base, "verdict": "new", "method": "audio_envelope"}
                if err and res["verdict"] not in HOLD:
                    res.update(error=err)
                    if res["verdict"] == "new":
                        res["verdict"] = "archive_error"
            held = res["verdict"] in HOLD
            if held:                               # a copy of a held copy: name the recording that is really kept
                res["same_as"] = self.store.root.get(res["same_as"], res["same_as"])
            if held and res["same_as"] == item:     # its own copy was held against it earlier: this one is kept
                res.update(verdict="new", same_as=None, score=None, head_s=None, tail_s=None, extra_s=None, contained_in=None)
                held = False
            if register:
                self.store.put(item, e, sha, res["same_as"] if held else None)
        return res


class Store:
    """Envelopes of the copied sources: a local folder (gitignored) and, for a fresh clone, <prefix>catalog/envelopes/
    in R2. Item ids are '<project>/drive:<id>' and '<project>/yt:<id>'."""

    def __init__(self, folder: Path):
        self.dir = Path(folder)
        self.index, self.by_sha = Index(), {}
        self.root = {}                             # a held copy -> the recording it is a copy of
        self.shas = self.dir / "sha256.jsonl"
        self.lock = threading.Lock()

    def path(self, item: str) -> Path:
        proj, rest = item.split("/", 1)
        if not re.fullmatch(r"[a-z0-9]+", proj) or not re.fullmatch(r"(drive|yt):[\w-]+", rest):
            raise ValueError(f"bad item id {item!r}")
        # Windows folds case in file names and ids differ by case alone: the name carries the case too
        case = format(int("".join("1" if c.isupper() else "0" for c in rest), 2), "x")
        return self.dir / proj / f"{rest.replace(':', '_')}.{case}.npy"

    def load(self) -> int:
        names = {}
        if self.shas.exists():
            for line in self.shas.read_text(encoding="utf-8").splitlines():
                try:
                    r = json.loads(line)
                except ValueError:                 # a line cut by a power loss
                    continue
                names[r["item"]] = (r.get("sha256"), r.get("root"))
        for item, (sha, root) in names.items():
            p = self.path(item)
            if p.exists():
                try:
                    self.index.add(item, unpack(p.read_bytes()))
                except (ValueError, OSError):
                    continue
                if sha:
                    self.by_sha.setdefault(sha, item)
                if root:
                    self.root[item] = root
        return len(self.index.env)

    def put(self, item: str, e: np.ndarray, sha: str | None, root: str | None = None) -> None:
        with self.lock:
            p = self.path(item)
            p.parent.mkdir(parents=True, exist_ok=True)
            tmp = p.with_suffix(".tmp")
            tmp.write_bytes(pack(e))
            tmp.replace(p)
            with self.shas.open("a", encoding="utf-8", newline="\n") as f:
                f.write(json.dumps({"item": item, "sha256": sha, "root": root}) + "\n")
            self.index.add(item, e)
            self.root.pop(item, None)
            if root:
                self.root[item] = root
            if sha:
                self.by_sha.setdefault(sha, item)
