"""One short stretch of every archive recording of the teachers a copied source holds, kept as a loudness envelope, so a
new file is searched against ALL of a teacher's recordings and not only those of about its length.

    python drive-sync/scripts/archive_probes.py [--project NAME ...] [--min-files 5] [--rate 0.34]
    python drive-sync/scripts/archive_probes.py --push     # only send what this computer has to R2

Why: audio_match.Archive.candidates() can only afford to listen to about a dozen recordings a file, chosen by length,
title and size. For a teacher with hundreds of recordings the right one, trimmed differently, was often not among them
(found on 2026-12-24: at least 10 of 14 tested files of Reb Shlomo Kaplan marked `new` were in the archive in another trim).

The stretch is PROBE_S seconds from 45% into the recording: one HTTP Range request each, no other traffic. A probe is
looked for in the whole new file, so neither the lengths nor what was cut off at the start matter. A hit is only a
candidate: Archive.compare() still decides, with its several windows and the thresholds of audio_match.py.
Cache: drive-sync/work/probes.jsonl (gitignored, append only, resumable). Failures are kept as {"error"} and tried again
by a rerun. A copy is kept in R2 (KEY): the start of a sync, and of this script, takes what is there and this computer
lacks; this script sends the union back at its end. So a fresh clone or a cloud session does not fetch them again.
"""
from __future__ import annotations

import argparse
import base64
import json
import sys
import threading
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

import audio_match as M

FILE = Path(__file__).resolve().parents[1] / "work" / "probes.jsonl"
KEY = "drive-sync/probes.jsonl"         # in the shared bucket; the only key under this prefix
PROBE_S, AT, FINE_KEEP, TOP = 120, 0.45, 0.6, 6


def load(path: Path = FILE) -> dict:
    """{(src, id): envelope}"""
    out = {}
    for line in path.read_text(encoding="utf-8").splitlines() if path.exists() else []:
        try:
            r = json.loads(line)
        except ValueError:                      # cut by a power loss
            continue
        if r.get("e"):
            out[(r["src"], r["id"])] = np.frombuffer(base64.b64decode(r["e"]), np.uint8).astype(np.float32) / 2.5
    return out


def pull(s3, bucket: str, path: Path = FILE) -> int:
    """Add the probes R2 has and this computer lacks. How many were added; 0 also when R2 has none."""
    try:
        body = s3.get_object(Bucket=bucket, Key=KEY)["Body"].read()
    except s3.exceptions.NoSuchKey:
        return 0
    have = set(load(path))
    new = []
    for line in body.decode("utf-8").splitlines():
        r = json.loads(line)
        if r.get("e") and (r["src"], r["id"]) not in have:
            new.append(line)
    if new:
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(["", *new, ""]))       # the empty line ends a line a power loss cut
    return len(new)


def push(s3, bucket: str, path: Path = FILE) -> int:
    """Send this computer's probes, together with those R2 already has. Failed ones stay here."""
    pull(s3, bucket, path)
    last = {}
    for line in path.read_text(encoding="utf-8").splitlines() if path.exists() else []:
        try:
            r = json.loads(line)
        except ValueError:
            continue
        if r.get("e"):
            last[(r["src"], str(r["id"]))] = json.dumps(r)
    if last:
        s3.put_object(Bucket=bucket, Key=KEY, Body=("\n".join(last[k] for k in sorted(last)) + "\n").encode(), ContentType="application/x-ndjson")
    return len(last)


class Probes:
    """search(): the recordings whose probe is somewhere in a file. rows: Archive.rows (src, id, seconds, ...)."""
    M_FFT, BATCH = 8192, 512

    def __init__(self, probes: dict, rows: list):
        self.probes, self.keys = probes, []
        xs = []
        for r in rows:
            e = probes.get((r[0], r[1]))
            c = M.coarse(e) if e is not None else []
            if len(c) >= PROBE_S - 2 and c.std() >= M.FLAT_DB:
                c = c[: PROBE_S - 2]
                self.keys.append((r[0], r[1], r[2]))
                xs.append((c - c.mean()) / c.std())
        self.x = np.asarray(xs, np.float32).reshape(len(xs), PROBE_S - 2)

    def search(self, e: np.ndarray) -> list[tuple]:
        """[(src, id, B's time minus A's)], the best first: at most TOP."""
        c, n = M.coarse(e).astype(np.float64), PROBE_S - 2
        if len(c) < n or not len(self.x):
            return []
        best = np.zeros(len(self.x))
        step = self.M_FFT - n
        for a in range(0, len(c) - n + 1, step):   # a long file in overlapping pieces
            y = c[a: a + self.M_FFT]
            y = y - y.mean()
            k = len(y) - n + 1
            s1, s2 = np.cumsum(np.r_[0, y]), np.cumsum(np.r_[0, y * y])
            sd = np.sqrt(np.maximum((s2[n:] - s2[:-n]) / n - ((s1[n:] - s1[:-n]) / n) ** 2, 1e-9))
            w = np.where(sd < M.FLAT_DB, 0, 1 / (n * sd)).astype(np.float32)
            fy = np.fft.rfft(y, self.M_FFT).astype(np.complex64)
            for b in range(0, len(self.x), self.BATCH):
                r = np.fft.irfft(np.conj(np.fft.rfft(self.x[b: b + self.BATCH], self.M_FFT, axis=1)) * fy, self.M_FFT, axis=1)
                best[b: b + self.BATCH] = np.maximum(best[b: b + self.BATCH], (r[:, :k] * w).max(axis=1))
        out = []
        for k in np.argsort(-best, kind="stable")[: 8 * TOP]:
            if best[k] < M.COARSE_KEEP:
                break
            src, i, dur = self.keys[k]
            f = M.best_lag(self.probes[src, i], e)
            if f and f[0] >= FINE_KEEP:
                out.append((f[0], src, i, start_of(dur) - f[1] * M.FRAME_S))
        out.sort(key=lambda x: (-x[0], x[1], str(x[2])))
        return [x[1:] for x in out[:TOP]]


