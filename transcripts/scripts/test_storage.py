"""Tests of raw_reader.py, store.py and backup.py against a local stand-in for R2 (fake_r2.py). Nothing here reaches
the network or reads the real key file.

    python transcripts/scripts/test_storage.py
"""
import _thread
import contextlib
import glob
import gzip
import hashlib
import io
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.environ["BACKUP_RETRY_WAIT"] = "0"
CREDS = ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "R2_ENDPOINT", "AWS_DEFAULT_REGION")
for _v in (*CREDS, "TRANSCRIPTS_BASE_URL"):
    os.environ.pop(_v, None)
import backup  # noqa: E402
import fake_r2  # noqa: E402
import raw_reader  # noqa: E402
import store  # noqa: E402

WORDS = {
    "he": "אומר הרבי במאמר שהנשמה יורדת למטה בגוף כדי לברר ולזכך את הגוף ונפש הבהמית ובזה נעשית העליה דוקא על ידי "
          "קיום התורה והמצוות כמבואר בלקוטי תורה פרשת שלח ובכמה מקומות",
    "yi": "דער אלטער רבי זאגט אין תניא אז א איד קען און דארף דינען דעם אויבערשטן מיט שמחה און דאס איז דער ענין פון "
          "אהבה ויראה וואס מ'דארף האבן בשעת מ'לערנט תורה",
    "en": "so the Alter Rebbe explains in Tanya that a Yid has two souls and the Neshama comes down into the guf in "
          "order to make a dirah b'tachtonim, and that's what the maamar says over here",
}
REPO = {"he": "ivrit-ai/whisper-large-v3-turbo-ct2", "yi": "ivrit-ai/yi-whisper-large-v3-turbo-ct2",
        "en": "mobiuslabsgmbh/faster-whisper-large-v3-turbo"}


def raw_doc(src, i, lang, minutes=20, seed=0, sid="fp16-beam5-b16-vad", **over):
    """A made-up transcript in the runner's format."""
    rnd = random.Random(f"{src}{i}{lang}{seed}")
    segs, t = [], 0.4
    while t < minutes * 60 - 32:
        e = t + rnd.uniform(20, 30)
        text = " ".join(rnd.choice(WORDS[lang].split()) for _ in range(rnd.randint(40, 70)))
        segs.append([round(t, 2), round(e, 2), text, -round(rnd.uniform(.05, .4), 3), 0.0, round(rnd.uniform(1.2, 2), 2)])
        t = e + rnd.uniform(0, 1)
    d = {"format": 1, "qid": f"{src}:{i}", "src": src, "id": i,
         "audio": {"url": f"https://example.org/{i}.mp3", "bytes": 9_600_000, "sha256": hashlib.sha256(b"%d" % i).hexdigest(),
                   "duration_s": minutes * 60.0},
         "language": lang, "model": {"name": lang, "repo": REPO[lang], "revision": hashlib.sha1(lang.encode()).hexdigest()},
         "settings": {"id": sid, "compute": "float16", "beam": 5, "batch": 16, "vad": True, "timestamps": False,
                      "repair": False, "engine": "faster-whisper 1.2.1, ctranslate2 4.9.4"},
         "date": "2026-12-23T10:00:00Z", "speech_s": minutes * 57.0, "chunks": len(segs), "loops": 0, "loops_fixed": 0,
         "words": 0, "avg_logprob": -0.2,
         "segment_fields": ["start", "end", "text", "avg_logprob", "no_speech_prob", "compression_ratio", "repaired"],
         "segments": segs}
    d.update(over)
    d["words"] = sum(len(s[2].split()) for s in d["segments"])
    return d


def save_raw(home, d):
    p = os.path.join(home, "recordings", d["src"], str(d["id"]), f"{d['model']['name']}-{d['settings']['id']}.json")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        json.dump(d, f, ensure_ascii=False)
    return p


