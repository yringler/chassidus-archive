"""Rent GPUs on Vast.ai, transcribe a queue on them, bring the text home, destroy them.

    python -P transcripts/scripts/vast/run.py balance
    python -P transcripts/scripts/vast/run.py offers [--gpu "RTX 4070S"] [--xrt 200]
    python -P transcripts/scripts/vast/run.py go --run NAME --cap 5 --gpu "RTX 3060" --minutes 60 \\
           --queue q.jsonl --plan plan.json [--offer ID] [--bid PRICE]
    python -P transcripts/scripts/vast/run.py ls            # what is running, by the API
    python -P transcripts/scripts/vast/run.py down [ID ...]  # destroy everything, or these
    python -P transcripts/scripts/vast/run.py ledger

State lives outside the repository, in VAST_HOME (default ~/vast-transcripts): ledger.jsonl, runs/<run>/
(plan, queue, out/*.jsonl, *.meta.json, timing.json, worker.log), ssh/ (a key pair made only for this).
Docs: transcripts/docs/vast.md.
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import api  # noqa: E402
import plan as P  # noqa: E402
import records as R  # noqa: E402

HOME = os.environ.get("VAST_HOME") or os.path.join(os.path.expanduser("~"), "vast-transcripts")
KEY = os.path.join(HOME, "ssh", "id_ed25519")
LEDGER = os.path.join(HOME, "ledger.jsonl")
IMAGE = "vastai/base-image:stock-ubuntu24.04-py312-2026-12-18"   # has sshd and Python; CUDA comes with pip
PIP = ("faster-whisper==1.2.1 ctranslate2==4.9.4 nvidia-cublas-cu12==12.9.3.13 nvidia-cudnn-cu12==9.29.0.40 av==19.1.0 "
       "onnxruntime==1.32.0 numpy==2.5.5")
NO_HF = {"CN", "RU", "IR"}   # Hugging Face or our audio hosts are blocked or slow there
HOST_RATE = {"media.heichalapp.com": 2.0, "us-east-1.linodeobjects.com": 3.0, "otzerhachassidus.com": 1.0,
             "chassidus.torahlearningtools.com": 10.0, "anchor.fm": 1.5, "audio.zichronos.app": 1.5}


sys.path.insert(0, HERE)
from worker import DEFAULT_CFG as DEFAULTS  # noqa: E402


def say(*a):
    print(time.strftime("%H:%M:%S", time.gmtime()), *a, flush=True)


# ---------- ledger ----------

def read_jsonl(path):
    if not os.path.exists(path):
        return []
    out = []
    with open(path, encoding="utf-8") as f:
        for x in f:
            try:
                out.append(json.loads(x))
            except ValueError:   # a line cut by a crash: the row is simply done again
                pass
    return out


def note(event):
    os.makedirs(HOME, exist_ok=True)
    with open(LEDGER, "a", encoding="utf-8") as f:
        f.write(json.dumps(event) + "\n")


def budget(cap):
    ev = read_jsonl(LEDGER)
    start = next((e["balance"] for e in ev if e.get("event") == "start"), None)
    if start is None:
        start = api.balance()
        note({"event": "start", "balance": start, "at": time.time()})
    return P.Budget(cap, start, P.ledger_state([e for e in ev if e.get("event") in ("open", "close")]))


# ---------- ssh ----------

def ensure_key():
    if not os.path.exists(KEY):
        os.makedirs(os.path.dirname(KEY), exist_ok=True)
        subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", "batch", "-f", KEY], check=True)
    return open(KEY + ".pub", encoding="utf-8").read().strip()


def ssh_opts():
    return ["-F", "none", "-i", KEY, "-o", "IdentitiesOnly=yes", "-o", "BatchMode=yes", "-o", "ForwardAgent=no",
            "-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=12", "-o", "ServerAliveInterval=15",
            "-o", "ServerAliveCountMax=4", "-o", "LogLevel=ERROR",
            "-o", "UserKnownHostsFile=" + os.path.join(HOME, "ssh", "known_hosts").replace("\\", "/")]


class Box:
    def __init__(self, iid):
        self.iid, self.addr = iid, None

    def addresses(self, i):
        out = []
        p = ((i.get("ports") or {}).get("22/tcp") or [{}])[0].get("HostPort")
        if i.get("public_ipaddr") and p:
            out.append((i["public_ipaddr"].strip(), int(p)))
        if i.get("ssh_host") and i.get("ssh_port"):
            out.append((i["ssh_host"], int(i["ssh_port"])))
        return out

    def ssh(self, cmd, timeout=60, addr=None, inp=None):
        h, p = addr or self.addr
        return subprocess.run(["ssh", *ssh_opts(), "-p", str(p), f"root@{h}", cmd], capture_output=True,
                              timeout=timeout, input=inp)

    def put(self, local, remote):
        """Copy a file by piping it through ssh (no scp quoting rules, one connection)."""
        r = self.ssh(f"mkdir -p $(dirname {remote}) && cat > {remote}", timeout=300, inp=open(local, "rb").read())
        if r.returncode:
            raise RuntimeError("put failed: " + r.stderr.decode("utf-8", "replace")[-300:])

    def pull(self, remote, local):
        """Append what the remote file has beyond our copy. Returns bytes received."""
        have = os.path.getsize(local) if os.path.exists(local) else 0
        r = self.ssh(f"[ -f {remote} ] && tail -c +{have + 1} {remote}", timeout=300)
        if r.returncode or not r.stdout:
            return 0
        os.makedirs(os.path.dirname(local), exist_ok=True)
        with open(local, "ab") as f:
            f.write(r.stdout)
        return len(r.stdout)

    def text(self, cmd, timeout=60):
        r = self.ssh(cmd, timeout=timeout)
        return r.stdout.decode("utf-8", "replace") if r.returncode == 0 else ""


# ---------- one rental ----------

def setup_script(models, pinned=False):
    """`pinned`: exactly the revisions in worker.REVISIONS, else each repository's newest."""
    sys.path.insert(0, HERE)
    import worker
    repos = {m: [worker.MODELS[m][0], worker.REVISIONS[m] if pinned else None] for m in models}
    return f"""
export PYTHONDONTWRITEBYTECODE=1 HF_HUB_DISABLE_TELEMETRY=1 HF_HUB_DISABLE_PROGRESS_BARS=1
mkdir -p /w/models && cd /w && date +%s > t_onstart
if [ ! -f READY ]; then
nohup bash -c 'export PATH=/usr/bin:$PATH; (python3 -m venv /w/venv || (apt-get install -y -q python3-venv && python3 -m venv /w/venv)) > setup.log 2>&1; . /w/venv/bin/activate; pip install -q uv && uv pip install -q --no-cache {PIP} >> setup.log 2>&1; date +%s > t_pip
python3 - >> setup.log 2>&1 <<PY
import json, os
from concurrent.futures import ThreadPoolExecutor
from huggingface_hub import snapshot_download
repos = json.loads("{json.dumps(repos).replace('"', chr(92) + '"')}")
def get(kv):
    p = snapshot_download(kv[1][0], revision=kv[1][1]); os.symlink(p, "/w/models/" + kv[0])
    return kv[0], [kv[1][0], os.path.basename(p)]
with ThreadPoolExecutor(3) as ex:
    json.dump(dict(ex.map(get, repos.items())), open("/w/models/revisions.json", "w"))
open("/w/READY", "w").write("ok")
PY
date +%s > t_models' >/dev/null 2>&1 &
fi
"""


