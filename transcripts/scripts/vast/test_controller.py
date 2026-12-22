"""Tests of the bulk controller against a simulated R2, GPU market and hosts, in simulated time (no network):

    python -P transcripts/scripts/vast/test_controller.py
"""
import gzip
import hashlib
import io
import json
import os
import shutil
import sys
import tempfile
import types
import unittest
from contextlib import redirect_stdout

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import agent as A  # noqa: E402
import backup as B  # noqa: E402
import controller as C  # noqa: E402
import plan as P  # noqa: E402
import r2temp  # noqa: E402
import worker as W  # noqa: E402

BASE = "transcripts/_run/scr/"


class World:
    """The clock everything shares. Sleeping lets the hosts work."""
    def __init__(self):
        self.now, self.hosts = 1_800_000_000.0, []

    def clock(self):
        return self.now

    def sleep(self, s):
        self.now += s
        for h in list(self.hosts):
            h.step()


class FakeCloud:
    """The parts of controller.Cloud that touch the network, on a dict, with R2's rules for conditional writes."""
    def __init__(self):
        self.d, self.broken, self.adds = {}, 0, 0

    @staticmethod
    def tag(b):
        return '"' + hashlib.md5(b).hexdigest() + '"'

    def get(self, key):
        return (self.d[key], self.tag(self.d[key])) if key in self.d else (None, None)

    def put(self, key, data, match=None, fresh=False, cache=""):
        if self.broken:
            self.broken -= 1
            raise B.CannotRun("R2 cannot be reached (Test).")
        there = self.d.get(key)
        if (fresh and there is not None or match and (there is None or self.tag(there) != match)) and there != data:
            raise B.Exists()
        self.d[key] = data
        return self.tag(data)

    def names(self, prefix):
        return {k: len(v) for k, v in self.d.items() if k.startswith(prefix)}

    def list(self):
        return {k: (len(v), self.tag(v)) for k, v in self.d.items() if k.startswith("transcripts/") and not
                k.startswith("transcripts/_")}

    def add(self, row, data):
        assert B.KEY_RE.fullmatch(row["r2_key"]), row["r2_key"]
        assert (len(data), B.sha(data)) == (row["bytes"], row["sha256"])
        if row["r2_key"] in self.d:
            raise B.Exists()
        self.d[row["r2_key"]] = data
        self.adds += 1

    def urls(self, slot, folder, seconds):
        return {"boot": folder + "boot.json", "hb": folder + "hb.json",
                "pieces": [f"{folder}piece-{k:04d}.gz" for k in range(C.PIECES)],
                "parts": [f"{folder}part-{k:05d}.gz" for k in range(C.PARTS)]}


def spoken(q, m, dur, text="shalom aleichem to all of you here today"):
    """A worker's row for a recording."""
    n, segs, t = len(text.split()), [], 0.0
    while t + 10 <= dur and len(segs) < 5:
        segs.append([t, t + 9.0, text, -0.2, 0.01, 1.2, 0, [x for i in range(n) for x in (i * 100, 90, 99)]])
        t += 10
    return {"qid": q, "model": m, "dur": float(dur), "speech": dur * 0.8, "chunks": 1, "loops": 0, "fixed": 0, "no_times": 0,
            "hum": 0.0, "words": n * len(segs), "avg_logprob": -0.2, "segs": segs, "cfg": "bulk", "secs": 1.0, "at": 1_800_000_000,
            "audio": {"bytes": 1000, "sha256": "a" * 64}}


VERSIONS = {"faster-whisper": "1.2.1", "ctranslate2": "4.9.4", "models": {m: [W.MODELS[m][0], r] for m, r in W.REVISIONS.items()}}


