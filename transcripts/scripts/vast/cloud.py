"""The bulk run from a Claude Code cloud session: one command to start it and to go on with it (docs/run-from-cloud.md).

    python3 transcripts/scripts/vast/cloud.py status            # how it is doing; needs no credentials
    python3 transcripts/scripts/vast/cloud.py check             # can this session run it? rents nothing
    python3 transcripts/scripts/vast/cloud.py go                # start it, or go on with it, for 95 minutes
    python3 transcripts/scripts/vast/cloud.py stop              # end it now; `go --again` later goes on
    python3 transcripts/scripts/vast/cloud.py cleanup           # after the end

`go` works from a fresh clone: it installs boto3 beside itself, makes the queue from the repository's data, runs the check, and
controls the run until its time is over or the run is. Run it in the background and run it again when it ends, or whenever the
session wakes up: a session that sleeps or loses its machine costs nothing but time (controller.py). --run r1 is everything but
HM, --run hm is HM, --run yk is R' Yoel Kahn's chazaras (yoelchazara), --run new is all that has no transcript yet (--langs he,en
leaves Yiddish out). What it says also goes to ~/transcripts-run.log.
"""
import argparse
import datetime as dt
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.expanduser("~")
LIBS = os.path.join(HOME, ".transcripts-libs")
LOG = os.path.join(HOME, "transcripts-run.log")
STATUS = "https://chassidus.torahlearningtools.com/transcripts/_public/status.json"
BOTO = "boto3==1.44.12"


class Tee:
    """What is printed, also into the log."""
    def __init__(self, a, b):
        self.a, self.b = a, b

    def write(self, s):
        self.a.write(s)
        self.b.write(s)

    def flush(self):
        self.a.flush()
        self.b.flush()


def boto():
    """boto3, installed into a folder of its own when it is missing (Ubuntu's Python refuses a plain pip install)."""
    sys.path.insert(0, LIBS)
    try:
        import boto3  # noqa: F401
        return
    except ImportError:
        pass
    print("installing boto3", flush=True)
    r = subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "--target", LIBS, BOTO], capture_output=True, text=True)
    if r.returncode:
        r = subprocess.run(["uv", "pip", "install", "--quiet", "--target", LIBS, BOTO], capture_output=True, text=True)
    if r.returncode:
        sys.exit("boto3 could not be installed. The environment needs `Allow package managers` checked under Network access.")
    import importlib
    importlib.invalidate_caches()


def read_status():
    """The public status, or None when no run has written one."""
    q = urllib.request.Request(f"{STATUS}?t={int(time.time())}", headers={"User-Agent": "transcripts-status/1.0"})
    try:
        with urllib.request.urlopen(q, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404 and not e.headers.get("x-deny-reason"):
            return None
        sys.exit(f"The status cannot be read (HTTP {e.code}). Is chassidus.torahlearningtools.com under Allowed domains?")
    except OSError:
        sys.exit("The status cannot be read. Is chassidus.torahlearningtools.com under Allowed domains?")


def age(s):
    t = dt.datetime.strptime(s["updated"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc).timestamp()
    return time.time() - t


def show(s):
    if not s:
        return print("No run has reported yet.")
    h, m, i, quiet = s["hours"], s["money"], s["instances"], age(s) / 60
    print(f"Run {s['run']}: {s['phase']}  (reported {quiet:.0f} minutes ago, {s['updated']})")
    if s["phase"] == "running" and quiet >= 10:
        print("  No controller is awake. The rented computers go on with the work they have (up to 6 hours), send it, and end by "
              "themselves. Run `go`.")
    elif s["phase"].startswith(("paused", "interrupted")):
        print("  Run `go` to go on.")
    print(f"  Audio      {h['done']:,.0f} of {h['total']:,.0f} hours ({h['percent']}%), {h['left']:,.0f} left, "
          f"now {s['audio_hours_per_hour']:,} hours an hour")
    print(f"  Files      {s['transcripts']['done']:,} of {s['transcripts']['of']:,}; {s['transcripts']['set_aside']} set aside")
    print(f"  Money      ${m['spent']:.2f} spent, ${m['credit_left']:.2f} left (never under ${m['never_below']:.2f}); "
          f"the live computers can cost at most ${m['live_instances_at_worst']:.2f} more")
    print(f"  Computers  {i['live']} ({', '.join(i['gpus']) or 'none'}), {i['working']} working, {i['ended']} ended")
    print(f"  Finish     {s['estimated_finish'] or '-'} (estimate); the credentials end {s['controller']['credentials_end']}")
    if s["last_error"]:
        print(f"  Last error {s['last_error']}")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=("status", "check", "go", "stop", "cleanup"))
    ap.add_argument("--run", default="r1", help="r1: everything but HM (the default); hm: HM; yk: yoelchazara; new: all without a transcript; enhe: English classes by the Hebrew model")
    ap.add_argument("--langs", default="he,yi,en", help="go --run new, the first time: the languages wanted")
    ap.add_argument("--minutes", type=float, default=95, help="go: how long this session controls the run")
    ap.add_argument("--boxes", type=int, default=6, help="computers at once, never over 6")
    ap.add_argument("--keep", type=float, default=1.0, help="dollars of credit that must be left")
    ap.add_argument("--spend", type=float, help="most the run may spend in all")
    ap.add_argument("--stock", type=float, help="hours of work ahead of each computer (6)")
    ap.add_argument("--again", action="store_true", help="go: also when the run was stopped")
    ap.add_argument("--queue", help="go: a queue file of your own instead of a named run")
    a = ap.parse_args(argv)
    if a.cmd == "status":
        show(read_status())
        return 0
    if sys.version_info < (3, 11):
        sys.exit("This needs Python 3.11 or newer.")
    boto()
    sys.path.insert(0, HERE)
    import controller
    log = open(LOG, "a", encoding="utf-8")
    sys.stdout = Tee(sys.stdout, log)
    print(f"--- {time.strftime('%Y-%m-%d %H:%M:%S', time.gmtime())} UTC: {a.cmd} {a.run}", flush=True)
    code = controller.main(["check", "--run", a.run]) if a.cmd in ("check", "go") else 0
    if a.cmd == "check" or code:
        return code
    how = ["--run", a.run, "--boxes", str(a.boxes), "--keep", str(a.keep)]
    how += ["--spend", str(a.spend)] if a.spend else []
    how += ["--stock", str(a.stock)] if a.stock else []
    if a.cmd != "go":
        return controller.main([a.cmd, *how])
    queue = a.queue
    if not queue:
        import bulk_queue
        queue = os.path.join(HOME, f"queue-{a.run}.jsonl.gz")
        old = sys.argv
        sys.argv = ["bulk_queue.py", "named", queue, "--run", a.run, "--langs", a.langs]
        try:
            bulk_queue.main()
        finally:
            sys.argv = old
    code = controller.main(["run", *([] if a.again else ["--goon"]), "--queue", queue, "--hours", str(a.minutes / 60), *how])
    print("This session's part is over. Look at `status`; while it does not say finished or stopped, run `go` again.", flush=True)
    return code


if __name__ == "__main__":
    sys.exit(main())