def start_of(dur: float) -> float:
    return dur * min(AT, max(0.0, 1 - PROBE_S / dur))


def teachers(arch, projects, min_files: int) -> list[int]:
    import match_store
    import project
    import tables
    n = Counter()
    for cfg in projects:
        arch.default = match_store.TEACHER.get(cfg["name"])
        n += Counter(arch.teacher(r["drive_path"]) for r in tables.load(project.MONOREPO / cfg["name"], "files") or []
                     if r["r2_audio_key"] and r["size_bytes"])
    return [t for t, k in n.most_common() if t is not None and k >= min_files]


def main(argv=None) -> int:
    import match_store
    import sync
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--project", action="append")
    ap.add_argument("--min-files", type=int, default=5, help="only teachers with this many files in a source")
    ap.add_argument("--rate", type=float, default=0.34, help="seconds between two requests to one host")
    ap.add_argument("--jobs", type=int, default=16)
    ap.add_argument("--push", action="store_true", help="send this computer's probes to R2 and stop")
    a = ap.parse_args(argv)
    cfg = match_store.copied_projects()[0]
    s3 = sync.R2(cfg["r2_bucket"], cfg["r2_prefix"], read_only=True).s3
    if a.push:
        print(f"{push(s3, cfg['r2_bucket'])} probes in R2 now")
        return 0
    print(f"{pull(s3, cfg['r2_bucket'])} probes taken from R2", flush=True)
    arch = M.Archive(None)
    arch.AC.ARCH_RATE_S = a.rate
    P = [c for c in match_store.copied_projects() if not a.project or c["name"] in a.project]
    spk = teachers(arch, P, a.min_files)
    have = load()
    hosts = defaultdict(list)                   # one queue a host, taken in turn: a slow host holds up nobody
    for s in spk:
        for r in arch.by_spk.get(s, []):
            if (r[0], r[1]) not in have and r[2] >= 60:
                hosts[r[0]].append(r)
    todo = [r for k in range(max(map(len, hosts.values()), default=0)) for h in hosts.values() for r in h[k: k + 1]]
    print(f"{len(spk)} teachers, {len(have)} probes here, {len(todo)} to fetch: { {k: len(v) for k, v in hosts.items()} }", flush=True)
    FILE.parent.mkdir(parents=True, exist_ok=True)
    lock, n, t0 = threading.Lock(), Counter(), time.time()

    def one(r):
        url, size, dur = arch.play[(r[0], r[1])]
        rec = {"src": r[0], "id": r[1]}
        try:
            k = int(size / dur * start_of(dur))
            data = arch.http.get(url, k, min(size - 1, k + int(size / dur * min(PROBE_S, dur))))
            e = arch.AC.pcm_envelope(data, arch.ffmpeg, "mp3" if url.lower().split("?")[0].endswith(".mp3") else None)
            if len(e) * M.FRAME_S < M.MIN_S:
                raise RuntimeError("under a minute decoded")
            rec["e"] = base64.b64encode(np.clip(np.round(np.asarray(e)[: int(PROBE_S / M.FRAME_S)] * 2.5), 0, 255).astype(np.uint8).tobytes()).decode()
        except Exception as ex:  # noqa: BLE001
            rec["error"] = f"{type(ex).__name__}: {str(ex)[:120]}"
        with lock:
            with FILE.open("a", encoding="utf-8", newline="\n") as f:
                f.write(json.dumps(rec) + "\n")
            n["failed" if "error" in rec else "ok"] += 1
            if sum(n.values()) % 500 == 0:
                print(f"{sum(n.values())}/{len(todo)} {dict(n)} {arch.http.bytes / 1e9:.1f} GB in {(time.time() - t0) / 60:.0f} min", flush=True)
    with ThreadPoolExecutor(a.jobs) as ex:
        list(ex.map(one, todo))
    print(f"done: {dict(n)}; {push(s3, cfg['r2_bucket'])} probes in R2 now", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
