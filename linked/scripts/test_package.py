"""python3 -I linked/scripts/test_package.py      (no network)"""
import hashlib
import io
import json
import os
import sys
import tarfile
import tempfile
import unittest
import unittest.mock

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
