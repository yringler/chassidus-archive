"""Keep your own copy of every transcript, check it, and put lost ones back.

Back up (run it again any time; it carries on where it stopped and fetches only what is new):
    python transcripts\\scripts\\backup.py --to "D:\\Transcripts backup"

Also pack them as a few large files, for Google Drive (tens of thousands of small files are slow there):
    python transcripts\\scripts\\backup.py --to "D:\\Transcripts backup" --bundle "G:\\My Drive\\Transcripts backup"

Check a backup without downloading anything (works on either folder):
    python transcripts\\scripts\\backup.py --to "D:\\Transcripts backup" --check

Put back what is missing online (shows what it would do; add --confirm to do it):
    python transcripts\\scripts\\backup.py --to "D:\\Transcripts backup" --restore

It never deletes anything in the backup folder. Ends with exit code 0 when everything is there and correct, 1 when
something is missing or damaged, 2 when it could not run, 130 when it was stopped.
Backing up and checking need only Python: no password, no extra packages. --restore needs boto3 and the R2 key file.
More: transcripts/docs/storage.md
"""
import argparse
import base64
import concurrent.futures as cf
import errno
import glob
import gzip
import hashlib
import json
import os
import re
import shutil
import sys
import threading
import time
import urllib.error
import urllib.request
import zipfile
import zlib
from urllib.parse import quote

PUBLIC_BASE = "https://chassidus.torahlearningtools.com/"   # the audio bucket's public address (owner, 2026-12-22)
BUCKET = "chassidus"
PREFIX = "transcripts/"
KEY_RE = re.compile(r"transcripts/[a-z]+/[0-9]+/[A-Za-z0-9][A-Za-z0-9._-]*\.json\.gz")
USER_AGENT = "chassidus-transcripts-backup/1.0"   # Cloudflare answers 403 to Python's own
# If Cloudflare recompressed or unpacked a file on the way, no checksum would match. So: a type it never compresses,
# no Content-Encoding, and no-transform (docs/storage.md)
CONTENT_TYPE = "application/gzip"
CACHE_CONTROL = "public, max-age=31536000, immutable, no-transform"
NOTE = "machine transcript, uncorrected"
TRIES = 5
WAIT = float(os.environ.get("BACKUP_RETRY_WAIT", "2"))     # seconds before the first retry, then doubling (tests: 0)
GIVE_UP_AFTER = 25                                         # failures in a row: the connection is down
BUNDLE_MB = 250
HERE = os.path.dirname(os.path.abspath(__file__))
REPO_LIST = os.path.normpath(os.path.join(HERE, "..", "data", "files"))
LISTS, BUNDLES, INCOMPLETE, DAMAGED = "lists", "bundles", "_incomplete", "_damaged"
INDEX = ".index.jsonl"
READ_ME = "READ ME.txt"
SYSTEM_FILES = {"desktop.ini", "thumbs.db", ".ds_store", ".driveupload", ".tmp.drivedownload", ".tmp.driveupload"}
BAD_ZIP = (zipfile.BadZipFile, OSError, EOFError, ValueError, zlib.error, NotImplementedError, RuntimeError)
READ_ME_TEXT = """Backup of the archive's transcripts (machine-made, uncorrected).

transcripts\\   one file per recording and speech model: <source>\\<recording id>\\<model and settings>.json.gz
bundles\\       the same files packed into a few large zip files, each with a list of what is in it
lists\\         the list of transcripts with their sizes and checksums, a new one each time it changed
_damaged\\      copies that no longer matched their checksum, set aside when a good one was fetched
_incomplete\\   downloads that were cut off; safe to ignore
backup.py      the program that made this folder

A folder has transcripts\\ or bundles\\ or both.
To check this folder, with Python installed:   python backup.py --check --to "<this folder>"
"""


class CannotRun(Exception):
    """A plain-language reason to stop."""


def say(*a):
    print(*a, flush=True)


def win(path):
    """The path in the form Windows accepts past 260 characters."""
    path = os.path.abspath(path)
    if os.name != "nt" or path.startswith("\\\\?\\"):
        return path
    return "\\\\?\\UNC\\" + path[2:] if path.startswith("\\\\") else "\\\\?\\" + path


def plain(path):
    return path.replace("\\\\?\\UNC\\", "\\\\").replace("\\\\?\\", "")


