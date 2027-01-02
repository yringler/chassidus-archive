"""Tests of the rental runner's pure logic: python -P transcripts/scripts/vast/test_vast.py (no network)."""
import io
import os
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plan as P  # noqa: E402

OFFER = {"id": 9, "dph_base": 0.10, "storage_cost": 0.73, "inet_down_cost": 0.002, "inet_up_cost": 0.01}


class FakeApi:
    """An API that can fail to answer a destroy, or to list, a number of times."""
    def __init__(self, destroy_fails=0, list_fails=0, ghost=0):
        self.live, self.destroy_fails, self.list_fails, self.ghost, self.calls = set(), destroy_fails, list_fails, ghost, 0

    def create(self, offer_id, body):
        self.live.add(77)
        return 77

    def destroy(self, iid):
        self.calls += 1
        if self.destroy_fails:
            self.destroy_fails -= 1
            raise OSError("network")
        self.live.discard(iid)

    def instances(self):
        if self.list_fails:
            self.list_fails -= 1
            raise OSError("network")
        return [{"id": i} for i in self.live]


def rental(api, log, on_open=lambda i: None):
    return P.Rental(api, OFFER, {}, on_open, lambda iid, gone: log.append((iid, gone)), sleep=lambda s: None)


class Teardown(unittest.TestCase):
    def test_destroyed_after_success(self):
        api, log = FakeApi(), []
        with rental(api, log) as iid:
            self.assertEqual(iid, 77)
        self.assertEqual((api.live, log), (set(), [(77, True)]))

    def test_destroyed_after_error_and_interrupt(self):
        for exc in (RuntimeError, KeyboardInterrupt, SystemExit):
            api, log = FakeApi(), []
            with self.assertRaises(exc):
                with rental(api, log):
                    raise exc()
            self.assertEqual((api.live, log), (set(), [(77, True)]))

    def test_destroyed_when_on_open_fails(self):
        api, log = FakeApi(), []

        def boom(iid):
            raise OSError("no watchdog")
        with self.assertRaises(OSError):
            with rental(api, log, boom):
                self.fail("the body must not run without a watchdog")
        self.assertEqual((api.live, log), (set(), [(77, True)]))

    def test_keeps_trying(self):
        api, log = FakeApi(destroy_fails=3, list_fails=2), []
        with rental(api, log):
            pass
        self.assertEqual(log, [(77, True)])
        self.assertGreaterEqual(api.calls, 4)

    def test_reports_failure_honestly(self):
        api, log = FakeApi(destroy_fails=99), []
        with rental(api, log):
            pass
        self.assertEqual(log, [(77, False)])

    def test_onstart_arms_the_timer_first(self):
        s = P.onstart(720, "\necho setup\n")
        self.assertLess(s.index("limit.py"), s.index("echo setup"))
        self.assertIn("limit = 720", s)
        self.assertIn("CONTAINER_API_KEY", s)
        code = s.split("<<'PY'\n")[1].split("\nPY\n")[0]
        compile(code, "limit.py", "exec")


