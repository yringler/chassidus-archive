"""Offline regression tests for drive-sync: probe failures (#1), encode verdicts (#2), crawl validation and
prune rules (#4), the R2 lock (#5), orphans and reconcile (#6), move ordering, quarantine, Feb 29, manifest saves,
abort handling, and an end-to-end run.

Run: python3 drive-sync/tests/test_sync.py   (exit status = number of failed checks)

Never touches R2 or the network: a FakeS3 (with conditional-PUT semantics) stands in for boto3, AWS/R2 credentials
are removed from the environment, boto3.client and outbound sockets are made to raise, and Drive listing pages come
from tests/fixtures/drive_pages/. Everything the tests write (a scratch copy of the baras project, tmp dirs, encoded
audio) goes into a temporary directory. The baras copy is read from the live baras/ folder (raw/, data/, scripts/,
sync.json); the originals are only read. baras/raw/ is not committed: on a fresh clone, recapture it first
(baras/raw/README.md).
"""
import copy, csv, hashlib, io, json, os, shutil, socket, subprocess, sys, tempfile, threading, time
from pathlib import Path
from types import SimpleNamespace

sys.dont_write_bytecode = True
TESTS = Path(__file__).resolve().parent
REPO = TESTS.parents[1]
SCRIPTS = REPO / "drive-sync" / "scripts"
PAGES = TESTS / "fixtures" / "drive_pages"
CRED_VARS = ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN", "R2_ENDPOINT", "AWS_PROFILE")
for v in CRED_VARS:
    os.environ.pop(v, None)

import boto3  # noqa: E402
from botocore.exceptions import ClientError  # noqa: E402

BOTO_CALLS = []


def _no_boto(*a, **k):
    BOTO_CALLS.append((a, k))
    raise AssertionError("test tried to create a real boto3 client")


boto3.client = _no_boto
boto3.resource = _no_boto


def _no_net(*a, **k):
    raise AssertionError(f"test tried to open a network connection: {a[:2]}")


socket.socket.connect = _no_net
socket.socket.connect_ex = _no_net
socket.create_connection = _no_net

sys.path.insert(0, str(SCRIPTS))
import sync, normalize_audio as na, crawl_drive, project, source_catalog, tables  # noqa: E402

FX = None  # set in main(): the temporary working directory
FAILS = 0


def check(c, m):
    global FAILS
    print(("PASS " if c else "FAIL ") + m)
    FAILS += not c


def err(code, status):
    return ClientError({"Error": {"Code": code}, "ResponseMetadata": {"HTTPStatusCode": status}}, "op")


class FakeS3:
    def __init__(self):
        self.objs = {}      # key -> dict(body, etag, meta)
        self.lock = threading.Lock()
        self.puts = []      # (key, body) in order
        self.n = 0

    def _etag(self):
        self.n += 1
        return f'"e{self.n}"'

    def head_object(self, Bucket, Key):
        o = self.objs.get(Key)
        if not o:
            raise err("404", 404)
        return {"ContentLength": len(o["body"]), "ETag": o["etag"], "Metadata": dict(o["meta"])}

    def get_object(self, Bucket, Key):
        o = self.objs.get(Key)
        if not o:
            raise err("NoSuchKey", 404)
        return {"Body": io.BytesIO(o["body"]), "ETag": o["etag"]}

    def put_object(self, Bucket, Key, Body, IfNoneMatch=None, IfMatch=None, Metadata=None, ContentMD5=None, **kw):
        body = Body if isinstance(Body, bytes) else Body.read()
        with self.lock:
            cur = self.objs.get(Key)
            if IfNoneMatch == "*" and cur:
                raise err("PreconditionFailed", 412)
            if IfMatch is not None and (not cur or cur["etag"] != IfMatch):
                raise err("PreconditionFailed", 412)
            md5 = hashlib.md5(body).hexdigest()
            etag = f'"{md5}"' if ContentMD5 else self._etag()
            self.objs[Key] = {"body": body, "etag": etag, "meta": dict(Metadata or {})}
            self.puts.append((Key, body))
        return {"ETag": etag}

    def copy_object(self, Bucket, Key, CopySource, MetadataDirective):
        o = self.objs[CopySource["Key"]]
        self.objs[Key] = dict(o)

    def delete_object(self, Bucket, Key):
        self.objs.pop(Key, None)

    def list_objects_v2(self, Bucket, Prefix, ContinuationToken=None):
        ks = sorted(k for k in self.objs if k.startswith(Prefix))
        return {"Contents": [{"Key": k} for k in ks], "IsTruncated": False}

    def download_file(self, bucket, key, path):
        Path(path).write_bytes(self.objs[key]["body"])