def size_text(n):
    if n < 1e6:
        return f"{n / 1000:,.1f} KB"
    return f"{n / 1e6:,.1f} MB" if n < 1e9 else f"{n / 1e9:,.2f} GB"


def count(n, one, many=None):
    return f"{n:,} {one if n == 1 else many or one + 's'}"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read(path):
    with open(path, "rb") as f:
        return f.read()


def write_new(root, path, data):
    """Write through _incomplete/ and rename, so a file with its final name is always whole."""
    tag = hashlib.sha256(path.encode("utf-8", "surrogatepass")).hexdigest()[:24]
    tmp = os.path.join(root, INCOMPLETE, tag + ".part")
    os.makedirs(os.path.dirname(tmp), exist_ok=True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, path)


# ---------------------------------------------------------------- the list of transcripts

def read_repo_list(folder):
    """The repository's manifest (data/files/<source>/): (rows in R2, how many wait for their upload)."""
    rows, waiting = [], 0
    for man in sorted(glob.glob(os.path.join(glob.escape(folder), "*", "manifest.json"))):
        with open(man, encoding="utf-8") as f:
            shards = json.load(f)["shards"]
        for s in shards:
            p = os.path.join(os.path.dirname(man), s["file"])
            data = read(p).replace(b"\r\n", b"\n") if os.path.exists(p) else b""
            if sha(data) != s["sha256"]:
                raise CannotRun(f"The list of transcripts in the repository is damaged ({p}).\n"
                                "Get a fresh copy of the repository (git pull) and try again.")
            for line in data.decode("utf-8").splitlines():
                r = json.loads(line)
                if r["uploaded"]:
                    rows.append(r)
                else:
                    waiting += 1
    return rows, waiting


def saved_list(p):
    """The rows of one list kept inside a backup; None when the file is damaged. Its name ends with its checksum."""
    try:
        data = gzip.decompress(read(p))
        if sha(data)[:12] == os.path.basename(p).split(".")[0].rsplit("-", 1)[1]:
            return [json.loads(x) for x in data.decode("utf-8").splitlines()]
    except (OSError, EOFError, ValueError, IndexError, zlib.error):
        pass
    return None


def saved_lists(root, tag="*"):
    return sorted(glob.glob(os.path.join(glob.escape(os.path.join(root, LISTS)), f"transcripts-*-{tag}.jsonl.gz")))


class Wanted:
    """Every transcript that should exist: the repository's list and the lists kept in the backup, together."""

    def __init__(self, manifest, root):
        repo, self.waiting = read_repo_list(manifest) if os.path.isdir(manifest) else ([], 0)
        saved = [r for p in saved_lists(root) for r in saved_list(p) or []]
        self.saved = {r["r2_key"] for r in saved}
        self.rows = {}
        for r in saved + repo:
            if not KEY_RE.fullmatch(r["r2_key"]):
                raise CannotRun(f"The list names a file it should not: {r['r2_key']!r}. Nothing was done.")
            old = self.rows.get(r["r2_key"])
            if old and old["sha256"] != r["sha256"]:
                raise CannotRun(f"Two lists disagree about {r['r2_key']}. A transcript never changes once it is "
                                "stored, so ask before going on. Nothing was done.")
            self.rows[r["r2_key"]] = r
        if not self.rows:
            raise CannotRun("There is no list of transcripts yet, in the repository or in this folder: "
                            + (f"{count(self.waiting, 'transcript')} still waiting to be uploaded."
                               if self.waiting else "nothing has been uploaded, or this is not the right folder."))

    def save(self, root):
        """Keep the list in the backup, as a new file when it changed; older lists stay."""
        data = "".join(json.dumps(self.rows[k], ensure_ascii=False, separators=(",", ":")) + "\n"
                       for k in sorted(self.rows)).encode("utf-8")
        tag = sha(data)[:12]
        if not any(saved_list(p) for p in saved_lists(root, tag)):
            name = f"transcripts-{time.strftime('%Y-%m-%d-%H%M%S')}-{tag}.jsonl.gz"
            write_new(root, os.path.join(root, LISTS, name), gzip.compress(data, 9, mtime=0))


# ---------------------------------------------------------------- a backup folder

