"""Runs ON a rented GPU instance, beside worker.py: fetches work, sends results, ends the instance when it is not needed.

Nobody logs in to the instance and it holds no credential of ours. Its start script fetches one file, boot.json, whose URLs are
all it can do: read its own work pieces, write its own numbered result files. The URLs reach one folder made for this
instance alone (r2temp.py), nothing else in the bucket.

  boot.json   {"pieces": [GET URL, ...], "parts": [PUT URL, ...], "hb": PUT URL, "setup": bash, "plan": {...}, "files": {...},
               "limit_epoch": s, "starve_s": s, "linger_s": s}
  piece k     gzipped JSON {"rows": [queue rows], "end": bool}: `end` = no more work will come
  part k      gzipped JSON lines: a header {"part": k, "versions": {...}}, then worker rows as they were written. Counted as sent
              when R2 answers with the MD5 of what was sent
  hb          every 30 s {"t", "stage", "done", "audio_s", "work_s", "parts", "pieces", "queued", "err", "gpu"}

The controller destroys the instance once it has published what was sent. When no controller is there, the instance ends itself
after `starve_s` with no new work and no result: it finishes, sends everything, waits `linger_s` more, and destroys itself (with the
key Vast puts in every container for that). As long as something could not be sent it stays, until its hard limit, which a
separate timer keeps that the start script set first.
Python's standard library only.
"""
import gzip
import hashlib
import json
import os
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

BASE = "/w"
EVERY = 60       # seconds between result files
T0 = time.time()


def log(*a):
    print(f"[agent {time.time() - T0:7.1f}s]", *a, flush=True)


def http(method, url, data=None, timeout=60):
    """(status, body, ETag). Network trouble is status 0."""
    q = urllib.request.Request(url, data=data, method=method, headers={"User-Agent": "agent/1.0"})
    try:
        with urllib.request.urlopen(q, timeout=timeout) as r:
            return r.status, r.read(), (r.headers.get("ETag") or "").strip('"')
    except urllib.error.HTTPError as e:
        return e.code, b"", ""
    except Exception:  # noqa: BLE001
        return 0, b"", ""


def put(url, data, tries=6, sleep=time.sleep):
    """True when the store confirms the very bytes."""
    md5 = hashlib.md5(data).hexdigest()
    for k in range(tries):
        st, _, tag = http("PUT", url, data)
        if st == 200 and tag == md5:
            return True
        sleep(min(30, 2 ** k))
    return False


class Tail:
    """New whole lines of a growing file since the last take."""
    def __init__(self, path):
        self.path, self.at = path, 0

    def new(self, limit=40_000_000):
        """(lines, bytes they take): `at` moves only once they are sent."""
        try:
            with open(self.path, "rb") as f:
                f.seek(self.at)
                b = f.read(limit)
        except OSError:
            return [], 0
        cut = b.rfind(b"\n") + 1
        return [x for x in b[:cut].split(b"\n") if x.strip()], cut