def args(**kw):
    d = dict(dry_run=False, prune=False, retry_quarantined=False, compared_only=False, max_gb=None, mounted=False, jobs=4, tmp_dir=str(FX / "tmp"), only=None)
    d.update(kw)
    return SimpleNamespace(**d)


CFG = {"name": "t", "r2_prefix": "t/", "artist": "A", "album_format": ["{series}"], "r2_bucket": "b"}


def mk_sync(a=None, fake=None):
    fake = fake or FakeS3()
    s = sync.Sync(FX, CFG, a or args(), r2=sync.R2("b", "t/", False, client=fake))
    s.manifest = {"schema": 1, "project": "t", "r2_prefix": "t/", "files": {}}
    return s, fake


def row(did, key, **kw):
    r = {"drive_id": did, "drive_path": f"F/{did}", "folder_path": "F", "r2_audio_key": key, "size_bytes": 100,
         "drive_modified": "2026-01-01", "title": did, "series": "F", "drive_url": f"u/{did}", "part_number": None,
         "recorded_date": "", "language": "en", "excluded": ""}
    r.update(kw)
    return r


def uploaded(did, key, body=b"x" * 10, **kw):
    e = {"drive_id": did, "drive_path": f"F/{did}", "status": "uploaded", "r2_audio_key": key, "ok": True,
         "warnings": [], "source": {"size_bytes": 100, "drive_modified": "2026-01-01", "sha256": "s" + did},
         "output": {"size_bytes": len(body), "sha256": hashlib.sha256(body).hexdigest()},
         "tags": sync.tags_for(row(did, key), CFG), "tags_sha256": sync.sha_json(sync.tags_for(row(did, key), CFG)),
         "normalizer_version": na.VERSION}
    e.update(kw)
    return e


def put_obj(fake, key, did, body=b"x" * 10):
    fake.objs[key] = {"body": body, "etag": fake._etag(), "meta": {"drive-id": did}}


# ------------------------------------------------------------------ #1 probe failure
def test_probe_failure_catalog():
    mono = FX / "mono"
    shutil.rmtree(mono, ignore_errors=True)
    (mono / "baras").mkdir(parents=True)
    for d in ("raw", "data", "scripts"):
        shutil.copytree(REPO / "baras" / d, mono / "baras" / d, ignore=shutil.ignore_patterns("audio", "__pycache__"))
    shutil.copy(REPO / "baras/sync.json", mono / "baras/sync.json")
    os.symlink(REPO / "drive-sync", mono / "drive-sync")
    sizes_p = mono / "baras/raw/drive_sizes.json"
    sizes = json.loads(sizes_p.read_text())
    noext = "1nJp4M7d5f2OeXQieCxD0TmI9hE8P0UsH"          # extensionless m4a
    noext2 = "1wE2s5VRDpOr0aKs_B-1dTi-KOTDBwOY_"         # extensionless mp3
    sizes[noext] = {"size": None, "content_type": None, "last_modified": None, "status": "error: 429", "ok": False}
    sizes[noext2] = {"size": None, "content_type": None, "status": "error: timed out"}   # legacy format, no 'ok'
    sizes_p.write_text(json.dumps(sizes))
    subprocess.run([sys.executable, str(mono / "baras/scripts/build_catalog.py")], check=True, capture_output=True)
    rows = {r["drive_id"]: r for r in tables.load(mono / "baras", "files")}
    for d in (noext, noext2):
        check(rows[d]["r2_audio_key"].startswith("baras/audio/") and "probe_failed" in rows[d]["flags"],
              f"#1 probe failure keeps the R2 key of extensionless {d[:8]} (flag probe_failed)")
    # an HTML interstitial with a bogus size is also "unknown"
    sizes[noext] = {"size": 1234, "content_type": "text/html; charset=utf-8", "status": 200}
    sizes_p.write_text(json.dumps(sizes))
    subprocess.run([sys.executable, str(mono / "baras/scripts/build_catalog.py")], check=True, capture_output=True)
    rows = {r["drive_id"]: r for r in tables.load(mono / "baras", "files")}
    check(bool(rows[noext]["r2_audio_key"]), "#1 text/html probe answer keeps the R2 key")
    # plan: an uploaded file whose probe failed is left alone
    man = {"files": {noext2: uploaded(noext2, rows[noext2]["r2_audio_key"])}}
    jobs, counts = sync.plan([rows[noext2]], man, CFG, args())
    check(not jobs and counts["probe_failed"] == 1, f"#1 plan: probe-failed uploaded file -> no job ({dict(counts)})")
    # plan: even an (old-style) empty key never deletes without --prune
    r = dict(rows[noext2], r2_audio_key="", size_bytes=100)
    jobs, counts = sync.plan([r], man, CFG, args())
    check(not jobs and counts["kept_not_audio"] == 1, "#1 plan: catalog says not audio -> kept without --prune")
    jobs, counts = sync.plan([r], man, CFG, args(prune=True))
    check([j.action for j in jobs] == ["delete_not_audio"], "#1 plan: ... deleted only with --prune")
    # probe_sizes marks failures and HTML explicitly
    import probe_sizes
    orig = probe_sizes.urllib.request.urlopen

    class Resp:
        def __init__(self, h, st=200):
            self.headers, self.status = h, st
        def __enter__(self): return self
        def __exit__(self, *a): return False
    probe_sizes.urllib.request.urlopen = lambda *a, **k: Resp({"Content-Type": "text/html", "Content-Length": "999"})
    probe_sizes.time.sleep = lambda s: None
    p = probe_sizes.probe("x")
    check(p["ok"] is False and p["size"] is None, f"#1 probe_sizes: HTML answer -> ok=False, size None ({p['status'][:50]})")
    probe_sizes.urllib.request.urlopen = lambda *a, **k: Resp({"Content-Type": "audio/mpeg", "Content-Range": "bytes 0-0/555",
                                                               "Last-Modified": "Sun, 09 Feb 2020 02:39:57 GMT"}, 206)
    p = probe_sizes.probe("x")
    check(p["ok"] and p["size"] == 555 and p["last_modified"].startswith("Sun"), "#1 probe_sizes: normal answer keeps size + Last-Modified")
    probe_sizes.urllib.request.urlopen = orig