class Folder:
    """What one backup folder really holds: every file read and compared with its checksum."""

    def __init__(self, root, wanted):
        self.root, self.wanted = root, wanted
        self.good = {}          # key -> path of the loose file, or (bundle path, key)
        self.in_bundle = {}     # key -> a bundle with a good copy of it
        self.damaged = []       # (path of the file, what is wrong)
        self.unknown = []       # files no list names
        self.no_index = []      # bundles whose index is missing or wrong
        self.set_aside = 0      # files in _damaged/

    def scan(self):
        t = time.time()
        for d, subs, names in os.walk(self.root):
            rel = os.path.relpath(d, self.root).replace("\\", "/")
            top = rel.split("/")[0]
            if top == INCOMPLETE:
                subs[:] = []
                continue
            if top == DAMAGED:
                self.set_aside += len(names)
                continue
            subs[:] = sorted(s for s in subs if s.lower() not in SYSTEM_FILES)
            for name in sorted(names):
                p = os.path.join(d, name)
                key = name if rel == "." else f"{rel}/{name}"
                if key in self.wanted.rows:
                    self.loose(key, p)
                elif rel == BUNDLES and name.endswith(".zip"):
                    self.bundle(p)
                elif rel == BUNDLES and name.endswith(INDEX):
                    if not os.path.exists(p[:-len(INDEX)] + ".zip"):
                        self.damaged.append((p, "the bundle it describes is missing"))
                elif rel == LISTS and name.endswith(".jsonl.gz"):
                    if saved_list(p) is None:
                        self.damaged.append((p, "this copy of the list is damaged"))
                elif name.lower() not in SYSTEM_FILES and key not in ("backup.py", READ_ME):
                    self.unknown.append(p)
                if time.time() - t > 5:
                    t = time.time()
                    say(f"  checked {count(len(self.good), 'transcript')} so far")
        return self

    def loose(self, key, p):
        r = self.wanted.rows[key]
        try:
            ok = os.path.getsize(p) == r["bytes"] and sha(read(p)) == r["sha256"]
        except OSError as e:
            self.damaged.append((p, f"cannot be read ({e.strerror or type(e).__name__})"))
            return
        if ok:
            self.good[key] = p
        else:
            self.damaged.append((p, "its contents are not what they should be"))

    def bundle(self, p):
        names, bad = [], 0
        try:
            with zipfile.ZipFile(p) as z:
                for key in z.namelist():
                    names.append(key)
                    r = self.wanted.rows.get(key)
                    if not r:
                        self.unknown.append(f"{p} > {key}")
                        continue
                    try:
                        ok = sha(z.read(key)) == r["sha256"]
                    except BAD_ZIP:
                        ok = False
                    if ok:
                        self.in_bundle.setdefault(key, p)
                        self.good.setdefault(key, (p, key))
                    else:
                        bad += 1
        except BAD_ZIP:
            self.damaged.append((p, "the bundle cannot be opened"))
            return
        if bad:
            self.damaged.append((p, f"{count(bad, 'transcript')} inside it damaged"))
        try:
            lines = [json.loads(x) for x in read(p[:-4] + INDEX).decode("utf-8").splitlines()]
            if lines[0]["bytes"] != os.path.getsize(p) or [x["r2_key"] for x in lines[1:]] != names:
                raise ValueError("index")
        except (OSError, ValueError, KeyError, IndexError, TypeError):
            self.no_index.append(p)

    def get(self, key):
        """The bytes of a good copy, checked again."""
        at = self.good[key]
        if isinstance(at, tuple):
            with zipfile.ZipFile(at[0]) as z:
                data = z.read(key)
        else:
            data = read(at)
        if sha(data) != self.wanted.rows[key]["sha256"]:
            raise CannotRun(f"The backup's copy of {key} changed while the program ran. Run it again.")
        return data

    def put_aside(self, bundles):
        """Move damaged files into _damaged/ (nothing is deleted), so that good copies can take their place. A damaged
        bundle is moved only when bundles are being written (`bundles`). Returns how many were moved."""
        stamp, keep, n = time.strftime("%Y-%m-%d-%H%M%S"), [], 0
        for p, why in self.damaged:
            if p.endswith((".zip", INDEX)) and not bundles:
                keep.append((p, why))
                continue
            for x in (p, p[:-4] + INDEX) if p.endswith(".zip") else (p,):
                if os.path.exists(x):
                    dst = os.path.join(self.root, DAMAGED, stamp, os.path.relpath(x, self.root))
                    os.makedirs(os.path.dirname(dst), exist_ok=True)
                    os.replace(x, dst)
                    self.set_aside += 1
            self.in_bundle = {k: z for k, z in self.in_bundle.items() if z != p}
            self.good = {k: at for k, at in self.good.items() if not (isinstance(at, tuple) and at[0] == p)}
            self.no_index = [z for z in self.no_index if z != p]
            n += 1
        self.damaged = keep
        return n

    def missing(self):
        return [k for k in self.wanted.rows if k not in self.good]

    def about(self):
        """The list, this program and a note, so the folder can be checked without the repository."""
        self.wanted.save(self.root)
        for name, data in (("backup.py", read(os.path.abspath(__file__))),
                           (READ_ME, READ_ME_TEXT.replace("\n", "\r\n").encode("utf-8"))):
            p = os.path.join(self.root, name)
            if not os.path.exists(p) or read(p) != data:
                write_new(self.root, p, data)


