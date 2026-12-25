"""Offline tests of a Drive folder read through a mounted drive (local_drive.py). A temporary folder stands for the
drive, and a table for the ids and MD5s Drive for desktop keeps beside the files.

Run: python drive-sync/tests/test_local_drive.py
"""
import hashlib, json, sys, tempfile, unittest
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import crawl_drive, local_drive as L, probe_sizes, source_catalog, sync, tables  # noqa: E402


class LocalDrive(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        self.addCleanup(self.td.cleanup)
        t = Path(self.td.name)
        self.P, self.M = t / "src", t / "zzcomputer" / "classes"
        self.P.mkdir()
        (self.M / "a").mkdir(parents=True)
        self.cfg = {"name": "src", "r2_bucket": "b", "r2_prefix": "src/", "audio_mode": "copy", "artist": "A", "album_format": ["A"],
                    "drive_root_id": "ROOT0000000", "drive_local": True}
        (self.P / "sync.json").write_text(json.dumps(self.cfg), encoding="utf-8")
        self.ids = {self.M: "ROOT0000000", self.M / "a": "FOLDER00000"}
        for k in range(20):
            self.add(f"a/{k}.mp3", f"FILE{k:07}", b"x" * (k + 1))
        (self.M / "a" / "desktop.ini").write_text("x")
        self.md5 = {}
        old = L.stream, L.SETTINGS
        self.addCleanup(lambda: (setattr(L, "stream", old[0]), setattr(L, "SETTINGS", old[1]), L._index.clear()))
        plain = lambda p: Path(str(p).removeprefix("\\\\?\\"))          # noqa: E731  (the long-path form on Windows)
        L.stream = lambda p, n: (self.ids if n == "id" else self.md5).get(plain(p))
        L.SETTINGS = t / "local.json"
        L.SETTINGS.write_text(json.dumps({"src": str(self.M)}), encoding="utf-8")
        L._index.clear()

    def add(self, rel, i, data):
        p = self.M / rel
        p.write_bytes(data)
        self.ids[p] = i
        return p

    def build(self, *more):
        crawl_drive.main(["--project", str(self.P), *more])
        probe_sizes.main(["--project", str(self.P)])
        source_catalog.build(self.P)
        return {r["drive_id"]: r for r in tables.load(self.P, "files")}

    def raw(self):
        return {p.name: p.read_bytes() for p in (self.P / "raw").glob("*")}

    def test_catalog(self):
        rows = self.build()
        self.assertEqual(len(rows), 20)                                   # desktop.ini is not in the Drive
        r = rows["FILE0000003"]
        self.assertEqual((r["drive_path"], r["size_bytes"], r["r2_audio_key"]), ("a/3.mp3", 4, "src/staging/FILE0000003.mp3"))
        everything = b"".join(p.read_bytes() for p in self.P.rglob("*") if p.is_file())
        self.assertNotIn(b"zzcomputer", everything)                            # the computer's path is in no file

    def test_a_second_folder(self):
        old = self.build()
        two = self.M.parent / "more"
        two.mkdir()
        p = two / "0.mp3"
        p.write_bytes(b"yy")
        self.ids.update({two: "ROOT0000002", p: "SECOND00000"})
        cfg = {k: v for k, v in self.cfg.items() if k != "drive_root_id"}
        cfg["drive_roots"] = [{"id": "ROOT0000000", "label": "one"}, {"id": "ROOT0000002", "label": "two", "place": "there", "place_method": "x"}]
        (self.P / "sync.json").write_text(json.dumps(cfg), encoding="utf-8")
        L.SETTINGS.write_text(json.dumps({"src": {"ROOT0000000": str(self.M), "ROOT0000002": str(two)}}), encoding="utf-8")
        rows = self.build()
        self.assertEqual(len(rows), 21)
        self.assertEqual({i: r["r2_audio_key"] for i, r in rows.items() if i in old}, {i: r["r2_audio_key"] for i, r in old.items()})
        self.assertEqual((rows["FILE0000003"]["drive_path"], rows["SECOND00000"]["drive_path"]), ("one/a/3.mp3", "two/0.mp3"))
        self.assertEqual(json.loads((self.P / "data" / "source.json").read_text(encoding="utf-8"))["drive_roots"][1]["place"], "there")
        L.fetch(cfg, "SECOND00000", self.P / "got", 2)
        self.assertEqual((self.P / "got").read_bytes(), b"yy")
        before = self.raw()
        self.ids[two] = "OTHER000000"                                     # one folder off: nothing is written
        with self.assertRaises(SystemExit):
            crawl_drive.main(["--project", str(self.P)])
        self.assertEqual(before, self.raw())

    def test_rename_keeps_the_key(self):
        a = self.build()["FILE0000003"]
        p = self.M / "a" / "3.mp3"
        self.ids[p.rename(self.M / "a" / "three.mp3")] = "FILE0000003"
        b = self.build()["FILE0000003"]
        self.assertEqual((a["r2_audio_key"], b["drive_path"]), (b["r2_audio_key"], "a/three.mp3"))

    def test_refusals_write_nothing(self):
        self.build()
        before = self.raw()
        L.SETTINGS.write_text(json.dumps({"src": str(self.M) + "-off"}), encoding="utf-8")
        with self.assertRaises(SystemExit):                               # not mounted
            crawl_drive.main(["--project", str(self.P)])
        L.SETTINGS.write_text(json.dumps({"src": str(self.M)}), encoding="utf-8")
        self.ids[self.M] = "OTHER000000"
        with self.assertRaises(SystemExit):                               # another folder
            crawl_drive.main(["--project", str(self.P)])
        self.ids[self.M] = "ROOT0000000"
        x = self.ids.pop(self.M / "a" / "1.mp3")
        with self.assertRaises(SystemExit):                               # a file without an id
            crawl_drive.main(["--project", str(self.P)])
        self.ids[self.M / "a" / "1.mp3"] = x
        for k in range(1, 8):
            (self.M / "a" / f"{k}.mp3").unlink()
        with self.assertRaises(SystemExit):                               # many files gone
            crawl_drive.main(["--project", str(self.P)])
        self.assertEqual(before, self.raw())
        self.build("--allow-missing")
        gone = [r for r in tables.read_table(self.P / "data" / "items") if r["status"] == "removed"]
        self.assertEqual(len(gone), 7)                                    # their rows stay
        for p in (self.M / "a").glob("*.mp3"):
            p.unlink()
        with self.assertRaises(SystemExit):                               # an empty folder, whatever is allowed
            crawl_drive.main(["--project", str(self.P), "--allow-missing"])

    def test_fetch(self):
        row, dest = self.build()["FILE0000003"], Path(self.td.name) / "copy"
        p = self.M / "a" / "3.mp3"
        self.md5[p] = hashlib.md5(b"xxxx").hexdigest()
        self.assertEqual(sync.get_source(self.cfg, row, dest), (hashlib.sha256(b"xxxx").hexdigest(), 4))
        self.assertEqual(dest.read_bytes(), b"xxxx")
        self.md5[p] = "0" * 32
        with self.assertRaises(sync.DownloadError):
            sync.get_source(self.cfg, row, dest)
        with self.assertRaises(sync.DownloadError):
            sync.get_source(self.cfg, dict(row, size_bytes=9), dest)
        p.unlink()                                                        # the drive cannot give the file: the run stops
        with self.assertRaises(sync.QuotaError):
            sync.get_source(self.cfg, row, dest)

    def test_public_drive_is_untouched(self):
        seen, old = [], sync.download
        sync.download = lambda *a: seen.append(a) or ("s", 1)
        try:
            sync.get_source({"name": "gurari"}, {"drive_id": "D", "size_bytes": 5}, Path("x"))
            sync.get_source({"name": "gurari"}, {"drive_id": "D", "size_bytes": 5, "resource_key": "0-k"}, Path("x"))
        finally:
            sync.download = old
        self.assertEqual(seen, [("D", Path("x"), 5), ("D", Path("x"), 5, "0-k")])


class Quota(unittest.TestCase):
    def test_quota_page(self):
        import io
        class R(io.BytesIO):
            headers = {"Content-Type": "text/html"}
        calls, old = [], (sync.urllib.request.urlopen, sync.time.sleep)
        sync.urllib.request.urlopen = lambda *a, **k: calls.append(1) or R(b"<html><title>Google Drive - Quota exceeded</title>")
        sync.time.sleep = lambda s: None
        try:
            with tempfile.TemporaryDirectory() as td:
                with self.assertRaises(sync.DownloadError):               # gurari, baras: as before, after every try
                    sync.download("D", Path(td) / "x", 5)
                self.assertEqual(len(calls), sync.DOWNLOAD_TRIES)
                sync.QUOTA_STOPS = True
                with self.assertRaises(sync.QuotaError):                  # copied sources: once
                    sync.download("D", Path(td) / "x", 5)
                self.assertEqual(len(calls), sync.DOWNLOAD_TRIES + 1)
        finally:
            sync.QUOTA_STOPS = False
            sync.urllib.request.urlopen, sync.time.sleep = old


if __name__ == "__main__":
    unittest.main()