# ------------------------------------------------------------------ #1/#2 encode verdicts in the sync
def test_encode_verdicts():
    def run(exc, status="uploaded"):
        s, fake = mk_sync()
        did, key = "D1", "t/audio/F/D1.mp3"
        put_obj(fake, key, did)
        s.manifest["files"][did] = uploaded(did, key) if status == "uploaded" else None
        if status != "uploaded":
            s.manifest["files"].pop(did)
        orig_dl, orig_norm = sync.download, na.normalize
        sync.download = lambda fid, dest, size: (dest.write_bytes(b"z"), ("newsha", 100))[1]

        def boom(*a, **k):
            raise exc
        na.normalize = boom
        try:
            j = sync.Job("changed", did, row(did, key, size_bytes=200), s.current(did))
            out = s.run_job(j)
        finally:
            sync.download, na.normalize = orig_dl, orig_norm
        return out, s.current(did), key in fake.objs
    pdf = na.NormalizeError("source is not decodable audio (not_audio:pdf)", {"source": {"issues": ["not_audio:pdf"]}})
    out, e, present = run(pdf)
    check(out[0] == "skipped" and e["status"] == "skipped" and not present, "#2 positive PDF sniff -> skipped + upload deleted")
    killed = na.TransientError("ffprobe was killed by signal 2")
    out, e, present = run(killed)
    check(out[0] == "failed" and e["status"] == "uploaded" and present and e["attempts"] == 0,
          "#2 killed decoder -> failure, upload kept, no attempt counted")
    undec = na.NormalizeError("source looks like mp3 but did not decode (decode_failed)",
                              {"source": {"issues": ["decode_failed"], "sniffed_format": "mp3"}})
    out, e, present = run(undec)
    check(out[0] == "failed" and e["status"] == "uploaded" and present and e["r2_audio_key"] and e["attempts"] == 1,
          "#2 sniffed-audio decode failure -> failure (retried), upload + key kept")
    unk = na.NormalizeError("source is not decodable audio (not_audio:unknown)", {"source": {"issues": ["not_audio:unknown"]}})
    out, e, present = run(unk)
    check(out[0] == "failed" and present, "#2 unrecognised bytes for an uploaded file -> kept, flagged")
    out, e, present = run(unk, status="new")
    check(out[0] == "skipped", "#2 unrecognised bytes, never uploaded -> skipped")