# ---------------------------------------------------------------- downloading

class NotOnline(Exception):
    pass


def fetch(base, row, stop):
    """One transcript from the public address, checked. Raises NotOnline (404), ValueError (wrong bytes) or OSError."""
    url = base.rstrip("/") + "/" + quote(row["r2_key"])
    err = None
    for i in range(TRIES):
        if i:
            stop.wait(WAIT * 2 ** (i - 1))
        if stop.is_set():
            raise OSError("stopped")
        head = {"User-Agent": USER_AGENT, "Accept-Encoding": "identity"}
        if i:
            head["Cache-Control"] = "no-cache"
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=head), timeout=60) as r:
                data = r.read()
            if len(data) == row["bytes"] and sha(data) == row["sha256"]:
                return data
            err = ValueError(f"the copy online does not match its checksum ({len(data):,} bytes, should be {row['bytes']:,})")
        except urllib.error.HTTPError as e:
            e.close()
            if e.code in (404, 410):
                raise NotOnline() from None
            err = OSError(f"the server answered {e.code}")
        except Exception as e:  # noqa: BLE001  (URLError, timeouts, http.client.IncompleteRead: a bad connection)
            err = OSError(f"the connection failed ({type(getattr(e, 'reason', e)).__name__})")
    raise err


def download(folder, keys, base, workers):
    """Fetch `keys` into the folder. Returns {key: what went wrong}."""
    rows, stop, failed = folder.wanted.rows, threading.Event(), {}
    total, done, got, in_a_row, t = len(keys), 0, 0, 0, time.time()

    def one(key):
        data = fetch(base, rows[key], stop)
        p = os.path.join(folder.root, *key.split("/"))
        write_new(folder.root, p, data)
        return p, len(data)

    ex = cf.ThreadPoolExecutor(workers)
    todo, running = list(reversed(keys)), {}
    try:
        while todo or running:
            while todo and len(running) < workers * 4:
                key = todo.pop()
                running[ex.submit(one, key)] = key
            ready, _ = cf.wait(running, timeout=0.5, return_when=cf.FIRST_COMPLETED)
            for f in ready:
                key = running.pop(f)
                done += 1
                try:
                    folder.good[key], n = f.result()
                    got += n
                    in_a_row = 0
                except NotOnline:
                    failed[key] = "it is not online"
                    in_a_row = 0
                except ValueError as e:
                    failed[key] = str(e)
                except OSError as e:
                    if e.errno == errno.ENOSPC:
                        raise CannotRun("The disk is full. Make room, then run the same command again: "
                                        "it carries on where it stopped.") from None
                    if e.errno is not None:
                        raise CannotRun(f"Cannot write to the backup folder ({e.strerror}). Is the disk still "
                                        "connected? Then run the same command again.") from None
                    failed[key] = str(e)
                    in_a_row += 1
                    if in_a_row >= GIVE_UP_AFTER:
                        raise CannotRun(f"Downloading keeps failing: {e}. {count(done - len(failed), 'transcript')} "
                                        "arrived. Run the same command again later: it carries on where it "
                                        "stopped.") from None
            if time.time() - t > 5:
                t = time.time()
                say(f"  {done:,} of {total:,} ({100 * done // total}%), {size_text(got)}")
    finally:
        stop.set()
        ex.shutdown(wait=True, cancel_futures=True)
    return failed


