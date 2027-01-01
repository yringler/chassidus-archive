"""Full transcripts of a short queue on Kaggle's free GPUs: what a resync brings in (../docs/kaggle-full.md).

    python -P transcripts/scripts/kaggle_full.py quota
    python -P transcripts/scripts/kaggle_full.py push QUEUE.jsonl --run NAME     # starts it, and returns
    python -P transcripts/scripts/kaggle_full.py status
    python -P transcripts/scripts/kaggle_full.py collect QUEUE.jsonl --run NAME --home DIR
    then store.py pack --raw DIR ..., store.py upload ... --confirm

The program that transcribes is the one the paid runs use (vast/worker.py), with the same models, revisions and settings, so the
files are of the same kind and can be compared with the others. The session gets the queue (ids and public addresses) and
nothing else: no key of ours is on Kaggle. A large backlog goes to rented GPUs instead (../docs/run-from-cloud.md).

The Kaggle login: ~/kaggle.env or $KAGGLE_ENV_FILE as in kg.py; without that file, the cloud environment's own Kaggle
connection, which adds the login to each request. The CLI then only needs something in the login's form.
"""
import argparse
import base64
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "vast"), HERE]     # vast/run.py, not the run.py beside this file
import records as R          # noqa: E402
import worker as W           # noqa: E402
import run as V              # noqa: E402  (the package versions)

SLUG = "chassidus-full-transcripts"
CFG = {"name": "bulk", "procs": 1, "prep": 2, "repair": True, "align": True}      # controller.CFG; 2 decoders: Kaggle has 4 CPUs for 2 GPUs
FULL = {**W.DEFAULT_CFG, **CFG}
RATE = {"media.heichalapp.com": 1.0, "us-east-1.linodeobjects.com": 2.0, "otzerhachassidus.com": 0.5,
        "chassidus.torahlearningtools.com": 10.0, "anchor.fm": 1.0, "audio.zichronos.app": 1.0}
SPEED = 40                   # audio hours an hour and GPU, on the safe side (docs/bakeoff.md: 46-50 without word times)
LARGE = 4                    # a -large model takes about this many times as long (an estimate until measured: docs/second-pass.md)
LONGEST_H = 11

KERNEL = '''"""Written by transcripts/scripts/kaggle_full.py."""
import base64, json, os, subprocess, sys, time
GIVEN = json.loads(base64.b64decode("@@GIVEN@@"))
B = "/kaggle/temp/w"; OUT = "/kaggle/working/out"; T0 = time.time()
os.makedirs(B + "/models", exist_ok=True); os.makedirs(OUT, exist_ok=True)
def sh(c):
    print("+", c[:200], flush=True); subprocess.run(c, shell=True, check=True)
sh("pip install -q uv && uv venv -q --python 3.12 " + B + "/venv && uv pip install -q --python " + B + "/venv/bin/python huggingface_hub " + GIVEN["pip"])
PY = B + "/venv/bin/python"
open(B + "/get.py", "w").write("""
import json, os, sys
from huggingface_hub import snapshot_download
out = {}
for m, (repo, rev) in json.load(open(sys.argv[1] + "/repos.json")).items():
    p = snapshot_download(repo, revision=rev); os.symlink(p, sys.argv[1] + "/models/" + m); out[m] = [repo, os.path.basename(p)]
json.dump(out, open(sys.argv[1] + "/models/revisions.json", "w"))
""")
json.dump(GIVEN["repos"], open(B + "/repos.json", "w"))
sh(PY + " " + B + "/get.py " + B)
gpus = subprocess.run("nvidia-smi --query-gpu=index --format=csv,noheader", shell=True, capture_output=True, text=True).stdout.split()
print("gpus", gpus, flush=True)
if not gpus: sys.exit("no GPU in this session")
share = {g: [] for g in gpus}; load = dict.fromkeys(gpus, 0)
for r in sorted(GIVEN["queue"], key=lambda r: -(r["dur"] or 0) * len(r["models"])):
    g = min(gpus, key=lambda g: load[g]); share[g].append(r); load[g] += (r["dur"] or 0) * len(r["models"])
import glob
LIBS = ":".join(glob.glob(B + "/venv/lib/python3*/site-packages/nvidia/*/lib"))      # CTranslate2 looks for cuBLAS and cuDNN by name
ps = []
for g in gpus:
    if not share[g]: continue
    d = B + "/gpu" + g; os.makedirs(d + "/queue"); os.symlink(B + "/models", d + "/models")
    os.makedirs(OUT + "/" + g); os.symlink(OUT + "/" + g, d + "/out")
    open(d + "/worker.py", "w").write(GIVEN["worker"])
    open(d + "/queue/q.jsonl", "w").write("".join(json.dumps(r) + "\\n" for r in share[g]))
    plan = {**GIVEN["plan"], "deadline_epoch": T0 + GIVEN["seconds"], "host_rate": {h: v / len(gpus) for h, v in GIVEN["plan"]["host_rate"].items()}}
    json.dump(plan, open(d + "/plan.json", "w"))
    ps.append(subprocess.Popen([PY, d + "/worker.py", "--dir", d], env={**os.environ, "CUDA_VISIBLE_DEVICES": g, "LD_LIBRARY_PATH": LIBS + ":" + os.environ.get("LD_LIBRARY_PATH", "")}))
codes = [p.wait() for p in ps]
print("workers ended", codes, round(time.time() - T0), "s", flush=True)
json.dump({"run": GIVEN["run"], "codes": codes, "wall_s": round(time.time() - T0)}, open(OUT + "/run.json", "w"))
sys.exit(max(codes))
'''