# ------------------------------------------------------------------ #4 crawl + prune
def test_crawl_and_prune():
    pages = sorted(PAGES.glob("*.html"))
    ok = all(isinstance(crawl_drive.parse_listing(p.read_text()), list) for p in pages)
    check(ok, f"#4 real pages parse (2 empty folders + root): {[len(crawl_drive.parse_listing(p.read_text())) for p in pages]}")
    root = next(p for p in pages if "1xupXpJj" in p.name).read_text()
    for name, page in {"consent/throttle page": "<html><body>Before you continue to Google</body></html>",
                       "markup changed (entry class renamed)": root.replace('class="flip-entry-title"', 'class="x-title"'),
                       "listing container without entries or empty marker": root.split('<div class="flip-entries">')[0]
                       + '<div class="flip-entries"><div class="new-thing"></div></div></div></body></html>'}.items():
        try:
            crawl_drive.parse_listing(page)
            check(False, f"#4 {name} raises")
        except crawl_drive.CrawlError as e:
            check(True, f"#4 {name} raises CrawlError ({str(e)[:60]})")
    day = 24 * 3600
    t0 = 1_800_000_000
    iso = lambda t: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))
    m = uploaded("G", "t/audio/F/G.mp3", drive_parent_id="P1")
    cases = [("first time missing", dict(m), sync.Ctx(folder_ids={"P1"}, crawl_ts=t0, crawl_complete=True), "kept_deleted"),
             ("missing 12 h", dict(m, missing_since=iso(t0 - day / 2)), sync.Ctx(folder_ids={"P1"}, crawl_ts=t0, crawl_complete=True), "kept_deleted"),
             ("missing 25 h, parent gone", dict(m, missing_since=iso(t0 - 25 * 3600)), sync.Ctx(folder_ids={"P2"}, crawl_ts=t0, crawl_complete=True), "kept_deleted"),
             ("missing 25 h, crawl not validated", dict(m, missing_since=iso(t0 - 25 * 3600)), sync.Ctx(folder_ids={"P1"}, crawl_ts=t0), "kept_deleted"),
             ("missing 25 h, parent listed", dict(m, missing_since=iso(t0 - 25 * 3600)), sync.Ctx(folder_ids={"P1"}, crawl_ts=t0, crawl_complete=True), "delete_pruned"),
             ("no parent id, folder path listed", dict(m, missing_since=iso(t0 - 25 * 3600), drive_parent_id=None), sync.Ctx(folder_paths={"F"}, crawl_ts=t0, crawl_complete=True), "delete_pruned")]
    for name, e, ctx, want in cases:
        jobs, counts = sync.plan([], {"files": {"G": e}}, CFG, args(prune=True), ctx)
        check(counts[want] == 1, f"#4 prune: {name} -> {want} ({dict(counts)})")
    jobs, counts = sync.plan([], {"files": {"G": dict(m, missing_since=iso(t0 - 30 * day))}}, CFG, args(),
                             sync.Ctx(folder_ids={"P1"}, crawl_ts=t0, crawl_complete=True))
    check(counts["kept_deleted"] == 1, "#4 without --prune nothing is ever deleted")


# ------------------------------------------------------------------ #5 lock
def test_lock():
    fake = FakeS3()
    a, _ = mk_sync(fake=fake)
    a.acquire_lock()
    check(a.lock_held, "#5 first run takes the lock")
    b, _ = mk_sync(fake=fake)
    try:
        b.acquire_lock(); check(False, "#5 second run refused")
    except SystemExit as e:
        check("another sync" in str(e), "#5 second run refused while the lock is fresh")
    a.heartbeat()
    check(not a.lock_lost.is_set(), "#5 heartbeat with our ETag succeeds")
    # stale lock, two runs race for it: only one wins
    body = json.loads(fake.objs["t/catalog/sync.lock"]["body"]); body["heartbeat"] -= 3600
    fake.objs["t/catalog/sync.lock"]["body"] = json.dumps(body).encode()
    c, _ = mk_sync(fake=fake); d, _ = mk_sync(fake=fake)
    orig_get = sync.R2.get
    got = {}

    def racing_get(self, key):   # both read the same stale lock before either writes
        if key not in got:
            got[key] = orig_get(self, key)
        return got[key]
    sync.R2.get = racing_get
    res = []
    for x in (c, d):
        try:
            x.acquire_lock(); res.append("won")
        except SystemExit as e:
            res.append("lost")
    sync.R2.get = orig_get
    check(sorted(res) == ["lost", "won"], f"#5 stale-lock takeover is atomic: {res}")
    # the original holder's heartbeat now fails -> stop, no more manifest saves
    a.manifest["files"]["X"] = {"status": "failed"}
    nputs = len(fake.puts)
    a.heartbeat()
    check(a.lock_lost.is_set() and a.stop.is_set(), "#5 heartbeat finding another token -> lock lost, stop")
    a.save_manifest(force=True)
    check(len(fake.puts) == nputs, "#5 after losing the lock the manifest is not saved")
    a.lock_released.set(); c.lock_released.set(); d.lock_released.set()