# ---------------------------------------------------------------- bundles

def make_bundles(src, dst, limit):
    """Pack every transcript with no good copy in dst's bundles into new zip files there. An existing bundle is never
    changed: transcripts added later go into further bundles. Returns how many bundles were written."""
    for p in dst.no_index:
        write_index(dst, p)
    dst.no_index = []
    rows, groups, size = dst.wanted.rows, [], 0
    for k in sorted(k for k in rows if k in src.good and k not in dst.in_bundle):
        n = rows[k]["bytes"] + 300
        if not groups or size + n > limit:
            groups.append([])
            size = 0
        groups[-1].append(k)
        size += n
    used = [int(m.group(1)) for _, _, names in os.walk(dst.root) for x in names
            if (m := re.fullmatch(r"transcripts-bundle-(\d+)\.zip", x))]
    for no, group in enumerate(groups, max(used, default=0) + 1):
        name = f"transcripts-bundle-{no:04d}.zip"
        say(f"  writing {name}: {count(len(group), 'transcript')}")
        tmp = os.path.join(dst.root, INCOMPLETE, name)
        p = os.path.join(dst.root, BUNDLES, name)
        os.makedirs(os.path.dirname(tmp), exist_ok=True)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_STORED) as z:
            for k in group:
                z.writestr(zipfile.ZipInfo(k, (1980, 1, 1, 0, 0, 0)), src.get(k))
        with zipfile.ZipFile(tmp) as z:
            if any(sha(z.read(k)) != rows[k]["sha256"] for k in group):
                raise CannotRun(f"{name} did not read back correctly after it was written, so it was not kept. "
                                "The disk may be failing.")
        os.replace(tmp, p)
        write_index(dst, p)
        for k in group:
            dst.in_bundle[k] = p
            dst.good.setdefault(k, (p, k))
    return len(groups)


def write_index(dst, p):
    with zipfile.ZipFile(p) as z:
        names = z.namelist()
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    lines = [{"bundle": os.path.basename(p), "bytes": os.path.getsize(p), "sha256": h.hexdigest(), "files": len(names)}]
    for k in names:
        r = dst.wanted.rows.get(k) or {}
        lines.append({"r2_key": k, **{c: r.get(c) for c in ("qid", "model", "settings", "bytes", "sha256", "audio_s")}})
    write_new(dst.root, p[:-4] + INDEX,
              "".join(json.dumps(x, ensure_ascii=False) + "\n" for x in lines).encode("utf-8"))


# ---------------------------------------------------------------- R2 with credentials (uploading and --restore only)

def load_r2_env(path):
    """The R2 variables from an env file outside the repository, only where the environment lacks them. Never printed."""
    want = ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "R2_ENDPOINT", "AWS_DEFAULT_REGION")
    if all(os.environ.get(v) for v in want[:3]):
        return
    p = os.path.abspath(os.path.expanduser(path))
    if repo_root() and inside(p, repo_root()):
        raise CannotRun("The R2 key file must not be inside the repository.")
    if not os.path.exists(p):
        raise CannotRun(f"The R2 key file is not there: {p}")
    with open(p, encoding="utf-8-sig") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                k = k.strip().removeprefix("export ").strip()
                if k in want and not os.environ.get(k):
                    os.environ[k] = v.strip().strip('"').strip("'")
    missing = [v for v in want[:3] if not os.environ.get(v)]
    if missing:
        raise CannotRun(f"The R2 key file lacks {', '.join(missing)}.")


class Exists(Exception):
    """The key is already taken in R2."""


