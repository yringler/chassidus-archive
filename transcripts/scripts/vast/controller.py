"""The bulk run's controller: rents GPUs, hands out work, checks and publishes transcripts, ends every instance.

    python controller.py check   --run r1        # can this machine run it? rents nothing
    python controller.py run     --run r1 --queue queue.jsonl.gz [--hours 1.6] [--boxes 6] [--keep 1.0] [--spend 40]
    python controller.py run     --run r1 --goon     # a later session: goes on, unless the run is finished or was stopped

cloud.py is the one command that does all of it in a Claude Code cloud session (docs/run-from-cloud.md).
    python controller.py stop    --run r1        # end the run now, orderly; `run` later goes on from there
    python controller.py cleanup --run r1        # after the end: delete the run's scratch folder

It can be killed or put to sleep at any moment and started again anywhere (a cloud session, a PC) with the same command:
everything it knows is in R2. Meanwhile the rented instances work on, for up to STOCK_H hours, send their results to R2, and end
by themselves when they have nothing left. It speaks HTTPS only and honours HTTPS_PROXY. It needs one bundle of credentials
(bundle.py) from a file (--bundle) or the environment (TRANSCRIPTS_RUN). What it prints lands in a chat or a log: no
credential, address, link or id is ever printed, not in an error either.

In R2, under the public bucket's transcripts/:

  <src>/<id>/<model>-....json.gz     the transcripts (store.py). **A recording is done when its file is here and its size and
                                     checksums were read back**, and in no other way
  _public/status.json                how the run is doing, for anyone (no hosts, addresses, ids or keys)
  _public/files/<run>/<n>.jsonl.gz   the manifest rows of what was published; `store.py adopt` turns them into data/files/
  _run/<unguessable>/lease.json      who controls: an owner and an expiry, renewed every minute, taken by compare-and-swap
                    /control.json    {"want": "stop"}
                    /used.json       the instance folders ever used (a folder's credential is for one instance, once)
                    /queue-<run>.jsonl.gz
                    /state-<run>.json  the ledger and every instance; each write names the version it replaces
                    /in/<slot>/      one folder per rented instance: boot.json, work pieces, result parts, heartbeat

Order of safety: the instance's part file reaches R2 -> it is checked like anything from a stranger -> each transcript is packed
and added under a free key (never overwritten) -> size and checksums are read back -> only then the row counts as done -> only
when nothing an instance has sent is left to publish is it destroyed. A row that did not make it goes back into the queue.
"""
import argparse
import base64
import collections
import concurrent.futures as cf
import datetime as dt
import gzip
import hashlib
import http.client
import json
import os
import re
import signal
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import api  # noqa: E402
import backup as B  # noqa: E402
import plan as P  # noqa: E402
import r2temp  # noqa: E402
import raw_reader  # noqa: E402
import records as R  # noqa: E402
import run as V  # noqa: E402
import store as S  # noqa: E402
import worker as W  # noqa: E402

CFG = {**W.DEFAULT_CFG, "name": "bulk", "procs": 1, "prep": 4, "repair": True, "align": True,
       "take": int(os.environ.get("TRANSCRIPTS_TAKE") or 0)}      # 2: recordings whose audio was replaced (records.settings_id)
SID = R.settings_id(CFG)
HOST_LIMIT = {"media.heichalapp.com": 1.0, "us-east-1.linodeobjects.com": 2.0, "otzerhachassidus.com": 0.5,
              "chassidus.torahlearningtools.com": 10.0, "anchor.fm": 1.0, "audio.zichronos.app": 1.0}  # all instances together
MAX_BOXES = 6            # never more, whatever is asked
LEASE_S = 300            # a dead controller's lease runs out after this
MAX_LIFE_S = 11 * 3600   # an instance's own hard limit
MIN_LIFE_S = 40 * 60     # renting for less is not worth the start-up
BOOT_S = 900             # from renting to the first sign of work
SILENT_S = 720           # without a heartbeat an instance is given up
STUCK_S = 1800           # with work and without any result likewise
STOCK_H = 6.0            # hours of work kept ahead of every instance, so it works on while no controller is awake
PIECES, PARTS = 90, 900  # addresses an instance is given
TRIES = 3                # times a row may fail before it is set aside
DISK = 40
ROWS = 150               # manifest rows in one public list file, at least
PUB = "transcripts/_public/"
PUBLIC_HOST = "chassidus.torahlearningtools.com"


def tell(e):
    """An unforeseen error without its message's addresses and without the traceback's text: the type, a cleaned message and
    the places in our own files."""
    at, tb = [], e.__traceback__
    while tb:
        at.append(f"{os.path.basename(tb.tb_frame.f_code.co_filename)}:{tb.tb_lineno}")
        tb = tb.tb_next
    print("ERROR:", type(e).__name__, clean(e), "at", " > ".join(at[-6:]), flush=True)


class Stop(Exception):
    """This controller must not go on: another one holds the run, or nothing can be done."""


def utc(t):
    return dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def clean(text):
    """An error for the public status: no addresses, links, ids, paths or long tokens."""
    t = re.sub(r"https?://\S+", "<link>", str(text))
    t = re.sub(r"\b\d{1,3}(\.\d{1,3}){3}(:\d+)?\b", "<address>", t)
    t = re.sub(r"\S+@\S+", "<...>", t)
    t = re.sub(r"[A-Za-z0-9+/_=-]{24,}", "<...>", t)
    t = re.sub(r"(?<![\w>])(/[\w.-]+){2,}", "<path>", t)
    t = re.sub(r"\b\d{6,}\b", "<id>", t)
    return " ".join(t.split())[:200]


# ---------------------------------------------------------------- R2