# ------------------------------------------------------------------ #6 orphans
def test_orphans():
    # a failure after a good record() must not clobber the new entry
    s, fake = mk_sync()
    did = "N1"
    good = uploaded(did, "t/audio/F/N1.mp3")
    s.manifest["files"][did] = good
    out = s.fail(sync.Job("new", did, row(did, "t/audio/F/N1.mp3"), None), "RuntimeError: delete of old key failed")
    e = s.current(did)
    check(e["status"] == "uploaded" and e["r2_audio_key"] == "t/audio/F/N1.mp3" and e["last_error"],
          "#6 failure after a recorded upload keeps r2_audio_key (plan-time snapshot was None)")
    # exclusion removes an upload the manifest never heard of
    s, fake = mk_sync()
    put_obj(fake, "t/audio/F/E1.mp3", "E1")
    put_obj(fake, "t/audio/F/E2.mp3", "SOMEONE_ELSE")
    jobs, counts = sync.plan([row("E1", "t/audio/F/E1.mp3", excluded="yes"), row("E2", "t/audio/F/E2.mp3", excluded="yes")],
                             s.manifest, CFG, args())
    for j in jobs:
        s.run_job(j)
    check("t/audio/F/E1.mp3" not in fake.objs and "t/audio/F/E2.mp3" in fake.objs,
          "#6 excluded: unrecorded own upload deleted; another file's object at that key left alone")
    # delete_excluded also removes the object at the catalog key when it differs from the manifest key
    s, fake = mk_sync()
    put_obj(fake, "t/audio/old/E3.mp3", "E3"); put_obj(fake, "t/audio/new/E3.mp3", "E3")
    s.manifest["files"]["E3"] = uploaded("E3", "t/audio/old/E3.mp3")
    jobs, _ = sync.plan([row("E3", "t/audio/new/E3.mp3", excluded="yes")], s.manifest, CFG, args())
    [s.run_job(j) for j in jobs]
    check(not any("E3" in k for k in fake.objs) and "E3" not in s.manifest["files"],
          "#6 delete_excluded removes both the manifest key and the catalog key")
    # reconcile
    s, fake = mk_sync()
    s.manifest["files"]["A"] = uploaded("A", "t/audio/A.mp3"); put_obj(fake, "t/audio/A.mp3", "A")
    s.manifest["files"]["B"] = uploaded("B", "t/audio/B-new.mp3"); put_obj(fake, "t/audio/B-new.mp3", "B")
    put_obj(fake, "t/audio/B-old.mp3", "B")             # stale copy left by a crash
    put_obj(fake, "t/audio/Z.mp3", "Z")                 # drive-id unknown to manifest and catalog
    put_obj(fake, "t/audio/U.mp3", "U")                 # killed-run upload: in catalog, not in manifest
    fake.objs["t/audio/foreign.mp3"] = {"body": b"f", "etag": "x", "meta": {}}   # no metadata: not ours
    s.manifest["files"]["M"] = uploaded("M", "t/audio/M.mp3")  # object missing
    rows = [row("A", "t/audio/A.mp3"), row("B", "t/audio/B-new.mp3"), row("U", "t/audio/U.mp3")]
    rep = s.reconcile(rows, delete=False)
    want = {"ok": 2, "orphan_stale_key": 1, "orphan_unknown_drive_id": 1, "unrecorded_upload": 1,
            "no_drive_id_metadata": 1, "manifest_entry_without_object": 1}
    check(all(rep.get(k) == v for k, v in want.items()) and len(fake.objs) == 6, f"#6 reconcile report-only: {rep}")
    rep = s.reconcile(rows, delete=True)
    check(rep.get("deleted") == 2 and "t/audio/B-old.mp3" not in fake.objs and "t/audio/Z.mp3" not in fake.objs
          and "t/audio/U.mp3" in fake.objs and "t/audio/foreign.mp3" in fake.objs,
          "#6 reconcile --prune deletes only stale/unknown-id orphans")