class Money(unittest.TestCase):
    def test_costs(self):
        self.assertAlmostEqual(P.hourly(OFFER, 100), 0.10 + 0.1)
        self.assertAlmostEqual(P.worst_case(OFFER, 100, 2, 10, 1), 0.4 + 0.02 + 0.01)
        self.assertAlmostEqual(P.per_1000h(OFFER, 200, 100, 0.03), 1.0 + 0.06 + 0.002)

    def test_value(self):
        self.assertAlmostEqual(P.blended((100, 100, 100)), 100)
        self.assertAlmostEqual(P.blended((200, 100, 1), (0.5, 0.5, 0)), 400 / 3)
        self.assertIsNone(P.value({**OFFER, "gpu_name": "GTX 1"}, 20))
        self.assertLess(P.value({**OFFER, "gpu_name": "RTX 5090"}, 20), P.value({**OFFER, "gpu_name": "RTX 4060"}, 20))

    def test_too_dear(self):
        self.assertFalse(P.too_dear(0.2, 0, 100, 1.0))                  # still warming up
        self.assertFalse(P.too_dear(0.2, 250 * 600, 600, 1.0))          # 250x at $0.20 = $0.80
        self.assertTrue(P.too_dear(0.2, 150 * 600, 600, 1.0))           # 150x = $1.33
        self.assertTrue(P.too_dear(0.2, 0, 600, 1.0))                   # nothing came at all
        self.assertFalse(P.too_dear(0.2, 1, 600, None))

    def test_cap(self):
        led = P.ledger_state([
            {"event": "open", "id": 1, "t_open": 1, "worst": 2.0}, {"event": "close", "id": 1, "cost": 0.5},
            {"event": "open", "id": 2, "t_open": 2, "worst": 1.0}])
        b = P.Budget(5, 25, led)
        self.assertEqual((b.spent(), b.committed(), b.left()), (0.5, 1.0, 3.5))
        b.check(3.5)
        with self.assertRaises(P.CapExceeded):
            b.check(3.51)

    def test_cap_believes_the_worse_of_ledger_and_balance(self):
        b = P.Budget(5, 25, [{"id": 1, "cost": 0.5, "worst": 1}])
        self.assertEqual(b.spent(20.5), 4.5)
        with self.assertRaises(P.CapExceeded):
            b.check(0.6, 20.5)

    def test_cannot_outspend_the_account(self):
        with self.assertRaises(P.CapExceeded):
            P.Budget(100, 25).check(3, 2.5)

    def test_instance_cost(self):
        r = {"hourly": 0.2, "t_open": 0, "down_cost": 0.01, "up_cost": 0.1}
        self.assertAlmostEqual(P.instance_cost(r, 1800, 5, 1), 0.1 + 0.05 + 0.1)

    def test_usable(self):
        o = dict(reliability2=.99, cpu_cores_effective=8, inet_down=500, inet_down_cost=.002, cuda_max_good=12.8,
                 duration=1e6, disk_space=100, direct_port_count=3, gpu_ram=12288)
        self.assertTrue(P.usable(o))
        for k, v in (("reliability2", .9), ("cpu_cores_effective", 2), ("inet_down", 50), ("inet_down_cost", .05),
                     ("cuda_max_good", 11.8), ("duration", 60), ("direct_port_count", 0), ("gpu_ram", 6000)):
            self.assertFalse(P.usable({**o, k: v}), k)


class Queue(unittest.TestCase):
    Q = [{"qid": "a", "dur": 100, "models": ["he", "yi"], "url": "https://x.org/1.mp3"},
         {"qid": "b", "dur": 100, "models": ["yi"], "url": "https://slow.org/2.mp3"},
         {"qid": "c", "dur": 100, "models": ["en"], "url": "https://x.org/3.mp3"}]

    def test_resume(self):
        done = P.done_keys([{"qid": "a", "model": "he", "segs": []}, {"qid": "b", "err": "fetch"},
                            {"qid": "b", "model": "yi", "err": "gpu"}, {"qid": "c", "model": "en"}])
        left = P.pending(self.Q, done)
        self.assertEqual([(r["qid"], r["models"]) for r in left], [("a", ["yi"]), ("b", ["yi"])])
        self.assertEqual(self.Q[0]["models"], ["he", "yi"])

    def test_shard(self):
        q = [{"qid": str(i), "dur": 60, "models": ["he"]} for i in range(90)]
        s = P.shard(q, [2, 1])
        self.assertEqual([len(x) for x in s], [60, 30])
        self.assertEqual(sorted(int(r["qid"]) for x in s for r in x), list(range(90)))
        self.assertEqual([int(r["qid"]) for r in s[0]], sorted(int(r["qid"]) for r in s[0]))

    def test_host_split(self):
        h = P.host_split(self.Q, {"slow.org"})
        self.assertEqual([r["qid"] for r in h["slow.org"]], ["b"])
        self.assertEqual([r["qid"] for r in h[None]], ["a", "c"])