def make_raw(home, n, start=100, minutes=5):
    srcs, langs = ("rid", "yt", "cn"), ("he", "yi", "en")
    for i in range(n):
        save_raw(home, raw_doc(srcs[i % 3], start + i, langs[(i // 3) % 3], minutes=minutes))


def put(path, data):
    with open(path, "wb") as f:
        f.write(data)


def quiet(fn, *a):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = fn([str(x) for x in a])
    return code, out.getvalue()


def files_in(root):
    root = backup.win(root)
    return {os.path.relpath(os.path.join(d, n), root): backup.read(os.path.join(d, n))
            for d, _, names in os.walk(root) for n in names}


class Case(unittest.TestCase):
    N = 12

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="transcripts-test-")
        self.addCleanup(shutil.rmtree, backup.win(self.tmp), True)
        self.raw, self.packed, self.man, self.to = (
            os.path.join(self.tmp, x) for x in ("raw", "packed", "files", "גיבוי תמלולים"))
        self.fake = fake_r2.Fake(page=5)
        self.addCleanup(self.fake.close)
        self.env = os.path.join(self.tmp, "r2.env")
        put(self.env, f'export AWS_ACCESS_KEY_ID="not-a-real-id"\nAWS_SECRET_ACCESS_KEY=SECRETVALUE\n'
                      f"R2_ENDPOINT={self.fake.url}\n".encode())
        for v in CREDS:
            self.addCleanup(os.environ.pop, v, None)

    def store(self, *a):
        return quiet(store.main, *a, "--raw", self.raw, "--packed", self.packed, "--manifest", self.man, "--r2-env",
                     self.env, "--base-url", self.fake.pub, *(["--no-catalog"] if a[0] == "pack" else []))

    def backup(self, *a, to=None):
        return quiet(backup.main, "--to", to or self.to, "--manifest", self.man, "--base-url", self.fake.pub, "--r2-env",
                     self.env, *a)

    def online(self, n=None):
        """n transcripts packed and uploaded to the fake R2; returns their keys."""
        make_raw(self.raw, n or self.N)
        self.assertEqual(self.store("pack")[0], 0)
        code, out = self.store("upload", "--confirm")
        self.assertEqual(code, 0, out)
        self.fake.log.clear()
        return sorted(self.fake.objects)

    def path(self, key, to=None):
        return os.path.join(backup.win(to or self.to), *key.split("/"))

    def rows(self):
        return [r for rows in store.load(self.man).values() for r in rows]


class Pack(Case):
    def test_kept_whole_and_reproducible(self):
        d = raw_doc("yt", 7, "yi", minutes=5)
        d["segments"][2].append(1)
        data = store.document(raw_reader.read(save_raw(self.raw, d)))
        kept = json.loads(data)
        self.assertEqual({k: v for k, v in kept.items() if k not in ("note", "coverage")}, d)
        self.assertIn("Not corrected by a person", kept["note"])
        self.assertEqual(kept["coverage"], {"from_s": 0, "to_s": 300.0, "partial": False})
        self.assertIn("אויבערשטן", data.decode("utf-8"))
        self.assertEqual(gzip.decompress(store.gz(data)), data)
        make_raw(self.raw, 3)
        self.store("pack")
        first = files_in(self.packed), files_in(self.man)
        shutil.rmtree(self.packed)
        shutil.rmtree(self.man)
        self.store("pack")
        self.assertEqual(first, (files_in(self.packed), files_in(self.man)))

    def words_doc(self, i, change=None):
        d = raw_doc("yt", i, "yi", minutes=5, format=2)
        for s in d["segments"]:
            n = len(s[2].split())
            step = int((s[1] - s[0]) * 100 / n)
            s += [0, [x for k in range(n) for x in (k * step, step, 90)]]
        if change:
            change(d["segments"])
        return d

    def test_word_times_are_kept(self):
        d = self.words_doc(1)
        data = store.document(raw_reader.read(save_raw(self.raw, d)))
        self.assertEqual(json.loads(data)["segments"], d["segments"])
        self.assertIn(b",[0,", data)         # written without spaces

    def test_word_times_that_do_not_fit_are_refused(self):
        def missing(s): s[1][7] = s[1][7][:-3]
        def backwards(s): s[1][7][3] = 10 ** 3; s[1][7][6] = 5
        def past_the_end(s): s[1][7][-2] += 500
        def no_column(s): s[1].pop()
        for i, change in enumerate((missing, backwards, past_the_end, no_column)):
            with self.subTest(change.__name__), self.assertRaisesRegex(raw_reader.BadRaw, "word times"):
                raw_reader.read(save_raw(self.raw, self.words_doc(10 + i, change)))

    def test_a_failed_alignment_is_flagged(self):
        def failed(s): s[1][6], s[1][7] = 2, []
        raw = raw_reader.read(save_raw(self.raw, self.words_doc(20, failed)))
        self.assertIn("words_without_times", store.check(raw, None)[1])

    def test_refused(self):
        cases = {
            "no text": {"segments": []},
            "before the one in front": {"segments": [[10, 20, "א ב", -.1, 0, 1], [5, 9, "ג ד", -.1, 0, 1]]},
            "after the audio does": {"segments": [[10, 1300, "א ב", -.1, 0, 1]]},
            "ends before it starts": {"segments": [[10, 5, "א ב", -.1, 0, 1]]},
            "confidence is missing": {"segments": [[10, 15, "א ב", None, 0, 1]]},
            "needs its audio's size": {"audio": {"url": "u", "bytes": None, "sha256": None, "duration_s": 1200.0}},
            "this reader knows 1 and 2": {"format": 3},
            "wrong around pauses": {"settings": {"id": "fp16-beam5-b16-vad", "align": True}},
        }
        for i, over in enumerate(cases.values()):
            save_raw(self.raw, raw_doc("yt", i, "he", **over))
        os.makedirs(os.path.join(self.raw, "recordings", "yt", "99"))
        put(os.path.join(self.raw, "recordings", "yt", "99", "he-cut.json"), b'{"format": 1, "qid"')
        save_raw(self.raw, raw_doc("yt", 500, "he"))
        code, out = self.store("pack")
        self.assertEqual(code, 1)
        for why in (*cases, "does not parse", "9  REFUSED"):
            self.assertIn(why, out)
        self.assertEqual([r["qid"] for r in self.rows()], ["yt:500"])

    def test_wrong_place(self):
        p = save_raw(self.raw, raw_doc("yt", 1, "he"))
        os.makedirs(os.path.join(self.raw, "recordings", "yt", "2"))
        shutil.move(p, os.path.join(self.raw, "recordings", "yt", "2", os.path.basename(p)))
        self.assertIn("place does not agree", self.store("pack")[1])

    def test_loops_flagged_not_refused(self):
        d = raw_doc("cn", 5, "yi")
        for s in d["segments"][3:7]:
            s[2] = "איז דאס דער ענין " * 20
        save_raw(self.raw, raw_doc("cn", 5, "yi", segments=d["segments"]))
        save_raw(self.raw, raw_doc("cn", 6, "yi"))
        self.assertEqual(self.store("pack")[0], 0)
        loop, fine = self.rows()
        self.assertIn("loops", loop["flags"])
        self.assertGreater(loop["loop_s"], 80)
        self.assertNotIn("loops", fine["flags"])

    def test_partial_never_passes_for_full(self):
        none = {"url": "u", "bytes": None, "sha256": None, "duration_s": 1200.0}
        save_raw(self.raw, raw_doc("gu", 5, "en", sid="fp16-beam5-b16-vad-first1200s", audio=none))
        self.assertIn("left out", self.store("pack")[1])
        self.assertEqual(self.rows(), [])
        self.store("pack", "--include-partial")
        r = self.rows()[0]
        self.assertEqual((r["partial"], r["covers"]), (True, [0, 1200.0]))
        self.assertTrue(r["r2_key"].endswith("-first1200s.json.gz"))
        save_raw(self.raw, raw_doc("gu", 5, "en", minutes=60))     # the finished one is another file and another row
        self.store("pack")
        self.assertEqual([x["partial"] for x in self.rows()], [True, False])

    def test_first_run_wins(self):
        save_raw(self.raw, raw_doc("yt", 1, "he"))
        self.store("pack")
        before = files_in(self.packed)
        save_raw(self.raw, raw_doc("yt", 1, "he", seed=1))
        code, out = self.store("pack")
        self.assertEqual(code, 1)
        self.assertIn("The first is kept", out)
        self.assertEqual(files_in(self.packed), before)

    def test_catalog_flags(self):
        raw = raw_reader.read(save_raw(self.raw, raw_doc("yt", 1, "he")))
        self.assertEqual(store.check(raw, {"dur": 1201, "bytes": 9_600_000})[1], [])
        self.assertEqual(store.check(raw, {"dur": 2400, "bytes": 5})[1], ["length_differs", "size_differs"])

    def test_source_codes(self):
        with open(os.path.join(HERE, "build.py"), encoding="utf-8") as f:
            codes = re.search(r"SRC_CODE = ({.*})", f.read()).group(1)
        self.assertEqual(json.loads(codes), raw_reader.SOURCES)


class Upload(Case):
    def test_dry_run_then_confirm(self):
        make_raw(self.raw, 7)
        self.store("pack")
        self.assertIn("NOTHING WAS UPLOADED", self.store("upload")[1])
        self.assertEqual(self.fake.objects, {})
        self.assertFalse(any(r["uploaded"] for r in self.rows()))
        code, out = self.store("upload", "--confirm")
        self.assertEqual((code, len(self.fake.objects)), (0, 7), out)
        self.assertIn("byte for byte", out)
        self.assertNotIn("SECRETVALUE", out)
        self.assertTrue(all(r["uploaded"] for r in self.rows()))
        head = {k.lower(): v for k, v in next(iter(self.fake.objects.values()))["head"].items()}
        self.assertEqual((head["x-amz-meta-note"], head["content-type"], head.get("content-encoding")),
                         ("machine transcript, uncorrected", "application/gzip", None))
        make_raw(self.raw, 2, start=900)                            # later: only the new ones go up
        self.store("pack")
        self.fake.log.clear()
        self.store("upload", "--confirm")
        self.assertEqual(self.fake.count("PUT"), 2)
        self.assertEqual(self.store("verify")[0], 0)

    def test_resume_marks_what_is_there(self):
        make_raw(self.raw, 6)
        self.store("pack")
        saved = files_in(self.man)
        self.store("upload", "--confirm")
        for rel, data in saved.items():                             # as if stopped before the manifest was written
            put(os.path.join(self.man, rel), data)
        self.fake.log.clear()
        code, out = self.store("upload", "--confirm")
        self.assertEqual((code, self.fake.count("PUT")), (0, 0), out)
        self.assertTrue(all(r["uploaded"] for r in self.rows()))

    def test_never_overwrites(self):
        make_raw(self.raw, 3)
        self.store("pack")
        row = self.rows()[0]
        key = row["r2_key"]
        self.fake.objects[key] = {"body": b"someone else's", "head": {}}
        code, out = self.store("upload", "--confirm")
        self.assertEqual(code, 1)
        self.assertIn("left alone", out)
        with self.assertRaises(backup.Exists):                      # R2 itself refuses, had the listing been too old
            backup.R2(self.env).add(row, backup.read(os.path.join(self.packed, *key.split("/"))))
        self.assertEqual(self.fake.objects[key]["body"], b"someone else's")
        self.assertEqual((self.fake.count("OVERWRITE"), self.fake.count("DELETE")), (0, 0))

    def test_headers_matter(self):
        """Why application/gzip with no Content-Encoding: with either usual pair the public bytes differ."""
        body = store.gz("שלום".encode() * 50)
        row = {"r2_key": "transcripts/yt/1/x.json.gz", "sha256": backup.sha(body)}
        for head, ok in (({"Content-Type": "application/gzip"}, True), ({"Content-Type": "application/json"}, False),
                         ({"Content-Type": "application/json", "Content-Encoding": "gzip"}, False)):
            self.fake.objects[row["r2_key"]] = {"body": body, "head": head}
            self.assertEqual(not store.public_check(self.fake.pub, [row]), ok, head)

    def test_key_outside_transcripts_refused(self):
        with self.assertRaises(backup.CannotRun):
            backup.R2(self.env).add({"r2_key": "chasidutnet/audio/x.mp3"}, b"")


class Backup(Case):
    def test_first_and_second_run(self):
        keys = self.online()
        code, out = self.backup()
        self.assertEqual(code, 0, out)
        for k in keys:
            self.assertEqual(backup.read(self.path(k)), self.fake.objects[k]["body"])
        self.assertRegex(out, r"Downloaded now: +12\b")
        self.fake.log.clear()
        before = files_in(self.to)
        code, out = self.backup()
        self.assertEqual((code, self.fake.log), (0, []))
        self.assertRegex(out, r"Downloaded now: +0\b")
        self.assertEqual(files_in(self.to), before)

    def test_only_new_ones(self):
        self.online()
        self.backup()
        make_raw(self.raw, 3, start=700)
        self.store("pack")
        self.store("upload", "--confirm", "--public-check", "0")
        self.fake.log.clear()
        code, out = self.backup("--check")
        self.assertEqual(code, 1)
        self.assertIn("added since your last backup", out)
        code, out = self.backup()
        self.assertEqual((code, self.fake.count("DOWNLOAD")), (0, 3), out)
        self.assertEqual(len(os.listdir(os.path.join(self.to, "lists"))), 2)    # the older list stays

    def test_cut_corrupt_and_busy_are_retried(self):
        keys = self.online()
        self.fake.faults = {keys[0]: ["cut", "cut"], keys[1]: ["corrupt"], keys[2]: ["500", "500", "cut"]}
        code, out = self.backup()
        self.assertEqual((code, self.fake.count("DOWNLOAD")), (0, 12 + 6), out)

    def test_missing_and_corrupt_online(self):
        keys = self.online()
        self.fake.faults = {keys[0]: ["always:404"], keys[1]: ["always:corrupt"]}
        code, out = self.backup()
        self.assertEqual(code, 1)
        self.assertIn(f"{keys[0]}: it is not online", out)
        self.assertIn(f"{keys[1]}: the copy online does not match", out)
        self.assertRegex(out, r"Missing: +2\b")
        self.assertFalse(os.path.exists(self.path(keys[1])))
        self.fake.faults = {}
        self.fake.log.clear()
        self.assertEqual(self.backup()[0], 0)
        self.assertEqual(self.fake.count("DOWNLOAD"), 2)

    def test_connection_down(self):
        self.online(40)
        self.fake.faults = {k: ["always:500"] for k in self.fake.objects}
        code, out = self.backup()
        self.assertEqual(code, 2)
        self.assertIn("carries on where it stopped", out)

    def test_killed_and_resumed(self):
        self.online(40)
        self.fake.delay = 0.1
        p = subprocess.Popen([sys.executable, os.path.join(HERE, "backup.py"), "--to", self.to, "--manifest", self.man,
                              "--base-url", self.fake.pub, "--workers", "2"], stdout=subprocess.DEVNULL)
        end = time.time() + 30
        while self.fake.count("DOWNLOAD") < 12 and time.time() < end:
            time.sleep(0.02)
        p.kill()
        p.wait()
        time.sleep(0.3)
        self.fake.delay = 0
        have = len(glob.glob(os.path.join(self.to, "transcripts", "*", "*", "*.json.gz")))
        self.assertTrue(8 <= have < 40, have)
        self.assertEqual(self.backup("--check")[0], 1)
        self.fake.log.clear()
        code, out = self.backup()
        self.assertEqual((code, self.fake.count("DOWNLOAD")), (0, 40 - have), out)

    def test_stopped_by_hand(self):
        self.online(40)
        self.fake.delay = 0.1
        threading.Timer(1, _thread.interrupt_main).start()          # what Ctrl+C does
        code, out = self.backup("--workers", "2")
        self.assertEqual(code, 130, out)
        self.assertIn("STOPPED by you", out)
        self.fake.delay = 0
        self.assertEqual(self.backup()[0], 0)

    def test_check_finds_damage_and_loss(self):
        keys = self.online()
        self.backup()
        self.fake.log.clear()
        data = bytearray(backup.read(self.path(keys[0])))
        data[len(data) // 2] ^= 1                                   # one bit, same size
        put(self.path(keys[0]), data)
        os.remove(self.path(keys[1]))
        put(os.path.join(self.to, "my notes.txt"), b"x")
        before = files_in(self.to)
        code, out = self.backup("--check")
        self.assertEqual((code, self.fake.log), (1, []))
        self.assertRegex(out, r"Damaged: +1\b")
        self.assertRegex(out, r"Missing: +1\b")
        self.assertIn("my notes.txt", out)
        self.assertEqual(files_in(self.to), before)
        code, out = self.backup()                                   # a backup run repairs it and deletes nothing
        self.assertEqual((code, self.fake.count("DOWNLOAD")), (0, 2), out)
        after = files_in(self.to)
        self.assertIn(bytes(data), after.values())
        self.assertIn("my notes.txt", after)
        self.assertEqual(self.backup("--check")[0], 0)

    def test_checked_without_the_repository(self):
        self.online()
        self.backup()
        r = subprocess.run([sys.executable, os.path.join(self.to, "backup.py"), "--check", "--to", self.to],
                           capture_output=True, cwd=self.tmp)
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertIn(b"ALL GOOD", r.stdout)

    def test_damaged_list(self):
        self.online()
        self.backup()
        put(glob.glob(os.path.join(self.to, "lists", "*"))[0], b"garbage")
        code, out = self.backup("--check")
        self.assertEqual(code, 1)
        self.assertIn("copy of the list is damaged", out)
        self.assertEqual(self.backup()[0], 0)
        self.assertEqual(self.backup("--check")[0], 0)

    def test_long_path(self):
        keys = self.online(3)
        deep = os.path.join(self.tmp, *(["תיקיה ארוכה מאוד של גיבויים " + "x" * 40] * 4))
        self.assertGreater(len(deep), 260)
        self.assertEqual(self.backup("--bundle", to=deep)[0], 0)
        self.assertEqual(backup.read(self.path(keys[0], deep)), self.fake.objects[keys[0]]["body"])
        self.assertEqual(self.backup("--check", to=deep)[0], 0)

    def test_cannot_run(self):
        self.assertIn("nothing has been uploaded", self.backup()[1])
        self.online(1)
        code, out = self.backup(to=os.path.join(HERE, "inside"))
        self.assertEqual(code, 2)
        self.assertIn("outside the repository", out)
        self.assertEqual(self.backup("--check", to=os.path.join(self.tmp, "nowhere"))[0], 2)
        if os.name == "nt":
            free = next(c for c in "QRSTUVWXYZ" if not os.path.exists(c + ":\\"))
            self.assertIn(f"no {free}: drive", self.backup(to=free + ":\\x")[1])

    def test_waiting_ones_are_mentioned(self):
        self.online(3)
        make_raw(self.raw, 2, start=700)
        self.store("pack")
        code, out = self.backup()
        self.assertEqual(code, 0)
        self.assertIn("2 transcripts not uploaded yet", out)


class Bundles(Case):
    def test_round_trip(self):
        keys = self.online()
        drive = os.path.join(self.tmp, "My Drive", "Transcripts")
        code, out = self.backup("--bundle", drive, "--bundle-mb", "0.015")
        self.assertEqual(code, 0, out)
        zips = sorted(glob.glob(os.path.join(drive, "bundles", "*.zip")))
        self.assertGreater(len(zips), 1)
        names = []
        for z in zips:
            with zipfile.ZipFile(z) as f:
                names += f.namelist()
        self.assertEqual(sorted(names), keys)
        index = backup.read(zips[0][:-4] + ".index.jsonl").decode("utf-8").splitlines()
        self.assertEqual(json.loads(index[0])["sha256"], backup.sha(backup.read(zips[0])))
        self.assertFalse(os.path.exists(os.path.join(drive, "transcripts")))    # no small files on the Drive
        self.fake.log.clear()
        self.assertEqual(self.backup("--check", to=drive)[0], 0)
        before = files_in(drive)
        self.assertEqual(self.backup("--bundle", drive)[0], 0)
        self.assertEqual((files_in(drive), self.fake.log), (before, []))
        make_raw(self.raw, 2, start=700)                            # new transcripts: a further bundle, the old as they were
        self.store("pack")
        self.store("upload", "--confirm")
        self.assertEqual(self.backup("--bundle", drive)[0], 0)
        after = files_in(drive)
        self.assertTrue(all(after[k] == v for k, v in before.items()))
        self.assertEqual(len(glob.glob(os.path.join(drive, "bundles", "*.zip"))), len(zips) + 1)
        self.fake.objects.clear()                                   # everything online lost: back from the bundles alone
        self.assertEqual(self.backup("--restore", "--confirm", to=drive)[0], 0)
        self.assertEqual(len(self.fake.objects), 14)
        self.assertEqual(self.store("verify")[0], 0)

    def test_bundle_only_folder_downloads_nothing(self):
        self.online()
        self.backup("--bundle")
        shutil.rmtree(os.path.join(self.to, "transcripts"))
        self.fake.log.clear()
        self.assertEqual(self.backup("--check")[0], 0)
        self.assertEqual((self.backup()[0], self.fake.log), (0, []))

    def test_damaged_bundle(self):
        self.online()
        self.backup("--bundle")
        z = glob.glob(os.path.join(self.to, "bundles", "*.zip"))[0]
        data = bytearray(backup.read(z))
        data[2000:2010] = b"0123456789"
        put(z, data)
        code, out = self.backup("--check")
        self.assertEqual(code, 1)
        self.assertIn("1 transcript inside it damaged", out)
        self.assertEqual(self.backup()[0], 1)                       # without --bundle the bundle stays, and is reported
        self.assertEqual(self.backup("--bundle")[0], 0)
        self.assertIn(bytes(data), files_in(self.to).values())
        self.assertEqual(self.backup("--check")[0], 0)
        shutil.rmtree(os.path.join(self.to, "transcripts"))
        self.assertEqual(self.backup("--check")[0], 0)

    def test_cut_bundle_and_lost_index(self):
        self.online()
        self.backup("--bundle", "--bundle-mb", "0.015")
        a, b = sorted(glob.glob(os.path.join(self.to, "bundles", "*.zip")))[:2]
        os.truncate(a, 500)
        os.remove(b[:-4] + ".index.jsonl")
        code, out = self.backup("--check")
        self.assertEqual(code, 1)
        self.assertIn("cannot be opened", out)
        self.assertIn("no correct index", out)
        self.assertEqual(self.backup("--bundle")[0], 0)
        self.assertEqual(self.backup("--check")[0], 0)


class Restore(Case):
    def test_dry_run_then_confirm(self):
        keys = self.online()
        self.backup()
        body = self.fake.objects.pop(keys[0])["body"]
        self.fake.objects[keys[1]] = {"body": b"changed", "head": {}}
        self.fake.log.clear()
        code, out = self.backup("--restore")
        self.assertEqual(code, 1)
        self.assertIn("NOTHING WAS UPLOADED", out)
        self.assertNotIn(keys[0], self.fake.objects)
        self.assertEqual({v for v, _ in self.fake.log}, {"LIST"})
        code, out = self.backup("--restore", "--confirm")
        self.assertEqual(code, 1)                                   # one is different online: said, not touched
        self.assertIn("never overwrites", out)
        self.assertEqual(self.fake.objects[keys[0]]["body"], body)
        self.assertEqual(self.fake.objects[keys[1]]["body"], b"changed")
        self.assertEqual((self.fake.count("PUT"), self.fake.count("OVERWRITE"), self.fake.count("DELETE")), (1, 0, 0))

    def test_damaged_copy_is_not_uploaded(self):
        keys = self.online()
        self.backup()
        self.fake.objects.pop(keys[0])
        put(self.path(keys[0]), b"rubbish")
        code, out = self.backup("--restore", "--confirm")
        self.assertEqual((code, self.fake.count("PUT")), (1, 0))
        self.assertIn("try another backup", out)

    def test_key_file_problems(self):
        self.online(1)
        self.backup()
        for v in CREDS:
            os.environ.pop(v, None)
        put(self.env, b"AWS_ACCESS_KEY_ID=abcdef\n")
        code, out = self.backup("--restore")
        self.assertEqual(code, 2)
        self.assertIn("lacks AWS_SECRET_ACCESS_KEY, R2_ENDPOINT", out)
        self.assertNotIn("abcdef", out)


if __name__ == "__main__":
    unittest.main()
