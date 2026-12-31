"""python3 -I linked/scripts/test_package.py      (no network)"""
import gzip
import hashlib
import io
import json
import os
import sys
import tarfile
import tempfile
import unittest
import unittest.mock
import urllib.error

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import package        # noqa: E402
import rows           # noqa: E402


def archive(files, link=None):
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w:gz") as tar:
        for name, body in files.items():
            m = tarfile.TarInfo(name)
            m.size = len(body)
            tar.addfile(m, io.BytesIO(body))
        if link:
            m = tarfile.TarInfo(link)
            m.type, m.linkname = tarfile.SYMTYPE, "/etc/passwd"
            tar.addfile(m)
    return out.getvalue()


class Fetch(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.was = package.ROOT, package.get
        package.ROOT = self.tmp.name
        os.makedirs(os.path.join(self.tmp.name, "src"))

    def tearDown(self):
        package.ROOT, package.get = self.was
        self.tmp.cleanup()

    def pin(self, blob, sha=None):
        package.get = lambda url: blob
        with open(os.path.join(self.tmp.name, "src", "source.json"), "w") as f:
            json.dump({"registry": "pub.dev", "package": "p", "version": "1.20260101.1", "sha256": sha or hashlib.sha256(blob).hexdigest()}, f)

    def test_keeps_the_data_and_nothing_else(self):
        self.pin(archive({"data/v1/a.json": b'{"a": 1}', "lib/p.dart": b"code", "data/../../out": b"x"}, link="data/v1/link"))
        package.fetch("src")
        self.assertEqual(package.read("src", "v1/a.json"), {"a": 1})
        self.assertIsNone(package.read("src", "v1/none.json"))
        at = package.folder("src")
        self.assertEqual(sorted(os.listdir(at)), ["SHA256", "data"])
        self.assertEqual(os.listdir(os.path.join(at, "data", "v1")), ["a.json"])
        self.assertFalse(os.path.exists(os.path.join(at, "..", "out")))

    def test_another_hash_is_refused_and_what_was_there_stays(self):
        self.pin(archive({"data/v1/a.json": b"1"}))
        package.fetch("src")
        self.pin(archive({"data/v1/a.json": b"2"}), sha="0" * 64)
        with self.assertRaises(SystemExit):
            package.fetch("src")
        self.assertEqual(package.read("src", "v1/a.json"), 1)

    def test_a_new_pin_takes_the_old_files_away(self):
        self.pin(archive({"data/v1/old.json": b"1"}))
        package.fetch("src")
        self.pin(archive({"data/v1/new.json": b"2"}))
        package.fetch("src")
        self.assertIsNone(package.read("src", "v1/old.json"))
        self.assertEqual(package.read("src", "v1/new.json"), 2)

    def test_a_new_pin_keeps_the_rest_of_the_file(self):
        self.pin(archive({"data/v1/a.json": b"1"}))
        before = package.pinned("src")
        with unittest.mock.patch.object(package, "versions", lambda p: ({"2.0.0": "ab" * 32}, "2.0.0")), unittest.mock.patch.object(package, "fetch"):
            package.main(["pin", "src"])
        self.assertEqual(package.pinned("src"), {**before, "version": "2.0.0", "sha256": "ab" * 32})


class Online(unittest.TestCase):
    """A source that is served, by path in a manifest and by hash: what it serves now is what is read."""
    BASE = "https://data.example/v1/"

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.was = package.ROOT, package.get, package.WAIT
        package.ROOT, package.WAIT = self.tmp.name, 0
        package.get = self.get
        self.served, self.asked = {}, 0
        os.makedirs(os.path.join(self.tmp.name, "src"))
        with open(os.path.join(self.tmp.name, "src", "source.json"), "w") as f:
            json.dump({"registry": "online", "url": self.BASE, "schema": "1", "folder": "v1"}, f)

    def tearDown(self):
        package.ROOT, package.get, package.WAIT = self.was
        self.tmp.cleanup()

    def get(self, url):
        self.asked += 1
        if url not in self.served:
            raise urllib.error.URLError("not found")
        return self.served[url]

    def serve(self, files, schema="1"):
        listed, self.served = [], {}
        for path, value in files.items():
            blob = gzip.compress(json.dumps(value).encode())
            sha = hashlib.sha256(blob).hexdigest()
            self.served[f"{self.BASE}files/{sha}.json.gz"] = blob
            listed.append({"path": path, "bytes": len(blob), "sha256": sha})
        self.served[self.BASE + "manifest.json"] = json.dumps({"schema": schema, "build": "b", "files": listed}).encode()

    def test_the_newest_replaces_what_was_there(self):
        self.serve({"catalog.json": 1, "notes/a.json": {"a": 1}})
        package.fetch("src")
        self.assertEqual((package.read("src", "v1/catalog.json"), package.read("src", "v1/notes/a.json")), (1, {"a": 1}))
        self.serve({"catalog.json": 2})
        package.fetch("src")
        self.assertEqual((package.read("src", "v1/catalog.json"), package.read("src", "v1/notes/a.json")), (2, None))

    def test_one_that_cannot_be_read_ends_it_and_leaves_nothing(self):
        def missing(files):
            self.serve(files)
            self.served.pop(next(u for u in self.served if "/files/" in u))

        def changed(files):
            self.serve(files)
            self.served[next(u for u in self.served if "/files/" in u)] = b"other"
        for bad in (lambda f: self.served.clear(), missing, changed, lambda f: self.serve({"../out.json": 1})):
            self.serve({"catalog.json": 1})
            package.fetch("src")
            bad({"catalog.json": 2})
            with self.assertRaises(SystemExit):
                package.fetch("src")
            self.assertFalse(os.path.exists(package.folder("src")))

    def test_a_file_missing_while_the_source_is_deployed_is_asked_for_again(self):
        self.serve({"catalog.json": 1})
        whole, first = dict(self.served), self.asked
        self.served = {}
        with unittest.mock.patch.object(package.time, "sleep", lambda s: self.served.update(whole)):
            package.fetch("src")
        self.assertEqual(package.read("src", "v1/catalog.json"), 1)
        self.assertGreater(self.asked, first + 2)

    def test_another_format_is_an_error(self):
        self.serve({"catalog.json": 1}, schema="2")
        with self.assertRaises(SystemExit):
            package.fetch("src")

    def test_it_has_no_version_to_pin(self):
        with self.assertRaises(SystemExit):
            package.main(["pin", "src"])


class Rows(unittest.TestCase):
    SERIES = [{"series_id": "s", "name": "S", "work": "work:tanya", "lang": "en", "sids": []}]
    CLASS = {"class_id": "a", "url": "https://x/a.mp3", "page": "https://x/a/", "series": "s", "title": "A", "unified_speaker_id": 1, "duration_s": 60}

    def write(self, **more):
        with tempfile.TemporaryDirectory() as d:
            return rows.write("src", [{**self.CLASS, **more}], self.SERIES, data=d)

    def test_a_row_has_every_column_and_a_number_of_its_own(self):
        [r] = self.write()
        self.assertEqual(set(r), set(rows.BLANK))
        self.assertEqual(r["key"], rows.key("src", "a"))
        self.assertNotEqual(rows.key("src", "a"), rows.key("other", "a"))

    def test_a_column_nobody_reads_or_a_class_with_no_audio_is_an_error(self):
        for bad in ({"titel": "A"}, {"url": "http://x/a.mp3"}, {"title": ""}, {"duration_s": 0}):
            with self.assertRaises(ValueError):
                self.write(**bad)


if __name__ == "__main__":
    unittest.main()