class BulkQueue(unittest.TestCase):
    """On the committed data: each recording once, in its longest version."""
    @classmethod
    def setUpClass(cls):
        import bulk_queue as B
        cls.B, cls.rows = B, B.rows()

    def test_once(self):
        q = [r["qid"] for r in self.rows]
        self.assertEqual(len(q), len(set(q)))
        import sources
        by = sources.by_qid()
        self.assertFalse([x for x in q if (by.get(x) or {}).get("copy_of")])
        self.assertFalse([x for x in q if (by.get(x) or {}).get("niggun") or (by.get(x) or {}).get("gone")])
        self.assertIn("cn:6071", q)           # the longer version
        self.assertNotIn("rid:12464", q)      # what it holds
        self.assertFalse(set(q) & self.B.not_counted())

    def test_models(self):
        for r in self.rows:
            self.assertEqual(r["models"], [r["lang"]] if r["lang"] and r["why"] != "held" else ["he", "yi"])
            self.assertTrue(r["url"].startswith("https://"))

    def test_order(self):
        s = self.B.sort_queue(self.rows)
        why = [r["why"] for r in s]
        self.assertEqual(why, sorted(why, key=self.B.ORDER.index))

    def test_named(self):
        with redirect_stdout(io.StringIO()):
            r1, hm, yk = (self.B.named(x) for x in ("r1", "hm", "yk"))
        heichal = lambda r: self.B.host(r["url"]) == "media.heichalapp.com"  # noqa: E731
        self.assertEqual({r["qid"] for r in r1}, {r["qid"] for r in self.rows if not heichal(r)})
        self.assertEqual({r["qid"] for r in hm}, {r["qid"] for r in self.rows if heichal(r)})
        self.assertEqual({r["qid"] for r in yk}, {r["qid"] for r in self.rows if r["qid"].startswith("yk:")})
        self.assertTrue(yk)
        for r in yk:
            self.assertRegex(r["qid"], r"^yk:\d+$")
            self.assertTrue(r["url"].startswith("https://chassidus.torahlearningtools.com/yoelchazara/"))
        self.assertEqual([r["qid"] for r in yk if r["models"] != ["yi"] and not r["lang"]], [])
        with self.assertRaises(SystemExit):
            self.B.named("yt")

    def test_new(self):
        """The run `new`: only what has no transcript by its own language's model, and only the models asked for."""
        have, applied = {}, {}
        for f in self.B.sources.jsonl("transcripts/data/files/*/*.jsonl"):
            if not f["partial"] and f["uploaded"]:
                have.setdefault(f["qid"], set()).add(f["lang"])
        for r in self.B.sources.jsonl("transcripts/data/lang/*.jsonl"):
            applied[r["qid"]] = r.get("applied_lang")
        with redirect_stdout(io.StringIO()):
            new, some = self.B.named("new"), self.B.named("new", ("he", "en"))
        self.assertEqual(len({r["qid"] for r in new}), len(new))
        for r in new:
            self.assertFalse(set(r["models"]) & have.get(r["qid"], set()))
            if applied.get(r["qid"]):
                self.assertEqual(r["models"], [applied[r["qid"]]])
        got = {r["qid"] for r in new}
        self.assertEqual([r["qid"] for r in self.rows if r["qid"] not in have and r["qid"] not in got], [])
        self.assertEqual({r["qid"] for r in some}, {r["qid"] for r in new if r["models"] != ["yi"]})

    def test_english_in_hebrew(self):
        """The run `enhe`: for the Hebrew model only, classes settled as English that have an English transcript and no Hebrew one."""
        have = {}
        for f in self.B.sources.jsonl("transcripts/data/files/*/*.jsonl"):
            if not f["partial"] and f["uploaded"]:
                have.setdefault(f["qid"], set()).add(f["lang"])
        settled = {t["qid"]: t["lang"] for t in self.B.sources.targets() if t["lang"]}
        settled |= {r["qid"]: r["applied_lang"] for r in self.B.sources.jsonl("transcripts/data/lang/*.jsonl") if r.get("applied_lang")}
        with redirect_stdout(io.StringIO()):
            rs = self.B.named("enhe")
        self.assertEqual(len({r["qid"] for r in rs}), len(rs))
        for r in rs:
            self.assertEqual((r["models"], settled.get(r["qid"])), (["he"], "en"))
            self.assertIn("en", have[r["qid"]])
            self.assertNotIn("he", have[r["qid"]])

    def test_yk_is_published_and_adopted(self):
        """A yk recording's way after the queue: the kept file, its R2 key, the manifest row, adopt's test of that row."""
        import raw_reader
        import records as R
        import store as S
        import worker as W
        row = next(r for r in self.rows if r["src"] == "yk")
        m = row["models"][0]
        w = {"qid": row["qid"], "model": m, "dur": 10.0, "speech": 2.0, "chunks": 1, "loops": 0, "fixed": 0, "words": 1,
             "avg_logprob": -0.1, "audio": {"bytes": 5, "sha256": "0" * 64},
             "segs": [[0.0, 1.0, "word", -0.1, 0.0, 1.0, 0, [0, 50, 90]]]}
        rec = R.record(w, {**W.DEFAULT_CFG, "align": True}, {"models": {m: ["repo", W.REVISIONS[m]]}},
                       {row["qid"]: row["url"]})
        with tempfile.TemporaryDirectory() as d:
            raw = raw_reader.read(R.save(d, rec))
            data = S.document(raw)
            out = {**S.row_of(raw, data, S.gz(data), None, 0.0, []), "uploaded": "2026-12-23T00:00:00Z"}
            self.assertEqual(out["r2_key"].split("/")[:3], ["transcripts", "yk", row["qid"].split(":")[1]])
            self.assertTrue(S.sound_row(out))
            S.save(d, "yk", [{**out, "n": 1}])
            self.assertEqual(S.load(d)["yk"], [{**out, "n": 1}])