class R2:
    """The transcripts/ folder of the bucket. It can list, look and add. It has no way to delete, and every PUT carries
    If-None-Match, so R2 itself refuses to replace a file. (drive-sync's wrapper can overwrite and delete, and this
    file must also work alone inside a backup folder.)"""

    def __init__(self, env_file):
        load_r2_env(env_file)
        try:
            import boto3
            from botocore.config import Config
            from botocore.exceptions import BotoCoreError, ClientError
        except ImportError:
            raise CannotRun("This needs one more package. Run:  python -m pip install boto3") from None
        self.BotoCoreError, self.ClientError = BotoCoreError, ClientError
        self.s3 = boto3.client("s3", endpoint_url=os.environ["R2_ENDPOINT"],
                               region_name=os.environ.get("AWS_DEFAULT_REGION") or "auto",
                               config=Config(retries={"max_attempts": 8, "mode": "standard"}, connect_timeout=30,
                                             read_timeout=120, max_pool_connections=16,
                                             request_checksum_calculation="when_required",
                                             response_checksum_validation="when_required"))

    def call(self, name, **kw):
        """One S3 call; None when the object is not there. boto3's messages can carry the endpoint, so only the error
        code or type is passed on."""
        try:
            return getattr(self.s3, name)(Bucket=BUCKET, **kw)
        except self.ClientError as e:
            code = str(e.response.get("Error", {}).get("Code", ""))
            if code in ("404", "NoSuchKey", "NotFound"):
                return None
            if code in ("412", "PreconditionFailed"):
                raise Exists() from None
            raise CannotRun(f"R2 refused the request ({code}).") from None
        except self.BotoCoreError as e:
            raise CannotRun(f"R2 cannot be reached ({type(e).__name__}).") from None

    def list(self):
        """{key: (bytes, md5)} of everything under transcripts/, but for the bulk run's own folders, whose names begin with
        an underscore (docs/run-from-cloud.md)."""
        out, kw = {}, {}
        while True:
            r = self.call("list_objects_v2", Prefix=PREFIX, **kw)
            if r is None:
                raise CannotRun("R2 says the bucket is not there.")
            out.update({o["Key"]: (o["Size"], o["ETag"].strip('"')) for o in r.get("Contents", [])
                        if not o["Key"].startswith(PREFIX + "_")})
            if not r.get("IsTruncated"):
                return out
            kw = {"ContinuationToken": r["NextContinuationToken"]}

    def add(self, row, data):
        """Upload one packed transcript to a free key, then ask R2 for its size and checksums and compare."""
        key, md5 = row["r2_key"], hashlib.md5(data)
        if not KEY_RE.fullmatch(key):
            raise CannotRun(f"Refusing to write {key!r}.")
        if (len(data), sha(data), md5.hexdigest()) != (row["bytes"], row["sha256"], row["md5"]):
            raise CannotRun(f"{key}: the local file does not match the list. Not uploaded.")
        self.call("put_object", Key=key, Body=data, ContentType=CONTENT_TYPE, CacheControl=CACHE_CONTROL,
                  ContentMD5=base64.b64encode(md5.digest()).decode(), IfNoneMatch="*",
                  Metadata={"sha256": row["sha256"], "note": NOTE, "model": row["model"], "made": row["made"],
                            "partial": "yes" if row["partial"] else "no"})
        problem = self.differs(row)
        if problem:
            raise CannotRun(f"{key}: after the upload, {problem}.")

    def differs(self, row):
        """None when R2 holds exactly this file, else what is wrong."""
        h = self.call("head_object", Key=row["r2_key"])
        if h is None:
            return "R2 does not have it"
        if h["ContentLength"] != row["bytes"]:
            return f"R2 has {h['ContentLength']:,} bytes instead of {row['bytes']:,}"
        if h["ETag"].strip('"') != row["md5"] or (h.get("Metadata") or {}).get("sha256") != row["sha256"]:
            return "the checksum in R2 differs"
        return None


# ---------------------------------------------------------------- commands

def repo_root():
    r = os.path.normpath(os.path.join(HERE, "..", ".."))
    return r if os.path.exists(os.path.join(r, ".git")) else None


def inside(path, root):
    path, root = os.path.normcase(os.path.realpath(path)), os.path.normcase(os.path.realpath(root))
    return path == root or path.startswith(root + os.sep)


def target(path, must_exist):
    p = os.path.abspath(os.path.expanduser(path))
    drive = os.path.splitdrive(p)[0]
    if drive and not os.path.exists(drive + os.sep):
        raise CannotRun(f"There is no {drive} drive. Is the disk connected, or Google Drive running?")
    if repo_root() and inside(p, repo_root()):
        raise CannotRun("The backup folder must be outside the repository.")
    if os.path.exists(win(p)) and not os.path.isdir(win(p)):
        raise CannotRun(f"{p} is a file, not a folder.")
    if must_exist and not os.path.isdir(win(p)):
        raise CannotRun(f"There is no folder {p}")
    return win(p)


