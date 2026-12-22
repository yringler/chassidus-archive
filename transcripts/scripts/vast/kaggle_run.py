"""Start, follow and stop a bulk run whose controller lives in a Kaggle CPU notebook (docs/run-from-cloud.md).

    python transcripts/scripts/vast/kaggle_run.py check              # does the notebook have what it needs? rents nothing
    python transcripts/scripts/vast/kaggle_run.py start  --run r1    # everything but HM; --run hm: HM (needs its languages)
    python transcripts/scripts/vast/kaggle_run.py status             # how it is doing (public, needs no token)
    python transcripts/scripts/vast/kaggle_run.py resume --run r1    # after a session ended before the work did
    python transcripts/scripts/vast/kaggle_run.py stop   --run r1
    python transcripts/scripts/vast/kaggle_run.py cleanup --run r1   # after the end
    python transcripts/scripts/vast/kaggle_run.py log                # what the notebook printed

Needs only the Kaggle token (KAGGLE_API_TOKEN, or ~/kaggle.env) and the internet. The notebook gets its credentials from the
Kaggle secret TRANSCRIPTS_RUN, which the owner made; this script never sees them. The notebook (private, internet on, no
accelerator) carries the controller's code and, at `start`, the queue: recording ids and public audio links.
"""
import argparse
import base64
import datetime as dt
import gzip
import io
import json
import lzma
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(SCRIPTS, "..", ".."))
sys.path[:0] = [HERE, SCRIPTS]
SLUG = "transcripts-controller"
STATUS = "https://chassidus.torahlearningtools.com/transcripts/_public/status.json"
CODE = ["transcripts/scripts/backup.py", "transcripts/scripts/store.py", "transcripts/scripts/raw_reader.py", "unified/scripts/shards.py",
        *("transcripts/scripts/vast/" + f for f in ("api.py", "plan.py", "r2temp.py", "records.py", "run.py", "worker.py", "agent.py",
                                                    "controller.py"))]
LIMIT = 1_000_000        # Kaggle refuses larger notebooks
HM = "media.heichalapp.com"


def pack_code():
    """The controller's files as a zip with fixed dates, base85."""
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_LZMA) as z:
        for f in CODE:
            with open(os.path.join(ROOT, f), "rb") as h:
                z.writestr(zipfile.ZipInfo(f, (2026, 1, 1, 0, 0, 0)), h.read().replace(b"\r\n", b"\n"), zipfile.ZIP_LZMA)
    return base64.b85encode(b.getvalue()).decode()


CELL = '''\
import base64, io, lzma, gzip, os, sys, zipfile
ARGS = {args}
CODE = "{code}"
QUEUE = "{queue}"
os.makedirs("/tmp/run", exist_ok=True)
zipfile.ZipFile(io.BytesIO(base64.b85decode(CODE))).extractall("/tmp/run")
if QUEUE:
    with open("/tmp/run/queue.jsonl.gz", "wb") as f:
        f.write(gzip.compress(lzma.decompress(base64.b85decode(QUEUE)), 6, mtime=0))
    ARGS += ["--queue", "/tmp/run/queue.jsonl.gz"]
sys.path.insert(0, "/tmp/run/transcripts/scripts/vast")
import controller
code = controller.main([*ARGS, "--work", "/tmp/run/work"])
if code:
    raise SystemExit("ended with an error, see the line above")
'''


def notebook(args, queue=b""):
    """The notebook's text. `queue`: JSON lines."""
    q = base64.b85encode(lzma.compress(queue, preset=9)).decode() if queue else ""
    md = ("# Transcripts: the controller\n\nMade by `transcripts/scripts/vast/kaggle_run.py`; do not edit. It needs the secret "
          "`TRANSCRIPTS_RUN` (Add-ons, Secrets) and internet on. It rents nothing in `check` mode.")
    cell = CELL.replace("{args}", json.dumps(args)).replace("{code}", pack_code()).replace("{queue}", q)
    nb = {"cells": [{"cell_type": "markdown", "metadata": {}, "source": md},
                    {"cell_type": "code", "metadata": {"_kg_hide-input": True}, "execution_count": None, "outputs": [], "source": cell}],
          "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
                       "language_info": {"name": "python"}}, "nbformat": 4, "nbformat_minor": 4}
    return json.dumps(nb, ensure_ascii=False)


