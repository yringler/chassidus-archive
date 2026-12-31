"""python3 -I linked/scripts/test_package.py      (no network)"""
import gzip
import hashlib
import json
import os
import sys
import tempfile
import unittest
import unittest.mock
import urllib.error

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import package        # noqa: E402
import rows           # noqa: E402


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


class Lists(Online):
    """A source whose index files name its files by path."""
    BASE = "https://site.example/data/v1/"
    test_the_newest_replaces_what_was_there = test_one_that_cannot_be_read_ends_it_and_leaves_nothing = test_another_format_is_an_error = None
    test_a_file_missing_while_the_source_is_deployed_is_asked_for_again = None

    def setUp(self):
        super().setUp()
        with open(os.path.join(self.tmp.name, "src", "source.json"), "w") as f:
            json.dump({"registry": "online", "url": self.BASE, "schema": 1, "folder": "v1", "files": ["catalog.json"],
                       "lists": ["study/index.json", "outlines/index.json"], "together": {"outlines/index.json": "outlines"}}, f)

    def serve(self, files, outlines=("outlines/01%20-%20A.mp3.json",), schema=1):
        files = {"catalog.json": {"schemaVersion": schema, "n": files.get("catalog.json")},
                 "study/index.json": {"schemaVersion": 1, "series": [{"chapters": [{"path": "study/w/1.json"}]}]}, "study/w/1.json": [1],
                 "outlines/index.json": {"schemaVersion": 1, "items": [{"path": p, "schema": "x.json"} for p in outlines]}, **{p: {"schemaVersion": 1, "o": p} for p in outlines}}
        self.served = {self.BASE + p: json.dumps(v).encode() for p, v in files.items()}

    def test_what_the_lists_name_is_read(self):
        self.serve({"catalog.json": 1})
        package.fetch("src")
        self.assertEqual(package.read("src", "v1/study/w/1.json"), [1])
        self.assertEqual(package.read("src", "v1/outlines.json"), {"outlines": [{"schemaVersion": 1, "o": "outlines/01%20-%20A.mp3.json"}]})
        self.assertIsNone(package.read("src", "v1/outlines/index.json"))
        self.assertTrue(package.is_here("src"))

    def test_the_build_changes_with_the_files(self):
        def build():
            package.fetch("src")
            with open(os.path.join(package.folder("src"), "BUILD")) as f:
                return f.read()
        self.serve({"catalog.json": 1})
        one, again = build(), build()
        self.serve({"catalog.json": 2})
        self.assertEqual(one, again)
        self.assertNotEqual(one, build())

    def test_one_that_cannot_be_read_ends_it(self):
        page = b"<!doctype html>"          # what a site can answer for a file it does not have
        for bad in (lambda: self.served.pop(self.BASE + "study/w/1.json"), lambda: self.served.update({self.BASE + "study/w/1.json": page}),
                    lambda: self.serve({}, schema=2), lambda: self.serve({}, outlines=()), lambda: self.serve({}, outlines=("../secret.json",)),
                    lambda: self.serve({}, outlines=("https://other.example/a.json",))):
            self.serve({"catalog.json": 1})
            package.fetch("src")
            bad()
            with self.assertRaises(SystemExit):
                package.fetch("src")
            self.assertFalse(package.is_here("src"))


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