class Worker(unittest.TestCase):
    def test_glue_keeps_every_clip(self):
        import numpy as np
        import worker as W
        sr = 16000
        clips = [{"start": a * sr, "end": b * sr} for a, b in ((0, 10), (12, 25), (30, 40), (41, 60), (70, 75))]
        audio = np.arange(80 * sr, dtype=np.float32)
        chunks, meta = W.glue(audio, clips)
        self.assertEqual([len(m["segments"]) for m in meta], [2, 2, 1])
        self.assertEqual([m["offset"] for m in meta], [0, 23, 52])
        self.assertTrue(all(len(c) <= 30 * sr for c in chunks))
        self.assertEqual(chunks[1][0], 30 * sr)
        self.assertEqual(W.glue(audio, []), ([], []))
        chunks, meta = W.glue(audio, [{"start": 0, "end": 70 * sr}])       # nothing past the 30th second is lost
        self.assertEqual([len(c) // sr for c in chunks], [30, 30, 10])
        self.assertEqual([m["offset"] for m in meta], [0, 30, 60])

    META = {"offset": 100.0, "segments": [{"start": 0, "end": 10 * 16000}, {"start": 200 * 16000, "end": 215 * 16000}]}

    def test_word_times_never_cross_a_removed_pause(self):
        """The chunk is 0-10 s and 200-215 s of the file, glued. Before, a phrase could run from 9 s to 201 s."""
        import worker as W
        ws = [{"word": w, "start": 100 + a, "end": 100 + b, "probability": 0.5} for w, a, b in
              ((" one", 8, 9), (" two", 9, 10.4), (" three", 10.4, 11), (" four", 11, 12))]
        f = W.to_file_times(ws, self.META)
        self.assertEqual([(w["start"], round(w["end"], 1)) for w in f], [(8, 9), (9, 10), (200.4, 201), (201, 202)])
        p = W.phrases(W.tokens(f))
        self.assertEqual([[t[0] for t in x] for x in p], [["one", "two"], ["three", "four"]])
        f = W.to_file_times([{"word": " la", "start": 100.0, "end": 109.0}, {"word": " la", "start": 109.0, "end": 110.0}], self.META)
        self.assertEqual([(w["start"], w["end"]) for w in f], [(0, 4), (9, 10)])      # a sung word does not fill the pause

    def test_tokens_join_whisper_pieces(self):
        import worker as W
        ws = [{"word": w, "start": i, "end": i + 1, "probability": 0.1 * i} for i, w in enumerate((" \"So", "-and", "-so", ", yes", "."))]
        self.assertEqual([[t[0], t[1], t[2]] for t in W.tokens(ws)], [['"So-and-so,', 0, 4], ["yes.", 3, 5]])

    def test_phrases(self):
        import worker as W
        text = "So, now we begin. The Rebbe says here, in the name of the Baal Shem Tov, that every thing"
        ts = [[w, i * 0.5, i * 0.5 + 0.5, 1.0] for i, w in enumerate(text.split())]
        p = W.phrases(ts)
        self.assertEqual(" ".join(t[0] for x in p for t in x), text)
        self.assertEqual([t[0] for t in p[0]], ["So,", "now", "we", "begin."])
        self.assertTrue(all(x[-1][2] - x[0][1] <= 12.5 for x in W.phrases([["x", i / 2, i / 2 + 0.5, 1] for i in range(99)])))
        self.assertEqual(W.phrases([]), [])

    def test_odd_rate(self):
        import worker as W
        self.assertTrue(W.odd_rate(4, 40))
        self.assertTrue(W.odd_rate(30, 1.0))
        self.assertFalse(W.odd_rate(12, 4))
        self.assertFalse(W.odd_rate(1, 0.1))

    def test_hum(self):
        import numpy as np
        import worker as W
        t = np.arange(16000 * 90) / 16000
        voice = (0.05 * np.sin(2 * np.pi * 300 * t)).astype(np.float32)
        hum = voice + (0.3 * np.sin(2 * np.pi * 50 * t) - 0.06).astype(np.float32)
        self.assertLess(W.hum_share(voice), 0.01)
        self.assertGreater(W.hum_share(hum), 0.9)
        self.assertLess(float(np.abs(W.high_pass(hum) - voice)[16000: -16000].max()), 0.03)   # the voice is untouched

    def test_dropped(self):
        import numpy as np
        import worker as W
        sr = 16000
        a = np.full(100 * sr, 0.1, np.float32)
        a[60 * sr: 80 * sr] = 0.0001                   # quiet: stays dropped
        clips = [{"start": 40 * sr, "end": 60 * sr}, {"start": 80 * sr, "end": 95 * sr}]
        self.assertEqual([(c["start"] // sr, c["end"] // sr) for c in W.dropped(a, clips)], [(0, 30), (30, 40)])
        chunks, meta = W.glue(a, sorted([*clips, *W.dropped(a, clips)], key=lambda c: c["start"]))
        self.assertEqual([m["gap"] for m in meta], [True, True, False, False])

    def test_loops(self):
        import worker as W
        self.assertTrue(W.is_loop("\u05e8\u05e2\u05d3\u05df " * 60))
        self.assertTrue(W.is_loop("or Lema'i Lema'i Lema'i Lema'i Lema'i Lema'i Lema'i Lema'i Lema'i"))
        # ordinary Yiddish and Hebrew that Whisper's UTF-8 test (> 2.4) would call loops
        yi = ("אבער איין דארפן אנסטן וואס מיר קענען איין, ווען מ'איז געווען אזא וועג וועט זיין מוסי פון הולך, און מארגן "
              "מ'קענען מצליח זיין איטן היכט אויף די נעכטיגע ליכט, און מארגן וועט מען גיין ווייטער אין דעם זעלבן וועג")
        self.assertFalse(W.is_loop(yi))
        self.assertFalse(W.is_loop("The Alter Rebbe explains in Tanya that every Jew has two souls."))
        self.assertFalse(W.is_loop("כן כן"))

    def test_ascii_url(self):
        import worker as W
        self.assertEqual(W.ascii_url("https://x.org/א b%20c.mp3?v=1"), "https://x.org/%D7%90%20b%20c.mp3?v=1")

    def test_no_secrets_travel(self):
        """The files that go to an instance name no credential of ours."""
        here = os.path.dirname(os.path.abspath(__file__))
        with open(os.path.join(here, "worker.py"), encoding="utf-8") as f:
            s = f.read()
        for bad in ("VAST_API_KEY", "vast.env", "r2.env", "kaggle", "AWS_"):
            self.assertNotIn(bad, s)


class Records(unittest.TestCase):
    CFG = {"compute": "float16", "beam": 5, "batch": 16, "vad": True, "ts": False, "align": True, "repair": True, "limit_s": None}
    ROW = {"qid": "rid:1005799", "model": "yi", "dur": 60.0, "speech": 50.0, "chunks": 2, "loops": 1, "fixed": 1, "words": 3,
           "avg_logprob": -0.2, "at": 1797950000, "audio": {"bytes": 9, "sha256": "ab"},
           "segs": [[0.0, 30.0, "דער \u05e8\u05d1\u05d9", -0.2, 0.1, 1.0, 0, [0, 50, 90, 60, 40, 80]],
                    [31.0, 60.0, "זאגט", -0.2, 0.1, 1.0, 3, []]]}

    def test_round_trip_and_never_overwrites(self):
        import tempfile

        import records as R
        with tempfile.TemporaryDirectory() as d:
            rec = R.record(self.ROW, self.CFG, {"models": {"yi": ["x/y", "abc"]}}, {"rid:1005799": "https://x.org/a.mp3"})
            p = R.save(d, rec)
            self.assertTrue(p.replace("\\", "/").endswith("recordings/rid/1005799/yi-fp16-beam5-b16-vad2-words-repair.json"))
            self.assertEqual(R.check(p), rec)
            R.save(d, {**rec, "words": 99})
            self.assertEqual(R.check(p)["words"], 3)
            with self.assertRaises(ValueError):      # a word without its time
                R.check(R.save(d + "/2", {**rec, "segments": [rec["segments"][0][:7] + [[0, 50, 90]], rec["segments"][1]]}))
            q = [{"qid": "rid:1005799", "models": ["he", "yi"]}]
            self.assertEqual(R.done(d, q, R.settings_id(self.CFG)), {("rid:1005799", "yi")})
            self.assertEqual(R.done(d, q, "other"), set())
            with open(p, "a", encoding="utf-8") as f:
                f.write("x")
            with self.assertRaises(ValueError):
                R.check(p)

    def test_a_host_cannot_choose_the_path(self):
        import records as R
        for qid, m in (("../../x:1", "he"), ("rid:../1", "he"), ("rid:1", "../he")):
            with self.assertRaises(ValueError):
                R.path("h", qid, m, "s")


class Home(unittest.TestCase):
    """bring_home: the instance goes only when its files are here, whole."""
    def setUp(self):
        import tempfile

        import run
        self.run, self.tmp = run, tempfile.TemporaryDirectory()
        self.old, run.HOME = run.HOME, self.tmp.name
        self.sleep, run.time.sleep = run.time.sleep, lambda s: None

    def tearDown(self):
        self.run.HOME, self.run.time.sleep = self.old, self.sleep
        self.tmp.cleanup()

    class Box:
        iid = 5

        def __init__(self, data, cut=0):
            self.data, self.cut = data, cut

        def pull(self, remote, local):
            have = os.path.getsize(local) if os.path.exists(local) else 0
            end = len(self.data)
            if self.cut:          # a connection that drops half way
                end, self.cut = have + self.cut, 0
            os.makedirs(os.path.dirname(local), exist_ok=True)
            with open(local, "ab") as f:
                f.write(self.data[have:end])

        def text(self, cmd, timeout=60):
            import hashlib
            if "versions" in cmd:
                return "{}"
            if "sha256sum" in cmd:
                return hashlib.sha256(self.data).hexdigest() + "\n"
            return str(len(self.data)) if "stat" in cmd else ""

        def ssh(self, cmd, timeout=60):
            return subprocess.CompletedProcess(cmd, 0, b"", b"")

    def go(self, box, prior=b""):
        import json as J
        rdir = os.path.join(self.tmp.name, "runs", "r")
        loc = os.path.join(rdir, "out", "bulk.5.jsonl")
        os.makedirs(os.path.dirname(loc))
        if prior:
            with open(loc, "wb") as f:
                f.write(prior)
        ok = self.run.bring_home(box, rdir, {"mode": "bulk", "configs": [{"name": "bulk", **Records.CFG}]}, 5, {},
                                 self.run.time.time() + 60, {})
        recs = [f for _, _, fs in os.walk(os.path.join(self.tmp.name, "recordings")) for f in fs]
        self.assertEqual(recs, ["yi-fp16-beam5-b16-vad2-words-repair.json"])
        with open(loc, "rb") as f:
            self.assertEqual([J.loads(x)["qid"] for x in f], ["rid:1005799"])
        return ok

    DATA = (__import__("json").dumps(Records.ROW, ensure_ascii=False) + "\n").encode()

    def test_cut_connection(self):
        self.assertTrue(self.go(self.Box(self.DATA, cut=40)))

    def test_damaged_copy_is_fetched_again(self):
        self.assertTrue(self.go(self.Box(self.DATA), prior=b"x" * len(self.DATA)))


class Compare(unittest.TestCase):
    def test_edits(self):
        import compare as C
        for a, b, d in (("a b c d", "a x c d e", 2), ("a b", "", 2), ("a b c", "b c", 1), ("a a b", "a a b", 0),
                        ("k i t t e n", "s i t t i n g", 3)):
            self.assertEqual(C.edits(a.split(), b.split()), d, (a, b))

    def test_norm(self):
        import compare as C
        self.assertEqual(C.norm('ד"ה וַיֹּאמֶר, "רבי\'ס"  Hayom-Yom!'), ["דה", "ויאמר", "רביס", "hayom", "yom"])


if __name__ == "__main__":
    r = subprocess.run([sys.executable, "-m", "py_compile", os.path.join(os.path.dirname(os.path.abspath(__file__)), "run.py")])
    sys.exit(r.returncode or not unittest.main(exit=False).result.wasSuccessful())