def need_room(root, need):
    p = plain(root)
    while not os.path.exists(p) and os.path.dirname(p) != p:
        p = os.path.dirname(p)
    free = shutil.disk_usage(p).free
    if free < need * 1.1 + 5e6:
        raise CannotRun(f"Not enough room: about {size_text(need)} is needed and {size_text(free)} is free on that disk.")


def show(title, items, limit=10):
    say(title)
    for x in items[:limit]:
        say(f"    {x}")
    if len(items) > limit:
        say(f"    and {len(items) - limit:,} more")


def line(label, value):
    say(f"  {label + ':':<34}{f'{value:,}' if isinstance(value, int) else value:>9}")


def report(folder, wanted, extra=(), failed=None):
    """The closing summary. True when everything is there and correct."""
    failed, rows = failed or {}, wanted.rows
    broken = {os.path.relpath(p, folder.root).replace("\\", "/") for p, _ in folder.damaged}
    missing = [k for k in folder.missing() if k not in broken]
    here = [rows[k] for k in folder.good]
    part = sum(1 for r in here if r["partial"])
    say("")
    say(f"Backup folder: {plain(folder.root)}")
    for label, n in [("Transcripts on the list", len(rows)), *extra, ("There and correct", len(here)),
                     ("Missing", len(missing)), ("Damaged", len(folder.damaged)),
                     ("Size", size_text(sum(r["bytes"] for r in here))),
                     ("Hours of audio", f"{sum(r['audio_s'] for r in here) / 3600:,.1f}")]:
        line(label, n)
    if part:
        line("Covering only part of a recording", part)
    if missing:
        show("Missing:", [k + (f": {failed[k]}" if k in failed else
                               "" if k in wanted.saved else " (added since your last backup)") for k in missing])
    if folder.damaged:
        show("Damaged:", [f"{plain(p)}: {why}" for p, why in folder.damaged])
    if folder.no_index:
        show("Bundles with no correct index (the transcripts inside were checked; --bundle writes it again):",
             [plain(p) for p in folder.no_index])
    if folder.unknown:
        show(f"{count(len(folder.unknown), 'file')} here that the list does not know (left alone):",
             [plain(p) for p in folder.unknown])
    if folder.set_aside:
        say(f"{count(folder.set_aside, 'damaged file')} set aside in {DAMAGED}, not deleted.")
    if wanted.waiting:
        say(f"{count(wanted.waiting, 'transcript')} not uploaded yet, so not in any backup.")
    ok = not (missing or folder.damaged or folder.no_index)
    say("")
    say("ALL GOOD. Every transcript on the list is there and correct." if ok else "NOT COMPLETE. See the list above.")
    return ok


def cmd_backup(a):
    root = target(a.to, False)
    wanted = Wanted(a.manifest, root)
    folder, dst = Folder(root, wanted), None
    if a.bundle:
        dst_root = root if a.bundle is True else target(a.bundle, False)
        dst = folder if os.path.normcase(dst_root) == os.path.normcase(root) else Folder(dst_root, wanted)
    if os.path.isdir(root):
        say("Checking what is already in the backup folder...")
        folder.scan()
    replaced = folder.put_aside(bundles=dst is folder)
    keys, before = folder.missing(), len(folder.good)
    need = sum(wanted.rows[k]["bytes"] for k in keys)
    need_room(root, need)
    os.makedirs(root, exist_ok=True)
    folder.about()
    failed = {}
    if keys:
        say(f"Downloading {count(len(keys), 'transcript')}, {size_text(need)}...")
        failed = download(folder, keys, a.base_url, a.workers)
    extra = [("Already there", before), ("Downloaded now", len(keys) - len(failed))]
    if replaced:
        extra.append(("Damaged files set aside now", replaced))
    ok = True
    if dst:
        say("Packing bundles...")
        if dst is not folder:
            if os.path.isdir(dst.root):
                dst.scan()
            dst.put_aside(bundles=True)
        need_room(dst.root, sum(r["bytes"] + 300 for k, r in wanted.rows.items() if k not in dst.in_bundle))
        os.makedirs(dst.root, exist_ok=True)
        dst.about()
        made = ("Bundles written now", make_bundles(folder, dst, a.bundle_mb * 1e6))
        if dst is folder:
            extra.append(made)
        else:
            ok = report(dst, wanted, [made])
    whole = report(folder, wanted, extra, failed)
    if whole and not ok:
        say(f"But the bundles in {plain(dst.root)} are NOT COMPLETE. See the first list above.")
    return whole and ok


