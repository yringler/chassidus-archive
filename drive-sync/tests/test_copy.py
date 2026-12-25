"""Offline tests of the copied sources ("audio_mode": "copy"): bytes kept, duplicate hold, two roots, a renamed file,
resource keys, videos and documents, and that the encoded projects' settings are unchanged.

Run: python drive-sync/tests/test_copy.py    (needs ffmpeg; no network, no R2: the FakeS3 of test_sync.py)
"""
import wave
import hashlib, json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_sync as T  # noqa: E402  (blocks boto3 and sockets)
import numpy as np  # noqa: E402
import sync, project, crawl_drive, probe_sizes, source_catalog, audio_match, match_store, tables  # noqa: E402

check = T.check


def talk(path: Path, seed: int, seconds: int, *enc):
    """Noise with the loudness of speech, so two seeds are two classes."""
    r = np.random.default_rng(seed)
    n = seconds * 4
    env = 10 ** (np.convolve(r.normal(0, 1, n + 8), np.ones(4) / 2, "same")[:n] * 0.3 - 1.2)
    pcm = (np.repeat(env, 2000) * r.normal(0, 1, n * 2000) * 8000).clip(-32000, 32000).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", "8000", "-ac", "1", "-i", "pipe:0", *enc, str(path)],
                   input=pcm, check=True)


def tree(names, when="2026-12-20T00:00:00Z", labels=("a", "b")):
    """names: {id: (root, file name)}"""
    items = [{"id": "root" + x, "name": x, "kind": "folder", "parent": None, "path": x, "depth": 0, "child_count": 9} for x in labels]
    items += [{"id": i, "name": n, "kind": "file", "parent": "root" + r, "path": f"{r}/{n}", "depth": 1, "icon_type": "",
               "drive_modified": "Dec 1", **({"resource_key": "0-k"} if i == "F1" else {})} for i, (r, n) in names.items()]
    return {"root": "roota", "roots": ["roota", "rootb"], "complete": True, "crawled_at": when, "items": items}


