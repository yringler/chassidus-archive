"""Resumable runner for the Kaggle kernels: publish the queue dataset, push a run, wait, collect.

    python -P transcripts/scripts/run.py dataset -m "pass 1 batch 1"   # upload raw/kaggle/dataset/
    python -P transcripts/scripts/run.py push --run lid-b01 --lane cpu --hours 11
    python -P transcripts/scripts/run.py status --lane cpu
    python -P transcripts/scripts/run.py wait --run lid-b01 --lane cpu   # poll, then collect
    python -P transcripts/scripts/run.py collect --run lid-b01 --lane cpu

Lanes are kernels: `gpu` (GPU T4 x2) and `cpu` (no accelerator, uses no GPU quota). At most
one session per lane runs at a time, so at most two sessions at once. Every push and collect
is appended to raw/kaggle/runs.jsonl (run, lane, kernel version, times, rows, quota used).

The Kaggle account name is read from raw/kaggle/account.json ({"user": "..."}, not committed).
The API token is handled only by kg.py.
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import re
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
KDIR = os.path.join(PROJ, "raw", "kaggle")
DATASET = os.path.join(KDIR, "dataset")
OUT = os.path.join(PROJ, "raw", "out")
RUNS = os.path.join(KDIR, "runs.jsonl")
DATASET_SLUG = "chassidus-asr-queue"


def user():
    with open(os.path.join(KDIR, "account.json"), encoding="utf-8") as f:
        return json.load(f)["user"]


def kg(*args, capture=True):
    """The Kaggle CLI in a child process (kg.py loads the token there)."""
    cmd = [sys.executable, "-P", os.path.join(HERE, "kg.py"), *args]
    p = subprocess.run(cmd, capture_output=capture, text=True, encoding="utf-8", errors="replace")
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def log_run(rec):
    os.makedirs(KDIR, exist_ok=True)
    rec["at"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    with open(RUNS, "a", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")


def dataset(msg):
    meta = os.path.join(DATASET, "dataset-metadata.json")
    if not os.path.exists(meta):
        with open(meta, "w", encoding="utf-8", newline="\n") as f:
            json.dump({"title": DATASET_SLUG, "id": f"{user()}/{DATASET_SLUG}",
                       "licenses": [{"name": "CC0-1.0"}]}, f, indent=1)
    code, out = kg("datasets", "status", f"{user()}/{DATASET_SLUG}")
    if code or "ready" not in out.lower():
        code, out = kg("datasets", "create", "-p", DATASET, "-q")
    else:
        code, out = kg("datasets", "version", "-p", DATASET, "-m", msg, "-q")
    print(out.strip()[-500:])
    for _ in range(60):
        time.sleep(10)
        c, s = kg("datasets", "status", f"{user()}/{DATASET_SLUG}")
        if "ready" in s.lower():
            print("dataset ready")
            log_run({"event": "dataset", "msg": msg,
                     "files": sorted(f for f in os.listdir(DATASET) if f.endswith(".jsonl"))})
            return
    raise SystemExit("dataset not ready after 10 min")


def kernel_dir(lane):
    return os.path.join(KDIR, "kernels", lane)


def push(run, lane, hours, extra):
    src = open(os.path.join(HERE, "kernel", "asr.py"), encoding="utf-8").read()
    cfg = {"run": run, "queue_glob": f"queue-{run}.jsonl", "deadline_s": int(hours * 3600)}
    if lane == "cpu":
        cfg.update({"lid_whisper": True, "lid_whisper_model": "small", "fetch_threads": 6, "cpu_workers": 2})
    cfg.update(extra)
    marker = "CONFIG = None  # @@CONFIG@@"
    assert marker in src
    src = src.replace(marker, "CONFIG = " + repr(cfg))
    d = kernel_dir(lane)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "asr.py"), "w", encoding="utf-8", newline="\n") as f:
        f.write(src)
    slug = f"chassidus-asr-{lane}"
    meta = {"id": f"{user()}/{slug}", "title": slug, "code_file": "asr.py", "language": "python",
            "kernel_type": "script", "is_private": True, "enable_gpu": lane == "gpu", "enable_tpu": False,
            "enable_internet": True, "dataset_sources": [f"{user()}/{DATASET_SLUG}"],
            "competition_sources": [], "kernel_sources": [], "model_sources": []}
    with open(os.path.join(d, "kernel-metadata.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(meta, f, indent=1)
    args = ["kernels", "push", "-p", d, "-t", str(int(hours * 3600) + 1800)]
    if lane == "gpu":
        args += ["--accelerator", "NvidiaTeslaT4"]
    code, out = kg(*args)
    print(out.strip()[-800:])
    m = re.search(r"version (\d+)", out, re.I)
    log_run({"event": "push", "run": run, "lane": lane, "hours": hours, "code": code,
             "version": int(m.group(1)) if m else None, "config": cfg,
             "asr_sha256": hashlib.sha256(src.encode()).hexdigest()})
    if code:
        raise SystemExit(f"push failed ({code})")


def status(lane):
    code, out = kg("kernels", "status", f"{user()}/chassidus-asr-{lane}")
    return out.strip()


def collect(run, lane, version=None):
    d = os.path.join(OUT, run)
    os.makedirs(d, exist_ok=True)
    ref = f"{user()}/chassidus-asr-{lane}" + (f"/{version}" if version else "")
    code, out = kg("kernels", "output", ref, "-p", d, "-o", "-q")
    files = sorted(os.listdir(d))
    rows = 0
    for f in files:
        if f.endswith(".jsonl"):
            with open(os.path.join(d, f), encoding="utf-8") as fh:
                rows += sum(1 for _ in fh)
    summ = {}
    sp = os.path.join(d, "out", f"{run}.summary.json")
    for cand in (sp, os.path.join(d, f"{run}.summary.json")):
        if os.path.exists(cand):
            with open(cand, encoding="utf-8") as f:
                s = json.load(f)
            summ = {"elapsed_s": s.get("elapsed_s"), "done": s.get("done"), "left": s.get("left")}
    print("collected", run, files, rows, summ, out.strip()[-300:])
    log_run({"event": "collect", "run": run, "lane": lane, "code": code, "files": files, **summ})


def wait(run, lane, poll=120):
    t0 = time.time()
    while True:
        s = status(lane)
        low = s.lower()
        print(f"[{int(time.time() - t0)}s] {s[-200:]}", flush=True)
        if any(k in low for k in ("complete", "error", "cancel")):
            break
        time.sleep(poll)
    collect(run, lane)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["dataset", "push", "status", "wait", "collect"])
    ap.add_argument("--run")
    ap.add_argument("--lane", choices=["gpu", "cpu"], default="gpu")
    ap.add_argument("--hours", type=float, default=1.0)
    ap.add_argument("-m", "--message", default="update")
    ap.add_argument("--version", type=int)
    ap.add_argument("--set", action="append", default=[], help="extra CONFIG key=json")
    a = ap.parse_args()
    extra = {}
    for kv in a.set:
        k, v = kv.split("=", 1)
        extra[k] = json.loads(v)
    if a.cmd == "dataset":
        dataset(a.message)
    elif a.cmd == "push":
        push(a.run, a.lane, a.hours, extra)
    elif a.cmd == "status":
        print(status(a.lane))
    elif a.cmd == "wait":
        wait(a.run, a.lane)
    else:
        collect(a.run, a.lane, a.version)


if __name__ == "__main__":
    main()