def cmd_check(a):
    root = target(a.to, True)
    wanted = Wanted(a.manifest, root)
    say("Checking the backup (nothing is downloaded or changed)...")
    return report(Folder(root, wanted).scan(), wanted)


def cmd_restore(a):
    root = target(a.to, True)
    wanted = Wanted(a.manifest, root)
    rows = wanted.rows
    say("Checking the backup...")
    folder = Folder(root, wanted).scan()
    say("Looking at what is online...")
    r2 = R2(a.r2_env)
    online = r2.list()
    lost = [k for k in rows if k not in online]
    other = [k for k, r in rows.items() if k in online and online[k] != (r["bytes"], r["md5"])]
    can = [k for k in lost if k in folder.good]
    cannot = [k for k in lost if k not in folder.good]
    size = size_text(sum(rows[k]["bytes"] for k in can))
    say("")
    line("Transcripts on the list", len(rows))
    line("Online and correct", len(rows) - len(lost) - len(other))
    line("Missing online", len(lost))
    line("  of these, good in this backup", len(can))
    line("Online but different", len(other))
    if other:
        show("Different online. This program never overwrites; ask before doing anything:", other)
    if cannot:
        show("Missing online and not good in this backup either; try another backup:", cannot)
    if can and not a.confirm:
        show(f"Would upload {count(len(can), 'transcript')}, {size}:", can)
        say("\nNOTHING WAS UPLOADED. To do it, run the same command with --confirm at the end.")
        return False
    taken = []
    for i, k in enumerate(can, 1):
        try:
            r2.add(rows[k], folder.get(k))
        except Exists:
            taken.append(k)
        if i % 200 == 0:
            say(f"  {i:,} of {len(can):,}")
    if can:
        say(f"Uploaded and checked {count(len(can) - len(taken), 'transcript')}.")
    if taken:
        show("Appeared online in the meantime, left alone:", taken)
    ok = not (other or cannot or taken)
    say("")
    say("ALL GOOD. Every transcript on the list is online." if ok else "NOT COMPLETE. See the list above.")
    return ok


def run(fn, *a):
    """Run a command: its exit code, with every expected failure said in plain words."""
    for s in (sys.stdout, sys.stderr):      # a Hebrew folder name must not stop a run whose output goes to a file
        if hasattr(s, "reconfigure"):
            s.reconfigure(errors="backslashreplace")
    try:
        return 0 if fn(*a) else 1
    except CannotRun as e:
        say(f"\nSTOPPED. {e}")
        return 2
    except KeyboardInterrupt:
        say("\nSTOPPED by you. Run the same command again: it carries on where it stopped.")
        return 130
    except OSError as e:
        say(f"\nSTOPPED. {e.strerror or type(e).__name__}: {plain(str(e.filename or ''))}\n"
            "Is the disk still connected and not full? Then run the same command again: it carries on where it stopped.")
        return 2


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--to", required=True, metavar="FOLDER", help="the backup folder")
    what = ap.add_mutually_exclusive_group()
    what.add_argument("--check", action="store_true", help="check the backup; download and change nothing")
    what.add_argument("--restore", action="store_true", help="put back what is missing online")
    what.add_argument("--bundle", nargs="?", const=True, metavar="FOLDER",
                      help="also pack a few large files, in the backup folder or in this other one")
    ap.add_argument("--confirm", action="store_true", help="with --restore: really upload")
    ap.add_argument("--base-url", default=os.environ.get("TRANSCRIPTS_BASE_URL") or PUBLIC_BASE, help="where to download from")
    ap.add_argument("--manifest", default=REPO_LIST, help="the repository's list (transcripts/data/files)")
    ap.add_argument("--r2-env", default="~/r2.env", help="with --restore: the R2 key file")
    ap.add_argument("--workers", type=int, default=8, help="downloads at the same time")
    ap.add_argument("--bundle-mb", type=float, default=BUNDLE_MB, help="largest bundle, in MB")
    a = ap.parse_args(argv)
    if a.confirm and not a.restore:
        ap.error("--confirm goes with --restore")
    return run(cmd_check if a.check else cmd_restore if a.restore else cmd_backup, a)


if __name__ == "__main__":
    sys.exit(main())