# ------------------------------------------------------------------ minor: move ordering
def test_move_order():
    s, fake = mk_sync(args(jobs=4))
    # renumbering cascade: 1->2, 2->3, 3->4 ; and a swap X<->Y
    plan_rows = []
    for i in (1, 2, 3):
        did = f"S{i}"
        put_obj(fake, f"t/audio/F/{i}.mp3", did, body=did.encode() * 5)
        s.manifest["files"][did] = uploaded(did, f"t/audio/F/{i}.mp3", body=did.encode() * 5)
        plan_rows.append(row(did, f"t/audio/F/{i + 1}.mp3"))
    for did, a_, b_ in (("X", "x", "y"), ("Y", "y", "x")):
        put_obj(fake, f"t/audio/F/{a_}.mp3", did, body=did.encode() * 7)
        s.manifest["files"][did] = uploaded(did, f"t/audio/F/{a_}.mp3", body=did.encode() * 7)
        plan_rows.append(row(did, f"t/audio/F/{b_}.mp3"))
    for r in plan_rows:    # same tags as before so only the key changes
        s.manifest["files"][r["drive_id"]]["tags_sha256"] = sync.sha_json(sync.tags_for(r, CFG))
    jobs, counts = sync.plan(plan_rows, s.manifest, CFG, args())
    check(counts["move"] == 5, f"plan: 5 moves ({dict(counts)})")
    orig = sync.Sync.encode
    sync.Sync.encode = lambda self, job, tmp: (_ for _ in ()).throw(AssertionError("fallback re-encode used"))
    try:
        done = s.execute(jobs, None)
    finally:
        sync.Sync.encode = orig
    objs = {k: o["meta"]["drive-id"] for k, o in fake.objs.items()}
    want = {"t/audio/F/2.mp3": "S1", "t/audio/F/3.mp3": "S2", "t/audio/F/4.mp3": "S3",
            "t/audio/F/y.mp3": "X", "t/audio/F/x.mp3": "Y"}
    check(objs == want and all(s.manifest["files"][d]["r2_audio_key"] == k for k, d in want.items())
          and not s.failures, f"minor: cascade + swap moved without re-encode, no leftovers ({dict(done)})")


# ------------------------------------------------------------------ minor: quarantine, Feb 29, saves, abort, manifest guard
def test_minor():
    s, fake = mk_sync()
    r = row("Q", "t/audio/F/Q.mp3")
    orig = sync.download
    sync.download = lambda *a: (_ for _ in ()).throw(sync.DownloadError("HTML page"))
    try:
        for i in range(3):
            jobs, counts = sync.plan([r], s.manifest, CFG, args())
            [s.run_job(j) for j in jobs]
    finally:
        sync.download = orig
    e = s.current("Q")
    jobs, counts = sync.plan([r], s.manifest, CFG, args())
    check(e["attempts"] == 3 and e["quarantined"] and counts["quarantined"] == 1 and not jobs,
          "minor: 3 failures on one source -> quarantined, not retried")
    jobs, counts = sync.plan([r], s.manifest, CFG, args(retry_quarantined=True))
    check(counts["retry"] == 1, "minor: --retry-quarantined retries it")
    jobs, counts = sync.plan([dict(r, size_bytes=101)], s.manifest, CFG, args())
    check(counts["retry"] == 1, "minor: a changed source leaves quarantine")
    # Drive Last-Modified catches a same-day, same-size replacement
    m = uploaded("L", "t/audio/F/L.mp3"); m["source"]["drive_last_modified"] = "Sun, 09 Feb 2020 02:39:57 GMT"
    jobs, counts = sync.plan([row("L", "t/audio/F/L.mp3")], {"files": {"L": m}}, CFG, args(),
                             sync.Ctx(last_modified={"L": "Mon, 10 Feb 2020 08:00:00 GMT"}))
    check(counts["changed"] == 1, "minor: same size + same day, new Last-Modified -> changed")
    m2 = uploaded("L", "t/audio/F/L.mp3")
    jobs, counts = sync.plan([row("L", "t/audio/F/L.mp3")], {"files": {"L": m2}}, CFG, args(),
                             sync.Ctx(last_modified={"L": "Mon, 10 Feb 2020 08:00:00 GMT"}))
    check(counts["noop"] == 1 and m2["source"]["drive_last_modified"], "minor: entries without Last-Modified are backfilled, not re-encoded")
    # Feb 29
    from datetime import date
    for proj in ("gurari", "baras"):
        import importlib.util
        sp = importlib.util.spec_from_file_location(f"bc_{proj}", REPO / proj / "scripts/build_catalog.py")
        bc = importlib.util.module_from_spec(sp); sp.loader.exec_module(bc)
        got = [bc.parse_drive_date("Feb 29", date(2029, 1, 10)), bc.parse_drive_date("Feb 29", date(2028, 3, 1)),
               bc.parse_drive_date("Mar 10", date(2026, 12, 10)), bc.parse_drive_date("Dec 11", date(2026, 12, 10))]
        check(got == ["2028-02-29", "2028-02-29", "2026-03-10", "2025-12-11"], f"minor: {proj} parse_drive_date Feb 29 -> {got}")
    # serialized saves: many concurrent records, the last PUT holds everything
    s, fake = mk_sync()
    import sync as S
    S.SAVE_EVERY_FILES = 1
    ths = [threading.Thread(target=s.record, args=(f"id{i}", {"status": "failed"})) for i in range(40)]
    [t.start() for t in ths]; [t.join() for t in ths]
    S.SAVE_EVERY_FILES = 10
    last = json.loads([b for k, b in fake.puts if k == "t/catalog/manifest.json"][-1])
    check(len(last["files"]) == 40, f"minor: serialized manifest saves, last PUT has all 40 entries ({len(last['files'])})")
    # abort: workers stop saving
    s, fake = mk_sync()
    s.abort.set(); n = len(fake.puts)
    s.record("x", {"status": "failed"}); s.unsaved = 99; s.save_manifest(worker=True)
    out = s.fail(sync.Job("new", "y", row("y", "t/audio/y.mp3"), None), "killed")
    check(len(fake.puts) == n and "y" not in s.manifest["files"], "minor: after a second Ctrl-C workers neither save nor record failures")
    check(s.run_job(sync.Job("new", "z", row("z", "t/audio/z.mp3"), None))[0] == "not_started", "minor: no new job starts after abort")


