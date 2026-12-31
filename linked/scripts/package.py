"""Get what a linked source publishes (../README.md): the newest it serves online, or the package on pub.dev that its source.json pins by its SHA-256.

    python3 -I linked/scripts/package.py fetch [<project> ...]      into <project>/work/package/ (not in git); all linked projects when none is named

Of a source with a package:
    python3 -I linked/scripts/package.py latest <project>           is there a newer version? prints it, changes nothing
    python3 -I linked/scripts/package.py pin <project> [<version>]  write that version (the newest) and its hash into source.json, and fetch it

The files are read as data only: nothing in them is run. A package is unpacked only when its hash is the pinned one. Online, a manifest lists
the files by path, each with its size and hash, and a file is served by its hash.
"""
import concurrent.futures
import gzip
import hashlib
import io
import json
import os
import re
import shutil
import sys
import tarfile
import time
import urllib.request

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
API = "https://pub.dev/api/packages/"
MAX_BYTES = 200 * 1024 * 1024                  # unpacked; the largest today is 19 MB
PATH = re.compile(r"(?:[A-Za-z0-9][A-Za-z0-9._-]*/)*[A-Za-z0-9][A-Za-z0-9._-]*\.json")
TRIES, WAIT = 4, 20                            # a file can be missing for a moment while the source is being deployed


def projects():
    """The linked projects: the folders whose source.json names a pub.dev package or an address."""
    out = []
    for name in sorted(os.listdir(ROOT)):
        path = os.path.join(ROOT, name, "source.json")
        if os.path.isfile(path) and pinned(name).get("registry") in ("pub.dev", "online"):
            out.append(name)
    return out


def pinned(project):
    with open(os.path.join(ROOT, project, "source.json"), encoding="utf-8") as f:
        return json.load(f)


def folder(project):
    return os.path.join(ROOT, project, "work", "package")


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "archive-build"}), timeout=120) as r:
        return r.read()


def unpack(blob, dest):
    """The regular files under data/ of a .tar.gz, into `dest`. Anything else in it (links, code, a path that leaves) is not written."""
    total = 0
    with tarfile.open(fileobj=io.BytesIO(blob), mode="r:gz") as tar:
        for m in tar:
            parts = m.name.split("/")
            if parts[0] == ".":
                parts = parts[1:]
            if not m.isreg() or not parts or parts[0] != "data" or ".." in parts:
                continue
            total += m.size
            if total > MAX_BYTES:
                raise SystemExit("the package is larger than MAX_BYTES")
            path = os.path.join(dest, *parts)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "wb") as f:
                f.write(tar.extractfile(m).read())


def online(src, dest):
    """The files the source serves now, gzipped as they come, into `dest`; how many, and their build. One that is missing or not what the
    manifest says ends it."""
    base = src["url"]
    manifest = json.loads(get(base + "manifest.json"))
    files = manifest["files"]
    if manifest["schema"] != src["schema"]:
        raise SystemExit(f"{base}: format {manifest['schema']!r}, and this reads {src['schema']!r}")
    if sum(f["bytes"] for f in files) > MAX_BYTES:
        raise SystemExit(f"{base}: more than MAX_BYTES")

    def one(f):
        if not PATH.fullmatch(f["path"]) or not re.fullmatch(r"[0-9a-f]{64}", f["sha256"]):
            raise ValueError(f"a file {f['path']!r} with the hash {f['sha256']!r}")
        blob = get(f"{base}files/{f['sha256']}.json.gz")
        if hashlib.sha256(blob).hexdigest() != f["sha256"]:
            raise ValueError(f"{f['path']} is not the file its manifest names")
        path = os.path.join(dest, "data", src["folder"], *f["path"].split("/")) + ".gzip"
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as out:
            out.write(blob)

    with concurrent.futures.ThreadPoolExecutor(16) as pool:
        list(pool.map(one, files))
    return len(files), manifest["build"]


def fetch_online(project):
    src, dest = pinned(project), folder(project)
    for n in range(TRIES):
        shutil.rmtree(dest, ignore_errors=True)
        try:
            count, build = online(src, dest)
            break
        except (OSError, ValueError, KeyError) as e:          # an address that can't be reached is an OSError
            if n == TRIES - 1:
                shutil.rmtree(dest, ignore_errors=True)
                raise SystemExit(f"{project}: {src['url']} could not be read: {e}")
            time.sleep(WAIT)
    with open(os.path.join(dest, "BUILD"), "w") as f:          # last: a fetch that was cut off is not read
        f.write(build)
    print(f"{project}: {src['url']} build {build}, {count:,} files")


def fetch(project):
    src, dest = pinned(project), folder(project)
    if src["registry"] == "online":
        return fetch_online(project)
    mark = os.path.join(dest, "SHA256")
    if os.path.exists(mark):
        with open(mark) as f:
            here = f.read()
        if here == src["sha256"]:
            print(f"{project}: {src['package']} {src['version']} is here")
            return
    blob = get(f"https://pub.dev/api/archives/{src['package']}-{src['version']}.tar.gz")
    got = hashlib.sha256(blob).hexdigest()
    if got != src["sha256"]:
        raise SystemExit(f"{project}: {src['package']} {src['version']} has the hash {got}, and source.json says {src['sha256']}")
    shutil.rmtree(dest, ignore_errors=True)
    unpack(blob, dest)
    with open(mark, "w") as f:                 # last: a fetch that was cut off is done again
        f.write(got)
    print(f"{project}: {src['package']} {src['version']}, {len(blob):,} bytes")


def versions(project):
    if pinned(project)["registry"] != "pub.dev":
        raise SystemExit(f"{project}: read online, always the newest; there is no version to take")
    d = json.loads(get(API + pinned(project)["package"]))
    return {v["version"]: v["archive_sha256"] for v in d["versions"] if not v.get("retracted")}, d["latest"]["version"]


def read(project, path):
    """A JSON file of the fetched package, gzipped (`<path>.gzip`) or plain; None when the package doesn't have it."""
    at = os.path.join(folder(project), "data", *path.split("/"))
    if os.path.exists(at + ".gzip"):
        with gzip.open(at + ".gzip", "rt", encoding="utf-8") as f:
            return json.load(f)
    if os.path.exists(at):
        with open(at, encoding="utf-8") as f:
            return json.load(f)
    return None


def main(argv):
    if argv[:1] == ["fetch"]:
        for p in argv[1:] or projects():
            fetch(p)
    elif argv[:1] == ["latest"] and len(argv) == 2:
        _, new = versions(argv[1])
        print(f"{argv[1]}: pinned {pinned(argv[1])['version']}, newest {new}")
    elif argv[:1] == ["pin"] and len(argv) in (2, 3):
        project = argv[1]
        have, new = versions(project)
        want = argv[2] if len(argv) == 3 else new
        if want not in have or not re.fullmatch(r"[0-9a-f]{64}", have[want]):
            raise SystemExit(f"{project}: there is no version {want}")
        text = json.dumps({**pinned(project), "version": want, "sha256": have[want]}, ensure_ascii=False, indent=1)          # before the file is opened, which empties it
        with open(os.path.join(ROOT, project, "source.json"), "w", encoding="utf-8") as f:
            f.write(text + "\n")
        fetch(project)
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