class Cloud(B.R2):
    """backup.py's R2 (add without overwriting, read back), with the bundle's narrow credentials, and small JSON objects."""
    def __init__(self, bundle):  # not calling super: it would look for a credentials file
        import boto3
        from botocore.config import Config
        from botocore.exceptions import BotoCoreError, ClientError
        self.BotoCoreError, self.ClientError, self.bundle, self.boto3 = BotoCoreError, ClientError, bundle, boto3
        self.conf = Config(retries={"max_attempts": 8, "mode": "standard"}, connect_timeout=30, read_timeout=120,
                           max_pool_connections=16, request_checksum_calculation="when_required", signature_version="s3v4",
                           response_checksum_validation="when_required")
        self.s3 = self.client("control")

    def client(self, kind, slot=None):
        return self.boto3.client("s3", endpoint_url=self.bundle["endpoint"], region_name="auto", config=self.conf,
                                 **r2temp.credential(self.bundle, kind, slot))

    def get(self, key):
        """(bytes, etag) or (None, None)."""
        r = self.call("get_object", Key=key)
        return (None, None) if r is None else (r["Body"].read(), r["ETag"])

    def put(self, key, data, match=None, fresh=False, cache="no-store, no-transform"):
        """Write and return the ETag. With `match` only over that version, with `fresh` only where nothing is; B.Exists
        otherwise. (A lost answer to a write that did succeed looks like a conflict: then what is there is compared.)"""
        kw = {"IfMatch": match} if match else {"IfNoneMatch": "*"} if fresh else {}
        kind = "application/gzip" if key.endswith(".gz") else "application/json"
        try:
            return self.call("put_object", Key=key, Body=data, ContentType=kind, CacheControl=cache, **kw)["ETag"]
        except B.Exists:
            there, tag = self.get(key)
            if there == data:
                return tag
            raise

    def names(self, prefix):
        out, kw = {}, {}
        while True:
            r = self.call("list_objects_v2", Prefix=prefix, **kw)
            out.update({o["Key"]: o["Size"] for o in r.get("Contents", [])})
            if not r.get("IsTruncated"):
                return out
            kw = {"ContinuationToken": r["NextContinuationToken"]}

    def urls(self, slot, folder, seconds):
        """The presigned addresses of one instance, signed with that instance's own credential and no other."""
        c = self.client("slot", slot)

        def u(what, name):
            return c.generate_presigned_url(what, Params={"Bucket": B.BUCKET, "Key": folder + name}, ExpiresIn=seconds)
        return {"boot": u("get_object", "boot.json"), "hb": u("put_object", "hb.json"),
                "pieces": [u("get_object", f"piece-{k:04d}.gz") for k in range(PIECES)],
                "parts": [u("put_object", f"part-{k:05d}.gz") for k in range(PARTS)]}

    def wipe(self, prefix, keep=()):
        assert prefix.startswith(r2temp.PUBLIC + "_run/") and len(prefix) > 40
        c, n = self.client("clean"), 0
        while True:
            r = c.list_objects_v2(Bucket=B.BUCKET, Prefix=prefix)
            keys = [{"Key": o["Key"]} for o in r.get("Contents", []) if o["Key"] not in keep]
            if not keys:
                return n
            c.delete_objects(Bucket=B.BUCKET, Delete={"Objects": keys, "Quiet": True})
            n += len(keys)


# ---------------------------------------------------------------- the lease

class Lease:
    """One controller at a time. Holding it means: our name is in lease.json and the time there has not passed."""
    def __init__(self, cloud, key, clock=time.time, who=None):
        self.c, self.key, self.clock, self.who = cloud, key, clock, who or uuid.uuid4().hex[:12]
        self.tag, self.until, self.lost = None, 0.0, False
        self.lock = threading.RLock()

    def take(self):
        raw, tag = self.c.get(self.key)
        now = self.clock()
        if raw:
            d = json.loads(raw)
            if d["until"] > now and d["who"] != self.who:
                raise Stop(f"another controller holds the run until {utc(d['until'])}; nothing was changed")
        with self.lock:
            self._write({"match": tag} if tag else {"fresh": True})

    def _write(self, how, seconds=LEASE_S):
        now = self.clock()
        try:
            self.tag = self.c.put(self.key, json.dumps({"who": self.who, "until": now + seconds, "at": utc(now)}).encode(), **how)
        except B.Exists:
            self.lost = True
            raise Stop("another controller took the run over; this one stops without touching anything") from None
        self.until = now + seconds

    def renew(self):
        with self.lock:
            if self.lost or self.clock() > self.until:      # run out: someone else may have it, never take it back silently
                self.lost = True
                raise Stop("the lease was lost; this controller stops")
            self._write({"match": self.tag})

    def sure(self, margin=60):
        """Before anything that matters: still ours, for at least `margin` seconds more."""
        with self.lock:
            if self.lost or self.clock() > self.until - margin:
                self.renew()

    def release(self):
        with self.lock:
            if not self.lost and self.tag:
                self._write({"match": self.tag}, seconds=0)
                self.lost = True


# ---------------------------------------------------------------- the controller