def login():
    p = Path(os.environ.get("KAGGLE_ENV_FILE", Path.home() / "kaggle.env"))
    env = dict(os.environ)
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            k, eq, v = line.strip().partition("=")
            if eq and not k.startswith("#"):
                env[k.strip()] = v.strip()
    elif not env.get("KAGGLE_API_TOKEN"):
        env.update(KAGGLE_USERNAME=env.get("KAGGLE_USERNAME") or "me", KAGGLE_KEY=env.get("KAGGLE_KEY") or "0" * 32)
    return env


def kaggle(*args, env=None, tries=3):
    for n in range(tries):
        p = subprocess.run([sys.executable, "-c", "from kaggle.cli import main; main()", *args], env=env or login(), capture_output=True, text=True)
        if p.returncode == 0 or n + 1 == tries:
            return p.returncode, "\n".join(x for x in (p.stdout + p.stderr).splitlines() if "outdated" not in x).strip()
        time.sleep(10)


def me():
    """The account's name, from its own list of kernels."""
    code, out = kaggle("kernels", "list", "--mine", "--page-size", "1", "--csv")
    m = re.search(r"^([\w-]+)/", out, re.M)
    if code or not m:
        raise SystemExit("Kaggle does not answer as this account: " + out[-300:])
    return m[1]


def rows_of(path):
    with open(path, encoding="utf-8") as f:
        return [json.loads(x) for x in f if x.strip()]


def need(rows):
    """Hours of a session with two GPUs, as the quota counts them."""
    return sum((r["dur"] or 3600) * sum(LARGE if m.endswith("-large") else 1 for m in r["models"]) for r in rows) / 3600 / SPEED / 2 + 0.2


def config(rows):
    """The settings of a run. 16 chunks at a time with a -large model do not fit in a T4's memory."""
    return {**CFG, "batch": 6} if any(m.endswith("-large") for r in rows for m in r["models"]) else CFG


def kernel(rows, run, hours):
    models = sorted({m for r in rows for m in r["models"]})
    with open(os.path.join(HERE, "vast", "worker.py"), encoding="utf-8") as f:
        code = f.read()
    given = {"run": run, "queue": rows, "worker": code, "pip": V.PIP, "seconds": int(hours * 3600),
             "repos": {m: [W.MODELS[m][0], W.REVISIONS[m]] for m in models},
             "plan": {"mode": "bulk", "fetch_threads": 3, "ahead": 6, "configs": [config(rows)], "host_rate": RATE}}
    return KERNEL.replace("@@GIVEN@@", base64.b64encode(json.dumps(given).encode()).decode())


def running(user):
    code, out = kaggle("kernels", "status", f"{user}/{SLUG}", tries=1)
    return not code and any(x in out.lower() for x in ("running", "queued")), out