class Host:
    """A rented instance: works through its pieces at `x` times real time and sends parts, as agent.py does."""
    def __init__(self, world, cloud, vast, iid, slot, x=240.0, boot=120, **odd):
        self.w, self.c, self.v, self.iid, self.f = world, cloud, vast, iid, f"{BASE}in/{slot}/"
        self.born, self.x, self.boot, self.odd = world.now, x, boot, odd
        self.pieces = self.parts = self.sent = 0
        self.todo, self.out, self.end, self.stage, self.audio, self.t_work, self.at = [], [], False, "setup", 0.0, None, None
        self.idle = None

    def hb(self):
        if self.odd.get("mute") and self.w.now - self.born > self.odd["mute"]:
            return
        self.c.d[self.f + "hb.json"] = json.dumps({"t": self.w.now, "stage": self.stage, "audio_s": self.audio, "parts": self.parts,
                                                   "work_s": self.w.now - self.t_work if self.t_work else 0,
                                                   "err": self.odd.get("err", "")}).encode()

    def send(self):
        if self.out:
            rows, self.out = self.out, []
            if self.odd.get("garbage") and self.parts == 0:
                blob = b"not a gzip file"
            else:
                head = {"part": self.parts, "versions": self.odd.get("versions", VERSIONS)}
                blob = gzip.compress("\n".join(json.dumps(r) for r in [head, *rows]).encode())
            self.c.d[f"{self.f}part-{self.parts:05d}.gz"] = blob
            self.parts += 1

    def step(self):
        if self.iid not in self.v.live:
            self.w.hosts.remove(self)
            return
        if self.w.now - self.born > self.odd.get("dies", 1e12):
            self.v.destroy(self.iid)
            return
        if self.w.now - self.born < self.boot:
            return self.hb()
        if self.odd.get("never_ready"):
            return self.hb()
        if self.stage == "setup":
            self.stage, self.t_work, self.at = "working", self.w.now, self.w.now
        while f"{self.f}piece-{self.pieces:04d}.gz" in self.c.d:
            p = json.loads(gzip.decompress(self.c.d[f"{self.f}piece-{self.pieces:04d}.gz"]))
            self.todo += [(r["qid"], m, r["dur"]) for r in p["rows"] for m in r["models"]]
            self.end = self.end or p["end"]
            self.pieces += 1
        while self.todo and self.at + self.todo[0][2] / self.x <= self.w.now and self.w.now - self.born < self.odd.get("hangs", 1e12):
            q, m, d = self.todo.pop(0)
            self.at += d / self.x
            if q in self.odd.get("fetch_fails", ()):
                self.out.append({"qid": q, "cfg": "bulk", "err": "fetch: OSError('HTTP 404')"})
            elif q in self.odd.get("mumbles", ()):
                self.out.append({**spoken(q, m, d), "segs": [], "words": 0})
            else:
                self.out.append(spoken(q, m, d))
                self.audio += d
        if self.todo or self.out:
            self.idle = None
        else:
            self.idle = self.idle or self.w.now
        if not self.todo:
            self.at = self.w.now
        self.send()
        if self.idle and self.w.now - self.idle > (180 if self.end else 780):
            self.stage = "finished"
            self.hb()
            self.v.destroy(self.iid)
            return
        if self.end and not self.todo:
            self.stage = "finished"
        self.hb()


class FakeVast:
    """The market and the bill."""
    def __init__(self, world, cloud, credit=10.0, **host):
        self.w, self.c, self.credit0, self.host = world, cloud, credit, host
        self.live, self.log, self.n, self.next = {}, [], 100, []
        self.create_error = None
        self.balance_calls = 0

    def bill(self):
        return sum(b["hourly"] * (min(b.get("end", self.w.now), self.w.now) - b["t"]) / 3600 for b in self.log)

    def balance(self):
        return self.credit0 - self.bill()

    def instances(self):
        ids = set(self.live)
        for b in self.log:
            if b["id"] not in ids:
                b.setdefault("end", self.w.now)
        return [dict(id=i, **x) for i, x in self.live.items()]

    def create(self, offer, body):
        if self.create_error == "refused":
            raise OSError("503")
        if self.create_error and self.create_error[0] == "gone":
            self.create_error = ("gone", self.create_error[1] - 1) if self.create_error[1] > 1 else None
            raise C.api.ApiError(400, "no_such_ask")
        self.n += 1
        iid = self.n
        slot = body["label"].split("-")[1]
        self.live[iid] = {"label": body["label"], "actual_status": "running", "intended_status": "running"}
        self.log.append({"id": iid, "hourly": 0.2, "t": self.w.now, "body": body})
        odd = self.next.pop(0) if self.next else {}
        self.w.hosts.append(Host(self.w, self.c, self, iid, slot, **{**self.host, **odd}))
        if self.create_error == "lost answer":
            self.create_error = None
            raise OSError("connection reset")
        return iid

    def destroy(self, iid):
        if self.live.pop(iid, None):
            next(b for b in self.log if b["id"] == iid)["end"] = self.w.now


def offers(n=20):
    return lambda: [{"id": i, "machine_id": 1000 + i, "gpu_name": "RTX 5070 Ti", "dph_base": 0.19, "storage_cost": 0.15,
                     "inet_down_cost": 0.002, "inet_up_cost": 0.002, "geolocation": "XX"} for i in range(n)]