def start_watchdog(iid, until):
    """A process of its own on this PC that destroys the instance at `until`, whatever happens to us. On Windows
    it is started through WMI: a plain child, even a detached one, dies with the caller's job object (tested
    2026-12-22). Raises when it did not start, and Rental then destroys the instance."""
    args = [sys.executable, "-P", os.path.abspath(__file__), "watchdog", str(iid), str(int(until))]
    if os.name != "nt":
        subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         start_new_session=True)
        return
    exe = os.path.join(os.path.dirname(sys.executable), "pythonw.exe")
    if os.path.exists(exe):
        args[0] = exe
    line = subprocess.list2cmdline(args).replace("'", "''")
    r = subprocess.run(["powershell", "-NoProfile", "-Command", "$r = Invoke-CimMethod -ClassName Win32_Process "
                        f"-MethodName Create -Arguments @{{CommandLine='{line}'}}; exit $r.ReturnValue"],
                       capture_output=True, timeout=60)
    if r.returncode:
        raise RuntimeError("the watchdog did not start: " + r.stderr.decode("utf-8", "replace")[-300:])


def watchdog(iid, until):
    while time.time() < until:
        time.sleep(min(30, max(1, until - time.time())))
        try:
            if iid not in [i["id"] for i in api.instances()]:
                return
        except Exception:  # noqa: BLE001
            pass
    gone = P.destroy_until_gone(api, iid, tries=1000)
    note({"event": "watchdog", "id": iid, "gone": gone, "at": time.time()})