def push(a):
    rows = rows_of(a.queue)
    if not rows:
        print("the queue is empty: nothing to do")
        return
    hours = need(rows)
    if hours > LONGEST_H:
        raise SystemExit(f"about {hours:.0f} hours of a session: split the queue, or use rented GPUs (docs/run-from-cloud.md)")
    user = me()
    busy, out = running(user)
    if busy:
        raise SystemExit("a session of this kernel is still going: " + out)
    d = os.path.join(a.work, "kernel")
    os.makedirs(d, exist_ok=True)
    limit = max(1.0, min(LONGEST_H, 2 * hours))
    with open(os.path.join(d, "run.py"), "w", encoding="utf-8", newline="\n") as f:
        f.write(kernel(rows, a.run, limit))
    with open(os.path.join(d, "kernel-metadata.json"), "w", encoding="utf-8") as f:
        json.dump({"id": f"{user}/{SLUG}", "title": SLUG, "code_file": "run.py", "language": "python", "kernel_type": "script",
                   "is_private": True, "enable_gpu": True, "enable_tpu": False, "enable_internet": True, "dataset_sources": [],
                   "competition_sources": [], "kernel_sources": [], "model_sources": []}, f)
    code, out = kaggle("kernels", "push", "-p", d, "-t", str(int(limit * 3600) + 1200), "--accelerator", "NvidiaTeslaT4", tries=1)
    print(out[-400:])
    if code or "error" in out.lower():
        raise SystemExit("not started")
    print(f"{len(rows)} recordings, about {hours:.1f} hours of quota")


def collect(a):
    """The session's rows as files in the runner's format under --home. Ends with an error when something of the queue is missing."""
    user, rows = me(), rows_of(a.queue)
    busy, out = running(user)
    if busy:
        raise SystemExit("not finished: " + out)
    d = os.path.join(a.work, "output", a.run)
    os.makedirs(d, exist_ok=True)
    code, out = kaggle("kernels", "output", f"{user}/{SLUG}", "-p", d, "-o", "-q")
    here = os.path.join(d, "out")
    said = json.load(open(os.path.join(here, "run.json"), encoding="utf-8")) if os.path.exists(os.path.join(here, "run.json")) else {}
    if said.get("run") != a.run:
        raise SystemExit(f"Kaggle's last session is {said.get('run') or 'one that did not finish'}, not {a.run}. Its log is in {d}")
    urls, wrong = {r["qid"]: r["url"] for r in rows}, []
    want, got, audio = {(r["qid"], m) for r in rows for m in r["models"]}, set(), 0
    for g in sorted(os.listdir(here)):
        f = os.path.join(here, g, "bulk.jsonl")
        if not os.path.exists(f):
            continue
        with open(os.path.join(here, g, "versions.json"), encoding="utf-8") as h:
            versions = json.load(h)
        for r in rows_of(f):
            if "err" in r:
                wrong.append(f"{r['qid']}: {r['err'][:150]}")
            elif (r["qid"], r["model"]) in want:
                R.check(R.save(a.home, R.record(r, {**FULL, **config(rows)}, versions, urls)))
                got.add((r["qid"], r["model"]))
                audio += r["dur"]
    print(f"{len(got)} of {len(want)} transcripts, {audio / 3600:.1f} hours of audio in {said['wall_s'] / 3600:.2f} hours")
    for x in wrong:
        print("  failed", x)
    if want - got:
        raise SystemExit("missing: " + " ".join(sorted(f"{q}/{m}" for q, m in want - got)))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["quota", "push", "status", "collect"])
    ap.add_argument("queue", nargs="?")
    ap.add_argument("--run")
    ap.add_argument("--home", help="collect: where the transcripts go, outside the repository")
    ap.add_argument("--work", default=os.path.join(os.path.expanduser("~"), ".kaggle-full"))
    a = ap.parse_args()
    if a.cmd == "quota":
        return print(kaggle("quota")[1])
    if a.cmd == "status":
        return print(running(me())[1])
    if not a.queue or not a.run or (a.cmd == "collect" and not a.home):
        ap.error("QUEUE and --run NAME, and for collect --home DIR")
    (push if a.cmd == "push" else collect)(a)


if __name__ == "__main__":
    main()
