"""Get what a linked source serves online now (../README.md).

    python3 -I linked/scripts/package.py fetch [<project> ...]      into <project>/work/package/ (not in git); all linked projects when none is named

The files are read as data only: nothing in them is run. What a source serves is listed in one of two ways, as its source.json says:
- a manifest of every file by its path, with its size and hash, and each file served by its hash (Emunas);
- `lists`: index files, each naming the files of one kind by `path` (Shaar HaYichud). With `files`, the ones to read beside them, and
  `together`, the lists whose files are kept as one: {the list: the name}, written as <name>.json with the files under that name.
"""
import concurrent.futures
import gzip
import hashlib
import json
import os
import re
import shutil
import sys
import time
import urllib.request

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
MAX_BYTES = 200 * 1024 * 1024                  # the largest today is 19 MB
PATH = re.compile(r"(?:[A-Za-z0-9][A-Za-z0-9._-]*/)*[A-Za-z0-9][A-Za-z0-9._-]*\.json")
NAMED = re.compile(r"(?:[\w%~!()',&+-][\w%~!()',&+.-]*/)*[\w%~!()',&+-][\w%~!()',&+.-]*\.json", re.ASCII)          # a path as an address; never .. or another host
TRIES, WAIT = 4, 20                            # a file can be missing for a moment while the source is being deployed


def projects():
    """The linked projects: the folders whose source.json names an address."""
    out = []
    for name in sorted(os.listdir(ROOT)):
        path = os.path.join(ROOT, name, "source.json")
        if os.path.isfile(path) and pinned(name).get("registry") == "online":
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


def by_hash(src, dest):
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


def paths(x):
    """Every `path` in an index file, in order."""
    if isinstance(x, dict):
        return [v for k, v in x.items() if k == "path"] + [p for v in x.values() for p in paths(v)]
    return [p for v in x for p in paths(v)] if isinstance(x, list) else []


def by_lists(src, dest):
    """The files that the source's index files name, into `dest`; how many, and a hash of them all. The same: one that can't be read ends it.
    A site can answer a file it doesn't have with a page, which is no JSON."""
    base, size = src["url"], []

    def one(path):
        if not NAMED.fullmatch(path):
            raise ValueError(f"a file {path!r}")
        blob = get(base + path)
        size.append(len(blob))
        if sum(size) > MAX_BYTES:
            raise ValueError("more than MAX_BYTES")
        value = json.loads(blob)
        if isinstance(value, dict) and value.get("schemaVersion") != src["schema"]:
            raise ValueError(f"{path} has the format {value.get('schemaVersion')!r}, and this reads {src['schema']!r}")
        return blob, value

    with concurrent.futures.ThreadPoolExecutor(16) as pool:
        first = [*src["files"], *src["lists"]]
        out = {p: blob for p, (blob, _) in zip(first, pool.map(one, first))}
        for name in src["lists"]:
            named = paths(json.loads(out[name]))
            if not named:
                raise ValueError(f"{name} names no files")
            got = list(pool.map(one, named))
            if name in src["together"]:
                del out[name]
                key = src["together"][name]
                out[f"{key}.json"] = json.dumps({key: [value for _, value in got]}, ensure_ascii=False).encode()
            else:
                out.update({p: blob for p, (blob, _) in zip(named, got)})
    build = hashlib.sha256()
    for path, blob in sorted(out.items()):
        if not PATH.fullmatch(path):
            raise ValueError(f"a file {path!r}")
        build.update(f"{path} {hashlib.sha256(blob).hexdigest()}\n".encode())
        at = os.path.join(dest, "data", src["folder"], *path.split("/"))
        os.makedirs(os.path.dirname(at), exist_ok=True)
        with open(at, "wb") as f:
            f.write(blob)
    return len(size), build.hexdigest()[:16]


def fetch(project):
    src, dest = pinned(project), folder(project)
    for n in range(TRIES):
        shutil.rmtree(dest, ignore_errors=True)
        try:
            count, build = (by_lists if "lists" in src else by_hash)(src, dest)
            break
        except (OSError, ValueError, KeyError) as e:          # an address that can't be reached is an OSError
            if n == TRIES - 1:
                shutil.rmtree(dest, ignore_errors=True)
                raise SystemExit(f"{project}: {src['url']} could not be read: {e}")
            time.sleep(WAIT)
    with open(os.path.join(dest, "BUILD"), "w") as f:          # last: a fetch that was cut off is not read
        f.write(build)
    print(f"{project}: {src['url']} build {build}, {count:,} files")


def is_here(project):
    return os.path.exists(os.path.join(folder(project), "BUILD"))


def read(project, path):
    """A JSON file of what was fetched, gzipped (`<path>.gzip`) or plain; None when the source doesn't have it."""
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
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