def test_main_guards():
    """Corrupt manifest: the real error surfaces (no AttributeError), lock released."""
    mono = FX / "mono"
    fake = FakeS3()
    fake.objs["baras/catalog/manifest.json"] = {"body": b"{not json", "etag": "e", "meta": {}}
    orig = sync.R2
    sync.R2 = lambda b, p, read_only: orig(b, p, read_only, client=fake)
    try:
        sync.main(["--project", str(mono / "baras"), "--no-build", "--only", "x"])
        check(False, "corrupt manifest stops the run")
    except SystemExit as e:
        check("not valid JSON" in str(e) and "baras/catalog/sync.lock" not in fake.objs
              and fake.objs["baras/catalog/manifest.json"]["body"] == b"{not json",
              f"minor: corrupt manifest -> clear SystemExit, manifest untouched, lock released ({str(e)[:50]})")
    except AttributeError as e:
        check(False, f"AttributeError masked the error: {e}")
    finally:
        sync.R2 = orig


def test_main_end_to_end():
    """Real normalize on a synthetic source, fake download + fake R2: the whole run, then a no-op rerun."""
    mono = FX / "mono"
    fake = FakeS3()
    orig_r2, orig_dl = sync.R2, sync.download
    src = FX / "audio" / "src.mp3"
    rows = tables.load(mono / "baras", "files")
    did = "1Q_PSOpioAbongQ4dbZA2ExSNhKWmhjRP"
    sync.R2 = lambda b, p, read_only: orig_r2(b, p, read_only, client=fake)

    def dl(fid, dest, size):
        shutil.copy(src, dest)
        return hashlib.sha256(dest.read_bytes()).hexdigest(), size
    sync.download = dl
    try:
        rc = sync.main(["--project", str(mono / "baras"), "--no-build", "--only", did, "--tmp-dir", str(FX / "tmp")])
        key = next(r["r2_audio_key"] for r in rows if r["drive_id"] == did)
        man = json.loads(fake.objs["baras/catalog/manifest.json"]["body"])
        check(rc == 0 and key in fake.objs and man["files"][did]["status"] == "uploaded"
              and man["files"][did].get("drive_parent_id") and "baras/catalog/sync.lock" not in fake.objs,
              f"e2e: upload recorded with parent id, lock released (rc={rc})")
        # local audio table: sharded JSONL keyed by hash_key(drive_id), no single JSON/CSV in data/audio/
        adir = mono / "baras/data/audio/files"
        arows = tables.load(mono / "baras", "audio_files") or []
        check(not tables.shards.verify(str(adir)) and [r["drive_id"] for r in arows] == [did]
              and arows[0]["key"] == tables.hash_key(did) and arows[0]["status"] == "uploaded"
              and not (mono / "baras/data/audio/files.json").exists()
              and (mono / "baras/data/export/audio_files.csv").exists(),
              "e2e: data/audio/files/ written as verified shards (key = hash_key(drive_id)) + CSV export")
        # R2 catalog copies stay single JSON files, rows in path order, without the shard key
        body = fake.objs.get("baras/catalog/files.json", {}).get("body", b"")
        cat = json.loads(body or b"null")
        check(isinstance(cat, list) and len(cat) == len(rows) and "key" not in cat[0]
              and [{k: v for k, v in c.items() if k != "public_url"} for c in cat] == json.loads(tables.as_json(rows))
              and "series.json" in " ".join(fake.objs),
              "e2e: R2 catalog/files.json + series.json are single JSON lists without `key`")
        cfg = project.load_config(mono / "baras")
        up = {d for d, e in json.loads(fake.objs["baras/catalog/manifest.json"]["body"])["files"].items()
              if e["status"] == "uploaded"}
        check(all(c["public_url"] == (project.public_url(cfg, c["r2_audio_key"]) if c["drive_id"] in up else "") for c in cat)
              and any(c["public_url"] for c in cat) == bool(cfg.get("public_base_url") and up),
              "e2e: R2 files.json adds public_url (base + encoded key) for uploaded files only")
        n = len(fake.puts)
        rc = sync.main(["--project", str(mono / "baras"), "--no-build", "--only", did, "--tmp-dir", str(FX / "tmp")])
        audio_puts = [k for k, _ in fake.puts[n:] if "/audio/" in k]
        check(rc == 0 and not audio_puts, "e2e: rerun does no audio work")
    finally:
        sync.R2, sync.download = orig_r2, orig_dl