def pick(gpu, disk, minutes, bid=None, rule=None):
    """Usable offers, best first: by measured dollars per 1,000 audio hours when every GPU asked for is measured,
    else by price. `bid`: interruptible offers, at the machine's present minimum plus `bid` (0.1 = 10%)."""
    gpu = list(P.SPEED) if gpu in (None, ["any"]) else gpu
    os_ = api.offers(gpu=gpu, num_gpus={"eq": 1}, disk_gb=disk, kind="bid" if bid is not None else "on-demand")
    os_ = [o for o in os_ if (o.get("geolocation") or "")[-2:] not in NO_HF and
           P.usable(o, min_hours=max(3, minutes / 60 + 1), min_disk=disk, **(rule or {}))]
    if bid is not None:
        os_ = [dict(o, dph_base=round(o["min_bid"] * (1 + bid), 4)) for o in os_ if o.get("min_bid")]

    def key(o):
        v = P.value(o, disk)
        slow = 0.03 if o["inet_down"] < 600 else 0
        return v + slow if v is not None else 99 + P.hourly(o, disk) + 10 * float(o.get("inet_down_cost") or 0) + slow
    return sorted(os_, key=key)


def go(a):
    rdir = os.path.join(HOME, "runs", a.run)
    os.makedirs(os.path.join(rdir, "out"), exist_ok=True)
    pl = json.load(open(a.plan, encoding="utf-8"))
    rows = read_jsonl(a.queue)
    if pl["mode"] == "bulk":
        rows = P.pending(rows, R.done(HOME, rows, R.settings_id({**DEFAULTS, **pl["configs"][0]})))
        if not rows:
            say("nothing left to do")
            return
    models = sorted({m for r in rows for m in r["models"]})
    down_gb = sum(r.get("bytes") or 30e6 for r in rows) / 1e9 + 2.0 + 1.7 * len(models)
    disk = a.disk or int(min(40, 14 + 1.7 * len(models) + (down_gb if pl["mode"] == "bench" else 3)))
    b = budget(a.cap)
    offers = [o for o in api.offers(num_gpus={"eq": 1}, disk_gb=disk) if o["id"] == a.offer] if a.offer else \
        pick((a.gpu or "any").split(","), disk, a.minutes, a.bid, {"min_vram_mb": a.vram, "min_cores": a.cores})
    bad = {e.get("machine") for e in read_jsonl(LEDGER) if e.get("event") == "badhost"}
    offers = [o for o in offers if o["machine_id"] not in bad]
    if not offers:
        sys.exit("no usable offer")
    offer = offers[0]
    limit_s = a.minutes * 60
    worst = P.worst_case(offer, disk, a.minutes / 60, down_gb)
    b.check(worst, api.balance())
    hourly = P.hourly(offer, disk)
    say(f"offer {offer['id']} {offer['gpu_name']} {offer.get('geolocation')} ${hourly:.3f}/h, down "
        f"${offer.get('inet_down_cost') or 0:.4f}/GB {offer.get('inet_down'):.0f} Mb/s, {offer.get('cpu_cores_effective')} "
        f"cores {offer.get('cpu_name')}, rel {offer.get('reliability2'):.4f}; worst case ${worst:.3f}, left ${b.left():.3f}")
    if a.dry:
        return
    pub = ensure_key()
    until = time.time() + limit_s
    pl.setdefault("host_rate", HOST_RATE)
    pl["deadline_epoch"] = int(until - 240)
    json.dump(pl, open(os.path.join(rdir, "plan.json"), "w", encoding="utf-8"), indent=1)
    with open(os.path.join(rdir, "queue.jsonl"), "w", encoding="utf-8", newline="\n") as f:
        f.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in rows)
    body = {"client_id": "me", "image": a.image, "env": {}, "disk": disk, "label": "job",
            "onstart": P.onstart(limit_s - 300 if a.test_limit else limit_s, setup_script(models)), "runtype": "ssh_direc ssh_proxy",
            "python_utf8": True, "lang_utf8": True, "cancel_unavail": True, "force": False}
    if a.bid is not None:
        body["price"] = offer["dph_base"]
    tm = {"offer": {k: offer.get(k) for k in ("id", "machine_id", "gpu_name", "gpu_ram", "dph_base", "dph_total",
          "storage_cost", "inet_down_cost", "inet_up_cost", "inet_down", "cpu_name", "cpu_cores_effective", "cpu_ghz",
          "geolocation", "reliability2", "min_bid", "pcie_bw", "driver_version", "cuda_max_good", "disk_bw")},
          "hourly": hourly, "disk": disk, "bid": offer["dph_base"] if a.bid is not None else None, "created": time.time()}
    opened = {}

    def on_open(iid):
        start_watchdog(iid, until + 60)
        opened.update(event="open", id=iid, run=a.run, gpu=offer["gpu_name"], machine=offer["machine_id"],
                      hourly=round(hourly, 5), down_cost=offer.get("inet_down_cost") or 0,
                      up_cost=offer.get("inet_up_cost") or 0, worst=round(worst, 4), t_open=time.time())
        note(opened)
        say("instance", iid)

    def on_close(iid, gone):
        t = time.time()
        got = tm.get("down_bytes", 0) / 1e9
        note({"event": "close", "id": iid, "t_close": t, "gone": gone, "down_gb": round(got, 2),
              "cost": P.instance_cost(opened, t, got, 0.05) if opened else 0.0})
        say("destroyed" if gone else "NOT CONFIRMED DESTROYED", iid)

    ok = False
    try:
        with P.Rental(api, offer, body, on_open, on_close) as iid:
            ok = drive(iid, rdir, pl, tm, pub, until, a)
    finally:
        json.dump(tm, open(os.path.join(rdir, "timing.json"), "w"), indent=1)
        if not ok:
            say("run did not finish")
    return ok