def status():
    """The public status, or None when no run has written one."""
    q = urllib.request.Request(f"{STATUS}?t={int(time.time())}", headers={"User-Agent": "transcripts-status/1.0"})
    try:
        with urllib.request.urlopen(q, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def age(s):
    t = dt.datetime.strptime(s["updated"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc).timestamp()
    return time.time() - t


def alive(s):
    return bool(s) and s["phase"] == "running" and age(s) < 600


def show(s):
    if not s:
        print("No run has reported yet.")
        return
    h, m, i = s["hours"], s["money"], s["instances"]
    print(f"Run {s['run']}: {s['phase']}  (reported {age(s) / 60:.0f} minutes ago, {s['updated']})")
    if s["phase"] == "running" and age(s) >= 600:
        print("  NO WORD FOR A WHILE: the notebook has probably ended. The rented computers finish what they were given and end by "
              "themselves. Use `resume`.")
    print(f"  Audio      {h['done']:,.0f} of {h['total']:,.0f} hours ({h['percent']}%), {h['left']:,.0f} left, "
          f"now {s['audio_hours_per_hour']:,} hours an hour")
    print(f"  Files      {s['transcripts']['done']:,} of {s['transcripts']['of']:,}; {s['transcripts']['set_aside']} set aside")
    print(f"  Money      ${m['spent']:.2f} spent, ${m['credit_left']:.2f} left (never under ${m['never_below']:.2f}); "
          f"the live computers can cost at most ${m['live_instances_at_worst']:.2f} more")
    print(f"  Computers  {i['live']} ({', '.join(i['gpus']) or 'none'}), {i['working']} working, {i['ended']} ended")
    print(f"  Finish     {s['estimated_finish'] or '-'} (estimate); this session ends {s['controller']['session_ends']}, "
          f"the credentials {s['controller']['credentials_end']}")
    if s["last_error"]:
        print(f"  Last error {s['last_error']}")


def kaggle():
    """(the client, the user's name). The token comes from the environment or ~/kaggle.env and is never shown."""
    import kg
    kg.load_token()
    from kaggle.api.kaggle_api_extended import KaggleApi
    k = KaggleApi()
    k.authenticate()
    return k, k.config_values["username"]


def state(k, user):
    """The notebook's last session: queued, running, complete, error, cancel..., or None when there is no notebook."""
    try:
        r = k.kernels_status(f"{user}/{SLUG}")
        return re.sub(r".*\.", "", str(getattr(r, "status", r))).lower()
    except Exception as e:  # noqa: BLE001
        if "404" in str(e) or "403" in str(e) or "not found" in str(e).lower():
            return None
        raise


def push(args, queue=b"", hours=12.0):
    text = notebook(args, queue)
    if len(text.encode()) > LIMIT:
        sys.exit(f"The notebook would be {len(text.encode()):,} bytes; Kaggle takes {LIMIT:,}. Split the queue into two runs.")
    k, user = kaggle()
    with tempfile.TemporaryDirectory() as d:
        with open(os.path.join(d, "controller.ipynb"), "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        meta = {"id": f"{user}/{SLUG}", "title": SLUG, "code_file": "controller.ipynb", "language": "python", "kernel_type": "notebook",
                "is_private": True, "enable_gpu": False, "enable_tpu": False, "enable_internet": True, "dataset_sources": [],
                "competition_sources": [], "kernel_sources": [], "model_sources": []}
        with open(os.path.join(d, "kernel-metadata.json"), "w", encoding="utf-8") as f:
            json.dump(meta, f)
        r = k.kernels_push(d, timeout=str(int(min(hours, 12) * 3600)))
    err = getattr(r, "error", None)
    if err:
        sys.exit(f"Kaggle refused the notebook: {err}")
    print(f"Pushed version {getattr(r, 'version_number', '?')}: https://www.kaggle.com/code/{user}/{SLUG}")


def queue_for(run):
    """The queue of a named run, from the committed data: JSON lines."""
    import bulk_queue as Q
    rows = Q.rows()
    hm = [r for r in rows if Q.host(r["url"]) == HM]
    if run == "hm":
        rows = hm
        dark = sum(r["dur"] or 0 for r in rows if len(r["models"]) > 1) / max(1, sum(r["dur"] or 0 for r in rows))
        if dark > 0.15:
            sys.exit(f"{100 * dark:.0f}% of HM's hours have no language yet and would be transcribed twice. Build the language run into "
                     "transcripts/data/lang/ first (docs/runbook.md).")
    elif run == "r1":
        rows = [r for r in rows if Q.host(r["url"]) != HM]
    else:
        sys.exit("--run r1 (everything but HM) or --run hm; for any other run give --queue FILE")
    rows = Q.sort_queue(rows)
    print(f"Queue: {len(rows):,} recordings, {sum(r['dur'] or 0 for r in rows) / 3600:,.0f} hours")
    return lines(rows)


def lines(rows):
    return "".join(json.dumps({k: r[k] for k in ("qid", "url", "ext", "dur", "bytes", "models")}, ensure_ascii=False) + "\n"
                   for r in rows).encode()


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=("check", "start", "resume", "status", "stop", "cleanup", "log"))
    ap.add_argument("--run", default="r1")
    ap.add_argument("--queue", help="start: a queue of your own (JSON lines, .gz or not)")
    ap.add_argument("--boxes", type=int, default=6)
    ap.add_argument("--keep", type=float, default=1.0)
    ap.add_argument("--spend", type=float, help="most the run may spend; it never goes under --keep in any case")
    ap.add_argument("--hours", type=float, default=11.4, help="the session's length")
    ap.add_argument("--stock", type=float, help=argparse.SUPPRESS)
    ap.add_argument("--wait", action="store_true", help="wait for the notebook to end and show what it printed")
    a = ap.parse_args(argv)
    if a.cmd == "status":
        return show(status())
    if a.cmd == "log":
        k, user = kaggle()
        print("notebook:", state(k, user))
        return log(k, user)
    s = status()
    if a.cmd in ("start", "resume") and alive(s):
        show(s)
        sys.exit("A controller is already running. Nothing was started.")
    how = ["--run", a.run, "--boxes", str(a.boxes), "--keep", str(a.keep), "--hours", str(a.hours)]
    how += ["--spend", str(a.spend)] if a.spend else []
    how += ["--stock", str(a.stock)] if a.stock else []
    if a.cmd == "start":
        if a.queue:
            with open(a.queue, "rb") as f:
                q = f.read()
            q = gzip.decompress(q) if q[:2] == b"\x1f\x8b" else q
        else:
            q = queue_for(a.run)
        push(["run", *how], q, a.hours + 0.5)
    elif a.cmd == "resume":
        push(["run", *how], hours=a.hours + 0.5)
    elif a.cmd == "stop":
        push(["stop", "--run", a.run, "--keep", str(a.keep)], hours=1)
        print("In a few minutes `status` should say: stopped on request, 0 computers.")
    else:
        push([a.cmd, "--run", a.run], hours=1)
    if a.wait:
        k, user = kaggle()
        t = time.time()
        while time.time() - t < 3600:
            time.sleep(15)
            x = state(k, user)
            if x and not re.search("run|queue|new", x):
                break
        print("notebook:", x)
        log(k, user)


def log(k, user):
    with tempfile.TemporaryDirectory() as d:
        try:
            k.kernels_output(f"{user}/{SLUG}", path=d, force=True, quiet=True)
        except Exception as e:  # noqa: BLE001
            return print("No output yet.", type(e).__name__)
        for f in sorted(os.listdir(d)):
            if f.endswith(".log"):
                with open(os.path.join(d, f), encoding="utf-8") as h:
                    text = h.read()
                try:
                    text = "".join(x["data"] for x in json.loads(text) if x.get("stream_name") == "stdout")
                except (ValueError, KeyError):
                    pass
                print(text[-6000:])


if __name__ == "__main__":
    main()