class Agent:
    def __init__(self, boot, base=BASE, sleep=time.sleep, clock=time.time):
        self.b, self.base, self.sleep, self.clock = boot, base, sleep, clock
        self.stage, self.err = "setup", ""
        self.done = self.pieces = self.parts = self.queued = 0
        self.audio_s, self.work_t0, self.last_row = 0.0, None, None
        self.end = False
        self.tails = [Tail(os.path.join(base, "out", n)) for n in ("bulk.jsonl", "fails.jsonl")]
        self.last_sent = 0.0
        self.worker = None
        self.last_piece = clock()
        self.memory = os.path.join(base, "agent.json")
        try:        # the host restarted the container: go on, do not send part 0 again
            with open(self.memory, encoding="utf-8") as f:
                m = json.load(f)
            for k in ("parts", "pieces", "done", "audio_s", "queued"):
                setattr(self, k, m[k])
            for t, at in zip(self.tails, m["at"]):
                t.at = at
            self.end = os.path.exists(os.path.join(base, "queue", "END"))
        except (OSError, ValueError, KeyError):
            pass

    def remember(self):
        d = {"parts": self.parts, "pieces": self.pieces, "done": self.done, "audio_s": self.audio_s, "queued": self.queued,
             "at": [t.at for t in self.tails]}
        with open(self.memory + ".tmp", "w", encoding="utf-8") as f:
            json.dump(d, f)
        os.replace(self.memory + ".tmp", self.memory)

    # -- what is told
    def heartbeat(self):
        now = self.clock()
        d = {"t": round(now), "stage": self.stage, "done": self.done, "audio_s": round(self.audio_s), "parts": self.parts,
             "work_s": round((self.last_row or now) - self.work_t0) if self.work_t0 else 0,
             "pieces": self.pieces, "queued": self.queued, "err": self.err[-600:], "gpu": self.b.get("gpu", "")}
        return http("PUT", self.b["hb"], json.dumps(d).encode())[0] == 200

    # -- work in
    def poll_pieces(self):
        while self.pieces < len(self.b["pieces"]) and not self.end:
            st, body, _ = http("GET", self.b["pieces"][self.pieces])
            if st != 200:
                return
            try:
                p = json.loads(gzip.decompress(body))
            except (OSError, ValueError):
                return
            q = os.path.join(self.base, "queue")
            os.makedirs(q, exist_ok=True)
            if p.get("rows"):
                f = os.path.join(q, f"{self.pieces:05d}.jsonl")
                with open(f + ".tmp", "w", encoding="utf-8") as h:
                    h.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in p["rows"])
                os.replace(f + ".tmp", f)
                self.queued += sum(len(r["models"]) for r in p["rows"])
            self.pieces += 1
            self.remember()
            self.last_piece = self.clock()
            if p.get("end"):
                self.end = True
                open(os.path.join(q, "END"), "w").close()

    # -- results out
    def versions(self):
        try:
            with open(os.path.join(self.base, "out", "versions.json"), encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError):
            return {}

    def send(self, force=False):
        """Upload what is new as the next part. True when nothing is left unsent."""
        got = [t.new() for t in self.tails]
        lines = [x for ls, _ in got for x in ls]
        if not lines:
            return True
        if not force and self.clock() - self.last_sent < EVERY:
            return False
        if self.parts >= len(self.b["parts"]):
            self.err = "no part URLs left"
            return False
        head = json.dumps({"part": self.parts, "versions": self.versions()}, ensure_ascii=False).encode()
        if not put(self.b["parts"][self.parts], gzip.compress(b"\n".join([head, *lines]) + b"\n", 6), sleep=self.sleep):
            self.err = "a result file could not be sent"
            return False
        for t, (_, n) in zip(self.tails, got):
            t.at += n
        self.parts += 1
        self.last_sent = self.clock()
        for x in lines:
            try:
                r = json.loads(x)
            except ValueError:
                continue
            self.done += 1
            self.audio_s += r.get("dur") or 0
            self.last_row = self.clock()
        self.remember()
        return True

    # -- the whole life
    def setup(self):
        for name, text in self.b["files"].items():
            with open(os.path.join(self.base, os.path.basename(name)), "w", encoding="utf-8") as f:
                f.write(text)
        subprocess.Popen(["bash", "-c", self.b["setup"]], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def ready(self):
        try:
            with open(os.path.join(self.base, "setup.log"), encoding="utf-8", errors="replace") as f:
                self.err = f.read()[-400:]
        except OSError:
            pass
        return os.path.exists(os.path.join(self.base, "READY"))

    def start_worker(self):
        with open(os.path.join(self.base, "plan.json"), "w", encoding="utf-8") as f:
            json.dump(self.b["plan"], f)
        cmd = (". /w/venv/bin/activate && export LD_LIBRARY_PATH=$(python3 -c \"import nvidia.cublas.lib as a, nvidia.cudnn.lib "
               "as b; print(list(a.__path__)[0] + ':' + list(b.__path__)[0])\") && exec python3 -u worker.py >> worker.log 2>&1")
        self.worker = subprocess.Popen(["bash", "-c", cmd], cwd=self.base)
        self.work_t0 = self.work_t0 or self.clock()
        self.stage, self.err = "working", ""

    def worker_tail(self):
        try:
            with open(os.path.join(self.base, "worker.log"), encoding="utf-8", errors="replace") as f:
                return f.read()[-500:]
        except OSError:
            return ""

    def run(self):
        """Returns why it ended; the caller then destroys the instance."""
        restarts, last_hb, sent_all = 0, 0.0, None
        while True:
            now = self.clock()
            if now - last_hb > 30:
                self.heartbeat()
                last_hb = now
            if now > self.b["limit_epoch"] - 180:
                self.stage = "at its time limit"
                self.send(force=True)
                self.heartbeat()
                return "limit"
            if self.stage == "setup":
                self.poll_pieces()
                if self.ready():
                    self.start_worker()
                self.sleep(3)
                continue
            self.poll_pieces()
            over = self.worker.poll() is not None
            clear = self.send(force=over)
            if over and not os.path.exists(os.path.join(self.base, "DONE")) and self.stage == "working":
                self.err = self.worker_tail()
                restarts += 1
                if restarts > 2:
                    self.stage = "worker failed"
                    self.heartbeat()
                else:
                    log("worker stopped, starting it again")
                    self.start_worker()
                    self.sleep(5)
                    continue
            quiet = now - max(self.last_piece, self.last_row or 0, self.work_t0 or 0)
            if self.stage == "working" and not self.end and quiet > self.b["starve_s"]:
                log("no results and no new work for a while: ending")
                self.end = True
                os.makedirs(os.path.join(self.base, "queue"), exist_ok=True)
                open(os.path.join(self.base, "queue", "END"), "w").close()
            if self.stage == "working" and self.end and not over and quiet > self.b["starve_s"] * 2:
                self.err = "the worker hung: " + self.worker_tail()
                self.stage = "worker failed"                # what it has not done goes back to the controller
                self.worker.kill()
                self.heartbeat()
            if over and clear:
                if self.stage == "working":
                    self.stage = "finished"
                if sent_all is None:
                    sent_all = now
                    self.heartbeat()
                if now - sent_all > self.b["linger_s"]:
                    return "everything sent, controller silent"
            self.sleep(5)


def destroy_self():
    env = dict(os.environ)
    try:
        with open("/proc/1/environ") as f:
            env.update(x.split("=", 1) for x in f.read().split("\0") if "=" in x)
    except OSError:
        pass
    q = urllib.request.Request(f"https://console.vast.ai/api/v0/instances/{env.get('CONTAINER_ID')}/", method="DELETE", data=b"{}",
                               headers={"Authorization": "Bearer " + env.get("CONTAINER_API_KEY", ""),
                                        "Content-Type": "application/json", "User-Agent": "agent/1.0"})
    while True:
        try:
            with urllib.request.urlopen(q, timeout=30) as r:
                log("destroy", r.status)
        except Exception as e:  # noqa: BLE001
            log("destroy", repr(e)[:100])
        time.sleep(20)


def main():
    with open(sys.argv[1], encoding="utf-8") as f:
        boot = json.load(f)
    a = Agent(boot)
    a.setup()
    log("ended:", a.run())
    destroy_self()


if __name__ == "__main__":
    main()