def drive(iid, rdir, pl, tm, pub, until, a):
    box, attached = Box(iid), False
    give_up = time.time() + a.boot_minutes * 60
    while True:
        i = next((x for x in api.instances() if x["id"] == iid), None)
        if i is None:
            say("the instance is gone")
            return False
        st = i.get("actual_status")
        if st == "running" and "running" not in tm:
            tm["running"] = time.time()
            say(f"running after {tm['running'] - tm['created']:.0f}s")
        if not attached:
            try:
                api.attach_key(iid, pub)
                attached = True
            except api.ApiError as e:
                say("attach:", str(e)[:120])
        if attached and st == "running":
            for addr in box.addresses(i):
                try:
                    if box.ssh("true", timeout=25, addr=addr).returncode == 0:
                        box.addr = addr
                        break
                except subprocess.TimeoutExpired:
                    pass
        if box.addr:
            break
        if time.time() > give_up:
            say("no ssh in time:", st, (i.get("status_msg") or "")[:200])
            note({"event": "badhost", "machine": tm["offer"]["machine_id"], "id": iid, "why": f"boot {st}"})
            return False
        time.sleep(6)
    tm["ssh"] = time.time()
    say(f"ssh after {tm['ssh'] - tm['created']:.0f}s; self-destroy timer: {box.text('cat /root/limit.log').strip()}")
    for f, r in ((os.path.join(HERE, "worker.py"), "/w/worker.py"), (os.path.join(rdir, "plan.json"), "/w/plan.json"),
                 (os.path.join(rdir, "queue.jsonl"), "/w/queue/q.jsonl")):
        box.put(f, r)
    t_set, kb0 = time.time(), None
    while "ok" not in box.text("cat /w/READY 2>/dev/null"):
        # a slow line shows early: under 8 MB/s over the first 75 s of downloads, leave the host
        kb = int(box.text("du -sk /w /root/.cache 2>/dev/null | awk '{s+=$1} END {print s}'").strip() or 0)
        kb0 = kb if kb0 is None else kb0
        el = time.time() - t_set
        slow = 75 < el < 200 and (kb - kb0) / 1024 / el < 8
        if slow or time.time() > t_set + a.setup_minutes * 60:
            say("slow line" if slow else "set-up too slow", f"{(kb - kb0) / 1024 / el:.1f} MB/s")
            say(box.text("tail -c 1500 /w/setup.log"))
            note({"event": "badhost", "machine": tm["offer"]["machine_id"], "id": iid, "why": "set-up slow or failed"})
            return False
        time.sleep(4)
    tm["ready"] = time.time()
    tm["marks"] = box.text("cd /w; paste t_onstart t_pip t_models; du -sL models | cut -f1").split()
    say(f"ready after {tm['ready'] - tm['created']:.0f}s", tm["marks"])
    env = (". /w/venv/bin/activate && export LD_LIBRARY_PATH=$(python3 -c \"import nvidia.cublas.lib as a, nvidia.cudnn.lib as b; "
           "print(list(a.__path__)[0] + ':' + list(b.__path__)[0])\")")
    box.ssh(f"cd /w && {env} && (setsid nohup python3 -u worker.py > worker.log 2>&1 < /dev/null &)", timeout=40)
    names = [c["name"] for c in pl["configs"]]
    shown, fails, done, said, lg, ver, lost = 0, 0, False, 0.0, "", {}, False
    tm["work"] = time.time()
    urls = {r["qid"]: r["url"] for r in read_jsonl(os.path.join(rdir, "queue.jsonl"))}
    try:
        while True:
            time.sleep(a.poll)
            try:
                for n in names:
                    box.pull(f"/w/out/{n}.jsonl", os.path.join(rdir, "out", f"{n}.{iid}.jsonl"))
                lg = box.text("cat /w/worker.log")
                done = "ok" in box.text("cat /w/DONE 2>/dev/null")
                alive = box.text("pgrep -f '[w]orker.py' || true").strip()
                if box.ssh("true", timeout=30).returncode:
                    raise OSError("ssh does not answer")
                ver = ver or json.loads(box.text("cat /w/out/versions.json") or "{}")
                if ver:
                    keep(rdir, pl, iid, urls, ver)
                fails = 0
            except (subprocess.TimeoutExpired, OSError) as e:
                fails += 1
                say("poll failed", repr(e)[:100])
                i = next((x for x in api.instances() if x["id"] == iid), None)
                if i is None or i.get("intended_status") == "stopped" or i.get("actual_status") in ("exited", "offline"):
                    say("the host stopped this instance" + (" (outbid)" if a.bid is not None else ""))
                    note({"event": "interrupted", "id": iid, "after_s": round(time.time() - tm["work"]), "bid": tm["bid"]})
                    lost = True
                    return False
                if fails > 10 or time.time() > until:
                    return False
                continue
            if lg[shown:].strip():
                print(lg[shown:].rstrip(), flush=True)
                shown = len(lg)
            if done or (not alive and lg) or time.time() > until - 120:
                break
            if pl["mode"] == "bulk":
                got = [r for n in names for r in read_jsonl(os.path.join(rdir, "out", f"{n}.{iid}.jsonl")) if "err" not in r]
                heard, wall = sum(r["dur"] for r in got), time.time() - tm["work"]
                if time.time() - said > 120:
                    said = time.time()
                    say(f"{len(got)} transcripts, {heard / 3600:.1f} audio h, {heard / wall:.0f}x, "
                        f"${tm['hourly'] * 1000 * wall / max(heard, 1):.2f} per 1,000 h")
                if P.too_dear(tm["hourly"], heard, wall, a.max_1000h):
                    say("this host is too slow for its price: leaving it")
                    note({"event": "badhost", "machine": tm["offer"]["machine_id"], "id": iid, "why": f"{heard / wall:.0f}x"})
                    break
    finally:   # also on Ctrl-C or a bug here: the finished work comes home before the instance goes
        home = False if lost else bring_home(box, rdir, pl, iid, urls, until, tm)
        say("all finished work is on this PC and checked" if home else "NOT ALL WORK CONFIRMED HOME")
    done = "ok" in box.text("cat /w/DONE 2>/dev/null")   # it may have finished between two looks
    lg = box.text("cat /w/worker.log") or lg
    print(lg[shown:].rstrip(), flush=True)
    with open(os.path.join(rdir, f"worker.{iid}.log"), "w", encoding="utf-8") as f:
        f.write(lg)
    tm["finished"] = time.time()
    if a.test_limit:   # prove that the instance destroys itself with nobody's help
        say("waiting for the self-destroy timer")
        while time.time() < until + 50:
            time.sleep(5)
            if iid not in [i["id"] for i in api.instances()]:
                tm["self_destroyed_after_s"] = round(time.time() - tm["created"], 1)
                say(f"self-destroyed after {tm['self_destroyed_after_s']}s (limit {a.minutes * 60:.0f}s)")
                break
        else:
            say("SELF-DESTROY DID NOT WORK")
    return done and home