class Controller:
    def __init__(self, cloud, bundle, a, vast=api, clock=time.time, sleep=time.sleep, offers=None):
        self.c, self.b, self.a, self.api, self.clock, self.sleep = cloud, bundle, a, vast, clock, sleep
        self.offers = offers or (lambda: V.pick(["any"], DISK, 90, None, {"min_vram_mb": 11000}))
        self.base = f"transcripts/_run/{bundle['scratch']}/"
        self.lease = Lease(cloud, self.base + "lease.json", clock)
        self.state_key, self.tag = f"{self.base}state-{a.run}.json", None
        self.queue_key = f"{self.base}queue-{a.run}.jsonl.gz"
        self.work = os.path.join(a.work, a.run)
        self.new_rows, self.done, self.credit, self.stopping = [], set(), None, ""
        self.t0 = clock()
        self.speed = collections.deque(maxlen=60)
        self.said, self.short = {}, ""
        self.stock_h = a.stock

    def say(self, *x):
        print(utc(self.clock())[11:19], *x, flush=True)

    # -- state
    def load(self):
        raw, self.tag = self.c.get(self.state_key)
        if raw:
            self.s = json.loads(raw)
            return
        self.s = {"v": 1, "run": self.a.run, "settings": SID, "started": self.clock(), "credit0": self.api.balance(), "seq": 0,
                  "boxes": {}, "past": [], "fails": {}, "aside": {}, "badhosts": [], "sessions": 0, "last_error": "",
                  "last_rent": 0}

    def save(self):
        self.lease.sure()
        data = json.dumps(self.s, separators=(",", ":")).encode()
        try:
            self.tag = self.c.put(self.state_key, data, **({"match": self.tag} if self.tag else {"fresh": True}))
        except B.Exists:
            self.lease.lost = True
            raise Stop("the state was written by another controller; this one stops") from None

    def error(self, what, e=""):
        self.s["last_error"] = f"{utc(self.clock())} {clean(what)}" + (f": {clean(e)}" if e else "")
        self.say("!", what, clean(e))

    def note(self, k, text):
        """Said once, and again only after a while."""
        if self.clock() - self.said.get(k, -1e9) > 600:
            self.say(text)
            self.said[k] = self.clock()

    # -- queue
    def read_queue(self):
        have, _ = self.c.get(self.queue_key)
        if self.a.queue:
            with open(self.a.queue, "rb") as f:
                new = f.read()
            if have is None:
                self.c.put(self.queue_key, new)
                have = new
            elif gzip.decompress(have) != gzip.decompress(new):
                self.say(f"run {self.a.run} keeps the queue it began with; for another queue use another --run name")
        if have is None:
            raise Stop("this run has no queue yet: give --queue once")
        self.rows = [json.loads(x) for x in gzip.decompress(have).decode().splitlines() if x.strip()]
        self.index = {r["qid"]: i for i, r in enumerate(self.rows)}
        if len(self.index) != len(self.rows):
            raise Stop("the queue names a recording twice")
        strange = {m for r in self.rows for m in r["models"]} - set(W.REVISIONS)
        if strange:
            raise Stop(f"the queue asks for models this run does not have: {sorted(strange)}")

    def final_key(self, qid, m):
        src, _, i = qid.partition(":")
        return f"transcripts/{src}/{i}/{m}-{W.REVISIONS[m][:7]}-{SID}.json.gz"

    def look_what_is_done(self):
        """The published files themselves say what is done."""
        have = self.c.list()
        self.done = {(r["qid"], m) for r in self.rows for m in r["models"] if self.final_key(r["qid"], m) in have}
        parts, known = self.c.names(f"{PUB}files/{self.a.run}/"), set()
        for k in sorted(parts):
            raw, _ = self.c.get(k)
            known |= {json.loads(x)["r2_key"] for x in gzip.decompress(raw).splitlines() if x.strip()}
        if parts:
            self.s["seq"] = max(self.s["seq"], 1 + max(int(re.search(r"(\d+)\.jsonl", k).group(1)) for k in parts))
        lost = [(q, m) for q, m in sorted(self.done) if self.final_key(q, m) not in known]
        for q, m in lost:                 # published, but the controller died before it wrote the manifest row
            packed, _ = self.c.get(self.final_key(q, m))
            try:
                self.new_rows.append(self.row_of(json.loads(gzip.decompress(packed)), packed))
            except (S.Refused, raw_reader.BadRaw, ValueError, KeyError, TypeError) as e:
                self.error(f"cannot read back a published file of {q}", e)
        if lost:
            self.say(len(lost), "published files had no manifest row yet: written now")
        busy = {i for b in self.s["boxes"].values() for i in b["has"]}
        self.pending = [i for i in range(len(self.rows)) if i not in busy and self.open_models(i)]

    def open_models(self, i, _=None):
        q = self.rows[i]["qid"]
        return [m for m in self.rows[i]["models"] if (q, m) not in self.done and f"{q} {m}" not in self.s["aside"]]

    def seconds(self, rows):
        return sum((self.rows[i].get("dur") or 1800) * len(self.open_models(i)) for i in rows)

    # -- one transcript: check, pack, publish, read back
    def known(self, qid):
        r = self.rows[self.index[qid]]
        return {"dur": r.get("dur"), "bytes": r.get("bytes")}

    def packed(self, rec):
        """A record -> (its manifest row, the file's content, the file). Raises when it is not fit to publish."""
        p = R.path(self.work, rec["qid"], rec["model"]["name"], rec["settings"]["id"])
        if os.path.exists(p):
            os.remove(p)
        R.save(self.work, rec)
        try:
            R.check(p)
            raw, known = raw_reader.read(p), self.known(rec["qid"])
            loop, flags = S.check(raw, known)
            data = S.document(raw)
            file = S.gz(data)
            return S.row_of(raw, data, file, known, loop, flags), data, file
        finally:
            os.remove(p)

    def row_of(self, doc, file):
        """The manifest row of a file that is already published, rebuilt from the file itself."""
        row, data, _ = self.packed({k: v for k, v in doc.items() if k not in ("note", "coverage")})
        row.update(bytes=len(file), sha256=B.sha(file), md5=hashlib.md5(file).hexdigest(),
                   uploaded=utc(self.clock()))
        return row

    def publish(self, w, versions):
        """A worker's row -> a published, verified file and its manifest row."""
        rec = R.record(w, CFG, versions, {w["qid"]: self.rows[self.index[w["qid"]]]["url"]})
        if rec["model"]["revision"] != W.REVISIONS[w["model"]]:
            raise S.Refused("another model revision than was asked for")
        row, _, file = self.packed(rec)
        try:
            self.c.add(row, file)            # a free key only; then size and checksums are read back
        except B.Exists:                     # published before a crash: that one stands
            old, _ = self.c.get(row["r2_key"])
            return self.row_of(json.loads(gzip.decompress(old)), old)
        return {**row, "uploaded": utc(self.clock())}

    def fail(self, qid, m, why):
        k = f"{qid} {m}"
        n = self.s["fails"][k] = self.s["fails"].get(k, 0) + 1
        if n >= TRIES or "no text" in why:
            self.s["aside"][k] = clean(why)
            self.s["fails"].pop(k, None)

    def ingest(self, slot, b):
        """Everything new an instance has sent. Returns the number of transcripts published."""
        folder, n = f"{self.base}in/{slot}/", 0
        names = self.c.names(folder + "part-")
        while f"{folder}part-{b['parts']:05d}.gz" in names:
            self.lease.sure()
            key = f"{folder}part-{b['parts']:05d}.gz"
            try:
                if names[key] > 60_000_000:
                    raise ValueError("too large")
                raw, _ = self.c.get(key)
                lines = gzip.decompress(raw).decode("utf-8").splitlines()
                versions = json.loads(lines[0]).get("versions") or {}
                got = [json.loads(x) for x in lines[1:] if x.strip()]
            except (OSError, ValueError, IndexError, EOFError, AttributeError) as e:
                self.error("a result file cannot be read", type(e).__name__)
                b["parts"] += 1
                continue
            jobs, mine, back = {}, {self.rows[i]["qid"]: i for i in b["has"]}, set()
            with cf.ThreadPoolExecutor(8) as ex:
                for w in got:
                    q, m = w.get("qid"), w.get("model")
                    if q not in mine:
                        continue             # not this instance's work: never published
                    if "err" in w:
                        for x in ([m] if m else self.open_models(mine[q])):
                            self.fail(q, x, str(w["err"]))
                        back.add(mine[q])
                    elif m in self.open_models(mine[q]) and (q, m) not in jobs.values():
                        jobs[ex.submit(self.publish, w, versions)] = (q, m)
                trouble = None
                for f in cf.as_completed(jobs):
                    q, m = jobs[f]
                    try:
                        self.new_rows.append(f.result())
                        self.done.add((q, m))
                        self.s["fails"].pop(f"{q} {m}", None)
                        n += 1
                    except (S.Refused, raw_reader.BadRaw, ValueError, KeyError, TypeError, IndexError) as e:
                        self.fail(q, m, f"refused: {e}")
                        back.add(mine[q])
                    except (B.CannotRun, OSError) as e:
                        trouble = e
            if trouble:                      # R2 trouble: the part stays unread, the next round comes back to it
                raise B.CannotRun(f"publishing failed: {trouble}")
            b["parts"] += 1
            b["has"] = [i for i in b["has"] if i not in back and self.open_models(i)]
            self.pending = sorted(set(self.pending) | {i for i in back if self.open_models(i)})
        return n

    def write_rows(self, least=1):
        while self.new_rows and len(self.new_rows) >= least:
            data = gzip.compress("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in self.new_rows).encode(), 9)
            key = f"{PUB}files/{self.a.run}/{self.s['seq']:05d}.jsonl.gz"
            self.s["seq"] += 1
            try:
                self.c.put(key, data, fresh=True, cache="public, max-age=300, no-transform")
                self.new_rows = []
            except B.Exists:
                pass

    # -- instances
    def give(self, slot, b, rows, end=False):
        """The next piece of work of an instance. `b` remembers what it has."""
        todo = [{**{k: self.rows[i].get(k) for k in ("qid", "url", "ext", "dur")}, "models": self.open_models(i)} for i in rows]
        data = gzip.compress(json.dumps({"rows": todo, "end": end}, ensure_ascii=False).encode())
        self.c.put(f"{self.base}in/{slot}/piece-{b['pieces']:04d}.gz", data)
        b["pieces"] += 1
        b["has"] = sorted(set(b["has"]) | set(rows))
        b["end"] = b["end"] or end

    def stock(self, slot, b):
        """Keep `stock_h` hours of work ahead of an instance, never more than it can do before its limit."""
        if b["end"]:
            return
        x = b.get("xrt") or P.blended(P.SPEED.get(b["gpu"], (150, 120, 130)))
        life = max(0.0, (b["t_limit"] - self.clock()) / 3600 - 0.35)
        want = min(self.stock_h, life) * x
        ahead = self.seconds(b["has"]) / 3600
        room = PIECES - 1 - b["pieces"]                      # one is kept for the end
        while self.pending and ahead < 0.75 * want and room > 0:
            rows, h = P.take_piece(self.pending, self.rows, want / 3, self.open_models)
            self.give(slot, b, rows)
            ahead += h
            room -= 1
        # the end is told late: until then the instance can still take rows that come back from another one
        if life < 0.2 or room <= 0 or (not self.pending and ahead < min(0.15, self.stock_h / 2) * x):
            self.give(slot, b, [], end=True)

    def rent(self):
        """At most one new instance a round. `short` says why none could be rented: "money", "folders" or ""."""
        now, live = self.clock(), list(self.s["boxes"].values())
        self.short = ""
        room = min(self.a.boxes, MAX_BOXES) - len(live)
        if room <= 0 or self.stopping or not self.pending or now - self.s["last_rent"] < 45 or self.credit is None:
            return
        need = self.seconds(self.pending) / 3600
        coming = sum(max(0.0, self.stock_h * (b.get("xrt") or 150) - self.seconds(b["has"]) / 3600) for b in live if not b["end"])
        if live and need <= coming * 0.8:
            return
        used = self.used()
        free = [s for s in sorted(self.b["slots"]) if s not in used]
        if not free:
            self.short = "folders"
            return self.error("no instance folders left in the credentials: make a new bundle (bundle.py)")
        seen, tries = {b["machine"] for b in live} | set(self.s["badhosts"]), 0
        for o in self.offers():
            if o["machine_id"] in seen or o["gpu_name"] not in P.SPEED:
                continue
            if P.value(o, DISK) > self.a.max_1000h:
                break
            hourly, x = P.hourly(o, DISK), P.blended(P.SPEED[o["gpu_name"]])
            share = need / x / room                              # hours this one would work
            net = P.net_cost(o, 7.0 + min(share * 1.3, 11) * x * 0.03, 0.5)
            most = min(MAX_LIFE_S, (share * 1.5 + 0.75) * 3600, max(0.0, self.b["exp"] - now - 1800))
            spent = max(0.0, self.s["credit0"] - self.credit)
            life = P.affordable_life(self.credit, self.a.keep, live, hourly, net, now, most, self.a.spend - spent)
            if life < min(MIN_LIFE_S, most):
                self.short = "money"
                return self.note("money", f"no room for another instance: ${self.credit:.2f} left, of which "
                                          f"${P.committed(live, now):.2f} is promised to the live ones and ${self.a.keep:.2f} is kept")
            if self.rent_one(free[0], o, life, hourly, net):
                return
            tries += 1                       # taken by someone else a moment ago: the next one
            if tries >= 5:
                return
        self.note("offers", "no suitable offer at the moment")

    def used(self, add=None, drop=None):
        raw, tag = self.c.get(self.base + "used.json")
        u = json.loads(raw) if raw else []
        if add or drop:
            u = [x for x in u if x != drop] + ([add] if add else [])
            self.c.put(self.base + "used.json", json.dumps(u).encode(), **({"match": tag} if tag else {"fresh": True}))
        return set(u)

    def rent_one(self, slot, o, life, hourly, net):
        """False when the market plainly said no: then nothing exists and nobody has seen the folder's addresses."""
        now = self.clock()
        limit = now + life
        folder = f"{self.base}in/{slot}/"
        u = self.c.urls(slot, folder, int(min(life + 7200, 604800, self.b["exp"] - now)))
        files = {}
        for f in ("worker.py", "agent.py"):
            with open(os.path.join(HERE, f), encoding="utf-8") as h:
                files[f] = h.read()
        n = max(1, min(self.a.boxes, MAX_BOXES))
        models = sorted({m for r in self.rows for m in r["models"]})
        boot = {"pieces": u["pieces"], "parts": u["parts"], "hb": u["hb"], "setup": V.setup_script(models, pinned=True),
                "files": files, "gpu": o["gpu_name"], "limit_epoch": int(limit), "starve_s": 600, "linger_s": 180,
                "plan": {"mode": "stream", "fetch_threads": 6, "ahead": 16, "models": models,
                         "configs": [{k: CFG[k] for k in ("name", "procs", "prep", "repair", "align")}],
                         "host_rate": {h: round(v / n, 3) for h, v in HOST_LIMIT.items()}, "deadline_epoch": int(limit - 420)}}
        self.used(add=slot)
        self.c.put(folder + "boot.json", json.dumps(boot).encode())
        b = {"iid": None, "label": f"{self.a.run}-{slot}", "gpu": o["gpu_name"], "machine": o["machine_id"],
             "hourly": round(hourly, 5), "net": round(net, 4), "t0": now, "t_limit": limit, "st": "starting", "has": [],
             "pieces": 0, "parts": 0, "end": False}
        self.s["boxes"][slot] = b
        self.s["last_rent"] = now
        self.save()              # written down before it exists: a crash here leaves a note without an instance, not the reverse
        body = {"client_id": "me", "image": V.IMAGE, "env": {}, "disk": DISK, "label": b["label"],
                "onstart": P.onstart(life, bootstrap(u["boot"])), "runtype": "ssh_proxy", "python_utf8": True, "lang_utf8": True,
                "cancel_unavail": True, "force": False}
        self.lease.sure(90)
        try:
            b["iid"] = self.api.create(o["id"], body)
        except Exception as e:  # noqa: BLE001  refused, or the answer was lost: then the label finds it on the next look
            if 400 <= getattr(e, "status", 0) < 500 and e.status != 429:
                self.say("offer", o["gpu_name"], "is gone already")
                del self.s["boxes"][slot]
                self.save()
                self.used(drop=slot)
                return False
            self.error("renting failed", e)
            self.s["badhosts"].append(o["machine_id"])
            self.save()
            return True
        self.save()
        self.say(f"rented {slot}: {o['gpu_name']}, ${hourly:.3f} an hour, at most {life / 3600:.1f} h")
        self.stock(slot, b)
        self.save()
        return True

    def finish(self, slot, why, bad=False):
        """Destroy an instance after its results are in; what it did not do goes back into the queue."""
        b = self.s["boxes"][slot]
        self.lease.sure(90)
        if b["iid"] and not P.destroy_until_gone(self.api, b["iid"], self.sleep, 6):
            self.error("an instance could not be destroyed yet; trying again")
            return False
        back = [i for i in b["has"] if self.open_models(i)]
        self.pending = sorted(set(self.pending) | set(back))
        now, heard = self.clock(), b.get("audio_s", 0) / 3600
        if bad:
            self.s["badhosts"].append(b["machine"])
        self.s["past"].append({"gpu": b["gpu"], "h": round((now - b["t0"]) / 3600, 2), "why": why, "back": len(back),
                               "audio_h": round(heard, 1),
                               "cost_est": round(b["hourly"] * (now - b["t0"]) / 3600 + b["net"] / 5, 3)})
        del self.s["boxes"][slot]
        self.save()
        self.say(f"{slot} ended ({why}); {len(back)} rows back in the queue")
        return True

    def care(self):
        """One look at every instance."""
        live, now = {i["id"]: i for i in self.api.instances()}, self.clock()
        known = {b["iid"] for b in self.s["boxes"].values() if b["iid"]}
        for i in live.values():
            m = re.fullmatch(re.escape(self.a.run) + r"-([a-z0-9]+)", i.get("label") or "")
            if not m or i["id"] in known:
                continue                               # another run's, or the owner's own: not ours to touch
            b = self.s["boxes"].get(m.group(1))
            if b and not b["iid"]:                     # the answer to our renting was lost: it is ours after all
                b["iid"] = i["id"]
                self.say("found the instance of", m.group(1))
            else:
                self.say("an instance with our label that no note knows: destroying it")
                self.lease.sure(90)
                P.destroy_until_gone(self.api, i["id"], self.sleep, 6)
        for slot in list(self.s["boxes"]):
            self.care_one(slot, self.s["boxes"][slot], live, now)

    def heartbeat(self, slot):
        raw, _ = self.c.get(f"{self.base}in/{slot}/hb.json")
        try:
            d = json.loads(raw) if raw else {}
            return {"t": float(d.get("t") or 0), "stage": str(d.get("stage") or ""), "audio_s": min(float(d.get("audio_s") or 0), 1e7),
                    "work_s": float(d.get("work_s") or 0), "parts": int(d.get("parts") or 0), "err": str(d.get("err") or "")}
        except (ValueError, TypeError, AttributeError):
            return {"t": 0.0, "stage": "", "audio_s": 0.0, "work_s": 0.0, "parts": 0, "err": ""}

    @staticmethod
    def stuck(b, hb, now):
        """No new result since STUCK_S, as far as the heartbeats tell (they go on while a worker hangs)."""
        if b.get("mark", [None])[0] != [hb["audio_s"], hb["parts"]]:
            b["mark"] = [[hb["audio_s"], hb["parts"]], hb["t"] or now]
        return hb["t"] - b["mark"][1] > STUCK_S

    def care_one(self, slot, b, live, now):
        hb, i = self.heartbeat(slot), live.get(b["iid"])
        if hb["stage"] and hb["stage"] != "setup":
            b["st"] = "working"
        b["audio_s"] = hb["audio_s"]
        if hb["work_s"] > 240 and hb["audio_s"]:
            b["xrt"] = round(max(20.0, min(1500.0, hb["audio_s"] / hb["work_s"])), 1)
        self.ingest(slot, b)
        quiet = now - max(hb["t"], b["t0"])
        if self.stopping:
            self.finish(slot, "the run was stopped")
        elif b["iid"] is None:
            if now - b["t0"] > 180:
                self.finish(slot, "never started")
        elif i is None:
            self.finish(slot, "gone at the host" if not hb["stage"].startswith(("finished", "at its")) else hb["stage"])
        elif i.get("intended_status") == "stopped" or i.get("actual_status") in ("exited", "offline"):
            self.finish(slot, "stopped by the host", bad=True)
        elif now > b["t_limit"] + 120:
            self.finish(slot, "at its time limit")
        elif b["st"] == "starting" and now - b["t0"] > BOOT_S:
            self.error("an instance did not get ready", hb["err"] or i.get("status_msg") or "")
            self.finish(slot, "did not get ready", bad=True)
        elif b["st"] == "working" and quiet > SILENT_S:
            self.finish(slot, "silent", bad=True)
        elif b["st"] == "working" and b["has"] and not hb["stage"].startswith(("finished", "at its", "worker f")) and \
                self.stuck(b, hb, now):
            self.error("an instance gives no results", hb["err"])
            self.finish(slot, "stuck", bad=True)
        elif hb["stage"] in ("finished", "worker failed", "at its time limit"):
            if b["parts"] >= hb["parts"]:              # all it sent is published
                if hb["stage"] == "worker failed":
                    self.error("a worker failed", hb["err"])
                self.finish(slot, hb["stage"], bad=hb["stage"] == "worker failed")
        elif not b["end"] and P.too_dear(b["hourly"], hb["audio_s"], hb["work_s"], self.a.max_1000h * 1.35, 600):
            self.finish(slot, "too slow for its price", bad=True)
        else:
            self.stock(slot, b)

    # -- telling
    def status(self, phase):
        now, bx = self.clock(), self.s["boxes"]
        dur = lambda r: (r.get("dur") or 1800) / 3600  # noqa: E731
        total = sum(dur(r) * len(r["models"]) for r in self.rows)
        done = sum(dur(self.rows[self.index[q]]) for q, _ in self.done)
        self.speed.append((now, done))
        t, d = self.speed[0]
        x = (done - d) / ((now - t) / 3600) if now - t > 240 else sum(b.get("xrt") or 0 for b in bx.values())
        left, credit = max(0.0, total - done), self.credit if self.credit is not None else 0.0
        spent = max(0.0, self.s["credit0"] - credit)
        out = {"run": self.a.run, "phase": phase, "updated": utc(now),
               "hours": {"total": round(total, 1), "done": round(done, 1), "left": round(left, 1),
                         "percent": round(100 * done / max(total, 1e-9), 1)},
               "transcripts": {"done": len(self.done), "of": sum(len(r["models"]) for r in self.rows),
                               "set_aside": len(self.s["aside"]), "to_try_again": len(self.s["fails"])},
               "money": {"spent": round(spent, 2), "credit_left": round(credit, 2), "never_below": self.a.keep,
                         "live_instances_at_worst": round(P.committed(bx.values(), now), 2),
                         "per_1000_audio_hours": round(1000 * spent / done, 2) if done > 1 else None},
               "instances": {"live": len(bx), "working": sum(b["st"] == "working" for b in bx.values()),
                             "gpus": sorted(b["gpu"] for b in bx.values()), "ended": len(self.s["past"])},
               "audio_hours_per_hour": round(x),
               "estimated_finish": utc(now + left / x * 3600) if x > 1 and left > 0 else None,
               "controller": {"session": self.s["sessions"], "started": utc(self.t0),
                              "session_ends": utc(self.t0 + self.a.hours * 3600), "credentials_end": utc(self.b["exp"])},
               "manifest_parts": self.s["seq"], "last_error": self.s["last_error"]}
        self.c.put(PUB + "status.json", json.dumps(out, indent=1, ensure_ascii=False).encode())
        return out

    def wants_stop(self):
        raw, _ = self.c.get(self.base + "control.json")
        try:
            return bool(raw) and json.loads(raw).get("want") == "stop"
        except ValueError:
            return False

    # -- the loop
    def begin(self):
        """Take the run over. Returns the closing phase when there is nothing to go on with."""
        tries = 0
        while True:
            try:
                self.lease.take()
                break
            except Stop as e:
                tries += 1
                if not self.a.goon or self.lease.lost or tries > (LEASE_S + 60) / 20:
                    raise
                if tries == 1:
                    self.say(e, "- waiting for it, in case that one is dead")
                self.sleep(20)
        self.load()
        phase = self.s.get("phase", "running")
        if self.a.goon and not self.s["boxes"] and (phase.startswith(("finished", "stopped")) or self.wants_stop()):
            self.lease.release()
            return phase if phase != "running" else "stopped on request"
        if not self.a.goon and self.a.mode == "run":
            self.c.put(self.base + "control.json", b"{}")        # a person starts it again: the old stop no longer counts
        self.s["phase"] = "running"
        self.read_queue()
        self.look_what_is_done()
        self.s["sessions"] += 1
        self.save()
        self.say(f"run {self.a.run}, session {self.s['sessions']}: {len(self.done)} transcripts done, "
                 f"{self.seconds(self.pending) / 3600:.1f} h waiting, {len(self.s['boxes'])} instances from before")
        return None

    def tick(self):
        """One round. Returns the closing phase, or None while there is more to do."""
        self.lease.sure(150)
        self.credit = self.api.balance()
        if not self.stopping:
            if self.wants_stop():
                self.stopping = "stopped on request"
            elif self.credit < self.a.keep:
                self.stopping = "stopped: the money limit is reached"
            elif self.s["credit0"] - self.credit >= self.a.spend:
                self.stopping = "stopped: this run's spending limit is reached"
            if self.stopping:
                self.say(self.stopping)
        self.care()
        self.rent()
        self.write_rows(1 if self.stopping else ROWS)
        self.save()
        if not self.s["boxes"]:
            if self.stopping:
                return self.stopping
            if not self.pending:
                return "finished"
            if self.short == "money":
                return "stopped: the money left is not enough for another instance"
            if self.short == "folders":
                return "stopped: the credentials allow no more instances; make a new bundle"
        return None

    def loop(self):
        nothing = self.begin()
        if nothing:
            self.say("nothing to go on with:", nothing)
            return nothing
        over = threading.Event()

        def renew():
            while not over.wait(60):
                try:
                    self.lease.renew()
                except Stop:
                    return
                except Exception:  # noqa: BLE001  R2 out of reach for a moment: sure() decides
                    pass
        threading.Thread(target=renew, daemon=True).start()
        phase, told, spoke, trouble, end = None, -1e9, -1e9, 0, self.t0 + self.a.hours * 3600
        try:
            while phase is None:
                try:
                    phase = self.tick()
                    trouble = 0
                except KeyboardInterrupt:                 # stopped from outside: leave in order, the next session goes on
                    phase = "interrupted: start it again"
                except (B.CannotRun, api.ApiError, OSError) as e:
                    trouble += 1
                    self.error("a round failed", e)
                    if trouble > 40:
                        phase = "interrupted: start it again"
                if phase is None and self.clock() > end:
                    phase = "paused: this session's time is over; start it again and it goes on"
                if phase:
                    self.write_rows()
                    self.s["phase"] = phase
                    self.save()
                if phase or self.clock() - told > 120:
                    st = self.status(phase or "running")
                    told = self.clock()
                if phase or self.clock() - spoke > 600:
                    spoke = self.clock()
                    self.say(f"{st['hours']['done']} of {st['hours']['total']} h done, {st['audio_hours_per_hour']} h an hour, "
                             f"{st['instances']['live']} instances, ${st['money']['spent']} spent, ${st['money']['credit_left']} left")
                if phase is None:
                    self.sleep(self.a.tick)
            self.say(phase)
            over.set()
            self.lease.release()
            return phase
        finally:
            over.set()


def bootstrap(url):
    """The instance's start script after its timer is armed: fetch boot.json, start the agent."""
    return f"""
mkdir -p /w && cd /w
[ -f boot.json ] || python3 - <<'PY'
import time, urllib.request
for k in range(30):
    try:
        q = urllib.request.Request("{url}", headers={{"User-Agent": "agent/1.0"}})
        d = urllib.request.urlopen(q, timeout=60).read()
        open("/w/boot.json", "wb").write(d)
        break
    except Exception:
        time.sleep(5)
PY
python3 -c "import json; open('/w/agent.py', 'w').write(json.load(open('/w/boot.json'))['files']['agent.py'])"
nohup python3 -u /w/agent.py /w/boot.json >> /w/agent.log 2>&1 &
"""


# ---------------------------------------------------------------- starting

def read_bundle(path=None):
    """The credentials: --bundle, else $TRANSCRIPTS_RUN. Never printed."""
    if path:
        with open(os.path.expanduser(path), encoding="utf-8") as f:
            text = f.read()
    else:
        text = os.environ.get("TRANSCRIPTS_RUN") or ""
    if not text.strip():
        raise Stop("no credentials here. The owner makes them on his computer (python transcripts/scripts/vast/bundle.py --clipboard) "
                   "and pastes them in the cloud environment's settings, Environment variables, as TRANSCRIPTS_RUN=...")
    try:
        text = text.strip().strip("'\"")
        b = json.loads(text if text.startswith("{") else base64.b64decode(text, validate=True))
        assert b["v"] == 1 and b["slots"] and b["control"] and b["clean"] and "vast" in b
    except (ValueError, KeyError, AssertionError, TypeError):
        raise Stop("TRANSCRIPTS_RUN is not a whole bundle: copy the file again, all of it") from None
    if time.time() > b["exp"] - 3600:
        raise Stop(f"the credentials end within the hour or have ended ({utc(b['exp'])}): make a new bundle (bundle.py)")
    return b


class Stay(urllib.request.HTTPRedirectHandler):
    """Vast's front page sends browsers to another domain, which is none of our business."""
    def redirect_request(self, *a, **k):
        return None


def reach(host):
    """None when the server answers, whatever it says; else in plain words why it cannot be reached."""
    q = urllib.request.Request(f"https://{host}/", headers={"User-Agent": "reach/1.0"})
    try:
        with urllib.request.build_opener(Stay).open(q, timeout=30):
            return None
    except urllib.error.HTTPError as e:
        if e.headers.get("x-deny-reason"):
            return "blocked"
        return None
    except (OSError, http.client.HTTPException) as e:
        why = str(getattr(e, "reason", e))
        if "unnel connection failed: 403" in why or "host_not_allowed" in why:
            return "blocked"
        if "CERTIFICATE_VERIFY_FAILED" in why:
            return "certificate"
        return "no answer"


def network(b):
    """Can the run's servers be reached from here? Raises Stop with what to change."""
    r2 = b["endpoint"].split("//")[-1]
    names = {"console.vast.ai": "console.vast.ai", PUBLIC_HOST: PUBLIC_HOST, r2: "*.r2.cloudflarestorage.com"}
    bad = {names[h]: reach(h) for h in names}
    shut = [n for n, why in bad.items() if why == "blocked"]
    if shut:
        raise Stop(f"this session may not reach {', '.join(shut)}. In the cloud environment's settings: Network access Limited, and "
                   f"under Allowed domains one line each: {', '.join(shut)}. Then start a new session")
    if "certificate" in bad.values():
        raise Stop("the certificates here are not accepted. Set SSL_CERT_FILE to this machine's certificate file and try again")
    dead = [n for n, why in bad.items() if why]
    if dead:
        raise Stop(f"no answer from {', '.join(dead)}: a network problem; try again in a few minutes")
    print("network: Vast, R2 and the public address can be reached")


def trust():
    """boto3 brings its own list of certificates; behind a proxy that shows its own certificate it needs this machine's."""
    if os.environ.get("AWS_CA_BUNDLE"):
        return
    for f in (os.environ.get("SSL_CERT_FILE"), os.environ.get("REQUESTS_CA_BUNDLE"), "/etc/ssl/certs/ca-certificates.crt"):
        if f and os.path.exists(f):
            os.environ["AWS_CA_BUNDLE"] = f
            return


def check(cloud, b):
    """Everything a run needs, without renting or changing anything."""
    print("credentials: good until", utc(b["exp"]), f"({len(b['slots'])} instance folders)")
    network(b)
    try:
        print("Vast: credit", f"${api.balance():.2f};", len(api.instances()), "instances on the account now")
    except api.ApiError as e:
        if e.status in (401, 403):
            raise Stop("Vast does not accept the key" + ("" if b["vast"] else ": the bundle was made without it, so the environment "
                       "needs the network secret for console.vast.ai")) from None
        raise
    base = f"transcripts/_run/{b['scratch']}/"
    cloud.put(base + "check.json", b"{}")
    if cloud.get(base + "check.json")[0] != b"{}":
        raise Stop("R2 does not give back what was written")
    print("R2: the run's folder can be written and read;", len(cloud.list()), "transcripts are published so far")
    raw, _ = cloud.get(base + "lease.json")
    if raw and json.loads(raw)["until"] > time.time():
        print("another controller is running now, until at least", utc(json.loads(raw)["until"]))
    v = V.pick(["any"], DISK, 90, None, {"min_vram_mb": 11000})
    print("offers:", len(v), "usable; the best three cost",
          ", ".join(f"${P.value(o, DISK):.2f}" for o in v[:3]), "per 1,000 audio hours")
    print("ALL GOOD")


def main(argv=None, offers=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("mode", choices=("run", "stop", "check", "cleanup"))
    ap.add_argument("--run", required=True, help="the run's name: up to 12 small letters and digits")
    ap.add_argument("--queue", help="queue.jsonl.gz; needed the first time only")
    ap.add_argument("--bundle", help="the credentials' file (else TRANSCRIPTS_RUN)")
    ap.add_argument("--goon", action="store_true", help="go on with a run that has begun; do nothing when it is over")
    ap.add_argument("--hours", type=float, default=1.6, help="this session's length")
    ap.add_argument("--boxes", type=int, default=6, help="instances at once, never over 6")
    ap.add_argument("--keep", type=float, default=1.0, help="dollars of credit that must be left")
    ap.add_argument("--spend", type=float, default=1000.0, help="most this run may spend, over all its sessions")
    ap.add_argument("--max-1000h", dest="max_1000h", type=float, default=1.05, help="dearest offer, $ per 1,000 audio hours")
    ap.add_argument("--stock", type=float, default=STOCK_H, help="hours of work kept ahead of each instance")
    ap.add_argument("--tick", type=float, default=20)
    ap.add_argument("--work", default=os.path.join(os.path.expanduser("~"), ".transcripts-controller"))
    a = ap.parse_args(argv)
    if not re.fullmatch(r"[a-z0-9]{1,12}", a.run):
        ap.error("--run: up to 12 small letters and digits")
    if a.keep < 0.5:
        ap.error("--keep: at least 0.5")
    def stop_now(*_):
        raise KeyboardInterrupt
    if threading.current_thread() is threading.main_thread():
        signal.signal(signal.SIGTERM, stop_now)
    sys.excepthook = lambda t, e, tb: tell(e)
    threading.excepthook = lambda x: tell(x.exc_value)
    trust()
    try:
        b = read_bundle(a.bundle)
        api.KEY = b["vast"] or api.BY_PROXY
        cloud = Cloud(b)
        if a.mode == "check":
            check(cloud, b)
            return 0
        c = Controller(cloud, b, a, offers=offers)
        if a.mode == "cleanup":
            c.lease.take()
            if [i for i in api.instances() if re.fullmatch(r"[a-z0-9]{1,12}-[a-z0-9]+", i.get("label") or "")]:
                raise Stop("instances of a run are still there: `stop` it first")
            n = cloud.wipe(c.base, keep=(c.base + "used.json",))
            print("deleted", n, "scratch files; the transcripts and the public status stay")
            return 0
        if a.mode == "stop":
            cloud.put(c.base + "control.json", b'{"want": "stop"}')
            raw, _ = cloud.get(c.base + "lease.json")
            if raw and json.loads(raw)["until"] > time.time():
                print("asked the running controller to stop: within a minute or two it publishes what has come in, destroys the "
                      "instances and ends")
                return 0
            a.queue = None
        c.loop()
        return 0
    except Stop as e:
        print("STOP:", e, flush=True)
        return 1
    except KeyboardInterrupt:
        print("interrupted: start it again, it goes on", flush=True)
        return 1
    except Exception as e:  # noqa: BLE001  what is printed may be read by others: never a raw traceback
        tell(e)
        return 2


if __name__ == "__main__":
    sys.exit(main())