def test_moves_only():
    """--moves-only: no raw/ needed, the copy verified, the old key kept with --keep-old, a file not in the catalog left as it is."""
    pdir = FX / "moves"
    pdir.mkdir()
    (pdir / "sync.json").write_text(json.dumps({"name": "moves", "r2_bucket": "b", "r2_prefix": "moves/", "audio_mode": "copy",
                                                "drive_root_id": "r", "artist": "A", "album_format": ["A"], "public_base_url": "https://x/"}))
    old, new = "moves/staging/F1.mp3", "moves/audio/A/F1.mp3"
    files = [row("F1", old), row("F2", "moves/staging/F2.mp3")]
    check(source_catalog.place(files, {"F1": new}) == 1 and [f["r2_audio_key"] for f in files] == [new, "moves/staging/F2.mp3"],
          "moves-only: the layout's key goes on the committed catalog row, others keep theirs")
    tables.save(pdir, "files", files, "test")
    fake = FakeS3()
    none = {"tags": {}, "tags_sha256": sync.sha_json({}), "normalizer_version": sync.COPY_VERSION}
    gone = uploaded("GONE", "moves/staging/GONE.mp3", **none)
    for did in ("F1", "GONE"):
        fake.objs[f"moves/staging/{did}.mp3"] = {"body": b"x" * 10, "etag": "e", "meta": {"drive-id": did}}
    fake.objs["moves/catalog/manifest.json"] = {"etag": "e", "meta": {}, "body": json.dumps(
        {"schema": 1, "project": "moves", "r2_prefix": "moves/", "files": {"F1": uploaded("F1", old, **none), "GONE": gone}}).encode()}
    orig = sync.R2, sync.download
    sync.R2 = lambda b, p, read_only: orig[0](b, p, read_only, client=fake)
    sync.download = lambda *a, **k: check(False, "moves-only: nothing is downloaded")
    try:
        rc = sync.main(["--project", str(pdir), "--no-build", "--moves-only", "--keep-old"])
        man = json.loads(fake.objs["moves/catalog/manifest.json"]["body"])["files"]
        check(rc == 0 and man["F1"]["r2_audio_key"] == new and {old, new} <= set(fake.objs), "moves-only: moved, old key kept")
        check(man["GONE"] == gone and "moves/staging/GONE.mp3" in fake.objs and "F2" not in man,
              "moves-only: a missing file is not marked or deleted, a new one is left for a real sync")
    finally:
        sync.R2, sync.download = orig


def make_src_mp3(path: Path):
    """A short synthetic MP3 standing in for a Drive download in the end-to-end test."""
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=f=220:d=20",
                    "-af", "volume=0.3", "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k", str(path)],
                   check=True)


def test_offline_guards():
    check(not any(os.environ.get(v) for v in CRED_VARS), "guard: no AWS/R2 credentials in the environment")
    try:
        sync.R2("b", "t/", True)
        check(False, "guard: R2 without a client refuses to start")
    except SystemExit as e:
        check("missing environment variable" in str(e) and not BOTO_CALLS,
              f"guard: R2 without credentials refuses to start, boto3 never called ({str(e)[:60]})")


def main():
    global FX
    with tempfile.TemporaryDirectory(prefix="drive-sync-test-sync-") as tmp:
        FX = Path(tmp)
        (FX / "tmp").mkdir()
        (FX / "audio").mkdir()
        make_src_mp3(FX / "audio" / "src.mp3")
        orig_sleep = time.sleep
        for t in (test_offline_guards, test_probe_failure_catalog, test_encode_verdicts, test_crawl_and_prune,
                  test_lock, test_orphans, test_move_order, test_minor, test_moves_only, test_main_guards, test_main_end_to_end):
            print(f"--- {t.__name__}")
            try:
                t()
            except Exception as e:  # a crash counts as a failure; carry on with the other groups
                import traceback
                traceback.print_exc()
                check(False, f"{t.__name__} crashed: {type(e).__name__}: {e}")
            finally:
                time.sleep = orig_sleep
        check(not BOTO_CALLS, "guard: no real boto3 client was created during the run")
    print("FAILURES:", FAILS)
    return FAILS


if __name__ == "__main__":
    sys.exit(main())