def sha256(path):
    if not os.path.exists(path):
        return ""
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def keep(rdir, pl, iid, urls, ver):
    """One file per recording from the lines that are here so far (bulk runs), each read back. Returns how many rows
    the instance has answered. A lost instance costs only what came after the last look."""
    n = 0
    for c in pl["configs"]:
        for row in read_jsonl(os.path.join(rdir, "out", f"{c['name']}.{iid}.jsonl")):
            n += 1
            if "err" not in row and pl["mode"] == "bulk":
                p = R.path(HOME, row["qid"], row["model"], R.settings_id({**DEFAULTS, **c}))
                if not os.path.exists(p):
                    R.check(R.save(HOME, R.record(row, {**DEFAULTS, **c}, ver, urls)))
    return n


def bring_home(box, rdir, pl, iid, urls, until, tm):
    """Fetch what is still missing, compare checksums with the instance's own files, write one file per
    recording (bulk runs) and read each back. Retries until shortly before the hard limit."""
    names = [c["name"] for c in pl["configs"]]
    while True:
        try:
            ok = True
            ver = json.loads(box.text("cat /w/out/versions.json") or "{}")
            for c in pl["configs"]:
                n, loc = c["name"], os.path.join(rdir, "out", f"{c['name']}.{iid}.jsonl")
                box.pull(f"/w/out/{n}.jsonl", loc)
                there = box.text(f"[ -f /w/out/{n}.jsonl ] && sha256sum /w/out/{n}.jsonl | cut -c1-64").strip()
                here = sha256(loc)
                if there != here:
                    ok = False
                    if there and here and os.path.getsize(loc) >= int(box.text(f"stat -c %s /w/out/{n}.jsonl") or 0):
                        os.replace(loc, loc + ".bad")   # our copy is damaged: fetch it whole again
                    continue
                m = box.text(f"cat /w/out/{n}.meta.json 2>/dev/null")
                if m:
                    meta = json.loads(m)
                    got = sum(h["bytes"] for h in (meta.get("fetch") or {}).get("hosts", {}).values())
                    tm["down_bytes"] = got + 6.4e9     # packages and models
                    with open(os.path.join(rdir, "out", f"{n}.{iid}.meta.json"), "w", encoding="utf-8") as f:
                        json.dump(meta, f, indent=0)
            if ok:
                keep(rdir, pl, iid, urls, ver)
                return True
        except (subprocess.TimeoutExpired, OSError, ValueError, KeyError) as e:
            say("bringing results home:", repr(e)[:160])
        if time.time() > until - 15 or box.ssh("true", timeout=30).returncode == 255 and \
                box.iid not in [i["id"] for i in api.instances()]:
            return False
        time.sleep(5)