def main():
    with tempfile.TemporaryDirectory(prefix="drive-sync-test-copy-") as td:
        td = Path(td)
        src = td / "src"
        src.mkdir()
        talk(src / "F1", 1, 200, "-f", "mp3", "-b:a", "64k")
        talk(src / "F2", 1, 200, "-f", "mp3", "-b:a", "32k", "-af", "volume=0.6")      # the same class, re-encoded
        talk(src / "F3", 2, 200, "-f", "wav")
        talk(src / "F4", 3, 200, "-f", "asf", "-c:a", "wmav2")                         # a WMA
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=s=64x64:r=2:d=200", "-i", str(src / "F3"),
                        "-map", "0:v", "-map", "1:a", "-af", "areverse", "-c:v", "mpeg4", "-c:a", "aac", "-f", "mp4", str(src / "F5")], check=True)
        shutil.copy(src / "F3", src / "F7")                                            # byte for byte
        (src / "F6").write_bytes(b"%PDF-1.4 hello")
        whole = (src / "F3").read_bytes()
        (td / "raw.src").write_bytes(whole[whole.index(b"data") + 8:])                 # a WAV that lost its header
        lost = sync.source_facts(td / "raw.src")["codec"]
        sync.add_wav_header(td / "raw.src", 8000, 1)
        with wave.open(str(td / "raw.src")) as w:
            check(sync.source_facts(td / "raw.src")["codec"] == "pcm_s16le" and w.getnframes() == 200 * 8000 and w.getframerate() == 8000
                  and whole.endswith(w.readframes(10 ** 7)), f"a lost WAV header is put back and the sound is unchanged (before: {lost})")
        P = td / "newsrc"
        (P / "raw").mkdir(parents=True)
        cfg = {"name": "newsrc", "r2_bucket": "b", "r2_prefix": "newsrc/", "audio_mode": "copy", "artist": "A", "album_format": ["A"],
               "drive_roots": [{"id": "roota", "label": "a"}, {"id": "rootb", "label": "b"}], "public_base_url": "https://x/"}
        (P / "sync.json").write_text(json.dumps(cfg), encoding="utf-8")
        names = {"F1": ("a", "one.mp3"), "F2": ("b", "one again.mp3"), "F3": ("a", "two.wav"), "F4": ("a", "three.wma"),
                 "F5": ("b", "film.mp4"), "F6": ("b", "sheet.pdf"), "F7": ("b", "two copy.wav")}
        ctype = {"F4": "audio/x-ms-wma", "F5": "video/mp4", "F6": "application/pdf"}
        def capture(nm, **kw):
            (P / "raw/drive_tree.json").write_text(json.dumps(tree(nm, **kw)), encoding="utf-8")
            (P / "raw/drive_sizes.json").write_text(json.dumps({i: {
                "size": (src / i).stat().st_size, "content_type": ctype.get(i, "audio/mpeg"), "status": 206, "ok": True,
                "last_modified": "Tue, 01 Dec 2026 10:00:00 GMT"} for i in nm}), encoding="utf-8")
            source_catalog.build(P)
        capture(names)
        rows = {r["drive_id"]: r for r in tables.load(P, "files")}
        check([r["id"] for r in project.roots(cfg, P)] == ["roota", "rootb"] and rows["F1"]["drive_path"] == "a/one.mp3"
              and rows["F5"]["drive_root"] == "rootb", "two Drive roots make one catalog, each path starting with its label")
        check(rows["F1"]["r2_audio_key"] == "newsrc/staging/F1.mp3" and rows["F4"]["r2_audio_key"].endswith("F4.mp3")
              and rows["F3"]["r2_audio_key"].endswith("F3.mp3") and rows["F6"]["r2_audio_key"] == "", "keys follow the Drive id; WMA and WAV become mp3; a PDF has none")

        fake, asked = T.FakeS3(), []
        real = sync.R2, sync.download, match_store.matcher
        sync.R2 = lambda b, p, read_only, client=None: real[0](b, p, read_only, client=fake)

        def dl(fid, dest, size, rkey=None):
            asked.append((fid, rkey))
            shutil.copy(src / fid, dest)
            return hashlib.sha256(dest.read_bytes()).hexdigest(), size
        sync.download = dl
        store = td / "env"

        def matcher(c, r2, log=print, folder=store, archive=True):
            st = audio_match.Store(folder)
            st.load()
            match_store.fill(st, lambda _: r2, [cfg], log)
            return audio_match.Matcher(st, None)
        match_store.matcher = matcher
        run = lambda *x: sync.main(["--project", str(P), "--no-build", "--jobs", "1", "--tmp-dir", str(td), *x])  # noqa: E731
        man = lambda: json.loads(fake.objs["newsrc/catalog/manifest.json"]["body"])["files"]  # noqa: E731
        try:
            check(run("--dry-run") == 0 and not fake.objs, "a dry run writes nothing")
            rc = run()
            m = man()
            st = {k: e["status"] for k, e in m.items()}
            check(rc == 0 and st == {"F1": "uploaded", "F2": "held", "F3": "uploaded", "F4": "uploaded", "F5": "uploaded", "F7": "held"},
                  f"new files go up, copies are held, the PDF is not fetched ({st})")
            check(m["F2"]["match"]["same_as"] == "newsrc/drive:F1" and m["F2"]["match"]["method"] == "audio_envelope"
                  and m["F7"]["match"]["method"] == "bytes", "the held copies name their recording and how it was known")
            k = m["F1"]["r2_audio_key"]
            check(fake.objs[k]["body"] == (src / "F1").read_bytes() and m["F1"]["method"] == "copy", "an mp3 is in R2 byte for byte")
            w = fake.objs["newsrc/staging/F3.mp3"]["body"]
            check(m["F3"]["method"] == "derived_from_wav" and sync.na._sniff(w)[0] == "mp3" and m["F3"]["content_type"] == "audio/mpeg"
                  and abs(len(w) - 200 * 8000) < 20000 and m["F3"]["output"]["sha256"] == hashlib.sha256(w).hexdigest()
                  and m["F3"]["source"]["sha256"] == hashlib.sha256((src / "F3").read_bytes()).hexdigest(),
                  "a WAV gives a 64 kbps mp3; the source's own hash is kept")
            # a run before this rule copied the WAV itself: the next run puts the mp3 in its place and removes the WAV
            old = json.loads(fake.objs["newsrc/catalog/manifest.json"]["body"])
            old["files"]["F3"].update(method="copy", r2_audio_key="newsrc/staging/F3.wav", content_type="audio/wav")
            fake.objs["newsrc/catalog/manifest.json"]["body"] = json.dumps(old).encode()
            fake.objs["newsrc/staging/F3.wav"] = dict(fake.objs.pop("newsrc/staging/F3.mp3"), body=(src / "F3").read_bytes())
            check(run() == 0 and man()["F3"]["method"] == "derived_from_wav" and man()["F3"]["status"] == "uploaded"
                  and fake.objs["newsrc/staging/F3.mp3"]["body"] == w and "newsrc/staging/F3.wav" not in fake.objs
                  and man()["F1"]["method"] == "copy", "a WAV already copied is replaced by its mp3")
            check(m["F4"]["method"] == "derived_from_asf" or m["F4"]["method"].startswith("derived_from_"), f"WMA: {m['F4']['method']}")
            check(m["F5"]["method"] == "derived_from_video"
                  and sync.na._sniff(fake.objs["newsrc/staging/F5.mp3"]["body"])[0] == "mp3", "a video gives an mp3")
            check(not [k for k in fake.objs if "F2" in k and "staging" in k], "a held copy is never uploaded")
            check(("F1", "0-k") in asked and ("F3", None) in asked, "a resource key is sent for the file that has one")
            t = {r["drive_id"]: r for r in tables.load(P, "audio_files")}
            check(t["F2"]["match_verdict"] == "same" and t["F2"]["r2_audio_key"] in (None, "") and t["F3"]["source_sha256"]
                  and "source_loudness_I" not in t["F1"], "the verdicts are in data/audio/files/")
            n = len(asked)
            # a rename and a move to the other root: same ids
            capture(dict(names, F1=("b", "renamed.mp3"), F2=("a", "moved copy.mp3")), when="2026-12-22T00:00:00Z")
            check(run() == 0 and len(asked) == n and man()["F2"]["status"] == "held"
                  and "newsrc/staging/F1.mp3" in fake.objs, "renamed and moved files: nothing fetched, no second copy, the hold stays")
            items = {r["item_id"]: r for r in tables.read_table(P / "data/items")}
            check(items["drive:F1"]["path"] == "b/renamed.mp3" and items["drive:F1"]["first_seen"] == "2026-12-20"
                  and items["drive:F1"]["last_seen"] == "2026-12-22", "the item keeps its id and first date under its new path")
            # a fresh clone: no envelopes on this computer; a new upload of an old class appears in Drive
            shutil.rmtree(store)
            shutil.copy(src / "F2", src / "F8")
            with (src / "F8").open("ab") as f:
                f.write(b"\0" * 100)
            capture(dict(names, F8=("a", "again.mp3")), when="2026-12-23T00:00:00Z")
            check(run() == 0 and len(asked) == n + 1 and man()["F8"]["status"] == "held"
                  and man()["F8"]["match"]["same_as"] == "newsrc/drive:F1",
                  "a later run on another computer compares with the envelopes in R2 and names the kept recording")
            # compared before the bucket could be written: a held copy is not downloaded again
            import compare_pass
            shutil.copy(src / "F2", src / "F9")
            with (src / "F9").open("ab") as f:
                f.write(b"\0" * 50)
            capture(dict(names, F8=("a", "again.mp3"), F9=("a", "and again.mp3")), when="2026-12-23T12:00:00Z")
            row = next(r for r in tables.load(P, "files") if r["drive_id"] == "F9")
            m9 = matcher(cfg, sync.R2("b", "newsrc/", True)).check("newsrc/drive:F9", src / "F9", "", None, "s9")
            compare_pass.FOLDER = td / "cmp"
            compare_pass.FOLDER.mkdir()
            (compare_pass.FOLDER / "newsrc.jsonl").write_text(json.dumps({"drive_id": "F9", "size_bytes": row["size_bytes"],
                "drive_modified": row["drive_modified"], "format": "mp3", "codec": "mp3", "match": m9}) + "\n", encoding="utf-8")
            compare_pass.load.__defaults__ = (compare_pass.FOLDER,)
            k = len(asked)
            check(run("--compared-only") == 0 and len(asked) == k and man()["F9"]["status"] == "held"
                  and man()["F9"]["match"]["same_as"] == "newsrc/drive:F1", "a copy confirmed by an earlier compare pass is held without a download")
            # a file gone from Drive keeps its object, its manifest entry and its row
            gone = {k: v for k, v in names.items() if k != "F3"}
            capture(gone, when="2026-12-24T00:00:00Z")
            run()
            items = {r["item_id"]: r for r in tables.read_table(P / "data/items")}
            check("newsrc/staging/F3.mp3" in fake.objs and "F3" in man() and items["drive:F3"]["status"] == "removed"
                  and items["drive:F3"]["removed_seen"] == "2026-12-24", "a file gone from Drive is kept, marked removed")
            try:
                sync.R2("b", "newsrc/", False).put_bytes("gurari/x", b"", "a/b", "")
                check(False, "the prefix guard refuses another project's key")
            except Exception:
                check("gurari/x" not in fake.objs, "the prefix guard refuses another project's key")
        finally:
            sync.R2, sync.download, match_store.matcher = real
        check(probe_sizes.rk_header("A", "0-k") == {"X-Goog-Drive-Resource-Keys": "A/0-k"} and not probe_sizes.rk_header("A", None),
              "probe: header only with a key")
    for name in ("gurari", "baras"):
        c = project.load_config(project.MONOREPO / name)
        check(not sync.copies(c) and project.audio_dir(c) == "audio/" and sync.version(c) == sync.na.VERSION
              and len(project.roots(c, project.MONOREPO / name)) == 1, f"{name}: still encoded, audio/, one root")
    print("FAILURES:", T.FAILS)
    return T.FAILS


if __name__ == "__main__":
    sys.exit(main())