class Case(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.w, self.c = World(), FakeCloud()
        self.v = FakeVast(self.w, self.c)
        self.rows = [{"qid": f"rid:{i}", "url": f"https://x.org/{i}.mp3", "ext": "mp3", "dur": 1800, "bytes": 1000,
                      "models": ["yi"] if i % 3 else ["he"]} for i in range(1, 401)]
        self.bundle = {"scratch": "scr", "slots": {f"t{i:03d}": "" for i in range(30)}, "exp": self.w.now + 5 * 86400}

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def queue(self):
        p = os.path.join(self.tmp, "q.gz")
        with open(p, "wb") as f:
            f.write(gzip.compress("".join(json.dumps(r) + "\n" for r in self.rows).encode()))
        return p

    def controller(self, **kw):
        a = types.SimpleNamespace(**{"run": "r1", "queue": self.queue(), "hours": 11.4, "boxes": 6, "keep": 1.0, "spend": 1000.0,
                                     "max_1000h": 1.05, "stock": 0.5, "tick": 20, "work": self.tmp, "goon": False, "mode": "run",
                                     **kw})
        k = C.Controller(self.c, self.bundle, a, self.v, self.w.clock, self.w.sleep, offers())
        self.n = getattr(self, "n", 0) + 1
        k.lease.who = f"c{self.n}"
        return k

    def go(self, k):
        with redirect_stdout(io.StringIO()) as out:
            try:
                return k.loop()
            finally:
                self.out = out.getvalue()

    def ticks(self, k, n):
        with redirect_stdout(io.StringIO()):
            k.begin()
            for _ in range(n):
                k.tick()
                self.w.sleep(20)

    def published(self):
        return sorted(k for k in self.c.list())

    def status(self):
        return json.loads(self.c.d[C.PUB + "status.json"])

    def manifest(self):
        out = []
        for k in sorted(self.c.names(C.PUB + "files/r1/")):
            out += [json.loads(x) for x in gzip.decompress(self.c.d[k]).splitlines()]
        return out

    def all_right(self, missing=0):
        """Everything published once, listed once, nothing left running."""
        want = sum(len(r["models"]) for r in self.rows) - missing
        self.assertEqual(len(self.published()), want)
        self.assertEqual(self.c.adds, want)
        m = self.manifest()
        self.assertEqual(sorted(r["r2_key"] for r in m), self.published())
        for r in m:
            self.assertEqual((r["bytes"], r["sha256"]), (len(self.c.d[r["r2_key"]]), B.sha(self.c.d[r["r2_key"]])))
            self.assertTrue(r["uploaded"])
        self.assertEqual(self.v.live, {})


class Run(Case):
    def test_whole_run(self):
        k = self.controller()
        self.assertEqual(self.go(k), "finished")
        self.all_right()
        s = self.status()
        self.assertEqual((s["phase"], s["hours"]["left"], s["instances"]["live"]), ("finished", 0.0, 0))
        self.assertLessEqual(max(sum(1 for b in self.v.log if b["t"] <= t < b.get("end", 1e12)) for t in
                                 (b["t"] for b in self.v.log)), 6)
        doc = json.loads(gzip.decompress(self.c.d[self.published()[0]]))
        self.assertEqual((doc["format"], doc["coverage"]["partial"]), (2, False))
        self.assertIn("Machine transcript", doc["note"])

    def test_every_instance_has_its_timer_and_its_own_folder(self):
        self.go(self.controller())
        slots = [b["body"]["label"].split("-")[1] for b in self.v.log]
        self.assertEqual(len(slots), len(set(slots)))
        for b in self.v.log:
            s = b["body"]["onstart"]
            self.assertLess(s.index("limit.py"), s.index("boot.json"))
            self.assertIn("CONTAINER_API_KEY", s)
            self.assertLess(len(s), 6000)


class KillAndResume(Case):
    def test_killed_at_any_round(self):
        """The controller dies without a word after n rounds; the next one waits for the lease, then finishes the job."""
        for n in (0, 1, 2, 3, 7, 12, 20, 33):
            with self.subTest(rounds=n):
                self.tearDown()
                self.setUp()
                self.ticks(self.controller(), n)
                before = len(self.v.log)
                k = self.controller(queue=None)
                with redirect_stdout(io.StringIO()), self.assertRaises(C.Stop):
                    k.begin()                                      # the dead one's lease still counts
                self.assertEqual(len(self.v.log), before)
                self.w.sleep(C.LEASE_S + 1)
                self.assertEqual(self.go(self.controller(queue=None)), "finished")
                self.all_right()

    def test_killed_in_the_middle_of_a_step(self):
        """Dies at the n-th write to R2, wherever that is: between renting and noting it, between publishing and listing."""
        for n in range(1, 60, 4):
            with self.subTest(write=n):
                self.tearDown()
                self.setUp()
                k, real, left = self.controller(), self.c.put, [n]

                class Killed(BaseException):
                    pass

                def put(*a, **kw):
                    left[0] -= 1
                    if left[0] < 0:
                        raise Killed()
                    return real(*a, **kw)
                self.c.put = put
                try:
                    self.ticks(k, 40)
                except Killed:
                    pass
                self.c.put = real
                self.w.sleep(C.LEASE_S + 1)
                self.assertEqual(self.go(self.controller(queue=None if n > 6 else self.queue())), "finished")
                self.all_right()

    def test_instances_work_on_without_a_controller(self):
        self.ticks(self.controller(stock=1.5), 12)
        had = len(self.published())
        for _ in range(90):
            self.w.sleep(20)                                        # half an hour with nobody there
        k = self.controller(queue=None)
        with redirect_stdout(io.StringIO()):
            k.begin()
            k.tick()
        self.assertGreater(len(self.published()), had + 60)         # it was all waiting in R2

    def test_two_controllers(self):
        a = self.controller()
        self.ticks(a, 3)
        b = self.controller()
        with redirect_stdout(io.StringIO()), self.assertRaisesRegex(C.Stop, "another controller"):
            b.begin()
        self.w.now += C.LEASE_S + 1                                 # a slept (a laptop lid), b took over
        with redirect_stdout(io.StringIO()):
            b.begin()
            n = len(self.v.log)
            with self.assertRaises(C.Stop):
                a.tick()
            with self.assertRaises(C.Stop):
                a.save()
        self.assertEqual(len(self.v.log), n)                        # the one that woke up touched nothing

    def test_session_ends_and_goes_on(self):
        self.rows = self.rows * 1 + [{**r, "qid": r["qid"].replace("rid", "yt")} for r in self.rows]
        k = self.controller(hours=0.4, boxes=1)
        self.assertRegex(self.go(k), "^paused")
        self.assertEqual(len(self.v.live), 1)                       # left working
        self.assertEqual(self.go(self.controller(queue=None)), "finished")   # no waiting: the lease was given back
        self.assertEqual(json.loads(self.c.d[BASE + "state-r1.json"])["sessions"], 2)
        self.all_right()

    def test_unknown_instance_with_our_label(self):
        k = self.controller()
        self.ticks(k, 2)
        self.v.log.append({"id": 7, "hourly": 0.0, "t": self.w.now})
        self.v.live[7] = {"label": "r1-t029", "actual_status": "running", "intended_status": "running"}
        self.v.live[8] = {"label": "r2-t001", "actual_status": "running", "intended_status": "running"}
        self.v.live[9] = {"label": "owner's own", "actual_status": "running", "intended_status": "running"}
        with redirect_stdout(io.StringIO()):
            k.tick()
        self.assertNotIn(7, self.v.live)
        self.assertIn(8, self.v.live)
        self.assertIn(9, self.v.live)


class Trouble(Case):
    def test_hosts_that_fail(self):
        for name, odd in (("dies", {"dies": 700}), ("hangs", {"hangs": 400}), ("falls silent", {"mute": 600}), ("never ready", {"never_ready": True, "err": "pip"}),
                          ("sends garbage", {"garbage": True}), ("slow", {"x": 40.0})):
            with self.subTest(name):
                self.tearDown()
                self.setUp()
                self.v.next = [odd]
                self.assertEqual(self.go(self.controller()), "finished")
                self.all_right()
                bad = json.loads(self.c.d[BASE + "state-r1.json"])["badhosts"]
                self.assertEqual(1000 in bad, name not in ("dies", "sends garbage"), name)

    def test_lost_answer_to_a_rental(self):
        self.v.create_error = "lost answer"
        self.assertEqual(self.go(self.controller()), "finished")
        self.all_right()
        self.assertIn("found the instance", self.out)

    def test_offers_that_are_gone(self):
        self.v.create_error = ("gone", 3)
        k = self.controller()
        self.ticks(k, 1)
        self.assertEqual(len(self.v.live), 1)                       # the fourth offer, in the same round
        self.assertEqual(json.loads(self.c.d[BASE + "used.json"]), ["t000"])
        self.w.sleep(400)
        self.assertEqual(self.go(self.controller(queue=None)), "finished")
        self.all_right()

    def test_refused_rentals(self):
        self.v.create_error = "refused"
        k = self.controller()
        self.ticks(k, 15)
        self.assertEqual(self.v.live, {})
        self.v.create_error = None
        self.w.sleep(400)
        self.assertEqual(self.go(self.controller(queue=None)), "finished")
        self.all_right()

    def test_rows_that_fail(self):
        self.v.host = {"fetch_fails": {"rid:5"}, "mumbles": {"rid:7"}}
        self.assertEqual(self.go(self.controller()), "finished")
        self.all_right(missing=2)
        s = json.loads(self.c.d[BASE + "state-r1.json"])
        self.assertEqual(set(s["aside"]), {"rid:5 yi", "rid:7 yi"})
        self.assertEqual(self.status()["transcripts"]["set_aside"], 2)

    def test_strangers_results(self):
        """A host can only deliver what it was asked for, by the model that was asked for."""
        k = self.controller(boxes=1)
        self.ticks(k, 1)
        slot, b = next(iter(k.s["boxes"].items()))
        mine = self.rows[b["has"][0]]
        m = mine["models"][0]
        other = {"he": "yi", "yi": "he"}[m]
        bad = [spoken("rid:999999", "he", 60), spoken(self.rows[-1]["qid"], "yi", 60), spoken(mine["qid"], other, 1800),
               {"qid": "../../x", "model": "he"}, {**spoken(mine["qid"], m, 1800), "segs": [[5, 2, "x", 0, 0, 0, 0, [0, 1, 1]]], "words": 1}]
        self.w.hosts[0].out = bad
        self.w.hosts[0].send()
        with redirect_stdout(io.StringIO()):
            k.ingest(slot, b)
        self.assertEqual(self.published(), [])
        self.w.hosts[0].out = [spoken(mine["qid"], m, 1800)]
        self.w.hosts[0].odd["versions"] = {"models": {m: ["x/y", "0" * 40]}}
        self.w.hosts[0].send()
        with redirect_stdout(io.StringIO()):
            k.ingest(slot, b)
        self.assertEqual(self.published(), [])                      # another model revision

    def test_r2_out_of_reach_for_a_while(self):
        k = self.controller()
        real = self.c.put

        def put(*a, **kw):
            if 1_800_001_000 < self.w.now < 1_800_001_120:
                raise B.CannotRun("R2 cannot be reached (Test).")
            return real(*a, **kw)
        self.c.put = put
        self.assertEqual(self.go(k), "finished")
        self.all_right()

    def test_published_before_a_crash(self):
        """A file that is already there is never replaced; it is listed as it is."""
        k = self.controller()
        self.ticks(k, 9)
        self.assertGreater(self.c.adds, 0)
        first = {x: self.c.d[x] for x in self.published()}
        self.w.sleep(400)
        self.go(self.controller(queue=None))
        self.assertEqual(first, {x: self.c.d[x] for x in first})
        self.all_right()


class Money(Case):
    def test_never_under_the_kept_dollar(self):
        self.rows = [{**r, "qid": f"rid:{i}", "dur": 7200} for i, r in enumerate(self.rows * 10, 1)]     # 8,000 hours
        for credit, keep in ((2.0, 1.0), (3.1, 1.0), (4.0, 2.5)):
            with self.subTest(credit=credit):
                self.w, self.c = World(), FakeCloud()
                self.v = FakeVast(self.w, self.c, credit=credit)
                self.bundle["exp"] = self.w.now + 5 * 86400
                self.assertRegex(self.go(self.controller(keep=keep)), "^stopped: ")
                self.assertGreaterEqual(self.v.balance(), keep)
                self.assertLess(self.v.balance(), keep + 0.7)       # and it does use what it may
                self.assertEqual(self.v.live, {})

    def test_spending_limit_of_the_run(self):
        self.rows = [{**r, "qid": f"rid:{i}", "dur": 7200} for i, r in enumerate(self.rows * 5, 1)]
        self.assertRegex(self.go(self.controller(spend=1.5)), "^stopped: ")
        self.assertLessEqual(self.v.bill(), 1.5)
        self.assertEqual(self.v.live, {})

    def test_worst_case_counts_before_renting(self):
        now = 1000.0
        live = [{"hourly": 0.2, "t_limit": now + 36000, "net": 0.1}] * 5
        self.assertAlmostEqual(P.committed(live, now), 5 * (0.2 * 10.25 + 0.1))
        self.assertEqual(P.affordable_life(11.7, 1.0, live, 0.2, 0.1, now, 40000), 0.0)
        one = P.affordable_life(4.0, 1.0, [], 0.2, 0.1, now, 40000)
        self.assertAlmostEqual(one, min(40000, 2.9 / 0.2 * 3600 - 900))
        self.assertEqual(P.affordable_life(50.0, 1.0, [], 0.2, 0.1, now, 40000), 40000)
        self.assertEqual(P.affordable_life(50.0, 1.0, [], 0.2, 0.1, now, 40000, spent_left=0.1), 0.0)

    def test_too_many_boxes_asked(self):
        self.go(self.controller(boxes=50))
        self.assertLessEqual(len({b["id"] for b in self.v.log if b["t"] < self.v.log[0]["t"] + 600}), C.MAX_BOXES)

    def test_dear_offers_are_left(self):
        k = self.controller(max_1000h=0.3)
        self.ticks(k, 3)
        self.assertEqual(self.v.log, [])


class Telling(Case):
    def test_stop_on_request(self):
        k = self.controller()
        real, n = self.w.sleep, [0]

        def sleep(s):
            n[0] += 1
            if n[0] == 40:
                self.c.d[BASE + "control.json"] = b'{"want": "stop"}'
            real(s)
        k.sleep = sleep
        self.assertEqual(self.go(k), "stopped on request")
        self.assertEqual(self.v.live, {})
        self.assertEqual(len(self.published()), len(self.manifest()))
        self.assertEqual(self.go(self.controller(queue=None)), "finished")     # and `run` goes on from there
        self.all_right()

    def test_status_says_nothing_private(self):
        self.v.next = [{"never_ready": True, "err": "Could not reach https://abc.r2.cloudflarestorage.com/x?X-Amz-Signature=0123456789abcdef"
                        "0123456789abcdef from 203.0.113.9:4022 as root@host in /root/.cache/huggingface/hub id 67351234"}]
        self.go(self.controller())
        text = self.c.d[C.PUB + "status.json"].decode()
        self.assertIn("did not get ready", text)
        for bad in ("http", "203.0", "root@", "/root", "67351234", "abcdef", "t000", "scr/", "machine"):
            self.assertNotIn(bad, text)

    def test_other_queue_under_the_same_name(self):
        self.ticks(self.controller(), 1)
        self.w.sleep(400)
        whole = self.rows
        self.rows = self.rows[:-1]
        k = self.controller()
        with redirect_stdout(io.StringIO()) as out:
            k.begin()
        self.assertIn("keeps the queue it began with", out.getvalue())
        self.assertEqual(len(k.rows), len(whole))

    def test_later_sessions(self):
        """Each goes on after the last one until the run is over, and then does nothing."""
        ends = []
        for i in range(6):
            ends.append(self.go(self.controller(hours=0.35, boxes=1, goon=True)))
        self.assertRegex(ends[0], "^paused")
        self.assertIn("finished", ends)
        self.assertEqual(set(ends[ends.index("finished"):]), {"finished"})
        n = json.loads(self.c.d[BASE + "state-r1.json"])["sessions"]
        self.assertEqual(n, ends.index("finished") + 1)             # the idle ones after it changed nothing
        self.all_right()

    def test_a_stop_holds_for_later_sessions_but_not_for_a_person(self):
        self.ticks(self.controller(), 5)
        self.c.d[BASE + "control.json"] = b'{"want": "stop"}'
        self.w.sleep(20)
        self.assertEqual(self.go(self.controller(goon=True)), "stopped on request")   # it waited for the dead one's lease
        self.assertEqual(self.v.live, {})
        n = len(self.v.log)
        self.assertEqual(self.go(self.controller(goon=True)), "stopped on request")
        self.assertEqual(len(self.v.log), n)
        self.assertEqual(self.go(self.controller()), "finished")
        self.all_right()

    def test_cancelled(self):
        k = self.controller()
        real, n = self.v.balance, [0]

        def balance():
            n[0] += 1
            if n[0] == 9:
                raise KeyboardInterrupt
            return real()
        self.v.balance = balance
        self.assertRegex(self.go(k), "^interrupted")
        self.assertEqual(self.go(self.controller(goon=True)), "finished")       # no waiting: it left in order
        self.all_right()

    def test_the_session_never_comes_back(self):
        """Instances work off what they have, send it, and end; nothing is lost, and little is paid for nothing."""
        self.rows = [{**r, "qid": f"rid:{i}"} for i, r in enumerate(self.rows * 40, 1)]        # 8,000 hours
        self.v.credit0 = 30.0
        self.ticks(self.controller(stock=6.0), 60)
        self.assertEqual(len(self.v.live), 6)
        for _ in range(12 * 90):
            self.w.sleep(40)                                        # twelve hours
        self.assertEqual(self.v.live, {})
        work = sum(b["hourly"] * h / 3600 for b, h in ((b, b["end"] - b["t"]) for b in self.v.log))
        k = self.controller(goon=True, stock=6.0)
        with redirect_stdout(io.StringIO()):
            k.begin()
            k.tick()
        done = sum(self.rows[k.index[q]]["dur"] for q, _ in k.done) / 3600
        self.assertGreater(done, 6 * 240 * 5.5)                     # almost six hours of each instance
        self.assertLess(1000 * work / done, 0.95)                   # $ per 1,000 h: hardly dearer than with a controller


class Agent(unittest.TestCase):
    """The host's side, with its network calls replaced by a dict."""
    def setUp(self):
        self.tmp, self.net, self.now = tempfile.mkdtemp(), {}, [1000.0]
        self.real = A.http
        A.http = self.http
        self.fail_puts = 0
        os.makedirs(os.path.join(self.tmp, "out"))

    def tearDown(self):
        A.http = self.real
        shutil.rmtree(self.tmp)

    def http(self, method, url, data=None, timeout=60):
        if method == "GET":
            return (200, self.net[url], "") if url in self.net else (404, b"", "")
        if self.fail_puts:
            self.fail_puts -= 1
            return 0, b"", ""
        self.net[url] = data
        return 200, b"", hashlib.md5(data).hexdigest()

    def agent(self):
        boot = {"pieces": [f"g{i}" for i in range(5)], "parts": [f"p{i}" for i in range(5)], "hb": "hb", "limit_epoch": 9e9,
                "starve_s": 600, "linger_s": 600}
        return A.Agent(boot, self.tmp, lambda s: self.now.__setitem__(0, self.now[0] + s), lambda: self.now[0])

    def write(self, name, *rows):
        with open(os.path.join(self.tmp, "out", name), "a", encoding="utf-8") as f:
            f.writelines(json.dumps(r) + "\n" for r in rows)

    def test_pieces_in_and_parts_out(self):
        a = self.agent()
        self.net["g0"] = gzip.compress(json.dumps({"rows": [{"qid": "rid:1", "models": ["he", "yi"]}], "end": False}).encode())
        a.poll_pieces()
        self.assertEqual((a.pieces, a.queued, a.end), (1, 2, False))
        self.net["g1"] = gzip.compress(json.dumps({"rows": [], "end": True}).encode())
        a.poll_pieces()
        self.assertTrue(a.end and os.path.exists(os.path.join(self.tmp, "queue", "END")))
        self.write("bulk.jsonl", {"qid": "rid:1", "model": "he", "dur": 60})
        with open(os.path.join(self.tmp, "out", "bulk.jsonl"), "a", encoding="utf-8") as f:
            f.write('{"qid": "rid:1", "mod')                       # still being written
        self.write("fails.jsonl", {"qid": "rid:2", "err": "fetch"})
        self.assertTrue(a.send(force=True))
        got = [json.loads(x) for x in gzip.decompress(self.net["p0"]).splitlines()]
        self.assertEqual([x.get("qid") for x in got], [None, "rid:1", "rid:2"])
        self.assertEqual((a.done, a.audio_s), (2, 60))
        self.assertTrue(a.send(force=True))
        self.assertNotIn("p1", self.net)

    def test_a_lost_upload_is_sent_again_and_nothing_twice(self):
        a = self.agent()
        self.write("bulk.jsonl", {"qid": "rid:1", "model": "he", "dur": 60})
        self.fail_puts = 6
        self.assertFalse(a.send(force=True))
        self.assertTrue(a.send(force=True))
        b = self.agent()                                            # the container was restarted
        self.assertEqual((b.parts, b.done), (1, 1))
        self.write("bulk.jsonl", {"qid": "rid:3", "model": "he", "dur": 60})
        self.assertTrue(b.send(force=True))
        self.assertEqual(json.loads(gzip.decompress(self.net["p1"]).splitlines()[1])["qid"], "rid:3")

    def test_ends_by_itself_without_a_controller(self):
        a = self.agent()
        a.stage = "working"
        a.worker = types.SimpleNamespace(poll=lambda: 0 if a.end else None)
        open(os.path.join(self.tmp, "DONE"), "w").close()
        os.makedirs(os.path.join(self.tmp, "queue"))
        with redirect_stdout(io.StringIO()):
            self.assertEqual(a.run(), "everything sent, controller silent")
        self.assertLess(self.now[0], 1000 + 600 + 600 + 60)

    def test_a_hung_worker_does_not_keep_it_alive(self):
        a = self.agent()
        a.stage, a.queued, dead = "working", 5, []
        a.worker = types.SimpleNamespace(poll=lambda: -9 if dead else None, kill=lambda: dead.append(1))
        with redirect_stdout(io.StringIO()):
            self.assertEqual(a.run(), "everything sent, controller silent")
        self.assertIn("hung", json.loads(self.net["hb"])["err"])
        self.assertLess(self.now[0], 1000 + 1200 + 600 + 60)

    def test_unsent_results_keep_it_alive(self):
        a = self.agent()
        a.stage = "working"
        a.b["limit_epoch"] = 9000.0
        a.worker = types.SimpleNamespace(poll=lambda: 0 if a.end else None)
        open(os.path.join(self.tmp, "DONE"), "w").close()
        self.write("bulk.jsonl", {"qid": "rid:1", "model": "he", "dur": 60})
        self.fail_puts = 10 ** 6
        with redirect_stdout(io.StringIO()):
            self.assertEqual(a.run(), "limit")

    def test_stream_rows(self):
        q = os.path.join(self.tmp, "queue")
        os.makedirs(q)
        steps = [lambda: self.piece(q, 0, 2), lambda: self.piece(q, 1, 1), lambda: open(os.path.join(q, "END"), "w").close()]
        with redirect_stdout(io.StringIO()):
            got = list(W.stream_rows(self.tmp, 9e12, sleep=lambda s: steps.pop(0)()))
        self.assertEqual([r["n"] for r in got], [0, 0, 1])

    @staticmethod
    def piece(q, k, n):
        with open(os.path.join(q, f"{k:05d}.jsonl"), "w", encoding="utf-8") as f:
            f.writelines(json.dumps({"n": k}) + "\n" for _ in range(n))


class Output(unittest.TestCase):
    """What is printed may be read by others."""
    def test_errors_carry_no_secrets(self):
        secret = ("https://acc123.r2.cloudflarestorage.com/chassidus/transcripts/_run/0123456789abcdef0123456789abcdef01234567/in/x?"
                  "X-Amz-Signature=abcdef0123456789abcdef0123456789")
        for e in (OSError(f"cannot open {secret}"), KeyError(secret), RuntimeError("203.0.113.7:22 said no to 9f8e7d6c5b4a39281706f5e4d3c2"),
                  ValueError("bad line: TRANSCRIPTS_RUN=" + "A" * 80)):
            with redirect_stdout(io.StringIO()) as out:
                try:
                    raise e
                except Exception as x:  # noqa: BLE001
                    C.tell(x)
            t = out.getvalue()
            self.assertIn(type(e).__name__, t)
            self.assertIn("test_controller.py:", t)
            for bad in ("cloudflarestorage", "Signature", "0123456789abcdef", "203.0", "9f8e7d", "AAAA"):
                self.assertNotIn(bad, t)

    def test_main_never_shows_a_traceback(self):
        os.environ["TRANSCRIPTS_RUN"] = "not a bundle"
        try:
            with redirect_stdout(io.StringIO()) as out:
                self.assertEqual(C.main(["check", "--run", "r1"]), 1)
        finally:
            del os.environ["TRANSCRIPTS_RUN"]
        self.assertIn("not a whole bundle", out.getvalue())
        self.assertNotIn("Traceback", out.getvalue())


class Credentials(unittest.TestCase):
    def test_bundle_rebuilds_the_same_credentials_and_hides_the_key(self):
        b = r2temp.make("https://acc.r2.cloudflarestorage.com", "AKID", "LONG-LIVED-SECRET", "VASTKEY", 1000, 6, 3, "ab")
        text = json.dumps(b)
        self.assertNotIn("LONG-LIVED-SECRET", text)
        self.assertEqual((b["exp"], sorted(b["slots"])), (1000 + 6 * 86400, ["ab000", "ab001", "ab002"]))
        c, s = r2temp.credential(b, "control"), r2temp.credential(b, "slot", "ab001")
        self.assertNotEqual(c["aws_secret_access_key"], s["aws_secret_access_key"])
        cl = r2temp.claims(b, "control")
        self.assertEqual(cl["paths"]["prefixPaths"], ["transcripts/"])
        self.assertFalse([x for x in cl["actions"] if "Delete" in x])
        sl = r2temp.claims(b, "slot", "ab001")
        self.assertEqual(sl["paths"]["prefixPaths"], [f"transcripts/_run/{b['scratch']}/in/ab001/"])
        self.assertEqual(sorted(sl["actions"]), ["GetObject", "PutObject"])
        self.assertNotIn("VASTKEY", b["scratch"])

    def test_no_secret_in_what_travels(self):
        for f in ("worker.py", "agent.py"):
            with open(os.path.join(HERE, f), encoding="utf-8") as h:
                s = h.read()
            for bad in ("VAST_API_KEY", "vast.env", "r2.env", "kaggle", "AWS_", "TRANSCRIPTS_RUN"):
                self.assertNotIn(bad, s, f)

    def test_clean(self):
        self.assertEqual(C.clean("see https://a.b/c?d=e now"), "see <link> now")
        self.assertNotIn("10.0.0.1", C.clean("10.0.0.1:22 refused"))


if __name__ == "__main__":
    unittest.main()