def down(ids=()):
    for i in api.instances():
        if ids and i["id"] not in ids:
            continue
        say("destroying", i["id"], i.get("gpu_name"), P.destroy_until_gone(api, i["id"]))
        note({"event": "close", "id": i["id"], "t_close": time.time(), "gone": True, "note": "by hand",
              "cost": round((i.get("dph_total") or 0) * (time.time() - (i.get("start_date") or time.time())) / 3600 + 0.02, 4)})
    say("instances left:", [i["id"] for i in api.instances()])


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    for c in ("balance", "ls", "ledger"):
        sub.add_parser(c)
    sub.add_parser("down").add_argument("ids", type=int, nargs="*")
    o = sub.add_parser("offers")
    o.add_argument("--gpu")
    o.add_argument("--xrt", type=float)
    o.add_argument("--disk", type=int, default=25)
    w = sub.add_parser("watchdog")
    w.add_argument("iid", type=int)
    w.add_argument("until", type=int)
    g = sub.add_parser("go")
    g.add_argument("--run", required=True)
    g.add_argument("--cap", type=float, required=True, help="total dollars this ledger may ever reach")
    g.add_argument("--gpu")
    g.add_argument("--offer", type=int)
    g.add_argument("--bid", type=float, help="interruptible, at the minimum bid plus this share (0.1 = 10%%)")
    g.add_argument("--max-1000h", type=float, help="leave a host that costs more than this per 1,000 audio hours")
    g.add_argument("--minutes", type=float, default=30, help="hard life limit of the instance")
    g.add_argument("--boot-minutes", type=float, default=7)
    g.add_argument("--setup-minutes", type=float, default=6)
    g.add_argument("--vram", type=int, default=9000, help="least GPU memory, MB")
    g.add_argument("--cores", type=float, default=5, help="least CPU cores")
    g.add_argument("--queue", required=True)
    g.add_argument("--plan", required=True)
    g.add_argument("--disk", type=int)
    g.add_argument("--image", default=IMAGE)
    g.add_argument("--poll", type=int, default=15)
    g.add_argument("--dry", action="store_true")
    g.add_argument("--test-limit", action="store_true", help="leave the instance to destroy itself, and check that it does")
    a = ap.parse_args()
    if a.cmd == "balance":
        print(f"${api.balance():.4f}")
    elif a.cmd == "ls":
        for i in api.instances():
            print(i["id"], i.get("gpu_name"), i.get("actual_status"), f"${i.get('dph_total') or 0:.3f}/h")
        print("total", len(api.instances()))
    elif a.cmd == "down":
        down(a.ids)
    elif a.cmd == "ledger":
        for r in P.ledger_state([e for e in read_jsonl(LEDGER) if e.get("event") in ("open", "close")]):
            print(json.dumps(r))
        print(f"balance ${api.balance():.4f}")
    elif a.cmd == "watchdog":
        watchdog(a.iid, a.until)
    elif a.cmd == "offers":
        for x in pick(a.gpu.split(",") if a.gpu else None, a.disk, 60):
            print(x["id"], x["gpu_name"], f"${P.hourly(x, a.disk):.3f}/h", f"${x.get('inet_down_cost') or 0:.4f}/GB",
                  f"{x['inet_down']:.0f}Mb/s", f"{x['cpu_cores_effective']:.0f}c", x.get("cpu_name"), x.get("geolocation"),
                  f"${P.per_1000h(x, a.xrt, a.disk):.2f}/1000h" if a.xrt else f"${P.value(x, a.disk) or 0:.2f}/1000h")
    else:
        sys.exit(0 if go(a) else 1)


if __name__ == "__main__":
    main()
